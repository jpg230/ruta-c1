"""Busca voces de referencia con acento británico y las comprueba.

    python acentos.py kokoro SALIDA    voces conocidas (bf_/bm_ británicas, af_/am_ americanas), para calibrar
    python acentos.py disenar SALIDA N  voces diseñadas con Qwen3-TTS (reparto N de 4)
    python acentos.py medir SALIDA     r no prevocálica, parecido de acento y naturalidad

La frase tiene once erres finales de sílaba: un acento del sur de Inglaterra no las pronuncia y uno americano sí.
"""
import glob, json, os, sys, time
import numpy as np
import soundfile as sf

TEXT = "My father parked the car near the farm last year. It was hard work, of course, but the garden's a lot warmer in March, and after four hours we'd got a bit further."
WHO = {
    'mujer1': 'A woman in her thirties', 'mujer2': 'A middle-aged woman with a warm, lower voice', 'hombre1': 'A man in his forties', 'hombre2': 'A young man with a light voice',
}
HOW = [
    '{} from London, England. Strong British accent, Received Pronunciation, non-rhotic. Relaxed everyday conversation.',
    '{}. Posh British English accent like a BBC Radio 4 guest, chatting naturally and informally.',
    '{} who is English, born and raised in Oxford, UK. Unmistakably British accent. Natural, spontaneous speech.',
]


def main():
    cmd, out, *rest = sys.argv[1:]
    os.makedirs(out, exist_ok=True)
    if cmd == 'kokoro':
        from kokoro_onnx import Kokoro
        k = Kokoro('models/kokoro-v1.0.onnx', 'models/voices-v1.0.bin')
        for v in ['bf_emma', 'bf_isabella', 'bf_alice', 'bm_george', 'bm_lewis', 'bm_daniel', 'af_heart', 'am_michael']:
            x, sr = k.create(TEXT, voice=v, lang='en-gb' if v[0] == 'b' else 'en-us'); sf.write(f'{out}/k-{v}.wav', x, sr)
    elif cmd == 'disenar':
        import torch
        from qwen_tts import Qwen3TTSModel
        m = Qwen3TTSModel.from_pretrained('Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign', device_map='cpu', dtype=torch.float32)
        who = list(WHO)[int(rest[0])]
        for h, how in enumerate(HOW):
            for s in (1, 2, 3):
                torch.manual_seed(s); np.random.seed(s)
                w, sr = m.generate_voice_design(text=TEXT, language='English', instruct=how.format(WHO[who]))
                sf.write(f'{out}/d-{who}-{h}{s}.wav', w[0], sr); print(who, h, s, flush=True)
    else:
        import librosa, torch
        from transformers import AutoProcessor, AutoModelForCTC
        from speechbrain.inference.classifiers import EncoderClassifier
        P = 'facebook/wav2vec2-lv-60-espeak-cv-ft'
        from huggingface_hub import hf_hub_download
        vocab = {i: p for p, i in json.load(open(hf_hub_download(P, 'vocab.json'))).items()}
        net = AutoModelForCTC.from_pretrained(P).eval()
        acc = EncoderClassifier.from_hparams(source='Jzuluaga/accent-id-commonaccent_ecapa', savedir='acento')
        lab = acc.hparams.label_encoder.ind2lab
        mos = torch.hub.load('tarepan/SpeechMOS:v1.2.0', 'utmos22_strong', trust_repo=True)
        rows = []
        for f in sorted(glob.glob(f'{out}/*.wav')):
            x, _ = librosa.load(f, sr=16000)
            t = torch.tensor(x)[None]
            with torch.no_grad(): ids = net((t - t.mean()) / t.std()).logits[0].argmax(-1).tolist()
            ph = [vocab[i] for j, i in enumerate(ids) if (j == 0 or ids[j - 1] != i) and not vocab[i].startswith('<') and vocab[i] != '|']
            joined = ' '.join(ph)
            vowels = 'aeiouæɐɑɒɔəɚɛɜɪʊʌᵻ'
            rs = sum(p in ('ɚ', 'ɝ') or 'ɚ' in p or (len(p) > 1 and p.endswith('ɹ')) or (p in ('ɹ', 'r') and j + 1 < len(ph) and ph[j + 1][0] not in vowels) for j, p in enumerate(ph))
            s = acc.classify_batch(t)[0][0]
            top = [lab[int(i)] for i in s.argsort(descending=True)[:3]]
            r = dict(voz=os.path.basename(f), r=rs, eng=round(float(s[[i for i in lab if lab[i] == 'england'][0]] - s[[i for i in lab if lab[i] == 'us'][0]]), 3), top=top, mos=round(float(mos(t, 16000)), 2), s=round(len(x) / 16000, 1))
            rows.append(r); print('##', r, joined, flush=True)
        json.dump(rows, open(f'{out}/acentos.json', 'w'), indent=1)


main()

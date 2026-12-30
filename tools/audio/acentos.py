"""Busca voces de referencia con acento británico y las comprueba.

    python acentos.py kokoro SALIDA    voces conocidas (bf_/bm_ británicas, af_/am_ americanas), para calibrar
    python acentos.py disenar SALIDA N  voces diseñadas con Qwen3-TTS (reparto N de 4)
    python acentos.py clonar SALIDA N   voces de VCTK (CC BY 4.0) imitadas con Qwen3-TTS (reparto N de 4)
    python acentos.py medir SALIDA     entonación, fidelidad, acento (>0: más inglés que americano) y naturalidad
"""
import glob, json, os, sys, time
import numpy as np
import soundfile as sf

TEXT = "My father parked the car near the farm last year. It was hard work, of course, but the garden's a lot warmer in March, and after four hours we'd got a bit further."
WHO = {
    'mujer1': 'A woman in her thirties', 'mujer2': 'A middle-aged woman with a warm, lower voice', 'hombre1': 'A man in his forties', 'hombre2': 'A young man with a light voice',
}
VCTK = 'https://datashare.ed.ac.uk/bitstream/handle/10283/3443/VCTK-Corpus-0.92.zip'
SPEAKERS = ['p225', 'p228', 'p229', 'p231', 'p240', 'p257', 'p268', 'p276', 'p236', 'p262', 'p226', 'p227', 'p232', 'p243', 'p254', 'p258', 'p273', 'p274', 'p270', 'p237', 'p294', 'p345', 'p245', 'p278']
LINE = "Oh, I will. I'm not after a refund or anything. I just think, if they're going to run it again, for the sales team, say, they ought to split it over two sessions."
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
    elif cmd == 'clonar':
        import io, librosa, torch
        from remotezip import RemoteZip
        from qwen_tts import Qwen3TTSModel
        refs = {}
        with RemoteZip(VCTK) as z:
            names = z.namelist()
            for s in SPEAKERS[int(rest[0])::4]:
                xs, ts = [], []
                for n in range(6, 24):
                    a = [x for x in names if x.endswith(f'/{s}_{n:03d}_mic1.flac')]; b = [x for x in names if x.endswith(f'/{s}_{n:03d}.txt')]
                    if not a or not b: continue
                    x, sr = sf.read(io.BytesIO(z.read(a[0])), dtype='float32'); x = librosa.resample(x, orig_sr=sr, target_sr=24000)
                    x = librosa.effects.trim(x, top_db=35)[0]
                    xs += [x / np.abs(x).max() * .8, np.zeros(6000, dtype=np.float32)]; ts.append(z.read(b[0]).decode().strip())
                    if sum(map(len, xs)) > 24000 * 9: break
                refs[s] = (np.concatenate(xs), ' '.join(ts))
                sf.write(f'{out}/ref-{s}.wav', refs[s][0], 24000); open(f'{out}/ref-{s}.txt', 'w').write(refs[s][1])
        m = Qwen3TTSModel.from_pretrained('Qwen/Qwen3-TTS-12Hz-1.7B-Base', device_map='cpu', dtype=torch.float32)
        for s, (x, t) in refs.items():
            for mode in ('icl', 'xvec'):
                p = m.create_voice_clone_prompt(ref_audio=(x, 24000), ref_text=t, x_vector_only_mode=mode == 'xvec')
                for name, text in (('a', TEXT), ('b', LINE)):
                    torch.manual_seed(5); np.random.seed(5)
                    w, sr = m.generate_voice_clone(text=text, language='English', voice_clone_prompt=p)
                    sf.write(f'{out}/{s}-{mode}-{name}.wav', w[0], sr); print(s, mode, name, flush=True)
    else:
        import librosa, torch
        from faster_whisper import WhisperModel
        from speechbrain.inference.classifiers import EncoderClassifier
        from generate import compare, words
        ear = WhisperModel('small.en', device='cpu', compute_type='int8')
        acc = EncoderClassifier.from_hparams(source='Jzuluaga/accent-id-commonaccent_ecapa', savedir='acento')
        lab = acc.hparams.label_encoder.ind2lab
        mos = torch.hub.load('tarepan/SpeechMOS:v1.2.0', 'utmos22_strong', trust_repo=True)
        rows = []
        for f in sorted(glob.glob(f'{out}/*.wav')):
            x, _ = librosa.load(f, sr=16000)
            t = torch.tensor(x)[None]
            f0 = librosa.pyin(x, fmin=65, fmax=400, sr=16000)[0]; f0 = f0[~np.isnan(f0)]
            tone = float(np.std(12 * np.log2(f0 / np.median(f0))))
            txt = f[:-4] + '.txt'
            said = open(txt).read() if os.path.exists(txt) else LINE if f.endswith('-b.wav') else TEXT
            wer = compare(words(said), words(' '.join(q.text for q in ear.transcribe(x, language='en')[0])))[0]
            s = acc.classify_batch(t)[0][0]
            top = [lab[int(i)] for i in s.argsort(descending=True)[:3]]
            r = dict(voz=os.path.basename(f), tono=round(tone, 1), wer=round(wer, 3), eng=round(float(s[[i for i in lab if lab[i] == 'england'][0]] - s[[i for i in lab if lab[i] == 'us'][0]]), 3), top=top, mos=round(float(mos(t, 16000)), 2), s=round(len(x) / 16000, 1))
            rows.append(r); print('##', *r.values(), flush=True)
        json.dump(rows, open(f'{out}/acentos.json', 'w'), indent=1)


main()

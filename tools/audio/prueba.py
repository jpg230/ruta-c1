"""Compara modelos de voz con un mismo diálogo.

    python prueba.py disenar SALIDA            crea voces de referencia británicas (Qwen3-TTS VoiceDesign)
    python prueba.py MODELO REFERENCIAS SALIDA  qwen-0.6 | qwen-1.7 | chatterbox | turbo
    python prueba.py medir CARPETA...           naturalidad (UTMOS), entonación, acento y fidelidad al guion
"""
import glob, json, os, sys, time
import numpy as np
import soundfile as sf

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
REF = "Well, I wasn't sure what to expect, to be honest. But once we'd got started, I found I was actually enjoying it, and, you know, I'd happily do the whole thing again."
VOICES = {
    'W': "A British woman in her late thirties with a natural modern Southern English accent. Warm, relaxed and slightly wry, chatting to a colleague; conversational rhythm, not a presenter.",
    'M': "A British man in his forties with a natural modern Southern English accent. Friendly, mid-to-low pitch, chatting casually to a colleague; conversational rhythm, not a presenter.",
}


def script():
    ex = json.load(open(os.path.join(ROOT, 'content/exercises/lis1-001.json'), encoding='utf8'))
    return ex['extracts'][0]['script']


def seed(n):
    import torch
    torch.manual_seed(n); np.random.seed(n)


def design(out):
    import torch
    from qwen_tts import Qwen3TTSModel
    m = Qwen3TTSModel.from_pretrained('Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign', device_map='cpu', dtype=torch.float32)
    for k, how in VOICES.items():
        for s in (1, 2, 3, 4):
            seed(s); t = time.time()
            wavs, sr = m.generate_voice_design(text=REF, language='English', instruct=how)
            sf.write(f'{out}/{k}{s}.wav', wavs[0], sr)
            print(k, s, f'{len(wavs[0]) / sr:.1f} s en {time.time() - t:.0f} s', flush=True)


def speak(model, refs, out):
    import torch
    picks = {}
    for k in VOICES:                       # la referencia con acento más británico
        table = json.load(open(f'{refs}/medidas.json')) if os.path.exists(f'{refs}/medidas.json') else {}
        files = sorted(glob.glob(f'{refs}/{k}*.wav'))
        picks[k] = max(files, key=lambda f: table.get(os.path.basename(f), {}).get('total', 0))
    print(picks)
    if model.startswith('qwen'):
        from qwen_tts import Qwen3TTSModel
        m = Qwen3TTSModel.from_pretrained(f"Qwen/Qwen3-TTS-12Hz-{model[5:]}B-Base", device_map='cpu', dtype=torch.float32)
        prompt = {k: m.create_voice_clone_prompt(ref_audio=f, ref_text=REF) for k, f in picks.items()}
        def say(t, k):
            w, sr = m.generate_voice_clone(text=t, language='English', voice_clone_prompt=prompt[k])
            return w[0], sr
    else:
        if model == 'turbo':
            from chatterbox.tts_turbo import ChatterboxTurboTTS as T
        else:
            from chatterbox.tts import ChatterboxTTS as T
        m = T.from_pretrained(device='cpu')
        def say(t, k):
            return m.generate(t, audio_prompt_path=picks[k]).squeeze(0).numpy(), m.sr
    parts, spent, length = [], 0, 0
    for i, turn in enumerate(script()):
        seed(7); t = time.time()
        w, sr = say(turn['t'], turn['s'])
        spent += time.time() - t; length += len(w) / sr
        sf.write(f"{out}/{i:02d}-{turn['s']}.wav", w, sr)
        parts += [w, np.zeros(int(sr * .35), dtype=np.float32)]
        print(i, f'{len(w) / sr:.1f} s en {time.time() - t:.0f} s', flush=True)
    sf.write(f'{out}/dialogo.wav', np.concatenate(parts), sr)
    print(f'{model}: {spent / length:.1f} s de cálculo por segundo de audio')


def measure(folders):
    import librosa, torch
    from faster_whisper import WhisperModel
    from speechbrain.inference.classifiers import EncoderClassifier
    sys.path.insert(0, os.path.dirname(__file__))
    from generate import compare, words
    mos = torch.hub.load('tarepan/SpeechMOS:v1.2.0', 'utmos22_strong', trust_repo=True)
    accent = EncoderClassifier.from_hparams(source='Jzuluaga/accent-id-commonaccent_ecapa', savedir='acento')
    labels = [accent.hparams.label_encoder.ind2lab[i] for i in range(len(accent.hparams.label_encoder.ind2lab))]
    ear = WhisperModel('small.en', device='cpu', compute_type='int8')
    lines = script()
    for folder in folders:
        table = {}
        for f in sorted(glob.glob(f'{folder}/*.wav')):
            name = os.path.basename(f)
            if name == 'dialogo.wav': continue
            x, _ = librosa.load(f, sr=16000)
            said = lines[int(name[:2])]['t'] if name[:2].isdigit() else REF
            heard = ' '.join(s.text for s in ear.transcribe(x, language='en')[0])
            f0 = librosa.pyin(x, fmin=65, fmax=400, sr=16000)[0]; f0 = f0[~np.isnan(f0)]
            p = accent.classify_batch(torch.tensor(x)[None])[0][0].softmax(0) if len(x) > 32000 else None
            uk = float(p[labels.index('england')]) if p is not None else None
            top = labels[int(p.argmax())] if p is not None else '-'
            m = float(mos(torch.tensor(x)[None], 16000))
            table[name] = {'mos': round(m, 2), 'tono': round(float(np.std(12 * np.log2(f0 / np.median(f0)))), 2) if len(f0) else 0, 'inglaterra': uk, 'acento': top,
                           'wer': round(compare(words(said), words(heard))[0], 3), 'ppm': round(len(words(said)) / len(x) * 16000 * 60), 'total': m + (1.5 * uk if uk is not None else 0)}
            print(folder, name, table[name], flush=True)
        json.dump(table, open(f'{folder}/medidas.json', 'w'), indent=1)
        v = [r for r in table.values()]
        print(f"== {folder}: naturalidad {np.mean([r['mos'] for r in v]):.2f} · entonación {np.mean([r['tono'] for r in v]):.2f} · error {np.mean([r['wer'] for r in v]):.1%} · acentos {[r['acento'] for r in v]}")


if __name__ == '__main__':
    cmd, *rest = sys.argv[1:]
    if cmd == 'medir': measure(rest)
    else:
        os.makedirs(rest[-1], exist_ok=True)
        design(rest[0]) if cmd == 'disenar' else speak(cmd, rest[0], rest[1])

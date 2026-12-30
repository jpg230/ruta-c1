"""Compara maneras de dar más emoción a las voces.

    python emocion.py qwen|chatter|turbo|cosy SALIDA    genera las muestras
    python acentos.py medir SALIDA                      las mide (entonación, fidelidad, acento, naturalidad)
    python emocion.py animo SALIDA                      probabilidad de alegría, neutralidad, enfado y tristeza
    python emocion.py mezcla|mezcla2 SALIDA              Qwen imitando una toma emotiva de Chatterbox (en antes/), y Chatterbox en frases nuevas
    python emocion.py parecido SALIDA                   si cada toma sigue sonando a la misma persona
"""
import glob, json, os, sys
import numpy as np
import soundfile as sf

HERE = os.path.dirname(os.path.abspath(__file__))
VOICES = ['p257', 'p276', 'p254', 'p243']
LINES = {
    'alegre': "Oh, it was brilliant! Honestly, I couldn't stop laughing. We'd only gone in to get out of the rain, and we ended up staying for the whole afternoon!",
    'guasa': "And I turned round, and there he was, my own dad, dressed as a carrot! In front of the whole school. I mean, what do you say to that?",
    'enfado': "No, I'm sorry, that's just not good enough. Three weeks, they said. Three weeks! And nobody even bothered to pick up the phone.",
}

NEW = {
    'alegre2': ('alegre', "You'll never guess what happened! They rang me this morning, and I've got it! I start in September. I'm absolutely over the moon!"),
    'guasa': ('alegre', LINES['guasa']),
    'enfado2': ('enfado', "Well, I think it's a disgrace, frankly. We paid for a sea view, and what did we get? A car park. And then he had the nerve to charge us extra for it!"),
}


def save(out, name, x, sr, text):
    sf.write(f'{out}/{name}.wav', np.asarray(x, dtype=np.float32).squeeze(), sr)
    open(f'{out}/{name}.txt', 'w').write(text)
    print(name, flush=True)


def ref(v): return f'{HERE}/voces/{v}.wav'


def main():
    cmd, out = sys.argv[1:]
    os.makedirs(out, exist_ok=True)
    if cmd == 'animo':
        from speechbrain.inference.interfaces import foreign_class
        m = foreign_class(source='speechbrain/emotion-recognition-wav2vec2-IEMOCAP', pymodule_file='custom_interface.py', classname='CustomEncoderWav2vec2Classifier')
        rows = {}
        for f in sorted(glob.glob(f'{out}/*.wav')):
            p = m.classify_file(f)[0][0]
            rows[os.path.basename(f)] = {l: round(float(p[i]), 2) for i, l in enumerate(['neu', 'ang', 'hap', 'sad'])}
            print('@@', os.path.basename(f), rows[os.path.basename(f)], flush=True)
        json.dump(rows, open(f'{out}/animo.json', 'w'), indent=1)
        return
    if cmd == 'parecido':
        import librosa, torch
        from speechbrain.inference.speaker import EncoderClassifier
        m = EncoderClassifier.from_hparams(source='speechbrain/spkrec-ecapa-voxceleb', savedir='locutor')
        def emb(f): return torch.nn.functional.normalize(m.encode_batch(torch.tensor(librosa.load(f, sr=16000)[0])[None]).squeeze(), dim=0)
        files = sorted(glob.glob('antes/*.wav') + glob.glob(f'{out}/*.wav'))
        E = {f: emb(f) for f in files}
        name = lambda f: os.path.basename(f)[:-4].split('-')
        base = {v: torch.nn.functional.normalize(sum(E[f] for f in files if name(f)[:2] == ['q09', v]), dim=0) for v in VOICES}
        rows = {os.path.basename(f): {'misma': round(float(E[f] @ base[name(f)[1]]), 3), 'otra': round(max(float(E[f] @ base[v]) for v in VOICES if v != name(f)[1]), 3)} for f in files}
        for k, r in rows.items(): print('%%', k, r, flush=True)
        json.dump(rows, open(f'{out}/parecido.json', 'w'), indent=1)
        return
    import torch
    if cmd == 'mezcla':
        from qwen_tts import Qwen3TTSModel
        m = Qwen3TTSModel.from_pretrained('Qwen/Qwen3-TTS-12Hz-1.7B-Base', device_map='cpu', dtype=torch.float32)
        for v in VOICES:
            for mood, (like, text) in NEW.items():
                f = f'antes/c08-{v}-{like}-1'
                for name in ('q09', 'qx', 'qi'):
                    p = m.create_voice_clone_prompt(ref_audio=ref(v) if name == 'q09' else f + '.wav', ref_text=LINES[like], x_vector_only_mode=name != 'qi')
                    for s in range(2):
                        torch.manual_seed(s); np.random.seed(s)
                        w, sr = m.generate_voice_clone(text=text, language='English', voice_clone_prompt=p)
                        save(out, f'{name}-{v}-{mood}-{s}', w[0], sr, text)
    elif cmd == 'mezcla2':
        from chatterbox.tts import ChatterboxTTS
        m = ChatterboxTTS.from_pretrained(device='cpu')
        for v in VOICES:
            for mood, (_, text) in NEW.items():
                for name, x in (('c065', .65), ('c08', .8)):
                    for s in range(2):
                        torch.manual_seed(s); np.random.seed(s)
                        save(out, f'{name}-{v}-{mood}-{s}', m.generate(text, audio_prompt_path=ref(v), exaggeration=x, cfg_weight=.4).numpy(), m.sr, text)
    elif cmd == 'qwen':
        from qwen_tts import Qwen3TTSModel
        m = Qwen3TTSModel.from_pretrained('Qwen/Qwen3-TTS-12Hz-1.7B-Base', device_map='cpu', dtype=torch.float32)
        for v in VOICES:
            p = m.create_voice_clone_prompt(ref_audio=ref(v), ref_text=open(ref(v)[:-4] + '.txt').read().strip(), x_vector_only_mode=True)
            for mood, text in LINES.items():
                for name, kw in (('q09', {}), ('q12', dict(temperature=1.2))):
                    for s in range(3):
                        torch.manual_seed(s); np.random.seed(s)
                        w, sr = m.generate_voice_clone(text=text, language='English', voice_clone_prompt=p, **kw)
                        save(out, f'{name}-{v}-{mood}-{s}', w[0], sr, text)
    elif cmd in ('chatter', 'turbo'):
        if cmd == 'chatter':
            from chatterbox.tts import ChatterboxTTS
            m = ChatterboxTTS.from_pretrained(device='cpu')
            sets = {'c05': dict(exaggeration=.5, cfg_weight=.5), 'c08': dict(exaggeration=.8, cfg_weight=.4), 'c11': dict(exaggeration=1.1, cfg_weight=.3)}
        else:
            from chatterbox.tts_turbo import ChatterboxTurboTTS
            m = ChatterboxTurboTTS.from_pretrained(device='cpu')
            sets = {'t08': {}}
        for v in VOICES:
            for mood, text in LINES.items():
                for name, kw in sets.items():
                    for s in range(2):
                        torch.manual_seed(s); np.random.seed(s)
                        save(out, f'{name}-{v}-{mood}-{s}', m.generate(text, audio_prompt_path=ref(v), **kw).numpy(), m.sr, text)
    elif cmd == 'cosy':
        sys.path[:0] = ['CosyVoice', 'CosyVoice/third_party/Matcha-TTS']
        from cosyvoice.cli.cosyvoice import AutoModel
        m = AutoModel(model_dir='modelos/cosy3')
        how = {'alegre': '请非常开心地说一句话。', 'guasa': '请非常开心地说一句话。', 'enfado': '请非常生气地说一句话。'}
        for v in VOICES:
            for mood, text in LINES.items():
                for s in range(2):
                    for name in ('i3', 'z3'):
                        torch.manual_seed(s); np.random.seed(s)
                        if name == 'i3': g = m.inference_instruct2(text, f'You are a helpful assistant. {how[mood]}<|endofprompt|>', ref(v), stream=False)
                        else: g = m.inference_cross_lingual('You are a helpful assistant.<|endofprompt|>' + text, ref(v), stream=False)
                        save(out, f'{name}-{v}-{mood}-{s}', torch.cat([j['tts_speech'] for j in g], 1).numpy(), m.sample_rate, text)


main()

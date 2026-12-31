"""Prepara, para cada voz, una muestra alegre y otra molesta. Qwen3-TTS toma de ellas el timbre y el ánimo.

    python emocion.py tomas SALIDA VOZ        varias tomas emotivas con Chatterbox (MIT) imitando a tools/audio/voces/VOZ.wav
    python emocion.py elegir TOMAS SALIDA     mide las tomas y se queda con la mejor de cada voz y ánimo
    python emocion.py probar MUESTRAS SALIDA N   frases nuevas con Qwen y esas muestras, y sin ellas (reparto N de 4)
    python emocion.py medir SALIDA            alegría, energía, tono positivo y parecido con la voz original
"""
import glob, json, os, shutil, sys
import numpy as np
import soundfile as sf

HERE = os.path.dirname(os.path.abspath(__file__))
VOICES = sorted(os.path.basename(f)[:-4] for f in glob.glob(f'{HERE}/voces/p???.wav'))
SAY = {
    'alegre': [
        "Oh, it was brilliant! Honestly, I couldn't stop laughing. We'd only gone in to get out of the rain, and we ended up staying for the whole afternoon!",
        "Oh, that's wonderful news! I'm so pleased for you, I really am. We've got to celebrate. Come round on Friday, and I'll make that chocolate cake you like!",
    ],
    'molesto': [
        "No, I'm sorry, that's just not good enough. Three weeks, they said. Three weeks! And nobody even bothered to pick up the phone.",
        "Well, I think it's ridiculous, frankly. I've asked them again and again to turn it down, and do they listen? Of course they don't!",
    ],
}
TEST = {
    'alegre': ["You'll never guess what happened! They rang me this morning, and I've got it! I start in September. I'm absolutely over the moon!",
               "And I turned round, and there he was, my own dad, dressed as a carrot! In front of the whole school. I mean, what do you say to that?"],
    'molesto': ["Well, I think it's a disgrace. We paid for a sea view, and what did we get? A car park. And then he had the nerve to charge us extra for it!"],
}


def measure(files):
    """hap: probabilidad de alegría; energia y positivo: de 0 a 1; misma: parecido con la voz de referencia."""
    import librosa, torch
    import torch.nn as nn
    from speechbrain.inference.interfaces import foreign_class
    from speechbrain.inference.speaker import EncoderClassifier
    from transformers import Wav2Vec2FeatureExtractor
    from transformers.models.wav2vec2.modeling_wav2vec2 import Wav2Vec2Model, Wav2Vec2PreTrainedModel

    class Head(nn.Module):
        def __init__(self, c):
            super().__init__()
            self.dense, self.dropout, self.out_proj = nn.Linear(c.hidden_size, c.hidden_size), nn.Dropout(c.final_dropout), nn.Linear(c.hidden_size, c.num_labels)
        def forward(self, x): return self.out_proj(torch.tanh(self.dense(x)))

    class Dimensions(Wav2Vec2PreTrainedModel):
        def __init__(self, c):
            super().__init__(c)
            self.wav2vec2, self.classifier = Wav2Vec2Model(c), Head(c)
            self.init_weights()
        def forward(self, x): return self.classifier(self.wav2vec2(x)[0].mean(1))

    name = 'audeering/wav2vec2-large-robust-12-ft-emotion-msp-dim'      # solo para medir; no interviene en los audios
    dims, prep = Dimensions.from_pretrained(name).eval(), Wav2Vec2FeatureExtractor.from_pretrained(name)
    cats = foreign_class(source='speechbrain/emotion-recognition-wav2vec2-IEMOCAP', pymodule_file='custom_interface.py', classname='CustomEncoderWav2vec2Classifier')
    who = EncoderClassifier.from_hparams(source='speechbrain/spkrec-ecapa-voxceleb', savedir='locutor')
    load = lambda f: librosa.load(f, sr=16000)[0]
    emb = lambda f: torch.nn.functional.normalize(who.encode_batch(torch.tensor(load(f))[None]).squeeze(), dim=0)
    base = {v: emb(f'{HERE}/voces/{v}.wav') for v in VOICES}
    rows = {}
    for f in sorted(files):
        x, v = load(f), next(p for p in os.path.basename(f)[:-4].split('-') if p in VOICES)
        with torch.no_grad():
            a, _, p = dims(torch.tensor(prep(x, sampling_rate=16000).input_values[0])[None])[0].tolist()
            c = cats.classify_file(f)[0][0].tolist()
            e = emb(f)
        r = {'neu': c[0], 'ang': c[1], 'hap': c[2], 'energia': a, 'positivo': p, 'misma': float(e @ base[v]), 'otra': max(float(e @ base[o]) for o in VOICES if o != v), 's': len(x) / 16000}
        rows[os.path.basename(f)] = {k: round(n, 3) for k, n in r.items()}
        print('@@', os.path.basename(f), rows[os.path.basename(f)], flush=True)
    return rows


def main():
    cmd, *a = sys.argv[1:]
    out = a[1] if cmd in ('elegir', 'probar') else a[0]
    os.makedirs(out, exist_ok=True)
    if cmd == 'tomas':
        import torch
        from chatterbox.tts import ChatterboxTTS
        m = ChatterboxTTS.from_pretrained(device='cpu')
        for mood, lines in SAY.items():
            for i, text in enumerate(lines):
                for s in range(3):
                    torch.manual_seed(s); np.random.seed(s)
                    x = m.generate(text, audio_prompt_path=f'{HERE}/voces/{a[1]}.wav', exaggeration=.8, cfg_weight=.4)
                    f = f'{out}/{a[1]}-{mood}-{i}{s}'
                    sf.write(f + '.wav', x.numpy().squeeze(), m.sr); open(f + '.txt', 'w').write(text)
                    print(f, flush=True)
    elif cmd == 'elegir':
        rows = measure(glob.glob(f'{a[0]}/*.wav'))
        json.dump(rows, open(f'{out}/tomas.json', 'w'), indent=1)
        for v in VOICES:
            for mood in SAY:
                mine = {f: r for f, r in rows.items() if f.startswith(f'{v}-{mood}-')}
                if not mine: continue
                top = max(r['misma'] for r in mine.values())
                # La que mejor transmite el ánimo entre las que siguen sonando a la misma persona.
                def score(r): return r['energia'] + (r['positivo'] + r['hap'] * .3 if mood == 'alegre' else -r['positivo'] + r['ang'] * .3) - (2 if r['misma'] < top - .12 or r['s'] > 16 else 0)
                f = max(mine, key=lambda f: score(mine[f]))
                for ext in ('.wav', '.txt'): shutil.copy(f'{a[0]}/{f[:-4]}{ext}', f'{out}/{v}-{mood}{ext}')
                print('%%', v, mood, f, mine[f], flush=True)
    elif cmd == 'probar':
        import torch
        from qwen_tts import Qwen3TTSModel
        m = Qwen3TTSModel.from_pretrained('Qwen/Qwen3-TTS-12Hz-1.7B-Base', device_map='cpu', dtype=torch.float32)
        for v in [v for v in VOICES if os.path.exists(f'{a[0]}/{v}-alegre.wav')][int(a[2])::4]:
            for name, ref in [('base', f'{HERE}/voces/{v}')] + [(mood, f'{a[0]}/{v}-{mood}') for mood in TEST]:
                p = m.create_voice_clone_prompt(ref_audio=ref + '.wav', ref_text=open(ref + '.txt').read().strip(), x_vector_only_mode=True)
                for mood, lines in TEST.items():
                    if name not in ('base', mood): continue
                    for i, text in enumerate(lines):
                        for s in range(2):
                            torch.manual_seed(s); np.random.seed(s)
                            w, sr = m.generate_voice_clone(text=text, language='English', voice_clone_prompt=p)
                            f = f"{out}/{'n' if name == 'base' else 'e'}-{v}-{mood}-{i}{s}"
                            sf.write(f + '.wav', w[0], sr); open(f + '.txt', 'w').write(text)
                            print(f, flush=True)
    elif cmd == 'medir':
        json.dump(measure(glob.glob(f'{out}/*.wav')), open(f'{out}/animo.json', 'w'), indent=1)


if __name__ == '__main__':
    main()

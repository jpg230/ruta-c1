"""Genera los audios de Listening con Qwen3-TTS y los comprueba con Whisper.

    python generate.py --list                       identificadores pendientes, en JSON
    python generate.py SALIDA [--only id1,id2] [--force]
    python generate.py SALIDA --merge PARTES        une lo generado por separado

Cada voz imita una muestra de tools/audio/voces (corpus VCTK, CC BY 4.0). Cada intervención se transcribe
al momento y se repite con otra semilla si no coincide con el guion o tiene un ritmo anómalo.

Lee content/exercises/lis*.json. Solo regenera un audio si su guion o sus voces han cambiado
(se compara la huella con public/audio/manifest.json).
"""
import argparse, glob, hashlib, json, os, random, re, shutil, subprocess
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
RATE = 24000
VERSION = 5          # súbelo para regenerar todo
ANNOUNCER = 'p228'
MODEL = 'Qwen/Qwen3-TTS-12Hz-1.7B-Base'
TAKES = 4
X_VECTOR = True     # solo se toma el timbre de la muestra; la entonación la pone el modelo, que suena más viva
# De la muestra se toma también el ánimo: cada voz tiene una alegre y otra molesta (emocion.py).
MOODS = {'alegre': 'alegre', 'divertido': 'alegre', 'molesto': 'molesto'}
NUMBERS = ['zero', 'one', 'two', 'three', 'four', 'five']


def tracks():
    for path in sorted(glob.glob(os.path.join(ROOT, 'content/exercises/lis*.json'))):
        ex = json.load(open(path, encoding='utf8'))
        for part in ex['extracts'] if ex['part'] == 'lis1' else [ex]:
            yield {'id': part['audio'], 'part': ex['part'], 'speakers': part['speakers'], 'script': part['script']}
    for part in json.load(open(os.path.join(ROOT, 'content/level-test.json'), encoding='utf8'))['listening']:
        yield {'id': part['audio'], 'part': 'nivel', 'speakers': part['speakers'], 'script': part['script']}


def fingerprint(t):
    return hashlib.sha256(json.dumps([VERSION, t], sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:16]


def sample(voice, mood):
    return f'{voice}-{MOODS[mood]}' if mood in MOODS else voice


def silence(seconds):
    return np.zeros(int(RATE * seconds), dtype=np.float32)


def trim(x, threshold=0.006, keep=0.045):
    loud = np.flatnonzero(np.abs(x) > threshold)
    if not len(loud):
        return x
    k = int(RATE * keep)
    return x[max(0, loud[0] - k): loud[-1] + k]


def level(x, target=0.075):
    """Iguala el volumen de las voces."""
    voiced = x[np.abs(x) > 0.01]
    rms = np.sqrt(np.mean(voiced ** 2)) if len(voiced) else 1
    x = x * (target / max(rms, 1e-4))
    peak = np.max(np.abs(x))
    return x * (0.94 / peak) if peak > 0.94 else x


class Voice:
    def __init__(self, ear):
        import torch
        from qwen_tts import Qwen3TTSModel
        self.torch, self.ear, self.prompts, self.notes = torch, ear, {}, []
        self.model = Qwen3TTSModel.from_pretrained(MODEL, device_map='cpu', dtype=torch.float32)

    def prompt(self, voice):
        if voice not in self.prompts:
            ref = os.path.join(ROOT, 'tools/audio/voces', voice)
            self.prompts[voice] = self.model.create_voice_clone_prompt(ref_audio=ref + '.wav', ref_text=open(ref + '.txt', encoding='utf8').read().strip(), x_vector_only_mode=X_VECTOR)
        return self.prompts[voice]

    def say(self, text, voice, speed, target=None):
        """Una intervención completa. Se queda con la primera toma buena o, si no la hay, con la mejor."""
        import librosa
        target = target or text
        best, n = None, len(words(target))
        for take in range(TAKES):
            self.torch.manual_seed(100 + take); np.random.seed(100 + take)
            w, rate = self.model.generate_voice_clone(text=text, language='English', voice_clone_prompt=self.prompt(voice))
            assert rate == RATE
            x = trim(np.asarray(w[0], dtype=np.float32), 0.01)
            heard = ' '.join(s.text for s in self.ear.transcribe(librosa.resample(x, orig_sr=RATE, target_sr=16000), language='en', beam_size=5, condition_on_previous_text=False)[0])
            wer, diffs = compare(words(target), words(heard))
            wpm = n / (len(x) / RATE) * 60
            odd = n > 7 and not 125 <= wpm <= (245 if n <= 20 else 210) or n <= 7 and len(x) / RATE > 1.6 + n * 0.75 or longest_silence(x) > 1.2
            score = wer + (0.2 if odd else 0)
            if best is None or score < best[0]: best = (score, x, diffs, take)
            if wer <= max(0.02, 1.01 / max(n, 1) if n > 25 else 0) and not odd: break
        if best[0] > 0: self.notes.append(f"toma {best[3] + 1}, {best[0]:.2f}: {' | '.join(best[2])}")
        x = best[1]
        if speed != 1: x = librosa.effects.time_stretch(x, rate=speed)
        return level(x)


def build(t, voice):
    rnd = random.Random(t['id'])
    pieces, starts, at, samples = [silence(0.4)], [], RATE * 0.4, {}

    def add(x):
        nonlocal at
        pieces.append(x)
        at += len(x)

    previous = None
    for turn in t['script']:
        who = t['speakers'][turn['s']]
        if t['part'] == 'lis4':
            if previous:
                add(silence(2.6))
            add(voice.say(f"Speaker {NUMBERS[int(turn['s'])]}.", ANNOUNCER, 1.0))
            add(silence(1.4))
        elif previous:
            add(silence(turn.get('gap', rnd.uniform(0.22, 0.5))))
        starts.append(round(at / RATE, 2))
        spoken = voice.say(turn.get('say', turn['t']), sample(who['voice'], turn.get('mood')), who.get('speed', 1.0), turn['t'])
        add(spoken)
        if len(spoken) > len(samples.get(turn['s'], [])): samples[turn['s']] = spoken
        previous = turn['s']
    add(silence(0.6))
    return np.concatenate(pieces), starts, samples


def words(text):
    text = text.lower().replace('’', "'").replace('‘', "'")
    text = re.sub(r'\b(a)\.?\s?m\.?(?=\s)', 'am', text)
    small = 'zero one two three four five six seven eight nine ten eleven twelve'.split()
    text = re.sub(r'\b(\d{1,2})\b', lambda m: small[int(m[1])] if int(m[1]) < 13 else m[1], text)
    text = re.sub(r"[^a-z0-9' ]+", ' ', text)
    for a, b in ((r'(\w{2})is(e|ed|es|ing|ation)\b', r'\1iz\2'), (r'our(ed|s|ing|ful|ite)?\b', r'or\1'), (r'(cent|theat|met|lit|fib)re', r'\1er'), (r'draught', 'draft'), (r'll(ed|ing|er)\b', r'l\1')):
        text = re.sub(a, b, text)        # Whisper escribe a la americana: se iguala en los dos lados
    drop = {'er', 'um', 'uh', 'hm', 'mm', 'oh', 'erm', 'hmm', 'mmm', 'ah'}
    return [w.strip("'") for w in text.split() if w.strip("'") and w.strip("'") not in drop]


def compare(a, b):
    """Tasa de error de palabra y lista de diferencias."""
    import difflib
    m = difflib.SequenceMatcher(None, a, b, autojunk=False)
    diffs, errors = [], 0
    for op, i1, i2, j1, j2 in m.get_opcodes():
        if op == 'replace' and any(w[0].isdigit() for w in b[j1:j2]): continue    # «forty» y «40»
        if op != 'equal' and ''.join(a[i1:i2]) != ''.join(b[j1:j2]):
            errors += max(i2 - i1, j2 - j1)
            diffs.append(f"{' '.join(a[i1:i2]) or '∅'} → {' '.join(b[j1:j2]) or '∅'}")
    return errors / max(1, len(a)), diffs


def longest_silence(x):
    quiet = np.abs(x) < 0.004
    best = run = 0
    step = RATE // 100
    for i in range(0, len(x) - step, step):
        run = run + 1 if quiet[i:i + step].all() else 0
        best = max(best, run)
    return best / 100


def decode(mp3):
    """Lee el MP3 ya codificado, a 16 kHz, que es lo que espera Whisper."""
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', mp3, '-f', 'f32le', '-ac', '1', '-ar', '16000', '-'], check=True, capture_output=True).stdout
    return np.frombuffer(raw, np.float32)


EXPECTED = {'nivel': (35, 80), 'lis1': (45, 100), 'lis2': (150, 235), 'lis3': (200, 330), 'lis4': (150, 270)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('out', nargs='?', default='salida')
    ap.add_argument('--list', action='store_true')
    ap.add_argument('--merge')
    ap.add_argument('--only', default='')
    ap.add_argument('--force', action='store_true')
    ap.add_argument('--whisper', default='small.en')
    a = ap.parse_args()
    path = os.path.join(ROOT, 'public/audio/manifest.json')
    manifest = json.load(open(path, encoding='utf8')) if os.path.exists(path) else {}
    only = {x for x in a.only.split(',') if x}
    todo = [t for t in tracks() if (t['id'] in only if only else a.force or manifest.get(t['id'], {}).get('hash') != fingerprint(t))]
    manifest = {k: v for k, v in manifest.items() if k in {t['id'] for t in tracks()}}
    if a.list: return print(json.dumps([t['id'] for t in todo]))
    os.makedirs(a.out, exist_ok=True)
    if a.merge:
        report = []
        for part in sorted(glob.glob(os.path.join(a.merge, '*'))):
            mine = json.load(open(os.path.join(part, 'report.json'), encoding='utf8'))
            made = json.load(open(os.path.join(part, 'manifest.json'), encoding='utf8'))
            report += mine
            for r in mine:
                manifest[r['id']] = made[r['id']]
                shutil.copy(os.path.join(part, r['id'] + '.mp3'), a.out)
            shutil.copytree(os.path.join(part, 'muestras'), os.path.join(a.out, 'muestras'), dirs_exist_ok=True)
        json.dump(manifest, open(os.path.join(a.out, 'manifest.json'), 'w', encoding='utf8', newline='\n'), indent=1, sort_keys=True)
        json.dump(report, open(os.path.join(a.out, 'report.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=1)
        return print(f"{len(report)} unidos, con avisos: {[r['id'] for r in report if r['problems']]}")
    if not todo:
        print('No hay audios que generar.')
    else:
        import lameenc
        from faster_whisper import WhisperModel
        ear = WhisperModel(a.whisper, device='cpu', compute_type='int8')
        voice = Voice(ear)
    report, failed = [], []
    for t in todo:
        voice.notes = []
        audio, starts, samples = build(t, voice)
        import soundfile
        os.makedirs(os.path.join(a.out, 'muestras'), exist_ok=True)
        for s, x in samples.items(): soundfile.write(os.path.join(a.out, 'muestras', f"{t['id']}-{t['speakers'][s]['voice']}.wav"), x[:RATE * 14], RATE)
        seconds = len(audio) / RATE
        enc = lameenc.Encoder()
        enc.set_bit_rate(64); enc.set_in_sample_rate(RATE); enc.set_channels(1); enc.set_quality(2)
        mp3 = os.path.join(a.out, t['id'] + '.mp3')
        data = enc.encode((audio * 32767).astype(np.int16).tobytes()) + enc.flush()
        open(mp3, 'wb').write(data)
        heard = ' '.join(s.text for s in ear.transcribe(decode(mp3), language='en', beam_size=5, condition_on_previous_text=False)[0])
        said = ' '.join((f"Speaker {NUMBERS[int(x['s'])]}. " if t['part'] == 'lis4' else '') + x['t'] for x in t['script'])
        wer, diffs = compare(words(said), words(heard))
        quiet = longest_silence(audio)
        n = len(words(said))
        problems = []
        lo, hi = EXPECTED[t['part']]
        if not lo <= seconds <= hi: problems.append(f'duración {seconds:.0f} s fuera de {lo}-{hi}')
        if quiet > (3.0 if t['part'] == 'lis4' else 1.4): problems.append(f'silencio de {quiet:.1f} s')
        if wer > 0.06: problems.append(f'diferencias con el guion: {wer:.1%}')
        manifest[t['id']] = {'seconds': round(seconds, 1), 'hash': fingerprint(t), 'turns': starts}
        report.append({'id': t['id'], 'seconds': round(seconds, 1), 'wpm': round(n / seconds * 60), 'silence': quiet, 'wer': round(wer, 4), 'diffs': diffs, 'problems': problems, 'takes': voice.notes})
        if problems: failed.append(t['id'])
        print(('FALLO ' if problems else 'bien  ') + f"{t['id']}  {seconds:.0f} s  {n / seconds * 60:.0f} ppm  silencio {quiet:.1f} s  error {wer:.1%}  {'; '.join(problems)}\n      {' | '.join(diffs)}\n      tomas: {voice.notes}", flush=True)
    json.dump(manifest, open(os.path.join(a.out, 'manifest.json'), 'w', encoding='utf8', newline='\n'), indent=1, sort_keys=True)
    json.dump(report, open(os.path.join(a.out, 'report.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=1)
    print(f'{len(todo)} generados, {len(failed)} con avisos: {failed}')


if __name__ == '__main__':
    main()

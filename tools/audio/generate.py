"""Genera los audios de Listening con Kokoro-82M y los comprueba con Whisper.

    python generate.py SALIDA [--only id1,id2] [--force]

Lee content/exercises/lis*.json. Solo regenera un audio si su guion o sus voces han cambiado
(se compara la huella con public/audio/manifest.json).
"""
import argparse, glob, hashlib, json, os, random, re, subprocess
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
RATE = 24000
VERSION = 3          # súbelo para regenerar todo
ANNOUNCER = 'bf_lily'
NUMBERS = ['zero', 'one', 'two', 'three', 'four', 'five']


def tracks():
    for path in sorted(glob.glob(os.path.join(ROOT, 'content/exercises/lis*.json'))):
        ex = json.load(open(path, encoding='utf8'))
        for part in ex['extracts'] if ex['part'] == 'lis1' else [ex]:
            yield {'id': part['audio'], 'part': ex['part'], 'speakers': part['speakers'], 'script': part['script']}


def fingerprint(t):
    return hashlib.sha256(json.dumps([VERSION, t], sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:16]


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
    def __init__(self, models):
        from kokoro_onnx import Kokoro
        from misaki import en, espeak
        self.k = Kokoro(os.path.join(models, 'kokoro-v1.0.onnx'), os.path.join(models, 'voices-v1.0.bin'))
        self.g2p = {b: en.G2P(trf=False, british=b, fallback=espeak.EspeakFallback(british=b)) for b in (True, False)}

    def phonemes(self, text, voice):
        text = text.replace('’', "'").replace('‘', "'").replace("' ", '" ').replace(" '", ' "')
        return self.g2p[voice[0] == 'b'](text)[0]

    def say(self, text, voice, speed):
        """Una intervención completa, por frases, para que no se corten las largas."""
        sentences = re.findall(r'[^.!?…]+[.!?…]+[\'"’]?\s*|[^.!?…]+$', text)
        groups, current = [], ''
        for s in sentences:
            if current and len(self.phonemes(current + s, voice)) > 330:
                groups.append(current)
                current = s
            else:
                current += s
        groups.append(current)
        out = []
        for g in groups:
            audio, rate = self.k.create(self.phonemes(g.strip(), voice), voice=voice, speed=speed, is_phonemes=True, trim=False)
            assert rate == RATE
            out += [trim(audio), silence(0.26)]
        return level(np.concatenate(out[:-1]))


def build(t, voice):
    rnd = random.Random(t['id'])
    pieces, starts, at = [silence(0.4)], [], RATE * 0.4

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
        add(voice.say(turn.get('say', turn['t']), who['voice'], who.get('speed', 1.0)))
        previous = turn['s']
    add(silence(0.6))
    return np.concatenate(pieces), starts


def words(text):
    text = text.lower().replace('’', "'").replace('‘', "'")
    text = re.sub(r'\b(a)\.?\s?m\.?(?=\s)', 'am', text)
    small = 'zero one two three four five six seven eight nine ten eleven twelve'.split()
    text = re.sub(r'\b(\d{1,2})\b', lambda m: small[int(m[1])] if int(m[1]) < 13 else m[1], text)
    text = re.sub(r"[^a-z0-9' ]+", ' ', text)
    drop = {'er', 'um', 'uh', 'hm', 'mm', 'oh', 'erm', 'hmm', 'mmm', 'ah'}
    return [w.strip("'") for w in text.split() if w.strip("'") and w.strip("'") not in drop]


def compare(a, b):
    """Tasa de error de palabra y lista de diferencias."""
    import difflib
    m = difflib.SequenceMatcher(None, a, b, autojunk=False)
    diffs, errors = [], 0
    for op, i1, i2, j1, j2 in m.get_opcodes():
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


EXPECTED = {'lis1': (45, 100), 'lis2': (150, 235), 'lis3': (200, 330), 'lis4': (150, 270)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('out')
    ap.add_argument('--models', default='models')
    ap.add_argument('--only', default='')
    ap.add_argument('--force', action='store_true')
    ap.add_argument('--whisper', default='small.en')
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    path = os.path.join(ROOT, 'public/audio/manifest.json')
    manifest = json.load(open(path, encoding='utf8')) if os.path.exists(path) else {}
    only = {x for x in a.only.split(',') if x}
    todo = [t for t in tracks() if (t['id'] in only if only else a.force or manifest.get(t['id'], {}).get('hash') != fingerprint(t))]
    manifest = {k: v for k, v in manifest.items() if k in {t['id'] for t in tracks()}}
    if not todo:
        print('No hay audios que generar.')
    else:
        import lameenc
        from faster_whisper import WhisperModel
        voice = Voice(a.models)
        ear = WhisperModel(a.whisper, device='cpu', compute_type='int8')
    report, failed = [], []
    for t in todo:
        audio, starts = build(t, voice)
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
        report.append({'id': t['id'], 'seconds': round(seconds, 1), 'wpm': round(n / seconds * 60), 'silence': quiet, 'wer': round(wer, 4), 'diffs': diffs, 'problems': problems})
        if problems: failed.append(t['id'])
        print(('FALLO ' if problems else 'bien  ') + f"{t['id']}  {seconds:.0f} s  {n / seconds * 60:.0f} ppm  silencio {quiet:.1f} s  error {wer:.1%}  {'; '.join(problems)}\n      {' | '.join(diffs)}", flush=True)
    json.dump(manifest, open(os.path.join(a.out, 'manifest.json'), 'w', encoding='utf8', newline='\n'), indent=1, sort_keys=True)
    json.dump(report, open(os.path.join(a.out, 'report.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=1)
    print(f'{len(todo)} generados, {len(failed)} con avisos: {failed}')


if __name__ == '__main__':
    main()

"""The film's effects, placed on words and levelled against the voice: writes src/films/lava/sound.json for mix.py.
Each cue: file, when its peak (or its start, with at="start") lands, dB against the voice, trim, fade.  python -I scripts/cues.py"""
import os, json, subprocess, re
import numpy as np
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/'
FILM = R + 'src/films/lava/'
SR = 48000
cache = {}
def load(p):
    if p not in cache:
        cache[p] = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout, np.float32)
    return cache[p]
def loudest(x, win=0.3):
    """the loudest 0.3 s, K-weighted (roughly LUFS momentary)"""
    f = np.fft.rfftfreq(len(x), 1 / SR)
    k = (1 / np.sqrt(1 + (45 / np.maximum(f, 1)) ** 4)) * 10 ** (4 / 20 * (1 / (1 + (1500 / np.maximum(f, 1)) ** 2)))
    y = np.fft.irfft(np.fft.rfft(x) * k, len(x)) ** 2
    n = int(win * SR)
    c = np.concatenate([[0], np.cumsum(y)])
    m = (c[n:] - c[:-n]).max() / n if len(y) > n else y.sum() / n
    return -0.7 + 10 * np.log10(m + 1e-12)
def peak(x):
    return int(np.convolve(np.abs(x), np.ones(240) / 240, 'same').argmax()) / SR
VOICE_EQ = 'highpass=f=60,acompressor=threshold=-24dB:ratio=2:attack=10:release=150:knee=6:detection=rms'  # no tone change: a light 2:1 levelling
voice = subprocess.run(['ffmpeg', '-hide_banner', '-i', R + 'public/lava/voice.wav', '-af', VOICE_EQ + ',ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr  # as the mix hears it
V = float(re.findall(r'I:\s+(-?[\d.]+) LUFS', voice)[-1])
C = []
def cue(name, when, db, trim=None, fade=0.05, at='peak'):
    # The numbers below rank the effects against each other; this line sets how loud they all are. Measured with the same
    # tool the references keep their effects 4 to 11 dB under the voice (median): at face value ours sat 0.5 dB under it,
    # and covered the end of the punchline word.
    db = -4 + 0.9 * (db - 1)
    x = load(R + f'public/lava/sfx/{name}.wav')
    if trim: seg = x[int(trim[0] * SR):int(trim[1] * SR)]
    else: seg = x; trim = [0, round(len(x) / SR, 3)]
    pk = (trim[0] + peak(seg)) if at == 'peak' else trim[0]
    C.append([name + '.wav', when, round(pk, 3), round(V + db - loudest(seg), 1), trim, fade])
S = 'start'
# --- act 1: a hose against a volcano
cue('jet', 'He-0.05', -9, [0.0, 2.5], 0.25, S)
cue('hiss', 'watered', -8, [0, 2.4], 1.0)
cue('swish', 'because-0.02', -9)
cue('bubbles', 'about-0.3', -10, [0, 2.4], 0.7, S)
cue('hiss', 'swallow', -10, [0, 1.3], 0.7)
cue('gulls', 'This-0.05', -13, [0, 2.6], 0.9, S)
cue('horn', 'boats-0.1', -9, [0, 1.5], 0.5, S)
cue('grind', 'closes+0.35', -7, None, 0.5)
cue('hiss', 'closes+0.1', -8, [0, 2.2], 1.0)
cue('rush', 'closes+0.45', -7, [0, 2.4], 0.9)
cue('swish', 'The-0.05', -11)
cue('laugh', 'laughing+0.02', -7, [0, 1.05], 0.2, S)
cue('pop', 'sprouts+0.28', -8)
cue('jet', 'He#1-0.05', -10, [0.0, 1.35], 0.25, S)
cue('laugh2', 'keeps-0.05', -13, None, 0.3, S)
# --- act 2: the real plan
cue('dozer', 'So-0.05', -11, [0, 3.0], 0.9, S)
cue('thud', 'wall+0.05', -5)
cue('riser', 'stories+0.1', -10)
cue('snip', 'whole#1-0.12', -5)
cue('cheer', 'whole#1+0.1', -9, [0.0, 2.4], 0.9, S)
cue('hiss', 'Meanwhile+0.2', -9, [0, 2.6], 1.0)
cue('house', 'house', -5)
cue('houses', 'ten', -4)
cue('fireball', 'street-0.1', -5, [0, 1.9], 0.8)
cue('creak', 'morning+0.12', -10, None, 0.1, S)
cue('tin', 'can', -7)
# --- the turn: the patch, the candle, the wall
cue('knocks', 'patch-0.35', -5, None, 0.05, S)
cue('hiss', 'black+0.1', -13, [0, 1.4], 0.8)
cue('match', 'See', -7)
cue('goo', 'runs-0.35', -8, None, 0.2, S)
cue('set', 'Cold+0.12', -7)
cue('jet', 'So#1', -13, [0.0, 2.4], 0.6, S)
cue('grind', 'growing+0.45', -8, None, 0.4)
# --- forty-three pumps
cue('pumps_in', 'Now-0.02', -8, None, 0.1, S)
cue('engine', 'pump-0.6', -11, None, 1.0, S)
cue('gush', 'forty-three-0.12', -9.5, None, 1.0, S)
cue('motor', 'drinking-0.4', -13, [0, 3.0], 1.0, S)
cue('whoosh', "Mine's+0.12", -5)
# --- the piece
cue('snap', 'snaps+0.04', -1)
cue('rocks', 'off+0.1', -8, [0.9, 3.2], 0.9)
cue('baa', 'comes+0.25', -6)
cue('surf', 'comes-0.1', -7, [0.0, 2.9], 0.3, S)
cue('slam', 'slams+0.02', 1)
cue('pebble', 'dead+0.14', -7)
cue('baa', 'dead.e+0.02', -10, [0, 1.0], 0.3)
cue('rush', 'lava#4', -9, [0.2, 3.8], 0.9, S)
cue('swish', 'goes+0.05', -12)
cue('gulls', 'way#1', -16, [0, 1.0], 0.4, S)
cue('trickle', 'the#13', -7, [0, 0.4], 0.1, S)  # gone before the s of "mayor's"
cue('burst', "mayor's+0.06", 1, [0, 0.74], 0.25)
cue('whoosh', "mayor's+0.5", -6, [0, 0.62], 0.12)
# A softly spoken word mustn't sit under an effect: where the effects come within 9 dB of the voice in the speech band,
# they dip for that word, 8 dB at the most.
W = json.load(open(FILM + 'words.json'))
def when(v):
    m = re.fullmatch(r'(.+?)(?:#(\d+))?(\.e)?([+-]\d*\.?\d+)?', v)
    q = [x for x in W if x['w'] == m[1]][int(m[2] or 0)]
    return (q['e'] if m[3] else q['s']) + float(m[4] or 0)
fx = np.zeros(int((W[-1]['e'] + 2) * SR))
for name, t, pk, g, (a, b), fade in C:
    y = load(R + 'public/lava/sfx/' + name)[int(a * SR):int(b * SR)] * 10 ** (g / 20)
    y = y * np.clip((len(y) - np.arange(len(y))) / max(1, fade * SR), 0, 1)
    i = int(max(0, when(t) - (pk - a)) * SR); y = y[:max(0, len(fx) - i)]; fx[i:i + len(y)] += y
vo = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', R + 'public/lava/voice.wav', '-af', VOICE_EQ, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout, np.float32)
def speech(x):
    f = np.fft.rfftfreq(len(x), 1 / SR); return np.fft.irfft(np.fft.rfft(x) * ((f > 300) & (f < 4000)), len(x))
vs, fs = speech(vo.astype(float)), speech(fx)
def level(x, a, b): return 10 * np.log10(np.mean(x[int(a * SR):int(b * SR)] ** 2) + 1e-12)
D = []
for w in W:
    a, b = w['s'], max(w['e'], w['s'] + 0.06)
    need = 9 - (level(vs, a, min(b, len(vs) / SR)) - level(fs, a, b))
    if need > 0.5: D.append([round(a, 2), round(b, 2), round(min(need, 8), 1), w['w']])
print(len(D), 'words get a dip in the effects:', ', '.join(f'{d[3]} {d[0]:.1f}s -{d[2]}' for d in D))
J = {'end': 'last+0.5', 'music': 'music.mp3', 'music_start': 0, 'bed_under': 18.5, 'voice_eq': VOICE_EQ, 'lufs': -14, 'ceiling_db': -1.8, 'fx_dips': [d[:3] for d in D], 'events': C}
s = json.dumps(J, indent=1)
s = re.sub(r'\[\s+("[^"]+"),\s+("[^"]+"),\s+([-\d.]+),\s+([-\d.]+),\s+\[\s+([-\d.]+),\s+([-\d.]+)\s+\],\s+([-\d.]+)\s+\]', r'[\1, \2, \3, \4, [\5, \6], \7]', s)
s = re.sub(r'\[\s+([-\d.]+),\s+([-\d.]+),\s+([-\d.]+)\s+\]', r'[\1, \2, \3]', s)
open(FILM + 'sound.json', 'w').write(s + '\n')
print(len(C), 'effects,', f'voice {V} LUFS')
for c in C: print(f'{c[0]:13s} {c[1]:18s} gain {c[3]:6.1f}  {c[4]}')

"""Rides the narrator's level line by line (a dB or two): softer into a reveal, stronger on the hits. Timing untouched.
python -I scripts/ride.py [in out]   public/lava/voice_flat.wav -> public/lava/voice.wav (the brighter one: voice_bright.wav voice_alt.wav)"""
import os, json, subprocess, sys
import numpy as np
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/'; P = R + 'public/lava/'
SRC, DST = (sys.argv[1:] + ['voice_flat.wav', 'voice.wav'])[:2] if len(sys.argv) != 2 else sys.exit('two names, or none')
W = json.load(open(R + 'src/films/lava/words.json'))
def at(w, n=0): return [q for q in W if q['w'] == w][n]['s']
L = [(0, 4.5), (at('watered'), 0.6), (at('This'), -1.0), (at('If'), 0.8), (at('The'), 0), (at('Let'), 1.0), (at('He', 1), -1.8), (at('So'), 0), (at('eight'), 1.2), (at('Meanwhile'), -1.8),
     (at('The', 1), 0), (at('then'), 0.7), (at('then', 1), 1.4), (at('one', 3), -2.6), (at('But'), -1.6), (at('The', 2), -0.2), (at('and', 6) if len([q for q in W if q['w'] == 'and']) > 6 else at('behind'), 0.4),
     (at('See'), -1.2), (at('Hot'), -0.4), (at('Cold'), 0.4), (at('So', 1), -0.3), (at("He's"), 1.2), (at('Now'), 0), (at('forty-three'), 1.0), (at('The', 3), -1.6), (at("Mine's"), 0.8),
     (at('Then'), -2.6), (at('piece'), -0.6), (at('snaps'), 1.4), (at('straight'), 1.6), (at('It'), 2.2), (at('stops'), -2.0), (at('So', 2), -1.6), (at('finds'), 1.6)]
L.sort()
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', P + SRC, '-f', 'f32le', '-ac', '1', '-ar', '48000', '-'], capture_output=True).stdout
x = np.frombuffer(raw, np.float32).astype(np.float64)
g = np.zeros(len(x))
for (a, d), (b, _) in zip(L, L[1:] + [(1e9, 0)]): g[max(0, int((a - 0.05) * 48000)):int(min(len(x), (b - 0.05) * 48000))] = d
k = int(0.05 * 48000); g = np.convolve(np.pad(g, k, 'edge'), np.hanning(2 * k + 1) / np.hanning(2 * k + 1).sum(), 'same')[k:-k]
y = x * 10 ** (g / 20)
y *= min(1, 0.97 / np.abs(y).max())
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', '48000', '-ac', '1', '-i', '-', '-c:a', 'pcm_s16le', P + DST], input=y.astype(np.float32).tobytes(), check=True)
print('ridden', len(L), 'lines,', len(x) / 48000, 's')

"""The music bed with the story's shape: it dips for the doorstep and the dead stop and climbs into each act's end.
python -I scripts/bed.py <candidate.wav>  ->  public/lava/music.mp3"""
import os, sys, json, subprocess
import numpy as np
SR = 48000
src = sys.argv[1]
x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', src, '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout, np.float32).reshape(-1, 2).astype(np.float64)
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/'
W = json.load(open(R + 'src/films/lava/words.json'))
def at(w, n=0): return [q for q in W if q['w'] == w][n]['s']
# (time, dB): straight lines between, on the words
K = [(0, 1.0), (at('This'), 0), (at('closes') - 0.3, 0), (at('finished'), 2.0), (at('mayor'), -1.0), (at('watering'), -1.0),
     (at('So'), 0), (at('high'), 2.0), (at('cheer') + 0.3, 2.0), (at('Meanwhile'), -1.5), (at('takes', 1), 0), (at('street'), 3.0),
     (at('morning') - 0.15, 1.0), (at('morning') + 0.05, -7.0), (at('doorstep') + 0.35, -7.0), (at('But') + 0.1, -2.0), (at('black'), 0),
     (at('See') - 0.05, -1.5), (at('runs'), -1.5), (at('wall', 1), 1.0), (at('growing'), 1.0), (at('Now'), 1.5), (at('forty-three'), 3.0), (at('night'), 2.0),
     (at('worried'), -2.5), (at('taller'), -1.0), (at('Then'), -4.0), (at('snaps') - 0.1, -1.0), (at('snaps'), 3.0), (at('harbor', 1), 4.5), (at('slams'), 3.0),
     (at('stops') - 0.02, 0.0), (at('stops') + 0.12, -14.0), (at('So', 2) - 0.1, -14.0), (at('So', 2) + 0.15, -3.0), (at('easier'), 0.0), (at('finds'), 3.5), (at("mayor's"), 5.0), (80, 5.0)]
assert all(a[0] < b[0] for a, b in zip(K, K[1:])), [(a, b) for a, b in zip(K, K[1:]) if a[0] >= b[0]]
t = np.arange(len(x)) / SR
g = 10 ** (np.interp(t, [k[0] for k in K], [k[1] for k in K]) / 20)
k = int(0.03 * SR); g = np.convolve(np.pad(g, k, 'edge'), np.ones(k) / k, 'same')[k:-k]
y = x * g[:, None]
y *= 0.7 / np.abs(y).max()
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '256k', R + 'public/lava/music.mp3'], input=y.astype(np.float32).tobytes(), check=True)
print('bed written,', len(K), 'points')

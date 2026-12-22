"""The narrator's own read, with its two quietest lines lifted 2 dB so they hold up on a phone. Volume only: no tone, no timing.
python -I scripts/ride.py   public/lava/voice_flat.wav -> public/lava/voice.wav"""
import os, json, subprocess
import numpy as np
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/'; P = R + 'public/lava/'
W = json.load(open(R + 'src/films/lava/words.json'))
def at(w, n=0): return [q for q in W if q['w'] == w][n]['s']
L = [(0, 0), (at('He', 1), 2.0), (at('So'), 0), (at('So', 2), 2.0)]  # "He just keeps watering." and the last sentence
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', P + 'voice_flat.wav', '-f', 'f32le', '-ac', '1', '-ar', '48000', '-'], capture_output=True).stdout
x = np.frombuffer(raw, np.float32).astype(np.float64)
g = np.zeros(len(x))
for (a, d), (b, _) in zip(L, L[1:] + [(1e9, 0)]): g[max(0, int((a - 0.05) * 48000)):int(min(len(x), (b - 0.05) * 48000))] = d
k = int(0.05 * 48000); g = np.convolve(np.pad(g, k, 'edge'), np.hanning(2 * k + 1) / np.hanning(2 * k + 1).sum(), 'same')[k:-k]
y = x * 10 ** (g / 20)
assert np.abs(y).max() < 1, 'the lift would clip'
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', '48000', '-ac', '1', '-i', '-', '-c:a', 'pcm_s24le', P + 'voice.wav'], input=y.astype(np.float32).tobytes(), check=True)
print('two lines lifted 2 dB,', round(len(x) / 48000, 2), 's')

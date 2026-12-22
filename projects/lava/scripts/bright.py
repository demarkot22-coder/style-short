"""The synthetic narrator is dark: s-sounds 18 dB under the vowels, vowels with nothing above 4.5 kHz. This lifts what
is there and gives the vowels a top of their own: harmonics of their 1.8-4.3 kHz band, shaped to a natural voice-over
slope. Timing and everything below 4 kHz untouched.   python -I scripts/bright.py [strength=1]   voice_flat.wav -> voice_bright.wav"""
import os, subprocess, sys
import numpy as np
from scipy.signal import firwin, oaconvolve
P = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  + '/public/lava/'; SR = 48000; K = float(sys.argv[1]) if len(sys.argv) > 1 else 1.0
x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', P + 'voice_flat.wav', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout, np.float32).astype(np.float64)
fir = lambda *a, **k: firwin(1023, *a, fs=SR, **k)
run = lambda s, h: oaconvolve(s, h, 'same')
def smooth(e, ms): n = int(SR * ms / 1000) | 1; w = np.hanning(n + 2)[1:-1]; return oaconvolve(e, w / w.sum(), 'same')
hi, lo = run(x, fir([4500, 12000], pass_zero=False)), run(x, fir([100, 4000], pass_zero=False))
r = 10 * np.log10((np.maximum(smooth(hi ** 2, 14), 0) + 1e-10) / (np.maximum(smooth(lo ** 2, 14), 0) + 1e-10))
ess = np.clip((r + 9) / 9, 0, 1)  # 1 inside an s, t or f; 0 in a vowel
# consonants up: a shelf from 4.2 kHz
top = run(x, fir(4200, pass_zero=False))
y = x + (10 ** (6.0 * K / 20) - 1) * top * (0.35 + 0.65 * ess)
# the vowels' own top
b = run(x, fir([1800, 4300], pass_zero=False))
env = np.sqrt(np.maximum(smooth(b ** 2, 6), 0)) + 1e-4
u = b / env
exc = run((np.abs(u) + 0.6 * np.tanh(1.5 * u) ** 3) * env, fir([4300, 15000], pass_zero=False)) * (1 - ess) ** 2
def ltas(s):
    n = 4096; F = np.lib.stride_tricks.sliding_window_view(s, n)[::n // 2]; e = (F ** 2).mean(1); F = F[e > np.percentile(e, 30)]
    return (np.abs(np.fft.rfft(F * np.hanning(n), axis=1)) ** 2).mean(0), np.fft.rfftfreq(n, 1 / SR)
B = [(4300, 5000, -13), (5000, 6000, -15.5), (6000, 7000, -17), (7000, 8000, -18.5), (8000, 10000, -21), (10000, 12000, -25), (12000, 15000, -31)]
Px, f = ltas(y); Pe, _ = ltas(exc); m = Px[(f >= 800) & (f < 1250)].mean()
g, c = [], []
for a, z, want in B:
    k = (f >= a) & (f < z); need = max(m * 10 ** ((want - 6 * (1 - K)) / 10) - Px[k].mean(), 0)
    g.append(np.sqrt(need / (Pe[k].mean() + 1e-20))); c.append((a * z) ** .5)
fr = np.fft.rfftfreq(2048, 1 / SR); H = np.interp(fr, [0, 3900] + c + [16000, 24000], [0, 0] + g + [g[-1] * .3, 0])
h = np.fft.fftshift(np.fft.irfft(H, 2048)) * np.hanning(2048)
y = y + np.roll(oaconvolve(exc, h, 'same'), 0)
Py, _ = ltas(y); d = lambda P_, a, z: 10 * np.log10(P_[(f >= a) & (f < z)].mean() / P_[(f >= 800) & (f < 1250)].mean())
P0, _ = ltas(x)
for a, z, want in [(63, 200, None), (2000, 4000, None)] + B: print(f'{a / 1000:g}-{z / 1000:g}k: {d(P0, a, z):6.1f} -> {d(Py, a, z):6.1f}' + (f'  (aim {want})' if want else ''), end=' | ')
print()
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'pcm_s24le', P + 'voice_bright.wav'], input=y.astype(np.float32).tobytes(), check=True)

"""Close the narrator's pauses by the sound itself, in one pass from the untouched take. Nothing is stretched, and no cut
ever lands in a word: for every pause it finds where the last word's sound really ends and the next one's really begins
(a speech model's word times are up to 130 ms off), and takes out the silence and any breath between the two.
words.json moves with the cuts, and a word that follows a pause starts where its sound starts.
python -I scripts/retime.py [--apply]     public/lava/voice_orig.wav + words_orig.json -> voice_flat.wav + words.json"""
import os, json, subprocess, sys
import numpy as np
from scipy.signal import butter, sosfiltfilt
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/'; P = R + 'public/lava/'; F = R + 'src/films/lava/'
W = json.load(open(F + 'words_orig.json')); SR = 48000
x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', P + 'voice_orig.wav', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout, np.float32).astype(np.float64)
h = SR // 400  # 2.5 ms
K = lambda t: int(round(t * SR / h))
def lev(y): return 20 * np.log10(np.sqrt(np.maximum(np.convolve(y ** 2, np.ones(4 * h) / (4 * h), 'same')[::h], 0)) + 1e-9)
def band(a, b): return lev(sosfiltfilt(butter(4, [a, b], 'band', fs=SR, output='sos'), x))
full, high, low = lev(x), band(3500, 12000), band(90, 900)
inside = np.concatenate([np.arange(K(w['s']), min(K(w['e']) + 1, len(full))) for w in W])
sp, sh = np.percentile(full[inside], 90), np.percentile(high[inside], 95)  # how loud this voice's vowels and its s-sounds are
quiet = (full < sp - 39) & (high < sh - 41)                                # silence, for this voice
strong = (low > sp - 24) | (high > sh - 10)                                # surely speech: a vowel, or a real s
def runs(a, b):
    out, k = [], a
    while k < b:
        if quiet[k]:
            e = k
            while e + 1 < b and quiet[e + 1]: e += 1
            if e - k >= 7: out.append([k, e + 1])
            k = e + 1
        else: k += 1
    j = []
    for r in out:  # a click of a few ms doesn't end a silence
        if j and r[0] - j[-1][1] <= 6 and not strong[j[-1][1]:r[0]].any(): j[-1][1] = r[1]
        else: j.append(r)
    return j
cuts, onset, ending, table = [], {}, {}, []
def pause(i):
    """Where word i's sound ends and word i+1's begins, in frames; None when there is no silence between them."""
    a, b = dict(W[i], s=max(W[i]['s'], onset.get(i, 0))), W[i + 1]
    # to the end of the next word: a speech model often starts it in the middle of the pause
    lo, hi = K(a['s'] + 0.4 * (a['e'] - a['s'])), K(max(b['s'] + 0.12, b['e'] - 0.03))
    r = runs(lo, hi)
    if not r: return None
    # the longest stretch without speech: silences, and breaths between them
    spans = [[r[0][0], r[0][1]]]
    for p, q in zip(r, r[1:]):
        if strong[p[1]:q[0]].any(): spans.append([q[0], q[1]])
        else: spans[-1][1] = q[1]
    # a silence inside the next word isn't this pause: nothing but the tail of the last word (the z of "hose") may come before
    # it, never a vowel of the next one
    spans = [z for z in spans if z[0] < K(b['s'] + 0.15) or (z[0] < K(b['e'] - 0.1) and not (low[K(b['s'] + 0.03):z[0]] > sp - 24).any())]
    if not spans: return None
    s, e = max(spans, key=lambda z: z[1] - z[0])
    # a short puff right after the word is its last consonant (the p of "doorstep"), not a breath
    for p, q in zip(r, r[1:]):
        if p[0] == s and q[0] - p[1] <= 36 and p[1] - p[0] <= 48 and q[1] <= e: s = q[0]
    # a breath that runs into the next word: go to that word's first strong sound, then back to the quietest instant before
    # it. Only when the sound really dips there: a soft f or th that swells into its vowel is the word itself.
    k = e
    while k < hi and not strong[k]: k += 1
    if k - e > 32 and k < hi:
        c = np.maximum(full, high + (sp - sh))
        m = max(e, k - 44) + int(c[max(e, k - 44):k].argmin())
        if m > e and c[e:m].max() > c[m] + 10: e = m
    return s, e
STOP, COMMA, NONE = 0.13, 0.105, 0.07  # what a full stop, a comma and a plain gap keep
BEAT = {('worried.', "Mine's"): 0.24, ('dead.', 'So'): 0.22, ('doorstep.', 'But'): 0.18, ('cheer.', 'Meanwhile'): 0.15, ('harbor.', 'It'): 0.10}
T = lambda k: k * h / SR
for i in range(len(W) - 1):
    p = pause(i)
    if not p: continue
    s, e = p; n = T(e - s); mark = W[i]['p'].replace('"', '')
    if not (mark and n > 0.03) and n <= 0.16: continue  # inside a phrase: a closed-lips p or t, or a tiny hold
    keep = BEAT.get((W[i]['w'] + mark, W[i + 1]['w']), (STOP if mark[0] in '.!?' else COMMA) if mark else NONE)
    onset[i + 1], ending[i] = T(e), T(s)
    breath = (~quiet[s:e]).sum() * h / SR
    if n > keep + 0.02:
        # the silence that stays: some right before the next word, the rest right after this one; never any of a breath
        z = e
        while z > s and quiet[z - 1]: z -= 1
        y = s
        while y < e and quiet[y]: y += 1
        lead = min(0.055, keep * 0.5, T(e - z)); tail = min(keep - lead, T(y - s))
        cuts.append((T(s) + tail, T(e) - lead, n, tail + lead, i, breath))
    table.append((W[i]['w'] + mark, W[i + 1]['w'], T(s), T(e), n, breath, W[i + 1]['s'] - T(e), full[s:e].max() - sp))
gone = [full[K(c[0]):K(c[1])].max() - sp for c in cuts]
tot = sum(c[1] - c[0] for c in cuts)
if '-v' in sys.argv:
    for t in table: print(f'{t[0]:>12s} > {t[1]:<12s} silence {t[2]:6.2f}-{t[3]:6.2f} = {t[4]:.2f} s{f", breath {t[5]:.2f} at {t[7]:.0f} dB" if t[5] > .03 else ""}{f"   listed {t[6]*1000:+.0f} ms" if abs(t[6]) > .03 else ""}')
print(f'{len(cuts)} cuts, {tot:.2f} s out, {sum(c[5] > .05 for c in cuts)} of them with a breath: {len(x) / SR:.2f} -> {len(x) / SR - tot:.2f} s')
print(f'sound at the cuts: loudest {max(max(full[K(c[0])], full[K(c[1])]) for c in cuts) - sp:.0f} dB against the vowels; loudest thing removed {max(gone):.0f} dB (a breath)')
def f(t): return t - sum(min(max(t - c[0], 0), c[1] - c[0]) for c in cuts)
N = []
for i, w in enumerate(W):
    s, e = w['s'], w['e']
    if i in onset and abs(s - onset[i]) > 0.03: s = onset[i]
    if i in ending: e = min(max(ending[i], s + 0.05), e + 0.2)
    N.append(dict(w, s=round(f(s), 3), e=round(f(e), 3)))
for a, b in zip(N, N[1:]):
    if b['s'] < a['s'] + 0.04: b['s'] = round(a['s'] + 0.04, 3)
    if a['e'] > b['s']: a['e'] = b['s']
    if b['e'] < b['s'] + 0.04: b['e'] = round(b['s'] + 0.04, 3)
print('gaps over .15 s:', [(N[i]['w'], N[i + 1]['w'], round(N[i + 1]['s'] - N[i]['e'], 2)) for i in range(len(N) - 1) if N[i + 1]['s'] - N[i]['e'] > .15], '| words end at', N[-1]['e'])
if '--apply' in sys.argv:
    out, p, xf = [], 0, int(0.004 * SR)
    for c in cuts + [(len(x) / SR, None)]:
        q = int(round(c[0] * SR)); seg = x[p:q].copy()
        if out:  # a 4 ms blend inside the silence
            z = np.linspace(0, 1, xf); out[-1][-xf:] = out[-1][-xf:] * (1 - z) + x[p - xf:p] * z
        out.append(seg)
        if c[1] is not None: p = int(round(c[1] * SR))
    y = np.concatenate(out)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'pcm_s24le', P + 'voice_flat.wav'], input=y.astype(np.float32).tobytes(), check=True)
    json.dump(N, open(F + 'words.json', 'w'), ensure_ascii=False, indent=1)
    print('written', round(len(y) / SR, 2), 's')

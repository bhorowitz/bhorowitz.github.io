"""Analysis of nscan.sh: python nscan.py OUTDIR > out/nscan.log. Needs only numpy.

Exact derivative with respect to the starting speed, 30 speeds from 0.75 to 1.05, of the spread (rms distance from the center) and the velocity dispersion, and of single positions.
size: median |derivative| over speeds and clusters. ratio: size / |trend|. right: share of derivatives with the sign of the trend. Trend: slope of a quadratic through all speeds and all
clusters of that setting. e-fold: time in which the size grows by e, straight-line fit of its logarithm over times 20 to 60, where it has left the trend (ratio > 3); the range is over clusters.
late e-fold: the same fit to each cluster over times 40 to 60, mean over clusters. past 3x: time at which the size passes three times the trend, log-interpolated.
"""
import sys
from pathlib import Path
import numpy as np

K, T = 30, np.arange(5, 65, 5); q = np.linspace(.75, 1.05, K); D = Path(sys.argv[1])

def load(f, N):
    d = np.fromfile(f).reshape(K, -1, 4, N, 3)[:, 1:]; o = {"one": (None, np.linalg.norm(d[:, :, 1], axis=-1))}
    for n, (A, B, c) in dict(spread=(0, 1, 1), disp=(2, 3, 3)).items():
        S = np.sqrt((d[:, :, A]**2).sum(-1).mean(-1) / c); o[n] = (S, (d[:, :, A] * d[:, :, B]).sum(-1).mean(-1) / (c * S))
    return {k: (v[0], v[1] if k != "one" else np.median(v[1], -1)) for k, v in o.items()}

def efold(size, use):
    use = use & (T >= 20)
    return 1 / np.polyfit(T[use], np.log(size[use]), 1)[0] if use.sum() >= 3 else np.nan

num = lambda a: " ".join(f"{v:8.3g}" for v in a)
for tag in ("a", "b", "c", "c-halfstep", "b-halfstep"):
    for N in (600, 1200, 2000, 4000, 8000):
        fs = sorted(D.glob(f"{'a' if tag == 'b' and N == 600 else tag}_{N}_*.bin"))
        if not fs: continue
        R = [load(f, N) for f in fs]; print(f"== {tag} N {N} clusters {len(R)}      times", num(T))
        for n in ("spread", "disp"):
            S = np.stack([r[n][0] for r in R]); dS = np.stack([r[n][1] for r in R]); trend = np.zeros((K, len(T)))
            for t in range(len(T)):
                p = np.polyfit(np.tile(q, len(R)), (S[:, :, t]).ravel(), 2); trend[:, t] = 2 * p[0] * q + p[1]
            size = np.median(abs(dS), (0, 1)); ratio = size / np.median(abs(trend), 0); each = [efold(np.median(abs(x), 0), ratio > 3) for x in dS]
            print(f"{n:7s} size ", num(size)); print(f"{n:7s} ratio", num(ratio)); print(f"{n:7s} right", num((dS * trend > 0).mean((0, 1)))); print(f"{n:7s} value", num(S.mean((0, 1))))
            i = np.argmax(ratio > 3); past = T[i - 1] + 5 * np.log(3 / ratio[i - 1]) / np.log(ratio[i] / ratio[i - 1]) if ratio.max() > 3 else np.nan
            print(f"{n:7s} e-fold {efold(size, ratio > 3):.2f}  range {np.min(each):.2f} to {np.max(each):.2f}  late {np.mean([efold(np.median(abs(x), 0), T >= 40) for x in dS]):.2f}  past 3x at {past:.0f}")
        one = np.median(np.stack([r["one"][1] for r in R]), (0, 1)); print("one     size ", num(one), f"  e-fold {efold(one, T > 0):.2f}  late {np.mean([efold(np.median(r['one'][1], 0), T >= 40) for r in R]):.2f}")

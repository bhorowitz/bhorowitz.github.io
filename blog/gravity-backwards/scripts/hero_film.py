"""media/hero.webp and hero.jpg: gravity forward, then the gradient backward, from $BLOG_TMP/adjoint.npz (adjoint_run.py).

    CUDA_VISIBLE_DEVICES=1 python scripts/blog/hero_film.py [test.png]      (env baryonbridge: torch + PIL)
The renderer is BaryonBridge's scripts/blog/render.py. White-blue: matter. Orange: |dL/dx| of every particle, L = mass in one halo."""
import math, os, sys
from pathlib import Path
import numpy as np, torch
from PIL import Image
sys.path.insert(0, '/home/ben.horowitz/BaryonBridge/scripts/blog'); import render as R  # noqa: E402
MEDIA = Path(__file__).resolve().parents[2] / 'web/blog/media'; DEV = 'cuda'; CAM = dict(fov=.9, dist=4.1); BG = (.002, .0025, .004); NG, UP = 256, 2
z = np.load(Path(os.environ['BLOG_TMP']) / 'adjoint.npz'); DX, G, A, XH = z['dx'], z['g'], z['a'], z['xh']; n = DX.shape[1]
q = torch.stack(torch.meshgrid(*[torch.arange(n, device=DEV, dtype=torch.float32)] * 3, indexing='ij'), -1); shift = torch.tensor(n / 2 - XH, device=DEV, dtype=torch.float32) * torch.tensor([.45, .45, .45], device=DEV)
def paint(i):                                   # mass and |gradient|-weighted mass on an NG^3 grid, sheet interpolated; box shifted so the halo is near the middle
    d = torch.tensor(DX[i], device=DEV); w = torch.tensor(G[i], device=DEV)[..., None]; f = torch.cat([d, w], -1); c = {(a, b, e): torch.roll(f, (-a, -b, -e), (0, 1, 2)) for a in (0, 1) for b in (0, 1) for e in (0, 1)}
    out = torch.zeros(2, NG ** 3, device=DEV); s = [(i + .5) / UP for i in range(UP)]
    for a in s:
        for b in s:
            for e in s:
                v = sum((a if i else 1 - a) * (b if j else 1 - b) * (e if k else 1 - e) * u for (i, j, k), u in c.items()); x = (torch.remainder(q + torch.tensor([a, b, e], device=DEV) + v[..., :3] + shift, n) * NG / n).reshape(-1, 3) - .5; g = v[..., 3].reshape(-1); i0 = torch.floor(x); t = x - i0; i0 = i0.long()
                for i in (0, 1):
                    for j in (0, 1):
                        for k in (0, 1):
                            m = (t[:, 0] if i else 1 - t[:, 0]) * (t[:, 1] if j else 1 - t[:, 1]) * (t[:, 2] if k else 1 - t[:, 2]); p = (((i0[:, 0] + i) % NG) * NG + (i0[:, 1] + j) % NG) * NG + (i0[:, 2] + k) % NG; out[0].index_add_(0, p, m); out[1].index_add_(0, p, m * g)
    out[0] /= out[0].mean(); v = out[1]; top = torch.sort(v[v > 0])[0]; out[1] /= top[int(.9995 * len(top))]; return out.reshape(2, NG, NG, NG)
MAG, HOT = R.cmap_lut('bone').to(DEV), R.cmap_lut('afmhot').to(DEV)
def tf(gain, s, dim):                           # s: strength of the gradient layer, dim: fading of the matter
    def f(v):
        l = torch.log10(v[0].clamp(min=1e-3)) * gain; e0 = 3. * torch.sigmoid((l - .62) * 3.2) * dim; c0 = R.lookup(MAG, .42 + .26 * l) * torch.tensor([.75, .88, 1.15], device=DEV)[:, None, None] if l.dim() == 2 else R.lookup(MAG, .42 + .26 * l)
        h = v[1].clamp(0, 1.5) ** .5; e1 = 9. * s * (torch.sigmoid((h - .42) * 11.) - .03).clamp(min=0); c1 = R.lookup(HOT, .34 + .36 * h) * 1.5; return (c0 * e0 + c1 * e1) / (e0 + e1 + 1e-6), e0 + e1
    return f
def night(x): x = np.asarray(x).astype(np.float32); return np.clip(x - x[-1, 0] + np.array([5, 6, 9]), 0, 255).astype(np.uint8)   # empty space in the color of the page
def frame(vol, gain, s, dim, yaw, W): return R.box_edges(night(R.render(vol, tf(gain, s, dim), yaw, .32, W=W, H=W, n_samples=360, bg=BG, **CAM)), yaw, .32, **CAM, color=(110, 118, 140))
K = len(A); std = lambda v: float(torch.log10(v[0].clamp(min=1e-3)).std()); last = std(paint(K - 1)); ease = lambda u: u * u * (3 - 2 * u)
seq = [(0, 0., 1.)] * 6 + [(i, 0., 1.) for i in range(K)] + [(K - 1, ease(j / 9), 1 - .55 * ease(j / 9)) for j in range(10)] + [(K - 1, 1., .45)] * 6 + [(i, 1., .45) for i in reversed(range(K - 1))] + [(0, 1., .45)] * 16 + [(0, 1 - ease(j / 8), .45 + .55 * ease(j / 8)) for j in range(1, 9)]
yaw = lambda k: .55 + .45 * math.sin(2 * math.pi * k / len(seq)); test = len(sys.argv) > 1; ks = [10, 35, 54, 70, 85, 100, 115, 130] if test else range(len(seq)); frames, cache = [], {}
for k in ks:
    i, s, dim = seq[k]
    if i not in cache: cache = {i: (lambda v: (v, min(14., last / std(v))))(paint(i))}
    v, gain = cache[i]; W = 420 if test else 640; img = frame(v, gain, s, dim, yaw(k), W); fwd = s == 0.; zz = 1 / A[i] - 1
    txt = ['gravity, forwards' if fwd and k < K + 6 else 'one halo today' if i == K - 1 else 'the gradient, backwards' if s > .3 else 'initial conditions', f'z = {zz:.1f}' if zz >= .95 else f'z = {zz:.2f}']; frames.append(R.label(img[int(.094 * W):], txt, size=26 if not test else 17))
if test: Image.fromarray(np.concatenate([np.concatenate(frames[:4], 1), np.concatenate(frames[4:], 1)])).save(sys.argv[1])
else: R.save_webp(frames, MEDIA / 'hero.webp', fps=12, quality=66); Image.fromarray(frames[K + 6 + 16 + 30]).save(MEDIA / 'hero.jpg', quality=88); print(len(frames), 'frames', (MEDIA / 'hero.webp').stat().st_size / 1e6, 'MB')

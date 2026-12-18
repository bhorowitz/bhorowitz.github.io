"""Closing animation: data/hmc.js and media/hmc_*.webp from out/fields.npz and the chains. CPU only (env jaxdecomp).

PM: chain seed 30 for the triangle (2 starts x 3000 samples, first 20% dropped) and seed 31 for the pictures (a separate chain of the same
posterior). TreePM, softening 0.25: seed 31 (2 starts x 900, first 30% dropped), pictures from its last 100 samples per start.
TreePM, softening 0.5: seed 30 (2 x 800, first half dropped). Contours: KDE with the samples' covariance, Scott's rule on the ESS."""
import json, glob
from pathlib import Path
import numpy as np
from PIL import Image
from matplotlib import colormaps
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
from scipy.stats import gaussian_kde
HERE = Path(__file__).resolve().parent; WEB = HERE.parents[1] / 'web/blog'; RUNS = Path('/home/ben.horowitz/apm/treepm-field-level/runs/06_sample')
TR = 'TR0.1s64b1.5rc8d7_kdyn_R1_sn0.35_d0_hmc'; K, COLS = 30, 6; LIM = [[.2, .62], [.74, .93]]
def tau(x):
    x = x - x.mean(); n = len(x); ac = np.correlate(x, x, 'full')[n - 1:] / (x.var() * np.arange(n, 0, -1)); t = 1.
    for k in range(1, n // 3):
        if ac[k] < .05: break
        t += 2 * ac[k]
    return t
def chain(pre, burn, keep):
    ps = [np.load(d + '/chain.npz')['theta'].astype(float) for d in sorted(glob.glob(str(RUNS / pre) + '_u*'))]; ps = [p[int(burn * len(p)):] for p in ps]; X = np.concatenate(ps)
    ess = min(sum(len(p) / tau(p[:, j]) for p in ps) for j in (0, 1)); m = min(map(len, ps)); x = np.stack([p[:m] for p in ps]); W = x.var(1, ddof=1).mean(0); B = m * x.mean(1).var(0, ddof=1); rhat = np.sqrt(((m - 1) / m * W + B / m) / W)
    gx, gy = np.meshgrid(np.linspace(.15, .7, 220), np.linspace(.7, .97, 220)); H = gaussian_kde(X.T, bw_method=ess ** (-1 / 6))(np.stack([gx.ravel(), gy.ravel()])).reshape(gx.shape)
    h = np.sort(H.ravel())[::-1]; c = np.cumsum(h) / h.sum(); con = []
    for q in (.95, .68): cs = plt.contour(gx, gy, H, levels=[h[np.searchsorted(c, q)]]); con.append([np.round(s[::2], 4).tolist() for s in cs.allsegs[0] if len(s) > 12])
    S8 = X[:, 1] * np.sqrt(X[:, 0] / .3); print(pre[:34], 'mean', X.mean(0).round(3), 'sd', X.std(0).round(3), 'Rhat', rhat.round(3), 'ESS', round(ess), f'S8 {S8.mean():.3f} +- {S8.std():.3f}')
    mix = np.stack([p[np.linspace(0, len(p) - 1, keep // len(ps)).astype(int)] for p in ps], 1).reshape(-1, 2)      # alternate between the two starts, in chain order
    return dict(chain=np.round(mix, 4).tolist(), contours=con)
def sheet(a, f, size, name, q):
    rows = -(-len(a) // COLS); im = Image.new('RGB', (COLS * size, rows * size))
    for i, v in enumerate(a): im.paste(tile(v, f, size), ((i % COLS) * size, (i // COLS) * size))
    im.save(WEB / f'media/hmc_{name}.webp', quality=q, method=6)
def tile(v, f, size): return Image.fromarray((f(v.T[::-1])[..., :3] * 255).astype(np.uint8)).resize((size, size), Image.BICUBIC)
z = np.load(HERE / 'out/fields.npz'); vi = np.percentile(abs(z['truth_ic']), 99.5)
den = lambda v: colormaps['magma'](np.clip((np.log10(v + .03) + 1.) / 2.2, 0, 1)); ic = lambda v: colormaps['RdBu_r'](.5 + .5 * np.clip(v / vi, -1, 1))
pick = {'pm': np.where(z['pm_n'] > 100)[0][-K:]}; n = len(z['tree_n']) // 2; a = np.linspace(0, n - 1, K // 2).round().astype(int); pick['tree'] = np.stack([a, a + n], 1).ravel()
D = dict(frames=K, cols=COLS, lim=LIM, pm=chain(f'n64_pm_eps0.5_{TR}_s30', .2, 1800), tree=chain(f'n64_treepm_stoch_eps0.25_{TR}_s31', .3, 1260), soft=chain(f'n64_treepm_stoch_eps0.5_{TR}_s30', .5, 800))
for arm in ('pm', 'tree'):
    s = pick[arm]; D[arm]['theta'] = np.round(z[f'{arm}_theta'][s], 4).tolist(); sheet(z[f'{arm}_z0'][s], den, 320, f'{arm}_z0', 80); sheet(z[f'{arm}_ic'][s], ic, 200, f'{arm}_ic', 80)
t = Image.new('RGB', (640, 320)); t.paste(tile(z['truth_ic'], ic, 320), (0, 0)); t.paste(tile(z['truth_z0'], den, 320), (320, 0)); t.save(WEB / 'media/hmc_truth.webp', quality=88, method=6)
(WEB / 'data/hmc.js').write_text('window.HMC_DATA=' + json.dumps(D, separators=(',', ':')) + ';\n')
i = int(np.argmin(abs(np.array(json.load(open(HERE / 'out/pk.json'))['k']) - 1))); print('P/P_truth at k=1 over posterior samples: pm', z['pm_pk'][pick['pm'], i].mean().round(3), 'tree', z['tree_pk'][pick['tree'], i].mean().round(3))

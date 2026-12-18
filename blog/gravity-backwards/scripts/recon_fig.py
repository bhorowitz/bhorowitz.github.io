"""media/recon.jpg: the 128^3 TreePM reconstruction (examples/reconstruction, dist128_treepm) next to its synthetic truth. CPU."""
from pathlib import Path
import numpy as np, matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
R = Path(__file__).resolve().parents[2]; E = R / 'examples/reconstruction'; a = np.load(E / 'dist128_treepm_fields.npz'); t = np.load(E / 'rands25_tpm_fields.npz')
s = slice(60, 68); rho = lambda v: np.log10(v[..., s].mean(-1) / v.mean() + .05); ic = lambda v: v[..., s].mean(-1); v = np.percentile(abs(ic(t['delta_ic_ref'])), 99)
def r(x, y, k0=1.):
    x, y = [np.fft.rfftn(q - q.mean()) for q in (x, y)]; f = np.fft.fftfreq(128) * 128; k = 2 * np.pi / 25 * np.sqrt(f[:, None, None] ** 2 + f[None, :, None] ** 2 + np.arange(65)[None, None] ** 2); m = (k > 0) & (k < k0); return (x * y.conj()).real[m].sum() / np.sqrt((abs(x[m]) ** 2).sum() * (abs(y[m]) ** 2).sum())
print('r(k<1): today', r(a['rho'], t['rho_ref']), 'ICs', r(a['ic'], t['delta_ic_ref']), 'ICs 2<k<4', r(a['ic'], t['delta_ic_ref'], 4))
fig, ax = plt.subplots(1, 4, figsize=(16.8, 4.55), facecolor='#050609'); kw = dict(origin='lower', interpolation='bicubic')
for x, f, n, c in ((ax[0], rho(t['rho_ref']), 'Matter, truth', 0), (ax[1], rho(a['rho']), 'Matter, reconstructed', 0), (ax[2], ic(t['delta_ic_ref']), 'Initial conditions, truth', 1), (ax[3], ic(a['ic']), 'Initial conditions, reconstructed', 1)):
    x.imshow(f.T, cmap='RdBu_r' if c else 'magma', vmin=-v if c else -1.1, vmax=v if c else 1.25, **kw); x.set_title(n, color='#e9e7e1', fontsize=15, loc='left'); x.axis('off')
fig.subplots_adjust(0.004, .01, .996, .91, .02); fig.savefig(R / 'web/blog/media/recon.jpg', dpi=115, facecolor=fig.get_facecolor(), pil_kwargs=dict(quality=88))

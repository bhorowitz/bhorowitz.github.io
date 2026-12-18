"""Fields for the blog's closing animation, plus the matter power of each solver.

    CUDA_VISIBLE_DEVICES=1 python scripts/blog/posterior_fields.py       (env jaxdecomp, ~10 min on a V100)

Pushes the latents saved by treepm-field-level/scripts/07_sample.py --snap through each chain's OWN forward model at that
sample's cosmology, and projects a slab. Writes out/fields.npz (projections, theta) and out/pk.json (P/P_truth at fixed ICs).
"""
import os, sys, json, dataclasses
from pathlib import Path
import numpy as np
TFL = Path('/home/ben.horowitz/apm/treepm-field-level')
sys.path[:0] = [str(TFL), str(TFL / 'scripts')]
os.chdir(TFL)
import _boot  # noqa
import jax, jax.numpy as jnp
from scipy.ndimage import gaussian_filter
from tfl.config import Config
from tfl.data import load_truth
from tfl.forward import make_forward, cic3d, lattice_positions
from tfl.likelihood import Precond, theta_from_u
from tfl import diagnostics as D
OUT = Path(__file__).resolve().parent / 'out' if Path(__file__).is_absolute() else Path('/home/ben.horowitz/apm/treepm/scripts/blog/out')
RUNS = TFL / 'runs/06_sample'
TR = 'TR0.1s64b1.5rc8d7_kdyn_R1_sn0.35_d0_hmc'
PX, UP, SLAB = 256, 6, (24, 40)          # image pixels, sheet tracers per particle and axis, slab in cells (of 64)


def sheet_projection(dx, n=64):
    """Surface density / mean of the slab SLAB in z, on a PX^2 image. Tracers are placed by trilinear interpolation of the
    displacement between lattice neighbors (the particles sample a continuous sheet), then painted with 2D CIC."""
    img = np.zeros(PX * PX); f = (np.arange(UP) + .5) / UP; q = np.stack(np.meshgrid(*[np.arange(n)] * 3, indexing='ij'), -1).astype(np.float32)
    c = {(i, j, k): np.roll(dx, (-i, -j, -k), (0, 1, 2)) for i in (0, 1) for j in (0, 1) for k in (0, 1)}
    for a in f:
        for b in f:
            for g in f:
                d = sum((a if i else 1 - a) * (b if j else 1 - b) * (g if k else 1 - g) * v for (i, j, k), v in c.items())
                x = ((q + d + np.array([a, b, g], np.float32)) % n).reshape(-1, 3)
                x = x[(x[:, 2] >= SLAB[0]) & (x[:, 2] < SLAB[1])][:, :2] * (PX / n) - .5
                i0 = np.floor(x).astype(int); w = x - i0
                for i in (0, 1):
                    for j in (0, 1):
                        np.add.at(img, ((i0[:, 0] + i) % PX) * PX + (i0[:, 1] + j) % PX, (w[:, 0] if i else 1 - w[:, 0]) * (w[:, 1] if j else 1 - w[:, 1]))
    return (img / img.mean()).reshape(PX, PX).astype(np.float32)


def ic_slab(ic):                          # the linear field, smoothed by 1.5 cells, averaged over the slab
    return gaussian_filter(np.asarray(ic), 1.5, mode='wrap')[:, :, SLAB[0]:SLAB[1]].mean(2).astype(np.float32)


def fastpm_evolve(fwd, cfg, wn, Om, s8):
    """The PM arm with FastPM's kick and drift factors (Feng et al. 2016) in place of plain leapfrog ones; same force, same steps."""
    E = lambda a: np.sqrt(Om * a ** -3. + 1 - Om)
    aa = np.linspace(1e-4, 1.02, 200001); I = np.concatenate([[0], np.cumsum(.5 * (1 / (aa[1:] * E(aa[1:])) ** 3 + 1 / (aa[:-1] * E(aa[:-1])) ** 3) * np.diff(aa))])
    Dg = E(aa) * I; dD = np.gradient(Dg, aa); Gf = aa ** 3 * E(aa) * dD; gf = np.gradient(Gf, aa); ip = lambda y, a: np.interp(a, aa, y)
    kick = lambda a0, a1, ac: (ip(Gf, a1) - ip(Gf, a0)) / ip(gf, ac) / (ac ** 2 * E(ac))
    drift = lambda a0, a1, ac: (ip(Dg, a1) - ip(Dg, a0)) / ip(dD, ac) / (ac ** 3 * E(ac))
    c0 = dataclasses.replace(cfg, arm='pm', kdk_steps=1)      # take the 1LPT start out of make_forward by undoing nothing: rebuild it here
    ic = fwd['ic_mesh'](wn, Om, s8); import jaxpm.pm as jpm; from jaxpm.distributed import fft3d
    n = cfg.n; a = cfg.a_init; t = fwd['table']
    force = jpm.pm_forces(jnp.zeros((n, n, n, 3), jnp.float32), delta=fft3d(ic), paint_absolute_pos=False)
    dx = t.D_init(Om) * force; vel = a ** 2 * t.f_init(Om) * E(a) * dx
    pf = jax.jit(lambda d: fwd['pm_force'](d) * 1.5 * Om)
    s = np.linspace(cfg.a_init, cfg.a_obs, cfg.kdk_steps + 1); f = pf(dx)
    for a0, a1 in zip(s[:-1], s[1:]):
        am = .5 * (a0 + a1); vel = vel + kick(a0, am, a0) * f; dx = dx + drift(a0, a1, am) * vel; f = pf(dx); vel = vel + kick(am, a1, a1) * f
    return dx


def main():
    cfg0 = Config.from_json(RUNS / f'n64_treepm_stoch_eps0.25_{TR}_s31_u+1+1/config.json')
    truth = load_truth(cfg0); wn = jnp.asarray(truth['wn_true'], jnp.float32); Om, s8 = float(truth['Om_true']), float(truth['s8_true'])
    lat = lattice_positions(64)
    delta = lambda dx: np.asarray(cic3d(lat + jnp.asarray(dx).reshape(-1, 3), 64)) - 1
    tcfg = cfg0.truth_cfg(); tf = make_forward(tcfg); tdx = np.asarray(jax.jit(tf['evolve'])(wn, Om, s8))
    td = np.asarray(truth['delta_treepm']); print('truth rebuilt, rms diff / rms', np.std(delta(tdx) - td) / td.std(), flush=True)
    k, pt = D.compute_pk(1 + td, cfg0.box); res = {'k': np.asarray(k).tolist(), 'ratio': {}, 'rms_over_sigma': {}}
    W = np.asarray(tf['window']); sm = lambda f: np.fft.irfftn(np.fft.rfftn(f) * W, s=f.shape)
    var = {'pm': dict(arm='pm'), 'pm_mesh2': dict(arm='pm', pm_mesh_factor=2), 'treepm_0.5': dict(softening=.5), 'treepm_0.25': dict(softening=.25), 'treepm_0.1': dict(softening=.1)}
    def rec(name, d):
        _, p = D.compute_pk(1 + d, cfg0.box); res['ratio'][name] = (np.asarray(p) / np.asarray(pt)).tolist(); res['rms_over_sigma'][name] = float((sm(d) - sm(td)).std() / cfg0.sigma_n)
        i = int(np.argmin(abs(np.asarray(k) - 1))); print(f'{name:14s} P/Pt(k=1) {res["ratio"][name][i]:.3f}  rms/sigma_n {res["rms_over_sigma"][name]:.3f}', flush=True)
    for name, kw in var.items():
        c = dataclasses.replace(cfg0, **kw); fw = make_forward(c); sd = None if c.arm == 'pm' else jnp.zeros((1,))
        rec(name, delta(jax.jit(fw['evolve'])(wn, Om, s8) if sd is None else jax.jit(fw['evolve'])(wn, Om, s8, sd)))
        if name == 'pm': pmf = fw
    rec('pm_fastpm', delta(fastpm_evolve(pmf, dataclasses.replace(cfg0, arm='pm'), wn, Om, s8)))
    json.dump(res, open(OUT / 'pk.json', 'w'))
    out = {'truth_z0': sheet_projection(tdx), 'truth_ic': ic_slab(tf['ic_mesh'](wn, Om, s8))}
    for arm, runs in {'pm': [f'n64_pm_eps0.5_{TR}_s31_u+1+1'], 'tree': [f'n64_treepm_stoch_eps0.25_{TR}_s31_u+1+1', f'n64_treepm_stoch_eps0.25_{TR}_s31_u-1-1']}.items():
        Z, I, T, N, P = [], [], [], [], []
        for r in runs:
            cfg = Config.from_json(RUNS / r / 'config.json'); s = np.load(RUNS / r / 'snaps.npz'); pre = Precond(cfg, boost=np.load(RUNS / r / 'precond_boost.npz')['boost'])
            fw = make_forward(cfg); ev = jax.jit(fw['evolve']); ic = jax.jit(fw['ic_mesh'])
            for i in range(len(s['z'])):
                o, g = [float(v) for v in theta_from_u(jnp.asarray(s['u'][i], jnp.float32), cfg)]; w = pre.to_wn(jnp.asarray(s['z'][i], jnp.float32), o, g)
                dx = np.asarray(ev(w, o, g) if arm == 'pm' else ev(w, o, g, jnp.full((1,), float(cfg.stoch_seed))))
                Z.append(sheet_projection(dx)); I.append(ic_slab(ic(w, o, g))); T.append((o, g)); N.append(int(s['n_kept'][i]))
                _, p = D.compute_pk(1 + delta(dx), cfg.box); P.append(np.asarray(p) / np.asarray(pt))
            print(arm, r, len(Z), flush=True)
        out.update({f'{arm}_z0': np.stack(Z), f'{arm}_ic': np.stack(I), f'{arm}_theta': np.array(T), f'{arm}_n': np.array(N), f'{arm}_pk': np.array(P)})
    np.savez(OUT / 'fields.npz', **out)


main()

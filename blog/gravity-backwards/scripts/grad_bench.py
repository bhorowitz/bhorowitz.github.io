"""Cost and error of the ways to run the tree force backwards, and what the target half alone gives. Writes out/grad_bench.json.

    CUDA_VISIBLE_DEVICES=1 python scripts/blog/grad_bench.py             (env jaxdecomp, ~20 min on a V100)

Same run as adjoint_run.py, taken back 6 of its 48 steps. Incoming gradients (mu): 'halo', the film's loss; 'noise', the loss of a fit at the
truth (white noise per cell, density smoothed by 1 cell); 'space', a random field smooth in space (4 cells) read off at the particles;
'index', the same but smooth over the initial grid, so that neighbors in a halo may disagree; 'white'.
Reference: cutoff 12 r_s, beta 8. Timings are interleaved between the variants; the minimum over repeats is the headline (shared GPU)."""
import os, sys, json, time
from pathlib import Path
import numpy as np
OUT = Path(__file__).resolve().parent / 'out'
TFL = Path('/home/ben.horowitz/apm/treepm-field-level'); sys.path[:0] = [str(TFL), str(TFL / 'scripts')]; os.chdir(TFL)
import _boot  # noqa
import jax, jax.numpy as jnp
from scipy.ndimage import gaussian_filter
from tfl.config import Config
from tfl.forward import make_forward, cic3d, lattice_positions, SHORT_SCALE
from treepm import make_differentiable_short_force, ffi
from jaxpm.distributed import fft3d
import jaxpm.pm as jpm
N, BOX, STEPS, OM, S8, SEED, NB = 128, 64., 48, .30, .80, 11, 6
def mk(rc, beta=6., stoch=False):
    kw = dict(bwd_stoch_r_in_mult=4., bwd_stoch_prob=.125) if stoch else {}
    return make_differentiable_short_force(jnp.ones(N ** 3), float(N), r_split=2., softening=.25, beta=2.5, r_cut_mult=4.5, max_depth=7, beta_bwd=beta, r_cut_mult_bwd=rc, bwd_source='fused', **kw)
cfg = Config(n=N, box=BOX, arm='treepm', softening=.25, kdk_steps=STEPS, max_depth=7, bwd='stoch', a_init=.05); fw = make_forward(cfg); lat = lattice_positions(N); short = mk(6.)
def force(dx): return 1.5 * OM * (fw['pm_force'](dx) + SHORT_SCALE * short(jnp.mod(lat + dx.reshape(-1, 3), float(N))).reshape(N, N, N, 3))
E = lambda a: jnp.sqrt(OM * a ** -3. + 1 - OM)
def step(dx, v, a0, a1):
    am, da = .5 * (a0 + a1), a1 - a0; v = v + .5 * da / (a0 ** 2 * E(a0)) * force(dx); dx = dx + da / (am ** 3 * E(am)) * v
    return dx, v + .5 * da / (a1 ** 2 * E(a1)) * force(dx)
jstep = jax.jit(step)
@jax.jit
def back(dx, v, a0, a1, lx, lv): return jax.vjp(lambda d, w: step(d, w, a0, a1), dx, v)[1]((lx, lv))
ic = fw['ic_mesh'](jax.random.normal(jax.random.PRNGKey(SEED), (N,) * 3), OM, S8); t = fw['table']; a = cfg.a_init
dx = t.D_init(OM) * jpm.pm_forces(jnp.zeros((N, N, N, 3), jnp.float32), delta=fft3d(ic), paint_absolute_pos=False); v = a ** 2 * t.f_init(OM) * E(a) * dx
A = np.exp(np.linspace(np.log(a), 0, STEPS + 1)).astype(np.float32); S = []
for i in range(STEPS): S.append((dx, v)) if i >= STEPS - NB else None; dx, v = jstep(dx, v, A[i], A[i + 1])
k = jnp.meshgrid(*[2 * np.pi * jnp.fft.fftfreq(N)] * 3, indexing='ij'); k2 = sum(q ** 2 for q in k); sm = lambda f, R: jnp.fft.ifftn(jnp.fft.fftn(f) * jnp.exp(-.5 * k2 * R ** 2)).real
w = lambda s: jax.random.normal(jax.random.PRNGKey(s), (N,) * 3); pos = lambda d: jnp.mod(lat + d.reshape(-1, 3), float(N))
rho = gaussian_filter(np.asarray(cic3d(pos(dx), N)), 1.5, mode='wrap'); xh = jnp.array(np.unravel_index(rho.argmax(), rho.shape), jnp.float32)
def halo(d): r = jnp.mod(pos(d) - xh + N / 2, float(N)) - N / 2; return jnp.exp(-.5 * (r ** 2).sum(-1) / 8.).sum()
res_n = w(77); fit = lambda d: (sm(cic3d(pos(d), N), 1.) * res_n).sum()
cots = {}
for nm, L in (('halo', halo), ('noise', fit)):
    lx, lv = jax.grad(L)(dx), jnp.zeros_like(dx)
    for i in reversed(range(NB)): j = STEPS - NB + i; lx, lv = back(*S[i], A[j], A[j + 1], lx, lv)
    cots[nm] = lv.reshape(-1, 3)
p = pos(S[0][0]); ii = jnp.round(p).astype(int) % N; fields = jnp.stack([sm(w(s), 4.) for s in (1, 2, 3)], -1)
def interp(f, p):
    i0 = jnp.floor(p).astype(int); u = p - i0; o = 0.
    for c in np.ndindex(2, 2, 2): o = o + jnp.prod(jnp.where(jnp.array(c) == 1, u, 1 - u), -1)[:, None] * f[tuple(((i0 + jnp.array(c)) % N).T)]
    return o
cots['space'] = interp(fields, p); cots['index'] = fields.reshape(-1, 3); cots['white'] = jax.random.normal(jax.random.PRNGKey(9), (N ** 3, 3)); cots = {c: x / x.std() for c, x in cots.items()}
def runner(f, st):
    g = jax.jit((lambda x, c, s: jax.vjp(lambda y: f(y, s), x)[1](c)[0]) if st else (lambda x, c, s: jax.vjp(f, x)[1](c)[0])); return lambda c, s=0: g(p, c, jnp.full((1,), float(s)))
rel = lambda x, y: float(jnp.linalg.norm(x - y) / jnp.linalg.norm(y)); ref = runner(mk(12., 8.), False); R = {c: ref(x) for c, x in cots.items()}; res = dict(query_only={}, rows=[])
ids = jnp.arange(N ** 3, dtype=jnp.int32); lo = jnp.zeros(3); hi = jnp.full(3, float(N)); leaf, node, lids = ffi.build_goctree8_buffers(p, jnp.ones(N ** 3), ids, lo, hi, max_depth=7); perm = ffi.morton_argsort(p, lo, float(N))
for c in cots:
    q = ffi.softened_goctree8_force_ids_vjp_warp(leaf, node, lids, p[perm], ids[perm], cots[c][perm], beta=6., softening_scale=.25, cutoff_scale=2., prune_enabled=True, prune_r_cut_mult=8., periodic=True, box_length=float(N), threads=256)
    q = jnp.zeros_like(q).at[perm].set(q); cs = float((q * R[c]).sum() / jnp.linalg.norm(q) / jnp.linalg.norm(R[c])); res['query_only'][c] = dict(ratio=float(jnp.linalg.norm(q) / jnp.linalg.norm(R[c])), cosine=cs, angle=float(np.degrees(np.arccos(cs)))); print(c, res['query_only'][c], flush=True)
V = [(f'exact {r:g}', runner(mk(float(r)), False), 0) for r in (4, 4.5, 5, 5.5, 6, 8)] + [('dice 4-8', runner(mk(8., stoch=True), True), 1)]; f0 = jax.jit(lambda x: mk(4.)(x)); T = {n: [] for n, *_ in V} | {'forward': []}
for rep in range(9):
    for n, r, _ in V: q0 = time.time(); r(cots['noise'], rep).block_until_ready(); T[n].append((time.time() - q0) * 1e3)
    q0 = time.time(); f0(p).block_until_ready(); T['forward'].append((time.time() - q0) * 1e3)
res['ms'] = {n: dict(min=min(x[1:]), median=float(np.median(x[1:]))) for n, x in T.items()}; print(json.dumps(res['ms'], indent=1), flush=True)
for n, r, st in V:
    row = dict(name=n)
    for c in cots:
        if not st: row[c] = rel(r(cots[c]), R[c]); continue
        m = 0; one = []; row[c + '_mean'] = {}; K = 64 if c in ('halo', 'noise') else 16
        for s in range(1, K + 1):
            g = r(cots[c], 1000 * s); m = m + g; one.append(rel(g, R[c]))
            if s in (4, 16, 64): row[c + '_mean'][s] = rel(m / s, R[c])
        row[c] = float(np.mean(one))
    res['rows'].append(row); print(row, flush=True); json.dump(res, open(OUT / 'grad_bench.json', 'w'), indent=1)

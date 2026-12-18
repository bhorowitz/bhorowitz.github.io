"""The adjoint of the short-range force, J^T mu, by brute force over all pairs and by the tree: time and error against N. Writes out/brute_bench.json.

    CUDA_VISIBLE_DEVICES=1 python scripts/blog/brute_bench.py            (env jaxdecomp, a V100)

For every N = n^3 a TreePM run (box n/2 Mpc/h, so the same resolution throughout) is taken to today; mu is the gradient of a fit to noisy data.
Brute force: the repository's direct-sum kernel. It returns the target half only. Both halves take the same loop over pairs, with mu_j - mu_k in place
of mu_k, so ONE pass of the kernel is charged as its cost (a lower bound); for the error, the source half is put together from three more passes.
Tree: build, sums of mu, and two walks, with the settings of the reconstructions (beta 6, cutoff 5 r_s). Best of the repeats."""
import os, sys, json, time
from pathlib import Path
import numpy as np
OUT = Path(__file__).resolve().parent / 'out'
TFL = Path('/home/ben.horowitz/apm/treepm-field-level'); sys.path[:0] = [str(TFL), str(TFL / 'scripts')]; os.chdir(TFL)
import _boot  # noqa
import jax, jax.numpy as jnp
from tfl.config import Config
from tfl.forward import make_forward, cic3d, lattice_positions, SHORT_SCALE
from treepm import make_differentiable_short_force, ffi
from jaxpm.distributed import fft3d
import jaxpm.pm as jpm
STEPS, OM, S8, SEED = 48, .30, .80, 11; kw = dict(softening_scale=.25, cutoff_scale=2., periodic=True)
def scene(N):
    depth = int(np.ceil(np.log2(N))); cfg = Config(n=N, box=N / 2., arm='treepm', softening=.25, kdk_steps=STEPS, max_depth=depth, a_init=.05); fw = make_forward(cfg); lat = lattice_positions(N)
    short = make_differentiable_short_force(jnp.ones(N ** 3), float(N), r_split=2., softening=.25, beta=2.5, r_cut_mult=4.5, max_depth=depth, beta_bwd=6., r_cut_mult_bwd=5., bwd_source='fused')
    force = lambda dx: 1.5 * OM * (fw['pm_force'](dx) + SHORT_SCALE * short(jnp.mod(lat + dx.reshape(-1, 3), float(N))).reshape(N, N, N, 3)); E = lambda a: jnp.sqrt(OM * a ** -3. + 1 - OM)
    @jax.jit
    def step(dx, v, a0, a1):
        am, da = .5 * (a0 + a1), a1 - a0; v = v + .5 * da / (a0 ** 2 * E(a0)) * force(dx); dx = dx + da / (am ** 3 * E(am)) * v
        return dx, v + .5 * da / (a1 ** 2 * E(a1)) * force(dx)
    ic = fw['ic_mesh'](jax.random.normal(jax.random.PRNGKey(SEED), (N,) * 3), OM, S8); t = fw['table']; a = cfg.a_init
    dx = t.D_init(OM) * jpm.pm_forces(jnp.zeros((N, N, N, 3), jnp.float32), delta=fft3d(ic), paint_absolute_pos=False); v = a ** 2 * t.f_init(OM) * E(a) * dx
    A = np.exp(np.linspace(np.log(a), 0, STEPS + 1)).astype(np.float32)
    for i in range(STEPS): dx, v = step(dx, v, A[i], A[i + 1])
    k2 = sum(q ** 2 for q in jnp.meshgrid(*[2 * np.pi * jnp.fft.fftfreq(N)] * 3, indexing='ij')); sm = lambda f: jnp.fft.ifftn(jnp.fft.fftn(f) * jnp.exp(-.5 * k2)).real
    noise = jax.random.normal(jax.random.PRNGKey(77), (N,) * 3); x = jnp.mod(lat + dx.reshape(-1, 3), float(N)); mu = jax.grad(lambda p: (sm(cic3d(p, N)) * noise).sum())(x)
    return x, mu / mu.std(), short
def best(f, rep):
    f(); T = []
    for _ in range(rep): q = time.perf_counter(); f(); T.append((time.perf_counter() - q) * 1e3)
    return min(T), float(np.median(T))
rows = []
for N in (16, 24, 32, 48, 64, 96, 128):
    x, mu, short = scene(N); n = N ** 3; one = jnp.ones(n); CH = 1 << 16
    vjp = jax.jit(lambda q, m, c: ffi.softened_direct_force_vjp(x, m, q, c, box_length=float(N), **kw)); frc = jax.jit(lambda q: ffi.softened_direct_force(x, one, q, box_length=float(N), **kw))
    def brute(m, c): return jnp.concatenate([vjp(x[i:i + CH], m, c[i:i + CH]) for i in range(0, n, CH)]).block_until_ready()
    def bruteF(): return jnp.concatenate([frc(x[i:i + CH]) for i in range(0, n, CH)]).block_until_ready()
    tb = jax.jit(lambda p, c: jax.vjp(short, p)[1](c)[0]); tf = jax.jit(short); both = jax.jit(lambda p, c: (lambda o: (o[0], o[1](c)[0]))(jax.vjp(short, p)))
    R = 9 if n < 3e5 else 3 if n < 1e6 else 1
    r = dict(n=n, brute=best(lambda: brute(one, mu), R), brute_force=best(bruteF, R), tree=best(lambda: tb(x, mu).block_until_ready(), 15), tree_force=best(lambda: tf(x).block_until_ready(), 15), tree_both=best(lambda: jax.block_until_ready(both(x, mu)), 15))
    tgt = brute(one, mu); src = sum(brute(mu[:, b], jnp.zeros_like(mu).at[:, b].set(1.)) for b in range(3)); ref = tgt - src; g = tb(x, mu); L = jnp.linalg.norm
    r['error'] = float(L(g - ref) / L(ref)); r['target_only'] = [float(L(tgt) / L(ref)), float(np.degrees(np.arccos((tgt * ref).sum() / L(tgt) / L(ref))))]; F = bruteF(); r['force_error'] = float(L(tf(x) - F) / L(F))
    rows.append(r); print(json.dumps(r), flush=True); json.dump(rows, open(OUT / 'brute_bench.json', 'w'), indent=1)

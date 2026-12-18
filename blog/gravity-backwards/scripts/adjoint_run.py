"""A 128^3 TreePM run forward to today and its adjoint back to the start, for the opening film.

    CUDA_VISIBLE_DEVICES=1 python scripts/blog/adjoint_run.py            (env jaxdecomp, ~10 min on a V100)

The loss is the mass inside a Gaussian window on one halo today. Writes $BLOG_TMP/adjoint.npz (positions and |dL/dx| at every
step, 1.6 GB, not kept).
"""
import os, sys, json, time
from pathlib import Path
import numpy as np
OUT = Path(__file__).resolve().parent / 'out'; TMP = Path(os.environ['BLOG_TMP'])
TFL = Path('/home/ben.horowitz/apm/treepm-field-level'); sys.path[:0] = [str(TFL), str(TFL / 'scripts')]; os.chdir(TFL)
import _boot  # noqa
import jax, jax.numpy as jnp, jax_cosmo as jc
from scipy.ndimage import gaussian_filter
from tfl.config import Config
from tfl.forward import make_forward, cic3d, lattice_positions, SHORT_SCALE
from tfl.cosmo import make_cosmo
from treepm import make_differentiable_short_force
from jaxpm.distributed import fft3d
import jaxpm.pm as jpm

N, BOX, STEPS, OM, S8, SEED = 128, 64., 48, .30, .80, 11
cfg = Config(n=N, box=BOX, arm='treepm', softening=.25, kdk_steps=STEPS, max_depth=7, bwd='stoch', a_init=.05)
fw = make_forward(cfg); lat = lattice_positions(N); cosmo = make_cosmo(OM, S8, cfg)
short = make_differentiable_short_force(jnp.ones(N ** 3), float(N), r_split=2., softening=.25, beta=2.5, r_cut_mult=4.5, max_depth=7,
                                        beta_bwd=6., r_cut_mult_bwd=8., bwd_source='fused', bwd_stoch_r_in_mult=4., bwd_stoch_prob=.125)
def force(dx, sd): return 1.5 * OM * (fw['pm_force'](dx) + SHORT_SCALE * short(jnp.mod(lat + dx.reshape(-1, 3), float(N)), sd).reshape(N, N, N, 3))
E = lambda a: jnp.sqrt(OM * a ** -3. + 1 - OM)
def step(dx, v, a0, a1, sd):
    am, da = .5 * (a0 + a1), a1 - a0
    v = v + .5 * da / (a0 ** 2 * E(a0)) * force(dx, sd); dx = dx + da / (am ** 3 * E(am)) * v
    return dx, v + .5 * da / (a1 ** 2 * E(a1)) * force(dx, sd + 1.)
jstep = jax.jit(step)
@jax.jit
def back(dx, v, a0, a1, sd, lx, lv): return jax.vjp(lambda d, w: step(d, w, a0, a1, sd), dx, v)[1]((lx, lv))

wn = jax.random.normal(jax.random.PRNGKey(SEED), (N,) * 3); ic = fw['ic_mesh'](wn, OM, S8); t = fw['table']; a = cfg.a_init
f0 = jpm.pm_forces(jnp.zeros((N, N, N, 3), jnp.float32), delta=fft3d(ic), paint_absolute_pos=False)
dx = t.D_init(OM) * f0; v = a ** 2 * t.f_init(OM) * E(a) * dx
A = np.exp(np.linspace(np.log(a), 0, STEPS + 1)).astype(np.float32)
X, V = [np.asarray(dx)], [np.asarray(v)]; t0 = time.time()
for i in range(STEPS):
    dx, v = jstep(dx, v, A[i], A[i + 1], jnp.full((1,), float(2 * i))); X.append(np.asarray(dx)); V.append(np.asarray(v))
print('forward', time.time() - t0, 's', flush=True)
rho = gaussian_filter(np.asarray(cic3d(lat + dx.reshape(-1, 3), N)), 1.5, mode='wrap')
xh = jnp.array(np.unravel_index(rho.argmax(), rho.shape), jnp.float32); print('halo at', xh, 'density', rho.max())
def loss(d):
    r = jnp.mod(lat + d.reshape(-1, 3) - xh + N / 2, float(N)) - N / 2
    return jnp.exp(-.5 * (r ** 2).sum(-1) / 2. ** 2).sum()
L, lx = jax.value_and_grad(loss)(dx); lv = jnp.zeros_like(v); G = [np.asarray(jnp.linalg.norm(lx, axis=-1))]; t0 = time.time()
for i in reversed(range(STEPS)):
    lx, lv = back(jnp.asarray(X[i]), jnp.asarray(V[i]), A[i], A[i + 1], jnp.full((1,), float(2 * i)), lx, lv); G.append(np.asarray(jnp.linalg.norm(lx, axis=-1)))
print('backward', time.time() - t0, 's; loss', float(L), '|g| first/last', np.linalg.norm(G[0]), np.linalg.norm(G[-1]), flush=True)
np.savez(TMP / 'adjoint.npz', dx=np.stack(X).astype(np.float16 if False else np.float32), g=np.stack(G[::-1]), a=A, xh=np.asarray(xh))


"""Smooth films for the post: test flows 0-2 of every problem at 49 times, with the solver's exact response to two nudges of the start.
source prob/env.sh; python web/scripts/films.py blast|rt|cool|turb   -> results/blog/film_<name>.npz (x64, login GPU, minutes); also times the RT solver"""
import sys, time; sys.path.insert(0, "prob"); sys.path.insert(0, ".")
import jax; jax.config.update("jax_enable_x64", True); import jax.numpy as jnp, numpy as np
name, K = sys.argv[1], 48; tm = jax.tree_util.tree_map; ready = jax.block_until_ready
def timed(f, *a): ready(f(*a)); t = time.time(); r = ready(f(*a)); return r, time.time() - t
if name == "turb":
    from src.common import load_config; from src import solver as S
    cfg = load_config("configs/base.yaml", ["data.t_snap=%r" % (2 / K), "data.n_snap=%d" % K]); fm = S.make_flow_map(cfg); n = 128
    def vort(y): vx, vy = y[:, 1], y[:, 2]; d = lambda q, a: (jnp.roll(q, -1, a) - jnp.roll(q, 1, a)) * n / 2; return d(vy, 1) - d(vx, 2)
    f0 = lambda w: vort(jnp.concatenate([fm.ic(w)[jnp.array([0, 1, 2, 4]), ..., 0][None], fm.rollout(w)])); Z, J = [], []; run = jax.jit(lambda w, v: jax.jvp(f0, (w,), (v,)))
    for i in range(3):
        w = jax.random.normal(jax.random.PRNGKey(9000 + i), (n, n)); vs = [jax.random.normal(jax.random.PRNGKey(9100 + i), (n, n))]; o = [run(w, v) for v in vs]; Z.append(np.asarray(o[0][0], np.float32)); J.append([np.asarray(q[1], np.float32) for q in o])
    np.savez(f"results/blog/film_turb.npz", z=np.array(Z), j=np.array(J), times=np.linspace(0, 2, K + 1)); print("turb", np.array(Z).shape, np.array(J).shape, np.isfinite(J).all()); raise SystemExit
import gen; from problems import Problem
gen.Problem = lambda nm, **o: Problem(nm, K=K, **o); P, f, *_, theta = gen.make(name)
jv = jax.jit(lambda th, v, d: jax.jvp(lambda q: f(q, d)[:, 0], (th,), (v,))); Z, J, T = [], [], {}
for i in range(3):
    th, V = theta(2_000_000 + i); dts, info = P.schedule(th); assert info["reached"]; o = [jv(th, tm(lambda a: a[k], V), dts) for k in (0, 3 if name == "blast" else 2)]; Z.append(np.asarray(o[0][0], np.float32)); J.append([np.asarray(q[1], np.float32) for q in o]); print(name, i, "steps", sum(info["steps"]), flush=True)
if name == "rt":
    P8 = Problem("rt"); dts, _ = P8.schedule(th); _, T["forward"] = timed(jax.jit(lambda q, d: P8.rollout(q, d)), th, dts); g = jax.jit(jax.value_and_grad(lambda q, d: jnp.sum(P8.rollout(q, d, ckpt=True)[-1] ** 2))); _, T["gradient"] = timed(g, th, dts)
    t = time.time(); P8.schedule(th); T["schedule"] = time.time() - t; print(T, jax.devices()[0].device_kind)
np.savez(f"results/blog/film_{name}.npz", z=np.array(Z), j=np.array(J), times=np.concatenate([[0], P.times]), **T); print(name, np.array(Z).shape, np.array(J).shape, np.isfinite(J).all())

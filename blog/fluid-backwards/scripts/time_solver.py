"""Seconds for directional derivatives of the Rayleigh-Taylor solver, 1 and 8 at a time (x64, one V100)."""
import sys, time, json; sys.path.insert(0, "prob"); import jax; jax.config.update("jax_enable_x64", True); import jax.numpy as jnp; from problems import Problem
P = Problem("rt"); th = P.sample(0); dts, _ = P.schedule(th); tm = jax.tree_util.tree_map; R = {}
for n in (1, 8):
    V = tm(lambda *q: jnp.stack(q), *[P.tangent("w", i) for i in range(n)]); g = jax.jit(lambda V: jax.vmap(lambda v: jax.jvp(lambda q: P.rollout(q, dts), (th,), (v,))[1])(V)); jax.block_until_ready(g(V)); t = time.time(); jax.block_until_ready(g(V)); R[n] = time.time() - t
print(R); json.dump(R, open("results/blog/time_solver.json", "w"))

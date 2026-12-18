"""data/sweep.js and data/sweep_*.js for the demo "one star or the whole cluster" from the output of sweep.cpp. Needs only numpy.

    for e in .05 .06 .07 .08 .09 .10 .11 .12 .13 .14 .15 .16 .17 .18 .19 .20; do /tmp/sweep 2000 $e 121 .5 1.1 40 5 $DIR/sw_2000_$e.bin $DIR/pa_2000_$e.bin; done
    python build_sweep.py $DIR

sweep.js holds the curves of all softenings, sweep_<k>.js the star positions of softening number k and the paths of three stars. "sign": how often the exact derivative of a property of the cluster has the sign of
its trend, for starting speeds 0.75 to 1.05. Trend: slope of a quadratic fitted to the runs within 0.1 in starting speed. STAR is typical: at several times its jumps between
neighboring runs are close to the median star's. The stars of PATHS are typical in the same way. "shift": mean relative change against the sharpest force, same speeds.
Properties: spread = rms distance from the center; disp = velocity dispersion along one direction, rms speed / sqrt(3). The center of mass stays at rest at 0.
"""
import base64, json, sys
from pathlib import Path
import numpy as np

K, NT, N, STAR, HALF = 121, 9, 2000, 994, 8.0
PATHS = [STAR, 1659, 1645]  # start 1.7, 0.6 and 1.2 scale lengths from the center
EPS = [f".{i:02d}" for i in range(5, 21)]
q = np.linspace(.5, 1.1, K); m = (q >= .75 - 1e-9) & (q <= 1.05 + 1e-9)
data = Path(__file__).resolve().parents[2] / "web/blog/data"
out = dict(q=[.5, 1.1, K], times=list(range(5, 45, 5)), eps=[float(e) for e in EPS], star=STAR, paths=PATHS, half=HALF, runs=[]); ref = {}
f = lambda a: [[float(f"{v:.4g}") for v in a[:, t]] for t in range(NT - 1)]
for i, e in enumerate(EPS):
    d = np.fromfile(Path(sys.argv[1]) / f"sw_{N}_{e}.bin").reshape(K, NT, 4, N, 3)[:, 1:]
    X, T, V, U = (d[:, :, c] for c in range(4))
    run = dict(x=f(X[:, :, STAR, 0]), dx=f(T[:, :, STAR, 0])); jump = abs(np.diff(X[..., 0], axis=0)).mean(0)
    print(e, "jump star/median", (jump[:, STAR] / np.median(jump, 1)).round(2), "max |x|", abs(X[:, :, STAR, 0]).max().round(2))
    for name, A, B, c in (("spread", X, T, 1), ("disp", V, U, 3)):
        S = np.sqrt((A**2).sum(-1).mean(-1) / c); dS = (A * B).sum(-1).mean(-1) / (c * S)
        trend = np.array([[np.polyfit(q[n] - a, S[n, t], 2)[1] for t in range(NT - 1)] for a in q for n in [abs(q - a) < .1 + 1e-9]])
        ref.setdefault(name, S); sign = (dS[m] * trend[m] > 0).mean(0)
        print("  ", name, "sign", sign.round(2), "median |dS|", np.array2string(np.median(abs(dS[m]), 0), precision=2), "trend", np.median(trend[m], 0).round(2), "shift", (S / ref[name] - 1)[m].mean(0).round(3), "range", S.min().round(2), S.max().round(2))
        run[name] = dict(S=f(S), dS=f(dS), trend=f(trend), sign=[round(float(v), 4) for v in sign])
    # every second run, x and y, one byte each on an asinh scale: fine in the center, coarse outside
    b = np.clip(np.round(np.arcsinh(X[::2, :, :, :2] / .5) / np.arcsinh(HALF / .5) * 127), -127, 127).astype(np.int8)
    # paths: every second run, every 0.2 time units from 0, the three stars, x and y; two bytes each, 32767 = HALF
    p = np.fromfile(Path(sys.argv[1]) / f"pa_{N}_{e}.bin", np.float32).reshape(K, -1, N, 2)[::2][:, :, PATHS]; assert abs(p).max() < HALF
    p = np.round(p / HALF * 32767).astype("<i2")
    (data / f"sweep_{i}.js").write_text(f'(window.SWEEP_XY=window.SWEEP_XY||[])[{i}]="{base64.b64encode(b.tobytes()).decode()}";(window.SWEEP_PATH=window.SWEEP_PATH||[])[{i}]="{base64.b64encode(p.tobytes()).decode()}";\n')
    out["runs"].append(run)
(data / "sweep.js").write_text("window.SWEEP_DATA=" + json.dumps(out, separators=(",", ":")) + ";\n")
for g in sorted(data.glob("sweep*")): print(g.name, g.stat().st_size)

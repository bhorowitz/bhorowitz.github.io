"""Everything generated for the post: media/*.webp, *.jpg and data/numbers.js.   source envs/poseidon/bin/activate; python web/scripts/build.py [flows compare solve hero numbers]
Inputs: results/blog (films.py, time_net.py, time_solver.py, rt_gn.py / blast_gn.py --trace), runs/prob/*/score.npz, results/inv/*, logs/inv/rgn_*."""
import sys, json, re, glob, os; import numpy as np, h5py; from pathlib import Path; from PIL import Image, ImageDraw, ImageFont; import matplotlib; matplotlib.use("Agg"); from matplotlib import colormaps, font_manager
os.chdir(Path(__file__).resolve().parents[2]); sys.path.insert(0, "inv"); OUT = Path("web/blog"); WHAT = sys.argv[1:] or ["flows", "compare", "solve", "hero", "numbers"]
VI, RB = colormaps["viridis"], colormaps["RdBu_r"]; rgb = lambda a, lo, hi, cm=VI: (255 * cm(np.clip((a - lo) / (hi - lo), 0, 1))[..., :3]).astype(np.uint8); up = lambda im: np.flipud(np.swapaxes(im, 0, 1))          # x right, y up
def atlas(ims, cols, fn, q=84): n = len(ims); rows = -(-n // cols); A = np.zeros((rows * 128, cols * 128, 3), np.uint8); [A.__setitem__((slice(128 * (k // cols), 128 * (k // cols) + 128), slice(128 * (k % cols), 128 * (k % cols) + 128)), im) for k, im in enumerate(ims)]; Image.fromarray(A).save(OUT / "media" / fn, quality=q, method=6)
def js(name, d): (OUT / "data" / f"{name}.js").write_text(f"window.{name.upper()} = {json.dumps(d, separators=(',', ':'))};\n")
r4 = lambda a, k=4: np.round(np.asarray(a, float), k).tolist()
META = {}
if "flows" in WHAT:
    F = {}
    for p in ("blast", "rt", "cool", "turb"):
        z = np.load(f"results/blog/film_{p}.npz"); F[p] = dict(times=r4(z["times"], 5), nudges=z["j"].shape[1])
        for i in range(2):
            lo, hi = np.percentile(z["z"][i], [.3, 99.7]); atlas([up(rgb(a, lo, hi)) for a in z["z"][i]], 7, f"flow_{p}_{i}.webp")
            for k in range(z["j"].shape[1]): v = np.percentile(abs(z["j"][i, k, -1]), 99.3); atlas([up(rgb(a, -v, v, RB)) for a in z["j"][i, k]], 7, f"nudge_{p}_{i}_{k}.webp")
    js("flows", F)
PAIR = dict(rt=("A_N64_s0_st2long_lr1", "B_N64_s0_st2_lr1_lam0.03"), blast=("A_N64_s0_st2long_lr0.333", "B_N64_s0_st2_lr0.333_lam0.03")); TAN = dict(rt=(0, 2, 3), blast=(0, 1, 3)); GAIN = 3
if "compare" in WHAT:
    C = {}
    for p, (a, b) in PAIR.items():
        std = np.load(f"data/prob/{p}/norm.npz")["std"]; h = h5py.File(f"data/prob/{p}/test/shard_000000.h5"); J = h["jv"][:6, :, -1, 0]; f = [np.load(f"runs/prob/{p}/{q}/fields.npz")["dt4_j"][:, -1, :, 0] * std[0] for q in (a, b)]; ims, E = [], []
        for i in range(6):
            for t in TAN[p]:
                s, v = J[i, t], np.percentile(abs(J[i, t]), 99.3); ims += [up(rgb(q, -v, v, RB)) for q in (s, f[0][i, t], f[1][i, t], GAIN * (f[0][i, t] - s), GAIN * (f[1][i, t] - s))]; E.append([round(100 * float(np.linalg.norm(q[i, t] - s) / np.linalg.norm(s)), 1) for q in f])
        atlas(ims, 5, f"compare_{p}.webp", 88); C[p] = E
    js("compare", C)
def rt_truth(): from rt_common import observations, truth, eta, M; D, d, sig = observations(8); return D, d, truth(D), eta, M
def blast_pieces():
    sys.path.insert(0, "poseidon"); from blast_gn import ic_pieces, observations, SIG; PHI, R, k = ic_pieces(); D, d, sig = observations(8); return R, D, d, SIG
def steps(z): c = z["trace_c"]; keep = [0] + [k for k in range(1, len(c)) if np.abs(c[k] - c[k - 1]).max() > 2e-3 and np.linalg.norm(c[k] - c[k - 1]) > 4e-3 * np.linalg.norm(c[-1])]; return keep if keep[-1] == len(c) - 1 else keep + [len(c) - 1]
if "solve" in WHAT or "hero" in WHAT: R, DB, dB, SIG = blast_pieces()
if "solve" in WHAT:
    S = dict(rt=[], blast=[]); D, d, ct, eta, M = rt_truth()
    for i in (0, 2):
        z = np.load(f"results/blog/trace/rt_B64/target_{i:03d}.npz"); K = steps(z); lo, hi = np.percentile(D["z"][i, -1, 0], [.3, 99.7]); atlas([up(rgb(q, lo, hi)) for q in [d[i, 0]] + [z["trace_y"][k, 0] for k in K]], 6, f"solve_rt_{i}.webp", 88); e = eta(ct[i]); g = eta(z["trace_c"][K])
        S["rt"].append(dict(flow=i, n=len(K), step=K, chi2=r4(z["hist"][K, 2], 2), truth=r4(e, 3), curve=r4(g, 3), err=r4(np.sqrt(((g - e) ** 2).sum((1, 2)) / (e ** 2).sum()), 3), g=r4(z["trace_c"][K][:, M] - ct[i, M], 4), ratio=r4(z["trace_c"][K][:, M + 1] - ct[i, M + 1], 4)))
    for i in (0, 2):
        z = np.load(f"results/blog/trace/blast_B64st2/target_{i:03d}.npz"); K = steps(z); lo, hi = np.percentile(DB["z"][i, -1, 0], [.3, 99.7]); c = z["trace_c"][K]; ic = np.tensordot(c[:, :-1], R, 1) - .5 * SIG ** 2; T = DB["z"][i, 0, 0]; l0, h0 = np.percentile(T, [.3, 99.7]); inside = DB["z"][i, -1, 3] > np.log(.04)
        atlas([up(rgb(q, lo, hi)) for q in [dB[i, 0]] + [z["trace_y"][k, 0] for k in K]], 6, f"solve_blast_{i}.webp", 88); atlas([up(rgb(q, l0, h0)) for q in [T] + list(ic)], 6, f"solve_blast_{i}_start.webp", 88)
        S["blast"].append(dict(flow=i, n=len(K), step=K, chi2=r4(z["hist"][K, 2], 2), err=r4([np.sqrt(((q - T)[inside] ** 2).sum() / ((T + .5 * SIG ** 2)[inside] ** 2).sum()) for q in ic], 3), E=r4(np.exp(c[:, -1] - DB["s"][i, 0]) - 1, 4)))
    js("solve", S)
if "hero" in WHAT:
    i = 0; z = np.load(f"results/blog/trace/blast_B64st2/target_{i:03d}.npz"); K = steps(z); fl = np.load("results/blog/film_blast.npz")["z"][i]; T = DB["z"][i, 0, 0]; ic = np.tensordot(z["trace_c"][K][:, :-1], R, 1) - .5 * SIG ** 2; lo, hi = np.percentile(fl, [.3, 99.7]); l0, h0 = np.percentile(T, [.3, 99.7]); P, G, TOP, BOT = 400, 22, 44, 34; W, H = 3 * P + 2 * G, P + TOP + BOT
    ft = lambda s, w="regular": ImageFont.truetype(font_manager.findfont(font_manager.FontProperties(family="DejaVu Sans", weight=w)), s); big = lambda a, l, h: np.asarray(Image.fromarray(up(rgb(a, l, h))).resize((P, P), Image.BICUBIC)); frames, dur = [], []
    def frame(a, b, c, sub, ms):
        im = Image.new("RGB", (W, H), "#050609"); dr = ImageDraw.Draw(im)
        for k, (q, t) in enumerate(((a, "What happened"), (b, "The network's guess of the start"), (c, "The true start"))):
            x = k * (P + G); dr.text((x, 10), t, font=ft(18, "bold"), fill="#e9e7e1"); dr.rectangle((x, TOP, x + P - 1, TOP + P - 1), fill="#0d0f15", outline="#2a2e39")
            if q is not None: im.paste(Image.fromarray(q), (x, TOP))
            dr.text((x, TOP + P + 9), sub[k], font=ft(15), fill="#a5a6a3")
        frames.append(im); dur.append(ms)
    for k in range(0, 49): frame(big(fl[k], lo, hi), None, None, ("the blast spreads…" if k < 48 else "this is all the network sees", "", ""), 70 if k < 48 else 900)
    end = big(dB[i, 0], lo, hi); prev = None
    for n, k in enumerate(K):
        cur = big(ic[n], l0, h0).astype(float)
        if prev is not None: [frame(end, (prev + (cur - prev) * w).astype(np.uint8), None, ("seen, with 5% noise", f"step {k} of {K[-1]}", ""), 70) for w in (.33, .67)]
        frame(end, cur.astype(np.uint8), None, ("seen, with 5% noise", f"step {k} of {K[-1]}", ""), 260); prev = cur
    frame(end, cur.astype(np.uint8), big(T, l0, h0), ("seen, with 5% noise", "final guess", "never shown to the network"), 3200); frames[0].save(OUT / "media/hero.webp", save_all=True, append_images=frames[1:], duration=dur, loop=0, quality=72, method=4); frames[-1].save(OUT / "media/hero.jpg", quality=88); print("hero", len(frames), sum(dur) / 1000, "s", os.path.getsize(OUT / "media/hero.webp") // 1000, "kB")
if "numbers" in WHAT:
    rng = np.random.default_rng(0); RT = "results/inv/rt_full/"; BL = "results/inv/blast_full/"; N = {}
    def rat(x, y): n = len(x); q = [y[j].mean() / x[j].mean() - 1 for j in rng.integers(0, n, (5000, n))]; return [round(100 * float(v), 1) for v in (y.mean() / x.mean() - 1, *np.quantile(q, [.025, .975]))] + [round(float(x.mean()), 4), round(float(y.mean()), 4), int((y < x).sum()), n]
    sc = lambda p, r, q: np.load(f"runs/prob/{p}/{r}/score.npz")[f"dt4_{q}"][:, -1].reshape(128, -1).mean(1); hist = lambda d: {int(f[-7:-4]): np.load(f)["hist"] for f in sorted(glob.glob(d + "/target_*.npz"))}
    def ev(h): w = np.where(h[:, 2] <= 1.1)[0]; return h[w[0], 0] if len(w) else np.inf
    def inv(k): s = np.load(RT + k + "/score.npz"); o = np.argsort(s["i"]); return dict(start=s["rel"][o], gravity=abs(s["c"][o, 72]), ratio=abs(s["c"][o, 73]), final=s["zerr"][o].mean(-1))
    def evals(x, y): i = [j for j in x if j in y and np.isfinite(ev(x[j])) and np.isfinite(ev(y[j]))]; return rat(np.array([ev(x[j]) for j in i]), np.array([ev(y[j]) for j in i]))
    for n, ra, rb, ka, kb in (("rt1", *PAIR["rt"], "A64L_j2", "B64_j2"), ("rt2", "A_N64_s1_set2_st2long_lr1", "B_N64_s1_set2_st2_lr1_lam0.03", "A64Lr_j2", "B64r_j2")):
        a, b = inv(ka), inv(kb); ok = (a["start"] < .2) & (b["start"] < .2); N[n] = dict(field=rat(sc("rt", ra, "val"), sc("rt", rb, "val")), nudge=rat(sc("rt", ra, "jvp"), sc("rt", rb, "jvp")), **{q: rat(a[q][ok], b[q][ok]) for q in a}, **(dict(evals=evals(hist(RT + "refine_" + ka), hist(RT + "refine_" + kb))) if min(len(hist(RT + "refine_" + q)) for q in (ka, kb)) == 32 else {}), solved=int(ok.sum()), all64={q: rat(a[q], b[q]) for q in a}, stuck=[int((~(a["start"] < .2)).sum()), int((~(b["start"] < .2)).sum())], refined=[len(hist(RT + "refine_" + q)) for q in (ka, kb)])
    A, B = [[f"{q}_N64_s{s}_{t}" for s in range(3)] for q, t in (("A", "st2long_lr0.333"), ("B", "st2_lr0.333_lam0.03"))]; m = lambda f, ks: np.mean([f(k) for k in ks], 0)
    def bl(k): s = np.load(BL + k + "_err1/score.npz"); return dict(start=s["ic_in"], outside=s["ic_out"], gravity=abs(s["lnE"] - s["lnEtrue"]), final=s["zerr"][:, -1].mean(-1), evals=np.array([ev(h) for h in hist(BL + f"refine_{k}_err1").values()]))
    PA, PB = [[bl(k) for k in q] for q in (("A64L", "A64Ls1", "A64Ls2"), ("B64st2", "B64st2s1", "B64st2s2"))]; N["blast"] = dict(field=rat(m(lambda r: sc("blast", r, "val"), A), m(lambda r: sc("blast", r, "val"), B)), nudge=rat(m(lambda r: sc("blast", r, "jvp"), A), m(lambda r: sc("blast", r, "jvp"), B)), **{q: rat(np.mean([x[q] for x in PA], 0), np.mean([x[q] for x in PB], 0)) for q in PA[0]})
    N["a256"] = dict(field=round(100 * float(sc("rt", "A_N256_s0_plateau_lr3", "val").mean()), 2), start=round(float(np.median(inv("A256_j2")["start"])), 4), b64=round(float(np.median(inv("B64_j2")["start"])), 4), a64=round(float(np.median(inv("A64L_j2")["start"])), 4))
    # misfit against the clock, flows 4-15 (solved by every method, and with a logged solve time; 0-3 were the pilot)
    sec = {k: {int(x[1]): int(x[2]) for f in glob.glob(f"logs/inv/rgn_{k}-*.out") for x in re.finditer(r"j2 flow (\d+): .*?, (\d+)s", open(f).read())} for k in ("A64L", "B64", "A256")}; FL = range(4, 16); T = np.arange(0, 361, 4); cur = {}; done = {}
    for k in ("solver", "A64L_j2", "B64_j2", "A256_j2"):
        h = hist(RT + "refine_" + k); C, t1 = [], []
        for i in FL:
            q = h[i]; t0 = 0 if k == "solver" else sec[k[:-3]].get(i, np.nan); dt = np.median(np.diff(q[:, 5])); t = t0 + dt * np.arange(1, len(q) + 1); b = np.minimum.accumulate(q[:, 2]); C.append(np.where(T < t[0], np.inf, np.interp(T, t, b))); e = ev(q); t1.append(t0 + dt * e)
        C = np.array(C); med = np.median(C, 0); cur[k] = [None if not np.isfinite(med[j]) else round(float(med[j]), 3) for j in range(len(T))]; done[k] = dict(median=round(float(np.median(t1)), 0), reached=int(np.isfinite(t1).sum()), evals=float(np.median([ev(h[i]) for i in FL])), solve=0 if k == "solver" else float(np.median([sec[k[:-3]].get(i, np.nan) for i in FL]))); 
    N["clock"] = dict(T=T.tolist(), cur=cur, done=done); N["net"] = json.load(open("results/blog/time_net.json")); N["jac8"] = json.load(open("results/blog/time_solver.json"))["8"]; z = np.load("results/blog/film_rt.npz"); N["sol"] = {k: round(float(z[k]), 3) for k in ("forward", "gradient", "schedule")}
    js("numbers", N); print(json.dumps({k: v for k, v in N.items() if k != "clock"}, indent=1)); print(json.dumps(done, indent=1))

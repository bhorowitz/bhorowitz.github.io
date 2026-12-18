# Blog post: Running gravity backwards through a stochastic tree

Plain static files. Nothing to build. Same layout as `BaryonBridge/web/blog`.

| Edit this | For |
|---|---|
| `index.html` | All text, captions and formulas (`$...$` inline, `$$...$$` display LaTeX) |
| `css/style.css` | Colors, type, layout (from the BaryonBridge post; this post's own rules are at the end) |
| `js/post.js` | Mounts the widgets, then renders LaTeX; reduced-motion handling |
| `js/kit.js` | Shared helpers: canvas, quadtree, particle scene, log-log chart |
| `js/tree2d.js` | Barnes-Hut and stochastic Barnes-Hut: force on a draggable target, or energy of all particles |
| `js/cover.js` | The cover: a stochastic walk on a radial tree, computed live |
| `js/graphs.js` | The graph diagrams. Looping animations: brute force against the tree, the tree walk (Barnes-Hut, stochastic, backward). Still: the lines of the two halves |
| `js/charts.js` | Two still charts: cost of the adjoint, growth of the gradient |
| `js/orbits.js` | The twin clusters, live: nudged start, Barnes-Hut, stochastic tree, 30 random particles |
| `js/sweep.js` | One particle or the whole cluster against the starting speed, with exact gradients; for 16 softenings; loads `data/sweep.js` when the reader gets near and `data/sweep_<k>.js` (2.8 MB, the particles and three paths) for each softening picked |
| `js/halves.js` | Target half, source half and their sum (a still, computed in the browser) |
| `js/shell.js` | Russian roulette on the outer shell |
| `js/pk.js`, `js/hmc.js` | The power chart; the closing HMC animation and triangle plot |
| `media/`, `data/` | Generated pictures, films and data; don't edit by hand |
| `vendor/katex/` | KaTeX, unmodified |

Preview: open `index.html`, or run `python3 -m http.server` here and visit http://localhost:8000.

The widgets compute everything live in the browser, except the starting-speed sweep, the power chart and the HMC player.

Not used by the page any more, kept in case you want them back: `js/adjoint.js` (the disk that is steered into a shape), `Graphs.Chain` in
`js/graphs.js` (the leapfrog and its adjoint) and `media/hero.*` (the film of a halo's gradient). `adjoint.js` uses the same adjoint as the 3D code (target and
source half, leapfrog run backwards); its gradient agrees with finite differences to about seven digits.

## Rebuilding the media and data

From the `treepm` root, one GPU at a time (GPU 1 on igpu), `BLOG_TMP` a scratch folder with 2 GB free:

    CUDA_VISIBLE_DEVICES=1 python scripts/blog/posterior_fields.py    # jaxdecomp; out/fields.npz, out/pk.json
    python scripts/blog/build_hmc.py                                  # jaxdecomp, CPU; data/hmc.js, media/hmc_*.webp
    python scripts/blog/recon_fig.py                                  # jaxdecomp, CPU; media/recon.jpg
    CUDA_VISIBLE_DEVICES=1 python scripts/blog/adjoint_run.py         # jaxdecomp; $BLOG_TMP/adjoint.npz (1.6 GB, delete afterward)
    CUDA_VISIBLE_DEVICES=1 python scripts/blog/grad_bench.py          # jaxdecomp; out/grad_bench.json
    CUDA_VISIBLE_DEVICES=1 python scripts/blog/hero_film.py           # baryonbridge (needs torch; uses BaryonBridge/scripts/blog/render.py); media/hero.*

`data/pk.js` is `out/pk.json` with `window.PK_DATA=` in front.

    CUDA_VISIBLE_DEVICES=1 python scripts/blog/brute_bench.py         # jaxdecomp; out/brute_bench.json, copied by hand into js/charts.js
    g++ -O3 -march=native -fopenmp -o /tmp/orbits scripts/blog/orbits.cpp && /tmp/orbits > scripts/blog/out/orbits.log   # CPU
    g++ -O3 -march=native -ffast-math -fopenmp -o /tmp/sweep scripts/blog/sweep.cpp                                      # CPU, 10 GB of scratch
    for e in .05 .06 .07 .08 .09 .10 .11 .12 .13 .14 .15 .16 .17 .18 .19 .20; do /tmp/sweep 2000 $e 121 .5 1.1 40 5 $BLOG_TMP/sw_2000_$e.bin $BLOG_TMP/pa_2000_$e.bin; done; python scripts/blog/build_sweep.py $BLOG_TMP    # data/sweep*.js

## Where the numbers come from

- Posterior table, contours, widths: the 64^3 chains in `treepm-field-level` on the converged truth (128 Mpc/h, R = 1 cell,
  sigma_n = 0.35). Burn-in per chain is in the docstring of `build_hmc.py`.
- "Data made by the very same TreePM": softening 0.5, data seeds 0, 1 and 2, first 40% of each chain dropped.
- Power at fixed initial conditions: `out/pk.json`. FastPM step factors give 0.78 against 0.76 for the plain leapfrog.
- Brute force against the tree: `out/brute_bench.json`. Brute force is charged for one pass over the pairs.
- Orbits: the table, the heating and the growth of the gradient are in `out/orbits.log` (2,000 particles, CPU).
- Starting-speed sweep (softening 0.05 to 0.20): the percentages and the changes against the sharpest force are printed by `build_sweep.py`. The derivative is carried forward with each run; it agrees
  with finite differences of 1e-8 in starting speed until the sharp one grows too large for them (time 25).
- Particle number, fixed against shrinking softening: `scripts/blog/nscan.sh` (two hours on 30 CPU threads), then `python scripts/blog/nscan.py OUTDIR > scripts/blog/out/nscan.log`. Growth time is "late" of
  "one" (fit over times 40 to 60, mean over clusters), the other column is "past 3x" of "spread", sets a and b. 8 clusters at 600 and 1,200 particles, 6 at 2,000, 4 at 4,000, 3 at 8,000. Set c
  (softening 0.05 throughout) gives the same N^(1/3). Half the time step changes the growth time by 4% or less.
- Gradient table (times are for the gradient alone) and the target-half error: `out/grad_bench.json`.
- Force benchmark of stochastic Barnes-Hut (262,144 particles): the octree8 benchmark in this repository.
- Energy of all particles in 3D: `scripts/blog/energy3d.cpp` (CPU, four scenes), output in `scripts/blog/out/energy3d.log`. "A fifth to a third" is
  for 16,000 particles, kernel erfc(r/2r_s)/r and beta 0.5 to 0.7.
- Reconstruction: `examples/reconstruction`, run `dist128_treepm`.

## On this site

The scripts above are in `scripts/` here (they came from `treepm/scripts/blog`, and expect to be run from the `treepm` root). `out/fields.npz` (22 MB) is left out; `posterior_fields.py` makes it again.

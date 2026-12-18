# Blog post: Painting gas onto dark matter

Plain static files. Nothing to build.

| Edit this | For |
|---|---|
| `index.html` | All text, captions and formulas (`$...$` inline, `$$...$$` display LaTeX) |
| `css/style.css` | Colors, type, layout (shared with the Tycho post) |
| `js/post.js` | Mounts the widgets, then renders LaTeX; reduced-motion handling for the films |
| `js/toy.js` | The toys: cloud-to-shape and one-cell paths (exact interpolant drift), and the autoguidance widget |
| `js/pm2d.js` | The 2D particle-mesh demo (force calculation, FastPM vs standard factors) |
| `js/cosmo.js` | The interactive 3D view of a sampling trajectory next to the hydro box (CAMELS L50n512 CV_0), at z=0 and z=2 |
| `media/`, `data/` | Generated pictures, films and data; don't edit by hand |
| `vendor/katex/` | KaTeX, unmodified (copied from the Tycho post) |

Preview: open `index.html`, or run `python3 -m http.server` here and visit http://localhost:8000.
The page needs WebGL 2 for the last viewer; everything else is canvas 2D.

## Rebuilding the media and data

From the repository root (GPU jobs on the shared node: use GPU 1, each takes a few minutes):

    CUDA_VISIBLE_DEVICES=1 PYTHONPATH=. python scripts/blog/traj_z0.py --sim 16 --every 2     # Z0 + AG trajectory -> results/blog
    CUDA_VISIBLE_DEVICES=1 PYTHONPATH=. python scripts/blog/fastpm_film.py --sim 16 --steps 96 --pos $TMP/fpm   # FastPM; every particle position (10 GB, delete afterward)
    FASTPM_POS=$TMP/fpm/pos_sim16.npy CUDA_VISIBLE_DEVICES=1 PYTHONPATH=. python scripts/blog/films.py   # media/*.webp, *.jpg (or name one: hero fastpm bridge stills)
    sbatch scripts/blog/traj_l50.sh 0; sbatch scripts/blog/traj_l50.sh 2                       # L50 trajectories at z=0 and z=2 (256^3, ~20 min each) -> results/blog
    python scripts/blog/build_viewer.py --l50                                                  # data/cosmo_*.js
    python scripts/blog/build_viewer.py --l50 --z 2                                            # data/cosmo_z2_*.js
    python scripts/blog/toy_ag.py                                                              # data/toy_ag.js (CPU)
    python scripts/blog/toy_shapes.py                                                          # data/toy_shapes.js (CPU)

`media/wscan.png` is `notes/temperature_summary/figs/wscan_slices_z0.png`. The films are animated WebP (written
with PIL; no ffmpeg on this machine). The toy mixture is defined twice, in `scripts/blog/toy_ag.py` and `js/toy.js`:
change both together. The same holds for the shapes, in `scripts/blog/toy_shapes.py` and `SHAPES` in `js/toy.js`.

Numbers in the text come from the draft (`notes/temperature_summary/main.tex`, abstract and Sections 2.5, 5.7),
from `build_viewer.py` without `--l50` (box-16 hot fractions in the w-scan caption) and from `toy_ag.py` (toy hot fractions).

Costs: hydro 6,000 CPU hours on average (arXiv:2010.00619) or 3,000 for IllustrisTNG, and 250 for N-body (arXiv:2610.33955);
FastPM 0.064 s per step (printed by `fastpm_film.py`); a guided sample 82 s (draft, Summary of the distillation appendix).

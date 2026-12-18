# Blog post: Distillation of autoguided interpolant models: one network instead of two

Follow-up to `web/blog` (Painting gas onto dark matter), on distilling the autoguided sampler. Plain static files; open
`index.html` or run `python3 -m http.server`. The last viewer needs WebGL 2. The link to the first post is `../baryonbridge/`.

| File | What |
|---|---|
| `index.html` | All text, captions, tables and formulas |
| `css/style.css` | The first post's stylesheet plus a section for this post at the end |
| `js/sketch.js` | The opening diagram (`hero`: run, ask, correct) and the three-way sketch (`mount`); both schematic, no data |
| `js/drive.js` | The two cars (SFT vs on-policy / DAgger), trained live in the browser |
| `js/students.js` | The toy students' end points along training |
| `js/charts.js` | The six SVG charts |
| `js/boxes.js` | The 3D side-by-side viewer (shader from `web/blog/js/cosmo.js`) |
| `data/`, `media/` | Generated; don't edit by hand |

## Rebuilding (from the repository root)

    CUDA_VISIBLE_DEVICES=1 PYTHONPATH=. python scripts/blog/student_films.py traj --tmp $TMP/st   # rollouts, 3 GB, delete afterward
    CUDA_VISIBLE_DEVICES=1 PYTHONPATH=. python scripts/blog/student_films.py race --tmp $TMP/st   # media/race.{webp,jpg}
    CUDA_VISIBLE_DEVICES=1 PYTHONPATH=. python scripts/blog/learn_film.py                          # media/learn.{webp,jpg}; needs results/blog/learn_film
    sbatch scripts/blog/learn_curve.sh                                                             # results/blog/learn: both students at every checkpoint
    PYTHONPATH=. python scripts/blog/distill_more.py                                               # data/more.js, media/sz.jpg
    CUDA_VISIBLE_DEVICES=1 python scripts/blog/pick_images.py search --n 96 --out results/blog/img64/cand   # candidates; then `render --seeds ...`
    PYTHONPATH=. python scripts/blog/build_distill.py boxes --tmp $TMP/st                          # data/box_*.js
    PYTHONPATH=. python scripts/blog/build_distill.py charts                                       # data/charts.js, prints the numbers
    (cd scripts/blog && python build_distill.py toy)                                               # data/toy_students.js
    (cd scripts/blog && python toy_gap.py --blog --s 1 --w 4 --student 8 --init 3 --seeds 1)       # one toy case; see below

## Where the numbers come from

- Hot gas (share recovered, share of simulation): `f_hot_6` in `results/c45/agd/eval_{C,C0}` and `results/c45/cont/eval`, mean over the ten
  boxes of log10(model / hydro), box bootstrap. On-policy = student C, SFT = C0 (`train_offpolicy.sh`, beta = 0), more training = `z0cont_30k`.
  The draft gives 6% for the last one (from rounded values); unrounded it is 5%.
- Omega_m shifts: `featdist*` logs of the T + Mgas network. Mean SZ: `tsz_C.npz`, `tsz_C0.npz`, and the draft's table for more training.
- z=2: `results/c45/agd_z2/eval_C` (ratio of box-summed f6; CRPS_hot with a box bootstrap).
- Training cost: `elapsed_h` in `models/posttrain/c45/z0_agd_{A,C}/log.jsonl`, two GPUs.
- ImageNet: `agd_bench/runs/img64`, `boot_main.json`; 512 px: `agd_bench/runs/img512/feats/boot_onoff.json`; weights there are ours + 1.
- Toy: `toy_gap.py --blog --s 1`, student 48 (the networks of the first post) or 8 hidden units, w = 1 or 4, 3,000 updates. Points off the
  shape for SFT / on-policy at 8 units and w = 4, `--init` 0-4: 8.9/5.2, 10.7/4.5, 6.2/2.1, 12.0/2.6 (shown), 39.5/22.5 %; with
  `--updates 10000`: 4.3/4.6, 3.3/2.2, 1.8/1.7, 8.4/1.1, 25.3/23.8 %. Full size at w = 4, three seeds: 2.2/2.1-2.2 %.
- Cars: `Drive.experiment(8, wind, seed, 8)` averaged over seeds 1-30, in node.
- Film in "Lesson by lesson": box 16, seed 0, the on-policy student at 12 checkpoints (`learn_curve.sh` settings, in `results/blog/learn_film`).
- ImageNet pictures: `runs/img64/w2L_onpolicy_lr3e-5` (our w = 1) at 2,000 and 10,000 updates; picked seeds 1639 3697 3700 2355 1500 3485
  7023 7855, unpicked 0-7 (`results/blog/img64/final.npz`). Shares nearer to the teacher: printed by `pick_images.py search`.
- Section "More from the gas model": `distill_more.py` prints all numbers; SZ means from `tsz_{C,C0}.npz` and `cont/tsz.npz`; correlations
  `r_k*` in `eval_{C,C0}/fields.csv`; spread `ens_std_*` in `ensembles.csv`; z=2 from `results/c45/agd_z2` (`eval_C`, `featdist_C/z2_T`,
  `featdist_C/z2_T_HI`, `lya_C_*.npz`).

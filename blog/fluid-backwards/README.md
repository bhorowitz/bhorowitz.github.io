# Blog post: Fine-tuning a fluid foundation model for optimal inverse solving

Plain static files in the style of the BaryonBridge posts. Nothing to build; open `index.html` or run `python3 -m http.server` here.

| Edit this | For |
|---|---|
| `index.html` | All text, captions, tables and formulas (`$...$` inline, `$$...$$` display LaTeX) |
| `css/style.css` | The BaryonBridge stylesheet plus a section for this post at the end |
| `js/flows.js` | Films of the four problems and the simulator's response to a nudge |
| `js/tokens.js` | Which patches look at which (plain ViT, Poseidon-T windows) |
| `js/solve.js` | The recorded inverse solves, step by step |
| `js/slopes.js` | The one-dimensional toy, computed live; `Slopes.experiment()` gives its averages |
| `js/compare.js` | Response to a nudge: simulator, values only, values and JVPs |
| `js/charts.js`, `js/sprite.js`, `js/post.js` | The charts, picture atlases, and page start-up |
| `data/`, `media/` | Generated; don't edit by hand |

## Rebuilding (from `vit/`, login GPU, no training)

    source prob/env.sh; for p in blast rt cool turb; do python web/scripts/films.py $p; done; python web/scripts/time_solver.py
    # Poseidon environment (see vit/README.md for its variables)
    python inv/rt_gn.py --keys B64 --jumps 2 --targets 0:4 --trace $PWD/results/blog/trace
    python inv/blast_gn.py --keys B64st2 --targets 0:6 --trace $PWD/results/blog/trace
    python web/scripts/time_net.py; python web/scripts/build.py        # or: build.py flows|compare|solve|hero|numbers

The charts read `data/numbers.js`. Numbers inside the text and the tables are typed by hand: compare them with what `build.py numbers` prints.
| KaTeX | `vendor/katex` (katex@0.19.1), served with the post |

## On this site

The scripts above are in `scripts/` here (they came from `vit/web/scripts`, and expect to be run from `vit/`; `diagrams.py` writes into `web/blog/index.html` there).

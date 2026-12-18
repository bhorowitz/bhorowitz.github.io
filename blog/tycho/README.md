# Blog post: Re-running Tycho's supernova

Plain static files. Nothing to build.

| Edit this | For |
|---|---|
| `index.html` | All text, captions and formulas (`$...$` inline, `$$...$$` display LaTeX) |
| `css/style.css` | Colors, type, layout |
| `js/post.js` | LaTeX macros, video autoplay |
| `js/viewer.js` | The interactive 3D model |
| `media/`, `data/` | Generated pictures, videos and model data; don't edit by hand |
| `vendor/katex/` | KaTeX 0.19.1, unmodified |

Preview: open `index.html`, or run `python3 -m http.server` here and visit http://localhost:8000.

Publish on GitHub Pages: copy this folder into the site's repository, for example as `tycho/`. It is then
served at `https://<user>.github.io/tycho/`. All links are relative, so the folder can have any name.
It also works inside an existing Jekyll site, because no file here starts with front matter.

## Refreshing after a new fit

From `tycho/`, with a GPU for the first three:

    python scripts/96_snapshot_recon.py outputs/reconstructions/RUN SNAP
    python scripts/97_export_volume.py SNAP VOLUME.npz
    python scripts/99_explosion_film.py SNAP FILM.npz
    python scripts/95_compare_resolution.py COMPARE "128³=RUN_128" "256³=SNAP"
    python scripts/98_build_viewer.py VOLUME.npz --out web/blog/data/tycho3d_data.js
    python scripts/100_blog_figures.py SNAP VOLUME.npz --rk COMPARE/rk.npz
    python scripts/101_build_film.py FILM.npz VOLUME.npz --ffmpeg /path/to/ffmpeg

Then update the numbers in `index.html` marked `<!--ITER-->` and `<!--HARD-->`.

# Blog post: Mapping the distant universe in 3D (TARDIS + CLAMATO)

Plain static files. Nothing to build.

| Edit this | For |
|---|---|
| `index.html` | All text, captions and formulas (`$...$` inline, `$$...$$` display LaTeX) |
| `css/style.css` | Shared post styles (copied from `distillation/`), with this post's additions at the end |
| `js/sightline.js` | The 1D toy fit: forward model, objective, Adam, drawing |
| `js/post.js` | LaTeX, video autoplay, mounting the toy, click-to-load MPIA viewer |
| `media/` | Videos and stills (see below) |
| `vendor/katex/` | KaTeX, unmodified |

Media sources (all re-encoded with ffmpeg, audio removed):

- `forest.mp4`: Lyman-alpha forest explainer animation by Andrew Pontzen
- `clamato2016.mp4`: fly-through of the 2016 CLAMATO map
- `recon_noise.mp4`: from `lya_recone.gif` (mock MAP reconstruction from noisy flux)
- `hydro_recon.mp4`: from `hydro_tardis.gif` (differentiable hydro reconstruction test)
- `dr2_map.jpg`, `dr2_web.jpg`: renderings of the DR2 volume (`clamato_dr2.png`, `clamato.png`)

The interactive 3D map is Thomas Müller's viewer at https://scivis.mpia.de/projects/ClamatoWeb/clamato_vol.html,
loaded in an iframe only when the reader clicks. The URL in the DR2 paper (www2.mpia-hd.mpg.de/homes/tmueller/...)
now redirects there.

Preview: run `python3 -m http.server` in the site root and visit http://localhost:8000/blog/tardis/.
- `latis_spectra.svg`: three LATIS DR1 spectra (D1-265221, D2-1190747, D1-394225) with the DR1 `model` / `model_mfr` continua and masked pixels (NaN flux or `absmask`). Made by a matplotlib script from `~/lbg/latis_v1.0/`.

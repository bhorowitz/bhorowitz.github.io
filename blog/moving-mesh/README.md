# Blog post: A mesh that moves with the matter (moving-mesh PM, arXiv:2607.10983)

Plain static files. Nothing to build.

| Edit this | For |
|---|---|
| `index.html` | All text, captions and formulas (`$...$` inline, `$$...$$` display LaTeX) |
| `css/style.css` | Shared post styles (copied from `tardis/`), with this post's additions at the end |
| `js/mesh.js` | The 2D playground: fixed grid, refinement tree and moving mesh over draggable haloes |
| `js/timing.js` | FFT vs multigrid chart (numbers from Table 2 of the paper) |
| `js/advect.js` | The 1D gas toy: second-order advection on a fixed and a moving grid |
| `js/post.js` | LaTeX, video autoplay, mounting the widgets |
| `media/` | Videos and stills (see below) |
| `vendor/katex/` | KaTeX, unmodified |

Media sources (GIFs re-encoded to H.264 with ffmpeg, cropped to the plot frames):

- `cosmo.mp4`, `hero.jpg`: `moving_anim_z0.gif` (CAMELS CV0, 25 Mpc/h, 128^3 moving mesh, to z = 0)
- `merger.mp4`: `moving_anim_merg.gif` (two-halo merger test)
- `gain_strong.mp4`, `gain_weak.mp4`: `moving_anim.gif` and `moving_anim_k03.gif` (same CV0 initial conditions, strong vs weak mesh response)
- `sedov.mp4`: `sedov_mesh_zoom_compare2.gif` (2D Sedov–Taylor blast, moving vs static mesh; title cropped)
- `sedov_drive.png`: `sedov_profiles_compare.png` (mesh-drive comparison, ng = 96, t = 0.05)
- `cosmo_hydro.mp4`: `cosmo_evolution_z0a-ezgif.com-optimize.gif` (gravity + hydro + cooling, z = 127 to 0; last frame held 2 s)
- Card images `/assets/img/movingmesh_card.{webp,jpg}`: also from `moving_anim_z0.gif`

Preview: run `python3 -m http.server` in the site root and visit http://localhost:8000/blog/moving-mesh/.

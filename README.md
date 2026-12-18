# bhorowitz.github.io

Plain static files. Nothing to build or install.

## Preview

    python3 -m http.server 8000

Run it in this folder, then visit http://localhost:8000. Opening the files directly will not work, because links start at the site root.

## Where things are

| Path | What |
|---|---|
| `index.html` | Home page |
| `blog/index.html` | List of posts |
| `blog/<name>/` | One self-contained folder per post |
| `publications/index.html`, `projects/index.html` | The other pages |
| `assets/css/site.css` | Layout and colors (palette at the top) |
| `assets/bhorowitz_cv_2027.pdf` | The CV in the menu. Replace the file to update it |
| `tools/make_cards.py` | Rebuilds the animated card thumbnails in `assets/img/` from the posts (instructions at its top) |

The header and sidebar are repeated in each of the four pages, so change them in all four.

## Add a blog post

1. Put the post in `blog/<name>/` with its own `index.html`.
2. Copy the card in `blog/index.html` and edit it. Do the same on the home page.

`.nojekyll` tells GitHub Pages to serve the files as they are.

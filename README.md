# Xiaoqiao Peng (`Linkyu`) — Personal Homepage

Academic and technical personal homepage in a 1-bit pixel editorial style, featuring **About me**, **Research**, **Projects**, **Blogs**, and **Games**.

## Features
- **1-bit pixel editorial UI**: Self-hosted `Silkscreen`, `Pixelify Sans`, `IBM Plex Mono`, and `Jersey 15` fonts, crisp light/dark themes, and dithered SVG/CSS patterns.
- **Custom pixel avatar & walking sprite**: 64×64 1-bit portrait with a black cat perched on top of her head, plus an animated sprite walking along the interactive timeline (with an umbrella when it rains in Guangzhou and sleepy `z` at night).
- **Real-time weather sky**: Powered by Open-Meteo (no API key required). Preview any condition with `?weather=rain`, `?weather=snow`, `?weather=storm`, or `?weather=clear-night`.
- **Markdown Blogs + Auto Index**: Posts live as standalone `.md` files in `posts/` and load on demand via `marked.js`. Whenever a post in `posts/*.md` is added or edited on `main`, `.github/workflows/posts-index.yml` runs `scripts/build_posts.py` to regenerate `posts/index.json` automatically.
- **Interactive Games**: Embedded 1-bit *Litten vs. Cubone* pocket battle (Web Audio chiptune SFX + palette toggle), *Watermelon Slicer (`birthday2026`)*, and favorite games shelf.

## Adding a New Blog Post
1. Copy `posts/_template.md` to `posts/my-new-post.md` and write standard Markdown below the `---` frontmatter.
2. Push to `main` (or commit directly in the GitHub web editor) — GitHub Actions automatically updates `posts/index.json`.
   - Locally, you can also run `python scripts/build_posts.py` to refresh `posts/index.json` before previewing.

## Local Preview
Serve the directory with any static HTTP server (required so `fetch('posts/index.json')` works):
```bash
python -m http.server 8765
```
Then open `http://127.0.0.1:8765/`.

## Credits
- Visual & interaction architecture inspired by [xinrui-z/xinrui-z.github.io](https://github.com/xinrui-z/xinrui-z.github.io) (MIT License) and [geezer565/geezer565.github.io](https://github.com/geezer565/geezer565.github.io).
- Markdown rendering powered by [marked](https://github.com/markedjs/marked) (MIT License).
- Fonts licensed under the SIL Open Font License (`fonts/OFL.txt`).

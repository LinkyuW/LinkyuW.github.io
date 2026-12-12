# Xiaoqiao Peng (`Linkyu`) — Personal Homepage

Academic and technical personal homepage in a 1-bit pixel editorial style, featuring **About me**, **Research**, **Projects**, **Blogs**, and **Games**.

## Features
- **1-bit pixel editorial UI**: Self-hosted `Silkscreen`, `Pixelify Sans`, `IBM Plex Mono`, and `Jersey 15` fonts, crisp light/dark themes, and dithered SVG/CSS patterns.
- **Custom pixel avatar & walking sprite**: 64×64 1-bit portrait with a black cat perched on top of her head, plus an animated sprite walking along the interactive timeline (with an umbrella when it rains in Guangzhou and sleepy `z` at night).
- **Real-time weather sky**: Powered by Open-Meteo (no API key required). Preview any condition with `?weather=rain`, `?weather=snow`, `?weather=storm`, or `?weather=clear-night`.
- **Single data source (`data.js`)**: Update profile info, social links (`scholar`, `rednote`, `x`), papers, projects, blog articles, and game notes in `window.SITE`.
- **Interactive Games**: Embedded 1-bit *Litten vs. Cubone* pocket battle (Web Audio chiptune SFX + palette toggle), *Watermelon Slicer (`birthday2026`)*, and favorite games shelf.

## Local Preview
Serve the directory with any static HTTP server:
```bash
python -m http.server 8765
```
Then open `http://127.0.0.1:8765/`.

## Credits
- Visual & interaction architecture inspired by [xinrui-z/xinrui-z.github.io](https://github.com/xinrui-z/xinrui-z.github.io) (MIT License) and [geezer565/geezer565.github.io](https://github.com/geezer565/geezer565.github.io).
- Fonts licensed under the SIL Open Font License (`fonts/OFL.txt`).

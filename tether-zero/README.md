# TETHER ZERO

**TETHER ZERO** is a fast-paced futuristic orbital survival arcade game built with Vanilla JavaScript, HTML5 Canvas 2D, CSS3, and the Web Audio API.

## Run & Test Locally

Because the game uses native ES modules (`<script type="module">`), serve the `tether-zero` directory over HTTP:

```bash
cd tether-zero
python3 -m http.server 8080
```

Open `http://localhost:8080` in Chrome, Edge, Safari, or a mobile browser.

To test CrazyGames platform audio muting locally per CrazyGames documentation:

```text
http://localhost:8080/?muteAudio=true
```

## Controls

### Desktop
- **Space** (or Left Mouse Click & Hold): Attach gravitational tether to nearest in-range anchor; release to launch forward.
- **P** / **Esc**: Pause or resume gameplay.
- **M**: Toggle sound ON/OFF (respects platform `muteAudio` override).
- **Enter**: Launch flight / Play again / Resume.

### Mobile / Touch
- **Touch & Hold** anywhere on the viewport (including landscape side margins) to attach tether; release to launch.
- Multitouch-safe pointer tracking with scroll, zoom, and text-selection prevention.
- Responsive 16:9 landscape scaling with a dismissible portrait rotation prompt.

## CrazyGames Launch & SDK Integration

`js/crazygames-sdk-stub.js` implements the official **CrazyGames HTML5 SDK v3** API surface (`SDK.init`, `game.loadingStart`, `game.loadingStop`, `game.gameplayStart`, `game.gameplayStop`, `game.happytime`, `game.settings.muteAudio` / `addSettingsChangeListener`, and `ad.requestAd` lifecycle callbacks) with safe offline fallbacks and zero fake ads.

- **Basic Launch**: Ready out of the box. The external SDK script tag in `index.html` remains commented so zero external network requests are made during local testing or Basic Launch.
- **Full Launch**: Uncomment `<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>` in `index.html` and hook `sdkBridge.requestAd('midgame', ...)` into your desired Game Over / inter-run transition.

## Project Structure

```text
tether-zero/
├── index.html
├── README.md
├── assets/
│   └── audio/
│       └── README.txt
├── css/
│   └── style.css
└── js/
    ├── achievements.js
    ├── audio.js
    ├── crazygames-sdk-stub.js
    ├── difficulty.js
    ├── game.js
    ├── input.js
    ├── main.js
    ├── particles.js
    ├── physics.js
    ├── renderer.js
    ├── rng.js
    ├── scoring.js
    ├── skins.js
    ├── storage.js
    └── ui.js
```

# TETHER ZERO — Test & Regression Report (Phase 3)

## Test Environment
- **Local HTTP Server**: `python3 -m http.server` serving `/Users/shivrajawat/Documents/game/tether-zero`
- **Browser Engine**: Google Chrome Headless via Chrome DevTools Protocol (CDP)
- **Node Runtime**: Node.js `v22.23.1`

## 1. CrazyGames Technical Compliance Audit
- `index.html` at submission root (`tether-zero/index.html` and ZIP archive root): **PASS**
- Local HTTP network audit (`phase3_regression.mjs`): **51/51** requests served locally (`0` external requests, `0` HTTP `>= 400` responses; inline SVG favicon added to eliminate `/favicon.ico` 404): **PASS**
- Console & Runtime errors: **0** console errors, **0** runtime exceptions across all runs and viewports: **PASS**
- CrazyGames SDK v3 platform mute override (`?muteAudio=true` test): Sound buttons lock to `MUTED (SDK)` and clicking the sound toggle cannot override platform mute: **PASS**
- Visible text language: 100% English: **PASS**
- No login, backend, external ads, or copyrighted assets: **PASS**

## 2. Regression Test Matrix (17 Scenarios)

| # | Scenario | Verification Method | Result |
|---|----------|---------------------|--------|
| 1 | Standard run | Chrome CDP (`phase3_regression.mjs` / `cdp_qa.mjs`) | PASS (`mode: "playing"`) |
| 2 | Daily challenge | Chrome CDP (`phase3_regression.mjs`) | PASS (`runType: "daily"`) |
| 3 | Tether attachment and release | Chrome CDP + Node physics test | PASS (`tethered: true`, `multiplier: 2–3`) |
| 4 | Perfect release | Node `test_logic.mjs` + Chrome CDP | PASS (`vx` surge + golden streak + `2x` combo) |
| 5 | Collision with asteroids | Chrome CDP (`phase3_regression.mjs` / `cdp_qa.mjs`) | PASS (`cause: "ASTEROID IMPACT"`) |
| 6 | Collision with lasers | Node geometry regression (`edge_regressions.mjs`) | PASS (`pointToSegmentDist <= hitDist`) |
| 7 | Containment rail interaction | Node physics regression (`edge_regressions.mjs`) | PASS (`boundaryShock: true`, inward bounce) |
| 8 | Mission completion | Chrome CDP (`cdp_qa.mjs`: `Run Goals Completed: 4`) | PASS |
| 9 | Combo reset | Node `test_logic.mjs` & `edge_regressions.mjs` | PASS (`multiplier` resets to `1`) |
| 10 | Skin unlocking | Chrome CDP reload persistence (`vanguard`, `solar`, `phantom`) | PASS |
| 11 | Achievement unlocking | Chrome CDP reload persistence (`first_flight`, `score_5000`, `perfect_10`) | PASS |
| 12 | Game over | Chrome CDP (`phase3_regression.mjs` & `cdp_qa.mjs`) | PASS (`SIGNAL LOST` + breakdown + cause) |
| 13 | Restart (`PLAY AGAIN` / `Enter`) | Chrome CDP (`enterRestartMs: 4`) | PASS |
| 14 | Pause and resume (`P` / button) | Chrome CDP (`phase3_regression.mjs`) | PASS (`playing -> paused -> playing`) |
| 15 | Sound toggle (`M` / button) | Chrome CDP (`phase3_regression.mjs`) | PASS (`true -> false`, persisted) |
| 16 | Browser refresh persistence | Chrome CDP `Page.reload` + `localStorage` check | PASS (`bestScore: 7639`, skins, achievements, sound) |
| 17 | Browser tab switching (`visibilitychange`) | Chrome CDP (`document.hidden = true`) | PASS (auto-paused to `mode: "paused"`) |

## 3. Multi-Viewport Performance & Mobile Compatibility (`cdp_qa.mjs`)

| Viewport | DPR | Stage Box | Touch Targets (`Pause` / `Sound`) | Overflow | FPS | JS Heap |
|----------|-----|-----------|----------------------------------|----------|-----|---------|
| `1280×800` (Desktop) | 1 | `1280×720` (`x: 0`) | `38×38` / `38×38` | `false` | `61` | `2.3 MB` |
| `1920×1080` (Desktop) | 1 | `1920×1080` (`x: 0`) | `42×42` / `42×42` | `false` | `60` | `2.5 MB` |
| `844×390` (Mobile Landscape) | 2 | `693×390` (`x: 76`) | `44×44` / `44×44` | `false` | `61` | `2.7 MB` |
| `667×375` (Mobile Landscape) | 2 | `666×375` (`x: 1`) | `44×44` / `44×44` | `false` | `60` | `2.2 MB` |

- Mobile `844×390` letterbox margin touch (`pointerdown`/`pointerup` at `x = 20, y = 200`): verified captured cleanly across `#viewport` (`Pause` secondary buttons `44px` tall).
- 7-tier generator audit (`audit_metrics.mjs`): `0` unreachable anchors, `0` moving-anchor/asteroid envelope overlaps, and `0` laser-near-anchor overlaps across Sectors I–VII (`5s` through `135s`).
- 150-second long-run simulation (`test_logic.mjs`): `finalShipX: 77974`, `prunedAnchors: 9`.

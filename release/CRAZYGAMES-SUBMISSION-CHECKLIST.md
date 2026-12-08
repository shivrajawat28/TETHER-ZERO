# TETHER ZERO — CrazyGames Submission Checklist

**Project**: TETHER ZERO (HTML5 / Canvas 2D / Web Audio Arcade)  
**Target Launch Stage**: CrazyGames **Basic Launch** (Full Launch SDK v3 hooks pre-wired)  
**Submission Status**: Ready for manual upload to CrazyGames Developer Portal (not yet submitted)

---

## 1. Final Game Build Archive
- **Upload File**: `release/tether-zero-crazygames.zip`
- **Compressed ZIP Size**: `46,225 bytes` (~`45 KB`, limit `<= 50 MB` / `<= 20 MB` mobile homepage)
- **Archive Root Verification**: `index.html` is directly at archive root alongside `css/`, `js/`, `assets/`, `README.md` (`19` files total; `0` dev/test files; relative paths only).

## 2. Store Covers (`crazygames-assets/covers/`)
- **Landscape Cover**: `crazygames-assets/covers/tether-zero-landscape-1920x1080.png` — `1920 × 1080` (`16:9`, PNG, `2.1 MB`) — **PASS**
- **Portrait Cover**: `crazygames-assets/covers/tether-zero-portrait-800x1200.png` — `800 × 1200` (`2:3`, PNG, `978 KB`) — **PASS**
- **Square Cover**: `crazygames-assets/covers/tether-zero-square-800x800.png` — `800 × 800` (`1:1`, PNG, `767 KB`) — **PASS**

## 3. Gameplay Preview Videos (`crazygames-assets/preview/`)
- **Landscape Preview**: `crazygames-assets/preview/tether-zero-preview-landscape.mp4` — `1920 × 1080` (`16:9`), `H.264`, `30 FPS`, `16.47s`, `5,812,371 bytes` (~`5.54 MB`), `0` audio streams, Frame 0 matches `tether-zero-landscape-1920x1080.png` — **PASS**
- **Portrait Preview**: `crazygames-assets/preview/tether-zero-preview-portrait.mp4` — `720 × 1080` (`2:3`), `H.264`, `30 FPS`, `16.47s`, `2,625,198 bytes` (~`2.50 MB`), `0` audio streams, Frame 0 matches `tether-zero-portrait-800x1200.png` — **PASS**

## 4. Compatibility, Offline & Network Audit
- **Extracted ZIP HTTP Launch Test**: Served `tether-zero-crazygames.zip` contents over local HTTP (`port 8185`); `51/51` requests returned HTTP `200`, `0` console errors, `0` runtime exceptions — **PASS**
- **External Network Request Audit**: `0` external network requests (`externalRequests: 0`), `0` absolute asset paths (`ABSOLUTE_ASSET_PATHS: []`) — **PASS**
- **Offline / Local Functionality**: Fully functional offline over HTTP with procedural Canvas 2D graphics and Web Audio API synthesis — **PASS**
- **Desktop Compatibility**: Verified at `1280 × 800` (`61 FPS`, `2.3 MB` heap) and `1920 × 1080` (`60 FPS`, `2.5 MB` heap) in headless Chrome CDP — **PASS**
- **Mobile Landscape Compatibility**: Verified at `844 × 390` (`61 FPS`, `2.7 MB` heap, `44×44` touch targets, letterbox margin touch) and `667 × 375` (`60 FPS`, `2.2 MB` heap) in headless Chrome CDP — **PASS**
- **SDK Platform Mute Compliance (`?muteAudio=true`)**: Verified `MUTED (SDK)` overrides local sound toggle — **PASS**
- **Tab Visibility & Storage**: Verified `visibilitychange` auto-pause and `localStorage` persistence across browser refresh — **PASS**

## 5. Remaining Known Limitations
- **Landscape Cover Source Resolution**: Generated natively at `1376 × 768` (`gemini-3.1-flash-image` 16:9 max) and proportionally fitted to `1920 × 1080` PNG.
- **Full Launch SDK Integration**: External `crazygames-sdk-v3.js` `<script>` tag in `index.html` is commented out for Basic Launch so zero external requests occur; uncomment it and wire `sdkBridge.requestAd('midgame', ...)` before Full Launch.
- **Physical Mobile / Safari QA**: Automated verification ran on macOS headless Google Chrome (desktop & touch emulation); manual smoke testing on physical iOS Safari / Android Chrome is recommended prior to submission.

## 6. Exact Files to Upload in CrazyGames Developer Portal
1. **Game Build ZIP**: `release/tether-zero-crazygames.zip`
2. **Landscape Cover (16:9)**: `crazygames-assets/covers/tether-zero-landscape-1920x1080.png`
3. **Portrait Cover (2:3)**: `crazygames-assets/covers/tether-zero-portrait-800x1200.png`
4. **Square Cover (1:1)**: `crazygames-assets/covers/tether-zero-square-800x800.png`
5. **Landscape Preview Video**: `crazygames-assets/preview/tether-zero-preview-landscape.mp4`
6. **Portrait Preview Video**: `crazygames-assets/preview/tether-zero-preview-portrait.mp4`

# TETHER ZERO — Release Package

This folder holds the verified CrazyGames submission build and release checklist for **TETHER ZERO**.

## Release Structure

```text
release/
├── README.md
├── CRAZYGAMES-SUBMISSION-CHECKLIST.md
└── tether-zero-crazygames.zip        # Production build (46,225 bytes, index.html at root)
```

Related store visual assets reside in:

```text
crazygames-assets/
├── covers/
│   ├── tether-zero-landscape-1920x1080.png
│   ├── tether-zero-portrait-800x1200.png
│   └── tether-zero-square-800x800.png
└── preview/
    ├── tether-zero-preview-landscape.mp4
    ├── tether-zero-preview-portrait.mp4
    └── storyboard.md
```

## Local Verification from the Release ZIP

Extract `tether-zero-crazygames.zip` into a clean directory and serve it over HTTP:

```bash
mkdir -p /tmp/tz-release-check
unzip -q release/tether-zero-crazygames.zip -d /tmp/tz-release-check
cd /tmp/tz-release-check
python3 -m http.server 8080
```

Open `http://localhost:8080` in your browser (or `http://localhost:8080/?muteAudio=true` to test CrazyGames `muteAudio` override behavior).

# Butterfly Garden museum installation

A full-screen React installation based on `BUTTERFLY GARDEN AV-3.pdf`. Hand movement creates a gust that nearby butterflies turn and flap against, but they are gradually carried in its direction; faster movement produces a stronger gust. The visible Settings page can switch this hand response to Repel, which pushes nearby butterflies away from the hand. Touching a resting butterfly startles it into flight; clicking or tapping empty space in the flying scene gathers all butterflies into four aligned rows (stage two). Waving across the aligned collection scatters the butterflies into free flight and reveals the sustainability facts from storyboard pages 46-51 (Zero Liquid Discharge, Net Zero roadmap, waste recycling, indoor air quality, ultrafiltration, renewable energy); each following wave shows the next fact, fading away after nine seconds. Back restores the aligned collection. Side arrows scroll through the collection. Touching a butterfly opens its material story. About opens a title transition and four slides from the storyboard. After the configured idle time (90 seconds by default), the installation returns to the ambient scene.

## Development

Install Node.js, then run:

```powershell
npm install
npm run dev
```

Open <http://127.0.0.1:5173>. For a production build, run `npm run build`; `npm run preview` serves that build locally.

## Museum display

Run `npm install` once, then run `START-APP.ps1` in PowerShell. It builds the React app, starts a local preview server, and opens Microsoft Edge in full-screen kiosk mode. Press Alt+F4 to close the display.

The supplied PNGs remain unchanged. `public/assets/butterflies` contains smaller copies for smooth loading. After adding or replacing PNGs, run `python scripts/build_assets.py` to refresh those copies and `public/assets/manifest.json`. This script requires Pillow (`pip install Pillow`). All fonts and artwork used by the installation are local.

`src/butterflyMetadata.json` maps the displayed images to the names, codes, and materials in the supplied `Butterfly GARDEN Butterflies/Butterfly GARDEN` folders. The loose hosiery images `13.png` and `Others_0041_DSC01388-138.png` have no names in that source and display “Name not provided”.

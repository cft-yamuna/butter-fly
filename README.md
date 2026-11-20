# Butterfly Garden museum installation

This is a local, full-screen touch installation based on `BUTTERFLY GARDEN AV-3.pdf`. It opens with an interactive butterfly scene: visitors can drag butterflies or sweep nearby to make them scatter. **Explore butterflies** opens the paged collection directly. Touching a butterfly opens its material story. After 90 seconds without input, the installation returns to the ambient scene.

## Run on the museum display

Run `START-APP.ps1` in PowerShell. It starts the local image server and opens Microsoft Edge in full-screen kiosk mode at 1920×1080. Press Alt+F4 to close the display.

For a normal preview, run `python -m http.server 8765 --bind 127.0.0.1` in this folder and open <http://127.0.0.1:8765>.

The supplied PNGs remain unchanged. `assets/butterflies` contains smaller copies for smooth loading. After adding or replacing PNGs, run `python scripts/build_assets.py` to refresh those copies and the manifest. All fonts and artwork used by the installation are local.

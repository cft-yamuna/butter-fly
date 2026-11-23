from pathlib import Path
from PIL import Image
import json
import re

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "assets" / "butterflies"
OUT.mkdir(parents=True, exist_ok=True)

CATEGORIES = [
    ("yarn waste", "Yarn waste", "yw"),
    ("hosiery", "Hosiery waste", "hw"),
    ("plastic", "Plastic waste", "pw"),
    ("fabric offcuts", "Fabric waste", "fw"),
]


# Scans that are the same physical butterfly as another entry (a named Subdivided copy, or
# the same piece scanned twice). Verified side by side; the named/lower-numbered one is kept.
# Skipped after numbering so every other id stays stable.
DUPLICATES = {
    "hw-04",  # = hw-leela
    "hw-12",  # = hw-nora
    "hw-28",  # = hw-maya
    "hw-26",  # = yw-mira
    "hw-06",  # = hw-03
    "hw-07",  # = hw-05
    "hw-08",  # = hw-01
    "hw-10",  # = hw-02
    "yw-15",  # = yw-rubi
    "yw-17",  # = yw-16
    "pw-13",  # = pw-netti
    "pw-31",  # = pw-vitra
    "pw-44",  # = pw-pico
    "pw-12",  # = pw-07
    "fw-14",  # = fw-sia
    "fw-13",  # = fw-11
}


def export(source, destination):
    if destination.exists() and destination.stat().st_mtime >= source.stat().st_mtime:
        return
    with Image.open(source) as original:
        image = original.convert("RGBA")
        bounds = image.getchannel("A").getbbox()
        if bounds:
            image = image.crop(bounds)
        image.thumbnail((900, 900), Image.Resampling.LANCZOS)
        image.save(destination, "WEBP", quality=84, method=5)


items = []
for folder, title, prefix in CATEGORIES:
    directory = ROOT / folder
    featured = sorted((directory / "Subdivided").iterdir())
    for group in featured:
        sources = sorted(group.glob("*.png"))
        source = next((p for p in sources if not p.name.lower().startswith("no")), sources[0])
        code = re.search(r"([A-Z]{2}-\d{2})", group.name)
        name = group.name.split(" (")[0].split(" ")[0].title()
        item_id = f"{prefix}-{name.lower()}"
        destination = OUT / f"{item_id}.webp"
        export(source, destination)
        items.append({"id": item_id, "name": name, "code": code.group(1) if code else "", "category": prefix, "image": f"assets/butterflies/{destination.name}", "featured": True})
    for index, source in enumerate(sorted(directory.glob("*.png")), 1):
        item_id = f"{prefix}-{index:02d}"
        if item_id in DUPLICATES:
            continue
        destination = OUT / f"{item_id}.webp"
        export(source, destination)
        items.append({"id": item_id, "name": None, "code": "", "category": prefix, "image": f"assets/butterflies/{destination.name}", "featured": False})

(ROOT / "public" / "assets" / "manifest.json").write_text(json.dumps(items, indent=2), encoding="utf-8")
print(f"Prepared {len(items)} butterfly images")

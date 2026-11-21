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
        destination = OUT / f"{item_id}.webp"
        export(source, destination)
        items.append({"id": item_id, "name": f"Butterfly {index:02d}", "code": "", "category": prefix, "image": f"assets/butterflies/{destination.name}", "featured": False})

(ROOT / "public" / "assets" / "manifest.json").write_text(json.dumps(items, indent=2), encoding="utf-8")
print(f"Prepared {len(items)} butterfly images")

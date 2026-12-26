import json
from pathlib import Path
from PIL import Image, ImageEnhance, ImageOps

ROOT = Path(__file__).resolve().parent.parent
source = ROOT / "work/location-photos/place-16-source.jpg"
output = ROOT / "work/location-photos/place-16.webp"
image = Image.open(source).convert("RGB")
image = ImageOps.exif_transpose(image)
image = ImageEnhance.Color(image).enhance(.96)
image = ImageOps.fit(image, (900, 600), method=Image.Resampling.LANCZOS)
image.save(output, "WEBP", quality=76, method=6)

meta_path = ROOT / "work/location_photos.json"
meta = json.loads(meta_path.read_text(encoding="utf-8"))
entry = {
    "file": "work/location-photos/place-16.webp",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Петропавловская_крепость_сверху_зимой.jpg",
    "imageUrl": "https://commons.wikimedia.org/wiki/Special:Redirect/file/Петропавловская_крепость_сверху_зимой.jpg?width=1200",
    "credit": "Петропавловская крепость зимой · Wikimedia Commons · CC BY-SA",
    "kind": "commons", "title": "Петропавловская крепость", "isExact": True,
}
meta["place-16"] = entry
for card_id, title in {
    "place-17": "Ледовые скульптуры в крепости — пока не подтверждены",
    "place-80": "Что пока остаётся открытым",
}.items():
    meta[card_id] = dict(entry, title=title, isExact=False, credit="Зимняя атмосфера · " + entry["credit"])
meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
print("Applied exact winter fortress photo")

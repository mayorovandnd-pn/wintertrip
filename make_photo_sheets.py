import json
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
meta = json.loads((ROOT / "work/location_photos.json").read_text(encoding="utf-8"))
cards = {c["id"]: c for c in json.loads((ROOT / "work/site_data.json").read_text(encoding="utf-8"))["cards"]}
out_dir = ROOT / "work/photo-sheets"
out_dir.mkdir(exist_ok=True)
items = sorted(meta.items())
for start in range(0, len(items), 9):
    sheet = Image.new("RGB", (930, 690), "#d8d1c3")
    draw = ImageDraw.Draw(sheet)
    for offset, (card_id, entry) in enumerate(items[start:start+9]):
        img = Image.open(ROOT / entry["file"]).convert("RGB")
        img.thumbnail((290, 190))
        x = 10 + (offset % 3) * 310
        y = 28 + (offset // 3) * 220
        sheet.paste(img, (x, y))
        label = f"{card_id}  {'EXACT' if entry.get('isExact') else 'ATM'}  {cards[card_id]['category']}"
        draw.text((x, y - 18), label, fill="#173c50")
    sheet.save(out_dir / f"sheet-{start // 9 + 1}.jpg", quality=88)

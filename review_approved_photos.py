import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps

root = Path(__file__).resolve().parent.parent
entries = json.loads((root / "work/approved_photos.json").read_text(encoding="utf-8"))
sheet = Image.new("RGB", (1100, 230 * ((len(entries) + 4) // 5)), "#f7f1e3")
draw = ImageDraw.Draw(sheet)
for index, (card_id, entry) in enumerate(entries.items()):
    with Image.open(root / entry["file"]) as image:
        thumb = ImageOps.contain(image, (208, 195))
        x, y = (index % 5) * 220 + 6, (index // 5) * 230 + 8
        draw.text((x, y), card_id, fill="#173c50")
        sheet.paste(thumb, (x, y + 20))
sheet.save(root / "work/approved-photo-review.jpg", quality=90)

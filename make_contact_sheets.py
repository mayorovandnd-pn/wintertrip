from pathlib import Path
from PIL import Image, ImageDraw

root = Path(__file__).parent / "pdf-pages"
files = sorted(root.glob("page-*.jpg"))
for group_index in range(0, len(files), 7):
    group = files[group_index:group_index + 7]
    thumbs = []
    for path in group:
        img = Image.open(path).convert("RGB")
        img.thumbnail((360, 510))
        thumbs.append((path, img.copy()))
    sheet = Image.new("RGB", (740, 4 * 550), "#d8d1c3")
    draw = ImageDraw.Draw(sheet)
    for i, (path, img) in enumerate(thumbs):
        x = 10 + (i % 2) * 365
        y = 30 + (i // 2) * 550
        sheet.paste(img, (x, y))
        draw.text((x, y - 22), path.stem, fill="#173c50")
    out = root / f"contact-{group_index // 7 + 1}.jpg"
    sheet.save(out, quality=88)

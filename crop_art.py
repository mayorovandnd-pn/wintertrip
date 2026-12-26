from pathlib import Path
from PIL import Image, ImageEnhance

base = Path(__file__).parent
crops = {
    3: (0.00, 0.00, 1.00, 0.38, "food"),
    4: (0.14, 0.17, 0.86, 0.48, "temples"),
    6: (0.00, 0.13, 1.00, 0.42, "museums"),
    10: (0.12, 0.21, 0.84, 0.57, "coffee"),
    14: (0.17, 0.18, 0.83, 0.59, "shops"),
    20: (0.16, 0.20, 0.84, 0.52, "rinks"),
    22: (0.17, 0.16, 0.83, 0.55, "water"),
    24: (0.00, 0.13, 1.00, 0.41, "walks"),
    28: (0.00, 0.00, 1.00, 0.41, "day"),
}

out_dir = base / "art-crops"
out_dir.mkdir(exist_ok=True)
for page, (x0, y0, x1, y1, name) in crops.items():
    img = Image.open(base / "art-pages" / f"p{page}.jpg").convert("RGB")
    w, h = img.size
    crop = img.crop((round(w*x0), round(h*y0), round(w*x1), round(h*y1)))
    crop = ImageEnhance.Color(crop).enhance(0.94)
    crop.save(out_dir / f"{name}.jpg", quality=88, optimize=True)

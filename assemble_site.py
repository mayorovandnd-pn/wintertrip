import base64
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
work = ROOT / "work"
output = ROOT / "outputs" / "index.html"


def data_uri(path):
    raw = Path(path).read_bytes()
    mime = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp"}.get(Path(path).suffix.lower(), "application/octet-stream")
    return f"data:{mime};base64," + base64.b64encode(raw).decode("ascii")


template = (work / "site_template.html").read_text(encoding="utf-8")
css = (work / "site.css").read_text(encoding="utf-8")
css = css.replace("__HOLIDAY_VIGNETTE__", data_uri(work / "holiday-vignette.png"))
js = (work / "site.js").read_text(encoding="utf-8")
data = json.loads((work / "site_data.json").read_text(encoding="utf-8"))
art_dir = work / "art-crops"
art = {path.stem: data_uri(path) for path in sorted(art_dir.glob("*.jpg"))}
photo_meta = json.loads((work / "approved_photos.json").read_text(encoding="utf-8"))
photo_assets = {}
photo_cards = {}
file_keys = {}
for card_id, entry in sorted(photo_meta.items()):
    path = ROOT / entry["file"]
    relative = str(path.relative_to(ROOT)).replace("\\", "/")
    if relative not in file_keys:
        key = "img-" + hashlib.sha1(path.read_bytes()).hexdigest()[:12]
        file_keys[relative] = key
        photo_assets[key] = data_uri(path)
    photo_cards[card_id] = {
        "asset": file_keys[relative],
        "sourceUrl": entry.get("sourceUrl", ""),
        "credit": entry.get("credit", "Реальная фотография"),
        "width": entry["width"],
        "height": entry["height"],
    }
photo_payload = {"assets": photo_assets, "cards": photo_cards}

data_json = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
art_json = json.dumps(art, ensure_ascii=False, separators=(",", ":"))
photo_json = json.dumps(photo_payload, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
html = template.replace("__SITE_CSS__", css)
html = html.replace("__HERO_ART__", art["day"])
html = html.replace("__SITE_DATA__", data_json)
html = html.replace("__ART_DATA__", art_json)
html = html.replace("__PHOTO_DATA__", photo_json)
html = html.replace("__SITE_JS__", js.replace("</", "<\\/"))

output.parent.mkdir(parents=True, exist_ok=True)
output.write_text(html, encoding="utf-8")
print(f"Wrote {output} ({output.stat().st_size / 1024 / 1024:.2f} MiB)")

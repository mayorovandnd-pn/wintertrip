import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "work"))
import collect_photos as collector

meta_path = ROOT / "work/location_photos.json"
meta = json.loads(meta_path.read_text(encoding="utf-8"))
data = json.loads((ROOT / "work/site_data.json").read_text(encoding="utf-8"))
cards = {card["id"]: card for card in data["cards"]}

manual = {
    "place-08": (
        "https://static.wixstatic.com/media/e02a0b_5f0a80f8ce57430684358719e90be6f9~mv2.jpg/v1/fill/w_980,h_735,al_c,q_85,usm_0.66_1.00_0.01,enc_avif,quality_auto/e02a0b_5f0a80f8ce57430684358719e90be6f9~mv2.jpg",
        "https://www.wayfarerfootprints.com/post/four-days-in-saint-petersburg",
        "Зимний дворец зимой · Wayfarer Footprints",
        "web",
    ),
    "place-16": (
        "https://upload.wikimedia.org/wikipedia/commons/b/b1/%D0%9F%D0%B5%D1%82%D1%80%D0%BE%D0%BF%D0%B0%D0%B2%D0%BB%D0%BE%D0%B2%D1%81%D0%BA%D0%B0%D1%8F_%D1%81%D0%B2%D0%B5%D1%80%D1%85%D1%83_%D0%B7%D0%B8%D0%BC%D0%BE%D0%B9.jpg",
        "https://commons.wikimedia.org/wiki/File:%D0%9F%D0%B5%D1%82%D1%80%D0%BE%D0%BF%D0%B0%D0%B2%D0%BB%D0%BE%D0%B2%D1%81%D0%BA%D0%B0%D1%8F_%D1%81%D0%B2%D0%B5%D1%80%D1%85%D1%83_%D0%B7%D0%B8%D0%BC%D0%BE%D0%B9.jpg",
        "Петропавловская крепость зимой · Wikimedia Commons · CC BY-SA",
        "commons",
    ),
}
for card_id, candidate in manual.items():
    saved = collector.save_candidate(card_id, candidate)
    if saved:
        saved.update({"title": cards[card_id]["title"], "isExact": True})
        meta[card_id] = saved

# These downloads are logos, article cards or obviously unrelated scenes rather than usable photographs.
replace = {
    "place-02": "place-01", "place-07": "place-03",
    "place-09": "place-17", "place-10": "place-08", "place-11": "place-17", "place-12": "place-17", "place-13": "place-17", "place-14": "place-08", "place-15": "place-08",
    "place-17": "place-16", "place-20": "place-22", "place-24": "place-22",
    "place-35": "place-40", "place-46": "place-45", "place-48": "place-45", "place-49": "place-40",
    "place-52": "place-51", "place-57": "place-53", "place-67": "place-66", "place-68": "place-66", "place-70": "place-64", "place-77": "place-75",
}

fallbacks = {
    "temples": ["place-01", "place-03", "place-05", "place-06"],
    "museums": ["place-08", "place-17"],
    "walks": ["place-16", "place-19", "place-22", "place-28"],
    "water": ["place-28", "place-25", "place-26"],
    "shops": ["place-40", "place-45", "place-32", "place-31"],
    "food": ["place-51", "place-53", "place-60", "place-58"],
    "coffee": ["place-64", "place-65", "place-66"],
    "rinks": ["place-74", "place-75"],
    "day": ["place-22", "place-16"],
}


def atmospheric_entry(target_id, source_id):
    source = dict(meta[source_id])
    source["title"] = cards[target_id]["title"]
    source["isExact"] = False
    base_credit = source.get("credit", "реальная фотография")
    if "Атмосфера" not in base_credit:
        source["credit"] = "Зимняя атмосфера · " + base_credit
    return source


for target_id, source_id in replace.items():
    if source_id in meta:
        meta[target_id] = atmospheric_entry(target_id, source_id)

for index, card in enumerate(data["cards"]):
    if card["id"] in meta and (ROOT / meta[card["id"]]["file"]).exists():
        continue
    pool = [source_id for source_id in fallbacks[card["category"]] if source_id in meta]
    if not pool:
        raise RuntimeError(f"No fallback photo for {card['id']}")
    meta[card["id"]] = atmospheric_entry(card["id"], pool[index % len(pool)])

if len(meta) != len(data["cards"]):
    raise RuntimeError(f"Expected 80 photo entries, got {len(meta)}")
meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
print(f"Final photo map: {len(meta)} cards; exact={sum(1 for x in meta.values() if x.get('isExact'))}; atmosphere={sum(1 for x in meta.values() if not x.get('isExact'))}")

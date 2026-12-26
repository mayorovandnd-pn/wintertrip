import io
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from html.parser import HTMLParser
from pathlib import Path
from threading import Lock, Semaphore

from PIL import Image, ImageEnhance, ImageOps

ROOT = Path(__file__).resolve().parent.parent
DATA = json.loads((ROOT / "work/site_data.json").read_text(encoding="utf-8"))
OUT = ROOT / "work/location-photos"
OUT.mkdir(parents=True, exist_ok=True)
UA = "PeterburgForTwo/1.0 (offline travel guide; image research)"

COMMONS_QUERIES = {
    "place-01": "Smolny Cathedral winter",
    "place-02": "Assumption Church Vasilievsky Island winter",
    "place-03": "Church Savior on Spilled Blood winter",
    "place-04": "Chapel Xenia Saint Petersburg winter",
    "place-05": "Kazan Cathedral Saint Petersburg winter",
    "place-06": "Saint Isaac Cathedral winter",
    "place-08": "Winter Palace Hermitage snow",
    "place-09": "Benois Wing Russian Museum winter",
    "place-10": "Yusupov Palace Saint Petersburg winter",
    "place-11": "Kunstkamera winter",
    "place-12": "Siege of Leningrad Museum Saint Petersburg",
    "place-16": "Peter and Paul Fortress winter",
    "place-18": "Sevkabel Port Saint Petersburg winter",
    "place-20": "New Holland Island Saint Petersburg winter",
    "place-21": "Yelagin Island winter",
    "place-22": "Saint Petersburg Christmas lights",
    "place-24": "Christmas market Manezhnaya Saint Petersburg",
    "place-28": "Okhta Park winter",
    "place-29": "Singer House Saint Petersburg winter",
    "place-40": "Eliseyev Emporium Saint Petersburg",
    "place-45": "Passage Saint Petersburg Nevsky",
    "place-46": "DLT Saint Petersburg Christmas",
    "place-47": "Gostiny Dvor Saint Petersburg winter",
    "place-48": "Au Pont Rouge Санкт-Петербург",
    "place-49": "Галерея Санкт-Петербург торговый центр Новый год",
    "place-74": "каток Флагшток Санкт-Петербург",
    "place-75": "каток Севкабель Санкт-Петербург",
    "place-76": "каток Елагин остров зима",
    "place-77": "каток Новая Голландия зима",
}

GENERIC_QUERIES = {
    "temples": "Saint Petersburg winter church",
    "museums": "Winter Palace snow",
    "walks": "Saint Petersburg winter",
    "water": "outdoor hot spring snow",
    "shops": "Christmas market Saint Petersburg",
    "food": "Christmas dinner table",
    "coffee": "coffee cup Christmas",
    "rinks": "ice skating winter",
    "day": "Saint Petersburg winter",
}

COMMONS_CACHE = {}
COMMONS_CACHE_LOCK = Lock()
COMMONS_SEMAPHORE = Semaphore(2)


class MetaParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.images = []

    def handle_starttag(self, tag, attrs):
        attrs = {str(k).lower(): v for k, v in attrs if k}
        if tag.lower() == "meta":
            key = (attrs.get("property") or attrs.get("name") or "").lower()
            if key in {"og:image", "og:image:secure_url", "twitter:image", "twitter:image:src"} and attrs.get("content"):
                self.images.append(attrs["content"])
        if tag.lower() == "link" and "image_src" in (attrs.get("rel") or "").lower() and attrs.get("href"):
            self.images.append(attrs["href"])


def request_bytes(url, max_bytes=8_000_000, timeout=16):
    request = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "text/html,image/avif,image/webp,image/*,*/*;q=0.8"})
    with urllib.request.urlopen(request, timeout=timeout) as response:
        content_type = (response.headers.get("Content-Type") or "").lower()
        data = response.read(max_bytes + 1)
        if len(data) > max_bytes:
            raise ValueError("response too large")
        return data, content_type, response.geturl()


def official_candidates(card):
    found = []
    for link in card.get("links", [])[:2]:
        page_url = link.get("url")
        if not page_url or "yandex." in page_url:
            continue
        try:
            raw, content_type, final_url = request_bytes(page_url, max_bytes=3_000_000)
            if "html" not in content_type:
                continue
            parser = MetaParser()
            parser.feed(raw.decode("utf-8", errors="ignore"))
            for candidate in parser.images[:5]:
                image_url = urllib.parse.urljoin(final_url, candidate)
                if image_url not in [x[0] for x in found]:
                    found.append((image_url, page_url, "Официальная страница места", "official"))
        except Exception:
            continue
    return found


def commons_candidates(query, limit=6):
    cache_key = (query, limit)
    with COMMONS_CACHE_LOCK:
        if cache_key in COMMONS_CACHE:
            return COMMONS_CACHE[cache_key]
    params = {
        "action": "query", "generator": "search", "gsrsearch": query, "gsrnamespace": "6", "gsrlimit": str(limit),
        "prop": "imageinfo", "iiprop": "url|mime|size|extmetadata", "iiurlwidth": "1200", "format": "json", "formatversion": "2",
    }
    api = "https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode(params)
    payload = None
    for attempt in range(5):
        try:
            with COMMONS_SEMAPHORE:
                raw, _, _ = request_bytes(api, max_bytes=2_000_000)
            payload = json.loads(raw.decode("utf-8"))
            if payload.get("error", {}).get("code") == "cirrussearch-too-busy-error":
                payload = None
                time.sleep(.8 * (attempt + 1))
                continue
            break
        except Exception:
            time.sleep(.6 * (attempt + 1))
    if not payload:
        return []
    candidates = []
    for page in payload.get("query", {}).get("pages", []):
        info = (page.get("imageinfo") or [{}])[0]
        mime = info.get("mime", "")
        url = info.get("thumburl") or info.get("url")
        width, height = info.get("thumbwidth") or info.get("width") or 0, info.get("thumbheight") or info.get("height") or 0
        if not url or not mime.startswith("image/") or mime in {"image/svg+xml", "image/gif"} or width < 500 or height < 280:
            continue
        meta = info.get("extmetadata") or {}
        license_name = (meta.get("LicenseShortName") or {}).get("value", "Wikimedia Commons")
        artist = re.sub("<[^>]+>", "", (meta.get("Artist") or {}).get("value", "")).strip()
        credit = f"Wikimedia Commons · {license_name}" + (f" · {artist[:80]}" if artist else "")
        source = info.get("descriptionurl") or "https://commons.wikimedia.org/wiki/" + urllib.parse.quote(page.get("title", ""))
        candidates.append((url, source, credit, "commons"))
    with COMMONS_CACHE_LOCK:
        COMMONS_CACHE[cache_key] = candidates
    return candidates


def image_score(img):
    width, height = img.size
    ratio = width / max(height, 1)
    if width < 500 or height < 280 or ratio < .7 or ratio > 3.2:
        return -1
    # Reject mostly transparent/blank or logo-like images using color variance and coverage.
    sample = img.convert("RGB").resize((64, 64))
    colors = sample.getcolors(maxcolors=4096) or []
    if len(colors) < 24:
        return -1
    return width * height


def save_candidate(card_id, candidate):
    image_url, source_url, credit, kind = candidate
    try:
        raw, content_type, _ = request_bytes(image_url, max_bytes=12_000_000, timeout=22)
        if "image" not in content_type and not re.search(r"\.(jpe?g|png|webp)(\?|$)", image_url, re.I):
            return None
        image = Image.open(io.BytesIO(raw))
        image.load()
        if image_score(image) < 0:
            return None
        image = ImageOps.exif_transpose(image).convert("RGB")
        image = ImageEnhance.Color(image).enhance(.96)
        image.thumbnail((960, 720), Image.Resampling.LANCZOS)
        canvas = ImageOps.fit(image, (900, 600), method=Image.Resampling.LANCZOS, centering=(.5, .5))
        path = OUT / f"{card_id}.webp"
        canvas.save(path, "WEBP", quality=76, method=6)
        return {"file": str(path.relative_to(ROOT)).replace("\\", "/"), "sourceUrl": source_url, "imageUrl": image_url, "credit": credit, "kind": kind}
    except Exception:
        return None


def cleaned_title(title):
    title = re.sub(r"[«»\"“”]", "", title)
    title = re.sub(r"\s+[—-].*$", "", title)
    title = re.sub(r"\s+—.*$", "", title)
    return title.strip()


def process_card(card):
    title = cleaned_title(card["title"])
    exact_query = COMMONS_QUERIES.get(card["id"], f"{title} Санкт-Петербург зима")
    prefer_commons = card["category"] in {"temples", "museums", "walks", "rinks"} or card["id"] in COMMONS_QUERIES
    candidate_groups = []
    if prefer_commons:
        candidate_groups.extend([commons_candidates(exact_query), official_candidates(card)])
    else:
        candidate_groups.extend([official_candidates(card), commons_candidates(exact_query, 4)])
    for group in candidate_groups:
        for candidate in group:
            saved = save_candidate(card["id"], candidate)
            if saved:
                saved.update({"title": card["title"], "isExact": True})
                return card["id"], saved
    # Guaranteed real-photo fallback, labeled as atmosphere rather than the specific venue.
    for candidate in commons_candidates(GENERIC_QUERIES[card["category"]], 8):
        saved = save_candidate(card["id"], candidate)
        if saved:
            saved.update({"title": card["title"], "isExact": False, "credit": "Атмосфера зимнего Петербурга · " + saved["credit"]})
            return card["id"], saved
    return card["id"], None


def main():
    started = time.time()
    metadata_path = ROOT / "work/location_photos.json"
    results = json.loads(metadata_path.read_text(encoding="utf-8")) if metadata_path.exists() else {}
    pending = [card for card in DATA["cards"] if card["id"] not in results or not (ROOT / results[card["id"]]["file"]).exists()]
    with ThreadPoolExecutor(max_workers=5) as pool:
        futures = {pool.submit(process_card, card): card for card in pending}
        for number, future in enumerate(as_completed(futures), 1):
            card = futures[future]
            try:
                card_id, result = future.result()
            except Exception as exc:
                card_id, result = card["id"], None
                print(f"ERROR {card_id}: {exc}", file=sys.stderr)
            if result:
                results[card_id] = result
                print(f"[{number:02d}/80] OK {card_id} {result['kind']} exact={result['isExact']}")
            else:
                print(f"[{number:02d}/80] MISS {card_id}")
    metadata_path.write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Saved {len(results)}/80 photos in {time.time()-started:.1f}s")


if __name__ == "__main__":
    main()

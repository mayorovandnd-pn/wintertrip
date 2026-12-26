import io
import json
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
WORK = ROOT / "work"
OUT = WORK / "approved-photos"
OUT.mkdir(exist_ok=True)
DESKTOP = Path("C:/Users/HONOR/Desktop/Питер сайт")
TEMP = Path("C:/Users/HONOR/AppData/Local/Temp")

LOCAL = {
    "02": DESKTOP / "Успенский.jpg",
    "03": DESKTOP / "Спас на Крови.jpg",
    "04": DESKTOP / "Часовня Ксении Петербурской.jpg",
    "05": DESKTOP / "Казанский.jpg",
    "06": DESKTOP / "Исаакевский.jpg",
    "07": DESKTOP / "Аннекирхе.jpg",
    "08": DESKTOP / "Эрмитаж.jpg",
    "09": DESKTOP / "Айвозовский.jpg",
    "10": DESKTOP / "Юсуповский дворец.jpg",
    "20": TEMP / "codex-clipboard-fde64f59-958f-4afc-8e22-41be515e764c.png",
    "30": TEMP / "codex-clipboard-a3d69f7f-43bb-4f79-8f5d-4030b790d096.png",
    "45": TEMP / "codex-clipboard-056b6b20-abb1-4a61-8b71-b8886aa1a465.png",
    "61": TEMP / "codex-clipboard-159d387d-dd04-4eef-bba4-de6c9f84a992.png",
}

REMOTE = {
    "11": ("https://im.kommersant.ru/Issues.photo/CORP/2013/12/05/KMO_170201_00005_1_t222_170901.jpg", "https://www.kommersant.ru/doc/2361102", "Архивное фото «Коммерсанта»"),
    "16": ("https://spbdnevnik.ru/uploads/block/image/1159035/__medium_670b0e74f232f88c8bb3d17b220f1298.jpg.jpg", "https://spbdnevnik.ru/news/2026-02-06/sankt-peterburg-stal-samym-populyarnym-gorodom-u-rossiyan-v-fevrale", "Петербургский дневник"),
    "19": ("https://ss.metronews.ru/userfiles/materials/202/2026646/858x540.jpg", "https://www.metronews.ru/novosti/kyltyra/afisha/reviews/v-sevkabel-portu-otkroetsya-gorka-u-morya-2194631/", "Пресс-служба Севкабель Порта / Metro"),
    "24": ("https://spb-gid.ru/wp-content/uploads/2023/12/domiki.jpg", "https://spb-gid.ru/sobytiya/gorodskaya-rozhdestvenskaja-jarmarka/", "Петербургский гид"),
    "28": ("https://www.ohtapark.ru/upload/katok_new_2.jpg", "https://www.ohtapark.ru/news/pervye-v-peterburge-okhta-park-otkryvaet-lesnoy-katok/", "Сайт «Охта Парка»"),
    "29": ("https://sjcdn.sutochno.ru/dom_knigi_914e1afde5.webp", "https://sutochno.ru/sj/novogodnie-foto-lokatsii-peterburga", "Суточно.ру"),
    "40": ("https://media.kudago.com/images/place/20/4c/204c55d1e1a1a05058acdde550ff86ab.jpg", "https://kudago.com/spb/place/eliseevskij-magazin/", "KudaGo"),
    "74": ("https://pics.rbc.ru/v2_companies_s3/resized/960xH/media/company_press_release_image/4fb11f71-7efc-4d95-ae63-f91926788c58.jpg", "https://companies.rbc.ru/news/nYpWKA7TMs/sogaz-obespechit-strahovuyu-zaschitu-posetitelej-flagshtoka-v-sankt-peterburge/", "РБК Компании"),
    "75": ("https://www.star-deluxe.ru/gallery/234/gallery234-0-31-01-2023-09-19923389.jpg", "https://www.star-deluxe.ru/raboty/katok-i-territoriya-sevkabel-port.html", "Star Deluxe"),
    "76": ("https://elaginpark.org/upload/iblock/641/n9o1iuzrumx38pxbyi1il8succp8u225.jpg", "https://elaginpark.org/to-do/katok/", "Сайт Елагина острова"),
}


def save(number, source, credit, url=""):
    with Image.open(source) as original:
        image = ImageOps.exif_transpose(original).convert("RGB")
    if min(image.size) < 280:
        raise ValueError(f"Too small: {image.size}")
    image.thumbnail((1200, 1440), Image.Resampling.LANCZOS)
    target = OUT / f"place-{number}.webp"
    image.save(target, "WEBP", quality=83, method=5)
    return {
        "file": target.relative_to(ROOT).as_posix(),
        "sourceUrl": url,
        "credit": credit,
        "isExact": True,
        "width": image.width,
        "height": image.height,
    }


def fetch(item):
    number, (image_url, page_url, credit) = item
    try:
        request = urllib.request.Request(image_url, headers={"User-Agent": "Mozilla/5.0", "Referer": page_url})
        with urllib.request.urlopen(request, timeout=12) as response:
            data = response.read(16_000_001)
        if len(data) > 16_000_000:
            raise ValueError("File too large")
        return number, save(number, io.BytesIO(data), credit, page_url)
    except Exception as error:
        print(f"Unavailable {number}: {error}")
        return number, None


def main():
    entries = {number: save(number, path, "Фото из вашей подборки") for number, path in LOCAL.items()}
    with ThreadPoolExecutor(max_workers=6) as pool:
        entries.update((number, entry) for number, entry in pool.map(fetch, REMOTE.items()) if entry)
    payload = {f"place-{number}": entry for number, entry in sorted(entries.items())}
    (WORK / "approved_photos.json").write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Selected photos: {len(payload)}")


if __name__ == "__main__":
    main()

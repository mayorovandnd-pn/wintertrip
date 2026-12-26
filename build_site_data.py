import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
source = json.loads((ROOT / "work/sources/docx_extract.json").read_text(encoding="utf-8"))

CATEGORIES = [
    {"id": "temples", "name": "Храмы и святыни", "eyebrow": "Тихие остановки", "intro": "Войти с мороза, поднять глаза к сводам и оставить городу немного тишины.", "image": "temples"},
    {"id": "museums", "name": "Музеи и выставки", "eyebrow": "Дворцы и истории", "intro": "Один музей за день — достаточно, если выбрать несколько залов и никуда не торопиться.", "image": "museums"},
    {"id": "walks", "name": "Прогулки и огни", "eyebrow": "Зимний город", "intro": "Набережные, праздничные огни и место, где можно просто идти рядом.", "image": "walks"},
    {"id": "water", "name": "Термы и загородный день", "eyebrow": "Остаться в тепле", "intro": "День, которому не нужен плотный маршрут: вода, лес и ранний спокойный вечер.", "image": "water"},
    {"id": "shops", "name": "Магазины и книжные", "eyebrow": "В записную книжку", "intro": "Книги, фарфор, локальные вещи и маленькие находки, которые хочется увезти домой.", "image": "shops"},
    {"id": "food", "name": "Кафе и рестораны", "eyebrow": "Обед на двоих", "intro": "От пышек при подворье до шумного фудмолла — с честным ориентиром по бюджету.", "image": "food"},
    {"id": "coffee", "name": "Кофе и какао", "eyebrow": "Пора согреться", "intro": "Тёплая чашка между двумя городскими точками — маленький план, который почти всегда удаётся.", "image": "coffee"},
    {"id": "rinks", "name": "Катки", "eyebrow": "Первая попытка", "intro": "Где искать прокат и взрослую опору, не превращая вечер в спортивное испытание.", "image": "rinks"},
    {"id": "day", "name": "Собрать день", "eyebrow": "Как тетрис", "intro": "Одна главная точка, прогулка рядом и тёплая остановка — этого уже достаточно.", "image": "day"},
]

label_re = re.compile(r"^(Адрес|Стоимость|Когда|1 января|Рядом|Важно|Опора|Порядок):\s*(.*)$", re.I)


def distinct(items):
    seen = set()
    out = []
    for item in items:
        key = json.dumps(item, ensure_ascii=False, sort_keys=True)
        if key not in seen:
            seen.add(key)
            out.append(item)
    return out


cards = []
category_index = -1
current = None
for block in source["blocks"]:
    style = block.get("style")
    text = (block.get("text") or "").strip()
    if style == "Heading1":
        category_index += 1
        current = None
        continue
    if style == "Heading2":
        current = {
            "id": f"place-{len(cards)+1:02d}",
            "category": CATEGORIES[category_index]["id"],
            "title": text,
            "paragraphs": [],
            "links": [],
            "fields": {},
        }
        cards.append(current)
        continue
    if current is None or not text:
        continue
    links = [{"text": x.get("text") or "Ссылка", "url": x.get("url")} for x in block.get("links", []) if x.get("url", "").startswith(("http://", "https://"))]
    if links:
        current["links"].extend(links)
    # Link-only navigation paragraphs are represented by the actual links, not duplicated as prose.
    if links and text.replace(" ", "") == "".join(x["text"].replace(" ", "") for x in links):
        continue
    match = label_re.match(text)
    if match:
        current["fields"][match.group(1).lower()] = match.group(2).strip()
    else:
        current["paragraphs"].append({"text": text, "bullet": style == "ListBullet"})

for card in cards:
    card["links"] = distinct(card["links"])
    all_text = " ".join([card["title"], *card["fields"].values(), *(p["text"] for p in card["paragraphs"])]).lower()
    card["description"] = next((p["text"] for p in card["paragraphs"] if not p["bullet"]), card["paragraphs"][0]["text"] if card["paragraphs"] else "Полезная справка для вашей поездки.")
    address = card["fields"].get("адрес", "")
    place_text = (address + " " + all_text).lower()
    if "васильев" in place_text or "севкабел" in place_text:
        area = "Васильевский остров"
    elif any(x in place_text for x in ("пулков", "московск")):
        area = "Юг Петербурга"
    elif any(x in place_text for x in ("охта парк", "токсов", "мистолов")):
        area = "Загород"
    elif any(x in place_text for x in ("приморск", "лакhta", "лахта", "питерлэнд")):
        area = "Приморский район"
    elif any(x in place_text for x in ("елагин", "крестов")):
        area = "Острова"
    elif any(x in place_text for x in ("петроград", "петропавлов", "горьковск")):
        area = "Петроградская сторона"
    elif card["category"] == "day":
        area = "Сочетания"
    else:
        area = "Центр"
    card["area"] = area

    cost = card["fields"].get("стоимость", "")
    digits = [int(x.replace(" ", "")) for x in re.findall(r"(\d[\d ]{0,6})\s*₽", cost)]
    if not cost or any(x in cost.lower() for x in ("неизвест", "уточн")):
        budget = "unknown"
    elif "бесплат" in cost.lower() and not digits:
        budget = "free"
    elif digits and max(digits) <= 1500:
        budget = "low"
    elif digits and max(digits) <= 3500:
        budget = "mid"
    elif digits:
        budget = "high"
    elif "бесплат" in cost.lower():
        budget = "free"
    else:
        budget = "unknown"
    card["budget"] = budget

    statuses = []
    if "запасн" in all_text:
        statuses.append("Запасной вариант")
    if "только навынос" in all_text:
        statuses.append("Только навынос")
    if any(x in all_text for x in ("не подтвержден", "нужно уточнить", "требует подтверждения", "пока остаётся открытым")):
        statuses.append("Уточнить перед выходом")
    if "18+" in all_text:
        statuses.append("18+")
    if card["category"] == "rinks" and "опор" in all_text:
        statuses.append("Опора для взрослого")
    card["statuses"] = distinct(statuses)
    card["jan1"] = "1 января" in all_text
    card["isPlan"] = card["category"] == "museums" and any(x in card["title"].lower() for x in ("театр", "кино"))


title_to_id = {c["title"]: c["id"] for c in cards}
related_groups = [
    ["Успенский храм подворья Оптиной пустыни", "«Монастырские пышки» — обязательно вместе с Успенским храмом"],
    ["Севкабель Порт", "Горка у моря в Севкабеле", "«Каток у моря» в Севкабеле"],
    ["Новая Голландия", "Каток в Новой Голландии"],
    ["Елагин остров", "Большой каток Елагина острова"],
    ["«Косой переулок» — магазинная часть", "«Косой переулок» — кафе"],
    ["«Косой переулок» — магазинная часть", "«Косой переулок» — кафе", "«Бурлящий котёл»", "Tangiers Lounge Vokzal — «Особняк Мистера Т.»"],
]
for card in cards:
    related = set()
    for group in related_groups:
        if card["title"] in group:
            related.update(title_to_id[t] for t in group if t != card["title"] and t in title_to_id)
    card["relatedIds"] = sorted(related)

next(card for card in cards if card["id"] == "place-07")["category"] = "museums"
january = json.loads((ROOT / "work/january-2027.json").read_text(encoding="utf-8"))
for card in cards:
    if card["id"] in january:
        card["jan1"] = True
        card["januaryOpening"] = january[card["id"]]

january_tab = {
    "id": "january",
    "name": "1 января",
    "eyebrow": "Пятница · 1 января 2027",
    "intro": "Куда сходить в первый день года. В карточках указано, что открыто и где посмотреть праздничное расписание.",
    "image": "walks",
}
payload = {"sourceDate": "19 декабря 2026 года", "tripDates": "27 декабря 2026 — 2 января 2027", "categories": [january_tab, *CATEGORIES], "cards": cards}
(ROOT / "work/site_data.json").write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
print(f"categories={len(payload['categories'])} cards={len(cards)} january={len(january)}")

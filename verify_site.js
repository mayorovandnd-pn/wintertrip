const fs = require("fs");
const vm = require("vm");

const html = fs.readFileSync("outputs/index.html", "utf8");
const source = JSON.parse(fs.readFileSync("work/site_data.json", "utf8"));
const selection = JSON.parse(fs.readFileSync("work/approved_photos.json", "utf8"));
const failures = [];
const check = (condition, message) => { if (!condition) failures.push(message); };

check(!/__SITE_|__ART_|__HERO_|__PHOTO_|__HOLIDAY_/.test(html), "Unreplaced template placeholder");
check((html.match(/data:image\/png;base64,/g) || []).length === 1 &&
  html.includes("holiday-vignette hero-vignette") &&
  html.includes("holiday-vignette workshop-vignette"), "Holiday vignette should be embedded once and used in both scenes");
check(!/href=["']\s*["']/.test(html), "Empty href");
check(!/javascript:/i.test(html), "javascript: URL present");
const authoredText = fs.readFileSync("work/site_template.html", "utf8") + fs.readFileSync("work/site.js", "utf8") + JSON.stringify(source);
check(!/позже добавим|TODO|Lorem ipsum/i.test(authoredText), "Placeholder copy present");
check(html.includes("@media (max-width:760px)"), "760px mobile breakpoint missing");
check(html.includes("@media (max-width:390px)"), "390px mobile breakpoint missing");
check(html.includes("@media print"), "Print styles missing");
check(html.includes("prefers-reduced-motion"), "Reduced-motion support missing");
check((html.match(/data:image\/jpeg;base64,/g) || []).length >= 10, "Embedded booklet art is missing");
check((html.match(/data:image\/webp;base64,/g) || []).length >= 13, "User photography is missing");

const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(match => match[1]);
check(scripts.length === 2, "Expected two inline scripts");
for (const [index, code] of scripts.entries()) {
  try { new Function(code); } catch (error) { failures.push(`Script ${index + 1} syntax: ${error.message}`); }
}

const dataContext = {};
try { vm.runInNewContext(scripts[0] + ";globalThis.__data=SITE_DATA;globalThis.__art=ART;globalThis.__photo=PHOTO;", dataContext); }
catch (error) { failures.push(`Embedded data parse: ${error.message}`); }
const embedded = dataContext.__data;
const photos = dataContext.__photo;
if (embedded) {
  check(embedded.cards.length === 80, `Card count is ${embedded.cards.length}, expected 80`);
  check(embedded.categories.length === 10, `Category count is ${embedded.categories.length}, expected 10`);
  check(new Set(embedded.cards.map(card => card.id)).size === 80, "Card IDs are not unique");
  check(embedded.cards.every(card => card.title && card.category && card.description), "A card lacks core fields");
  check(embedded.cards.flatMap(card => card.links).every(link => /^https?:\/\//.test(link.url)), "Invalid external link");
  check(JSON.stringify(embedded.cards.map(card => card.title)) === JSON.stringify(source.cards.map(card => card.title)), "Embedded card titles differ from source data");
  const content = JSON.stringify(embedded);
  [
    "подворья Оптиной пустыни", "Часовня Ксении Петербургской", "Смольный собор",
    "Tangiers Lounge Vokzal", "ЛюдиЛюбят",
    "Город 812", "Флагшток", "5–7 января", "6375 ₽"
  ].forEach(phrase => check(content.includes(phrase), `Required phrase missing: ${phrase}`));
  const hermitage = embedded.cards.find(card => card.title === "Эрмитаж");
  const cacao = embedded.cards.find(card => card.title.includes("Чао Какао"));
  const january = require("./january-2027.json");
  const publishable = embedded.cards.filter(card => card.januaryOpening);
  check(embedded.categories.some(category => category.id === "january" && category.name === "1 января"), "January tab missing");
  check(embedded.cards.find(card => card.id === "place-07")?.category === "museums", "Annenkirche is outside museums");
  check(publishable.length === Object.keys(january).length &&
    publishable.every(card => january[card.id]?.url === card.januaryOpening.url), "January schedules or sources differ from the checked list");
  check(!hermitage?.januaryOpening && !embedded.cards.find(card => card.id === "place-11")?.januaryOpening, "A closed museum is listed as open");
  const runtime = scripts[1].replace(/  loadState\(\);[\s\S]*?\}\)\(\);\s*$/, "  globalThis.testView = {state, filteredCards, visitStatus, plannerOptions, nearbySuggestions, orderedStops, mapUrl, restoreRoutes, routeState, tripDays};\n})();");
  const controls = {
    "[data-search]": {value:""},
    "[data-area-filter]": {value:""},
    "[data-budget-filter]": {value:""},
    "[data-jan-filter]": {checked:false},
  };
  try {
    const app = {SITE_DATA:embedded, URLSearchParams, window:{matchMedia:() => ({matches:false})}, document:{querySelector:selector => controls[selector]}};
    vm.runInNewContext(runtime, app);
    const {state, filteredCards} = app.testView;
    state.category = "january";
    check(filteredCards().length === publishable.length, "January filter does not return all verified cards");
    state.category = "temples";
    check(!filteredCards().some(card => card.id === "place-07"), "Annenkirche still appears in temples");
    state.category = "museums";
    controls["[data-jan-filter]"].checked = true;
    check(filteredCards().some(card => card.id === "place-07") && filteredCards().every(card => card.januaryOpening), "Museum date filter is incorrect");
    const {visitStatus, plannerOptions, nearbySuggestions, orderedStops, mapUrl, restoreRoutes, routeState, tripDays} = app.testView;
    const cards = embedded.cards;
    const get = id => cards.find(card => card.id === id);
    check(tripDays.length === 7 && tripDays[0] === "2026-12-27" && tripDays.at(-1) === "2027-01-02", "Trip dates are incomplete");
    check(visitStatus(hermitage,"2027-01-01").kind === "closed" && visitStatus(hermitage,"2026-12-28").kind === "closed", "Hermitage closures were missed");
    check(visitStatus(get("place-11"),"2026-12-30").kind === "closed" && visitStatus(get("place-11"),"2027-01-02").kind === "dated", "Kunstkamera holiday handling is incorrect");
    check(visitStatus(get("place-50"),"2027-01-01").kind === "check", "Unverified holiday hours are presented as verified");
    state.planMood = "culture";
    check(plannerOptions(cards,"2027-01-01").some(({card,status}) => card.id === "place-07" && status.kind === "dated"), "Culture mood misses the exhibition");
    check(plannerOptions(cards,"2027-01-01").every(({card}) => ["museums","temples","shops"].includes(card.category)), "Mood filter mixes unrelated categories");
    state.planMood = "food";
    check(plannerOptions(cards,"2027-01-01","книжный").some(({card}) => card.id === "place-30"), "Planner search hides bookshops outside the mood");
    check(plannerOptions(cards,"2026-12-29","Литейный 57").some(({card}) => card.id === "place-30"), "Address search does not find the bookshop");
    check(!plannerOptions(cards,"2027-01-01","Эрмитаж").some(({card}) => card.id === "place-08"), "Planner search restores a known closed attraction");
    const suggestions = nearbySuggestions(cards, ["place-05"], "2027-01-01");
    check(suggestions.length === 3 && suggestions.every(group => group.options.length > 0), "Suggestions do not cover all three types near Kazan Cathedral");
    check(suggestions.flatMap(group => group.options).every(({card,status,anchorId}) => !["place-05","place-08","place-72"].includes(card.id) && status.kind !== "closed" && anchorId === "place-05"), "Suggestions include closed, selected, or unsuitable stops");
    const singerRoute = nearbySuggestions(cards, ["place-29","place-09"], "2026-12-27");
    check(singerRoute[0].options.slice(0, singerRoute[0].preview).some(({card}) => card.id === "place-57"), "Teremok is missing from the first suggestions for the Singer House and Aivazovsky route");
    check(singerRoute[2].options.length > singerRoute[2].preview && singerRoute[2].preview >= 5, "The central route should offer at least five visible continuations and more to expand");
    check(/\.day-actions \.button-secondary\{color:var\(--night\);background:var\(--paper-light\)/.test(html), "Light route buttons need dark text");
    state.planMood = "all";
    check(tripDays.every(date => plannerOptions(cards,date).length > 0), "A trip day has no suggestions");
    check(orderedStops(["place-20","place-75","place-77"],"2027-01-01").join() === "place-20,place-77,place-75", "Co-located stops were split");
    check(new URL(mapUrl(["А","В","Б"])).searchParams.get("waypoints") === "В", "Map does not preserve the stop order");
    restoreRoutes({day:["place-07"]});
    check(state.planDate === "" && state.day[0] === "place-07", "Old undated itinerary was lost");
    restoreRoutes({day:[], planDate:"2027-01-02", routes:{"2027-01-01":["place-07"],"2027-01-02":["place-11"]}});
    check(state.day[0] === "place-11" && routeState().routes["2027-01-01"][0] === "place-07", "Separate dated routes were lost");
  } catch (error) { failures.push(`Catalog smoke test: ${error.message}`); }
  check(hermitage?.fields?.["1 января"]?.includes("закрыто"), "Hermitage January 1 closure missing");
  check(cacao?.fields?.["когда"]?.includes("только формат навынос"), "Cacao takeaway-only condition missing");
}
check(Boolean(photos), "Embedded photo mapping is missing");
if (photos && embedded) {
  check(JSON.stringify(Object.keys(photos.cards).sort()) === JSON.stringify(Object.keys(selection).sort()), "Photo catalog differs from the selected set");
  const excluded = embedded.cards.filter(card => (["food", "coffee"].includes(card.category) && card.id !== "place-61") ||
    ["place-25", "place-26", "place-27", "place-46", "place-47"].includes(card.id));
  check(excluded.every(card => !photos.cards[card.id]), "A card marked as photo-free has an image");
  const supplied = ["02", "03", "04", "05", "06", "07", "08", "09", "10", "20", "30", "45", "61"];
  check(supplied.every(number => photos.cards[`place-${number}`]?.credit === "Фото из вашей подборки"), "A supplied, correctly matched photo is missing");
  check(Object.values(photos.cards).every(photo => photos.assets[photo.asset]), "A card references a missing photo asset");
  check(Object.values(photos.cards).every(photo => photo.width > 0 && photo.height > 0), "A photo lacks intrinsic dimensions");
  check(Object.values(photos.assets).every(asset => asset.startsWith("data:image/webp;base64,")), "An image requires a network connection");
}

if (failures.length) {
  console.error(failures.map(item => `FAIL: ${item}`).join("\n"));
  process.exit(1);
}
console.log(`PASS: 80 cards, 10 tabs, ${embedded.cards.filter(card => card.januaryOpening).length} January schedules, ${Object.keys(photos.cards).length} selected photos, valid JS`);

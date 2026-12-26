(() => {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const cardById = new Map(SITE_DATA.cards.map(card => [card.id, card]));
  const categoryById = new Map(SITE_DATA.categories.map(category => [category.id, category]));
  const validIds = new Set(cardById.keys());
  const fieldLabels = {"адрес":"Адрес","стоимость":"Цена","когда":"Когда лучше","1 января":"1 января","рядом":"Рядом","важно":"Важно","опора":"Опора","порядок":"Порядок"};
  const fieldOrder = ["адрес","стоимость","когда","1 января","опора","важно","рядом","порядок"];
  const tripDays = ["2026-12-27","2026-12-28","2026-12-29","2026-12-30","2026-12-31","2027-01-01","2027-01-02"];
  const moods = {
    all: null,
    relax: ["water","coffee","walks","rinks"],
    culture: ["museums","temples","shops"],
    explore: ["walks","rinks","shops","temples"],
    food: ["food","coffee"],
  };
  const nonVisits = new Set(["place-17","place-23","place-63","place-78","place-79","place-80"]);

  let storageAvailable = true;
  let lastFocus = null;
  let toastTimer = null;
  let revealObserver = null;
  let state = {
    category: "temples",
    favorites: [],
    day: [],
    planDate: "",
    planMood: "all",
    routes: {},
    memory: {a:"", b:""},
    motionOff: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  };

  function restoreRoutes(saved) {
    state.planDate = tripDays.includes(saved.planDate) ? saved.planDate : "";
    state.planMood = Object.hasOwn(moods, saved.planMood) ? saved.planMood : "all";
    state.routes = {};
    for (const date of ["", ...tripDays]) {
      if (Array.isArray(saved.routes?.[date])) {
        state.routes[date] = [...new Set(saved.routes[date].filter(id => validIds.has(id)))];
      }
    }
    state.day = state.routes[state.planDate] ?? (Array.isArray(saved.day) ? [...new Set(saved.day.filter(id => validIds.has(id)))] : []);
  }

  function routeState() {
    state.routes[state.planDate] = [...state.day];
    return {day:state.day, routes:state.routes, planDate:state.planDate, planMood:state.planMood};
  }

  function loadState() {
    try {
      const raw = localStorage.getItem("peterburg-dlya-dvoih-v1");
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (Array.isArray(saved.favorites)) state.favorites = saved.favorites.filter(id => validIds.has(id));
      restoreRoutes(saved);
      if (saved.memory && typeof saved.memory.a === "string" && typeof saved.memory.b === "string") state.memory = saved.memory;
      if (typeof saved.motionOff === "boolean") state.motionOff = saved.motionOff;
    } catch (error) {
      storageAvailable = false;
      console.warn("Local storage is unavailable", error);
    }
  }

  function saveState() {
    try {
      localStorage.setItem("peterburg-dlya-dvoih-v1", JSON.stringify({favorites:state.favorites, ...routeState(), memory:state.memory, motionOff:state.motionOff}));
      storageAvailable = true;
    } catch (error) {
      storageAvailable = false;
      toast("Не удалось сохранить локально. Экспортируйте подборку в JSON.");
    }
  }

  function toast(message) {
    const node = $("[data-toast]");
    node.textContent = message;
    node.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => node.classList.remove("show"), 2800);
  }

  function normalize(value) {
    return String(value || "").toLocaleLowerCase("ru").replaceAll("ё", "е").trim();
  }

  function short(value, length = 125) {
    if (!value) return "Условия указаны внутри карточки";
    return value.length > length ? value.slice(0, length - 1).trimEnd() + "…" : value;
  }

  function budgetLabel(value) {
    return {free:"Бесплатно", low:"До 1500 ₽", mid:"1500–3500 ₽", high:"Дороже 3500 ₽", unknown:"Цена уточняется"}[value] || "";
  }

  const ORNAMENTS = {
    temples: `<svg viewBox="0 0 90 90" aria-hidden="true"><path class="line" d="M18 77h55M25 77V43h41v34M31 43c2-19 27-27 30 0M45 24V10M39 16h12"/><circle class="fill" cx="72" cy="18" r="3"/><path class="gold" d="M12 28l5 5m-5 0 5-5"/></svg>`,
    museums: `<svg viewBox="0 0 90 90" aria-hidden="true"><path class="line" d="M16 20h58v52H16zM24 28h42v36H24z"/><path class="gold" d="M23 18l7-7 7 7M53 73l7 7 7-7"/><circle class="fill" cx="45" cy="45" r="9"/></svg>`,
    walks: `<svg viewBox="0 0 90 90" aria-hidden="true"><path class="line" d="M43 77V38M31 77h24M34 38h22l-4-22H38zM34 31h22M49 16l7-7"/><path class="gold" d="M13 57c13-6 18 2 28-4M57 55c9-5 14-1 20-5"/></svg>`,
    water: `<svg viewBox="0 0 90 90" aria-hidden="true"><path class="line" d="M14 56c10-8 20 8 31 0s21 8 32 0M14 68c10-8 20 8 31 0s21 8 32 0"/><path class="gold" d="M28 43c-12-13 12-17 1-30M48 42c-11-12 11-17 0-30M67 43c-10-11 9-15 1-27"/></svg>`,
    shops: `<svg viewBox="0 0 90 90" aria-hidden="true"><path class="line" d="M18 65h57v12H18zM24 49h47v16H24zM18 33h55v16H18z"/><path class="gold" d="M28 33V17h34v16M35 17c0 12 20 12 20 0"/></svg>`,
    food: `<svg viewBox="0 0 90 90" aria-hidden="true"><path class="line" d="M15 49h60c-2 20-12 28-30 28S17 69 15 49zM12 44h66"/><path class="gold" d="M28 37c-8-10 9-12 1-23M46 37c-8-10 9-12 1-23M63 37c-8-10 9-12 1-23"/></svg>`,
    coffee: `<svg viewBox="0 0 90 90" aria-hidden="true"><path class="line" d="M18 38h49v22c0 14-10 18-24 18S18 71 18 57zM67 43c19-3 19 20 2 21M13 78h62"/><path class="gold" d="M31 31c-9-11 10-14 1-27M50 31c-9-11 10-14 1-27"/></svg>`,
    rinks: `<svg viewBox="0 0 90 90" aria-hidden="true"><path class="line" d="M20 20v38c0 10 5 15 17 15h29c9 0 13-5 13-11H43c-9 0-10-6-10-14V20zM16 78h54"/><path class="gold" d="M36 29h25M36 40h25M36 51h20"/></svg>`,
    day: `<svg viewBox="0 0 90 90" aria-hidden="true"><path class="line" d="M18 23h54v54H18zM18 36h54M30 14v18M60 14v18"/><path class="gold" d="M45 44l4 10 11 1-9 7 3 11-9-6-10 6 3-11-8-7 11-1z"/></svg>`,
  };

  function createCategoryOrnament(category) {
    const ornament = make("span", "card-ornament");
    ornament.setAttribute("aria-hidden", "true");
    ornament.innerHTML = ORNAMENTS[category] || ORNAMENTS.day;
    return ornament;
  }

  function getPhoto(cardId) {
    const entry = PHOTO.cards[cardId];
    if (!entry) return null;
    return {...entry, src: PHOTO.assets[entry.asset]};
  }

  function createPhoto(card, detail = false) {
    const photo = getPhoto(card.id);
    if (!photo) return null;
    const figure = make("figure", detail ? "detail-photo" : "card-photo");
    figure.classList.toggle("is-portrait", photo.height > photo.width);
    const image = make("img");
    image.src = photo.src;
    image.alt = `Фотография: ${card.title}`;
    image.width = photo.width;
    image.height = photo.height;
    image.decoding = "async";
    if (!detail) image.loading = "lazy";
    figure.append(image);
    if (!detail) return figure;
    const caption = make("figcaption");
    if (photo.sourceUrl) {
      const link = make("a", "", photo.credit);
      link.href = photo.sourceUrl;
      link.target = "_blank";
      link.rel = "noopener";
      caption.append(link);
    } else {
      caption.textContent = photo.credit;
    }
    figure.append(caption);
    return figure;
  }

  function setMotion(value) {
    state.motionOff = Boolean(value);
    document.body.classList.toggle("motion-off", state.motionOff);
    const label = $("[data-motion-toggle] span");
    if (label) label.textContent = state.motionOff ? "выкл." : "вкл.";
    observeCardReveals();
    saveState();
  }

  function buildNavigation() {
    const tabs = $("[data-tabs]");
    const menu = $("[data-section-menu]");
    SITE_DATA.categories.forEach((category, index) => {
      const tab = make("button", "tab-button", category.name);
      tab.type = "button";
      tab.id = `tab-${category.id}`;
      tab.dataset.category = category.id;
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-controls", "cards-panel");
      tab.setAttribute("aria-selected", "false");
      tab.tabIndex = index === 0 ? 0 : -1;
      tab.addEventListener("click", () => activateCategory(category.id, true, true));
      tabs.append(tab);

      const menuButton = make("button", "", category.name);
      menuButton.type = "button";
      menuButton.addEventListener("click", () => {
        $(".all-sections").open = false;
        activateCategory(category.id, true, true);
      });
      menu.append(menuButton);
    });
    $("[data-cards]").id = "cards-panel";
    tabs.addEventListener("keydown", event => {
      const buttons = $$("[role=tab]", tabs);
      const current = buttons.indexOf(document.activeElement);
      if (current < 0) return;
      let next = current;
      if (event.key === "ArrowRight") next = (current + 1) % buttons.length;
      else if (event.key === "ArrowLeft") next = (current - 1 + buttons.length) % buttons.length;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = buttons.length - 1;
      else return;
      event.preventDefault();
      buttons[next].focus({preventScroll:true});
      activateCategory(buttons[next].dataset.category, true, false);
    });
  }

  function updateAreaOptions() {
    const select = $("[data-area-filter]");
    const previous = select.value;
    const areas = [...new Set(cardsInView().map(card => card.area))].sort((a,b) => a.localeCompare(b,"ru"));
    select.replaceChildren();
    const all = make("option", "", "Все районы");
    all.value = "";
    select.append(all);
    areas.forEach(area => {
      const option = make("option", "", area);
      option.value = area;
      select.append(option);
    });
    select.value = areas.includes(previous) ? previous : "";
  }

  function activateCategory(id, push = true, shouldScroll = false) {
    if (!categoryById.has(id)) id = "temples";
    if (id === "january" && state.category !== id) {
      $("[data-search]").value = "";
      $("[data-area-filter]").value = "";
      $("[data-budget-filter]").value = "";
      $("[data-jan-filter]").checked = false;
    }
    state.category = id;
    const category = categoryById.get(id);
    $$("[role=tab]").forEach(tab => {
      const active = tab.dataset.category === id;
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
      if (active) revealActiveTab(tab);
    });
    $("[data-section-eyebrow]").textContent = category.eyebrow;
    $("[data-section-title]").textContent = category.name;
    $("[data-section-intro]").textContent = category.intro;
    const isJanuary = id === "january";
    $("[data-january-filter]").hidden = isJanuary;
    $("[data-section-note]").textContent = isJanuary
      ? "Сверено 19 декабря 2026 года. Наличие билетов и изменения расписания смотрите у площадок."
      : "Сведения на 19 декабря 2026 года. Праздничные часы и билеты лучше проверить перед выходом.";
    const image = $("[data-section-image]");
    image.src = ART[category.image];
    image.alt = `Зимняя иллюстрация к разделу «${category.name}»`;
    const scene = $("[data-section-scene]");
    scene.classList.remove("scene-change");
    requestAnimationFrame(() => scene.classList.add("scene-change"));
    $("[data-day-workshop]").hidden = id !== "day";
    updateAreaOptions();
    renderCards(true);
    if (id === "day") renderPlanner();
    if (push && location.hash !== `#${id}`) history.pushState({category:id}, "", `#${id}`);
    if (shouldScroll) scrollToSection($("#catalog"));
  }

  function revealActiveTab(tab) {
    const strip = $("[data-tabs]");
    const tabBounds = tab.getBoundingClientRect();
    const stripBounds = strip.getBoundingClientRect();
    if (tabBounds.left >= stripBounds.left + 6 && tabBounds.right <= stripBounds.right - 6) return;
    const shift = tabBounds.left + tabBounds.width / 2 - stripBounds.left - stripBounds.width / 2;
    strip.scrollTo({left:strip.scrollLeft + shift, behavior:state.motionOff ? "auto" : "smooth"});
  }

  function scrollToSection(section) {
    const nav = $(".site-nav");
    const top = window.scrollY + section.getBoundingClientRect().top - nav.offsetHeight - 12;
    window.scrollTo({left:0, top, behavior:state.motionOff ? "auto" : "smooth"});
  }

  function currentFilters() {
    return {
      search: normalize($("[data-search]").value),
      area: $("[data-area-filter]").value,
      budget: $("[data-budget-filter]").value,
      jan1: state.category !== "january" && $("[data-jan-filter]").checked,
    };
  }

  function cardsInView() {
    return SITE_DATA.cards.filter(card => state.category === "january"
      ? Boolean(card.januaryOpening)
      : card.category === state.category);
  }

  function filteredCards() {
    const f = currentFilters();
    return cardsInView().filter(card => {
      if (f.area && card.area !== f.area) return false;
      if (f.budget && card.budget !== f.budget) return false;
      if (f.jan1 && !card.januaryOpening) return false;
      if (f.search) {
        const haystack = normalize([card.title, card.description, card.area, ...Object.values(card.fields), ...card.paragraphs.map(p => p.text)].join(" "));
        if (!haystack.includes(f.search)) return false;
      }
      return true;
    });
  }

  function createCard(card, index) {
    const article = make("article", "place-card scroll-reveal");
    article.dataset.number = String(index + 1).padStart(2, "0");
    article.style.setProperty("--reveal-delay", `${(index % 6) * 55}ms`);
    const snowcap = make("span", "card-snowcap");
    snowcap.setAttribute("aria-hidden", "true");
    article.append(snowcap, createCategoryOrnament(card.category));
    const photo = createPhoto(card);
    article.classList.toggle("has-photo", Boolean(photo));
    if (photo) article.append(photo);
    const meta = make("div", "card-meta");
    meta.append(make("span", "area-tag", card.area));
    card.statuses.slice(0, 1).forEach(status => meta.append(make("span", "status-tag", status)));
    if (card.isPlan) meta.append(make("span", "status-tag plan-tag", "Личный план"));
    article.append(meta);

    const title = make("h3", "card-title", card.title);
    title.id = `title-${card.id}`;
    article.setAttribute("aria-labelledby", title.id);
    article.append(title, make("p", "card-description", card.description));
    if (state.category === "january") article.append(createJanuarySchedule(card.januaryOpening));
    const cost = make("p", "card-cost", card.fields["стоимость"] ? short(card.fields["стоимость"], 145) : budgetLabel(card.budget));
    article.append(cost);

    const actions = make("div", "card-actions");
    const detail = make("button", "button button-secondary", "Подробнее");
    detail.type = "button";
    detail.addEventListener("click", () => openDetail(card.id));
    const save = make("button", `button save-button${state.favorites.includes(card.id) ? " is-saved" : ""}`, state.favorites.includes(card.id) ? "Сохранено" : "Сохранить");
    save.type = "button";
    save.setAttribute("aria-pressed", String(state.favorites.includes(card.id)));
    save.addEventListener("click", () => toggleFavorite(card.id, save));
    actions.append(detail, save);
    article.append(actions);
    return article;
  }

  function createJanuarySchedule(opening, includeDate = false) {
    const schedule = make("div", "january-schedule");
    if (includeDate) schedule.append(make("span", "eyebrow", "1 января 2027"));
    schedule.append(make("strong", "", opening.hours), make("p", "", opening.note));
    const source = make("a", "", "Расписание и источник ↗");
    source.href = opening.url;
    source.target = "_blank";
    source.rel = "noopener";
    schedule.append(source);
    return schedule;
  }

  function renderCards(animate = false) {
    const cards = filteredCards();
    const grid = $("[data-cards]");
    grid.replaceChildren(...cards.map(createCard));
    grid.setAttribute("aria-labelledby", `tab-${state.category}`);
    if (animate) {
      grid.classList.remove("page-change");
      requestAnimationFrame(() => grid.classList.add("page-change"));
    }
    $("[data-results-count]").textContent = `${cards.length} ${plural(cards.length, "карточка", "карточки", "карточек")}`;
    const f = currentFilters();
    $("[data-filter-hint]").textContent = (f.search || f.area || f.budget || f.jan1)
      ? "Фильтры включены"
      : state.category === "january" ? "Праздничное расписание" : `Всего в справочнике: ${SITE_DATA.cards.length}`;
    $("[data-empty]").hidden = cards.length > 0;
    observeCardReveals();
    updateCounts();
  }

  function observeCardReveals() {
    const cards = $$(".place-card.scroll-reveal");
    if (!cards.length) return;
    if (revealObserver) revealObserver.disconnect();
    if (state.motionOff || !("IntersectionObserver" in window)) {
      cards.forEach(card => card.classList.add("is-visible"));
      return;
    }
    revealObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        revealObserver.unobserve(entry.target);
      });
    }, {rootMargin:"0px 0px -7% 0px", threshold:.08});
    cards.forEach(card => revealObserver.observe(card));
  }

  function plural(number, one, few, many) {
    const n10 = number % 10, n100 = number % 100;
    if (n10 === 1 && n100 !== 11) return one;
    if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return few;
    return many;
  }

  function toggleFavorite(id, sourceButton) {
    const index = state.favorites.indexOf(id);
    if (index >= 0) state.favorites.splice(index, 1);
    else state.favorites.push(id);
    saveState();
    updateCounts();
    if (sourceButton) {
      const saved = state.favorites.includes(id);
      sourceButton.classList.toggle("is-saved", saved);
      sourceButton.setAttribute("aria-pressed", String(saved));
      sourceButton.textContent = saved ? "Сохранено" : "Сохранить";
      if (saved && !state.motionOff) {
        sourceButton.classList.add("stamped");
        setTimeout(() => sourceButton.classList.remove("stamped"), 620);
      }
    }
    toast(state.favorites.includes(id) ? "Место сохранено" : "Место удалено из сохранённых");
  }

  function updateCounts() {
    $$('[data-saved-count]').forEach(node => node.textContent = state.favorites.length);
  }

  const dayOverrides = {
    "2026-12-27": {"place-03":"Богослужение в 07:40","place-11":"10:00–18:00, вход до 17:00"},
    "2026-12-28": {"place-08":null,"place-11":null,"place-74":null},
    "2026-12-29": {"place-11":null,"place-12":null},
    "2026-12-30": {"place-11":null,"place-12":null},
    "2026-12-31": {"place-06":"Новогодний молебен в 12:00","place-10":"Экспозиции до 14:00, касса до 12:30","place-11":null,"place-20":"Парк до 21:00, базар до 19:00","place-52":"На Невском с 12:00 до 18:00","place-74":"Последний сеанс в 17:30","place-77":"09:45–20:15"},
    "2027-01-01": {"place-08":null,"place-11":null},
    "2027-01-02": {"place-11":"10:00–18:00, вход до 17:00","place-20":"Парк 09:00–23:00, базар 12:00–21:00","place-61":"Заявлены зимний маркет и представление","place-77":"09:45–23:15"},
  };

  function visitStatus(card, date) {
    if (nonVisits.has(card.id)) return {kind:"closed", text:""};
    if (card.id === "place-14" && date !== "2026-12-30") return {kind:"closed", text:""};
    if (card.id === "place-15" && date !== "2026-12-31") return {kind:"closed", text:""};
    const overrides = dayOverrides[date] || {};
    if (Object.hasOwn(overrides, card.id)) {
      const text = overrides[card.id];
      return text === null ? {kind:"closed", text:"Закрыто по расписанию справочника"} : {kind:"dated", text};
    }
    if (date === "2027-01-01" && card.januaryOpening) return {kind:"dated", text:card.januaryOpening.hours};
    if (["2026-12-31","2027-01-01","2027-01-02"].includes(date)) return {kind:"check", text:"Проверьте праздничные часы"};
    if (card.id === "place-09" && date === "2026-12-29") return {kind:"check", text:"Во вторник отдельное расписание"};
    if (card.id === "place-16") return {kind:"regular", text:"Прогулка по территории крепости"};
    if (card.id === "place-22") return {kind:"regular", text:"Самостоятельная вечерняя прогулка"};
    const regular = card.fields["когда"] || "";
    if (/\b\d{1,2}:\d{2}/.test(regular) && !["place-03","place-06","place-07","place-13","place-14","place-15"].includes(card.id)) {
      return {kind:"regular", text:"По обычному графику"};
    }
    return {kind:"check", text:"Проверьте часы или сеансы"};
  }

  function planDateLabel(date) {
    if (!date) return SITE_DATA.tripDates;
    return new Intl.DateTimeFormat("ru", {day:"numeric", month:"long", year:"numeric", timeZone:"UTC"})
      .format(new Date(date + "T12:00:00Z"));
  }

  function plannerOptions(cards, date, query = "") {
    const mood = moods[state.planMood];
    const words = normalize(query).match(/[\p{L}\p{N}]+/gu) || [];
    const matchesSearch = card => {
      const aliases = bookshops.has(card.id) ? "книжный книжные книжная книги букинистический магазин" : "";
      const haystack = normalize([card.title, card.fields["адрес"], routeAddresses[card.id], card.area,
        categoryById.get(card.category)?.name, aliases].join(" "));
      return words.every(word => haystack.includes(word));
    };
    return cards
      .filter(card => words.length ? matchesSearch(card) : !mood || mood.includes(card.category))
      .map(card => ({card, status:visitStatus(card, date)}))
      .filter(({status}) => status.kind !== "closed")
      .sort((a, b) => Number(b.status.kind === "dated") - Number(a.status.kind === "dated"));
  }

  function plannerOption({card, status}) {
    const row = make("div", "planner-option");
    const label = make("label");
    const checkbox = make("input");
    checkbox.type = "checkbox";
    checkbox.dataset.planStop = card.id;
    checkbox.checked = state.day.includes(card.id);
    checkbox.addEventListener("change", () => {
      if (checkbox.checked) addToDay(card.id);
      else {
        state.day = state.day.filter(id => id !== card.id);
        saveState();
        renderDay();
      }
    });
    const copy = make("span");
    copy.append(make("strong", "", card.title), make("small", `planner-${status.kind}`, status.text));
    label.append(checkbox, copy);
    const details = make("button", "planner-details", "Подробнее");
    details.type = "button";
    details.setAttribute("aria-label", `Подробнее: ${card.title}`);
    details.addEventListener("click", () => openDetail(card.id));
    row.append(label, details);
    return row;
  }

  function renderPlanner() {
    $("[data-plan-date]").value = state.planDate;
    $("[data-plan-mood]").value = state.planMood;
    const query = $("[data-plan-search]").value.trim();
    const options = state.planDate ? plannerOptions(SITE_DATA.cards, state.planDate, query) : [];
    const ready = options.filter(({status}) => status.kind !== "check");
    const uncertain = options.filter(({status}) => status.kind === "check");
    $("[data-plan-ready]").replaceChildren(...ready.map(plannerOption));
    $("[data-plan-uncertain]").replaceChildren(...uncertain.map(plannerOption));
    const more = $("[data-plan-more]");
    more.hidden = !uncertain.length;
    more.open = (!ready.length || Boolean(query)) && Boolean(uncertain.length);
    $("[data-plan-more-title]").textContent = `Нужно уточнить график (${uncertain.length})`;
    const summary = $("[data-plan-summary]");
    if (!state.planDate) summary.textContent = "Сначала выберите дату поездки.";
    else if (!options.length) summary.textContent = "На эту дату ничего не найдено. Попробуйте другое название или адрес.";
    else if (query) summary.textContent = `Найдено: ${options.length}. Поиск охватывает все разделы, включая книжные.`;
    else if (ready.length) summary.textContent = `Подходящих мест по расписанию: ${ready.length}. Места с непроверенными часами — ниже.`;
    else summary.textContent = "Для этого настроения пока есть только места, где нужно уточнить график.";
  }

  const bookshops = new Set(["place-29","place-30","place-38","place-39"]);
  const nearbyClusters = [
    ["03","05","08","09","22","29","33","46","47","58","60","68","72","73"],
    ["05","09","24","29","40","41","42","45","47","52","55","57","58","60","64","73"],
    ["07","12","24","30","37","38","39","54","64","65","70"],
    ["06","10","20","34","35","48","77"],
    ["16","66"],
    ["44","69"],
    ["02","50","53","56","67"],
    ["11","13","31","43","53","54","67"],
    ["04","71"],
    ["18","19","36","75"],
    ["21","76"],
    ["49","51","52","54","59"],
    ["61","62"],
  ].map(ids => new Set(ids.map(id => `place-${id}`)));
  const suggestionGroups = [
    {label:"Поесть", categories:["food"], preview:4},
    {label:"Погреться", categories:["coffee"], exclude:["place-72"], preview:4},
    {label:"Продолжить прогулку", categories:["walks","museums","temples","shops","rinks"], preview:5},
  ];
  const expandedSuggestionGroups = new Set();

  function nearbySuggestions(cards, selectedIds, date) {
    const anchors = [...selectedIds].reverse();
    return suggestionGroups.map(group => {
      const options = [];
      for (const card of cards) {
        if (selectedIds.includes(card.id) || !group.categories.includes(card.category) || group.exclude?.includes(card.id)) continue;
        const status = date ? visitStatus(card, date) : {kind:"check", text:"Выберите дату, чтобы сверить график"};
        if (status.kind === "closed" || nonVisits.has(card.id)) continue;
        const anchorIndex = anchors.findIndex(id => nearbyClusters.some(cluster => cluster.has(id) && cluster.has(card.id)));
        if (anchorIndex >= 0) options.push({card, status, anchorId:anchors[anchorIndex], anchorIndex});
      }
      const rank = {dated:0, regular:1, check:2};
      options.sort((a, b) => rank[a.status.kind] - rank[b.status.kind] || a.anchorIndex - b.anchorIndex);
      const teremokIndex = options.findIndex(({card}) => card.id === "place-57");
      if (teremokIndex >= group.preview) {
        const [teremok] = options.splice(teremokIndex, 1);
        options.splice(group.preview - 1, 0, teremok);
      }
      return {label:group.label, options, preview:group.preview};
    });
  }

  function renderRouteSuggestions() {
    const section = $("[data-route-suggestions]");
    const list = $("[data-route-suggestion-list]");
    section.hidden = !state.day.length;
    list.replaceChildren();
    if (!state.day.length) return;
    for (const {label, options, preview} of nearbySuggestions(SITE_DATA.cards, state.day, state.planDate)) {
      const group = make("section", "route-suggestion-group");
      group.append(make("h4", "", label));
      if (!options.length) group.append(make("p", "", "В справочнике пока нет подходящей точки поблизости."));
      const rows = options.map(({card, status, anchorId}) => {
        const row = make("article", "route-suggestion");
        const title = make("strong", "", card.title);
        const near = make("small", "", `Рядом с точкой «${cardById.get(anchorId).title.replace(/^[«„]|[»“]$/g, "")}»`);
        const schedule = make("small", `planner-${status.kind}`, status.text);
        const actions = make("div", "suggestion-actions");
        const details = make("button", "planner-details", "Подробнее");
        details.type = "button";
        details.addEventListener("click", () => openDetail(card.id));
        const add = make("button", "planner-details", "Добавить");
        add.type = "button";
        add.setAttribute("aria-label", `Добавить в маршрут: ${card.title}`);
        add.addEventListener("click", () => {
          addToDay(card.id);
          $("#route-suggestions-title").focus({preventScroll:true});
        });
        actions.append(details, add);
        row.append(title);
        if (routeAddresses[card.id]) row.append(make("small", "", routeAddresses[card.id]));
        row.append(near, schedule, actions);
        return row;
      });
      group.append(...rows.slice(0, preview));
      if (rows.length > preview) {
        const more = make("details", "suggestion-more");
        more.open = expandedSuggestionGroups.has(label);
        more.addEventListener("toggle", () => {
          if (more.open) expandedSuggestionGroups.add(label);
          else expandedSuggestionGroups.delete(label);
        });
        more.append(make("summary", "", `Ещё варианты (${rows.length - preview})`), ...rows.slice(preview));
        group.append(more);
      }
      list.append(group);
    }
  }
  const routeDistricts = [
    ["28"], ["25","27","74"], ["21","76"], ["16","44","66","69"],
    ["04","18","19","36","71","75"], ["02","11","13","31","43","50","53","56","67"],
    ["03","05","08","09","22","29","33","46","58","60","68","72"],
    ["06","10","20","34","35","48","77"], ["24","40","41","42","45","47","51","52","55","57","73"],
    ["01","07","12","30","37","38","39","54","64","65","70"],
    ["49","59"], ["32","61","62"], ["26"], ["14","15"],
  ];
  const districtById = new Map(routeDistricts.flatMap((ids, district) => ids.map(id => [`place-${id}`, district])));
  const routeAddresses = {
    "place-10":"улица Декабристов, 21", "place-22":"Невский проспект, 35",
    "place-34":"набережная Адмиралтейского канала, 2", "place-35":"набережная Адмиралтейского канала, 2",
    "place-51":"Невский проспект, 90–92", "place-52":"Невский проспект, 55",
    "place-53":"8-я линия В.О., 15", "place-54":"Литейный проспект, 35", "place-55":"Караванная улица, 3/35",
    "place-56":"9-я линия В.О., 28", "place-57":"Невский проспект, 60",
  };

  function orderedStops(ids, date) {
    const district = id => districtById.get(id) ?? 99;
    const featured = date === "2026-12-27" ? "place-03" : date === "2026-12-31" ? "place-06" : "";
    const start = district(ids.includes(featured) ? featured : ids[0]);
    const timePriority = id => id === featured ? -1 : ["place-14","place-15","place-22"].includes(id) ? 1 : 0;
    return [...ids].sort((a, b) => timePriority(a) - timePriority(b)
      || Math.abs(district(a) - start) - Math.abs(district(b) - start)
      || district(a) - district(b));
  }

  function stopAddress(id) {
    const card = cardById.get(id);
    const address = routeAddresses[id] || card.fields["адрес"];
    if (!address) return "";
    return card.area === "Загород" ? address : `Санкт-Петербург, ${address}`;
  }

  function mapUrl(addresses) {
    if (addresses.length < 2 || addresses.length > 5 || addresses.some(address => !address)) return "";
    const params = new URLSearchParams({api:"1", origin:addresses[0], destination:addresses.at(-1)});
    if (addresses.length > 2) params.set("waypoints", addresses.slice(1, -1).join("|"));
    const url = `https://www.google.com/maps/dir/?${params}`;
    return url.length <= 2048 ? url : "";
  }

  function addToDay(id) {
    if (state.day.includes(id)) {
      toast("Это место уже есть в вашем дне");
      return;
    }
    state.day = orderedStops([...state.day, id], state.planDate);
    saveState();
    renderDay();
    toast("Добавлено в ваш день");
  }

  function renderDay() {
    const list = $("[data-day-list]");
    list.replaceChildren();
    const selection = new Set(state.day);
    $$("[data-plan-stop]").forEach(box => box.checked = selection.has(box.dataset.planStop));
    const jump = $("[data-plan-jump]");
    jump.hidden = !state.day.length;
    jump.textContent = `К маршруту (${state.day.length}) ↓`;
    $("[data-sort-day]").hidden = state.day.length < 2;
    $("[data-copy-output]").textContent = "";
    const manualCopy = $(".manual-copy");
    if (manualCopy) manualCopy.remove();
    const map = $("[data-route-map]");
    const routable = id => !state.planDate || visitStatus(cardById.get(id), state.planDate).kind !== "closed";
    const fullUrl = state.day.every(routable) ? mapUrl(state.day.map(stopAddress)) : "";
    map.hidden = !fullUrl;
    if (fullUrl) map.href = fullUrl;
    else map.removeAttribute("href");
    $("[data-day-date-label]").textContent = state.planDate ? planDateLabel(state.planDate) : "";
    renderRouteSuggestions();
    if (!state.day.length) {
      const empty = make("li", "day-empty", "Отметьте места выше или добавьте их прямо из каталога.");
      list.append(empty);
      return;
    }
    state.day.forEach((id, index) => {
      const card = cardById.get(id);
      if (!card) return;
      const item = make("li", "day-item");
      item.append(make("span", "day-number", String(index + 1)));
      const copy = make("div");
      copy.append(make("strong", "", card.title), make("small", "", (routeAddresses[id] || card.fields["адрес"]) ?? "Адрес нужно выбрать"));
      if (state.planDate) {
        const status = visitStatus(card, state.planDate);
        copy.append(make("small", `planner-${status.kind}`, status.text || "Эта точка не подходит на выбранную дату"));
      }
      const next = state.day[index + 1];
      const leg = next && routable(id) && routable(next) ? mapUrl([stopAddress(id), stopAddress(next)]) : "";
      if (leg) {
        const directions = make("a", "route-leg", "До следующей точки ↗");
        directions.href = leg;
        directions.target = "_blank";
        directions.rel = "noopener";
        directions.setAttribute("aria-label", `На карте: ${card.title} → ${cardById.get(next).title}`);
        copy.append(directions);
      }
      item.append(copy);
      const tools = make("div", "day-item-tools");
      [["↑","Выше",-1],["↓","Ниже",1],["×","Удалить",0]].forEach(([symbol,label,delta]) => {
        const button = make("button", "mini-button", symbol);
        button.type = "button";
        button.setAttribute("aria-label", `${label}: ${card.title}`);
        button.disabled = (delta === -1 && index === 0) || (delta === 1 && index === state.day.length - 1);
        button.addEventListener("click", () => {
          if (delta === 0) state.day.splice(index, 1);
          else [state.day[index], state.day[index + delta]] = [state.day[index + delta], state.day[index]];
          saveState(); renderDay();
        });
        tools.append(button);
      });
      item.append(tools);
      list.append(item);
    });
  }

  function buildDayText() {
    const lines = ["Наш день в Петербурге", planDateLabel(state.planDate), ""];
    state.day.forEach((id, index) => {
      const card = cardById.get(id);
      if (!card) return;
      lines.push(`${index + 1}. ${card.title}`);
      const address = routeAddresses[id] || card.fields["адрес"];
      if (address) lines.push(`Адрес: ${address}`);
      if (state.planDate) lines.push(visitStatus(card, state.planDate).text || "Уточнить возможность посещения");
      if (card.fields["стоимость"]) lines.push(`Цена: ${card.fields["стоимость"]}`);
      lines.push("");
    });
    lines.push(`Сведения на ${SITE_DATA.sourceDate}. Перед выходом уточнить праздничные часы и билеты.`);
    return lines.join("\n");
  }

  async function copyDay() {
    if (!state.day.length) return toast("Сначала добавьте хотя бы одно место");
    const text = buildDayText();
    try {
      await navigator.clipboard.writeText(text);
      $("[data-copy-output]").textContent = "Скопировано в буфер обмена";
    } catch (error) {
      let area = $(".manual-copy");
      if (!area) {
        area = make("textarea", "manual-copy");
        area.rows = 10;
        area.setAttribute("aria-label", "Текст маршрута для ручного копирования");
        $("[data-copy-output]").after(area);
      }
      area.value = text;
      area.focus(); area.select();
      $("[data-copy-output]").textContent = "Выделено — скопируйте вручную";
    }
  }

  function openDetail(id) {
    const card = cardById.get(id);
    if (!card) return;
    lastFocus = document.activeElement;
    const content = $("[data-detail-content]");
    content.replaceChildren();

    const head = make("header", "detail-head");
    const meta = make("div", "card-meta");
    meta.append(make("span", "area-tag", card.area));
    card.statuses.forEach(status => meta.append(make("span", "status-tag", status)));
    head.append(meta);
    const title = make("h2", "", card.title);
    title.id = "detail-title";
    head.append(title);
    const photo = createPhoto(card, true);
    if (photo) head.append(photo);
    head.append(make("p", "detail-description", card.description));
    const actions = make("div", "detail-actions");
    const save = make("button", `button save-button${state.favorites.includes(card.id) ? " is-saved" : ""}`, state.favorites.includes(card.id) ? "Сохранено" : "Сохранить");
    save.type = "button";
    save.setAttribute("aria-pressed", String(state.favorites.includes(card.id)));
    save.addEventListener("click", () => toggleFavorite(card.id, save));
    const day = make("button", "button button-primary", state.day.includes(card.id) ? "Уже в нашем дне" : "Добавить в день");
    day.type = "button";
    day.disabled = state.day.includes(card.id);
    day.addEventListener("click", () => { addToDay(card.id); day.textContent = "Уже в нашем дне"; day.disabled = true; });
    actions.append(save, day);
    head.append(actions);
    content.append(head);
    if (card.januaryOpening) content.append(createJanuarySchedule(card.januaryOpening, true));

    const fields = make("dl", "detail-fields");
    fieldOrder.forEach(key => {
      if (!card.fields[key]) return;
      const row = make("div", "detail-row");
      row.append(make("dt", "", fieldLabels[key]), make("dd", "", card.fields[key]));
      fields.append(row);
    });
    if (fields.children.length) content.append(fields);

    const body = make("div", "detail-body");
    card.paragraphs.filter(p => p.text !== card.description).forEach(paragraph => body.append(make("p", paragraph.bullet ? "bullet" : "", paragraph.text)));
    if (body.children.length) content.append(body);

    const links = make("div", "detail-links");
    if (card.fields["адрес"]) {
      const map = make("a", "button button-secondary", "Открыть на карте ↗");
      map.href = `https://yandex.ru/maps/?text=${encodeURIComponent("Санкт-Петербург, " + card.fields["адрес"])}`;
      map.target = "_blank"; map.rel = "noopener";
      links.append(map);
    }
    card.links.forEach(link => {
      const anchor = make("a", "button button-secondary", `${link.text} ↗`);
      anchor.href = link.url; anchor.target = "_blank"; anchor.rel = "noopener";
      links.append(anchor);
    });
    if (links.children.length) content.append(links);

    if (card.relatedIds.length) {
      const related = make("section", "detail-related");
      related.append(make("h3", "", "Собрать рядом"));
      card.relatedIds.forEach(relatedId => {
        const relatedCard = cardById.get(relatedId);
        const button = make("button", "related-button", relatedCard.title);
        button.type = "button";
        button.addEventListener("click", () => openDetail(relatedId));
        related.append(button);
      });
      content.append(related);
    }
    const dialog = $("[data-detail-dialog]");
    if (!dialog.open) dialog.showModal();
    $("[data-close-detail]").focus();
  }

  function closeDetail() {
    const dialog = $("[data-detail-dialog]");
    if (dialog.open) dialog.close();
  }

  function openDrawer(mode) {
    lastFocus = document.activeElement;
    const drawer = $("[data-drawer]");
    const body = $("[data-drawer-body]");
    body.replaceChildren();
    if (mode === "saved") {
      $("[data-drawer-eyebrow]").textContent = "В записную книжку";
      $("[data-drawer-title]").textContent = "Сохранённые";
      if (!state.favorites.length) {
        const empty = make("div", "drawer-empty");
        empty.append(make("h3", "", "Пока ни одной закладки"), make("p", "", "Сохраняйте места из каталога — они останутся на этом устройстве."));
        body.append(empty);
      } else {
        state.favorites.forEach(id => {
          const card = cardById.get(id);
          if (!card) return;
          const row = make("article", "saved-row");
          const copy = make("div");
          copy.append(make("h3", "", card.title), make("p", "", card.fields["адрес"] || card.area));
          row.append(copy);
          const remove = make("button", "mini-button", "×");
          remove.type = "button"; remove.setAttribute("aria-label", `Удалить: ${card.title}`);
          remove.addEventListener("click", () => { toggleFavorite(id); openDrawer("saved"); renderCards(); });
          row.append(remove);
          const tools = make("div", "saved-tools");
          const detail = make("button", "button button-secondary", "Подробнее");
          detail.type = "button"; detail.addEventListener("click", () => { closeDrawer(false); openDetail(id); });
          const day = make("button", "button button-primary", state.day.includes(id) ? "В нашем дне" : "Добавить в день");
          day.type = "button"; day.disabled = state.day.includes(id); day.addEventListener("click", () => { addToDay(id); openDrawer("saved"); });
          tools.append(detail, day); row.append(tools); body.append(row);
        });
      }
    } else {
      $("[data-drawer-eyebrow]").textContent = "Накануне прогулки";
      $("[data-drawer-title]").textContent = "Перед выходом";
      body.append(make("p", "drawer-note", "Это не проверка в реальном времени. Откройте официальные ссылки карточек и уточните праздничные часы, билеты, бронь и наличие опоры на выбранном сеансе."));
      const checks = SITE_DATA.cards.filter(card => card.statuses.includes("Уточнить перед выходом") || card.jan1);
      checks.forEach(card => {
        const item = make("article", "check-card");
        item.append(make("h3", "", card.title), make("p", "", short(card.fields["1 января"] || card.fields["важно"] || card.fields["когда"] || card.description, 210)));
        const button = make("button", "text-button", "Открыть карточку");
        button.type = "button"; button.addEventListener("click", () => { closeDrawer(false); openDetail(card.id); });
        item.append(button); body.append(item);
      });
    }
    drawer.classList.add("is-open");
    drawer.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    $("[data-close-drawer]", $(".drawer-panel")).focus();
  }

  function closeDrawer(restore = true) {
    const drawer = $("[data-drawer]");
    drawer.classList.remove("is-open");
    drawer.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    if (restore && lastFocus) lastFocus.focus();
  }

  function clearFilters() {
    $("[data-search]").value = "";
    $("[data-area-filter]").value = "";
    $("[data-budget-filter]").value = "";
    $("[data-jan-filter]").checked = false;
    renderCards(true);
  }

  function exportState() {
    const payload = {version:2, exportedAt:new Date().toISOString(), favorites:state.favorites, ...routeState(), memory:state.memory};
    const blob = new Blob([JSON.stringify(payload, null, 2)], {type:"application/json"});
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = "peterburg-dlya-dvoih.json";
    document.body.append(anchor); anchor.click(); anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function importState(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const payload = JSON.parse(String(reader.result));
        if (!payload || !Array.isArray(payload.favorites) || !Array.isArray(payload.day)) throw new Error("schema");
        if (!payload.favorites.every(id => typeof id === "string") || !payload.day.every(id => typeof id === "string")) throw new Error("schema");
        state.favorites = [...new Set(payload.favorites.filter(id => validIds.has(id)))];
        restoreRoutes(payload);
        if (payload.memory && typeof payload.memory.a === "string" && typeof payload.memory.b === "string") state.memory = {a:payload.memory.a.slice(0,500), b:payload.memory.b.slice(0,500)};
        saveState(); hydratePersonalState(); renderCards(); renderPlanner(); renderDay();
        toast("Подборка восстановлена из JSON");
      } catch (error) {
        toast("Не удалось импортировать: файл повреждён или имеет неверный формат");
      }
    };
    reader.onerror = () => toast("Не удалось прочитать файл");
    reader.readAsText(file, "utf-8");
  }

  function hydratePersonalState() {
    updateCounts();
    $("[data-memory-a]").value = state.memory.a;
    $("[data-memory-b]").value = state.memory.b;
  }

  function initSnow() {
    const snow = $("[data-toast]") && $("#hero-snow");
    if (!snow) return;
    const fragment = document.createDocumentFragment();
    for (let i = 0; i < 34; i += 1) {
      const flake = make("span", "snowflake");
      flake.style.left = `${Math.random() * 100}%`;
      flake.style.animationDuration = `${7 + Math.random() * 9}s`;
      flake.style.animationDelay = `${-Math.random() * 13}s`;
      flake.style.setProperty("--drift", `${-45 + Math.random() * 90}px`);
      const size = 2 + Math.random() * 5;
      flake.style.width = `${size}px`; flake.style.height = `${size}px`;
      fragment.append(flake);
    }
    snow.append(fragment);
    const hero = $(".hero");
    const observer = new IntersectionObserver(entries => hero.classList.toggle("is-active", entries[0].isIntersecting), {threshold:.05});
    observer.observe(hero);
  }

  function initWinterParticles() {
    const layer = $("[data-winter-particles]");
    if (!layer || layer.children.length) return;
    const fragment = document.createDocumentFragment();
    for (let i = 0; i < 28; i += 1) {
      const particle = make("i");
      particle.style.left = `${3 + Math.random() * 94}%`;
      particle.style.top = `${Math.random() * 96}%`;
      particle.style.setProperty("--float-time", `${5 + Math.random() * 7}s`);
      particle.style.animationDelay = `${-Math.random() * 6}s`;
      fragment.append(particle);
    }
    layer.append(fragment);
  }

  function initParallax() {
    const postcard = $("#hero-postcard");
    if (!matchMedia("(hover:hover) and (pointer:fine)").matches) return;
    const hero = $(".hero");
    hero.addEventListener("pointermove", event => {
      if (state.motionOff) return;
      const rect = hero.getBoundingClientRect();
      const x = ((event.clientX - rect.left) / rect.width - .5) * 7;
      const y = ((event.clientY - rect.top) / rect.height - .5) * 7;
      postcard.style.transform = `translate3d(${x}px,${y}px,0) rotate(1.2deg)`;
    });
    hero.addEventListener("pointerleave", () => postcard.style.transform = "rotate(1.2deg)");
  }

  function bindEvents() {
    $(".finder").before($("[data-day-workshop]"));
    $("[data-search]").addEventListener("input", () => renderCards());
    $("[data-area-filter]").addEventListener("change", () => renderCards(true));
    $("[data-budget-filter]").addEventListener("change", () => renderCards(true));
    $("[data-jan-filter]").addEventListener("change", () => renderCards(true));
    $$('[data-clear-filters]').forEach(button => button.addEventListener("click", clearFilters));
    $$('[data-open-saved]').forEach(button => button.addEventListener("click", () => openDrawer("saved")));
    $("[data-open-checks]").addEventListener("click", () => openDrawer("checks"));
    $$('[data-close-drawer]').forEach(button => button.addEventListener("click", () => closeDrawer()));
    $("[data-close-detail]").addEventListener("click", closeDetail);
    $("[data-detail-dialog]").addEventListener("click", event => { if (event.target === event.currentTarget) closeDetail(); });
    $("[data-detail-dialog]").addEventListener("close", () => { if (lastFocus) lastFocus.focus(); });
    $("[data-copy-day]").addEventListener("click", copyDay);
    $("[data-print]").addEventListener("click", () => window.print());
    $("[data-clear-day]").addEventListener("click", () => { if (!state.day.length || confirm("Очистить собранный день?")) {state.day=[]; saveState(); renderDay();} });
    $("[data-plan-date]").addEventListener("change", event => {
      const date = event.target.value;
      if (date && !tripDays.includes(date)) return;
      const previous = state.planDate;
      routeState();
      const firstDatedPlan = !previous && date && !tripDays.some(day => Object.hasOwn(state.routes, day));
      state.planDate = date;
      state.day = state.routes[date] ?? (firstDatedPlan ? [...state.day] : []);
      if (firstDatedPlan) state.day = orderedStops(state.day, date);
      saveState();
      renderPlanner();
      renderDay();
    });
    $("[data-plan-mood]").addEventListener("change", event => {
      if (!Object.hasOwn(moods, event.target.value)) return;
      state.planMood = event.target.value;
      saveState();
      renderPlanner();
    });
    $("[data-plan-search]").addEventListener("input", renderPlanner);
    $("[data-sort-day]").addEventListener("click", () => {
      state.day = orderedStops(state.day, state.planDate);
      saveState();
      renderDay();
      toast("Точки сгруппированы по районам");
    });
    $("[data-go-coffee]").addEventListener("click", () => activateCategory("coffee", true, true));
    $("[data-motion-toggle]").addEventListener("click", () => setMotion(!state.motionOff));
    $("[data-export]").addEventListener("click", exportState);
    $("[data-import]").addEventListener("change", event => { if (event.target.files[0]) importState(event.target.files[0]); event.target.value = ""; });
    $("[data-toggle-memory]").addEventListener("click", event => {
      const expanded = event.currentTarget.getAttribute("aria-expanded") === "true";
      event.currentTarget.setAttribute("aria-expanded", String(!expanded));
      $("[data-memory-fields]").hidden = expanded;
      if (!expanded) $("[data-memory-a]").focus();
    });
    $("[data-memory-a]").addEventListener("input", event => { state.memory.a = event.target.value; saveState(); });
    $("[data-memory-b]").addEventListener("input", event => { state.memory.b = event.target.value; saveState(); });
    $("[data-start]").addEventListener("click", event => { event.preventDefault(); activateCategory("temples", true, true); });
    $("[data-open-planner]").addEventListener("click", event => {
      event.preventDefault();
      activateCategory("day", true, false);
      scrollToSection($("[data-day-workshop]"));
    });
    $("[data-plan-jump]").addEventListener("click", () => {
      const route = $("#day-route");
      route.focus({preventScroll:true});
      scrollToSection(route);
    });
    window.addEventListener("popstate", () => activateCategory(location.hash.slice(1), false, false));
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && $("[data-drawer]").classList.contains("is-open")) closeDrawer();
    });
    document.addEventListener("visibilitychange", () => document.body.classList.toggle("page-hidden", document.hidden));
  }

  function observeMotionScenes() {
    if (!("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(entries => {
      entries.forEach(({target, isIntersecting}) => target.classList.toggle("motion-in-view", isIntersecting));
    }, {threshold: 0.1});
    $$("[data-motion-scene]").forEach(scene => observer.observe(scene));
  }

  loadState();
  buildNavigation();
  bindEvents();
  hydratePersonalState();
  renderDay();
  setMotion(state.motionOff);
  initSnow();
  initWinterParticles();
  initParallax();
  observeMotionScenes();
  const initial = categoryById.has(location.hash.slice(1)) ? location.hash.slice(1) : "temples";
  activateCategory(initial, false, false);
  if (!storageAvailable) setTimeout(() => toast("Локальное сохранение недоступно — используйте экспорт JSON"), 800);
})();

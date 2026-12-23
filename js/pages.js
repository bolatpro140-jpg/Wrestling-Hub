import {
  createElement, promotionLabel, statusNames, categoryNames, formatDate, brandsLabel, brandKey,
  readStoredIds, readStoredValue, writeStoredValue, showToast, membershipState
} from "./utils.js";
import {
  findWrestler, replaceList, createBadge, createAvatar, createWrestlerLink, createSourceLink, wrestlerBadges,
  createWrestlerCard, createPhoto, createChampionshipCard, createEventCard, createFactionCard, createVideoCard, createNewsCard,
  eventPhase, eventDateLabel, phaseLabels, createPhaseBadge, createMatchItem, noMatchesText
} from "./components.js";
import { createFavoriteButton, isFavorite, listFavoriteIds, clearFavorites, setKnownWrestlers } from "./favorites.js";

const recentStorageKey = "wrestlingHubRecentlyViewed";
const viewStorageKey = "wrestlingHubCatalogView";
const $ = (id) => document.getElementById(id);

/* ---------- общие помощники ---------- */

function createChipGroup(container, options, current, onChange) {
  if (!container) return;
  container.replaceChildren();
  options.forEach(({ value, label, count }) => {
    const chip = createElement("button", count === undefined ? label : `${label} · ${count}`, "chip");
    chip.type = "button";
    chip.setAttribute("aria-pressed", String(value === current));
    chip.addEventListener("click", () => {
      container.querySelectorAll(".chip").forEach((other) => other.setAttribute("aria-pressed", String(other === chip)));
      onChange(value);
    });
    container.append(chip);
  });
}

function setMeta(title, description) {
  document.title = `${title} — Wrestling Hub`;
  if (description) document.querySelector('meta[name="description"]')?.setAttribute("content", description);
}

function updateUrl(params) {
  const query = params.toString();
  history.replaceState(null, "", `${location.pathname}${query ? `?${query}` : ""}${location.hash}`);
}

export function renderSourceStatus(sourceStatus, warnings = []) {
  const main = document.querySelector("main");
  if (!main || !sourceStatus) return;

  const notice = createElement("details", undefined, "source-status");
  const summary = createElement("summary");
  summary.append(
    createElement("strong", sourceStatus.status === "partial" ? "Данные загружены частично" : "Актуальные данные не подтверждены"),
    createElement("span", ` · проверка: ${formatDate(sourceStatus.checkedAt)}`, "muted")
  );
  const content = createElement("div", undefined, "source-status__content");
  content.append(createElement("p", sourceStatus.message));
  if (warnings.length) {
    content.append(createElement("p", `Пропущено записей без источника или с ошибкой: ${warnings.length} (подробности в консоли браузера).`, "muted"));
  }
  const sourceList = createElement("ul", undefined, "source-status__list");
  sourceStatus.sources.forEach((source) => {
    const item = createElement("li");
    const link = createElement("a", source.label);
    link.href = source.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    item.append(link);
    sourceList.append(item);
  });
  content.append(sourceList);
  notice.append(summary, content);
  main.prepend(notice);
}

/* ---------- главная ---------- */

function renderHomeStats(data) {
  const stats = $("home-stats");
  if (!stats) return;
  const promotions = new Set(data.wrestlers.map((wrestler) => wrestler.promotion));
  const activeTitles = data.championships.filter((title) => title.status === "active").length;
  stats.replaceChildren();
  [
    [data.wrestlers.length, "рестлеров в базе"],
    [activeTitles, "действующих титулов"],
    [promotions.size, promotions.size === 1 ? "промоушен" : "промоушена"],
    [data.sourceStatus.checkedAt ? data.sourceStatus.checkedAt.split("-").reverse().join(".") : "—", "последняя проверка"]
  ].forEach(([value, label]) => {
    const item = createElement("div", undefined, "stat");
    item.append(createElement("dt", label, "stat__label"), createElement("dd", String(value), "stat__value"));
    stats.append(item);
  });
}

export function renderFavorites(data) {
  const list = $("favorite-wrestlers");
  if (!list) return;
  const favorites = listFavoriteIds().map((id) => findWrestler(data, id)).filter(Boolean);
  const hadFocus = list.contains(document.activeElement);
  const fullPage = Boolean($("favorites-count"));
  replaceList(list, favorites, (wrestler) => createWrestlerCard(wrestler, data, { detailed: fullPage }),
    { title: "В избранном пока пусто", text: "Нажмите ♡ на карточке или «Add to Favorites» в профиле.", action: { label: "Открыть каталог", href: "wrestlers.html" } });
  if (!fullPage) return;
  $("favorites-count").textContent = `Рестлеров в избранном: ${favorites.length}`;
  $("favorites-clear").hidden = favorites.length === 0;
  // После удаления карточки фокус клавиатуры не должен теряться.
  if (hadFocus) (list.querySelector(".favorite-toggle, a") ?? $("main-content")).focus();
}

function initializeFavoritesPage() {
  const button = $("favorites-clear");
  if (!button) return;
  // Подтверждение в два нажатия вместо системного confirm().
  let timer;
  const reset = () => { clearTimeout(timer); button.dataset.confirm = ""; button.textContent = "Очистить избранное"; };
  button.addEventListener("click", () => {
    if (button.dataset.confirm !== "yes") {
      button.dataset.confirm = "yes";
      button.textContent = "Нажмите ещё раз, чтобы удалить всё";
      timer = setTimeout(reset, 4000);
      return;
    }
    reset();
    clearFavorites();
  });
}

const recentLimit = 10;

function readRecent() {
  return [...new Set(readStoredIds(recentStorageKey))].slice(0, recentLimit);
}

export function addRecentlyViewed(wrestlerId) {
  const recent = [wrestlerId, ...readRecent().filter((id) => id !== wrestlerId)];
  writeStoredValue(recentStorageKey, JSON.stringify(recent.slice(0, recentLimit)));
}

export function renderRecentlyViewed(data, excludeId) {
  const list = $("recent-wrestlers");
  if (!list) return;
  const shown = readRecent().filter((id) => id !== excludeId).map((id) => findWrestler(data, id)).filter(Boolean);
  replaceList(list, shown, (wrestler) => createWrestlerCard(wrestler, data),
    { title: "Здесь появятся просмотренные профили", text: "Откройте профиль любого рестлера. Сохраняются последние 10." });

  let clear = $("recent-clear");
  if (!clear) {
    clear = createElement("button", "Очистить историю", "button button--ghost recent-clear");
    clear.id = "recent-clear";
    clear.type = "button";
    clear.addEventListener("click", () => {
      if (!writeStoredValue(recentStorageKey, "[]")) return showToast("Браузер не дал очистить историю", "error");
      renderRecentlyViewed(data, excludeId);
      showToast("История просмотров очищена");
      // Кнопка скрывается, поэтому фокус переносим на раздел.
      list.tabIndex = -1;
      list.focus();
    });
    list.after(clear);
  }
  clear.hidden = shown.length === 0;
}

// Список остаётся актуальным при возврате кнопкой «Назад» и изменениях из другой вкладки.
function watchRecentlyViewed(data) {
  if (!$("recent-wrestlers")) return;
  const currentId = $("wrestler-profile") ? new URLSearchParams(location.search).get("id") : null;
  window.addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    if (findWrestler(data, currentId)) addRecentlyViewed(currentId);
    renderRecentlyViewed(data, currentId ?? undefined);
  });
  window.addEventListener("storage", (event) => {
    if (event.key === recentStorageKey || event.key === null) renderRecentlyViewed(data, currentId ?? undefined);
  });
}

function newsSorted(data) {
  return [...data.news].sort((first, second) => second.publishedAt.localeCompare(first.publishedAt));
}

function renderHome(data) {
  if (!$("home-stats")) return;
  renderHomeStats(data);

  const activeTitles = data.championships.filter((championship) => championship.status === "active");
  replaceList($("current-champions"), activeTitles.slice(0, 6), (championship) => createChampionshipCard(championship, data), "Текущих чемпионов пока нет");

  // «Популярность» в данных не измеряется: приоритет у записей с редакционным флагом featured,
  // иначе показываем рестлеров с действующими титулами. Критерий указан в подзаголовке блока.
  const titleCount = (wrestler) => data.index.activeTitlesByWrestler.get(wrestler.id)?.length ?? 0;
  const featured = data.wrestlers.filter((wrestler) => wrestler.featured);
  const popular = (featured.length ? featured : [...data.wrestlers].sort((first, second) =>
    titleCount(second) - titleCount(first) || first.name.localeCompare(second.name, "ru"))).slice(0, 6);
  const note = $("popular-note");
  if (note) note.textContent = featured.length ? "Выбор редакции." : "Подборка: рестлеры с действующими титулами.";
  replaceList($("home-wrestlers"), popular, (wrestler) => createWrestlerCard(wrestler, data, { detailed: true }), "Каталог пока пуст");

  const upcoming = data.events.filter((event) => eventPhase(event) === "upcoming")
    .sort((first, second) => first.startsAt.localeCompare(second.startsAt)).slice(0, 3);
  replaceList($("upcoming-events"), upcoming, (event) => createEventCard(event), {
    title: "Предстоящих событий пока нет",
    text: "Событие появится после проверки на официальной странице расписания.",
    action: { label: "Все события", href: "events.html" }
  });

  replaceList($("home-news"), newsSorted(data).slice(0, 3), (item) => createNewsCard(item, data), {
    title: "Новостей пока нет", text: "Публикуются только записи со ссылкой на источник."
  });
  replaceList($("recent-videos"), data.videos.slice(0, 3), createVideoCard, "Официальные видеоленты пока не добавлены");
  renderCategories(data);
  renderRecentlyViewed(data);
}

function renderCategories(data) {
  const list = $("home-categories");
  if (!list) return;
  const categories = [
    ["wrestlers.html", "Рестлеры", "Каталог, профили и сравнение", data.wrestlers.length],
    ["championships.html", "Чемпионаты", "Титулы и действующие чемпионы", data.championships.length],
    ["factions.html", "Группировки", "Составы текущих и бывших групп", data.factions.length],
    ["events.html", "События", "Расписание и результаты", data.events.length],
    ["news.html", "Новости", "Сводки со ссылкой на источник", data.news.length]
  ];
  list.replaceChildren(...categories.map(([href, title, text, count]) => {
    const item = createElement("li", undefined, "category-card");
    const heading = createElement("h3");
    const link = createElement("a", title);
    link.href = href;
    heading.append(link);
    item.append(heading, createElement("p", text, "muted"), createBadge(count ? `Записей: ${count}` : "Скоро", count ? "ok" : "muted"));
    return item;
  }));
}

/* ---------- каталог рестлеров ---------- */

function renderWrestlerCatalog(data) {
  const list = $("wrestler-list");
  const form = document.querySelector(".wrestlers-page__filters");
  if (!list || !form) return;

  const search = $("wrestler-search");
  const promotionFilter = $("promotion-filter");
  const brandFilter = $("brand-filter");
  const statusFilter = $("status-filter");
  const sortSelect = $("wrestler-sort");
  const favoritesOnly = $("favorites-only");
  const resultCount = $("wrestler-results-count");
  const showMoreButton = $("wrestler-show-more");
  const activeFilters = $("active-filters");
  const panel = $("filters-panel");

  const pageSize = 12;
  let visibleCount = pageSize;
  const statusOrder = Object.keys(statusNames);
  const reignCount = (id) => data.index.reignCountByWrestler.get(id) ?? 0;
  const byName = (first, second) => first.name.localeCompare(second.name, "ru");
  const sorters = {
    name: byName,
    brand: (first, second) => (first.brands?.[0] ?? "").localeCompare(second.brands?.[0] ?? "", "ru") || byName(first, second),
    titles: (first, second) => reignCount(second.id) - reignCount(first.id) || byName(first, second),
    status: (first, second) => statusOrder.indexOf(first.status) - statusOrder.indexOf(second.status) || byName(first, second)
  };

  // На широком экране панель фильтров всегда раскрыта, на телефоне сворачивается.
  const wide = window.matchMedia("(min-width: 768px)");
  const syncPanel = () => { if (wide.matches && panel) panel.open = true; };
  syncPanel();
  wide.addEventListener("change", syncPanel);

  const promotions = [...new Set(data.wrestlers.map((wrestler) => wrestler.promotion))]
    .sort((first, second) => promotionLabel(first).localeCompare(promotionLabel(second), "ru"));
  promotionFilter.replaceChildren(new Option("Все промоушены", ""));
  promotions.forEach((promotion) => promotionFilter.add(new Option(promotionLabel(promotion), promotion)));

  function updateBrandOptions() {
    const previousBrand = brandFilter.value;
    const brands = [...new Set(data.wrestlers
      .filter((wrestler) => !promotionFilter.value || wrestler.promotion === promotionFilter.value)
      .flatMap((wrestler) => wrestler.brands ?? []))].sort((first, second) => first.localeCompare(second, "ru"));
    brandFilter.replaceChildren(new Option("Все бренды", ""));
    brands.forEach((brand) => brandFilter.add(new Option(brand, brand)));
    brandFilter.value = brands.includes(previousBrand) ? previousBrand : "";
  }

  // Начальное состояние берём из URL — отфильтрованный каталог можно отправить ссылкой.
  const initial = new URLSearchParams(location.search);
  search.value = initial.get("q") ?? "";
  if (promotions.includes(initial.get("promotion"))) promotionFilter.value = initial.get("promotion");
  updateBrandOptions();
  brandFilter.value = [...brandFilter.options].some((option) => option.value === initial.get("brand")) ? initial.get("brand") : "";
  if (statusNames[initial.get("status")]) statusFilter.value = initial.get("status");
  if (sorters[initial.get("sort")]) sortSelect.value = initial.get("sort");
  favoritesOnly.checked = initial.get("favorites") === "1";

  function describeFilters() {
    return [
      [search.value.trim() && `Поиск: ${search.value.trim()}`, () => { search.value = ""; }],
      [promotionFilter.value && `Промоушен: ${promotionLabel(promotionFilter.value)}`, () => { promotionFilter.value = ""; updateBrandOptions(); }],
      [brandFilter.value && `Бренд: ${brandFilter.value}`, () => { brandFilter.value = ""; }],
      [statusFilter.value && statusNames[statusFilter.value], () => { statusFilter.value = ""; }],
      [favoritesOnly.checked && "Только избранные", () => { favoritesOnly.checked = false; }]
    ].filter(([label]) => label);
  }

  function renderResults() {
    const query = search.value.trim().toLocaleLowerCase("ru");
    const filtered = data.wrestlers
      .filter((wrestler) => `${wrestler.name} ${wrestler.realName ?? ""}`.toLocaleLowerCase("ru").includes(query))
      .filter((wrestler) => !promotionFilter.value || wrestler.promotion === promotionFilter.value)
      .filter((wrestler) => !brandFilter.value || (wrestler.brands ?? []).includes(brandFilter.value))
      .filter((wrestler) => !statusFilter.value || wrestler.status === statusFilter.value)
      .filter((wrestler) => !favoritesOnly.checked || isFavorite(wrestler.id))
      .sort(sorters[sortSelect.value] ?? sorters.name);
    const visible = filtered.slice(0, visibleCount);

    const noFavorites = favoritesOnly.checked && listFavoriteIds().length === 0;
    const clearAction = { label: "Очистить фильтры", onClick: () => form.reset() };
    replaceList(list, visible, (wrestler) => createWrestlerCard(wrestler, data, { detailed: true }), noFavorites
      ? { title: "В избранном пока пусто", text: "Добавьте рестлера кнопкой ♡ на карточке.", action: clearAction }
      : { title: "По вашему запросу рестлеры не найдены", text: "Измените запрос или уберите часть фильтров: они работают вместе.", action: clearAction });
    resultCount.textContent = `Показано: ${visible.length} из ${filtered.length}`;
    showMoreButton.hidden = filtered.length <= visible.length;

    activeFilters.replaceChildren();
    describeFilters().forEach(([label, clear]) => {
      const chip = createElement("button", `${label} ✕`, "chip chip--active");
      chip.type = "button";
      chip.setAttribute("aria-label", `Убрать фильтр: ${label}`);
      chip.addEventListener("click", () => { clear(); applyFilters(); });
      activeFilters.append(chip);
    });

    const params = new URLSearchParams();
    if (search.value.trim()) params.set("q", search.value.trim());
    if (promotionFilter.value) params.set("promotion", promotionFilter.value);
    if (brandFilter.value) params.set("brand", brandFilter.value);
    if (statusFilter.value) params.set("status", statusFilter.value);
    if (sortSelect.value !== "name") params.set("sort", sortSelect.value);
    if (favoritesOnly.checked) params.set("favorites", "1");
    updateUrl(params);
  }

  function applyFilters() {
    visibleCount = pageSize;
    renderResults();
  }

  const gridButton = $("view-grid");
  const listButton = $("view-list");
  function setView(view) {
    list.classList.toggle("wrestler-list--rows", view === "list");
    gridButton?.setAttribute("aria-pressed", String(view !== "list"));
    listButton?.setAttribute("aria-pressed", String(view === "list"));
    writeStoredValue(viewStorageKey, view);
  }
  gridButton?.addEventListener("click", () => setView("grid"));
  listButton?.addEventListener("click", () => setView("list"));
  setView(readStoredValue(viewStorageKey, "grid") === "list" ? "list" : "grid");

  renderResults();
  search.addEventListener("input", applyFilters);
  [brandFilter, statusFilter, sortSelect, favoritesOnly].forEach((control) => control.addEventListener("change", applyFilters));
  promotionFilter.addEventListener("change", () => { updateBrandOptions(); applyFilters(); });
  showMoreButton.addEventListener("click", () => { visibleCount += pageSize; renderResults(); });
  document.addEventListener("favorites-changed", () => { if (favoritesOnly.checked) renderResults(); });
  form.addEventListener("submit", (event) => event.preventDefault());
  form.addEventListener("reset", () => requestAnimationFrame(() => { updateBrandOptions(); applyFilters(); }));
  renderRecentlyViewed(data);
}

/* ---------- профиль рестлера ---------- */

function renderWrestlerProfile(data) {
  const profile = $("wrestler-profile");
  if (!profile) return;

  const wrestler = findWrestler(data, new URLSearchParams(location.search).get("id"));
  profile.replaceChildren();
  profile.removeAttribute("aria-busy");

  if (!wrestler) {
    const missing = createElement("div", undefined, "state-card");
    missing.append(
      createElement("h1", "Рестлер не найден"),
      createElement("p", "Проверьте ссылку или найдите рестлера в каталоге.", "muted")
    );
    const back = createElement("a", "Открыть каталог", "button");
    back.href = "wrestlers.html";
    missing.append(back);
    profile.append(missing);
    document.querySelectorAll(".wrestler-page__section").forEach((section) => { section.hidden = true; });
    return;
  }

  setMeta(wrestler.name, `Профиль рестлера ${wrestler.name}: бренд, достижения, титулы и группировки.`);
  profile.dataset.brand = brandKey(wrestler.brands?.[0]);

  const factionHistory = data.factions.flatMap((faction) => faction.memberships
    .filter((membership) => membership.wrestlerId === wrestler.id).map((membership) => ({ faction, membership })));
  const currentFactions = factionHistory.filter(({ membership }) => membershipState(membership) === "current");
  const titles = data.index.activeTitlesByWrestler.get(wrestler.id) ?? [];
  const titleLink = (championship) => {
    const link = createElement("a", championship.name);
    link.href = `championships.html#title-${encodeURIComponent(championship.id)}`;
    return link;
  };
  const factionLink = (faction) => {
    const link = createElement("a", faction.name);
    link.href = `factions.html#faction-${encodeURIComponent(faction.id)}`;
    return link;
  };

  const hero = createElement("header", undefined, "profile-hero");
  const figure = createElement("figure", undefined, "profile-figure");
  const photo = createPhoto(wrestler, "avatar profile-photo");
  const hasPhoto = photo.tagName === "IMG";
  figure.append(photo, createElement("figcaption", hasPhoto ? wrestler.imageCredit ?? "" : "Лицензированного фото пока нет", "muted"));
  const heroBody = createElement("div", undefined, "profile-hero__body");
  heroBody.append(createElement("h1", wrestler.name));
  if (wrestler.realName) heroBody.append(createElement("p", wrestler.realName, "profile-hero__real"));
  heroBody.append(wrestlerBadges(wrestler, { withStatus: true }));

  const actions = createElement("div", undefined, "profile-hero__actions");
  const compareLink = createElement("a", "Compare", "button button--ghost");
  compareLink.href = `compare.html?a=${encodeURIComponent(wrestler.id)}`;
  const share = createElement("button", "Скопировать ссылку", "button button--ghost");
  share.type = "button";
  share.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      showToast("Ссылка скопирована");
    } catch {
      showToast("Не удалось скопировать ссылку", "error");
    }
  });
  actions.append(createFavoriteButton(wrestler, "text"), compareLink, share);
  heroBody.append(actions);
  hero.append(figure, heroBody);
  profile.append(hero);

  // Неизвестное значение всегда выводится как приглушённое «Нет данных», а не как факт.
  const facts = createElement("dl", undefined, "profile-facts");
  const factionNodes = currentFactions.flatMap(({ faction }, index) => (index ? [", ", factionLink(faction)] : [factionLink(faction)]));
  [
    ["Настоящее имя", wrestler.realName],
    ["Промоушен", promotionLabel(wrestler.promotion)],
    ["Бренд", wrestler.brands?.join(", ")],
    ["Статус", wrestler.status && wrestler.status !== "unknown" ? statusNames[wrestler.status] : null],
    ["Дата дебюта", wrestler.debutDate ? formatDate(wrestler.debutDate) : null],
    ["Группировка", factionNodes.length ? factionNodes : null],
    ["Дата рождения", wrestler.birthDate ? formatDate(wrestler.birthDate) : null],
    ["Рост", wrestler.heightImperial],
    ["Вес", wrestler.weightLbs ? `${wrestler.weightLbs} lbs` : null],
    ["Родной город", wrestler.hometown],
    ["Фирменный приём", wrestler.signatureMove]
  ].forEach(([label, value]) => {
    const fact = createElement("div", undefined, "profile-facts__item");
    const description = createElement("dd", undefined, value ? "" : "muted");
    description.append(...(Array.isArray(value) ? value : [value || "Нет данных"]));
    fact.append(createElement("dt", label), description);
    facts.append(fact);
  });

  profile.append(createElement("h2", "Краткая биография"), createElement("p", wrestler.bio || "Нет данных", wrestler.bio ? "profile-bio" : "muted"));
  profile.append(createElement("h2", "Информация"), facts);

  profile.append(createElement("h2", "Чемпионства сейчас"));
  if (titles.length) {
    const strip = createElement("ul", undefined, "title-strip");
    titles.forEach(({ championship }) => {
      const item = createElement("li");
      item.append(titleLink(championship));
      strip.append(item);
    });
    profile.append(strip);
  } else {
    profile.append(createElement("p", "Действующих титулов в базе нет", "muted"));
  }

  profile.append(createElement("h2", "Карьерные достижения"));
  if (wrestler.careerHighlights?.length) {
    const highlights = createElement("ul", undefined, "profile-highlights");
    wrestler.careerHighlights.forEach((text) => highlights.append(createElement("li", text)));
    profile.append(highlights);
  } else {
    profile.append(createElement("p", "Нет данных", "muted"));
  }

  const footer = createElement("p", `Проверено: ${formatDate(wrestler.verifiedAt)} · `, "profile-verified");
  const sourceLink = createSourceLink(wrestler);
  if (sourceLink) footer.append(sourceLink);
  profile.append(footer);

  addRecentlyViewed(wrestler.id);
  renderRecentlyViewed(data, wrestler.id);

  const titleHistory = data.championships.flatMap((championship) => championship.reigns
    .filter((reign) => reign.championIds.includes(wrestler.id)).map((reign) => ({ championship, reign })));
  replaceList($("wrestler-championships"), titleHistory, ({ championship, reign }) => {
    const item = createElement("li", undefined, "timeline-item");
    const link = createElement("a", championship.name);
    link.href = `championships.html#title-${encodeURIComponent(championship.id)}`;
    const heading = createElement("h3");
    heading.append(link);
    const current = reign.endedAt == null;
    const period = current
      ? `Действующий чемпион · дата завоевания: ${formatDate(reign.startedAt)}`
      : `${formatDate(reign.startedAt)} – ${formatDate(reign.endedAt)}`;
    item.append(heading, createElement("p", period, "muted"));
    if (current) item.prepend(createBadge("Чемпион", "ok"));
    return item;
  }, "Титульных периодов в базе пока нет");

  replaceList($("wrestler-factions"), factionHistory, ({ faction, membership }) => {
    const item = createElement("li", undefined, "timeline-item");
    const link = createElement("a", faction.name);
    link.href = `factions.html#faction-${encodeURIComponent(faction.id)}`;
    const heading = createElement("h3");
    heading.append(link);
    const role = membership.role ? `${membership.role} · ` : "";
    const state = {
      current: "состоит сейчас",
      former: membership.leftAt ? `покинул ${formatDate(membership.leftAt)}` : "бывший участник",
      unknown: "текущее участие не подтверждено"
    }[membershipState(membership)];
    item.append(heading, createElement("p", `${role}${state}`, "muted"));
    return item;
  }, "Группировки в базе пока не указаны");

  const appearances = data.events
    .map((event) => ({ event, matches: event.matches.filter((match) => match.participantIds.includes(wrestler.id)) }))
    .filter((entry) => entry.matches.length)
    .sort((first, second) => second.event.startsAt.localeCompare(first.event.startsAt))
    .slice(0, 5);
  replaceList($("wrestler-events"), appearances, ({ event, matches }) => {
    const item = createElement("li", undefined, "timeline-item");
    const link = createElement("a", event.name);
    link.href = `event.html?id=${encodeURIComponent(event.id)}`;
    const heading = createElement("h3");
    heading.append(link);
    item.append(heading, createElement("p", eventDateLabel(event), "muted"));
    matches.forEach((match) => {
      const opponents = match.participantIds.filter((id) => id !== wrestler.id)
        .map((id) => findWrestler(data, id)?.name).filter(Boolean).join(", ");
      let outcome;
      if (event.status === "cancelled") outcome = "событие отменено";
      else if (event.status === "upcoming") outcome = match.confirmationStatus === "rumor" ? "слух, не подтверждено" : "матч подтверждён";
      else if (match.winnerIds.length) outcome = match.winnerIds.includes(wrestler.id) ? "победа" : "поражение";
      else outcome = match.result || "результат: нет данных";
      item.append(createElement("p", `${opponents ? `против: ${opponents} · ` : ""}${outcome}`));
    });
    return item;
  }, "Событий с участием этого рестлера в базе пока нет");

  const sameBrand = data.wrestlers.filter((other) => other.id !== wrestler.id && other.promotion === wrestler.promotion
    && wrestler.brands?.some((brand) => other.brands?.includes(brand))).slice(0, 4);
  replaceList($("wrestler-related"), sameBrand, (other) => createWrestlerCard(other, data), "Других рестлеров этого бренда в базе пока нет");
}

/* ---------- титулы ---------- */

function renderChampionships(data) {
  const currentList = $("current-title-list");
  if (!currentList) return;

  const active = data.championships.filter((championship) => championship.status === "active");
  const promotions = [...new Set(active.map((championship) => championship.promotion))];
  const requested = new URLSearchParams(location.search).get("promotion");
  let promotion = promotions.includes(requested) ? requested : "";
  let category = categoryNames[location.hash.slice(1)] ? location.hash.slice(1) : "";
  const byPromotion = () => (promotion ? active.filter((item) => item.promotion === promotion) : active);

  function renderCurrent() {
    const shown = byPromotion().filter((item) => !category || item.category === category);
    replaceList(currentList, shown, (item) => createChampionshipCard(item, data, { detailed: true }), "Активных титулов пока нет");
  }

  function renderCategoryChips() {
    const available = byPromotion();
    const categories = [...new Set(available.map((item) => item.category).filter(Boolean))];
    if (!categories.includes(category)) category = "";
    createChipGroup($("title-filters"), [
      { value: "", label: "Все типы", count: available.length },
      ...categories.map((value) => ({ value, label: categoryNames[value] ?? value, count: available.filter((item) => item.category === value).length }))
    ], category, (value) => { category = value; renderCurrent(); });
  }

  createChipGroup($("title-promotion-filters"), [
    { value: "", label: "Все промоушены", count: active.length },
    ...promotions.map((value) => ({ value, label: promotionLabel(value), count: active.filter((item) => item.promotion === value).length }))
  ], promotion, (value) => {
    promotion = value;
    updateUrl(new URLSearchParams(value ? { promotion: value } : {}));
    renderCategoryChips();
    renderCurrent();
  });
  renderCategoryChips();
  renderCurrent();

  const history = data.championships.flatMap((championship) => championship.reigns
    .filter((reign) => reign.endedAt).map((reign) => ({ championship, reign })))
    .sort((first, second) => second.reign.endedAt.localeCompare(first.reign.endedAt));
  replaceList($("title-history-list"), history, ({ championship, reign }) => {
    const item = createElement("li", undefined, "timeline-item");
    const champions = reign.championIds.map((id) => findWrestler(data, id)?.name).filter(Boolean).join(" и ") || "Чемпион не указан";
    item.append(
      createElement("h3", championship.name),
      createElement("p", `${champions} · ${formatDate(reign.startedAt)} – ${formatDate(reign.endedAt)}`, "muted")
    );
    const source = createSourceLink(reign);
    if (source) item.append(source);
    return item;
  }, {
    title: "История титулов пока не добавлена",
    text: "Завершённые периоды чемпионств публикуются после проверки на официальных страницах истории титулов."
  });

  // Переход по якорю (#title-…) из профиля: после отрисовки подсвечиваем карточку.
  if (location.hash.startsWith("#title-")) document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: "center" });
}

/* ---------- группировки, видео ---------- */

function renderFactions(data) {
  replaceList($("faction-list"), data.factions, (faction) => createFactionCard(faction, data), {
    title: "Группировки пока не добавлены",
    text: "Составы публикуются только после проверки официальных источников.",
    action: { label: "К рестлерам", href: "wrestlers.html" }
  });
  if (location.hash.startsWith("#faction-")) document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: "center" });
}

function renderVideos(data) {
  replaceList($("video-list"), data.videos, createVideoCard, {
    title: "Официальные видеоленты пока не добавлены",
    text: "В раздел попадают только ссылки на проверенные официальные каналы."
  });
}

/* ---------- события ---------- */

function renderEvents(data) {
  const list = $("event-list");
  if (!list) return;

  // Сначала предстоящие (ближайшие первыми), затем остальные (свежие первыми).
  const events = [...data.events].sort((first, second) => {
    const a = eventPhase(first) === "upcoming";
    const b = eventPhase(second) === "upcoming";
    if (a !== b) return a ? -1 : 1;
    return a ? first.startsAt.localeCompare(second.startsAt) : second.startsAt.localeCompare(first.startsAt);
  });
  const promotions = [...new Set(events.map((event) => event.promotion))];
  const statuses = ["upcoming", "completed", "cancelled", ...(events.some((event) => eventPhase(event) === "stale") ? ["stale"] : [])];
  const params = new URLSearchParams(location.search);
  let promotion = promotions.includes(params.get("promotion")) ? params.get("promotion") : "";
  let status = statuses.includes(params.get("status")) ? params.get("status") : "";
  const byPromotion = () => events.filter((event) => !promotion || event.promotion === promotion);

  function render() {
    const shown = byPromotion().filter((event) => !status || eventPhase(event) === status);
    replaceList(list, shown, (event) => createEventCard(event, data), {
      title: status === "completed" ? "Завершённых событий в базе пока нет"
        : status === "cancelled" ? "Отменённых событий в базе нет" : "Событий не найдено",
      text: "Записи добавляются только после проверки по официальному источнику."
    });
    $("events-count").textContent = `Показано: ${shown.length} из ${events.length}`;
    const next = new URLSearchParams();
    if (promotion) next.set("promotion", promotion);
    if (status) next.set("status", status);
    updateUrl(next);
  }

  function renderStatusChips() {
    const available = byPromotion();
    createChipGroup($("events-status-filters"), [
      { value: "", label: "Все статусы", count: available.length },
      ...statuses.map((value) => ({
        value, label: value === "stale" ? "Без статуса" : phaseLabels[value],
        count: available.filter((event) => eventPhase(event) === value).length
      }))
    ], status, (value) => { status = value; render(); });
  }

  createChipGroup($("events-promotion-filters"), [
    { value: "", label: "Все промоушены", count: events.length },
    ...promotions.map((value) => ({ value, label: promotionLabel(value), count: events.filter((event) => event.promotion === value).length }))
  ], promotion, (value) => { promotion = value; renderStatusChips(); render(); });
  renderStatusChips();
  render();
}

function renderEventDetails(data) {
  const details = $("event-details");
  if (!details) return;

  const event = data.events.find((entry) => entry.id === new URLSearchParams(location.search).get("id"));
  details.replaceChildren();
  details.removeAttribute("aria-busy");

  if (!event) {
    const missing = createElement("div", undefined, "state-card");
    missing.append(createElement("h1", "Событие не найдено"), createElement("p", "Проверьте ссылку или откройте список событий.", "muted"));
    const back = createElement("a", "Все события", "button");
    back.href = "events.html";
    missing.append(back);
    details.append(missing);
    document.querySelector(".event-page__section")?.setAttribute("hidden", "");
    return;
  }

  setMeta(event.name, `${event.name}: дата, место проведения, матчи и результаты.`);
  const badges = createElement("p", undefined, "badge-row");
  badges.append(createBadge(promotionLabel(event.promotion)));
  if (event.brand) badges.append(createBadge(event.brand, "brand"));
  badges.append(createPhaseBadge(event));
  const venue = [event.venue?.name, event.venue?.city, event.venue?.country].filter(Boolean).join(", ") || "Место: нет данных";

  const hero = createElement("header", undefined, "event-hero");
  hero.append(badges, createElement("h1", event.name), createElement("p", `${eventDateLabel(event)} · ${venue}`, "muted"));
  const source = createSourceLink(event);
  if (source) hero.append(source);
  details.append(hero);

  replaceList($("event-matches"), event.matches, (match) => createMatchItem(match, event, data), {
    title: noMatchesText(event),
    text: event.status === "cancelled" ? "" : "Карта и результаты публикуются только по официальному источнику."
  });
}

/* ---------- новости ---------- */

function renderNews(data) {
  const list = $("news-list");
  if (!list) return;

  const search = $("news-search");
  const promotionSelect = $("news-promotion");
  const showMore = $("news-show-more");
  const count = $("news-count");
  const items = newsSorted(data);
  const pageSize = 9;
  let visibleCount = pageSize;

  [...new Set(items.map((item) => item.promotion).filter(Boolean))]
    .forEach((promotion) => promotionSelect.add(new Option(promotionLabel(promotion), promotion)));

  function renderResults() {
    const query = search.value.trim().toLocaleLowerCase("ru");
    const filtered = items
      .filter((item) => !promotionSelect.value || item.promotion === promotionSelect.value)
      .filter((item) => !query || `${item.title} ${item.summary ?? ""}`.toLocaleLowerCase("ru").includes(query));
    const visible = filtered.slice(0, visibleCount);
    replaceList(list, visible, (item) => createNewsCard(item, data), items.length === 0
      ? { title: "Новости пока не добавлены", text: "Каждая запись публикуется только со ссылкой на источник и датой проверки." }
      : { title: "Ничего не найдено", text: "Измените запрос или промоушен." });
    count.textContent = items.length ? `Показано: ${visible.length} из ${filtered.length}` : "";
    showMore.hidden = filtered.length <= visible.length;
  }
  search.addEventListener("input", () => { visibleCount = pageSize; renderResults(); });
  promotionSelect.addEventListener("change", () => { visibleCount = pageSize; renderResults(); });
  showMore.addEventListener("click", () => { visibleCount += pageSize; renderResults(); });
  renderResults();
}

/* ---------- сравнение ---------- */

function renderCompare(data) {
  const form = $("compare-form");
  const first = $("compare-first");
  const second = $("compare-second");
  const output = $("compare-result");
  if (!form || !first || !second || !output) return;

  const wrestlers = [...data.wrestlers].sort((a, b) => a.name.localeCompare(b.name, "ru"));
  const pickers = [
    { select: first, search: $("compare-first-search") },
    { select: second, search: $("compare-second-search") }
  ];

  // Поиск сужает список в select; единственное совпадение выбирается сразу.
  function fillOptions({ select, search }) {
    const query = search.value.trim().toLocaleLowerCase("ru");
    const selected = select.value;
    const matches = wrestlers.filter((w) => `${w.name} ${w.realName ?? ""}`.toLocaleLowerCase("ru").includes(query));
    select.replaceChildren(new Option(matches.length ? "— выберите —" : "Никого не найдено", ""));
    matches.forEach((w) => select.add(new Option(w.name, w.id)));
    if (query && matches.length === 1) select.value = matches[0].id;
    else if (matches.some((w) => w.id === selected)) select.value = selected;
  }

  function showHint(text) {
    output.replaceChildren(createElement("p", text, "state-card"));
  }

  const historyOf = (wrestler) => data.championships.flatMap((championship) => championship.reigns
    .filter((reign) => reign.championIds.includes(wrestler.id))
    .map((reign) => `${championship.name}: ${reign.endedAt == null
      ? `действующий чемпион, ${reign.startedAt ? `с ${formatDate(reign.startedAt)}` : "дата завоевания неизвестна"}`
      : `${formatDate(reign.startedAt)} – ${formatDate(reign.endedAt)}`}`));

  const rows = [
    ["Промоушен", (w) => promotionLabel(w.promotion)],
    ["Бренд", (w) => w.brands?.join(", ")],
    ["Статус", (w) => (w.status && w.status !== "unknown" ? statusNames[w.status] : null)],
    ["Чемпионства, подтверждённые в базе", (w) => {
      const count = data.index.reignCountByWrestler.get(w.id);
      return count ? String(count) : "записей в базе нет";
    }],
    ["Карьерные достижения", (w) => w.careerHighlights],
    ["История титулов", (w) => historyOf(w)],
    ["О карьере", (w) => w.bio],
    ["Настоящее имя", (w) => w.realName],
    ["Дата дебюта", (w) => (w.debutDate ? formatDate(w.debutDate) : null)],
    ["Рост", (w) => w.heightImperial],
    ["Вес", (w) => (w.weightLbs ? `${w.weightLbs} lbs` : null)],
    ["Родной город", (w) => w.hometown],
    ["Фирменный приём", (w) => w.signatureMove],
    ["Проверено", (w) => formatDate(w.verifiedAt)]
  ];

  function valueCell(value) {
    const cell = createElement("td");
    if (Array.isArray(value) && value.length) {
      const list = createElement("ul", undefined, "compare-list");
      value.forEach((text) => list.append(createElement("li", text)));
      cell.append(list);
    } else {
      const known = typeof value === "string" && value;
      cell.textContent = known || "Нет данных";
      if (!known) cell.className = "muted";
    }
    return cell;
  }

  function compare() {
    const a = findWrestler(data, first.value);
    const b = findWrestler(data, second.value);
    if (!a || !b) return showHint("Выберите двух рестлеров и нажмите Compare.");
    if (a.id === b.id) return showHint("Выберите двух разных рестлеров.");
    updateUrl(new URLSearchParams({ a: a.id, b: b.id }));

    const table = createElement("table", undefined, "compare-table");
    table.append(createElement("caption", `Сравнение: ${a.name} и ${b.name}`, "visually-hidden"));
    const head = createElement("thead");
    const headRow = createElement("tr");
    headRow.append(createElement("td", undefined, "compare-table__corner"));
    [a, b].forEach((wrestler) => {
      const cell = createElement("th");
      cell.scope = "col";
      cell.dataset.brand = brandKey(wrestler.brands?.[0]);
      cell.append(createPhoto(wrestler, "avatar compare-photo"), createWrestlerLink(wrestler));
      headRow.append(cell);
    });
    head.append(headRow);
    const body = createElement("tbody");
    rows.forEach(([label, read]) => {
      const valueA = read(a);
      const valueB = read(b);
      const row = createElement("tr");
      const th = createElement("th", label);
      th.scope = "row";
      row.append(th, valueCell(valueA), valueCell(valueB));
      body.append(row);
    });
    table.append(head, body);
    const note = createElement("p", "Победитель не определяется: объективного критерия для этого нет. Число чемпионств учитывает только титульные периоды, уже внесённые в базу, и не равно всей карьере.", "muted compare-note");
    output.replaceChildren(table, note);
  }

  function selectionChanged() {
    updateUrl(new URLSearchParams());
    showHint("Выберите двух рестлеров и нажмите Compare.");
  }

  pickers.forEach((picker) => {
    fillOptions(picker);
    picker.search.addEventListener("input", () => {
      const before = picker.select.value;
      fillOptions(picker);
      if (picker.select.value !== before) selectionChanged();
    });
    picker.select.addEventListener("change", selectionChanged);
  });

  const params = new URLSearchParams(location.search);
  if (findWrestler(data, params.get("a"))) first.value = params.get("a");
  if (findWrestler(data, params.get("b"))) second.value = params.get("b");

  form.addEventListener("submit", (event) => { event.preventDefault(); compare(); });
  $("compare-reset").addEventListener("click", () => {
    pickers.forEach((picker) => {
      picker.search.value = "";
      picker.select.value = "";
      fillOptions(picker);
    });
    selectionChanged();
  });
  $("compare-swap").addEventListener("click", () => {
    const [a, b] = [first.value, second.value];
    pickers.forEach((picker) => { picker.search.value = ""; fillOptions(picker); });
    first.value = b;
    second.value = a;
    if (output.querySelector(".compare-table")) compare();
  });

  if (first.value && second.value) compare();
  else showHint("Выберите двух рестлеров и нажмите Compare.");
}

/* ---------- глобальный поиск ---------- */

function initializeGlobalSearch(data) {
  const input = $("global-search-input");
  const results = $("global-search-results");
  if (!input || !results) return;

  const entries = [
    ...data.wrestlers.map((item) => ({ kind: "Рестлер", title: item.name, href: `wrestler.html?id=${encodeURIComponent(item.id)}` })),
    ...data.championships.map((item) => ({ kind: "Титул", title: item.name, href: `championships.html#title-${encodeURIComponent(item.id)}` })),
    ...data.factions.map((item) => ({ kind: "Группировка", title: item.name, href: `factions.html#faction-${encodeURIComponent(item.id)}` })),
    ...data.events.map((item) => ({ kind: "Событие", title: item.name, href: `event.html?id=${encodeURIComponent(item.id)}` })),
    ...data.news.map((item) => ({ kind: "Новость", title: item.title, href: "news.html" }))
  ];

  function close() {
    results.hidden = true;
    results.replaceChildren();
    input.setAttribute("aria-expanded", "false");
  }

  function update() {
    const query = input.value.trim().toLocaleLowerCase("ru");
    if (query.length < 2) return close();

    const found = entries.filter((entry) => entry.title.toLocaleLowerCase("ru").includes(query)).slice(0, 8);
    results.replaceChildren();
    if (found.length === 0) results.append(createElement("li", "Ничего не найдено", "global-search__empty"));
    found.forEach((entry) => {
      const item = createElement("li");
      const link = createElement("a");
      link.href = entry.href;
      const text = createElement("span");
      text.append(createElement("strong", entry.title), createElement("span", entry.kind, "global-search__kind"));
      link.append(createAvatar(entry.title, "global-search__avatar"), text);
      item.append(link);
      results.append(item);
    });
    results.hidden = false;
    input.setAttribute("aria-expanded", "true");
  }

  input.addEventListener("input", update);
  let restoringFocus = false;
  input.addEventListener("focus", () => { if (!restoringFocus) update(); });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close();
    if (event.key === "ArrowDown") {
      event.preventDefault();
      results.querySelector("a")?.focus();
    }
    if (event.key === "Enter") {
      event.preventDefault();
      results.querySelector("a")?.click();
    }
  });
  results.addEventListener("keydown", (event) => {
    const links = [...results.querySelectorAll("a")];
    const index = links.indexOf(document.activeElement);
    if (event.key === "ArrowDown") { event.preventDefault(); links[Math.min(index + 1, links.length - 1)]?.focus(); }
    if (event.key === "ArrowUp") { event.preventDefault(); (index <= 0 ? input : links[index - 1]).focus(); }
    if (event.key === "Escape") {
      close();
      restoringFocus = true;
      input.focus();
      restoringFocus = false;
    }
  });
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".global-search")) close();
  });
}

export function renderPage(data) {
  setKnownWrestlers(data.wrestlers.map((wrestler) => wrestler.id));
  initializeFavoritesPage();
  renderFavorites(data);
  renderSourceStatus(data.sourceStatus, data.warnings);
  renderHome(data);
  renderWrestlerCatalog(data);
  renderWrestlerProfile(data);
  renderChampionships(data);
  renderFactions(data);
  renderEvents(data);
  renderEventDetails(data);
  renderVideos(data);
  renderNews(data);
  renderCompare(data);
  initializeGlobalSearch(data);
  watchRecentlyViewed(data);
}

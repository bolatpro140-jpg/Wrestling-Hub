import { loadSiteData } from "./data.js";

const promotionNames = {
  wwe: "WWE",
  aew: "AEW",
  njpw: "NJPW"
};

const statusNames = {
  active: "Активен",
  "part-time": "Выступает время от времени",
  inactive: "Не выступает",
  retired: "Завершил карьеру",
  unknown: "Статус: нет данных"
};

const favoritesStorageKey = "wrestlingHubFavorites";
const recentStorageKey = "wrestlingHubRecentlyViewed";
const themeStorageKey = "wrestlingHubTheme";
const usersStorageKey = "wrestlingHubUsers";
const sessionStorageKey = "wrestlingHubSession";
const viewStorageKey = "wrestlingHubCatalogView";
let favoriteIds = new Set(readStoredIds(favoritesStorageKey));
let siteData;

function readStoredValue(key, fallback) {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

function writeStoredValue(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    return;
  }
}

function readStoredIds(key) {
  try {
    const storedIds = JSON.parse(readStoredValue(key, "[]"));
    return Array.isArray(storedIds)
      ? storedIds.filter((id) => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}

function updateThemeButton(theme) {
  const button = document.getElementById("theme-toggle");
  if (!button) return;

  button.textContent = theme === "dark" ? "Тёмная тема" : "Светлая тема";
  button.setAttribute("aria-pressed", String(theme === "dark"));
}

function initializeTheme() {
  const storedTheme = readStoredValue(themeStorageKey, "");
  const savedTheme = storedTheme === "light" || storedTheme === "dark" ? storedTheme : null;
  if (savedTheme) document.documentElement.dataset.theme = savedTheme;

  const systemTheme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  updateThemeButton(savedTheme ?? systemTheme);

  document.getElementById("theme-toggle")?.addEventListener("click", () => {
    const currentTheme = document.documentElement.dataset.theme || systemTheme;
    const nextTheme = currentTheme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = nextTheme;
    writeStoredValue(themeStorageKey, nextTheme);
    updateThemeButton(nextTheme);
  });
}

function showToast(message, type = "success") {
  let region = document.getElementById("toast-region");
  if (!region) {
    region = createElement("div", undefined, "toast-region");
    region.id = "toast-region";
    region.setAttribute("aria-live", "polite");
    document.body.append(region);
  }
  const toast = createElement("p", message, `toast toast--${type}`);
  region.append(toast);
  setTimeout(() => toast.remove(), 4000);
}

function readUsers() {
  try {
    const users = JSON.parse(readStoredValue(usersStorageKey, "[]"));
    return Array.isArray(users) ? users : [];
  } catch {
    return [];
  }
}

function toHex(bytes) {
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function hashPassword(password, saltHex) {
  const salt = Uint8Array.from(saltHex.match(/../g).map((pair) => parseInt(pair, 16)));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 210000, hash: "SHA-256" }, key, 256);
  return toHex(bits);
}

function currentUser() {
  const email = readStoredValue(sessionStorageKey, "");
  return readUsers().find((user) => user.email === email) ?? null;
}

function initializeAccount() {
  let actions = document.querySelector(".header-actions");
  if (!actions) {
    const header = document.querySelector(".site-header");
    if (!header) return;
    actions = createElement("div", undefined, "header-actions");
    const theme = document.getElementById("theme-toggle");
    if (theme) actions.append(theme);
    header.append(actions);
  }

  const button = createElement("button", "Войти", "header-button");
  button.id = "account-open";
  button.type = "button";
  button.setAttribute("aria-haspopup", "dialog");
  actions.prepend(button);

  const dialog = createElement("dialog", undefined, "registration-dialog");
  dialog.setAttribute("aria-labelledby", "account-title");
  document.body.append(dialog);

  function refreshButton() {
    const user = currentUser();
    button.textContent = user ? `Аккаунт: ${user.name}` : "Войти";
  }

  function field(id, label, type, attributes = {}) {
    const wrapper = createElement("div", undefined, "form-field");
    const labelElement = createElement("label", label);
    labelElement.htmlFor = id;
    const input = createElement("input");
    input.id = id;
    input.name = id;
    input.type = type;
    Object.entries(attributes).forEach(([name, value]) => input.setAttribute(name, value));
    wrapper.append(labelElement, input);
    return wrapper;
  }

  function render(mode) {
    const user = currentUser();
    const form = createElement("form", undefined, "registration-form");
    const header = createElement("div", undefined, "registration-dialog__header");
    const title = createElement("h2", user ? "Мой аккаунт" : mode === "login" ? "Вход" : "Регистрация");
    title.id = "account-title";
    const close = createElement("button", "Закрыть", "registration-dialog__close");
    close.type = "button";
    close.addEventListener("click", () => dialog.close());
    header.append(title, close);
    const status = createElement("p", undefined, "registration-form__status");
    status.setAttribute("aria-live", "polite");
    const note = createElement(
      "p",
      "Демо-режим: данные хранятся только в этом браузере (LocalStorage). Пароль хранится в виде соли и PBKDF2-хэша, но без сервера это не заменяет настоящую авторизацию.",
      "account-note"
    );
    form.append(header);

    if (user) {
      form.append(field("account-name", "Имя", "text", { minlength: 2, maxlength: 50, required: "", value: user.name }));
      const email = createElement("p", `Email: ${user.email}`);
      const save = createElement("button", "Сохранить имя");
      save.type = "submit";
      const logout = createElement("button", "Выйти");
      logout.type = "button";
      logout.addEventListener("click", () => {
        writeStoredValue(sessionStorageKey, "");
        refreshButton();
        dialog.close();
        showToast("Вы вышли из аккаунта");
      });
      form.append(email, status, save, document.createTextNode(" "), logout, note);
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        if (!form.reportValidity()) return;
        const name = form.elements["account-name"].value.trim();
        const users = readUsers().map((entry) => (entry.email === user.email ? { ...entry, name } : entry));
        writeStoredValue(usersStorageKey, JSON.stringify(users));
        refreshButton();
        showToast("Имя обновлено");
      });
    } else {
      if (mode === "register") form.append(field("account-name", "Имя", "text", { minlength: 2, maxlength: 50, required: "", autocomplete: "name" }));
      form.append(
        field("account-email", "Email", "email", { maxlength: 254, required: "", autocomplete: "email" }),
        field("account-password", "Пароль", "password", { minlength: 8, maxlength: 128, required: "", autocomplete: mode === "login" ? "current-password" : "new-password" })
      );
      const submit = createElement("button", mode === "login" ? "Войти" : "Создать аккаунт");
      submit.type = "submit";
      const switcher = createElement("button", mode === "login" ? "Нет аккаунта? Регистрация" : "Уже есть аккаунт? Войти", "account-switch");
      switcher.type = "button";
      switcher.addEventListener("click", () => render(mode === "login" ? "register" : "login"));
      form.append(status, submit, switcher, note);
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (!form.reportValidity()) return;
        if (!globalThis.crypto?.subtle) {
          status.textContent = "Хэширование недоступно: откройте сайт через HTTPS или localhost.";
          showToast("Не удалось выполнить действие", "error");
          return;
        }
        const email = form.elements["account-email"].value.trim().toLowerCase();
        const password = form.elements["account-password"].value;
        const users = readUsers();
        const existing = users.find((entry) => entry.email === email);
        if (mode === "register") {
          if (existing) {
            status.textContent = "Аккаунт с таким email уже есть.";
            showToast("Email уже зарегистрирован", "error");
            return;
          }
          const salt = toHex(crypto.getRandomValues(new Uint8Array(16)));
          const name = form.elements["account-name"].value.trim();
          users.push({ email, name, salt, hash: await hashPassword(password, salt) });
          writeStoredValue(usersStorageKey, JSON.stringify(users));
          writeStoredValue(sessionStorageKey, email);
          showToast("Аккаунт создан в демо-режиме");
        } else {
          if (!existing || (await hashPassword(password, existing.salt)) !== existing.hash) {
            status.textContent = "Неверный email или пароль.";
            showToast("Не удалось войти", "error");
            return;
          }
          writeStoredValue(sessionStorageKey, email);
          showToast("Вы вошли в аккаунт");
        }
        refreshButton();
        dialog.close();
      });
    }
    dialog.replaceChildren(form);
  }

  button.addEventListener("click", () => {
    render(currentUser() ? "profile" : "login");
    dialog.showModal();
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  refreshButton();
}

function createElement(tagName, text, className) {
  const element = document.createElement(tagName);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function renderSourceStatus(sourceStatus) {
  const main = document.querySelector("main");
  if (!main || !sourceStatus) return;

  const notice = createElement("aside", undefined, "source-status");
  notice.setAttribute("role", "status");
  const heading = createElement("strong", sourceStatus.status === "partial" ? "Данные загружены частично" : "Актуальные данные не подтверждены");
  const message = createElement("p", sourceStatus.message);
  const checkedAt = createElement("p", `Последняя проверка: ${formatDate(sourceStatus.checkedAt)}`);
  const sourceList = createElement("ul");

  sourceStatus.sources.forEach((source) => {
    const item = createElement("li");
    const link = createElement("a", source.label);
    link.href = source.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    item.append(link);
    sourceList.append(item);
  });

  notice.append(heading, message, checkedAt, sourceList);
  main.prepend(notice);
}

function replaceList(list, items, renderItem, emptyMessage) {
  if (!list) return;

  list.replaceChildren();
  if (items.length === 0) {
    list.append(createElement("li", emptyMessage));
    return;
  }

  items.forEach((item) => list.append(renderItem(item)));
}

function promotionLabel(promotion) {
  return promotionNames[promotion] ?? promotion.toUpperCase();
}

function formatDate(value) {
  if (!value) return "Нет данных";
  const date = new Date(`${value.slice(0, 10)}T12:00:00`);
  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric"
  }).format(date);
}

function brandsLabel(wrestler) {
  return wrestler.brands?.length ? wrestler.brands.join(", ") : "бренд: нет данных";
}

function initials(name) {
  return name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();
}

function findWrestler(data, wrestlerId) {
  return data.wrestlers.find((wrestler) => wrestler.id === wrestlerId);
}

function createWrestlerLink(wrestler) {
  const link = createElement("a", wrestler.name);
  link.href = `wrestler.html?id=${encodeURIComponent(wrestler.id)}`;
  return link;
}

function createSourceLink(record, label = "Официальный источник") {
  if (!record?.sourceUrl) return null;

  const link = createElement("a", label, "source-link");
  link.href = record.sourceUrl;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

function createWrestlerCard(wrestler) {
  const item = createElement("li", undefined, "wrestler-card");
  const avatar = createElement("span", initials(wrestler.name), "wrestler-card__avatar");
  avatar.setAttribute("aria-hidden", "true");
  item.append(avatar);
  const heading = createElement("h2");
  heading.append(createWrestlerLink(wrestler));
  const details = createElement(
    "p",
    `${promotionLabel(wrestler.promotion)} · ${brandsLabel(wrestler)} · ${statusNames[wrestler.status]}`
  );
  const favoriteButton = createElement(
    "button",
    favoriteIds.has(wrestler.id) ? "Убрать из избранного" : "В избранное",
    "favorite-toggle"
  );
  favoriteButton.type = "button";
  favoriteButton.dataset.favoriteId = wrestler.id;
  favoriteButton.setAttribute("aria-pressed", String(favoriteIds.has(wrestler.id)));
  item.append(heading, details, favoriteButton);
  const sourceLink = createSourceLink(wrestler);
  if (sourceLink) item.append(sourceLink);
  return item;
}

function countActiveTitles(data, wrestlerId) {
  return data.championships.filter((title) => title.status === "active"
    && title.reigns.some((reign) => reign.endedAt === null && reign.championIds.includes(wrestlerId))).length;
}

function renderWrestlerCatalog(data) {
  const list = document.getElementById("wrestler-list");
  const form = document.querySelector(".wrestlers-page__filters");
  if (!list || !form) return;

  const search = document.getElementById("wrestler-search");
  const promotionFilter = document.getElementById("promotion-filter");
  const brandFilter = document.getElementById("brand-filter");
  const statusFilter = document.getElementById("status-filter");
  const resultCount = document.getElementById("wrestler-results-count");
  const sortSelect = document.getElementById("wrestler-sort");
  const favoritesOnly = document.getElementById("favorites-only");
  const showMoreButton = document.getElementById("wrestler-show-more");

  const pageSize = 12;
  let visibleCount = pageSize;
  const statusOrder = Object.keys(statusNames);
  const sorters = {
    name: (first, second) => first.name.localeCompare(second.name, "ru"),
    brand: (first, second) => (first.brands?.[0] ?? "").localeCompare(second.brands?.[0] ?? "", "ru")
      || first.name.localeCompare(second.name, "ru"),
    titles: (first, second) => countActiveTitles(data, second.id) - countActiveTitles(data, first.id)
      || first.name.localeCompare(second.name, "ru"),
    status: (first, second) => statusOrder.indexOf(first.status) - statusOrder.indexOf(second.status)
      || first.name.localeCompare(second.name, "ru")
  };

  const promotions = [...new Set(data.wrestlers.map((wrestler) => wrestler.promotion))]
    .sort((first, second) => promotionLabel(first).localeCompare(promotionLabel(second), "ru"));
  promotionFilter.replaceChildren(new Option("Все промоушены", ""));
  promotions.forEach((promotion) => {
    promotionFilter.add(new Option(promotionLabel(promotion), promotion));
  });

  function updateBrandOptions() {
    const previousBrand = brandFilter.value;
    const promotion = promotionFilter.value;
    const brands = [...new Set(data.wrestlers
      .filter((wrestler) => !promotion || wrestler.promotion === promotion)
      .flatMap((wrestler) => wrestler.brands ?? []))]
      .sort((first, second) => first.localeCompare(second, "ru"));

    brandFilter.replaceChildren(new Option("Все бренды", ""));
    brands.forEach((brand) => brandFilter.add(new Option(brand, brand)));
    brandFilter.value = brands.includes(previousBrand) ? previousBrand : "";
  }

  function renderResults() {
    const query = search.value.trim().toLocaleLowerCase("ru");
    const filteredWrestlers = data.wrestlers
      .filter((wrestler) => wrestler.name.toLocaleLowerCase("ru").includes(query))
      .filter((wrestler) => !promotionFilter.value || wrestler.promotion === promotionFilter.value)
      .filter((wrestler) => !brandFilter.value || (wrestler.brands ?? []).includes(brandFilter.value))
      .filter((wrestler) => !statusFilter.value || wrestler.status === statusFilter.value)
      .filter((wrestler) => !favoritesOnly.checked || favoriteIds.has(wrestler.id))
      .sort(sorters[sortSelect.value] ?? sorters.name);
    const visibleWrestlers = filteredWrestlers.slice(0, visibleCount);

    const emptyMessage = favoritesOnly.checked && favoriteIds.size === 0
      ? "В избранном пока пусто. Добавь рестлера кнопкой «В избранное»."
      : "По вашему запросу ничего не найдено.";
    replaceList(list, visibleWrestlers, createWrestlerCard, emptyMessage);
    resultCount.textContent = `Показано: ${visibleWrestlers.length} из ${filteredWrestlers.length}`;
    showMoreButton.hidden = filteredWrestlers.length <= visibleWrestlers.length;
  }

  function applyFilters() {
    visibleCount = pageSize;
    renderResults();
  }

  const gridButton = document.getElementById("view-grid");
  const listButton = document.getElementById("view-list");
  function setView(view) {
    list.classList.toggle("wrestler-list--rows", view === "list");
    gridButton?.setAttribute("aria-pressed", String(view !== "list"));
    listButton?.setAttribute("aria-pressed", String(view === "list"));
    writeStoredValue(viewStorageKey, view);
  }
  gridButton?.addEventListener("click", () => setView("grid"));
  listButton?.addEventListener("click", () => setView("list"));
  setView(readStoredValue(viewStorageKey, "grid") === "list" ? "list" : "grid");

  updateBrandOptions();
  renderResults();
  search.addEventListener("input", applyFilters);
  brandFilter.addEventListener("change", applyFilters);
  statusFilter.addEventListener("change", applyFilters);
  sortSelect.addEventListener("change", applyFilters);
  favoritesOnly.addEventListener("change", applyFilters);
  promotionFilter.addEventListener("change", () => {
    updateBrandOptions();
    applyFilters();
  });
  showMoreButton.addEventListener("click", () => {
    visibleCount += pageSize;
    renderResults();
  });
  // Если рестлера убрали из избранного при включённом фильтре — обновляем список.
  document.addEventListener("favorites-changed", () => {
    if (favoritesOnly.checked) renderResults();
  });
  form.addEventListener("submit", (event) => event.preventDefault());
  form.addEventListener("reset", () => {
    requestAnimationFrame(() => {
      updateBrandOptions();
      applyFilters();
    });
  });
}

function renderWrestlerProfile(data) {
  const profile = document.getElementById("wrestler-profile");
  if (!profile) return;

  const wrestlerId = new URLSearchParams(window.location.search).get("id");
  const wrestler = findWrestler(data, wrestlerId);
  profile.replaceChildren();

  if (!wrestler) {
    profile.append(
      createElement("h1", "Рестлер не найден"),
      createElement("p", "Проверь ссылку или вернись в каталог.")
    );
    return;
  }

  document.title = `${wrestler.name} — Wrestling Hub`;
  const heading = createElement("h1", wrestler.name);
  const details = createElement(
    "p",
    `${promotionLabel(wrestler.promotion)} · ${brandsLabel(wrestler)} · ${statusNames[wrestler.status]}`
  );
  const favoriteButton = createElement(
    "button",
    favoriteIds.has(wrestler.id) ? "Убрать из избранного" : "В избранное",
    "favorite-toggle"
  );
  favoriteButton.type = "button";
  favoriteButton.dataset.favoriteId = wrestler.id;
  favoriteButton.setAttribute("aria-pressed", String(favoriteIds.has(wrestler.id)));
  const compareLink = createElement("a", "Сравнить с другим рестлером");
  compareLink.href = `compare.html?a=${encodeURIComponent(wrestler.id)}`;
  profile.append(heading, details, favoriteButton, document.createTextNode(" "), compareLink);

  const facts = createElement("dl", undefined, "profile-facts");
  [
    ["Рост", wrestler.heightImperial],
    ["Вес", wrestler.weightLbs ? `${wrestler.weightLbs} lbs` : null],
    ["Родной город", wrestler.hometown],
    ["Фирменный приём", wrestler.signatureMove],
    ["Дата рождения", wrestler.birthDate ? formatDate(wrestler.birthDate) : null]
  ].forEach(([label, value]) => {
    facts.append(createElement("dt", label), createElement("dd", value || "Нет данных"));
  });
  profile.append(facts);

  if (wrestler.careerHighlights?.length) {
    const highlights = createElement("ul", undefined, "profile-highlights");
    wrestler.careerHighlights.forEach((text) => highlights.append(createElement("li", text)));
    profile.append(createElement("h2", "Достижения"), highlights);
  }
  profile.append(createElement("h2", "Биография"), createElement("p", wrestler.bio || "Нет данных"));
  profile.append(createElement("p", `Дата проверки: ${formatDate(wrestler.verifiedAt)}`, "profile-verified"));
  const sourceLink = createSourceLink(wrestler);
  if (sourceLink) profile.append(sourceLink);
  addRecentlyViewed(wrestler.id);
  renderRecentlyViewed(data);

  const titleHistory = data.championships.flatMap((championship) => championship.reigns
    .filter((reign) => reign.championIds.includes(wrestler.id))
    .map((reign) => ({ championship, reign })));
  replaceList(
    document.getElementById("wrestler-championships"),
    titleHistory,
    ({ championship, reign }) => createElement(
      "li",
      `${championship.name}: ${reign.endedAt ? `${formatDate(reign.startedAt)} – ${formatDate(reign.endedAt)}` : `действующий чемпион, дата завоевания: ${formatDate(reign.startedAt)}`}`
    ),
    "Титульных периодов пока нет."
  );

  const factionHistory = data.factions.flatMap((faction) => faction.memberships
    .filter((membership) => membership.wrestlerId === wrestler.id)
    .map((membership) => ({ faction, membership })));
  replaceList(
    document.getElementById("wrestler-factions"),
    factionHistory,
    ({ faction, membership }) => createElement(
      "li",
      `${faction.name} · ${membership.role}${membership.leftAt ? ` · покинул ${formatDate(membership.leftAt)}` : " · состоит сейчас"}`
    ),
    "В группировках не состоял."
  );
}

function createChampionshipCard(championship, data) {
  const item = createElement("li", undefined, "championship-card");
  const heading = createElement("h2", championship.name);
  const reign = championship.reigns.find((entry) => entry.endedAt === null);
  const championNames = reign?.championIds
    .map((id) => findWrestler(data, id)?.name)
    .filter(Boolean)
    .join(" и ") ?? "Чемпион не указан";
  item.append(heading, createElement("p", championNames));
  item.append(createElement("p", `${promotionLabel(championship.promotion)} · ${championship.brand}`));
  const sourceLink = createSourceLink(championship);
  if (sourceLink) item.append(sourceLink);
  return item;
}

function renderChampionships(data) {
  const activeTitles = data.championships.filter((championship) => championship.status === "active");
  replaceList(
    document.getElementById("current-title-list"),
    activeTitles,
    (championship) => createChampionshipCard(championship, data),
    "Активных титулов пока нет."
  );

  const history = data.championships.flatMap((championship) => championship.reigns
    .filter((reign) => reign.endedAt)
    .map((reign) => ({ championship, reign })));
  replaceList(
    document.getElementById("title-history-list"),
    history,
    ({ championship, reign }) => {
      const champions = reign.championIds
        .map((id) => findWrestler(data, id)?.name)
        .filter(Boolean)
        .join(" и ");
      const item = createElement(
        "li",
        `${championship.name}: ${champions}, ${formatDate(reign.startedAt)} – ${formatDate(reign.endedAt)}`
      );
      const sourceLink = createSourceLink(reign);
      if (sourceLink) item.append(sourceLink);
      return item;
    },
    "Завершенных периодов чемпионства пока нет."
  );
}

function renderFactions(data) {
  replaceList(
    document.getElementById("faction-list"),
    data.factions,
    (faction) => {
      const item = createElement("li", undefined, "faction-card");
      item.append(createElement("h2", faction.name));
      item.append(createElement("p", promotionLabel(faction.promotion)));
      const members = createElement("ul");
      faction.memberships
        .filter((membership) => membership.leftAt === null)
        .forEach((membership) => {
          const wrestler = findWrestler(data, membership.wrestlerId);
          if (!wrestler) return;
          const member = createElement("li");
          member.append(createWrestlerLink(wrestler), document.createTextNode(` · ${membership.role}`));
          members.append(member);
        });
      item.append(members);
      const sourceLink = createSourceLink(faction);
      if (sourceLink) item.append(sourceLink);
      return item;
    },
    "Группировок пока нет."
  );
}

function createEventCard(event) {
  const item = createElement("li", undefined, "event-card");
  const link = createElement("a", event.name);
  link.href = `event.html?id=${encodeURIComponent(event.id)}`;
  item.append(link);
  item.append(createElement("p", `${formatDate(event.startsAt)} · ${event.venue.city}, ${event.venue.country}`));
  item.append(createElement("p", promotionLabel(event.promotion)));
  const sourceLink = createSourceLink(event);
  if (sourceLink) item.append(sourceLink);
  return item;
}

function createVideoCard(video) {
  const item = createElement("li", undefined, "video-card");
  item.append(createElement("h2", video.title));
  item.append(createElement("p", `${promotionLabel(video.promotion)} · официальный канал ${video.channelName}`));
  const link = createElement("a", "Открыть видеоленту на YouTube");
  link.href = video.channelUrl;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  item.append(link);
  return item;
}

function renderVideos(data) {
  replaceList(
    document.getElementById("video-list"),
    data.videos,
    createVideoCard,
    "Официальные видеоленты пока не добавлены."
  );
}

function renderEvents(data) {
  const events = [...data.events].sort((first, second) => first.startsAt.localeCompare(second.startsAt));
  replaceList(
    document.getElementById("upcoming-event-list"),
    events.filter((event) => event.status === "upcoming"),
    createEventCard,
    "Предстоящих событий пока нет."
  );
  replaceList(
    document.getElementById("past-event-list"),
    events.filter((event) => event.status === "completed").reverse(),
    createEventCard,
    "Прошедших событий пока нет."
  );
}

function renderEventDetails(data) {
  const details = document.getElementById("event-details");
  if (!details) return;

  const eventId = new URLSearchParams(window.location.search).get("id");
  const event = data.events.find((entry) => entry.id === eventId);
  details.replaceChildren();

  if (!event) {
    details.append(createElement("h1", "Событие не найдено"));
    return;
  }

  document.title = `${event.name} — Wrestling Hub`;
  details.append(
    createElement("h1", event.name),
    createElement("p", `${promotionLabel(event.promotion)} · ${event.brand}`),
    createElement("p", `${formatDate(event.startsAt)} · ${event.venue.name}, ${event.venue.city}, ${event.venue.country}`)
  );
  const eventSource = createSourceLink(event);
  if (eventSource) details.append(eventSource);

  const matches = event.matches.map((match) => ({ match, event }));
  replaceList(
    document.getElementById("event-matches"),
    matches,
    ({ match, event: currentEvent }) => {
      const item = createElement("li", undefined, "match-card");
      const participants = match.participantIds
        .map((id) => findWrestler(data, id)?.name)
        .filter(Boolean);
      item.append(createElement("p", `Участники: ${participants.join(", ")}`));

      if (currentEvent.status === "upcoming") {
        const isRumor = match.confirmationStatus === "rumor";
        item.append(createElement(
          "p",
          isRumor ? "Слух, не подтверждено WWE" : "Подтверждённый матч",
          `match-card__status${isRumor ? " match-card__status--rumor" : " match-card__status--confirmed"}`
        ));
      } else {
        const winners = match.winnerIds
          .map((id) => findWrestler(data, id)?.name)
          .filter(Boolean);
        item.append(createElement("p", match.result || `Победители: ${winners.join(", ")}`));
      }

      const title = data.championships.find((championship) => championship.id === match.titleId);
      if (title) item.append(createElement("p", `Титул: ${title.name}`));
      const sourceLink = createSourceLink(match);
      if (sourceLink) item.append(sourceLink);
      return item;
    },
    event.status === "upcoming" ? "Матчи еще не объявлены." : "Результаты матчей не добавлены."
  );
}

function renderHome(data) {
  const upcoming = [...data.events]
    .filter((event) => event.status === "upcoming")
    .sort((first, second) => first.startsAt.localeCompare(second.startsAt))
    .slice(0, 3);
  replaceList(document.getElementById("upcoming-events"), upcoming, createEventCard, "Предстоящих событий пока нет.");

  const currentTitles = data.championships.filter((championship) => championship.status === "active");
  replaceList(
    document.getElementById("current-champions"),
    currentTitles,
    (championship) => createChampionshipCard(championship, data),
    "Текущих чемпионов пока нет."
  );

  replaceList(
    document.getElementById("recent-videos"),
    data.videos.slice(0, 3),
    createVideoCard,
    "Официальные видеоленты пока не добавлены."
  );
  renderFavorites(data);
  renderRecentlyViewed(data);
}

function renderFavorites(data) {
  const favorites = [...favoriteIds]
    .map((id) => findWrestler(data, id))
    .filter(Boolean);
  replaceList(
    document.getElementById("favorite-wrestlers"),
    favorites,
    createWrestlerCard,
    "В избранном пока пусто. Добавь рестлера из каталога."
  );
}

function addRecentlyViewed(wrestlerId) {
  const recentlyViewed = readStoredIds(recentStorageKey)
    .filter((id) => id !== wrestlerId);
  recentlyViewed.unshift(wrestlerId);
  writeStoredValue(recentStorageKey, JSON.stringify(recentlyViewed.slice(0, 5)));
}

function renderRecentlyViewed(data) {
  const recentlyViewed = readStoredIds(recentStorageKey)
    .map((id) => findWrestler(data, id))
    .filter(Boolean);
  replaceList(
    document.getElementById("recent-wrestlers"),
    recentlyViewed,
    createWrestlerCard,
    "Просмотренные профили появятся здесь."
  );
}

function initializeFavoriteControls() {
  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-favorite-id]");
    if (!button) return;

    const wrestlerId = button.dataset.favoriteId;
    if (favoriteIds.has(wrestlerId)) {
      favoriteIds.delete(wrestlerId);
    } else {
      favoriteIds.add(wrestlerId);
    }
    writeStoredValue(favoritesStorageKey, JSON.stringify([...favoriteIds]));
    const favoriteName = siteData ? findWrestler(siteData, wrestlerId)?.name : null;
    showToast(`${favoriteName ?? "Рестлер"}: ${favoriteIds.has(wrestlerId) ? "добавлен в избранное" : "убран из избранного"}`);

    document.querySelectorAll("[data-favorite-id]").forEach((favoriteButton) => {
      const isFavorite = favoriteIds.has(favoriteButton.dataset.favoriteId);
      favoriteButton.textContent = isFavorite ? "Убрать из избранного" : "В избранное";
      favoriteButton.setAttribute("aria-pressed", String(isFavorite));
    });
    if (siteData) renderFavorites(siteData);
    document.dispatchEvent(new CustomEvent("favorites-changed"));
  });
}

function initializeGlobalSearch(data) {
  const input = document.getElementById("global-search-input");
  const results = document.getElementById("global-search-results");
  if (!input || !results) return;

  const entries = [
    ...data.wrestlers.map((item) => ({ kind: "Рестлер", title: item.name, href: `wrestler.html?id=${encodeURIComponent(item.id)}` })),
    ...data.championships.map((item) => ({ kind: "Титул", title: item.name, href: "championships.html" })),
    ...data.factions.map((item) => ({ kind: "Группировка", title: item.name, href: "factions.html" })),
    ...data.events.map((item) => ({ kind: "Событие", title: item.name, href: `event.html?id=${encodeURIComponent(item.id)}` }))
  ];

  function close() {
    results.hidden = true;
    results.replaceChildren();
  }

  function update() {
    const query = input.value.trim().toLocaleLowerCase("ru");
    if (query.length < 2) return close();

    const found = entries.filter((entry) => entry.title.toLocaleLowerCase("ru").includes(query)).slice(0, 8);
    results.replaceChildren();
    if (found.length === 0) {
      results.append(createElement("li", "Ничего не найдено", "global-search__empty"));
    }
    found.forEach((entry) => {
      const item = createElement("li");
      const link = createElement("a");
      link.href = entry.href;
      const avatar = createElement("span", initials(entry.title), "global-search__avatar");
      avatar.setAttribute("aria-hidden", "true");
      const text = createElement("span");
      text.append(createElement("strong", entry.title), createElement("br"), createElement("span", entry.kind, "global-search__kind"));
      link.append(avatar, text);
      item.append(link);
      results.append(item);
    });
    results.hidden = false;
  }

  input.addEventListener("input", update);
  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close();
    if (event.key === "Enter") {
      event.preventDefault();
      results.querySelector("a")?.click();
    }
  });
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".global-search")) close();
  });
}

function renderCompare(data) {
  const first = document.getElementById("compare-first");
  const second = document.getElementById("compare-second");
  const output = document.getElementById("compare-result");
  if (!first || !second || !output) return;

  const wrestlers = [...data.wrestlers].sort((a, b) => a.name.localeCompare(b.name, "ru"));
  const params = new URLSearchParams(window.location.search);
  [first, second].forEach((select) => {
    select.add(new Option("— выберите —", ""));
    wrestlers.forEach((wrestler) => select.add(new Option(wrestler.name, wrestler.id)));
  });
  first.value = findWrestler(data, params.get("a")) ? params.get("a") : "";
  second.value = findWrestler(data, params.get("b")) ? params.get("b") : "";

  function currentTitles(wrestler) {
    return data.championships
      .filter((title) => title.status === "active" && title.reigns.some((reign) => reign.endedAt === null && reign.championIds.includes(wrestler.id)))
      .map((title) => title.name);
  }

  function column(wrestler) {
    const box = createElement("section", undefined, "compare-column");
    const heading = createElement("h2");
    heading.append(createWrestlerLink(wrestler));
    const facts = createElement("dl", undefined, "profile-facts");
    const titles = currentTitles(wrestler);
    [
      ["Бренд", wrestler.brands?.length ? wrestler.brands.join(", ") : null],
      ["Рост", wrestler.heightImperial],
      ["Вес", wrestler.weightLbs ? `${wrestler.weightLbs} lbs` : null],
      ["Родной город", wrestler.hometown],
      ["Фирменный приём", wrestler.signatureMove],
      ["Текущие титулы", titles.length ? titles.join("; ") : "нет в базе"],
      ["Достижения", wrestler.careerHighlights?.length ? wrestler.careerHighlights.join("; ") : null],
      ["Проверено", formatDate(wrestler.verifiedAt)]
    ].forEach(([label, value]) => facts.append(createElement("dt", label), createElement("dd", value || "Нет данных")));
    box.append(heading, facts);
    return box;
  }

  function update() {
    const a = findWrestler(data, first.value);
    const b = findWrestler(data, second.value);
    output.replaceChildren();
    if (!a || !b) {
      output.append(createElement("p", "Выберите двух рестлеров."));
      return;
    }
    if (a.id === b.id) {
      output.append(createElement("p", "Выберите двух разных рестлеров."));
      return;
    }
    output.append(column(a), column(b));
  }

  first.addEventListener("change", update);
  second.addEventListener("change", update);
  update();
}

function showSkeletons() {
  const list = document.getElementById("wrestler-list");
  if (!list) return;
  list.replaceChildren(...Array.from({ length: 6 }, () => {
    const item = createElement("li", undefined, "skeleton-card");
    item.setAttribute("aria-hidden", "true");
    return item;
  }));
  list.setAttribute("aria-busy", "true");
}

function showLoadError(error) {
  console.error(error);
  document.querySelectorAll(".skeleton-card").forEach((card) => card.remove());
  showToast("Не удалось загрузить данные", "error");
  const message = createElement(
    "p",
    "Не удалось загрузить данные. Запусти сайт через локальный веб-сервер и обнови страницу.",
    "data-error"
  );
  message.setAttribute("role", "alert");
  document.querySelector("main")?.prepend(message);
}

showSkeletons();
loadSiteData()
  .then((data) => {
    siteData = data;
    document.getElementById("wrestler-list")?.removeAttribute("aria-busy");
    renderSourceStatus(data.sourceStatus);
    renderHome(data);
    renderWrestlerCatalog(data);
    renderWrestlerProfile(data);
    renderChampionships(data);
    renderFactions(data);
    renderEvents(data);
    renderEventDetails(data);
    renderVideos(data);
    initializeGlobalSearch(data);
    renderCompare(data);
  })
  .catch(showLoadError);

initializeTheme();
initializeAccount();
initializeFavoriteControls();

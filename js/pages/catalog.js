import { createWrestlerCard, replaceList } from "../components.js";
import { isFavorite, listFavoriteIds } from "../favorites.js";
import { createElement, promotionLabel, readStoredValue, statusNames, writeStoredValue } from "../utils.js";
import { renderRecentlyViewed } from "./recent.js";
import { $, updateUrl } from "./shared.js";

const viewStorageKey = "wrestlingHubCatalogView";

export function renderWrestlerCatalog(data) {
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

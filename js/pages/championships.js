import { createChampionshipCard, createSourceLink, findWrestler, replaceList } from "../components.js";
import { categoryNames, createElement, formatDate, promotionLabel } from "../utils.js";
import { $, createChipGroup, updateUrl } from "./shared.js";

export function renderChampionships(data) {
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

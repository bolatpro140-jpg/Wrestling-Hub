import { createBadge, createEventCard, createMatchItem, createPhaseBadge, createSourceLink, eventDateLabel, eventPhase, noMatchesText, phaseLabels, replaceList } from "../components.js";
import { createElement, promotionLabel } from "../utils.js";
import { $, createChipGroup, setMeta, updateUrl } from "./shared.js";

export function renderEvents(data) {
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

export function renderEventDetails(data) {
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

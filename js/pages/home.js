import { createBadge, createChampionshipCard, createEventCard, createNewsCard, createVideoCard, createWrestlerCard, eventPhase, replaceList } from "../components.js";
import { createElement } from "../utils.js";
import { newsSorted } from "./news.js";
import { renderRecentlyViewed } from "./recent.js";
import { $ } from "./shared.js";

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
    [data.sourceStatus?.checkedAt ? String(data.sourceStatus.checkedAt).split("-").reverse().join(".") : "—", "последняя проверка"]
  ].forEach(([value, label]) => {
    const item = createElement("div", undefined, "stat");
    item.append(createElement("dt", label, "stat__label"), createElement("dd", String(value), "stat__value"));
    stats.append(item);
  });
}

export function renderHome(data) {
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

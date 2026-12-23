import {
  createElement, promotionLabel, statusNames, categoryNames, formatDate, brandKey, initials, todayIso, membershipState
} from "./utils.js";
import { createFavoriteButton } from "./favorites.js";

// Необязательная картинка: только HTTPS или собственный файл из assets/. Ошибка загрузки — запасной вариант.
function optionalImage(src, { alt = "", credit, className, onError = (image) => image.remove() } = {}) {
  if (typeof src !== "string" || !/^(https:\/\/|assets\/)/.test(src)) return null;
  const image = createElement("img", undefined, className);
  image.src = src;
  image.alt = alt;
  image.loading = "lazy";
  if (credit) image.title = credit;
  image.addEventListener("error", () => onError(image), { once: true });
  return image;
}

export function findWrestler(data, wrestlerId) {
  return data.index.wrestlersById.get(wrestlerId);
}

export function emptyState(title, text, action) {
  const item = createElement("li", undefined, "empty-state");
  item.append(createElement("strong", title, "empty-state__title"));
  if (text) item.append(createElement("span", text, "empty-state__text"));
  if (action) {
    const control = action.onClick ? createElement("button", action.label, "button button--ghost") : createElement("a", action.label, "button button--ghost");
    if (action.onClick) {
      control.type = "button";
      control.addEventListener("click", action.onClick);
    } else {
      control.href = action.href;
    }
    item.append(control);
  }
  return item;
}

// empty — строка или { title, text, action }.
export function replaceList(list, items, renderItem, empty) {
  if (!list) return;
  list.replaceChildren();
  list.removeAttribute("aria-busy");
  if (items.length === 0) {
    const config = typeof empty === "string" ? { title: empty } : empty;
    list.append(emptyState(config.title, config.text, config.action));
    return;
  }
  items.forEach((item) => list.append(renderItem(item)));
}

export function createBadge(text, modifier = "") {
  const badge = createElement("span", text, `badge${modifier ? ` badge--${modifier}` : ""}`);
  if (modifier === "brand") badge.dataset.brand = brandKey(text);
  return badge;
}

export function createAvatar(name, className = "avatar") {
  const avatar = createElement("span", initials(name), className);
  avatar.setAttribute("aria-hidden", "true");
  return avatar;
}

export function createWrestlerLink(wrestler) {
  const link = createElement("a", wrestler.name);
  link.href = `wrestler.html?id=${encodeURIComponent(wrestler.id)}`;
  return link;
}

export function createSourceLink(record, label = "Официальный источник") {
  if (!record?.sourceUrl) return null;
  const link = createElement("a", label, "source-link");
  link.href = record.sourceUrl;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

export function wrestlerBadges(wrestler, { withStatus = false } = {}) {
  const row = createElement("p", undefined, "badge-row");
  (wrestler.brands ?? []).forEach((brand) => {
    row.append(createBadge(brand, "brand"));
  });
  row.append(createBadge(promotionLabel(wrestler.promotion)));
  if (withStatus || (wrestler.status && wrestler.status !== "unknown")) {
    row.append(createBadge(statusNames[wrestler.status] ?? statusNames.unknown, wrestler.status === "active" ? "ok" : "muted"));
  }
  return row;
}

// Фото публикуются только при наличии лицензии: запись задаёт image (HTTPS) и imageCredit.
export function createPhoto(wrestler, className) {
  return optionalImage(wrestler.image, {
    alt: wrestler.name, credit: wrestler.imageCredit, className: `${className} photo`,
    onError: (image) => image.replaceWith(createAvatar(wrestler.name, className))
  }) ?? createAvatar(wrestler.name, className);
}

// detailed: статус всегда виден (в т.ч. «нет данных»), бренд-заглушка и кнопка «Открыть профиль».
export function createWrestlerCard(wrestler, data, { detailed = false } = {}) {
  const item = createElement("li", undefined, "wrestler-card");
  item.dataset.brand = brandKey(wrestler.brands?.[0]);
  item.append(createPhoto(wrestler, "wrestler-card__avatar"));

  const body = createElement("div", undefined, "wrestler-card__body");
  const heading = createElement("h3", undefined, "wrestler-card__name");
  heading.append(createWrestlerLink(wrestler));
  body.append(heading);
  // Настоящее имя показывается только если оно есть в записи (т.е. подтверждено её источником).
  if (wrestler.realName) body.append(createElement("p", `Настоящее имя: ${wrestler.realName}`, "wrestler-card__real"));
  const badges = wrestlerBadges(wrestler, { withStatus: detailed });
  if (detailed && !wrestler.brands?.length) badges.prepend(createBadge("Бренд: нет данных", "muted"));
  body.append(badges);

  const titles = data.index.activeTitlesByWrestler.get(wrestler.id) ?? [];
  if (titles.length) {
    const names = titles.slice(0, 2).map(({ championship }) => championship.name).join(" · ");
    const more = titles.length > 2 ? ` · ещё ${titles.length - 2}` : "";
    body.append(createElement("p", `Чемпион: ${names}${more}`, "wrestler-card__titles"));
  }
  if (detailed) {
    const open = createElement("a", "Открыть профиль", "button button--ghost wrestler-card__open");
    open.href = `wrestler.html?id=${encodeURIComponent(wrestler.id)}`;
    open.setAttribute("aria-label", `Открыть профиль: ${wrestler.name}`);
    body.append(open);
  }
  item.append(body, createFavoriteButton(wrestler));
  return item;
}

function holdersOf(championship, data) {
  const reign = championship.reigns.find((entry) => entry.endedAt == null);
  const holders = reign?.championIds.map((id) => findWrestler(data, id)).filter(Boolean) ?? [];
  return { reign, holders };
}

// Изображение титула публикуется только по лицензии (поля image и imageCredit), иначе нейтральная эмблема.
function championshipMedia(championship) {
  const media = createElement("div", undefined, "championship-card__media");
  const plate = createElement("span", promotionLabel(championship.promotion), "championship-card__plate");
  plate.setAttribute("aria-hidden", "true");
  media.append(plate);
  const image = optionalImage(championship.image, { alt: championship.name, credit: championship.imageCredit });
  if (image) media.append(image);
  return media;
}

function reignHistory(championship, data) {
  const details = createElement("details", undefined, "championship-card__history");
  details.append(createElement("summary", `История чемпионов (записей: ${championship.reigns.length})`));
  const list = createElement("ol", undefined, "reign-list");
  [...championship.reigns]
    .sort((a, b) => (a.endedAt == null ? -1 : b.endedAt == null ? 1 : b.endedAt.localeCompare(a.endedAt)))
    .forEach((reign) => {
      const item = createElement("li");
      reign.championIds.forEach((id, index) => {
        const wrestler = findWrestler(data, id);
        if (index) item.append(" и ");
        item.append(wrestler ? createWrestlerLink(wrestler) : "Чемпион не указан");
      });
      const start = reign.startedAt ? formatDate(reign.startedAt) : "начало неизвестно";
      const end = reign.endedAt == null ? "по настоящее время (на дату проверки)" : formatDate(reign.endedAt);
      item.append(createElement("span", `${start} – ${end}`, "muted"));
      list.append(item);
    });
  details.append(list);
  if (!championship.reigns.some((reign) => reign.endedAt != null)) {
    details.append(createElement("p", "Предыдущие чемпионы ещё не добавлены в базу.", "muted"));
  }
  return details;
}

export function createChampionshipCard(championship, data, { detailed = false } = {}) {
  const item = createElement("li", undefined, "championship-card");
  item.id = `title-${championship.id}`;
  item.dataset.category = championship.category ?? "";

  const meta = createElement("p", undefined, "badge-row");
  if (championship.category) meta.append(createBadge(categoryNames[championship.category] ?? championship.category, "accent"));
  meta.append(createBadge(promotionLabel(championship.promotion)));
  if (championship.brand && championship.brand !== promotionLabel(championship.promotion)) meta.append(createBadge(championship.brand, "brand"));
  item.append(championshipMedia(championship), meta, createElement("h3", championship.name, "championship-card__name"));

  const { reign, holders } = holdersOf(championship, data);
  if (holders.length) {
    const list = createElement("ul", undefined, "holder-list");
    holders.forEach((wrestler) => {
      const holder = createElement("li", undefined, "holder");
      holder.append(createAvatar(wrestler.name, "avatar avatar--small"), createWrestlerLink(wrestler));
      list.append(holder);
    });
    item.append(createElement("p", holders.length > 1 ? "Чемпионы" : "Чемпион", "label"), list);
  } else {
    item.append(createElement("p", "Чемпион не указан", "muted"));
  }
  item.append(createElement("p", `Чемпион с: ${formatDate(reign?.startedAt)}`, "championship-card__since"));
  item.append(createElement("p", `Информация подтверждена: ${formatDate(reign?.verifiedAt ?? championship.verifiedAt)}`, "championship-card__verified"));
  if (detailed) item.append(reignHistory(championship, data));
  const sourceLink = createSourceLink(championship);
  if (sourceLink) item.append(sourceLink);
  return item;
}

// Событие со статусом upcoming, дата которого уже прошла, — данные устарели: не выдаём его ни за будущее, ни за завершённое.
export function eventPhase(event) {
  if (event.status === "upcoming") {
    return event.startsAt && event.startsAt.slice(0, 10) < todayIso() ? "stale" : "upcoming";
  }
  return event.status === "cancelled" ? "cancelled" : "completed";
}

// "10 – 11 апреля 2027 г." для многодневных событий (поле endsAt), иначе обычная дата.
export function eventDateLabel(event) {
  const start = event.startsAt ? new Date(`${event.startsAt.slice(0, 10)}T12:00:00`) : null;
  const end = event.endsAt ? new Date(`${event.endsAt.slice(0, 10)}T12:00:00`) : null;
  if (!start || Number.isNaN(start.getTime())) return "Нет данных";
  const formatter = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric" });
  return end && !Number.isNaN(end.getTime()) && event.endsAt !== event.startsAt ? formatter.formatRange(start, end) : formatter.format(start);
}

export const phaseLabels = {
  upcoming: "Upcoming", completed: "Completed", cancelled: "Cancelled", stale: "Дата прошла — статус не обновлён"
};

export function createPhaseBadge(event) {
  const phase = eventPhase(event);
  return createBadge(phaseLabels[phase], phase === "upcoming" ? "ok" : phase === "cancelled" ? "accent" : "muted");
}

// Один матч. Победители и результат выводятся только у завершённого события.
export function createMatchItem(match, event, data) {
  const item = createElement("li", undefined, "match-card");
  const title = data.championships.find((championship) => championship.id === match.titleId);
  if (title) item.append(createBadge(`Титул: ${title.name}`, "accent"));
  const completed = event.status === "completed";
  const winners = completed ? match.winnerIds.filter((id) => match.participantIds.includes(id)) : [];

  const sides = createElement("p", undefined, "match-card__sides");
  match.participantIds.forEach((id, index) => {
    if (index) sides.append(createElement("span", " vs ", "muted"));
    const wrestler = findWrestler(data, id);
    if (!wrestler) {
      sides.append(createElement("span", "Участник вне каталога", "muted"));
      return;
    }
    const link = createWrestlerLink(wrestler);
    if (winners.includes(id)) link.classList.add("is-winner");
    sides.append(link);
  });
  if (!match.participantIds.length) sides.append(createElement("span", "Участники не объявлены", "muted"));
  item.append(sides);

  if (event.status === "upcoming") {
    const rumor = match.confirmationStatus === "rumor";
    item.append(createBadge(rumor ? "Слух, не подтверждено официально" : "Подтверждённый матч", rumor ? "muted" : "ok"));
  } else if (event.status === "cancelled") {
    item.append(createElement("p", "Матч не состоялся: событие отменено", "muted"));
  } else {
    const names = winners.map((id) => findWrestler(data, id)?.name).filter(Boolean);
    if (names.length) item.append(createElement("p", `${names.length > 1 ? "Победители" : "Победитель"}: ${names.join(", ")}`, "match-card__winner"));
    if (match.result) item.append(createElement("p", match.result));
    if (!names.length && !match.result) item.append(createElement("p", "Результат: нет данных", "muted"));
  }
  const link = createSourceLink(match);
  if (link) item.append(link);
  return item;
}

export function noMatchesText(event) {
  if (event.status === "upcoming") return "Матчи ещё не объявлены";
  return event.status === "cancelled" ? "Событие отменено, матчей нет" : "Результаты матчей не добавлены";
}

export function createEventCard(event, data) {
  const item = createElement("li", undefined, "event-card");
  item.id = `event-${event.id}`;

  const date = createElement("div", undefined, "event-card__date");
  const parsed = event.startsAt ? new Date(`${event.startsAt.slice(0, 10)}T12:00:00`) : null;
  if (parsed && !Number.isNaN(parsed.getTime())) {
    date.append(
      createElement("strong", String(parsed.getDate())),
      createElement("span", new Intl.DateTimeFormat("ru-RU", { month: "short" }).format(parsed).replace(".", ""))
    );
  } else {
    date.append(createElement("strong", "—"));
  }

  const body = createElement("div", undefined, "event-card__body");
  const heading = createElement("h3", undefined, "event-card__name");
  const link = createElement("a", event.name);
  link.href = `event.html?id=${encodeURIComponent(event.id)}`;
  heading.append(link);
  const place = event.venue?.city ? `${event.venue.city}${event.venue.country ? `, ${event.venue.country}` : ""}` : "Место: нет данных";
  const badges = createElement("p", undefined, "badge-row");
  badges.append(createBadge(promotionLabel(event.promotion)));
  if (event.brand) badges.append(createBadge(event.brand, "brand"));
  badges.append(createPhaseBadge(event));
  body.append(heading, createElement("p", `${eventDateLabel(event)} · ${place}`, "muted"), badges);
  const sourceLink = createSourceLink(event);
  if (sourceLink) body.append(sourceLink);

  item.append(date, body);
  // data передаётся на странице событий: там карточка раскрывает матчи и участников.
  if (data) {
    if (event.matches.length) {
      const details = createElement("details", undefined, "event-card__matches");
      const list = createElement("ol", undefined, "match-list");
      event.matches.forEach((match) => list.append(createMatchItem(match, event, data)));
      details.append(createElement("summary", `Матчи (${event.matches.length})`), list);
      item.append(details);
    } else {
      item.append(createElement("p", noMatchesText(event), "event-card__matches muted"));
    }
  }
  return item;
}

const factionStatusNames = { active: "Действует", disbanded: "Распалась", inactive: "Не выступает" };

// Связанные события: явный список eventIds плюс матчи, где участвуют минимум двое из текущего состава.
function relatedEvents(faction, data, currentIds) {
  return data.events
    .filter((event) => faction.eventIds?.includes(event.id)
      || event.matches.some((match) => match.participantIds.filter((id) => currentIds.includes(id)).length >= 2))
    .sort((a, b) => b.startsAt.localeCompare(a.startsAt));
}

export function createFactionCard(faction, data) {
  const item = createElement("li", undefined, "faction-card");
  item.id = `faction-${faction.id}`;

  const media = createElement("div", undefined, "faction-card__media");
  const mark = createElement("span", initials(faction.name.replace(/^The /, "")), "faction-card__mark");
  mark.setAttribute("aria-hidden", "true");
  media.append(mark);
  const image = optionalImage(faction.image, { alt: faction.name, credit: faction.imageCredit });
  if (image) media.append(image);

  const badges = createElement("p", undefined, "badge-row");
  badges.append(createBadge(promotionLabel(faction.promotion)));
  badges.append(createBadge(factionStatusNames[faction.status] ?? "Статус: нет данных", faction.status === "active" ? "ok" : "muted"));
  item.append(media, badges, createElement("h3", faction.name, "faction-card__name"),
    createElement("p", faction.description || "Описание: нет данных", "faction-card__description"));

  const renderMembers = (memberships) => {
    const list = createElement("ul", undefined, "member-list");
    memberships.forEach((membership) => {
      const wrestler = findWrestler(data, membership.wrestlerId);
      if (!wrestler) return;
      const member = createElement("li", undefined, "member");
      member.append(createAvatar(wrestler.name, "avatar avatar--small"), createWrestlerLink(wrestler));
      const extra = [membership.role, membership.leftAt ? `покинул ${formatDate(membership.leftAt)}` : ""].filter(Boolean).join(" · ");
      if (extra) member.append(createElement("span", extra, "muted"));
      list.append(member);
    });
    return list;
  };
  const byState = (state) => faction.memberships.filter((membership) => membershipState(membership) === state);
  const current = byState("current");

  item.append(createElement("p", "Текущий состав", "label"));
  item.append(current.length ? renderMembers(current) : createElement("p", "Нет подтверждённых данных", "muted"));
  [["unknown", "Связанные участники (текущий статус не подтверждён)"], ["former", "Бывшие участники"]].forEach(([state, title]) => {
    const members = byState(state);
    if (members.length) item.append(createElement("p", title, "label"), renderMembers(members));
  });

  item.append(createElement("p", "Связанные события", "label"));
  const events = relatedEvents(faction, data, current.map((membership) => membership.wrestlerId));
  if (events.length) {
    const list = createElement("ul", undefined, "member-list");
    events.forEach((event) => {
      const link = createElement("a", `${event.name} · ${eventDateLabel(event)}`);
      link.href = `event.html?id=${encodeURIComponent(event.id)}`;
      const row = createElement("li");
      row.append(link);
      list.append(row);
    });
    item.append(list);
  } else {
    item.append(createElement("p", "Пока не добавлены", "muted"));
  }

  item.append(createElement("p", `Информация подтверждена: ${formatDate(faction.verifiedAt)}`, "championship-card__verified"));
  const sourceLink = createSourceLink(faction);
  if (sourceLink) item.append(sourceLink);
  return item;
}

export function createVideoCard(video) {
  const item = createElement("li", undefined, "video-card");
  const thumb = createElement("span", "▶", "video-card__thumb");
  thumb.setAttribute("aria-hidden", "true");
  const badges = createElement("p", undefined, "badge-row");
  badges.append(createBadge(promotionLabel(video.promotion)));
  const link = createElement("a", "Открыть на YouTube", "button button--ghost");
  link.href = video.url ?? video.channelUrl;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  item.append(
    thumb, badges, createElement("h3", video.title, "video-card__title"),
    createElement("p", `Официальный канал: ${video.channelName ?? "нет данных"}`, "muted"), link
  );
  return item;
}

export function createNewsCard(news, data) {
  const item = createElement("li", undefined, "news-card");
  const media = createElement("div", undefined, "news-card__media");
  const image = optionalImage(news.image, { alt: news.imageAlt, credit: news.imageCredit });
  if (image) {
    media.append(image);
    if (news.imageCredit) media.append(createElement("span", news.imageCredit, "news-card__credit"));
  }
  const mark = createElement("span", news.promotion ? promotionLabel(news.promotion) : initials(news.sourceName ?? news.title), "news-card__mark");
  mark.setAttribute("aria-hidden", "true");
  media.prepend(mark);
  item.append(media);
  const meta = createElement("p", undefined, "badge-row");
  if (news.promotion) meta.append(createBadge(promotionLabel(news.promotion)));
  (news.tags ?? []).forEach((tag) => meta.append(createBadge(tag, "muted")));
  const time = createElement("time", formatDate(news.publishedAt), "news-card__date");
  time.dateTime = news.publishedAt.slice(0, 10);

  const heading = createElement("h3", undefined, "news-card__title");
  const link = createElement("a", news.title);
  link.href = news.sourceUrl;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  heading.append(link);
  item.append(time, meta, heading);
  if (news.summary) item.append(createElement("p", news.summary, "news-card__summary"));

  const related = (news.wrestlerIds ?? []).map((id) => findWrestler(data, id)).filter(Boolean);
  if (related.length) {
    const row = createElement("p", "Упомянуты: ", "news-card__related");
    related.forEach((wrestler, index) => {
      if (index) row.append(document.createTextNode(", "));
      row.append(createWrestlerLink(wrestler));
    });
    item.append(row);
  }
  item.append(createElement("p", `Источник: ${news.sourceName ?? "нет данных"}`, "news-card__source"));
  const source = createSourceLink(news, "Читать первоисточник");
  if (source) item.append(source);
  return item;
}

// Экран «не найдено» для профиля и события. Зависимые разделы скрываются вместе с заглушками.
export function showNotFound(container, sectionSelector, title, text, action) {
  const box = createElement("div", undefined, "state-card");
  box.append(createElement("h1", title), createElement("p", text, "muted"));
  const back = createElement("a", action.label, "button");
  back.href = action.href;
  box.append(back);
  container.append(box);
  document.querySelectorAll(sectionSelector).forEach((section) => {
    section.hidden = true;
    section.querySelectorAll(".skeleton-card").forEach((card) => card.remove());
  });
}

import { createBadge, createPhoto, createSourceLink, createWrestlerCard, eventDateLabel, findWrestler, replaceList, wrestlerBadges } from "../components.js";
import { createFavoriteButton } from "../favorites.js";
import { brandKey, createElement, formatDate, membershipState, promotionLabel, showToast, statusNames } from "../utils.js";
import { addRecentlyViewed, renderRecentlyViewed } from "./recent.js";
import { $, setMeta } from "./shared.js";

export function renderWrestlerProfile(data) {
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

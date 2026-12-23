import { createAvatar } from "../components.js";
import { createElement } from "../utils.js";
import { $ } from "./shared.js";

export function initializeGlobalSearch(data) {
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

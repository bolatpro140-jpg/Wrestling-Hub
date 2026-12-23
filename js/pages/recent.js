import { createWrestlerCard, findWrestler, replaceList } from "../components.js";
import { createElement, readStoredIds, showToast, writeStoredValue } from "../utils.js";
import { $ } from "./shared.js";

const recentStorageKey = "wrestlingHubRecentlyViewed";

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
export function watchRecentlyViewed(data) {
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

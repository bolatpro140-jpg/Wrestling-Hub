import { createElement } from "../utils.js";
import { setKnownWrestlers } from "../favorites.js";
import { renderWrestlerCatalog } from "./catalog.js";
import { renderChampionships } from "./championships.js";
import { renderFactions, renderVideos } from "./collections.js";
import { renderCompare } from "./compare.js";
import { renderEventDetails, renderEvents } from "./events.js";
import { initializeFavoritesPage, renderFavorites } from "./favorites-page.js";
import { renderHome } from "./home.js";
import { renderNews } from "./news.js";
import { renderWrestlerProfile } from "./profile.js";
import { watchRecentlyViewed } from "./recent.js";
import { initializeGlobalSearch } from "./search.js";
import { renderSourceStatus } from "./source-status.js";

// Ошибка в одном разделе показывается пользователю и не останавливает остальные.
function safely(render, data) {
  try {
    render(data);
  } catch (error) {
    console.error(error);
    if (document.getElementById("render-error")) return;
    const box = createElement("p", "Часть страницы не удалось отобразить. Обновите страницу; если ошибка повторится, сообщите владельцу сайта.", "state-card state-card--error");
    box.id = "render-error";
    box.setAttribute("role", "alert");
    document.querySelector("main")?.prepend(box);
    document.querySelectorAll(".skeleton-card").forEach((card) => card.remove());
  }
}

function renderLoadWarning({ failed }) {
  if (!failed.length) return;
  const box = createElement("div", undefined, "state-card state-card--error");
  box.setAttribute("role", "alert");
  box.append(
    createElement("strong", `Не удалось загрузить: ${failed.join(", ")}`),
    createElement("p", "Остальные разделы работают. Пустые блоки по этим темам — из-за ошибки загрузки, а не потому, что данных нет.", "muted")
  );
  const retry = createElement("button", "Повторить", "button");
  retry.type = "button";
  retry.addEventListener("click", () => location.reload());
  box.append(retry);
  document.querySelector("main")?.prepend(box);
}

export function renderPage(data) {
  setKnownWrestlers(data.wrestlers.map((wrestler) => wrestler.id));
  [
    initializeFavoritesPage, renderFavorites, (value) => renderSourceStatus(value.sourceStatus, value.warnings),
    renderHome, renderWrestlerCatalog, renderWrestlerProfile, renderChampionships, renderFactions, renderEvents,
    renderEventDetails, renderVideos, renderNews, renderCompare, initializeGlobalSearch, watchRecentlyViewed,
    renderLoadWarning
  ].forEach((render) => safely(render, data));
}

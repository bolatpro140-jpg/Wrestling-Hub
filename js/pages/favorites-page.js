import { createWrestlerCard, findWrestler, replaceList } from "../components.js";
import { clearFavorites, listFavoriteIds } from "../favorites.js";
import { $ } from "./shared.js";

export function renderFavorites(data) {
  const list = $("favorite-wrestlers");
  if (!list) return;
  const favorites = listFavoriteIds().map((id) => findWrestler(data, id)).filter(Boolean);
  const hadFocus = list.contains(document.activeElement);
  const fullPage = Boolean($("favorites-count"));
  replaceList(list, favorites, (wrestler) => createWrestlerCard(wrestler, data, { detailed: fullPage }),
    { title: "В избранном пока пусто", text: "Нажмите ♡ на карточке или «Add to Favorites» в профиле.", action: { label: "Открыть каталог", href: "wrestlers.html" } });
  if (!fullPage) return;
  $("favorites-count").textContent = `Рестлеров в избранном: ${favorites.length}`;
  $("favorites-clear").hidden = favorites.length === 0;
  // После удаления карточки фокус клавиатуры не должен теряться.
  if (hadFocus) (list.querySelector(".favorite-toggle, a") ?? $("main-content")).focus();
}

export function initializeFavoritesPage() {
  const button = $("favorites-clear");
  if (!button) return;
  // Подтверждение в два нажатия вместо системного confirm().
  let timer;
  const reset = () => { clearTimeout(timer); button.dataset.confirm = ""; button.textContent = "Очистить избранное"; };
  button.addEventListener("click", () => {
    if (button.dataset.confirm !== "yes") {
      button.dataset.confirm = "yes";
      button.textContent = "Нажмите ещё раз, чтобы удалить всё";
      timer = setTimeout(reset, 4000);
      return;
    }
    reset();
    clearFavorites();
  });
}

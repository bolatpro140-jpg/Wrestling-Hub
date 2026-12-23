import { createElement, readStoredIds, writeStoredValue, showToast } from "./utils.js";

const favoritesStorageKey = "wrestlingHubFavorites";
const favoriteIds = new Set(readStoredIds(favoritesStorageKey));
// Id, которые есть в каталоге: нужны, чтобы счётчик не учитывал удалённые из базы записи.
let knownIds = null;

export const isFavorite = (id) => favoriteIds.has(id);
export const listFavoriteIds = () => [...favoriteIds];

export function updateFavoriteButton(button) {
  const active = isFavorite(button.dataset.favoriteId);
  const label = button.querySelector(".favorite-toggle__label");
  button.dataset.active = String(active);
  // У кнопки с подписью меняется сам текст, у значка — состояние aria-pressed.
  if (label) label.textContent = active ? "Remove from Favorites" : "Add to Favorites";
  else button.setAttribute("aria-pressed", String(active));
  const icon = button.querySelector(".favorite-toggle__icon");
  if (icon) icon.textContent = active ? "♥" : "♡";
  button.title = active ? "Убрать из избранного" : "Добавить в избранное";
}

// variant "icon" — компактная кнопка для карточек, "text" — кнопка с подписью для профиля.
export function createFavoriteButton(wrestler, variant = "icon") {
  const button = createElement("button", undefined, `favorite-toggle favorite-toggle--${variant}`);
  button.type = "button";
  button.dataset.favoriteId = wrestler.id;
  button.dataset.favoriteName = wrestler.name;
  const icon = createElement("span", "♡", "favorite-toggle__icon");
  icon.setAttribute("aria-hidden", "true");
  button.append(icon);
  if (variant === "text") button.append(createElement("span", "Add to Favorites", "favorite-toggle__label"));
  else button.setAttribute("aria-label", `Избранное: ${wrestler.name}`);
  updateFavoriteButton(button);
  return button;
}

function updateFavoriteCount() {
  const count = [...favoriteIds].filter((id) => !knownIds || knownIds.has(id)).length;
  document.querySelectorAll("[data-favorites-count]").forEach((element) => { element.textContent = String(count); });
}

export function setKnownWrestlers(ids) {
  knownIds = new Set(ids);
  updateFavoriteCount();
}

function refresh() {
  updateFavoriteCount();
  document.querySelectorAll("[data-favorite-id]").forEach(updateFavoriteButton);
  document.dispatchEvent(new CustomEvent("favorites-changed"));
}

function save() {
  return writeStoredValue(favoritesStorageKey, JSON.stringify([...favoriteIds]));
}

export function clearFavorites() {
  favoriteIds.clear();
  if (save()) showToast("Избранное очищено");
  else showToast("Браузер не дал сохранить изменение", "error");
  refresh();
}

export function initializeFavoriteControls() {
  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-favorite-id]");
    if (!button) return;

    const { favoriteId, favoriteName } = button.dataset;
    const nowFavorite = !favoriteIds.has(favoriteId);
    if (nowFavorite) favoriteIds.add(favoriteId);
    else favoriteIds.delete(favoriteId);

    if (save()) showToast(`${favoriteName ?? "Рестлер"}: ${nowFavorite ? "добавлен в избранное" : "убран из избранного"}`);
    else showToast("Браузер не дал сохранить избранное: после перезагрузки оно пропадёт", "error");
    refresh();
  });

  // Изменения из другой вкладки.
  window.addEventListener("storage", (event) => {
    if (event.key !== favoritesStorageKey && event.key !== null) return;
    favoriteIds.clear();
    readStoredIds(favoritesStorageKey).forEach((id) => favoriteIds.add(id));
    refresh();
  });
  updateFavoriteCount();
}

import { createElement, readStoredIds, writeStoredValue, showToast } from "./utils.js";

const favoritesStorageKey = "wrestlingHubFavorites";
const favoriteIds = new Set(readStoredIds(favoritesStorageKey));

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

export function initializeFavoriteControls() {
  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-favorite-id]");
    if (!button) return;

    const { favoriteId, favoriteName } = button.dataset;
    const nowFavorite = !favoriteIds.has(favoriteId);
    if (nowFavorite) favoriteIds.add(favoriteId);
    else favoriteIds.delete(favoriteId);
    writeStoredValue(favoritesStorageKey, JSON.stringify([...favoriteIds]));

    showToast(`${favoriteName ?? "Рестлер"}: ${nowFavorite ? "добавлен в избранное" : "убран из избранного"}`);
    document.querySelectorAll("[data-favorite-id]").forEach(updateFavoriteButton);
    document.dispatchEvent(new CustomEvent("favorites-changed"));
  });
}

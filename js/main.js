import { loadSiteData } from "./data.js";
import { createElement, readStoredValue, writeStoredValue, showToast } from "./utils.js";
import { initializeFavoriteControls } from "./favorites.js";
import { initializeAccount } from "./account.js";
import { renderPage } from "./pages/index.js";
import { renderFavorites } from "./pages/favorites-page.js";

const themeStorageKey = "wrestlingHubTheme";
let siteData;

/* Тема: по умолчанию тёмная (Dark Sports Dashboard), выбор пользователя сохраняется. */
function currentTheme() {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

function updateThemeButton() {
  const button = document.getElementById("theme-toggle");
  if (!button) return;
  const dark = currentTheme() === "dark";
  const icon = createElement("span", dark ? "☀" : "☾", "theme-toggle__icon");
  icon.setAttribute("aria-hidden", "true");
  button.replaceChildren(icon, createElement("span", dark ? " Светлая тема" : " Тёмная тема", "theme-toggle__text"));
  button.setAttribute("aria-pressed", String(dark));
  button.setAttribute("aria-label", dark ? "Тёмная тема включена. Переключить на светлую" : "Светлая тема включена. Переключить на тёмную");
}

function initializeTheme() {
  const saved = readStoredValue(themeStorageKey, "");
  document.documentElement.dataset.theme = saved === "light" ? "light" : "dark";
  updateThemeButton();
  document.getElementById("theme-toggle")?.addEventListener("click", () => {
    const next = currentTheme() === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    writeStoredValue(themeStorageKey, next);
    updateThemeButton();
  });
}

/* Адаптивное меню: бургер на экранах уже 1100px. */
function initializeNavigation() {
  const header = document.querySelector(".site-header");
  const toggle = document.getElementById("nav-toggle");
  if (!header || !toggle) return;

  const setOpen = (open) => {
    header.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.querySelector(".nav-toggle__label").textContent = open ? "Закрыть" : "Меню";
  };
  toggle.addEventListener("click", () => setOpen(toggle.getAttribute("aria-expanded") !== "true"));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && header.classList.contains("is-open")) {
      setOpen(false);
      toggle.focus();
    }
  });
  document.querySelectorAll(".site-nav a").forEach((link) => link.addEventListener("click", () => setOpen(false)));
  window.matchMedia("(min-width: 1260px)").addEventListener("change", (event) => { if (event.matches) setOpen(false); });
}

/* Состояния загрузки: список с data-skeleton="N" заполняется N заглушками. */
function showSkeletons() {
  document.querySelectorAll("[data-skeleton]").forEach((list) => {
    const count = Number(list.dataset.skeleton) || 3;
    list.replaceChildren(...Array.from({ length: count }, () => {
      const item = createElement("li", undefined, "skeleton-card");
      item.setAttribute("aria-hidden", "true");
      return item;
    }));
    list.setAttribute("aria-busy", "true");
  });
}

function showLoadError(error) {
  console.error(error);
  document.querySelectorAll(".skeleton-card").forEach((card) => card.remove());
  document.querySelectorAll("[aria-busy]").forEach((element) => element.removeAttribute("aria-busy"));
  showToast("Не удалось загрузить данные", "error");

  const box = createElement("div", undefined, "state-card state-card--error");
  box.setAttribute("role", "alert");
  box.append(
    createElement("strong", "Не удалось загрузить данные"),
    createElement("p", location.protocol === "file:"
      ? "Страница открыта как файл. Запустите сайт через локальный сервер (python -m http.server 8000) или GitHub Pages."
      : "Проверьте соединение и попробуйте ещё раз.", "muted")
  );
  const retry = createElement("button", "Повторить", "button");
  retry.type = "button";
  retry.addEventListener("click", () => location.reload());
  box.append(retry);
  document.querySelector("main")?.prepend(box);
}

// Последняя страховка: пользователь узнаёт о сбое, подробности остаются в консоли.
let errorReported = false;
function reportUnexpected() {
  if (errorReported) return;
  errorReported = true;
  showToast("Что-то пошло не так. Обновите страницу.", "error");
}
window.addEventListener("error", (event) => { if (event.error) reportUnexpected(); });
window.addEventListener("unhandledrejection", reportUnexpected);

initializeTheme();
initializeNavigation();
initializeAccount();
initializeFavoriteControls();
showSkeletons();

loadSiteData()
  .then((data) => {
    siteData = data;
    renderPage(data);
  })
  .catch(showLoadError);

// Избранное на главной обновляется сразу после клика по ♡.
document.addEventListener("favorites-changed", () => { if (siteData) renderFavorites(siteData); });

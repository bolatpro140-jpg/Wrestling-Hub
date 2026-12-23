export const promotionNames = { wwe: "WWE", aew: "AEW", njpw: "NJPW" };

export const statusNames = {
  active: "Активен",
  "part-time": "Выступает время от времени",
  inactive: "Не выступает",
  retired: "Завершил карьеру",
  unknown: "Статус: нет данных"
};

export const categoryNames = {
  world: "Мировой титул",
  midcard: "Мид-кард",
  tag: "Командный титул",
  women: "Женский титул",
  nxt: "NXT"
};

export function createElement(tagName, text, className) {
  const element = document.createElement(tagName);
  if (text !== undefined && text !== null) element.textContent = text;
  if (className) element.className = className;
  return element;
}

export function readStoredValue(key, fallback) {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeStoredValue(key, value) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function readStoredIds(key) {
  try {
    const storedIds = JSON.parse(readStoredValue(key, "[]"));
    return Array.isArray(storedIds) ? storedIds.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export function showToast(message, type = "success") {
  let region = document.getElementById("toast-region");
  if (!region) {
    region = createElement("div", undefined, "toast-region");
    region.id = "toast-region";
    region.setAttribute("aria-live", "polite");
    document.body.append(region);
  }
  while (region.children.length >= 3) region.firstElementChild.remove();

  const toast = createElement("p", message, `toast toast--${type}`);
  if (type === "error") toast.setAttribute("role", "alert");
  toast.addEventListener("click", () => toast.remove());
  region.append(toast);
  setTimeout(() => toast.remove(), 4000);
}

export function promotionLabel(promotion) {
  return promotionNames[promotion] ?? String(promotion ?? "").toUpperCase();
}

export function formatDate(value) {
  if (!value) return "Нет данных";
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  if (Number.isNaN(date.getTime())) return "Нет данных";
  return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric" }).format(date);
}

export function brandsLabel(wrestler) {
  return wrestler.brands?.length ? wrestler.brands.join(", ") : "бренд: нет данных";
}

export function initials(name) {
  return String(name).split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();
}

// "SmackDown" -> "smackdown": ключ для брендового цвета в CSS ([data-brand="raw"]).
export function brandKey(brand) {
  return String(brand ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function todayIso() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// Участие в группировке: "current" | "former" | "unknown" (источник не говорит, состоит ли сейчас).
// Без поля state сохраняется прежнее правило: leftAt === null означает текущего участника.
export function membershipState(membership) {
  if (["current", "former", "unknown"].includes(membership.state)) return membership.state;
  return membership.leftAt == null ? "current" : "former";
}

// Поиск без учёта регистра, «ё/е» и лишних пробелов.
export function normalizeText(value) {
  return String(value ?? "").toLocaleLowerCase("ru").replace(/ё/g, "е").replace(/\s+/g, " ").trim();
}

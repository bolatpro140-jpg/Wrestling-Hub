import { createElement } from "../utils.js";

export const $ = (id) => document.getElementById(id);

export function createChipGroup(container, options, current, onChange) {
  if (!container) return;
  container.replaceChildren();
  options.forEach(({ value, label, count }) => {
    const chip = createElement("button", count === undefined ? label : `${label} · ${count}`, "chip");
    chip.type = "button";
    chip.setAttribute("aria-pressed", String(value === current));
    chip.addEventListener("click", () => {
      container.querySelectorAll(".chip").forEach((other) => other.setAttribute("aria-pressed", String(other === chip)));
      onChange(value);
    });
    container.append(chip);
  });
}

export function setMeta(title, description) {
  document.title = `${title} — Wrestling Hub`;
  if (description) document.querySelector('meta[name="description"]')?.setAttribute("content", description);
}

export function updateUrl(params) {
  const query = params.toString();
  history.replaceState(null, "", `${location.pathname}${query ? `?${query}` : ""}${location.hash}`);
}

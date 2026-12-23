import { createPhoto, createWrestlerLink, findWrestler } from "../components.js";
import { brandKey, createElement, formatDate, promotionLabel, statusNames } from "../utils.js";
import { $, updateUrl } from "./shared.js";

export function renderCompare(data) {
  const form = $("compare-form");
  const first = $("compare-first");
  const second = $("compare-second");
  const output = $("compare-result");
  if (!form || !first || !second || !output) return;

  const wrestlers = [...data.wrestlers].sort((a, b) => a.name.localeCompare(b.name, "ru"));
  const pickers = [
    { select: first, search: $("compare-first-search") },
    { select: second, search: $("compare-second-search") }
  ];

  // Поиск сужает список в select; единственное совпадение выбирается сразу.
  function fillOptions({ select, search }) {
    const query = search.value.trim().toLocaleLowerCase("ru");
    const selected = select.value;
    const matches = wrestlers.filter((w) => `${w.name} ${w.realName ?? ""}`.toLocaleLowerCase("ru").includes(query));
    select.replaceChildren(new Option(matches.length ? "— выберите —" : "Никого не найдено", ""));
    matches.forEach((w) => select.add(new Option(w.name, w.id)));
    if (query && matches.length === 1) select.value = matches[0].id;
    else if (matches.some((w) => w.id === selected)) select.value = selected;
  }

  function showHint(text) {
    output.replaceChildren(createElement("p", text, "state-card"));
  }

  const historyOf = (wrestler) => data.championships.flatMap((championship) => championship.reigns
    .filter((reign) => reign.championIds.includes(wrestler.id))
    .map((reign) => `${championship.name}: ${reign.endedAt == null
      ? `действующий чемпион, ${reign.startedAt ? `с ${formatDate(reign.startedAt)}` : "дата завоевания неизвестна"}`
      : `${formatDate(reign.startedAt)} – ${formatDate(reign.endedAt)}`}`));

  const rows = [
    ["Промоушен", (w) => promotionLabel(w.promotion)],
    ["Бренд", (w) => w.brands?.join(", ")],
    ["Статус", (w) => (w.status && w.status !== "unknown" ? statusNames[w.status] : null)],
    ["Чемпионства, подтверждённые в базе", (w) => {
      const count = data.index.reignCountByWrestler.get(w.id);
      return count ? String(count) : "записей в базе нет";
    }],
    ["Карьерные достижения", (w) => w.careerHighlights],
    ["История титулов", (w) => historyOf(w)],
    ["О карьере", (w) => w.bio],
    ["Настоящее имя", (w) => w.realName],
    ["Дата дебюта", (w) => (w.debutDate ? formatDate(w.debutDate) : null)],
    ["Рост", (w) => w.heightImperial],
    ["Вес", (w) => (w.weightLbs ? `${w.weightLbs} lbs` : null)],
    ["Родной город", (w) => w.hometown],
    ["Фирменный приём", (w) => w.signatureMove],
    ["Проверено", (w) => formatDate(w.verifiedAt)]
  ];

  function valueCell(value) {
    const cell = createElement("td");
    if (Array.isArray(value) && value.length) {
      const list = createElement("ul", undefined, "compare-list");
      value.forEach((text) => list.append(createElement("li", text)));
      cell.append(list);
    } else {
      const known = typeof value === "string" && value;
      cell.textContent = known || "Нет данных";
      if (!known) cell.className = "muted";
    }
    return cell;
  }

  function compare() {
    const a = findWrestler(data, first.value);
    const b = findWrestler(data, second.value);
    if (!a || !b) return showHint("Выберите двух рестлеров и нажмите Compare.");
    if (a.id === b.id) return showHint("Выберите двух разных рестлеров.");
    updateUrl(new URLSearchParams({ a: a.id, b: b.id }));

    const table = createElement("table", undefined, "compare-table");
    table.append(createElement("caption", `Сравнение: ${a.name} и ${b.name}`, "visually-hidden"));
    const head = createElement("thead");
    const headRow = createElement("tr");
    headRow.append(createElement("td", undefined, "compare-table__corner"));
    [a, b].forEach((wrestler) => {
      const cell = createElement("th");
      cell.scope = "col";
      cell.dataset.brand = brandKey(wrestler.brands?.[0]);
      cell.append(createPhoto(wrestler, "avatar compare-photo"), createWrestlerLink(wrestler));
      headRow.append(cell);
    });
    head.append(headRow);
    const body = createElement("tbody");
    rows.forEach(([label, read]) => {
      const valueA = read(a);
      const valueB = read(b);
      const row = createElement("tr");
      const th = createElement("th", label);
      th.scope = "row";
      row.append(th, valueCell(valueA), valueCell(valueB));
      body.append(row);
    });
    table.append(head, body);
    const note = createElement("p", "Победитель не определяется: объективного критерия для этого нет. Число чемпионств учитывает только титульные периоды, уже внесённые в базу, и не равно всей карьере.", "muted compare-note");
    output.replaceChildren(table, note);
  }

  function selectionChanged() {
    updateUrl(new URLSearchParams());
    showHint("Выберите двух рестлеров и нажмите Compare.");
  }

  pickers.forEach((picker) => {
    fillOptions(picker);
    picker.search.addEventListener("input", () => {
      const before = picker.select.value;
      fillOptions(picker);
      if (picker.select.value !== before) selectionChanged();
    });
    picker.select.addEventListener("change", selectionChanged);
  });

  const params = new URLSearchParams(location.search);
  if (findWrestler(data, params.get("a"))) first.value = params.get("a");
  if (findWrestler(data, params.get("b"))) second.value = params.get("b");

  form.addEventListener("submit", (event) => { event.preventDefault(); compare(); });
  $("compare-reset").addEventListener("click", () => {
    pickers.forEach((picker) => {
      picker.search.value = "";
      picker.select.value = "";
      fillOptions(picker);
    });
    selectionChanged();
  });
  $("compare-swap").addEventListener("click", () => {
    const [a, b] = [first.value, second.value];
    pickers.forEach((picker) => { picker.search.value = ""; fillOptions(picker); });
    first.value = b;
    second.value = a;
    if (output.querySelector(".compare-table")) compare();
  });

  if (first.value && second.value) compare();
  else showHint("Выберите двух рестлеров и нажмите Compare.");
}

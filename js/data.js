import { validateData } from "./schema.js";

const dataFiles = {
  wrestlers: "data/wrestlers.json",
  championships: "data/championships.json",
  factions: "data/factions.json",
  events: "data/events.json",
  videos: "data/videos.json",
  news: "data/news.json"
};

// Файлы, без которых сайт работает (старые клоны проекта могут их не иметь).
const optionalFiles = new Set(["news"]);

async function fetchJson(path, optional = false) {
  const response = await fetch(path);

  if (!response.ok) {
    if (optional && response.status === 404) return [];
    throw new Error(`Не удалось загрузить ${path}: ${response.status}`);
  }

  const data = await response.json();
  if (!Array.isArray(data)) {
    throw new Error(`Ожидался JSON-массив в ${path}`);
  }

  return data;
}

async function fetchSourceStatus() {
  const response = await fetch("data/source-status.json");
  if (!response.ok) {
    throw new Error(`Не удалось загрузить статус источников: ${response.status}`);
  }

  const sourceStatus = await response.json();
  if (!sourceStatus || !Array.isArray(sourceStatus.sources)) {
    throw new Error("Некорректный файл статуса источников");
  }

  return sourceStatus;
}

// Индексы считаются один раз: карточки и сортировка не ищут по массивам на каждый рендер.
export function buildIndex(data) {
  const wrestlersById = new Map(data.wrestlers.map((wrestler) => [wrestler.id, wrestler]));
  const activeTitlesByWrestler = new Map();
  // Все титульные периоды в базе (действующие и завершённые) — основа сортировки по числу чемпионств.
  const reignCountByWrestler = new Map();
  data.championships.forEach((championship) => championship.reigns.forEach((reign) =>
    reign.championIds.forEach((id) => reignCountByWrestler.set(id, (reignCountByWrestler.get(id) ?? 0) + 1))));

  data.championships.forEach((championship) => {
    if (championship.status !== "active") return;
    const reign = championship.reigns.find((entry) => entry.endedAt == null);
    reign?.championIds.forEach((id) => {
      if (!activeTitlesByWrestler.has(id)) activeTitlesByWrestler.set(id, []);
      activeTitlesByWrestler.get(id).push({ championship, reign });
    });
  });

  return { wrestlersById, activeTitlesByWrestler, reignCountByWrestler };
}

export async function loadSiteData() {
  const [entries, sourceStatus] = await Promise.all([
    Promise.all(
      Object.entries(dataFiles).map(async ([name, path]) => [name, await fetchJson(path, optionalFiles.has(name))])
    ),
    fetchSourceStatus()
  ]);

  const { data: clean, errors: warnings } = validateData(Object.fromEntries(entries));
  warnings.forEach((warning) => console.warn(warning));
  const data = { ...clean, sourceStatus, warnings };
  data.index = buildIndex(data);
  return data;
}

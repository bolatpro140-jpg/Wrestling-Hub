import { validateData } from "./schema.js";

const dataFiles = {
  wrestlers: "data/wrestlers.json",
  championships: "data/championships.json",
  factions: "data/factions.json",
  events: "data/events.json",
  videos: "data/videos.json",
  news: "data/news.json"
};

// Без каталога рестлеров сайт бессмысленен; остальные разделы деградируют по отдельности.
const requiredFiles = new Set(["wrestlers"]);
const fileLabels = {
  championships: "чемпионства", factions: "группировки", events: "события", videos: "видео", news: "новости"
};
const timeoutMs = 15000;

async function fetchJson(path) {
  const options = typeof AbortSignal.timeout === "function" ? { signal: AbortSignal.timeout(timeoutMs) } : {};
  const response = await fetch(path, options);
  if (!response.ok) throw new Error(`Не удалось загрузить ${path}: ${response.status}`);
  return response.json();
}

async function fetchCollection(name, path, failed) {
  try {
    const records = await fetchJson(path);
    if (!Array.isArray(records)) throw new Error(`Ожидался JSON-массив в ${path}`);
    return records;
  } catch (error) {
    if (requiredFiles.has(name)) throw error;
    console.error(error);
    failed.push(fileLabels[name] ?? name);
    return [];
  }
}

async function fetchSourceStatus() {
  try {
    const status = await fetchJson("data/source-status.json");
    if (!status || !Array.isArray(status.sources)) throw new Error("Некорректный файл статуса источников");
    status.sources = status.sources.filter((source) => source && typeof source.url === "string");
    return status;
  } catch (error) {
    console.error(error);
    return null;
  }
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
  const failed = [];
  const [entries, sourceStatus] = await Promise.all([
    Promise.all(Object.entries(dataFiles).map(async ([name, path]) => [name, await fetchCollection(name, path, failed)])),
    fetchSourceStatus()
  ]);

  const { data: clean, errors: warnings } = validateData(Object.fromEntries(entries));
  warnings.forEach((warning) => console.warn(warning));
  const data = { ...clean, sourceStatus, warnings, failed };
  data.index = buildIndex(data);
  return data;
}

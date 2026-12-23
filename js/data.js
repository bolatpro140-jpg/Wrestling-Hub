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

function validateSource(record, label) {
  if (!record || typeof record.sourceUrl !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(record.verifiedAt ?? "")) {
    throw new Error(`${label}: добавь sourceUrl и дату verifiedAt в формате YYYY-MM-DD`);
  }

  let protocol;
  try {
    protocol = new URL(record.sourceUrl).protocol;
  } catch {
    throw new Error(`${label}: sourceUrl должен быть действительной HTTPS-ссылкой`);
  }
  if (protocol !== "https:") {
    throw new Error(`${label}: источник должен использовать HTTPS`);
  }
}

function validateRecord(name, record, label) {
  if (!record || typeof record.id !== "string" || !record.id) {
    throw new Error(`${label}: у записи нет id`);
  }
  validateSource(record, label);

  if (name === "championships") {
    record.reigns ??= [];
    record.reigns.forEach((reign, index) => {
      validateSource(reign, `${label}.reigns[${index}]`);
      if (!Array.isArray(reign.championIds)) throw new Error(`${label}.reigns[${index}]: нужен массив championIds`);
    });
  }

  if (name === "factions") {
    record.memberships ??= [];
  }

  if (name === "events") {
    record.matches ??= [];
    record.venue ??= {};
    if (!["upcoming", "completed", "cancelled"].includes(record.status)) {
      throw new Error(`${label}: status должен быть upcoming, completed или cancelled`);
    }
    record.matches.forEach((match, index) => {
      const matchLabel = `${label}.matches[${index}]`;
      validateSource(match, matchLabel);
      match.participantIds ??= [];
      match.winnerIds ??= [];
      if (record.status === "upcoming" && !["confirmed", "rumor"].includes(match.confirmationStatus)) {
        throw new Error(`${matchLabel}: у будущего матча укажи confirmed или rumor`);
      }
    });
  }

  if (name === "news") {
    const missing = ["title", "summary", "sourceName"].filter((field) => typeof record[field] !== "string" || !record[field].trim());
    if (!/^\d{4}-\d{2}-\d{2}/.test(record.publishedAt ?? "")) missing.push("publishedAt");
    if (missing.length) throw new Error(`${label}: у новости не заполнено: ${missing.join(", ")}`);
  }
}

// Невалидная запись отбрасывается и попадает в warnings — один плохой элемент
// больше не ломает весь сайт. Правило README сохранено: без источника запись не публикуется.
function validateRecords(data) {
  const warnings = [];
  const clean = {};

  Object.entries(data).forEach(([name, records]) => {
    clean[name] = records.filter((record, index) => {
      try {
        validateRecord(name, record, `${name}[${index}]`);
        return true;
      } catch (error) {
        warnings.push(error.message);
        console.warn(error.message);
        return false;
      }
    });
  });

  return { clean, warnings };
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

  const { clean, warnings } = validateRecords(Object.fromEntries(entries));
  const data = { ...clean, sourceStatus, warnings };
  data.index = buildIndex(data);
  return data;
}

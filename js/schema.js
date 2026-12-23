// Единые правила данных: обязательные поля, уникальность, связи. Без зависимостей —
// этот же файл использует сайт (js/data.js) и консольная проверка (tools/validate-data.mjs).

const datePattern = /^\d{4}-\d{2}-\d{2}/;
const idPattern = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const isText = (value) => typeof value === "string" && value.trim() !== "";
const isDate = (value) => datePattern.test(value ?? "") && !Number.isNaN(Date.parse(value.slice(0, 10)));
const repeated = (values) => values.filter((value, index) => values.indexOf(value) !== index);

function fail(message) {
  throw new Error(message);
}

function requireText(record, fields, label) {
  const missing = fields.filter((field) => !isText(record[field]));
  if (missing.length) fail(`${label}: не заполнено: ${missing.join(", ")}`);
}

function requireSource(record, label) {
  if (!record || !isDate(record.verifiedAt)) fail(`${label}: добавь sourceUrl и дату verifiedAt в формате YYYY-MM-DD`);
  let protocol = "";
  try {
    protocol = new URL(record.sourceUrl).protocol;
  } catch {
    fail(`${label}: sourceUrl должен быть действительной HTTPS-ссылкой`);
  }
  if (protocol !== "https:") fail(`${label}: источник должен использовать HTTPS`);
}

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

// Неверный тип необязательного поля не должен ломать страницу: поле заменяется пустым значением,
// а проблема попадает в отчёт.
function sanitize(record, label, errors) {
  const lists = {
    brands: isText, careerHighlights: isText, tags: isText, wrestlerIds: isText, eventIds: isText,
    participantIds: isText, winnerIds: isText, championIds: isText,
    reigns: isObject, memberships: isObject, matches: isObject
  };
  const texts = ["bio", "realName", "hometown", "heightImperial", "signatureMove", "birthDate", "debutDate",
    "description", "image", "imageAlt", "imageCredit", "brand", "result", "summary", "role", "startedAt", "endedAt", "leftAt", "endsAt"];

  Object.keys(record).forEach((field) => {
    const value = record[field];
    if (value === null || value === undefined) {
      if (lists[field]) record[field] = [];
      return;
    }
    if (lists[field]) {
      const valid = Array.isArray(value) ? value.filter(lists[field]) : [];
      if (!Array.isArray(value) || valid.length !== value.length) errors.push(`${label}.${field}: неверные значения пропущены`);
      record[field] = valid;
      if (lists[field] === isObject) valid.forEach((item, index) => sanitize(item, `${label}.${field}[${index}]`, errors));
    } else if (texts.includes(field) && typeof value !== "string") {
      errors.push(`${label}.${field}: ожидалась строка`);
      delete record[field];
    }
  });
  if ("venue" in record && !isObject(record.venue)) record.venue = {};
}

// Проверки одной записи. Ошибка здесь означает, что запись не публикуется.
const rules = {
  wrestlers(record, label) {
    requireText(record, ["name", "promotion", "status"], label);
    record.brands ??= [];
    if (!["active", "part-time", "inactive", "retired", "unknown"].includes(record.status)) fail(`${label}: неизвестный status`);
  },
  championships(record, label) {
    requireText(record, ["name", "promotion", "status"], label);
    record.reigns ??= [];
    record.reigns.forEach((reign, index) => {
      const reignLabel = `${label}.reigns[${index}]`;
      requireSource(reign, reignLabel);
      if (!Array.isArray(reign.championIds) || !reign.championIds.length) fail(`${reignLabel}: нужен непустой массив championIds`);
      if (reign.startedAt && reign.endedAt && reign.endedAt < reign.startedAt) fail(`${reignLabel}: endedAt раньше startedAt`);
    });
    if (record.reigns.filter((reign) => reign.endedAt == null).length > 1) fail(`${label}: больше одного действующего периода`);
  },
  factions(record, label) {
    requireText(record, ["name", "promotion"], label);
    record.memberships ??= [];
    if (record.memberships.some((membership) => !isText(membership.wrestlerId))) fail(`${label}: у участника нужен wrestlerId`);
  },
  events(record, label) {
    requireText(record, ["name", "promotion", "startsAt"], label);
    if (!isDate(record.startsAt)) fail(`${label}: startsAt должен быть датой YYYY-MM-DD`);
    if (!["upcoming", "completed", "cancelled"].includes(record.status)) fail(`${label}: status должен быть upcoming, completed или cancelled`);
    record.matches ??= [];
    record.venue ??= {};
    record.matches.forEach((match, index) => {
      const matchLabel = `${label}.matches[${index}]`;
      requireSource(match, matchLabel);
      match.participantIds ??= [];
      match.winnerIds ??= [];
      if (record.status === "upcoming" && !["confirmed", "rumor"].includes(match.confirmationStatus)) {
        fail(`${matchLabel}: у будущего матча укажи confirmed или rumor`);
      }
    });
  },
  videos(record, label) {
    requireText(record, ["title", "channelName"], label);
    if (!isText(record.url) && !isText(record.channelUrl)) fail(`${label}: нужен url или channelUrl`);
  },
  news(record, label) {
    requireText(record, ["title", "summary", "sourceName", "publishedAt"], label);
    if (!isDate(record.publishedAt)) fail(`${label}: publishedAt должен быть датой YYYY-MM-DD`);
  }
};

// Проверяет ссылки между коллекциями. Записи остаются, но проблема попадает в отчёт.
function checkRelations(data, errors) {
  const ids = Object.fromEntries(Object.entries(data).map(([name, records]) => [name, new Set(records.map((record) => record.id))]));
  const check = (list, collection, label) => {
    (list ?? []).forEach((id) => {
      if (!ids[collection]?.has(id)) errors.push(`${label}: нет записи "${id}" в ${collection}`);
    });
    repeated(list ?? []).forEach((id) => errors.push(`${label}: "${id}" указан дважды`));
  };

  data.championships?.forEach((title) => title.reigns.forEach((reign, i) =>
    check(reign.championIds, "wrestlers", `championships/${title.id}.reigns[${i}]`)));

  data.factions?.forEach((faction) => {
    check(faction.memberships.map((membership) => membership.wrestlerId), "wrestlers", `factions/${faction.id}.memberships`);
    check(faction.eventIds, "events", `factions/${faction.id}.eventIds`);
  });

  data.events?.forEach((event) => event.matches.forEach((match, i) => {
    const label = `events/${event.id}.matches[${i}]`;
    check(match.participantIds, "wrestlers", `${label}.participantIds`);
    if (match.titleId) check([match.titleId], "championships", `${label}.titleId`);
    const outsiders = match.winnerIds.filter((id) => !match.participantIds.includes(id));
    if (outsiders.length) {
      errors.push(`${label}: победитель не из участников (${outsiders.join(", ")}) — не показывается`);
      match.winnerIds = match.winnerIds.filter((id) => !outsiders.includes(id));
    }
  }));

  data.news?.forEach((item) => check(item.wrestlerIds, "wrestlers", `news/${item.id}.wrestlerIds`));
}

// Возвращает очищенные коллекции и список всех найденных проблем.
export function validateData(raw) {
  const errors = [];
  const data = {};

  Object.entries(raw).forEach(([collection, records]) => {
    const seenIds = new Set();
    const seenNames = new Set();
    data[collection] = records.filter((record, index) => {
      const label = `${collection}[${index}]`;
      try {
        if (!record || !isText(record.id) || !idPattern.test(record.id)) fail(`${label}: нужен id вида "latin-lowercase-1"`);
        if (seenIds.has(record.id)) fail(`${label}: повторяющийся id "${record.id}"`);
        requireSource(record, label);
        sanitize(record, label, errors);
        rules[collection]?.(record, label);
        // Дубликат той же сущности под другим id.
        const title = record.name ?? record.title;
        const key = `${record.promotion ?? ""}|${String(title).trim().toLowerCase()}|${record.startsAt ?? record.publishedAt ?? ""}`;
        if (seenNames.has(key)) fail(`${label}: дубликат записи "${title}"`);
        seenIds.add(record.id);
        seenNames.add(key);
        return true;
      } catch (error) {
        errors.push(error.message);
        return false;
      }
    });
  });

  checkRelations(data, errors);
  return { data, errors };
}

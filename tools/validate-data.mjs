// Проверка данных перед публикацией: node tools/validate-data.mjs
// Код выхода 1, если найдены проблемы.
import { readFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const read = async (path) => readFile(new URL(path, root), "utf8");

// schema.js — браузерный ES-модуль без зависимостей; так он грузится в Node без package.json.
const source = await read("js/schema.js");
const { validateData } = await import(`data:text/javascript;base64,${Buffer.from(source).toString("base64")}`);

const names = ["wrestlers", "championships", "factions", "events", "videos", "news"];
const raw = Object.fromEntries(await Promise.all(names.map(async (name) => [name, JSON.parse(await read(`data/${name}.json`))])));
const { data, errors } = validateData(raw);

console.log(names.map((name) => `${name}: ${data[name].length}`).join(", "));
if (errors.length) {
  console.error(`Проблем: ${errors.length}\n- ${errors.join("\n- ")}`);
  process.exit(1);
}
console.log("Данные в порядке.");

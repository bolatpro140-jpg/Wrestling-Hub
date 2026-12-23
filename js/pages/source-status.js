import { createElement, formatDate } from "../utils.js";

export function renderSourceStatus(sourceStatus, warnings = []) {
  const main = document.querySelector("main");
  if (!main || !sourceStatus) return;

  const notice = createElement("details", undefined, "source-status");
  const summary = createElement("summary");
  summary.append(
    createElement("strong", sourceStatus.status === "partial" ? "Данные загружены частично" : "Актуальные данные не подтверждены"),
    createElement("span", ` · проверка: ${formatDate(sourceStatus.checkedAt)}`, "muted")
  );
  const content = createElement("div", undefined, "source-status__content");
  content.append(createElement("p", sourceStatus.message));
  if (warnings.length) {
    content.append(createElement("p", `Пропущено записей без источника или с ошибкой: ${warnings.length} (подробности в консоли браузера).`, "muted"));
  }
  const sourceList = createElement("ul", undefined, "source-status__list");
  sourceStatus.sources.forEach((source) => {
    const item = createElement("li");
    const link = createElement("a", source.label);
    link.href = source.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    item.append(link);
    sourceList.append(item);
  });
  content.append(sourceList);
  notice.append(summary, content);
  main.prepend(notice);
}

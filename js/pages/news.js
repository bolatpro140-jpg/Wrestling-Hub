import { createNewsCard, replaceList } from "../components.js";
import { promotionLabel } from "../utils.js";
import { $ } from "./shared.js";

export function newsSorted(data) {
  return [...data.news].sort((first, second) => second.publishedAt.localeCompare(first.publishedAt));
}

export function renderNews(data) {
  const list = $("news-list");
  if (!list) return;

  const search = $("news-search");
  const promotionSelect = $("news-promotion");
  const showMore = $("news-show-more");
  const count = $("news-count");
  const items = newsSorted(data);
  const pageSize = 9;
  let visibleCount = pageSize;

  [...new Set(items.map((item) => item.promotion).filter(Boolean))]
    .forEach((promotion) => promotionSelect.add(new Option(promotionLabel(promotion), promotion)));

  function renderResults() {
    const query = search.value.trim().toLocaleLowerCase("ru");
    const filtered = items
      .filter((item) => !promotionSelect.value || item.promotion === promotionSelect.value)
      .filter((item) => !query || `${item.title} ${item.summary ?? ""}`.toLocaleLowerCase("ru").includes(query));
    const visible = filtered.slice(0, visibleCount);
    replaceList(list, visible, (item) => createNewsCard(item, data), items.length === 0
      ? { title: "Новости пока не добавлены", text: "Каждая запись публикуется только со ссылкой на источник и датой проверки." }
      : { title: "Ничего не найдено", text: "Измените запрос или промоушен." });
    count.textContent = items.length ? `Показано: ${visible.length} из ${filtered.length}` : "";
    showMore.hidden = filtered.length <= visible.length;
  }
  search.addEventListener("input", () => { visibleCount = pageSize; renderResults(); });
  promotionSelect.addEventListener("change", () => { visibleCount = pageSize; renderResults(); });
  showMore.addEventListener("click", () => { visibleCount += pageSize; renderResults(); });
  renderResults();
}

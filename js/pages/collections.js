import { createFactionCard, createVideoCard, replaceList } from "../components.js";
import { $ } from "./shared.js";

export function renderFactions(data) {
  replaceList($("faction-list"), data.factions, (faction) => createFactionCard(faction, data), {
    title: "Группировки пока не добавлены",
    text: "Составы публикуются только после проверки официальных источников.",
    action: { label: "К рестлерам", href: "wrestlers.html" }
  });
  if (location.hash.startsWith("#faction-")) document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: "center" });
}

export function renderVideos(data) {
  replaceList($("video-list"), data.videos, createVideoCard, {
    title: "Официальные видеоленты пока не добавлены",
    text: "В раздел попадают только ссылки на проверенные официальные каналы."
  });
}

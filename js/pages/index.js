import { setKnownWrestlers } from "../favorites.js";
import { renderWrestlerCatalog } from "./catalog.js";
import { renderChampionships } from "./championships.js";
import { renderFactions, renderVideos } from "./collections.js";
import { renderCompare } from "./compare.js";
import { renderEventDetails, renderEvents } from "./events.js";
import { initializeFavoritesPage, renderFavorites } from "./favorites-page.js";
import { renderHome } from "./home.js";
import { renderNews } from "./news.js";
import { renderWrestlerProfile } from "./profile.js";
import { watchRecentlyViewed } from "./recent.js";
import { initializeGlobalSearch } from "./search.js";
import { renderSourceStatus } from "./source-status.js";

export function renderPage(data) {
  setKnownWrestlers(data.wrestlers.map((wrestler) => wrestler.id));
  initializeFavoritesPage();
  renderFavorites(data);
  renderSourceStatus(data.sourceStatus, data.warnings);
  renderHome(data);
  renderWrestlerCatalog(data);
  renderWrestlerProfile(data);
  renderChampionships(data);
  renderFactions(data);
  renderEvents(data);
  renderEventDetails(data);
  renderVideos(data);
  renderNews(data);
  renderCompare(data);
  initializeGlobalSearch(data);
  watchRecentlyViewed(data);
}

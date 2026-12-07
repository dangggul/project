import { HttpError } from "./api/http.js";
import { languageMenu, t, translatePage } from "./i18n.js";
import { getConcert, getConcerts } from "./api/concertsApi.js";
import { getLocation, getLocations } from "./api/locationsApi.js";
import { coordinatesOf } from "./coordinates.js";
import { browseMarkers, markerId } from "./map/browseMarkers.js";
import { addMarkers, clearMarkers, createMap, fitPoints, focusLocation, highlightMarker } from "./map/mapAdapter.js?v=encore";
import { filters } from "./ui/filters.js";
import { locationList } from "./ui/locationList.js";
import { detailsPanel } from "./ui/locationPanel.js";
import { latestRequest } from "./ui/states.js";
import { positiveId, readBrowseState, readBrowseFilters, browseUrl } from "./urlState.js";

const concertPage = document.querySelector("[data-concert-page]") !== null;
const listRequests = latestRequest();
const detailRequests = latestRequest();
translatePage();
languageMenu();
const empty = {location: t("results.emptyLocations"), concert: t("results.emptyConcerts")};
const missing = {location: t("detail.missingSpot"), concert: t("detail.missingConcert")};
const modeButtons = [...document.querySelectorAll("[data-map-mode]")];
const legends = [...document.querySelectorAll("[data-legend]")];
let {mode} = readBrowseState(window.location.href, concertPage);
let results = new Map();
let selectedKey = null;
let selectedMarker = null;
let selectedPoint = null;
let selectionVersion = 0;
let searchTimer;

const filterToggle = document.querySelector("#toggle-filters");
const resultsToggle = document.querySelector("#toggle-results");
const filterPanel = document.querySelector("#filter-panel");
const explore = document.querySelector("#main");
const detailElement = document.querySelector("#location-panel");
// Phones: map with a bottom sheet. Tablets: the detail panel floats over the map. Desktop: rail | map | detail.
const compact = window.matchMedia("(max-width: 700px)");
const floatingDetail = window.matchMedia("(max-width: 1180px)");
let returnFocus;

function showFilters(visible) {
  filterPanel.hidden = !visible;
  filterToggle.setAttribute("aria-expanded", String(visible));
}

// The results list is a collapsible bottom sheet on phones and always open elsewhere.
function showResults(visible) {
  explore.dataset.sheet = visible ? "expanded" : "collapsed";
  resultsToggle.setAttribute("aria-expanded", String(visible || !compact.matches));
  resultsToggle.querySelector(".sr-only").textContent = t(visible ? "results.hide" : "results.show");
}

filterToggle.addEventListener("click", () => showFilters(filterPanel.hidden));
resultsToggle.addEventListener("click", () => showResults(explore.dataset.sheet !== "expanded"));
function applyLayout() {
  showFilters(false);
  showResults(false);
}
compact.addEventListener("change", applyLayout);
applyLayout();

const fullscreenButton = document.querySelector("#map-fullscreen");
if (fullscreenButton) {
  const stage = fullscreenButton.closest(".explore");
  let nativeFullscreen = false;

  function setExpanded(active) {
    stage.classList.toggle("is-fullscreen", active);
    fullscreenButton.setAttribute("aria-pressed", String(active));
    fullscreenButton.setAttribute("aria-label", t(active ? "map.exitFullscreen" : "map.fullscreen"));
  }

  fullscreenButton.addEventListener("click", () => {
    if (stage.classList.contains("is-fullscreen")) {
      if (document.fullscreenElement === stage) {
        document.exitFullscreen().catch(() => {});
      } else {
        setExpanded(false);
      }
      return;
    }
    setExpanded(true);
    if (compact.matches) {
      showFilters(false);
      showResults(false);
    }
    if (document.fullscreenEnabled && stage.requestFullscreen) {
      stage.requestFullscreen().catch(() => {});
    }
  });

  document.addEventListener("fullscreenchange", () => {
    const active = document.fullscreenElement === stage;
    if (active && !stage.classList.contains("is-fullscreen")) {
      document.exitFullscreen().catch(() => {});
      return;
    }
    if (nativeFullscreen && !active) setExpanded(false);
    nativeFullscreen = active;
  });

  document.addEventListener("keydown", event => {
    if (event.key !== "Escape" || document.fullscreenElement || !stage.classList.contains("is-fullscreen")) return;
    setExpanded(false);
    fullscreenButton.focus({preventScroll: true});
  });
}

const list = locationList(selectFromPage, () => document.querySelector("#filters").reset());
const panel = detailsPanel(closeSelection);

function closeSelection() {
  const previous = selectedKey;
  selectionVersion++;
  writeState(null);
  clearSelection();
  if (returnFocus?.isConnected && returnFocus.getClientRects().length) returnFocus.focus({preventScroll: true});
  else if (compact.matches && explore.dataset.sheet !== "expanded") resultsToggle.focus({preventScroll: true});
  else list.focus(previous);
  returnFocus = null;
}
const currentFilters = filters(debounce => {
  clearTimeout(searchTimer);
  listRequests.cancel();
  selectionVersion++;
  clearSelection();
  writeState(null, debounce);
  if (debounce) searchTimer = setTimeout(loadResults, 300);
  else loadResults();
});

function writeState(selection, replace = false) {
  const url = browseUrl(window.location.href, concertPage, {mode, selection, filters: currentFilters.read()});
  if (url.href !== window.location.href) history[replace ? "replaceState" : "pushState"](null, "", url);
}

function includes(kind) {
  return mode === "both" || (mode === "filming" ? kind === "location" : kind === "concert");
}

function applyMode() {
  currentFilters.setMode(mode);
  // Trip dates are the main concert filter, so open them when the concert layer is chosen on a wide screen.
  if (mode === "concerts" && !compact.matches) showFilters(true);
  for (const button of modeButtons) button.setAttribute("aria-pressed", String(button.dataset.mapMode === mode));
  for (const legend of legends) legend.hidden = !includes(legend.dataset.legend);
  document.querySelector("#results-title").textContent = t("results.title." + mode);
  document.querySelector("#browse-title").textContent = t("browse." + mode);
  for (const link of document.querySelectorAll(".site-header nav a")) {
    const current = link.getAttribute("href") === (mode === "concerts" ? "/?mapMode=concerts" : "/");
    if (current) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
}

for (const button of modeButtons) {
  button.addEventListener("click", () => {
    if (mode === button.dataset.mapMode) return;
    mode = button.dataset.mapMode;
    selectionVersion++;
    clearTimeout(searchTimer);
    clearSelection();
    applyMode();
    writeState(null);
    loadResults();
  });
}

function selectFromPage(key) {
  const entry = results.get(key);
  if (!entry) return;
  selectionVersion++;
  const selection = {kind: entry.kind, id: entry.item.id};
  writeState(selection);
  returnFocus = document.activeElement;
  showDetail(selection, true);
}

function updateSelection(key, marker) {
  selectedKey = key;
  selectedMarker = marker;
  list.select(key);
  highlightMarker(marker);
}

function clearSelection() {
  detailRequests.cancel();
  selectedPoint = null;
  updateSelection(null, null);
  panel.hide();
}

// Keep the selected pin visible beside the detail panel (tablet) or above the detail sheet (phone).
function focusPoint(point) {
  if (!point) return;
  const insets = compact.matches ? {bottomInset: detailElement.offsetHeight || explore.clientHeight * .7}
    : floatingDetail.matches ? {rightInset: detailElement.offsetWidth || 400} : {};
  focusLocation(...point, 15, insets);
}

// An area filter can point outside the Seoul start view (e.g. Jeju), so frame its pins unless a pin is selected.
function fitFilteredArea(district) {
  if (!district || selectedPoint) return;
  fitPoints(Array.from(browseMarkers(results.values()), coordinatesOf).filter(Boolean));
}

function presentDetail() {
  if (compact.matches) {
    showFilters(false);
    showResults(false);
  }
  focusPoint(selectedPoint);
}

function restoreSelection(selection) {
  if (!selection) clearSelection();
  else if (selection.id) showDetail(selection);
  else panel.showState(selection.kind, missing[selection.kind]);
}

function normalize(kind, rows) {
  const entries = new Map();
  for (const row of rows) {
    const id = positiveId(row?.id);
    const title = kind === "location" ? row?.nameEn : row?.title;
    if (!id || typeof title !== "string") continue;
    const key = kind + ":" + id;
    if (!entries.has(key)) entries.set(key, {key, kind, item: {...row, id}});
  }
  return [...entries.values()];
}

async function fetchGroup(kind, query, signal) {
  if (kind === "concert" && query.dateError) {
    return {kind, entries: [], message: query.dateError};
  }
  try {
    const fetchList = kind === "location" ? getLocations : getConcerts;
    const entries = normalize(kind, await fetchList(query, signal));
    return {kind, entries, message: empty[kind], empty: true};
  } catch {
    return {kind, entries: [], message: t("results.error"), retry: true};
  }
}

async function loadResults() {
  const request = listRequests.start();
  const query = currentFilters.read();
  if (!results.size) list.showState(t("results.loading." + mode), true);
  else list.showUpdating();

  const kinds = ["location", "concert"].filter(includes);
  const groups = await Promise.all(kinds.map(kind => fetchGroup(kind, query, request.signal)));
  if (!request.isCurrent()) return;
  results = new Map(groups.flatMap(group => group.entries.map(entry => [entry.key, entry])));
  list.render(groups, selectedKey, loadResults);
  clearMarkers();
  addMarkers(browseMarkers(results.values()));
  highlightMarker(selectedMarker);
  fitFilteredArea(query.district);
}

async function showDetail(selection, moveFocus = false) {
  const {kind, id} = selection;
  const key = kind + ":" + id;
  const request = detailRequests.start();
  const item = results.get(key)?.item;
  updateSelection(key, item ? markerId(kind, item) : null);
  selectedPoint = coordinatesOf((kind === "concert" ? item?.venue : item) ?? {});
  panel.showState(kind, t(kind === "concert" ? "detail.loadingConcert" : "detail.loadingSpot"));
  presentDetail();
  if (moveFocus) panel.focus();

  try {
    const fetchDetail = kind === "concert" ? getConcert : getLocation;
    const detail = await fetchDetail(id, request.signal);
    if (!request.isCurrent()) return;
    if (positiveId(detail?.id) !== id) throw new Error("Unexpected detail");
    panel.render(kind, detail);
    updateSelection(key, markerId(kind, {...detail, id}));
    const point = coordinatesOf((kind === "concert" ? detail.venue : detail) ?? {});
    const moved = point && (!selectedPoint || point.some((value, index) => value !== selectedPoint[index]));
    selectedPoint = point;
    if (moved) focusPoint(point);
    if (moved && moveFocus) panel.focus();
  } catch (error) {
    if (!request.isCurrent()) return;
    if (error instanceof HttpError && error.status === 404) {
      updateSelection(null, null);
      selectedPoint = null;
      panel.showState(kind, missing[kind]);
    } else {
      const message = t(kind === "concert" ? "detail.errorConcert" : "detail.errorSpot");
      panel.showState(kind, message, () => showDetail(selection, true));
    }
  }
}

function restoreUrl() {
  const state = readBrowseState(window.location.href, concertPage);
  const version = ++selectionVersion;
  mode = state.mode;
  currentFilters.restore(readBrowseFilters(window.location.href));
  clearTimeout(searchTimer);
  clearSelection();
  applyMode();
  loadResults().then(() => {
    if (version === selectionVersion) restoreSelection(state.selection);
  });
}
window.addEventListener("popstate", restoreUrl);

const mapMessage = document.querySelector("#map-message");
let showedMapFallback = false;
createMap("map", {
  onSelect: selectFromPage,
  onStatus(status) {
    delete mapMessage.dataset.loading;
    mapMessage.hidden = status === "ready";
    if (!mapMessage.hidden) {
      mapMessage.textContent = t("map.unavailable");
      if (!showedMapFallback) {
        showResults(true);
        showedMapFallback = true;
      }
    }
  }
}).then(available => {
  if (!available) return;
  addMarkers(browseMarkers(results.values()));
  highlightMarker(selectedMarker);
  if (selectedPoint) focusPoint(selectedPoint);
  else fitFilteredArea(currentFilters.read().district);
});

restoreUrl();

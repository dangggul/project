import { coordinatesOf } from "../coordinates.js";
import { language, t } from "../i18n.js";
import { placeName } from "../placeText.js";
import { icon } from "../ui/icons.js";
import { STYLE_URL, simplifyStyle } from "./mapStyle.js?v=encore";
import { overlappingGroups } from "./markerClusters.js?v=encore";

// MapLibre GL JS 6.20.0 is vendored; its worker is resolved next to the module file.
const SDK = "/kpop-spot/vendor/maplibre/";
// [west, south], [east, north]
const EAST_ASIA_BOUNDS = [[73, 17], [155, 55]];
// The adapter keeps the raster (256 px tile) zoom scale of the previous Leaflet adapter so callers do not change;
// MapLibre uses 512 px tiles, so the same view is one level lower.
const ZOOM_SHIFT = 1;
const MIN_ZOOM = 4;
const MAX_ZOOM = 18;
const STYLE_WAIT_MS = 6000;
// Pins whose anchors are closer than this (px) are shown as one numbered group until the map is zoomed in (U4).
const GROUP_DISTANCE = 34;
const markersById = new Map();
const placesById = new Map();
const shownIds = new Set();
const groupMarkers = [];
let focusAfterGrouping = null;
let sdkLoad;
let maplibre;
let map;
let selectMarker;
let selectedId = null;

function loadStylesheet(url, integrity) {
  return new Promise((resolve, reject) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = url;
    link.integrity = integrity;
    link.crossOrigin = "anonymous";
    link.addEventListener("load", resolve, {once: true});
    link.addEventListener("error", () => {
      link.remove();
      reject(new Error("MapLibre stylesheet unavailable"));
    }, {once: true});
    document.head.append(link);
  });
}

function withTimeout(promise, ms, message) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), ms); })
  ]).finally(() => clearTimeout(timer));
}

async function fetchStyle() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), STYLE_WAIT_MS);
  try {
    const response = await fetch(STYLE_URL, {signal: controller.signal, referrerPolicy: "strict-origin-when-cross-origin"});
    if (!response.ok) throw new Error("Map style unavailable");
    return simplifyStyle(await response.json(), language());
  } finally {
    clearTimeout(timer);
  }
}

export async function createMap(elementId, options = {}) {
  const {center = [37.5665, 126.9780], zoom, onSelect, onStatus} = options;
  try {
    sdkLoad ??= Promise.all([
      import(SDK + "maplibre-gl.mjs"),
      loadStylesheet(SDK + "maplibre-gl.css", "sha256-qQeYoZUwF3kOWQ9+G9Nf8QOopCY5cstHKQt4rfhvjCA=")
    ]);
    [maplibre] = await withTimeout(sdkLoad, 7500, "MapLibre unavailable");
    const style = await fetchStyle();
    const container = document.getElementById(elementId);
    const startZoom = zoom ?? (container.clientWidth < 720 ? 11 : 12);
    map = new maplibre.Map({
      container, style, center: [center[1], center[0]], zoom: startZoom - ZOOM_SHIFT,
      minZoom: MIN_ZOOM - ZOOM_SHIFT, maxZoom: MAX_ZOOM - ZOOM_SHIFT, maxBounds: EAST_ASIA_BOUNDS,
      attributionControl: false, locale: {"NavigationControl.ZoomIn": t("map.zoomIn"), "NavigationControl.ZoomOut": t("map.zoomOut")}, dragRotate: false, pitchWithRotate: false, touchPitch: false, renderWorldCopies: false
    });
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();
    map.addControl(new maplibre.NavigationControl({showCompass: false}), "top-right");
    map.on("zoomend", regroup);
    selectMarker = onSelect;
    // Like the previous adapter: report "unavailable" if the first render is slow, and "ready" once it arrives.
    const deadline = setTimeout(() => onStatus?.("unavailable"), STYLE_WAIT_MS);
    map.once("load", () => {
      clearTimeout(deadline);
      onStatus?.("ready");
    });
    if (typeof ResizeObserver !== "undefined") {
      new ResizeObserver(() => {
        if (container.clientWidth && container.clientHeight) map.resize();
      }).observe(container);
    }
    return true;
  } catch {
    // Covers a missing SDK, an unreachable style, slow tiles and browsers without WebGL.
    map?.remove();
    map = undefined;
    onStatus?.("unavailable");
    return false;
  }
}

export function addMarkers(markers) {
  if (!map) return;
  const groups = new Map();
  for (const spot of markers) {
    const coordinates = coordinatesOf(spot);
    if (!coordinates || markersById.has(spot.id)) continue;
    const position = coordinates.join(",");
    if (!groups.has(position)) groups.set(position, []);
    groups.get(position).push({spot, coordinates});
  }
  for (const group of groups.values()) {
    group.forEach(({spot, coordinates}, index) => {
      if (markersById.has(spot.id)) return;
      // Separate coincident anchors without altering their coordinates or implying a shared venue.
      const offset = (index - (group.length - 1) / 2) * 30;
      addMarker(spot, coordinates, offset);
    });
  }
  regroup();
}

function addMarker(spot, [latitude, longitude], offset) {
  const venue = spot.type === "concertVenue";
  const name = placeName(spot);
  const label = t(venue ? "marker.venue" : "marker.filming", {name});
  // Circle with a play glyph for filming spots, rounded square with a ticket glyph for venues; the name tag shows
  // only while selected. Shape and glyph, not colour alone, tell the two layers apart.
  const target = document.createElement("div");
  target.className = venue ? "venue-marker" : "filming-marker";
  const pin = document.createElement("span");
  pin.className = "pin";
  pin.setAttribute("aria-hidden", "true");
  pin.append(icon(venue ? "ticket" : "play", "pin-glyph"));
  const tag = document.createElement("span");
  tag.className = "pin-tag";
  tag.textContent = name;
  pin.append(tag);
  const tooltip = document.createElement("span");
  tooltip.className = "pin-tooltip";
  tooltip.setAttribute("aria-hidden", "true");
  tooltip.textContent = label;
  target.append(pin, tooltip);

  const marker = new maplibre.Marker({element: target, anchor: "center", offset: [offset, 0]})
    .setLngLat([longitude, latitude]);
  if (spot.choices.length > 1) {
    const popup = document.createElement("div");
    popup.className = "venue-popup";
    popup.setAttribute("role", "dialog");
    popup.setAttribute("aria-label", t("marker.concertsAt", {name}));
    const heading = document.createElement("strong");
    heading.textContent = name;
    popup.append(heading);
    const choicePopup = new maplibre.Popup({offset: 20, maxWidth: "240px", focusAfterOpen: false}).setDOMContent(popup);
    popup.addEventListener("keydown", event => {
      if (event.key === "Escape") {
        event.stopPropagation();
        choicePopup.remove();
        target.focus();
      }
    });
    for (const choice of spot.choices) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = choice.label;
      button.addEventListener("click", () => {
        choicePopup.remove();
        selectMarker?.(choice.key);
      });
      popup.append(button);
    }
    choicePopup.on("open", () => popup.querySelector("button")?.focus());
    marker.setPopup(choicePopup);
  } else {
    target.addEventListener("click", () => selectMarker?.(spot.choices[0].key));
  }
  marker.addTo(map);
  target.tabIndex = 0;
  target.setAttribute("role", "button");
  target.setAttribute("aria-label", label);
  if (spot.choices.length > 1) target.setAttribute("aria-haspopup", "dialog");
  target.addEventListener("keydown", event => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      target.click();
    }
  });
  markersById.set(spot.id, marker);
  placesById.set(spot.id, {position: [latitude, longitude].join(","), lngLat: [longitude, latitude], name: placeName(spot), venue});
  shownIds.add(spot.id);
  setSelected(marker, spot.id === selectedId);
}

function setSelected(marker, selected) {
  const target = marker.getElement();
  target.classList.toggle("is-selected", selected);
  target.setAttribute("aria-pressed", String(selected));
  target.style.zIndex = selected ? "2" : "";
}

export function clearMarkers() {
  for (const marker of [...markersById.values(), ...groupMarkers]) marker.remove();
  markersById.clear();
  placesById.clear();
  shownIds.clear();
  groupMarkers.length = 0;
}

export function highlightMarker(id) {
  selectedId = id;
  for (const [key, marker] of markersById) setSelected(marker, key === id);
  regroup();
}

// Replace pins that would overlap at this zoom with one numbered group pin. Pins sharing exact coordinates are one
// unit (already spread sideways), and the selected pin's unit is never grouped so the open detail keeps its pin.
// At maximum zoom everything is shown individually.
function regroup() {
  if (!map) return;
  for (const marker of groupMarkers) marker.remove();
  groupMarkers.length = 0;
  const units = new Map();
  for (const [id, place] of placesById) {
    if (!units.has(place.position)) units.set(place.position, {lngLat: place.lngLat, ids: []});
    units.get(place.position).ids.push(id);
  }
  const hidden = new Set();
  if (map.getZoom() < map.getMaxZoom()) {
    const points = [];
    for (const [key, unit] of units) {
      if (unit.ids.includes(selectedId)) continue;
      const {x, y} = map.project(unit.lngLat);
      points.push({key, x, y});
    }
    for (const keys of overlappingGroups(points, GROUP_DISTANCE)) {
      if (keys.length < 2) continue;
      const ids = keys.flatMap(key => units.get(key).ids);
      ids.forEach(id => hidden.add(id));
      addGroupMarker(ids);
    }
  }
  for (const [id, marker] of markersById) {
    if (hidden.has(id) && shownIds.has(id)) {
      marker.getPopup()?.remove();
      marker.remove();
      shownIds.delete(id);
    } else if (!hidden.has(id) && !shownIds.has(id)) {
      marker.addTo(map);
      shownIds.add(id);
    }
  }
  if (focusAfterGrouping) {
    // Keyboard users who opened a group continue on its first visible pin.
    const next = focusAfterGrouping.find(id => shownIds.has(id));
    focusAfterGrouping = null;
    if (next) markersById.get(next).getElement().focus();
  }
}

function addGroupMarker(ids) {
  const places = ids.map(id => placesById.get(id));
  const lng = places.reduce((sum, place) => sum + place.lngLat[0], 0) / places.length;
  const lat = places.reduce((sum, place) => sum + place.lngLat[1], 0) / places.length;
  const venues = places.filter(place => place.venue).length;
  const target = document.createElement("div");
  target.className = "group-marker " + (venues === 0 ? "is-filming" : venues === places.length ? "is-venue" : "is-mixed");
  const pin = document.createElement("span");
  pin.className = "pin";
  pin.setAttribute("aria-hidden", "true");
  pin.textContent = String(places.length);
  const names = places.map(place => place.name).join(", ");
  const tooltip = document.createElement("span");
  tooltip.className = "pin-tooltip";
  tooltip.setAttribute("aria-hidden", "true");
  tooltip.textContent = t("marker.groupTip", {count: places.length});
  target.append(pin, tooltip);
  target.tabIndex = 0;
  target.setAttribute("role", "button");
  target.setAttribute("aria-label", t("marker.group", {count: places.length, names}));
  target.addEventListener("click", () => {
    const bounds = new maplibre.LngLatBounds();
    for (const place of places) bounds.extend(place.lngLat);
    const camera = map.cameraForBounds(bounds, {padding: 100}) ?? {center: [lng, lat], zoom: map.getZoom()};
    focusAfterGrouping = document.activeElement === target ? ids : null;
    // Zoom far enough to split the group (at least one level) but not so far that the surroundings disappear;
    // a group that is still too tight can be opened again.
    const current = map.getZoom();
    const zoom = Math.min(map.getMaxZoom(), current + 3, Math.max(camera.zoom, current + 1));
    map.jumpTo({center: camera.center, zoom});
  });
  target.addEventListener("keydown", event => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      target.click();
    }
  });
  groupMarkers.push(new maplibre.Marker({element: target, anchor: "center"}).setLngLat([lng, lat]).addTo(map));
}

// Frame every given [latitude, longitude] point, e.g. the pins of an area filter outside the current view.
export function fitPoints(points) {
  if (!map || !points.length) return;
  const bounds = new maplibre.LngLatBounds();
  for (const [latitude, longitude] of points) bounds.extend([longitude, latitude]);
  map.fitBounds(bounds, {padding: 80, maxZoom: 15 - ZOOM_SHIFT, duration: 0});
}

// Centre the point in the part of the map that is not covered by a panel or sheet (insets in pixels).
export function focusLocation(latitude, longitude, zoom = 15, {bottomInset = 0, rightInset = 0} = {}) {
  if (!map || !coordinatesOf({latitude, longitude})) return;
  map.easeTo({
    center: [longitude, latitude], zoom: zoom - ZOOM_SHIFT,
    offset: [-rightInset / 2, -bottomInset / 2], duration: 0
  });
}

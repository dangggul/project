// Runtime patch for the OpenFreeMap "Liberty" style (decision 2026-12-02, UI direction 8-1 option E).
// The upstream style is fetched on every visit and simplified here, so upstream fixes still flow through and no
// modified copy is hosted. Only layer ids and paint/layout values are touched; sources, glyphs and sprites stay upstream.

export const STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";

// Points of interest, airports, house numbers, 3D buildings, road shields, one-way arrows and shaded relief compete
// with the K-POP SPOT pins, so they are dropped.
const DROPPED = /^(poi|airport|aeroway|housenumber|building-3d|highway-shield|road_shield|road_one_way|natural_earth)/;

// City labels sit on top of the pins in central Seoul; keep them only for the regional overview.
const CITY_LABELS = new Set(["label_city", "label_city_capital"]);
const CITY_LABEL_MAX_ZOOM = 10;

// Labels in the UI language where the map data has them, then English, romanised and local names: the map stays
// readable for visitors, and the Korean name is in the detail panel. Korean UI shows the local (Korean) names.
const LABEL_FIELDS = {
  en: ["name_en", "name:latin", "name"],
  ko: ["name:ko", "name"],
  ja: ["name:ja", "name_en", "name:latin", "name"],
  "zh-Hans": ["name:zh-Hans", "name_en", "name:latin", "name"]
};

export function labelExpression(language = "en") {
  return ["coalesce", ...(LABEL_FIELDS[language] ?? LABEL_FIELDS.en).map(field => ["get", field])];
}

const COLOURS = {
  background: "#f6f4f8",
  residential: "#f1eff4",
  building: "#ebe8ef",
  water: "#bfd9f2",
  waterway: "#a9cbea",
  park: "#d7ecd2",
  // Roads are toned down from Liberty's yellow and orange so they guide without competing with the violet pins.
  majorRoad: "#ffffff",
  motorway: "#fbf1dc",
  roadCasing: "#dcd7e3",
  motorwayCasing: "#e6d6bd"
};

function roadColours(id) {
  if (!/^(road|bridge|tunnel)_/.test(id)) return null;
  const motorway = id.includes("motorway");
  if (id.endsWith("_casing")) {
    return /motorway|link|secondary_tertiary|trunk_primary/.test(id) ? (motorway ? COLOURS.motorwayCasing : COLOURS.roadCasing) : null;
  }
  if (motorway) return COLOURS.motorway;
  if (/_(link|secondary_tertiary|trunk_primary)$/.test(id)) return COLOURS.majorRoad;
  return null;
}

export function simplifyStyle(style, language = "en") {
  const label = labelExpression(language);
  const patched = structuredClone(style);
  patched.layers = patched.layers.filter(layer => !DROPPED.test(layer.id));
  for (const layer of patched.layers) {
    const {id, type} = layer;
    const paint = layer.paint ??= {};
    const textField = layer.layout?.["text-field"];
    if (textField && JSON.stringify(textField).includes("name")) layer.layout["text-field"] = label;
    if (CITY_LABELS.has(id)) layer.maxzoom = CITY_LABEL_MAX_ZOOM;
    if (type === "background") paint["background-color"] = COLOURS.background;
    if (type === "fill") {
      if (id === "water") paint["fill-color"] = COLOURS.water;
      else if (id === "building") paint["fill-color"] = COLOURS.building;
      else if (id === "landuse_residential") paint["fill-color"] = COLOURS.residential;
      else if (/^park$|^landcover_(wood|grass)$/.test(id)) {
        paint["fill-color"] = COLOURS.park;
        paint["fill-opacity"] = 1;
      }
    }
    if (type === "line") {
      if (/^waterway_/.test(id)) paint["line-color"] = COLOURS.waterway;
      const road = roadColours(id);
      if (road) paint["line-color"] = road;
    }
  }
  return patched;
}

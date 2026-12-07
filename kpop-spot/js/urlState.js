export function positiveId(value) {
  if (typeof value === "number" && !Number.isSafeInteger(value)) return null;
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (!/^[0-9]+$/.test(String(value))) return null;
  const id = String(value).replace(/^0+/, "");
  const max = "9223372036854775807";
  return id && (id.length < max.length || (id.length === max.length && id <= max)) ? id : null;
}

const selectionKeys = {location: "locationId", concert: "concertId"};

export function readBrowseState(url, concertPage = false) {
  const params = new URL(url).searchParams;
  const requestedMode = params.get("mapMode");
  const mode = concertPage ? "concerts"
    : ["filming", "concerts", "both"].includes(requestedMode) ? requestedMode
    : "both";
  const kind = mode === "concerts" || (mode === "both" && !params.has("locationId")) ? "concert" : "location";
  const values = params.getAll(selectionKeys[kind]);
  return {mode, selection: values.length ? {kind, id: values.length === 1 ? positiveId(values[0]) : null} : null};
}

const filterKeys = ["keyword", "artistId", "district", "from", "to"];

export function readBrowseFilters(url) {
  const params = new URL(url).searchParams;
  return Object.fromEntries(filterKeys.map(key => [key, params.get(key) ?? ""]));
}

export function browseUrl(url, concertPage, {mode, selection, filters}) {
  const next = new URL(url);
  if (filters) {
    for (const key of filterKeys) {
      if (filters[key]) next.searchParams.set(key, filters[key]);
      else next.searchParams.delete(key);
    }
  }
  next.searchParams.delete("locationId");
  next.searchParams.delete("concertId");
  if (selection) next.searchParams.set(selectionKeys[selection.kind], selection.id);
  if (concertPage || mode === "both") next.searchParams.delete("mapMode");
  else next.searchParams.set("mapMode", mode);
  return next;
}

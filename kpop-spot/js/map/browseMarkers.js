import { coordinatesOf } from "../coordinates.js";
import { concertPeriod } from "../concertInfo.js";
import { placeName } from "../placeText.js";
import { positiveId } from "../urlState.js";

export function markerId(kind, item) {
  if (kind === "location") return "location:" + item.id;
  const id = positiveId(item.venue?.id);
  return id ? "venue:" + id : null;
}

export function browseMarkers(entries) {
  const markers = new Map();
  for (const {kind, item, key} of entries) {
    const point = kind === "concert" ? item.venue : item;
    const id = markerId(kind, item);
    if (!id || !point || !coordinatesOf(point)) continue;
    if (!markers.has(id)) {
      markers.set(id, {...point, id, type: kind === "concert" ? "concertVenue" : "filmingSpot", choices: []});
    }
    const period = kind === "concert" ? concertPeriod(item) : null;
    const label = kind === "concert" ? item.title : placeName(item);
    markers.get(id).choices.push({key, label: period ? label + " · " + period : label});
  }
  return markers.values();
}

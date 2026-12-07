// Portfolio demo: answers the public API (docs/API_CONTRACT.md) in the browser from data.json, so no server is needed.
import { language } from "../i18n.js";

export class HttpError extends Error {
  constructor(status) {
    super("Request failed (" + status + ")");
    this.status = status;
  }
}

let loading;
function load() {
  loading ??= fetch(new URL("../../data.json", import.meta.url))
    .then(response => {
      if (!response.ok) throw new HttpError(response.status);
      return response.json();
    })
    .catch(error => { loading = undefined; throw error; });
  return loading;
}

const has = (text, keyword) => (text ?? "").toLowerCase().includes(keyword);
const artistHas = (artist, keyword) => [artist.nameEn, artist.nameKo, ...artist.aliases].some(name => has(name, keyword));
const seoulToday = () => new Intl.DateTimeFormat("en-CA", {timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit"}).format(new Date());

function localize({i18n, ...item}) {
  const localized = i18n?.[language()];
  return localized ? {...item, localized} : item;
}

function dateStatus(concert) {
  const today = seoulToday();
  return today < concert.startDate ? "UPCOMING" : today > concert.endDate ? "ENDED" : "ONGOING";
}

function locationSummary({id, nameEn, district, latitude, longitude, type, scenes, i18n}) {
  const musicVideos = [...new Map(scenes.map(({musicVideo}) => [musicVideo.id, musicVideo])).values()];
  return localize({id, nameEn, district, latitude, longitude, type, musicVideos, sceneCount: scenes.length, i18n});
}

const concertView = concert => ({...localize(concert), dateStatus: dateStatus(concert), venue: localize(concert.venue)});

const routes = {
  artists: ({artists}, params) => {
    const query = (params.get("query") ?? "").trim().toLowerCase();
    return artists.filter(artist => artistHas(artist, query));
  },
  locations: ({locations}, params) => {
    const keyword = (params.get("keyword") ?? "").trim().toLowerCase();
    const artistId = params.get("artistId");
    const district = params.get("district")?.toLowerCase();
    return locations.filter(location => (!district || location.district.toLowerCase() === district)
      && location.scenes.some(({musicVideo}) => (!artistId || String(musicVideo.artist.id) === artistId)
        && (has(location.nameEn, keyword) || has(musicVideo.title, keyword) || artistHas(musicVideo.artist, keyword))))
      .map(locationSummary);
  },
  concerts: ({concerts}, params) => {
    const to = params.get("to");
    const from = params.get("from") || (to ? null : seoulToday());
    if (from && to && from > to) throw new HttpError(400);
    const artistId = params.get("artistId");
    const district = params.get("district")?.toLowerCase();
    return concerts.filter(concert => (!from || concert.endDate >= from) && (!to || concert.startDate <= to)
      && (!district || concert.venue.district.toLowerCase() === district)
      && (!artistId || concert.artists.some(artist => String(artist.id) === artistId)))
      .map(concertView);
  }
};

export async function getJson(path, signal) {
  const data = await load();
  signal?.throwIfAborted();
  const url = new URL(path, "https://local.invalid");
  const [, , resource, id] = url.pathname.split("/");
  if (!id) return routes[resource](data, url.searchParams);
  const item = data[resource].find(entry => String(entry.id) === id);
  if (!item) throw new HttpError(404);
  return resource === "concerts" ? concertView(item) : {...localize(item), scenes: item.scenes.map(localize)};
}

import { getJson } from "./http.js";

export async function getConcerts({from, to, artistId, district}, signal) {
  const params = new URLSearchParams();
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  if (artistId) params.set("artistId", artistId);
  if (district) params.set("district", district);
  const result = await getJson("/api/concerts" + (params.size ? "?" + params : ""), signal);
  if (!Array.isArray(result)) throw new Error("Invalid concert list");
  return result;
}

export function getConcert(id, signal) {
  return getJson("/api/concerts/" + encodeURIComponent(id), signal);
}

import { getJson } from "./http.js";

export async function getArtists(query, signal) {
  const params = new URLSearchParams();
  if (query) params.set("query", query);
  const result = await getJson("/api/artists" + (params.size ? "?" + params : ""), signal);
  if (!Array.isArray(result)) throw new Error("Invalid artist list");
  return result;
}

import { getJson } from "./http.js";

export async function getLocations({artistId, keyword, district} = {}, signal) {
  const params = new URLSearchParams();
  if (artistId) params.set("artistId", artistId);
  if (keyword) params.set("keyword", keyword);
  if (district) params.set("district", district);
  const result = await getJson("/api/locations" + (params.size ? "?" + params : ""), signal);
  if (!Array.isArray(result)) throw new Error("Invalid location list");
  return result;
}

export function getLocation(id, signal) {
  return getJson("/api/locations/" + encodeURIComponent(id), signal);
}

// Text helpers for filming spot cards, Korean place names (UI direction D1/D2) and translated content (I18N step I2).

import { language, t } from "./i18n.js";

function text(value) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

// Artist, song and extra-video count from the list summary's distinct public videos; null when none is usable.
export function primaryVideo(summary) {
  const videos = Array.isArray(summary?.musicVideos) ? summary.musicVideos : [];
  const first = videos.find(video => text(video?.title));
  if (!first) return null;
  return {artist: text(first.artist?.nameEn), title: text(first.title), more: videos.length - 1};
}

// Published translation from the API's `localized` object for the UI language, otherwise the English value.
function localized(entry) {
  return entry?.localized?.lang === language() ? entry.localized : null;
}

export function localText(entry, field, english) {
  return text(localized(entry)?.[field]) || text(english);
}

export function placeName(place) {
  return localText(place, "name", place?.nameEn);
}

export function sceneDescription(scene) {
  return localText(scene, "description", scene?.descriptionEn);
}

// Notes for a non-English spot detail: English fallback (safety notices stay English) and machine translation.
export function translationNotes(place) {
  if (language() === "en") return [];
  const entries = [place, ...(Array.isArray(place?.scenes) ? place.scenes : [])];
  const english = !text(localized(place)?.name) || Boolean(text(place?.accessNotice))
    || entries.slice(1).some(scene => !text(localized(scene)?.description));
  const machine = entries.some(entry => localized(entry)?.machineTranslated === true);
  return [english && t("content.inEnglish"), machine && t("content.machineTranslated")].filter(Boolean);
}

export function sceneCountLabel(summary) {
  const count = summary?.sceneCount;
  return Number.isInteger(count) && count > 0 ? t("count.scenes", {count}) : null;
}

// Korean name and road address to show locals or paste into Korean map apps; null when neither is known.
export function koreanPlace(place) {
  const name = text(place?.nameKo);
  const address = text(place?.addressKo);
  return name || address ? {name, address} : null;
}

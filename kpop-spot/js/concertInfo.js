import { language, t } from "./i18n.js";

const eventStatuses = new Set(["SCHEDULED", "CANCELLED", "POSTPONED", "UNKNOWN"]);
const dateStatuses = new Set(["UPCOMING", "ONGOING", "ENDED", "DATE_TBD"]);
const label = status => t("status." + status);
const formats = new Map();

// Formatters follow the UI language; UTC keeps the Seoul calendar day that the API sends.
function format(kind) {
  const key = language() + ":" + kind;
  if (!formats.has(key)) {
    formats.set(key, new Intl.DateTimeFormat(language(), kind === "month"
      ? {month: "short", timeZone: "UTC"} : {dateStyle: "medium", timeZone: "UTC"}));
  }
  return formats.get(key);
}

export function verifiedDate(date) {
  return format("date").format(date);
}

export function concertStatuses(concert) {
  return [eventStatuses.has(concert.eventStatus) ? label(concert.eventStatus) : null,
    dateStatuses.has(concert.dateStatus) ? label(concert.dateStatus) : null].filter(Boolean);
}

// Scheduled and upcoming are routine and get a quiet badge; everything else is highlighted.
export function isRoutineStatus(text) {
  return text === label("SCHEDULED") || text === label("UPCOMING");
}

// Cards highlight only states a visitor must notice; a scheduled, upcoming show needs no badge.
export function notableStatus(concert) {
  if (concert.eventStatus !== "SCHEDULED" && eventStatuses.has(concert.eventStatus)) {
    return {label: label(concert.eventStatus), tone: "alert"};
  }
  if (concert.dateStatus === "ONGOING") return {label: t("status.onNow"), tone: "live"};
  if (concert.dateStatus === "ENDED" || concert.dateStatus === "DATE_TBD") {
    return {label: label(concert.dateStatus), tone: "alert"};
  }
  return null;
}

export function concertPeriod({startDate, endDate}) {
  if (!startDate || !endDate) return null;
  // Dates are Seoul calendar days. UTC is used only to preserve the calendar day during formatting.
  const day = date => format("date").format(new Date(date + "T00:00:00Z"));
  return startDate === endDate ? day(startDate) : day(startDate) + " – " + day(endDate);
}

// Month and day of the first Seoul date for the ticket-stub date block; null when the date is not announced.
export function concertDateBlock({startDate}) {
  if (typeof startDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return null;
  const date = new Date(startDate + "T00:00:00Z");
  if (Number.isNaN(date.getTime())) return null;
  return {month: format("month").format(date).toUpperCase(), day: String(date.getUTCDate())};
}

// Today's calendar date in Seoul as YYYY-MM-DD, shifted by whole days, for trip-date presets.
export function seoulDate(now = new Date(), addDays = 0) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(now).map(part => [part.type, part.value]));
  const date = new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day) + addDays));
  return date.toISOString().slice(0, 10);
}

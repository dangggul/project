// UI language (docs/I18N_PLAN.md, step I1). Only fixed UI text is translated here; place names and scene descriptions
// come from the API's `localized` objects (step I2, see placeText.js). Safe to import in Node tests (falls back to English).
import en from "./i18n/en.js";
import ja from "./i18n/ja.js";
import ko from "./i18n/ko.js";
import zhHans from "./i18n/zh-Hans.js";

export const LANGUAGES = [
  {code: "en", name: "English"},
  {code: "ko", name: "한국어"},
  {code: "ja", name: "日本語"},
  {code: "zh-Hans", name: "简体中文"}
];
const catalogues = {en, ko, ja, "zh-Hans": zhHans};
const STORAGE_KEY = "kpopspot.lang";

// Map a BCP 47 tag to a supported UI language, or null. Traditional Chinese is not offered yet, so zh-Hant, zh-TW
// and zh-HK are not mapped to Simplified Chinese.
export function supportedLanguage(tag) {
  if (typeof tag !== "string") return null;
  const value = tag.trim().toLowerCase();
  if (value === "zh" || /^zh-(hans|cn|sg|my)(-|$)/.test(value)) return "zh-Hans";
  if (value.startsWith("zh-")) return null;
  const base = value.split("-")[0];
  return ["en", "ko", "ja"].includes(base) ? base : null;
}

// Order: ?lang= in the URL, the saved choice, the browser's languages, then English.
export function resolveLanguage({search = "", stored = null, preferred = []} = {}) {
  const fromUrl = new URLSearchParams(search).get("lang");
  for (const candidate of [fromUrl, stored, ...preferred]) {
    const language = supportedLanguage(candidate);
    if (language) return language;
  }
  return "en";
}

function readStored() {
  try {
    return globalThis.localStorage?.getItem(STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}

let current = typeof window === "undefined" ? "en" : resolveLanguage({
  search: window.location.search, stored: readStored(), preferred: navigator.languages ?? [navigator.language]
});

export function language() {
  return current;
}

// For tests.
export function setLanguage(code) {
  current = supportedLanguage(code) ?? "en";
}

export function t(key, params = {}) {
  let message = catalogues[current][key] ?? en[key] ?? key;
  if (typeof message === "object") {
    const forms = message;
    message = forms[new Intl.PluralRules(current).select(params.count ?? 0)] ?? forms.other;
  }
  return message.replace(/\{(\w+)\}/g, (match, name) => name in params ? String(params[name]) : match);
}

// Static markup: data-i18n sets text, data-i18n-html sets trusted catalogue markup (links, emphasis),
// data-i18n-attr="aria-label:key;placeholder:key" sets attributes.
export function translatePage(root = document) {
  document.documentElement.lang = current;
  for (const node of root.querySelectorAll("[data-i18n]")) node.textContent = t(node.dataset.i18n);
  for (const node of root.querySelectorAll("[data-i18n-html]")) node.innerHTML = t(node.dataset.i18nHtml);
  for (const node of root.querySelectorAll("[data-i18n-attr]")) {
    for (const pair of node.dataset.i18nAttr.split(";")) {
      const [attribute, key] = pair.split(":").map(part => part.trim());
      if (attribute && key) node.setAttribute(attribute, t(key));
    }
  }
  for (const node of root.querySelectorAll("[data-i18n-if-translated]")) node.hidden = current === "en" || !t(node.dataset.i18nIfTranslated);
}

// The header language menu. Choosing a language saves it and reloads with ?lang= so shared links keep it.
export function languageMenu() {
  const select = document.querySelector("#lang-select");
  if (!select) return;
  select.replaceChildren(...LANGUAGES.map(({code, name}) => {
    const option = new Option(name, code, false, code === current);
    option.lang = code;
    return option;
  }));
  select.addEventListener("change", () => {
    try {
      localStorage.setItem(STORAGE_KEY, select.value);
    } catch {
      // Private mode: the URL still carries the choice.
    }
    const url = new URL(window.location.href);
    url.searchParams.set("lang", select.value);
    window.location.assign(url);
  });
}

export function districtName(district) {
  return typeof district === "string" && Object.hasOwn(en, "district." + district) ? t("district." + district) : district;
}

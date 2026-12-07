import { getArtists } from "../api/artistsApi.js";
import { seoulDate } from "../concertInfo.js";
import { districtName, t } from "../i18n.js";
import { positiveId } from "../urlState.js";
import { element, latestRequest } from "./states.js";

const seoulDistricts = [
  "Dobong-gu", "Dongdaemun-gu", "Dongjak-gu", "Eunpyeong-gu", "Gangbuk-gu",
  "Gangdong-gu", "Gangnam-gu", "Gangseo-gu", "Geumcheon-gu", "Guro-gu",
  "Gwanak-gu", "Gwangjin-gu", "Jongno-gu", "Jung-gu", "Jungnang-gu",
  "Mapo-gu", "Nowon-gu", "Seocho-gu", "Seodaemun-gu", "Seongbuk-gu",
  "Seongdong-gu", "Songpa-gu", "Yangcheon-gu", "Yeongdeungpo-gu", "Yongsan-gu"
];
// Published filming spots outside Seoul, roughly north to south. Add a value here and in every i18n catalogue
// when a content batch introduces a new district.
const outsideSeoul = [
  "Incheon Yeongjong-gu", "Paju-si", "Yangju-si", "Siheung-si", "Hwaseong-si", "Yongin-si", "Yangpyeong-gun",
  "Yangyang-gun", "Samcheok-si", "Jecheon-si", "Cheonan-si", "Gokseong-gun", "Gwangyang-si", "Yeongdeok-gun",
  "Ulleung-gun", "Hapcheon-gun", "Daegu Jung-gu", "Busan Dong-gu", "Busan Haeundae-gu", "Jeju-si", "Seogwipo-si"
];
const districts = [...seoulDistricts, ...outsideSeoul];
const CHIP_LIMIT = 6;

function addDistrictOptions(select) {
  for (const [label, names] of [["district.group.seoul", seoulDistricts], ["district.group.outside", outsideSeoul]]) {
    const group = document.createElement("optgroup");
    group.label = t(label);
    for (const name of names) group.append(new Option(districtName(name), name));
    select.append(group);
  }
}

export function filters(onChange) {
  const form = document.querySelector("#filters");
  const keyword = document.querySelector("#keyword");
  const from = document.querySelector("#from");
  const to = document.querySelector("#to");
  const dateError = document.querySelector("#date-error");
  const dateFields = [...form.querySelectorAll("[data-concert-filter]")];
  const district = document.querySelector("#district");
  const artistButton = document.querySelector("#artist-filter");
  const picker = document.querySelector("#artist-picker");
  const artistQuery = document.querySelector("#artist-query");
  const artistOptions = document.querySelector("#artist-options");
  const artistStatus = document.querySelector("#artist-status");
  const chips = document.querySelector("#artist-chips");
  const presets = [...form.querySelectorAll("[data-preset]")];
  const requests = latestRequest();
  let artistId = null;
  let artistName = null;
  let chipArtists = [];
  let timer;

  // Quick picks: "All" and the first artists by name; "More artists" opens the search picker for the rest.
  function renderChips() {
    const nodes = [];
    const all = element("button", "chip", t("artist.all"));
    all.type = "button";
    all.setAttribute("aria-pressed", String(artistId === null));
    all.addEventListener("click", () => selectArtist(null, false));
    nodes.push(all);
    const shown = chipArtists.slice(0, CHIP_LIMIT);
    if (artistId && !shown.some(artist => positiveId(artist.id) === artistId)) {
      shown.push({id: artistId, nameEn: artistName ?? t("artist.selected")});
    }
    for (const artist of shown) {
      const chip = element("button", "chip", artist.nameEn);
      chip.type = "button";
      chip.setAttribute("aria-pressed", String(positiveId(artist.id) === artistId));
      chip.addEventListener("click", () => selectArtist(positiveId(artist.id) === artistId ? null : artist, false));
      nodes.push(chip);
    }
    artistButton.textContent = t(chipArtists.length > CHIP_LIMIT || !chipArtists.length ? "artist.more" : "artist.search");
    chips.replaceChildren(...nodes, artistButton);
  }

  function syncPresets() {
    for (const button of presets) {
      const days = Number(button.dataset.preset);
      const today = seoulDate();
      button.setAttribute("aria-pressed", String(from.value === today && to.value === seoulDate(new Date(), days - 1)));
    }
  }

  getArtists("").then(artists => {
    chipArtists = artists.filter(artist => positiveId(artist?.id) && typeof artist.nameEn === "string");
    const selected = chipArtists.find(artist => positiveId(artist.id) === artistId);
    if (selected) artistName = selected.nameEn;
    renderChips();
  }).catch(() => renderChips());

  addDistrictOptions(district);

  function closePicker(returnFocus = false) {
    clearTimeout(timer);
    requests.cancel();
    if (picker.hidden) return;
    picker.hidden = true;
    artistButton.setAttribute("aria-expanded", "false");
    if (returnFocus) artistButton.focus();
  }

  function selectArtist(artist, fromPicker = true) {
    artistId = artist ? positiveId(artist.id) : null;
    artistName = artist?.nameEn ?? null;
    closePicker(fromPicker);
    renderChips();
    if (!fromPicker) {
      const pressed = chips.querySelector('[aria-pressed="true"]');
      pressed?.focus();
    }
    onChange();
  }

  function addOption(name, onSelect) {
    const item = element("li");
    const button = element("button", null, name);
    button.type = "button";
    button.addEventListener("click", onSelect);
    item.append(button);
    artistOptions.append(item);
  }

  function resetOptions() {
    artistOptions.replaceChildren();
    if (artistId) addOption(t("artist.allArtists"), () => selectArtist(null));
  }

  async function loadArtists() {
    const request = requests.start();
    artistStatus.textContent = t("artist.loading");
    resetOptions();
    try {
      const artists = await getArtists(artistQuery.value.trim(), request.signal);
      if (!request.isCurrent()) return;
      const matches = artists.filter(artist => positiveId(artist?.id) && typeof artist.nameEn === "string");
      artistStatus.textContent = matches.length ? "" : t("artist.none");
      for (const artist of matches) addOption(artist.nameEn, () => selectArtist(artist));
    } catch {
      if (!request.isCurrent()) return;
      artistStatus.textContent = t("artist.error");
      addOption(t("common.tryAgain"), loadArtists);
    }
  }

  artistButton.addEventListener("click", () => {
    if (!picker.hidden) {
      closePicker();
      return;
    }
    artistQuery.value = "";
    picker.hidden = false;
    artistButton.setAttribute("aria-expanded", "true");
    artistQuery.focus();
    loadArtists();
  });
  artistQuery.addEventListener("input", () => {
    clearTimeout(timer);
    requests.cancel();
    resetOptions();
    artistStatus.textContent = t("artist.loading");
    timer = setTimeout(loadArtists, 280);
  });
  picker.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      event.preventDefault();
      closePicker(true);
    }
  });
  document.addEventListener("pointerdown", event => {
    if (!picker.contains(event.target) && !artistButton.contains(event.target)) closePicker();
  });
  artistButton.parentElement.addEventListener("focusout", event => {
    if (event.relatedTarget && !artistButton.parentElement.contains(event.relatedTarget)) closePicker();
  });
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (picker.contains(document.activeElement)) {
      clearTimeout(timer);
      loadArtists();
      return;
    }
    onChange();
  });
  keyword?.addEventListener("input", () => onChange(true));
  from.addEventListener("change", () => { syncPresets(); onChange(); });
  to.addEventListener("change", () => { syncPresets(); onChange(); });
  for (const button of presets) {
    button.addEventListener("click", () => {
      const days = Number(button.dataset.preset);
      const active = button.getAttribute("aria-pressed") === "true";
      from.value = active ? "" : seoulDate();
      to.value = active ? "" : seoulDate(new Date(), days - 1);
      syncPresets();
      onChange();
    });
  }
  district.addEventListener("change", () => onChange());
  form.addEventListener("reset", event => {
    event.preventDefault();
    if (keyword) keyword.value = "";
    from.value = "";
    to.value = "";
    district.value = "";
    artistQuery.value = "";
    artistId = null;
    artistName = null;
    closePicker();
    renderChips();
    syncPresets();
    onChange();
  });

  return {
    restore(values) {
      if (keyword) keyword.value = values.keyword.slice(0, 120);
      from.value = values.from;
      to.value = values.to;
      district.value = districts.includes(values.district) ? values.district : "";
      artistId = positiveId(values.artistId);
      artistName = chipArtists.find(artist => positiveId(artist.id) === artistId)?.nameEn ?? null;
      closePicker();
      renderChips();
      syncPresets();
    },
    setMode(mode) {
      form.dataset.mode = mode;
      if (keyword) keyword.closest(".field").hidden = mode === "concerts";
      for (const field of dateFields) field.hidden = mode === "filming";
      from.disabled = to.disabled = mode === "filming";
    },
    read() {
      const datesEnabled = !from.disabled;
      let error = "";
      if (datesEnabled && (!from.validity.valid || !to.validity.valid)) {
        error = t("dates.invalid");
      } else if (datesEnabled && from.value && to.value && from.value > to.value) {
        error = t("dates.order");
      }
      const active = (district.value ? 1 : 0) + (datesEnabled && (from.value || to.value) ? 1 : 0);
      const toggle = document.querySelector("#toggle-filters");
      toggle.textContent = active ? t("filters.toggleCount", {count: active}) : t("filters.toggle");
      dateError.textContent = error;
      dateError.hidden = !error;
      for (const field of [from, to]) field.setAttribute("aria-invalid", String(Boolean(error)));
      return {artistId, keyword: keyword?.value.trim(), district: district.value,
        from: datesEnabled ? from.value : "", to: datesEnabled ? to.value : "", dateError: error};
    }
  };
}

import { concertDateBlock, concertPeriod, notableStatus } from "../concertInfo.js";
import { districtName, t } from "../i18n.js";
import { placeName, primaryVideo, sceneCountLabel } from "../placeText.js";
import { icon } from "./icons.js";
import { element } from "./states.js";

export function locationList(onSelect, onReset) {
  const list = document.querySelector("#location-list");
  const results = document.querySelector("#result-body");
  const count = document.querySelector("#result-count");
  const announcement = document.querySelector("#list-announcement");
  const state = document.querySelector("#list-state");
  const message = document.querySelector("#list-message");
  const retry = document.querySelector("#list-retry");
  const buttons = new Map();
  const reset = element("button", "secondary-button", t("filters.clear"));
  reset.type = "button";
  reset.hidden = true;
  reset.addEventListener("click", onReset);
  retry.after(reset);

  function showState(text, busy = false, onRetry = null, empty = false) {
    list.replaceChildren();
    buttons.clear();
    count.hidden = true;
    results.setAttribute("aria-busy", String(busy));
    state.hidden = false;
    message.textContent = text;
    announcement.textContent = text;
    retry.hidden = !onRetry;
    retry.onclick = onRetry;
    reset.hidden = busy || onRetry !== null || !empty;
  }

  // Spot: dark scene tile, artist eyebrow, song title, place line. Concert: date stub, artists, title, venue line.
  function tile(concert, item) {
    const box = element("span", concert ? "card-tile date-tile" : "card-tile scene-tile");
    box.setAttribute("aria-hidden", "true");
    if (concert) {
      const date = concertDateBlock(item);
      box.append(element("small", null, date?.month ?? t("date.placeholder")), element("b", null, date?.day ?? t("date.tba")));
    } else {
      box.append(icon("play"), element("small", null, sceneCountLabel(item) ?? t("card.scenes")));
    }
    return box;
  }

  function placeLine(text) {
    const line = element("small", "card-place");
    line.append(icon("pin"), element("span", null, text));
    return line;
  }

  function card({key, kind, item}, selectedKey) {
    const concert = kind === "concert";
    const li = element("li");
    const button = element("button", concert ? "location-button concert-card" : "location-button");
    button.type = "button";
    button.setAttribute("aria-controls", "location-panel");
    button.setAttribute("aria-pressed", String(key === selectedKey));
    const label = element("span", "card-text");
    if (concert) {
      const artists = (item.artists ?? []).map(artist => artist?.nameEn).filter(Boolean).join(", ");
      if (artists) label.append(element("small", "card-eyebrow", artists));
      label.append(element("strong", "card-title", item.title));
      const where = [concertPeriod(item), placeName(item.venue)].filter(Boolean).join(" · ");
      if (where) label.append(placeLine(where));
      const status = notableStatus(item);
      if (status) label.append(element("small", "card-status " + status.tone, status.label));
    } else {
      const video = primaryVideo(item);
      if (video?.artist) label.append(element("small", "card-eyebrow", video.artist));
      const title = element("strong", "card-title card-scene", video?.title ?? placeName(item));
      if (video?.more > 0) title.append(" ", element("span", "card-more", t("card.moreVideos", {count: video.more})));
      label.append(title, placeLine([video ? placeName(item) : null, districtName(item.district)].filter(Boolean).join(" · ")));
    }
    button.append(tile(concert, item), label, icon("chevron", "icon card-chevron"));
    button.addEventListener("click", () => onSelect(key));
    buttons.set(key, button);
    li.append(button);
    return li;
  }

  return {
    showState,
    showUpdating() {
      results.setAttribute("aria-busy", "true");
      announcement.textContent = t("results.updating");
    },
    render(groups, selectedKey, onRetry) {
      const size = groups.reduce((total, group) => total + group.entries.length, 0);
      if (groups.length === 1 && !size) {
        const [group] = groups;
        showState(group.message, false, group.retry ? onRetry : null, group.empty);
        return;
      }
      results.setAttribute("aria-busy", "false");
      state.hidden = true;
      retry.onclick = null;
      count.textContent = t(groups.length > 1 ? "count.results" : groups[0].kind === "concert" ? "count.concerts" : "count.spots",
        {count: size});
      count.hidden = false;
      announcement.textContent = [t("results.found", {count: count.textContent}), ...groups.filter(group => !group.entries.length)
        .map(group => group.message)].join(". ");
      const items = document.createDocumentFragment();
      buttons.clear();
      for (const group of groups) {
        if (groups.length === 1) {
          for (const entry of group.entries) items.append(card(entry, selectedKey));
          continue;
        }
        const section = element("li", "result-group");
        section.append(element("h4", "group-title", t(group.kind === "concert" ? "results.title.concerts" : "results.title.filming")));
        if (group.entries.length) {
          const rows = element("ul", "location-list");
          for (const entry of group.entries) rows.append(card(entry, selectedKey));
          section.append(rows);
        } else {
          section.append(element("p", "detail-meta", group.message));
          if (group.retry) {
            const button = element("button", "secondary-button", t("common.tryAgain"));
            button.type = "button";
            button.addEventListener("click", onRetry);
            section.append(button);
          }
        }
        items.append(section);
      }
      list.replaceChildren(items);
    },
    select(key) {
      for (const [id, button] of buttons) button.setAttribute("aria-pressed", String(id === key));
    },
    focus(key) {
      (buttons.get(key) ?? document.querySelector("#results-title")).focus();
    }
  };
}

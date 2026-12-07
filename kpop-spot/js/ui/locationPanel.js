import { concertDateBlock, concertPeriod, concertStatuses, isRoutineStatus, verifiedDate } from "../concertInfo.js";
import { coordinatesOf } from "../coordinates.js";
import { directionsUrl, httpsUrl, isYouTube, kakaoDirectionsUrl, youtubeScene } from "../links.js";
import { districtName, language, t } from "../i18n.js";
import { koreanPlace, placeName, sceneDescription, translationNotes } from "../placeText.js";
import { icon } from "./icons.js";
import { element } from "./states.js";


function appendLink(row, label, url, {className = null, iconName = "external", accessibleName = null} = {}) {
  if (!url) return null;
  const link = element("a", className);
  if (iconName) link.append(icon(iconName));
  link.append(label);
  link.href = url.href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  if (accessibleName) link.setAttribute("aria-label", accessibleName);
  row.append(link);
  return link;
}

function appendCopy(row, label, value) {
  if (!value || !navigator.clipboard) return;
  const button = element("button", "secondary-button");
  button.append(icon("copy"), label);
  button.type = "button";
  const status = element("span", "copy-status");
  status.setAttribute("role", "status");
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(value());
      status.textContent = t("detail.copied");
    } catch {
      status.textContent = t("detail.copyUnavailable");
    }
  });
  row.append(button, status);
}

function appendDirections(parent, place) {
  const coordinates = coordinatesOf(place);
  if (!coordinates) return;
  const row = element("div", "directions");
  appendLink(row, t("directions.google"), directionsUrl(coordinates),
    {className: "button primary", iconName: "navigate", accessibleName: t("directions.googleLabel")});
  appendLink(row, t("directions.kakao"), kakaoDirectionsUrl(koreanPlace(place)?.name ?? place.nameEn, coordinates),
    {className: "button", iconName: "navigate", accessibleName: t("directions.kakaoLabel")});
  if (row.childElementCount) parent.append(row);
}

// Korean name and address to show taxi drivers and locals, or paste into Korean map apps.
function appendKorean(parent, place) {
  const korean = koreanPlace(place);
  if (!korean) return;
  const box = element("div", "korean-place");
  box.append(element("p", "korean-place-label", t("korean.label")));
  if (korean.name) {
    const name = element("p", "korean-name", korean.name);
    name.lang = "ko";
    box.append(name);
  }
  if (korean.address) {
    const address = element("p", "korean-address", korean.address);
    address.lang = "ko";
    box.append(address);
    const links = element("div", "detail-links");
    appendCopy(links, t("korean.copy"), () => korean.address);
    if (links.childElementCount) box.append(links);
  }
  parent.append(box);
}

function verifiedBadge(value, labelKey = "detail.verified") {
  if (typeof value !== "string" || !value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const badge = element("time", "verified-badge");
  badge.dateTime = value;
  badge.title = t("detail.checked", {time: value.replace("T", " ").replace(/\.\d+/, "").replace("Z", " UTC")});
  badge.append(icon("check"), t(labelKey, {date: verifiedDate(date)}));
  return badge;
}

function sectionTitle(text) {
  return element("h3", "section-title", text);
}

function timecode(seconds) {
  return String(Math.floor(seconds / 60)).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
}

// The scene is the product: a dark "stage" whose 16:9 screen shows the verified start time and, on request,
// the official player in the same box so nothing below it moves.
function sceneCard(scene, togglePlayer) {
  const card = element("li", "scene-card");
  const video = scene.musicVideo;
  const screen = element("div", "scene-screen");
  const hasStart = Number.isInteger(scene.startSeconds) && scene.startSeconds >= 0;
  const idle = element("div", "scene-idle");
  if (hasStart) {
    idle.append(element("p", "timecode-label", t("scene.startsAt")), element("p", "timecode", timecode(scene.startSeconds)));
  }
  screen.append(idle);

  const info = element("div", "scene-info");
  const heading = element("div", "scene-song");
  heading.append(element("h3", null, video.title), element("p", "scene-artist", video.artist.nameEn));
  info.append(heading, element("p", "scene-description", sceneDescription(scene)));
  const foot = element("div", "scene-foot");
  const badge = verifiedBadge(scene.lastVerifiedAt, "detail.sceneVerified");
  if (badge) foot.append(badge);
  const {official, embed} = youtubeScene(video, scene.startSeconds, language());
  appendLink(foot, isYouTube(official) ? t("scene.youtube") : t("scene.official"), official);
  appendLink(foot, t("scene.source"), httpsUrl(scene.sourceUrl));

  if (embed) {
    const button = element("button", "play-button");
    button.type = "button";
    button.setAttribute("aria-label", t("scene.playLabel", {title: video.title}));
    button.setAttribute("aria-expanded", "false");
    button.append(icon("play"), element("span", null, t("scene.play")));
    idle.append(button, element("p", "scene-note", t("scene.note")));
    const player = element("div", "scene-player");
    screen.append(player);
    button.addEventListener("click", () => togglePlayer(embed, video.title, button, player));
  }
  info.append(foot);
  card.append(screen, info);
  return card;
}

function setPlayerButton(button, playing, title) {
  button.lastChild.textContent = t(playing ? "scene.close" : "scene.play");
  button.setAttribute("aria-label", t(playing ? "scene.closeLabel" : "scene.playLabel", {title}));
  button.setAttribute("aria-expanded", String(playing));
}

function renderLocation(content, place) {
  let activePlayer;
  const scenes = element("section", "scenes-section");
  scenes.append(sectionTitle(t("scene.heading", {count: place.scenes?.length ?? 1})));
  const list = element("ul", "scenes");
  for (const scene of place.scenes ?? []) {
    list.append(sceneCard(scene, (url, title, button, player) => {
      const wasActive = activePlayer?.button === button;
      if (activePlayer) {
        const {player: oldPlayer, button: oldButton, idle, title: oldTitle, note} = activePlayer;
        oldPlayer.replaceChildren();
        note.remove();
        oldPlayer.closest(".scene-screen").classList.remove("is-playing");
        idle.insertBefore(oldButton, idle.querySelector(".scene-note"));
        setPlayerButton(oldButton, false, oldTitle);
        activePlayer = undefined;
        if (wasActive) oldButton.focus({preventScroll: true});
      }
      if (wasActive) return;
      const frame = element("iframe");
      frame.title = t("scene.frameTitle", {title});
      frame.src = url.href;
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
      frame.allowFullscreen = true;
      player.append(frame);
      const screen = player.closest(".scene-screen");
      screen.classList.add("is-playing");
      const idle = button.parentElement;
      const foot = screen.parentElement.querySelector(".scene-foot");
      const note = element("p", "player-note", t("scene.playerNote"));
      foot.before(note);
      foot.prepend(button);
      setPlayerButton(button, true, title);
      button.focus({preventScroll: true});
      activePlayer = {button, player, title, idle, note};
    }));
  }
  scenes.append(list);

  const visit = element("section", "visit-section");
  visit.append(sectionTitle(t("visit.heading")));
  appendDirections(visit, place);
  appendKorean(visit, place);
  if (place.addressEn) {
    const address = element("p", "english-address", place.addressEn);
    visit.append(address);
  }
  if (place.accessNotice) {
    const notice = element("p", "access-notice");
    notice.append(icon("info"), element("span", null, place.accessNotice));
    visit.append(notice);
  }
  const meta = element("div", "detail-links meta-row");
  const badge = verifiedBadge(place.lastVerifiedAt, "detail.placeVerified");
  if (badge) meta.append(badge);
  appendLink(meta, t("visit.info"), httpsUrl(place.sourceUrl));
  if (place.addressEn) appendCopy(meta, t("visit.copyAddress"), () => place.addressEn);
  if (meta.childElementCount) visit.append(meta);
  const notes = translationNotes(place).map(note => element("p", "detail-meta translation-status", note));
  content.replaceChildren(...notes, scenes, visit);
}

function renderConcert(content, concert) {
  const when = element("section", "concert-when");
  const date = concertDateBlock(concert);
  const stub = element("div", "date-stub");
  stub.setAttribute("aria-hidden", "true");
  stub.append(element("small", null, date?.month ?? t("date.placeholder")), element("b", null, date?.day ?? t("date.tba")));
  const text = element("div", "concert-when-text");
  const period = concertPeriod(concert);
  text.append(element("p", "concert-period", period ? t("concert.seoulDates", {period}) : t("concert.newDateTba")));
  if (concert.timeNote) text.append(element("p", "concert-times", concert.timeNote));
  if (concert.timeZone) text.append(element("p", "detail-meta", t("concert.timeZone", {zone: concert.timeZone})));
  const statuses = element("div", "status-badges");
  for (const label of concertStatuses(concert)) {
    statuses.append(element("span", isRoutineStatus(label) ? "concert-status" : "concert-status alert", label));
  }
  text.append(statuses);
  when.append(stub, text);

  const cast = element("section", "concert-detail-section");
  cast.append(sectionTitle(t("concert.artists")),
    element("p", "concert-artists", concert.artists.map(artist => artist.nameEn).join(", ")));

  const venue = element("section", "concert-detail-section visit-section");
  venue.append(sectionTitle(t("concert.venue")), element("p", "venue-name", placeName(concert.venue)));
  if (concert.venue.addressEn) venue.append(element("p", "english-address", concert.venue.addressEn));
  appendDirections(venue, concert.venue);
  appendKorean(venue, concert.venue);
  const venueMeta = element("div", "detail-links meta-row");
  const venueBadge = verifiedBadge(concert.venue.lastVerifiedAt, "detail.venueVerified");
  if (venueBadge) venueMeta.append(venueBadge);
  appendLink(venueMeta, t("concert.venueSource"), httpsUrl(concert.venue.sourceUrl));
  if (venueMeta.childElementCount) venue.append(venueMeta);

  const evidence = element("section", "concert-detail-section");
  evidence.append(sectionTitle(t("concert.official")));
  const links = element("div", "detail-links meta-row");
  const badge = verifiedBadge(concert.lastVerifiedAt);
  if (badge) links.append(badge);
  appendLink(links, t("concert.officialEvent"), httpsUrl(concert.officialUrl));
  appendLink(links, t("concert.tickets"), httpsUrl(concert.ticketUrl));
  appendLink(links, t("concert.source"), httpsUrl(concert.sourceUrl));
  if (links.childElementCount) evidence.append(links);
  evidence.append(element("p", "detail-meta", t("concert.change")));
  content.replaceChildren(when, cast, venue, evidence);
}

export function detailsPanel(onClose) {
  const panel = document.querySelector("#location-panel");
  const kicker = document.querySelector("#detail-kicker");
  const title = document.querySelector("#detail-title");
  const subtitle = document.querySelector("#detail-subtitle");
  const status = document.querySelector("#detail-status");
  const content = document.querySelector("#detail-content");
  document.querySelector("#detail-close").addEventListener("click", onClose);
  panel.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      onClose();
    }
  });

  function heading(kind, text, district = null, korean = null) {
    panel.dataset.kind = kind;
    kicker.textContent = [t(kind === "concert" ? "detail.concert" : "detail.spot"), districtName(district)].filter(Boolean).join(" · ");
    title.textContent = text;
    subtitle.textContent = korean ?? "";
    subtitle.hidden = !korean;
  }

  return {
    hide() {
      panel.hidden = true;
      content.replaceChildren();
      status.textContent = "";
    },
    showState(kind, message, onRetry = null) {
      panel.hidden = false;
      heading(kind, t(kind === "concert" ? "detail.concertDetails" : "detail.spotDetails"));
      status.textContent = message;
      content.replaceChildren();
      if (onRetry) {
        const button = element("button", "secondary-button", t("common.tryAgain"));
        button.type = "button";
        button.addEventListener("click", onRetry);
        content.append(button);
      }
    },
    focus() {
      title.focus({preventScroll: true});
    },
    render(kind, detail) {
      if (kind === "concert") heading(kind, detail.title, detail.venue?.district);
      else heading(kind, placeName(detail), detail.district, placeName(detail) === detail.nameEn ? koreanPlace(detail)?.name : detail.nameEn);
      status.textContent = "";
      if (kind === "concert") renderConcert(content, detail);
      else renderLocation(content, detail);
      const share = element("div", "detail-links share-links");
      appendCopy(share, t(kind === "concert" ? "detail.copyConcertLink" : "detail.copyPlaceLink"), () => window.location.href);
      if (share.childElementCount) content.append(share);
    }
  };
}

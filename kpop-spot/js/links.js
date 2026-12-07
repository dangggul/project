export function httpsUrl(raw) {
  if (typeof raw !== "string" || !/^https:\/\//i.test(raw)) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}

export function directionsUrl(coordinates) {
  const url = new URL("https://www.google.com/maps/dir/");
  url.search = new URLSearchParams({api: "1", destination: coordinates.join(",")});
  return url;
}

export function kakaoDirectionsUrl(name, coordinates) {
  const destination = [encodeURIComponent(name), ...coordinates].join(",");
  return new URL("https://map.kakao.com/link/to/" + destination);
}

const youtubeHosts = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"]);

// YouTube player UI and caption language for the UI language (documented hl / cc_lang_pref parameters).
const youtubeLanguages = {ko: "ko", ja: "ja", "zh-Hans": "zh-CN"};

export function youtubeScene(video, startSeconds, uiLanguage = "en") {
  const official = httpsUrl(video.officialUrl);
  if (!official || !youtubeHosts.has(official.hostname)) return {official, embed: null};
  const id = video.youtubeVideoId;
  const parts = official.pathname.split("/");
  const officialId = official.hostname === "youtu.be" ? parts[1]
    : official.pathname === "/watch" ? official.searchParams.get("v")
    : ["embed", "shorts"].includes(parts[1]) ? parts[2] : null;
  if (typeof id !== "string" || !/^[A-Za-z0-9_-]{11}$/.test(id)
      || officialId !== id || !Number.isInteger(startSeconds) || startSeconds < 0) {
    return {official, embed: null};
  }

  official.searchParams.set("t", startSeconds + "s");
  const embed = new URL("https://www.youtube-nocookie.com/embed/" + id);
  embed.search = new URLSearchParams({start: String(startSeconds), autoplay: "1", playsinline: "1"});
  const player = youtubeLanguages[uiLanguage];
  if (player) {
    embed.searchParams.set("hl", player);
    embed.searchParams.set("cc_lang_pref", player);
  }
  return {official, embed};
}

export function isYouTube(url) {
  return url !== null && youtubeHosts.has(url.hostname);
}

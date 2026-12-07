// Inline stroke icons (24px grid). Decorative only: every icon is aria-hidden and paired with visible text or a label.
const NS = "http://www.w3.org/2000/svg";
const shapes = {
  play: [["path", {d: "M7 4.8v14.4a1 1 0 0 0 1.5.86l11.6-7.2a1 1 0 0 0 0-1.72L8.5 3.94A1 1 0 0 0 7 4.8z"}]],
  pin: [["path", {d: "M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"}], ["circle", {cx: 12, cy: 9.5, r: 2.5}]],
  ticket: [["path", {d: "M3 8V6h18v2a2 2 0 0 0 0 4v6H3v-6a2 2 0 0 0 0-4z"}]],
  check: [["path", {d: "M12 2.5 14.6 4.4l3.2-.1 1 3 2.6 1.9-1 3.1 1 3-2.6 1.9-1 3-3.2-.1L12 21.5l-2.6-1.9-3.2.1-1-3L2.6 14.9l1-3-1-3.1 2.6-1.9 1-3 3.2.1z"}],
    ["path", {d: "m8.5 12 2.4 2.4 4.6-4.8"}]],
  external: [["path", {d: "M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"}]],
  info: [["circle", {cx: 12, cy: 12, r: 9}], ["path", {d: "M12 11v5M12 8h.01"}]],
  copy: [["rect", {x: 9, y: 9, width: 11, height: 11, rx: 2}], ["path", {d: "M5 15V5a1 1 0 0 1 1-1h10"}]],
  navigate: [["path", {d: "M3 11 21 3l-8 18-2-8z"}]],
  chevron: [["path", {d: "m9 6 6 6-6 6"}]],
  close: [["path", {d: "M6 6l12 12M18 6 6 18"}]],
  link: [["path", {d: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"}]]
};

export function icon(name, className = "icon") {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.setAttribute("class", className + (name === "play" ? " icon-solid" : ""));
  for (const [tag, attributes] of shapes[name]) {
    const shape = document.createElementNS(NS, tag);
    for (const [key, value] of Object.entries(attributes)) shape.setAttribute(key, String(value));
    svg.append(shape);
  }
  return svg;
}

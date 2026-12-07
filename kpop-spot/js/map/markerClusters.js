// Screen-space grouping of pins that would overlap at the current zoom (UI task U4). Pure, so it runs in Node tests.
// points: [{key, x, y}] in pixels. Returns arrays of keys; points closer than `distance` end up in the same group,
// including chains (A near B, B near C).
export function overlappingGroups(points, distance) {
  const parent = points.map((_, index) => index);
  const root = index => {
    while (parent[index] !== index) index = parent[index] = parent[parent[index]];
    return index;
  };
  for (let a = 0; a < points.length; a++) {
    for (let b = a + 1; b < points.length; b++) {
      if (Math.hypot(points[a].x - points[b].x, points[a].y - points[b].y) < distance) parent[root(b)] = root(a);
    }
  }
  const groups = new Map();
  points.forEach((point, index) => {
    const key = root(index);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(point.key);
  });
  return [...groups.values()];
}

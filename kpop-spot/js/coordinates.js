export function coordinatesOf(place) {
  const {latitude, longitude} = place;
  if (typeof latitude === "number" && Number.isFinite(latitude) && Math.abs(latitude) <= 90
      && typeof longitude === "number" && Number.isFinite(longitude) && Math.abs(longitude) <= 180) {
    return [latitude, longitude];
  }
  return null;
}

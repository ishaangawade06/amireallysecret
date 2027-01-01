export const LOCATION_NOTIFICATION = { title: "Secret App", message: "Hi 👋🏻 · Location sharing is on" };
export function distanceMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = Math.PI / 180, dlat = (b.lat-a.lat)*rad, dlng = (b.lng-a.lng)*rad;
  const h = Math.sin(dlat/2)**2 + Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dlng/2)**2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0,1-h)));
}
export function isPaused(until: string | null | undefined, now = Date.now()) { return !!until && new Date(until).getTime()>now; }
export function movement(speed: number | null | undefined) { return speed == null ? "Movement unknown" : speed > 0.5 ? `Moving · ${Math.round(speed*3.6)} km/h` : "Still"; }
export function historyWindow(localTime: string, now = Date.now()) {
  const target = new Date(localTime).getTime();
  if (!Number.isFinite(target) || target>now || target<now-7*86400000) throw new Error("Choose a time within the last seven days.");
  return { target, start: new Date(target-5*60000).toISOString(), end: new Date(target+5*60000).toISOString() };
}
export function nearestPoint<T extends { recorded_at: string }>(points: T[], target: number) {
  return points.reduce<T | undefined>((best,p) => !best || Math.abs(new Date(p.recorded_at).getTime()-target)<Math.abs(new Date(best.recorded_at).getTime()-target) ? p : best, undefined);
}

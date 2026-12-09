// Distances and place lookup. Geocoding uses OpenStreetMap Nominatim (max 1 request a second, cached).
export function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad, dLng = (bLng - aLng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export const validLatLng = (lat: unknown, lng: unknown) =>
  typeof lat === "number" && typeof lng === "number" && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

export type Place = { lat: number; lng: number; label: string };
const cache = new Map<string, Place[]>();
let last = 0;

export async function geocode(q: string): Promise<Place[]> {
  const key = q.trim().toLowerCase();
  if (!key) return [];
  if (cache.has(key)) return cache.get(key)!;
  const wait = last + 1100 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  last = Date.now();
  const res = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=${encodeURIComponent(q)}`, {
    headers: { "user-agent": "Legwork/1.0 (+https://github.com/Rampop01/legwork)", "accept-language": "en" },
  });
  if (!res.ok) throw new Error(`geocoder said ${res.status}`);
  const rows = (await res.json()) as { lat: string; lon: string; display_name: string }[];
  const out = rows.map((r) => ({ lat: Number(r.lat), lng: Number(r.lon), label: r.display_name }));
  cache.set(key, out);
  return out;
}

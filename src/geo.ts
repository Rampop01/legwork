// Distances and place lookup. Geocoding: OpenStreetMap Nominatim (max 1 request a second), then Photon, then Open-Meteo; cached.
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

const UA = { "user-agent": "Legwork/1.0 (+https://github.com/Rampop01/legwork)", "accept-language": "en" };

async function nominatim(q: string): Promise<Place[]> {
  const wait = last + 1100 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  last = Date.now();
  const res = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=${encodeURIComponent(q)}`, { headers: UA, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`nominatim said ${res.status}`);
  const rows = (await res.json()) as { lat: string; lon: string; display_name: string }[];
  return rows.map((r) => ({ lat: Number(r.lat), lng: Number(r.lon), label: r.display_name }));
}

async function photon(q: string): Promise<Place[]> {
  const res = await fetch(`https://photon.komoot.io/api/?limit=5&q=${encodeURIComponent(q)}`, { headers: UA, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`photon said ${res.status}`);
  const { features } = (await res.json()) as { features: { geometry: { coordinates: [number, number] }; properties: Record<string, string> }[] };
  return features.map((f) => {
    const p = f.properties;
    const label = [p.name, p.street, p.district, p.city, p.state, p.country].filter((x, i, a) => x && a.indexOf(x) === i).join(", ");
    return { lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0], label };
  });
}

// Open-Meteo knows towns and districts, not streets: search the first part, prefer hits matching the rest.
async function openMeteo(q: string): Promise<Place[]> {
  const [name, ...rest] = q.split(",").map((x) => x.trim()).filter(Boolean);
  if (!name) return [];
  const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=10&language=en&name=${encodeURIComponent(name)}`, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`open-meteo said ${res.status}`);
  const { results = [] } = (await res.json()) as { results?: Record<string, any>[] };
  const hint = rest.join(" ").toLowerCase();
  const score = (r: Record<string, any>) => [r.admin3, r.admin2, r.admin1, r.country, r.country_code].filter((x) => x && hint.includes(String(x).toLowerCase())).length;
  return results
    .map((r) => ({ r, s: score(r) }))
    .sort((a, b) => b.s - a.s)
    .slice(0, 5)
    .map(({ r }) => ({ lat: r.latitude, lng: r.longitude, label: [r.name, r.admin2, r.admin1, r.country].filter(Boolean).join(", ") }));
}

// A source that just failed (blocked, timed out) is skipped for a while so lookups stay fast.
const resting = new Map<string, number>();

// Nominatim first (best for streets); some hosts' IPs are refused there, so fall back to Photon, then Open-Meteo.
export async function geocode(q: string): Promise<Place[]> {
  const key = q.trim().toLowerCase();
  if (!key) return [];
  if (cache.has(key)) return cache.get(key)!;
  let answered = false, lastErr: unknown;
  for (const source of [nominatim, photon, openMeteo]) {
    if ((resting.get(source.name) ?? 0) > Date.now()) continue;
    try {
      const out = await source(q);
      answered = true;
      if (out.length) { cache.set(key, out); return out; }
    } catch (e) { lastErr = e; resting.set(source.name, Date.now() + 10 * 60_000); console.warn(`geocode: ${source.name}: ${(e as Error).message}; skipping it for 10 min`); }
  }
  if (!answered) throw lastErr ?? new Error("all geocoders are resting"); // every source failed; "nothing matched" is not an error
  return [];
}

// For free-text places from agents: if the full address isn't known, drop the first part and try again.
export async function geocodeLoose(q: string): Promise<Place | undefined> {
  const parts = q.split(",").map((x) => x.trim()).filter(Boolean);
  for (let i = 0; i < parts.length; i++) {
    const hit = (await geocode(parts.slice(i).join(", ")).catch(() => []))[0];
    if (hit) return hit;
  }
}

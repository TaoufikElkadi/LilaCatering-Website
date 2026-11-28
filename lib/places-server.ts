// Server-side place resolution (Google Places details, or the OSM fallback
// whose coordinates are encoded in the id). Used by /api/places and by the
// payment route to re-derive a venue's location instead of trusting the client.

const KEY = process.env.GOOGLE_MAPS_API_KEY;

export interface ResolvedPlace {
  lat: number;
  lon: number;
  city: string;
  /** 'google' = looked up server-side; 'osm' = coordinates came inside the id. */
  source: 'google' | 'osm';
}

export async function googleDetails(placeId: string): Promise<{ lat?: number; lon?: number; city: string }> {
  const r = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`, {
    headers: { 'X-Goog-Api-Key': KEY as string, 'X-Goog-FieldMask': 'location,addressComponents' },
  });
  if (!r.ok) throw new Error(`details ${r.status}`);
  const d = await r.json();
  const comps: any[] = d.addressComponents ?? [];
  const city =
    comps.find((c) => c.types?.includes('locality'))?.longText ||
    comps.find((c) => c.types?.includes('postal_town'))?.longText ||
    comps.find((c) => c.types?.includes('administrative_area_level_2'))?.longText ||
    '';
  return { lat: d.location?.latitude, lon: d.location?.longitude, city };
}

export function parseOsmPlaceId(placeId: string): ResolvedPlace | null {
  if (!placeId.startsWith('osm|')) return null;
  const [, lat, lon, ...rest] = placeId.split('|');
  const la = Number(lat);
  const lo = Number(lon);
  if (!Number.isFinite(la) || !Number.isFinite(lo)) return null;
  return { lat: la, lon: lo, city: rest.join('|'), source: 'osm' };
}

/** Resolve a place id to coordinates + city, or null if it can't be resolved. */
export async function resolvePlaceId(placeId: string): Promise<ResolvedPlace | null> {
  if (!placeId || placeId.length > 512) return null;
  const osm = parseOsmPlaceId(placeId);
  if (osm) return osm;
  if (!KEY) return null;
  try {
    const d = await googleDetails(placeId);
    if (typeof d.lat !== 'number' || typeof d.lon !== 'number') return null;
    return { lat: d.lat, lon: d.lon, city: d.city, source: 'google' };
  } catch {
    return null;
  }
}

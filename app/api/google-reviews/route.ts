import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
// Never prerender: the build has no API key, so a stored answer would be empty for good.
export const dynamic = 'force-dynamic';

const PLACE_ID = process.env.GOOGLE_PLACE_ID || 'ChIJj4a92QHjxUcR14P3xyjYzvI';
const KEEP_MS = 6 * 60 * 60 * 1000;

interface GReview {
  author_name: string;
  rating: number;
  text: string;
  relative_time_description: string;
  profile_photo_url?: string;
  time: number;
}
interface GPlace {
  rating?: number;
  user_ratings_total?: number;
  reviews?: GReview[];
}

// Kept in memory so the Places API isn't called on every visit.
let kept: { at: number; body: object } | null = null;

async function place(key: string, sort: 'most_relevant' | 'newest'): Promise<GPlace | null> {
  try {
    const res = await fetch(
      `https://maps.googleapis.com/maps/api/place/details/json?place_id=${PLACE_ID}` +
        `&fields=rating,user_ratings_total,reviews&reviews_sort=${sort}&language=nl&key=${key}`,
      { cache: 'no-store' }
    );
    const d = await res.json();
    return d.status === 'OK' ? (d.result ?? {}) : null;
  } catch {
    return null;
  }
}

const answer = (body: object) =>
  NextResponse.json(body, { headers: { 'Cache-Control': 'public, max-age=3600' } });

export async function GET() {
  if (kept && Date.now() - kept.at < KEEP_MS) return answer(kept.body);

  const none = () =>
    NextResponse.json({ reviews: [], rating: null, total: null }, { headers: { 'Cache-Control': 'no-store' } });
  const key = process.env.GOOGLE_MAPS_API_KEY;
  if (!key) return none();

  // Google gives at most five reviews per request, so ask for both orders.
  const places = (await Promise.all([place(key, 'most_relevant'), place(key, 'newest')])).filter((p) => p !== null);
  if (!places.length) return none();

  const unique = new Map<string, GReview>();
  for (const r of places.flatMap((p) => p.reviews ?? [])) unique.set(`${r.author_name}|${r.time}`, r);

  // Only showcase positive reviews (4–5★); the aggregate rating stays truthful.
  const reviews = [...unique.values()]
    .filter((r) => r.rating >= 4 && r.text?.trim())
    .map((r) => ({
      author: r.author_name,
      rating: r.rating,
      text: r.text,
      when: r.relative_time_description,
      photo: r.profile_photo_url ?? null,
    }));

  const body = {
    reviews,
    rating: places[0].rating ?? null,
    total: places[0].user_ratings_total ?? null,
    url: `https://search.google.com/local/reviews?placeid=${PLACE_ID}`,
  };
  kept = { at: Date.now(), body };
  return answer(body);
}

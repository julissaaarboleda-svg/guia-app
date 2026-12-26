import { base44 } from "@/api/base44Client";
import { cityOf } from "@/lib/places";

// Community reviews: reviews people chose to share ("named" or "anon").
// Places are matched by Google place id, or by name + city when there's none.
const call = (action, args = {}) => base44.integrations.Core.Social({ action, ...args });
const slug = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function placeKey(p) {
  if (!p) return null;
  if (p.place_id) return `g:${String(p.place_id).replace(/[^A-Za-z0-9_-]/g, "")}`;
  const n = slug(p.name);
  if (!n) return null;
  return `n:${n}|${slug(cityOf(p.address))}`.slice(0, 180);
}

// Keep the shared copy in step with the place: shared → saved, otherwise removed.
export async function syncReview(place) {
  const key = placeKey(place);
  if (!key) return;
  const shared = place.visited && (place.review_share === "named" || place.review_share === "anon");
  try {
    if (shared) await call("reviewPut", { key, name: place.name, rating: place.rating || 0, review: place.review || "", tag: place.review_tag || "", share: place.review_share });
    else await call("reviewDelete", { key });
  } catch (e) { console.error("Review sync failed:", e); }
}
export const removeReview = (place) => { const key = placeKey(place); return key ? call("reviewDelete", { key }).catch(() => {}) : Promise.resolve(); };

let summaries = {};
export const cachedSummary = (key) => summaries[key];
export async function loadSummaries(places) {
  const keys = [...new Set(places.map(placeKey).filter(Boolean))];
  const out = {};
  for (let i = 0; i < keys.length; i += 80) {
    const { places: got } = await call("reviewsGet", { keys: keys.slice(i, i + 80) });
    Object.assign(out, got || {});
  }
  summaries = { ...summaries, ...out };
  return out;
}
export async function loadReviews(place) {
  const key = placeKey(place);
  if (!key) return null;
  const { places } = await call("reviewsGet", { keys: [key], full: true });
  return places?.[key] || null;
}
export const reportReview = (place, rid) => call("reviewReport", { key: placeKey(place), rid });

import { ent } from "@/lib/freshEntities";
import { parseISO, format, differenceInCalendarDays } from "date-fns";

// Real source was never sent — every function here is reconstructed from how it's
// actually called in ItineraryTab.jsx, SavedTab.jsx, and MemoriesTab.jsx. Shapes
// should be right; exact copy/thresholds are reasonable guesses.

// ---- Saving a place to memories (called from Itinerary + Saved tabs) ----
export async function savePlaceToMemories(trip, place) {
  const existing = trip.memory_places || [];
  const dup = existing.some(
    (p) => p.name?.toLowerCase() === place.name?.toLowerCase() && p.city === place.city
  );
  if (dup) return { added: false, trip };

  const record = {
    id: (crypto.randomUUID && crypto.randomUUID()) || String(Date.now()),
    favorited: false,
    ...place,
  };
  const updated = await ent.Trip.update(trip.id, {
    memory_places: [...existing, record],
  });
  return { added: true, trip: updated };
}

export function categoryFromActivity(activity) {
  const text = `${activity?.activity || ""} ${activity?.name || ""}`.toLowerCase();
  if (/dinner|lunch|breakfast|restaurant/.test(text)) return "restaurant";
  if (/coffee|café|cafe/.test(text)) return "cafe";
  if (/museum|gallery/.test(text)) return "museum";
  if (/hotel|stay/.test(text)) return "attractions";
  return "experience";
}

// ---- Memories tab summary helpers ----
export function tripMonthYear(trip) {
  if (!trip?.start_date) return "";
  return format(parseISO(trip.start_date), "MMMM yyyy");
}

export function tripDuration(trip) {
  if (!trip?.start_date || !trip?.end_date) return null;
  return differenceInCalendarDays(parseISO(trip.end_date), parseISO(trip.start_date)) + 1;
}

export function memoriesTotal(trip) {
  const places = (trip?.memory_places || []).length;
  const media = (trip?.memory_media || []).length;
  const notes = visibleNotes(trip).length;
  return places + media + notes;
}

export function pickCoverImage(trip) {
  const favPlace = (trip?.memory_places || []).find((p) => p.favorited && p.image);
  if (favPlace) return favPlace.image;
  const favMedia = (trip?.memory_media || []).find((m) => m.favorited && (m.thumbnail || m.url));
  if (favMedia) return favMedia.thumbnail || favMedia.url;
  return trip?.hero_image_url || null;
}

export function reflectionLine(trip) {
  const plain = (trip?.recap?.summary || "").replace(/<[^>]*>/g, "").trim();
  if (plain) return plain.slice(0, 80) + (plain.length > 80 ? "…" : "");
  return "A journey to remember.";
}

export function computeStoryProgress(trip) {
  const checks = [
    (trip?.memory_places || []).length > 0,
    (trip?.memory_media || []).length > 0,
    !!(trip?.recap?.summary || "").replace(/<[^>]*>/g, "").trim(),
    !!trip?.hero_image_url,
    memoriesTotal(trip) >= 5,
  ];
  const done = checks.filter(Boolean).length;
  return Math.round((done / checks.length) * 100);
}

export function continueArea(trip) {
  if (!(trip?.memory_places || []).length) return "places";
  if (!(trip?.memory_media || []).length) return "photos";
  if (!(trip?.recap?.summary || "").trim()) return "notes";
  return "story";
}

export function visiblePlaces(trip) {
  return trip?.memory_places || [];
}

export function visibleMedia(trip) {
  return trip?.memory_media || [];
}

export function visibleNotes(trip) {
  const highlights = (trip?.recap?.highlights || []).map((h) => ({ text: h.text, favorited: false }));
  return highlights;
}

// ---- Places you went: filled from the itinerary, in day order ----
// Every restaurant, café, sight or activity on a day that has happened.
// Flights, stays and notes are left out. Stars are kept in trip.memory_starred,
// places you skipped in trip.memory_hidden. Places saved the old way
// (memory_places) count as starred.
const SKIP = /flight|airline|airport|hotel|check-in|check-out|\bstay\b|train|transfer|uber|taxi|bus\b|reminder|note/i;
const norm = (s) => String(s || "").trim().toLowerCase();
export const placeKey = (date, name) => `${String(date || "").slice(0, 10)}|${norm(name)}`;

export function wentPlaces(trip, todayIso) {
  const saved = trip?.memory_places || [];
  const starred = new Set(trip?.memory_starred || []);
  const hidden = new Set(trip?.memory_hidden || []);
  const photos = trip?.memory_images || {};
  const out = [];
  for (const d of trip?.itinerary || []) {
    if (!d?.date || (todayIso && String(d.date).slice(0, 10) > todayIso)) continue;
    for (const a of d.activities || []) {
      const name = String(a.name || a.activity || "").trim();
      if (!name || SKIP.test(`${a.activity || ""} ${a.name || ""}`)) continue;
      const key = placeKey(d.date, name);
      if (hidden.has(key) || out.some((p) => p.key === key)) continue;
      const label = a.name && a.activity && norm(a.activity) !== norm(a.name) ? a.activity : "";
      out.push({
        key, name, label, location: a.location || "", date: String(d.date).slice(0, 10), dayNum: d.day, city: d.city || "",
        category: categoryFromActivity(a),
        image: a.image || photos[key]?.url || saved.find((s) => norm(s.name) === norm(name))?.image || "",
        starred: starred.has(key) || saved.some((s) => norm(s.name) === norm(name)),
      });
    }
  }
  return out;
}

// Saved places that aren't on the itinerary (saved from the wishlist).
export function otherSavedPlaces(trip, went) {
  const names = new Set((went || []).map((p) => norm(p.name)));
  return (trip?.memory_places || []).filter((s) => s.name && !names.has(norm(s.name)));
}

// The change to save when a place's star is tapped.
export function starPatch(trip, place) {
  const starredList = trip?.memory_starred || [];
  if (place.starred) {
    return {
      memory_starred: starredList.filter((k) => k !== place.key),
      memory_places: (trip?.memory_places || []).filter((s) => norm(s.name) !== norm(place.name)),
    };
  }
  return { memory_starred: [...new Set([...starredList, place.key])] };
}

// ---- Photos for places you went ----
// Looks up each place on Google once, stores the photo with your files and
// remembers it on the trip (memory_images), so it never has to look again.
// Places with no photo on Google are remembered too, so they aren't retried.
export async function fetchPlacePhotos(trip, places, { base44, max = 10 } = {}) {
  const have = trip?.memory_images || {};
  const todo = places.filter((p) => !p.image && have[p.key] === undefined).slice(0, max);
  if (!todo.length || !base44) return null;
  const found = {};
  for (const p of todo) {
    try {
      const { url, attribution } = await base44.integrations.Core.GetPlacePhoto({ name: p.name, city: p.location || p.city || (trip.cities || [])[0] || "" });
      if (!url) { found[p.key] = { url: "" }; continue; }
      const blob = await (await fetch(url)).blob();
      const file = new File([blob], `place-${Date.now()}.jpg`, { type: blob.type || "image/jpeg" });
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      found[p.key] = { url: file_url || "", attribution: attribution || "" };
    } catch { /* try again next visit */ }
  }
  return Object.keys(found).length ? { ...have, ...found } : null;
}

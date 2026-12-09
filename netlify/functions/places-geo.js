// netlify/functions/places-geo.js
//
// Map pins for saved places: the latitude and longitude of each one, from
// Google Places (by place id when saved, otherwise by name and address).
// The app saves the result on each place, so each place is looked up once.
//
// Body: { places: [{ id, place_id?, name?, address? }] } (up to 40)
// Returns: { coords: { [id]: { lat, lng } } }

const CORS = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};
const reply = (code, body) => ({ statusCode: code, headers: CORS, body: JSON.stringify(body) });

async function byId(apiKey, placeId) {
  const res = await fetch(`https://places.googleapis.com/v1/places/${placeId}`, {
    headers: { "X-Goog-Api-Key": apiKey, "X-Goog-FieldMask": "location" },
  });
  if (!res.ok) return null;
  const p = await res.json().catch(() => ({}));
  return p.location ? { lat: p.location.latitude, lng: p.location.longitude } : null;
}

async function byText(apiKey, text) {
  const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": apiKey, "X-Goog-FieldMask": "places.location" },
    body: JSON.stringify({ textQuery: text, pageSize: 1 }),
  });
  if (!res.ok) return null;
  const d = await res.json().catch(() => ({}));
  const l = d.places?.[0]?.location;
  return l ? { lat: l.latitude, lng: l.longitude } : null;
}

exports.handler = async (event, context) => {
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: CORS, body: "" };
  if (event.httpMethod !== "POST") return reply(405, { error: "Method not allowed" });
  const user = context.clientContext && context.clientContext.user;
  if (!user) return reply(401, { error: "Not authenticated" });
  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  if (!apiKey) return reply(500, { error: "GOOGLE_PLACES_API_KEY not set" });

  let list;
  try { list = JSON.parse(event.body || "{}").places; } catch { return reply(400, { error: "Bad request" }); }
  if (!Array.isArray(list)) return reply(400, { error: "Missing places" });

  const coords = {};
  const jobs = list.slice(0, 40).map(async (p) => {
    if (!p || typeof p.id !== "string") return;
    try {
      let c = null;
      if (p.place_id && /^[A-Za-z0-9_-]+$/.test(p.place_id)) c = await byId(apiKey, p.place_id);
      const text = [p.name, p.address].filter((x) => typeof x === "string" && x.trim()).join(", ").slice(0, 200);
      if (!c && text) c = await byText(apiKey, text);
      if (c && Number.isFinite(c.lat) && Number.isFinite(c.lng)) coords[p.id] = c;
    } catch { /* this one gets no pin */ }
  });
  await Promise.all(jobs);
  return reply(200, { coords });
};

// netlify/functions/places-autocomplete.js
//
// Worldwide address autocomplete for the Saved Places "Address" field.
// Uses the same GOOGLE_PLACES_API_KEY already configured for
// places-photo.js — same Places API (New), different endpoint
// (:autocomplete instead of :searchText / photo media).
//
// This only returns the text predictions themselves (no lat/lng, no full
// place details fetch) — the description string returned per prediction is
// already a complete, formatted address, which is all a "Saved Places"
// address field needs. If a future feature needs coordinates (e.g. to plot
// these on a map), a Place Details call keyed by placeId would need to be
// added as a second step.

const CORS = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

exports.handler = async (event, context) => {
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: CORS, body: "" };
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, headers: CORS, body: JSON.stringify({ error: "Method not allowed" }) };
  }

  const user = context.clientContext && context.clientContext.user;
  if (!user) return { statusCode: 401, headers: CORS, body: JSON.stringify({ error: "Not authenticated" }) };

  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  if (!apiKey) return { statusCode: 500, headers: CORS, body: JSON.stringify({ error: "GOOGLE_PLACES_API_KEY not set" }) };

  try {
    const { input, kind, near } = JSON.parse(event.body || "{}");
    if (!input || input.trim().length < 2) {
      return { statusCode: 200, headers: CORS, body: JSON.stringify({ predictions: [] }) };
    }

    // Lean toward where the user is: their home city if the app sent it, otherwise
    // Netlify's guess from their connection. Without this, Google biases toward
    // the server's location, which is why Houston searches showed Ohio results.
    let center = null;
    if (near && Number.isFinite(+near.lat) && Number.isFinite(+near.lon)) center = { latitude: +near.lat, longitude: +near.lon };
    else {
      try {
        const g = JSON.parse(Buffer.from(event.headers["x-nf-geo"] || "", "base64").toString("utf8") || "null");
        if (g && Number.isFinite(+g.latitude) && Number.isFinite(+g.longitude)) center = { latitude: +g.latitude, longitude: +g.longitude };
      } catch { /* no hint */ }
    }

    const res = await fetch("https://places.googleapis.com/v1/places:autocomplete", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
      },
      body: JSON.stringify({ input: input.trim(), ...(center ? { locationBias: { circle: { center, radius: 50000 } } } : {}) }),
    });
    if (!res.ok) throw new Error(`Places autocomplete failed: ${res.status}`);
    const data = await res.json();

    const predictions = (data.suggestions || [])
      .map((s) => s.placePrediction)
      .filter(Boolean)
      .map((p) => ({
        description: p.text?.text || "",
        placeId: p.placeId,
        name: p.structuredFormat?.mainText?.text || "",
        secondary: p.structuredFormat?.secondaryText?.text || "",
        types: p.types || [],
      }))
      .filter((p) => p.description);
    // Looking for a business by name: businesses first, cities and streets after.
    const GEO = new Set(["locality", "political", "route", "postal_code", "administrative_area_level_1", "administrative_area_level_2", "administrative_area_level_3", "country", "neighborhood", "sublocality", "geocode", "street_address"]);
    const isGeo = (p) => p.types.length > 0 && p.types.every((t) => GEO.has(t));
    if (kind === "place") predictions.sort((a, b) => isGeo(a) - isGeo(b));
    predictions.splice(6);

    return { statusCode: 200, headers: CORS, body: JSON.stringify({ predictions }) };
  } catch (err) {
    console.error("places-autocomplete.js error:", err);
    return { statusCode: 500, headers: CORS, body: JSON.stringify({ error: err.message }) };
  }
};

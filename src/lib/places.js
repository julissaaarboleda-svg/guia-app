// Small helpers for Saved places: the city and a short street from a Google
// address, a tidy note, and the one-time Beauty clean-up.

const COUNTRY = /^(usa|us|united states|mexico|méxico|méx\.?|colombia|canada|españa|spain|france|italy|italia|uk|united kingdom|brazil|brasil|japan|portugal|germany|deutschland|peru|perú|argentina|chile)$/i;
const CITY_ALIAS = { "ciudad de méxico": "Mexico City", "cdmx": "Mexico City", "méxico d.f.": "Mexico City", "bogotá d.c.": "Bogotá", "bogota": "Bogotá", "santiago de cali": "Cali" };

export function cityOf(address) {
  const parts = String(address || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (parts.length < 2) return "";
  if (COUNTRY.test(parts[parts.length - 1]) || !/\d/.test(parts[parts.length - 1]) && parts.length > 3 && parts[parts.length - 1].length > 3 && !/^[A-Z]{2,4}$/.test(parts[parts.length - 1])) parts.pop();
  let city = "";
  // Look from the end for the part with a postal code ("TX 77006", "06140 Ciudad de México").
  for (let i = parts.length - 1; i >= 1; i--) {
    if (/\b\d{4,6}\b/.test(parts[i])) {
      const rest = parts[i].replace(/\b[\dA-Z-]{4,7}\b/g, "").replace(/\b\d+\b/g, "").trim();
      city = rest && !/^[A-Z]{2,4}$/.test(rest) && rest.length > 2 ? rest : parts[i - 1];
      break;
    }
  }
  if (!city) city = parts.length >= 3 ? parts[parts.length - 2] : parts[parts.length - 1];
  if (/^[A-Z]{2,4}$/.test(city) && parts.length >= 3) city = parts[parts.length - 3] || city;
  city = city.replace(/^\d+\s*/, "").trim();
  return CITY_ALIAS[city.toLowerCase()] || city;
}

// "1953 Montrose Blvd Ste 100, Houston, TX…" → "Montrose Blvd"
export function shortAddress(address) {
  const first = String(address || "").split(",")[0].trim();
  const street = first.replace(/^[\d-]+[A-Z]?\s+/, "").replace(/\s+(ste|suite|unit|apt|#|no\.?)\b.*$/i, "").replace(/\s+#.*$/, "").trim();
  return street || first;
}

// Older saves wrapped the AI's line as From the post: "…". Show the line itself,
// and drop lines that describe the post rather than the place.
export function cleanNote(note) {
  const n = String(note || "").trim();
  const m = n.match(/^From the post:\s*"(.*?)"?$/s);
  if (!m) return n;
  const inner = m[1].replace(/"$/, "").trim();
  return /profile|header|caption|bio\b|post\b|video|reel|account|tagged|hashtag/i.test(inner) ? "" : inner;
}

export const BEAUTY_WORDS = /\b(salon|spa|lash(es)?|brows?|nails?|hair|barber|beauty|massage|lymphatic|wax(ing)?|facials?|esthetic|aesthetic|skin ?care|makeup|blowout|med ?spa)\b/i;

import { base44 } from "@/api/base44Client";
// Real country facts via REST Countries — a free, public, no-API-key data
// source. Used to replace AI-guessed currency/transport info in Know Before
// You Go with actual data instead of a model's best guess.
export async function getCountryInfo(country) {
  if (!country) return null;
  try {
    const res = await fetch(
      `https://restcountries.com/v3.1/name/${encodeURIComponent(country)}?fields=currencies,car`
    );
    if (!res.ok) return null;
    const data = await res.json();
    const c = Array.isArray(data) ? data[0] : data;
    if (!c) return null;

    const currencyEntries = Object.entries(c.currencies || {});
    const currency = currencyEntries.length
      ? { code: currencyEntries[0][0], name: currencyEntries[0][1].name, symbol: currencyEntries[0][1].symbol }
      : null;
    const drivingSide = c.car?.side || null; // "left" or "right"

    return { currency, drivingSide };
  } catch {
    return null;
  }
}

// Builds the 4 Know Before You Go cards from real data where possible.
// Visa and Safety are the two categories where stating a specific rule with
// confidence carries real risk if it's wrong or out of date — no free,
// reliable live source exists for exact current requirements — so these
// link out to a live official search instead of asserting a fact.
export function buildKnowBeforeYouGo(country, countryInfo) {
  const currency = countryInfo?.currency
    ? {
        code: countryInfo.currency.code,
        summary: `${countryInfo.currency.name}${countryInfo.currency.symbol ? ` (${countryInfo.currency.symbol})` : ""}`,
        detail: `The local currency is the ${countryInfo.currency.name} (${countryInfo.currency.code}). Card acceptance varies by country — it's worth carrying some local cash.`,
      }
    : { summary: "Currency info unavailable", detail: "" };

  const transportation = countryInfo?.drivingSide
    ? {
        summary: `Drives on the ${countryInfo.drivingSide}`,
        detail: `Vehicles drive on the ${countryInfo.drivingSide} side of the road here. Worth remembering when crossing streets or renting a car.`,
      }
    : { summary: "Transport info unavailable", detail: "" };

  const visa = {
    summary: "Tap to check current requirements",
    detail: "Visa requirements depend on your passport and trip length, and can change. Tap to see current official guidance.",
    searchUrl: `https://www.google.com/search?q=${encodeURIComponent(`${country} visa requirements for US citizens`)}`,
  };

  const safety = {
    summary: "Tap for current advisories",
    detail: "Safety conditions can change — tap to see the latest official travel advisory for this destination.",
    searchUrl: `https://www.google.com/search?q=${encodeURIComponent(`${country} travel advisory`)}`,
  };

  return { currency, transportation, visa, safety };
}

// Today's rate for 1 US dollar, from ExchangeRate-API's free open endpoint
// (no key; updates once a day). Cached on the device for 12 hours.
export async function getUsdRate(code) {
  if (!code || code === "USD") return null;
  const key = "guia-usd-rates";
  let cache = null;
  try { cache = JSON.parse(localStorage.getItem(key) || "null"); } catch { cache = null; }
  if (cache && Date.now() - cache.at < 12 * 3600 * 1000 && cache.rates?.[code]) return cache.rates[code];
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/USD");
    if (!res.ok) throw new Error(String(res.status));
    const data = await res.json();
    if (data.result !== "success" || !data.rates) throw new Error("bad");
    try { localStorage.setItem(key, JSON.stringify({ at: Date.now(), rates: data.rates })); } catch { /* storage full */ }
    return data.rates[code] || null;
  } catch {
    return cache?.rates?.[code] || null;
  }
}

export function currencyCode(currency) {
  if (!currency) return "";
  return currency.code || (/\(([A-Z]{3})\)/.exec(currency.detail || "") || [])[1] || "";
}

export function formatRate(rate, code) {
  if (!rate) return "";
  const digits = rate >= 100 ? 0 : rate >= 0.1 ? 2 : 4;
  return `$1 = ${rate.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: digits ? Math.min(digits, 2) : 0 })} ${code}`;
}

// ---------------------------------------------------------------------------
// Know before you go, looked up fresh (Gemini with Google Search) for a
// US passport holder: entry rules, the State Department advisory level, and
// getting around the city. Saved on the trip with the date it was looked up.
export const KNOW_VERSION = 2;
const ADVISORIES = "https://travel.state.gov/content/travel/en/traveladvisories/traveladvisories.html";

export async function lookupKnowBeforeYouGo({ country, city }) {
  const place = [city, country].filter(Boolean).join(", ");
  const prompt = `I'm a US citizen with a US passport traveling to ${place}. Using current official sources (travel.state.gov first), give short, specific, practical facts. Respond as JSON only:
{"country":"country name","domestic":false,
"currency":{"code":"ISO 4217 code","name":"e.g. Colombian peso","symbol":"$"},
"visa":{"status":"3-5 words, e.g. No visa needed / eVisa required / Visa required","points":["up to 3 short facts: how long you can stay, passport validity, any online form or fee — name it"]},
"safety":{"level":1,"label":"State Dept wording, e.g. Exercise increased caution","points":["up to 3 short, specific tips for ${city || country}","emergency number, e.g. Emergency: 123"]},
"transport":{"points":["up to 3 short tips for ${city || country}: airport to the centre (time and how), which ride apps or transit work, walkability"]},
"official_url":"the travel.state.gov country information page URL for this country"}
If the trip is inside the United States, set domestic true, visa.status "No passport needed", safety.level 0 and give local safety tips. Each point under 70 characters. No markdown.`;
  let res;
  try {
    res = await base44.integrations.Core.InvokeLLM({ prompt, add_context_from_internet: true, response_json_schema: { type: "object" } });
  } catch (err) {
    console.warn("Grounded know-before-you-go failed, retrying without search:", err);
    res = await base44.integrations.Core.InvokeLLM({ prompt, response_json_schema: { type: "object" } });
  }
  if (!res || typeof res !== "object") throw new Error("Nothing returned");
  const pts = (x) => (Array.isArray(x) ? x.map((p) => String(p || "").trim()).filter(Boolean).slice(0, 3) : []);
  let currency = res.currency?.code ? { code: String(res.currency.code).toUpperCase().slice(0, 3), name: res.currency.name || "", symbol: res.currency.symbol || "" } : null;
  if (!currency) {
    const info = await getCountryInfo(country);
    if (info?.currency) currency = info.currency;
  }
  const url = String(res.official_url || "");
  return {
    v: KNOW_VERSION,
    at: Date.now(),
    domestic: !!res.domestic,
    currency,
    visa: { status: res.visa?.status || "", points: pts(res.visa?.points) },
    safety: { level: Number(res.safety?.level) || 0, label: res.safety?.label || "", points: pts(res.safety?.points) },
    transport: { points: pts(res.transport?.points) },
    officialUrl: /^https:\/\/travel\.state\.gov\//.test(url) ? url : ADVISORIES,
  };
}

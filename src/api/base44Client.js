// src/api/base44Client.js
//
// DROP-IN REPLACEMENT for the real @base44/sdk client.
// Every page/component in the app imports { base44 } from this exact path and
// calls base44.auth.me(), base44.entities.Trip.list(), base44.integrations.Core.InvokeLLM(),
// etc. — this file replicates those same method shapes so NONE of that calling
// code needs to change. Only this file (and the Netlify Functions it talks to)
// are new.
//
// Requires: `npm install netlify-identity-widget`

import netlifyIdentity from "netlify-identity-widget";
import { watchIdentityPasswords } from "@/lib/identityEye";

netlifyIdentity.init();
watchIdentityPasswords(netlifyIdentity);

export const API_BASE = "/.netlify/functions";

// Phone camera photos are often 3-10MB, which base64-encodes to something even
// bigger — comfortably over Netlify Functions' payload limits, which is why
// uploads were silently hanging with no visible error. Downscale/recompress
// image files client-side before upload; leave non-image files (attachments,
// PDFs, etc.) untouched.
function compressImageIfNeeded(file, maxDimension = 1600, quality = 0.82) {
  const isHeic = /image\/hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name || "");
  if (!file.type || !file.type.startsWith("image/") || file.type === "image/gif" || isHeic) {
    // HEIC (the default format for iPhone photos) is skipped deliberately —
    // canvas-based re-encoding of HEIC is unreliable across browsers even when
    // the browser CAN display it in an <img> tag, which was almost certainly
    // why uploads were spinning forever on phone: the compression step never
    // resolved. Upload these as-is instead of risking that hang.
    return Promise.resolve(file);
  }
  return new Promise((resolve) => {
    // Hard timeout — guarantees this can never hang indefinitely regardless of
    // the reason (unsupported format, decode failure that doesn't fire onerror,
    // slow device, etc.). Falls back to the original, uncompressed file.
    const timeout = setTimeout(() => resolve(file), 8000);
    const finish = (result) => { clearTimeout(timeout); resolve(result); };

    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      if (width <= maxDimension && height <= maxDimension && file.size < 1_500_000) {
        finish(file); // already small enough, skip re-encoding
        return;
      }
      const scale = Math.min(1, maxDimension / Math.max(width, height));
      width = Math.round(width * scale);
      height = Math.round(height * scale);
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      canvas.getContext("2d").drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob) { finish(file); return; } // fall back to original on any failure
          finish(new File([blob], file.name.replace(/\.\w+$/, ".jpg"), { type: "image/jpeg" }));
        },
        "image/jpeg",
        quality
      );
    };
    img.onerror = () => { URL.revokeObjectURL(url); finish(file); }; // fall back on load failure
    img.src = url;
  });
}

export async function authHeaders() {
  const user = netlifyIdentity.currentUser();
  if (!user) throw new Error("Not authenticated");
  const token = await user.jwt(); // auto-refreshes if expired
  return { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
}

async function checkOk(res) {
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const err = new Error(body.error || `Request failed: ${res.status}`);
    err.status = res.status; err.detail = body.detail || "";
    throw err;
  }
  return res;
}

// ---- Data function selection ----
// The newer data function (/api/data, netlify/functions/data.mjs) reads the latest saved
// copy every time. It's opt-in while it's being tested: open the app once with ?datav2=1
// to switch it on for this device (?datav2=0 to switch it off). If it ever fails, the app
// falls back to the original function (entities.js) for the rest of the session.
try {
  const q = new URLSearchParams(window.location.search).get("datav2");
  if (q === "1") localStorage.setItem("guia-data-v2", "1");
  if (q === "0") localStorage.removeItem("guia-data-v2");
} catch { /* ignore */ }
const v2On = () => {
  try { return localStorage.getItem("guia-data-v2") === "1" && sessionStorage.getItem("guia-data-v2-off") !== "1"; } catch { return false; }
};
export const dataVersion = () => (v2On() ? 2 : 1);
// What the person chose, and why the new function was skipped this session (if it was).
export const dataV2Wanted = () => { try { return localStorage.getItem("guia-data-v2") === "1"; } catch { return false; } };
export const dataV2Problem = () => { try { return sessionStorage.getItem("guia-data-v2-why") || ""; } catch { return ""; } };
async function dataFetch(path, opts = {}) {
  const legacy = () => fetch(`${API_BASE}/entities/${path}`, opts);
  if (!v2On()) return legacy();
  const isRead = !opts.method || opts.method === "GET";
  try {
    const res = await fetch(`/api/data/${path}`, opts);
    const ours = res.headers.get("x-guia-data") === "2";
    // Fall back if the request never reached the new function, or a read failed on the server.
    if (!ours) throw new Error(`the new function didn't answer (${res.status}, ${res.headers.get("content-type") || "no type"})`);
    if (res.status === 401) throw new Error("the new function couldn't confirm your sign-in");
    if (isRead && res.status >= 500) {
      let why = ""; try { why = (await res.clone().json()).error || ""; } catch { /* ignore */ }
      throw new Error(`server error ${res.status}${why ? `: ${why}` : ""}`);
    }
    return res;
  } catch (err) {
    console.warn("Falling back to the original data function:", err && err.message);
    try { sessionStorage.setItem("guia-data-v2-off", "1"); sessionStorage.setItem("guia-data-v2-why", String((err && err.message) || "unknown").slice(0, 200)); } catch { /* ignore */ }
    return legacy();
  }
}

// ---- Generic entity CRUD, matches base44.entities.<EntityName>.<method>() ----
function makeEntity(entityName) {
  const api = {
    async list(sort, limit) {
      const headers = await authHeaders();
      const res = await checkOk(await dataFetch(`${entityName}`, { headers }));
      let items = await res.json();
      if (sort) {
        const desc = sort.startsWith("-");
        const field = desc ? sort.slice(1) : sort;
        items = [...items].sort((a, b) => {
          const av = new Date(a[field] || 0).getTime();
          const bv = new Date(b[field] || 0).getTime();
          return desc ? bv - av : av - bv;
        });
      }
      return limit ? items.slice(0, limit) : items;
    },
    async filter(query = {}) {
      const items = await api.list();
      return items.filter((item) => Object.entries(query).every(([k, v]) => item[k] === v));
    },
    async get(id) {
      const headers = await authHeaders();
      const res = await checkOk(await dataFetch(`${entityName}/${id}`, { headers }));
      return res.json();
    },
    async create(data) {
      const headers = await authHeaders();
      const res = await checkOk(
        await dataFetch(`${entityName}`, { method: "POST", headers, body: JSON.stringify(data) })
      );
      return res.json();
    },
    async update(id, patch) {
      const headers = await authHeaders();
      const res = await checkOk(
        await dataFetch(`${entityName}/${id}`, { method: "PUT", headers, body: JSON.stringify(patch) })
      );
      return res.json();
    },
    async delete(id) {
      const headers = await authHeaders();
      const res = await checkOk(
        await dataFetch(`${entityName}/${id}`, { method: "DELETE", headers })
      );
      return res.json();
    },
    async updateMany(query, patch) {
      // Supports the one Mongo-style operator actually used in this app: $unset.
      // (src/pages/Notes.jsx uses updateMany({folder_id: id}, {$unset: {folder_id: ""}}))
      const items = await api.filter(query);
      const realPatch = { ...patch };
      if (realPatch.$unset) {
        Object.keys(realPatch.$unset).forEach((k) => { realPatch[k] = undefined; });
        delete realPatch.$unset;
      }
      return Promise.all(items.map((i) => api.update(i.id, realPatch)));
    },
    subscribe(_callback) {
      // KNOWN GAP: Netlify Blobs has no real-time push (unlike Base44).
      // Used today only in ProjectDetail.jsx for live collaborator sync.
      // Returns a no-op unsubscribe function so calling code doesn't crash.
      // See MIGRATION.md for options if live collab matters later.
      return () => {};
    },
  };
  return api;
}

const entities = new Proxy(
  {},
  { get: (_target, entityName) => makeEntity(entityName) }
);

// ---- AI + file integrations, matches base44.integrations.Core.* ----
// One automatic retry for AI calls: they occasionally fail for a moment and then work.
async function fetchWithRetry(url, options) {
  const attempt = async () => {
    const res = await fetch(url, options);
    if (res.status >= 500) throw Object.assign(new Error("retry"), { res });
    return res;
  };
  try {
    return await attempt();
  } catch (err) {
    await new Promise((r) => setTimeout(r, 1200));
    try { return await attempt(); } catch (err2) { if (err2.res) return err2.res; throw err2; }
  }
}

async function fileToPayload(file) {
  const f = await compressImageIfNeeded(file);
  const base64Data = await new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result.split(",")[1]);
    r.onerror = reject;
    r.readAsDataURL(f);
  });
  return { mimeType: f.type || "application/octet-stream", base64Data };
}

// This account's plan and AI uses this month.
export async function getAiUsage() {
  const res = await checkOk(await fetch(`${API_BASE}/usage`, { headers: await authHeaders() }));
  return res.json();
}

// While sample data is on, AI shows pre-written examples (free, always the same) instead of calling the AI.
const SAMPLE_MODE_KEY = "guia-sample-mode";
const inSampleMode = () => { try { return localStorage.getItem(SAMPLE_MODE_KEY) === "1"; } catch { return false; } };
async function sampleAi(demoKey) {
  const { SAMPLE_AI } = await import("@/lib/sampleData");
  await new Promise((r) => setTimeout(r, 700));
  if (demoKey && SAMPLE_AI[demoKey]) return JSON.parse(JSON.stringify(SAMPLE_AI[demoKey]));
  const err = new Error("AI shows examples only while sample data is on. Clear sample data in Settings to use AI with your own info.");
  err.code = "sample_mode";
  throw err;
}

async function InvokeLLM({ prompt, add_context_from_internet, response_json_schema, model, files, quality, demo_key }) {
  if (inSampleMode()) return sampleAi(demo_key);
  const headers = await authHeaders();
  const filePayloads = files && files.length ? await Promise.all(files.map(fileToPayload)) : undefined;
  const res = await checkOk(
    await fetchWithRetry(`${API_BASE}/generate-text`, {
      method: "POST",
      headers,
      body: JSON.stringify({ prompt, grounded: !!add_context_from_internet, wantJson: !!response_json_schema, files: filePayloads, quality }),
    })
  );
  const data = await res.json();
  return response_json_schema ? data : data.text;
}

async function GenerateImage({ prompt }) {
  if (inSampleMode()) return sampleAi(null);
  const headers = await authHeaders();
  const res = await checkOk(
    await fetch(`${API_BASE}/generate-image`, { method: "POST", headers, body: JSON.stringify({ prompt }) })
  );
  return res.json(); // { url }
}

async function GetPlacePhoto({ name, city, photoName, photoAuthor, big = false }) {
  const headers = await authHeaders();
  const res = await checkOk(
    await fetch(`${API_BASE}/places-photo`, { method: "POST", headers, body: JSON.stringify({ name, city, photoName, photoAuthor, big }) })
  );
  return res.json(); // { url, attribution }
}

// Photo picker: up to 9 Google photos for a place. { photos: [{ photoName, author, thumb }] }
async function ListPlacePhotos({ place_id, name, city }) {
  const headers = await authHeaders();
  const res = await checkOk(
    await fetch(`${API_BASE}/places-photo`, { method: "POST", headers, body: JSON.stringify({ list: true, place_id, name, city }) })
  );
  return res.json();
}

// Map pins for saved places: { [id]: { lat, lng } }.
async function PlacesGeo({ places }) {
  const headers = await authHeaders();
  const res = await checkOk(await fetch(`${API_BASE}/places-geo`, { method: "POST", headers, body: JSON.stringify({ places }) }));
  return res.json();
}

async function GetPlaceDetails({ place_id }) {
  const headers = await authHeaders();
  const res = await checkOk(
    await fetch(`${API_BASE}/place-details`, { method: "POST", headers, body: JSON.stringify({ place_id }) })
  );
  return res.json(); // { address, phone, website, mapsUrl, summary, openNow, weekdayHours, reviews }
}

// Everything about one picked place (name, address, category, Maps link, one photo).
async function LookupPlace({ place_id, links_only = false }) {
  const headers = await authHeaders();
  const res = await checkOk(
    await fetch(`${API_BASE}/place-lookup`, { method: "POST", headers, body: JSON.stringify({ place_id, links_only }) })
  );
  return res.json(); // { name, address, mapsUrl, types, primaryType, url, attribution, website, instagram, tiktok }
}

// Places named in a shared link (TikTok, Instagram, Maps, web) or a screenshot.
async function PlacesFromLink({ url, image }) {
  const headers = await authHeaders();
  const res = await checkOk(
    await fetch(`${API_BASE}/link-place`, { method: "POST", headers, body: JSON.stringify({ url, image }) })
  );
  return res.json(); // { source: { kind, url, title, thumbnail }, places: [{ placeId, name, address, types, primaryType, why }], reason }
}

// Calendar events read from a screenshot, for a one-time import.
async function EventsFromImage({ image, today }) {
  const headers = await authHeaders();
  const res = await checkOk(await fetch(`${API_BASE}/events-from`, { method: "POST", headers, body: JSON.stringify({ image, today }) }));
  return res.json(); // { events: [...] }
}

// One event from a post someone saw: a link, or a screenshot of it.
async function EventFromPost({ url, image, images, today }) {
  const headers = await authHeaders();
  const res = await checkOk(await fetch(`${API_BASE}/events-from`, { method: "POST", headers, body: JSON.stringify({ mode: "post", url, image, images, today }) }));
  return res.json(); // { event, source, reason }
}

// Quick capture: a voice note or typed text → { transcript, items }.
async function VoiceCapture({ audio, text, spoken, today, weekday, friends, places }) {
  const headers = await authHeaders();
  const res = await checkOk(await fetch(`${API_BASE}/voice-capture`, { method: "POST", headers, body: JSON.stringify({ audio, text, spoken, today, weekday, friends, places }) }));
  return res.json();
}

// One business contact from a card photo, screenshot, website or Instagram link.
async function ContactFrom({ url, image }) {
  const headers = await authHeaders();
  const res = await checkOk(
    await fetch(`${API_BASE}/contact-from`, { method: "POST", headers, body: JSON.stringify({ url, image }) })
  );
  return res.json(); // { contact: {...} | null, source, reason }
}

// Things to buy or gather, from a recipe / instructions / pattern (link, file or text).
async function ListFromSource({ url, file, files, text, mode }) {
  const headers = await authHeaders();
  const res = await checkOk(
    await fetch(`${API_BASE}/make-list`, { method: "POST", headers, body: JSON.stringify({ url, file, files, text, mode }) })
  );
  return res.json(); // { title, groups: [{ name, items: [{ text, maybe_have }] }], reason }
}

// Title, maker and cover image for a saved link (image comes back as data).
async function LinkPreview({ url }) {
  const headers = await authHeaders();
  const res = await checkOk(
    await fetch(`${API_BASE}/link-preview`, { method: "POST", headers, body: JSON.stringify({ url }) })
  );
  return res.json(); // { kind, url, title, author, site, isVideo, image: { mimeType, data } | null }
}

// Worldwide address autocomplete for free-text address fields (e.g. Saved
// Places) — same Google Places API key as GetPlacePhoto, different endpoint.
// kind "place" = looking for a business by name (cities and streets go last).
// Results lean toward the user's home city when one is set for the weather.
async function SearchPlacesAutocomplete({ input, kind, city }) {
  const headers = await authHeaders();
  let near = null;
  try { const wp = JSON.parse(localStorage.getItem("guia:nav-prefs") || "null")?.weather_place; if (wp && Number.isFinite(+wp.lat) && Number.isFinite(+wp.lon)) near = { lat: +wp.lat, lon: +wp.lon }; } catch { /* optional */ }
  const res = await checkOk(
    await fetch(`${API_BASE}/places-autocomplete`, { method: "POST", headers, body: JSON.stringify({ input, kind, near, city: city || "" }) })
  );
  return res.json(); // { predictions: [{ description, placeId }] }
}

// Friends, shared places and plans (netlify/functions/social.js).
async function Social(payload) {
  const headers = await authHeaders();
  const res = await checkOk(await fetch(`${API_BASE}/social`, { method: "POST", headers, body: JSON.stringify(payload) }));
  return res.json();
}

async function UploadFile({ file, private: isPrivate = false }) {
  const uploadFile = await compressImageIfNeeded(file);
  const base64Data = await new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result.split(",")[1]);
    r.onerror = reject;
    r.readAsDataURL(uploadFile);
  });
  const headers = await authHeaders();
  const res = await checkOk(
    await fetch(`${API_BASE}/upload`, {
      method: "POST",
      headers,
      body: JSON.stringify({ filename: uploadFile.name, contentType: uploadFile.type, base64Data, private: isPrivate }),
    })
  );
  return res.json(); // { file_url }
}

// Private files need the signed-in user's token, so they can't be opened with
// a plain link. This fetches one and returns a temporary blob: URL.
async function GetPrivateFile({ file_url }) {
  const headers = await authHeaders();
  const res = await checkOk(await fetch(file_url, { headers }));
  return URL.createObjectURL(await res.blob());
}

async function DeletePrivateFile({ file_url }) {
  const headers = await authHeaders();
  await fetch(file_url, { method: "DELETE", headers });
}

// Reads a statement/bill/receipt and returns suggested finance items.
// The file is processed for this request only and isn't stored.
async function ImportFinanceFile({ file, url, existing = [], mode = "items", part, parts }) {
  if (inSampleMode()) return sampleAi(null);
  if (url) {
    const headers = await authHeaders();
    const res = await checkOk(await fetchWithRetry(`${API_BASE}/import-finance`, { method: "POST", headers, body: JSON.stringify({ url, mode }) }));
    return res.json();
  }
  const uploadFile = await compressImageIfNeeded(file);
  const base64Data = await new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result.split(",")[1]);
    r.onerror = reject;
    r.readAsDataURL(uploadFile);
  });
  const headers = await authHeaders();
  const res = await checkOk(
    await fetchWithRetry(`${API_BASE}/import-finance`, {
      method: "POST",
      headers,
      body: JSON.stringify({ filename: uploadFile.name, contentType: uploadFile.type, base64Data, existing, mode, part, parts }),
    })
  );
  return res.json(); // { items }
}

// ---- Public shape — matches the real base44 client's surface ----
export const base44 = {
  auth: {
    async me() {
      const user = netlifyIdentity.currentUser();
      if (!user) throw new Error("Not authenticated");
      return {
        id: user.id,
        email: user.email,
        full_name: user.user_metadata?.full_name || user.email,
      };
    },
    login() { netlifyIdentity.open("login"); },
    signup() { netlifyIdentity.open("signup"); },
    logout() { netlifyIdentity.logout(); },
  },
  entities,
  integrations: {
    Core: { InvokeLLM, VoiceCapture, GenerateImage, GetPlacePhoto, ListPlacePhotos, GetPlaceDetails, PlacesGeo, LookupPlace, PlacesFromLink, ContactFrom, EventsFromImage, EventFromPost, ListFromSource, LinkPreview, Social, SearchPlacesAutocomplete, UploadFile, GetPrivateFile, DeletePrivateFile, ImportFinanceFile },
  },
  functions: {
    // KNOWN GAP: base44.functions.invoke("exportTripPdf", ...) (used in TripDetail.jsx)
    // was a custom Base44 server function. Not yet migrated — see MIGRATION.md.
    async invoke(name) {
      throw new Error(`base44.functions.invoke("${name}") is not yet migrated — see MIGRATION.md`);
    },
  },
};

// Call this once in your top-level App.jsx to wire up login/logout state changes.
export function initAuth({ onLogin, onLogout } = {}) {
  netlifyIdentity.on("login", (user) => onLogin && onLogin(user));
  netlifyIdentity.on("logout", () => onLogout && onLogout());
}

export { netlifyIdentity };

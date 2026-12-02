import { base44 } from "@/api/base44Client";

// Friends, shared places and plans. One "state" call loads everything; the
// result is cached for the session and pages listen for "guia:social" to
// refresh when something changes.
const call = (action, args = {}) => base44.integrations.Core.Social({ action, ...args });
let cache = null;
let inflight = null;

export const socialCache = () => cache;

export async function loadSocial(force = false) {
  if (cache && !force) return cache;
  if (inflight) return inflight;
  inflight = call("state").then((s) => { cache = s; window.dispatchEvent(new CustomEvent("guia:social", { detail: s })); return s; })
    .finally(() => { inflight = null; });
  return inflight;
}
const after = async (p) => { const r = await p; loadSocial(true).catch(() => {}); return r; };

export const syncProfile = (args) => call("profile", args);
export const searchPeople = (q) => call("search", { q });
export const requestFriend = (to) => after(call("request", { to }));
export const respondFriend = (from, accept) => after(call("respond", { from, accept }));
export const unfriend = (id) => after(call("unfriend", { id }));
export const sharePlace = (to, place, note) => after(call("share", { to, place, note }));
export const dismissShared = (id) => after(call("dismiss", { id }));
export const makePlan = (args) => after(call("plan", args));
export const rsvpPlan = (id, status) => after(call("planRsvp", { id, status }));
export const editPlan = (id, patch) => after(call("planEdit", { id, ...patch }));
export const cancelPlan = (id) => after(call("planCancel", { id }));
export const closePlan = (id) => after(call("planClose", { id }));

// Small helpers for the UI.
export const initials = (name) => String(name || "?").split(/\s+/).map((w) => w[0]).join("").replace(/[^A-Za-zÀ-ÿ]/g, "").slice(0, 2).toUpperCase() || "?";
const COLORS = ["#A77C81", "#7D8A53", "#A7773F", "#6F7D8C", "#8C6F5A"];
export const colorFor = (id) => COLORS[[...String(id || "")].reduce((n, c) => n + c.charCodeAt(0), 0) % COLORS.length];
export const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export const planPast = (p) => !!p.date && p.date < todayKey();
export const openPlans = (s) => (s?.plans || []).filter((p) => !p.closed);

// A plan someone can read in a text: for friends who aren't on Guía.
export function planText(p) {
  const pl = p.place || {};
  const when = p.date ? new Date(`${p.date}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) : "sometime soon";
  const maps = pl.maps_url || (pl.place_id ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(pl.name)}&query_place_id=${pl.place_id}` : pl.address ? `https://maps.google.com/?q=${encodeURIComponent(`${pl.name} ${pl.address}`)}` : "");
  return [`Want to go to ${pl.name}? ${when}${p.time ? ` at ${p.time}` : ""}.`, p.note, pl.address, maps].filter(Boolean).join("\n");
}

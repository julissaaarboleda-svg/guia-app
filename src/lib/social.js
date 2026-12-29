import { useEffect, useState } from "react";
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
export const markOutside = (id, guest, status) => after(call("planOutside", { id, guest, status }));
export const removeOutside = (id, guest) => after(call("planOutside", { id, remove: guest }));
// Add-ons on a plan: to-dos, bring list, shared costs (see planExtras in the server).
export const planExtras = (id, op, rest = {}) => after(call("planExtras", { id, op, ...rest }));
export const addPlanGuests = (id, guests, outside, invite = []) => after(call("planAddGuests", { id, guests, outside, invite }));
export const removePlanGuest = (id, guest) => after(call("planRemoveGuest", { id, guest }));
export const remindPlanGuest = (id, guest) => call("planRemind", { id, guest });

// Shared checklists: the list lives in its owner's Notes.
export const shareList = (noteId, to) => call("listShare", { noteId, to });
export const unshareList = (noteId, id) => call("listUnshare", { noteId, id });
export const leaveList = (key) => call("listLeave", { key });
export const sharedLists = () => call("lists");
export const getSharedList = (key) => call("listGet", { key });
export const listOps = (key, ops) => call("listOp", { key, ops });

// Small helpers for the UI.
export const initials = (name) => String(name || "?").split(/\s+/).map((w) => w[0]).join("").replace(/[^A-Za-zÀ-ÿ]/g, "").slice(0, 2).toUpperCase() || "?";
const COLORS = ["#A77C81", "#7D8A53", "#A7773F", "#6F7D8C", "#8C6F5A"];
export const colorFor = (id) => COLORS[[...String(id || "")].reduce((n, c) => n + c.charCodeAt(0), 0) % COLORS.length];
export const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export const planPast = (p) => !!p.date && p.date < todayKey();
// "Did you go? How was it?" only makes sense for a real place you could
// review: not a party, not someone's home, not a place typed by hand.
export const planReviewable = (p) => {
  const pl = p?.place || {};
  if (!pl.name || pl.name === "A place" || pl.custom || p.kind === "party" || !pl.place_id) return false;
  return !/\b(house|home|casa|apartment|apt|condo|backyard)\b|['’]s place\b/i.test(pl.name);
};
export const openPlans = (s) => (s?.plans || []).filter((p) => !p.closed);

// Everyone on a plan in one list: you or the maker first, Guía members, then
// people not on Guía (older plans only had a "friends not on Guía" note).
export function guestList(p) {
  const outside = (p.outside || []).map((o, i) => (typeof o === "string" ? { id: `old${i}`, name: o, status: "invited", outside: true, legacy: true } : { ...o, outside: true }));
  return [{ ...(p.owner || {}), status: "in", owner: true }, ...(p.guests || []), ...outside.filter((o) => !o.legacy)];
}
const firstName = (g) => g.first || String(g.name || "").split(" ")[0];

// A plan someone can read in a text: for friends who aren't on Guía.
export function planText(p) {
  const pl = p.place || {};
  const going = guestList(p).filter((g) => g.status === "in").map(firstName).filter(Boolean);
  const when = p.date ? new Date(`${p.date}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) : "sometime soon";
  const maps = pl.maps_url || (pl.place_id ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(pl.name)}&query_place_id=${pl.place_id}` : pl.address ? `https://maps.google.com/?q=${encodeURIComponent(`${pl.name} ${pl.address}`)}` : "");
  const t = p.time ? (() => { const [h, m] = String(p.time).split(":").map(Number); return Number.isNaN(h) ? p.time : `${((h + 11) % 12) + 1}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`; })() : "";
  const invited = guestList(p).filter((g) => g.status === "invited" && !g.owner).map(firstName).filter(Boolean);
  const link = p.token && typeof window !== "undefined" ? `${window.location.origin}/p/${p.token}` : "";
  return [
    p.title ? `${p.title}${pl.name && pl.name !== p.title && pl.name !== "A place" ? ` at ${pl.name}` : ""}. ${when}${t ? ` at ${t}` : ""}.` : `Want to go to ${pl.name}? ${when}${t ? ` at ${t}` : ""}.`, p.note,
    going.length ? `Going: ${going.join(", ")}` : "", invited.length ? `Invited: ${invited.join(", ")}` : "",
    pl.address, link ? "" : maps, link ? `\nAnswer in Guía: ${link}` : "",
  ].filter(Boolean).join("\n");
}

// The "Answer in Guía" link, for someone signed in: see the plan and answer.
export const planByToken = (token) => call("planByToken", { token });
export const answerPlanToken = async (token, status, mergeOutside) => { const r = await call("planAnswerToken", { token, status, mergeOutside }); cache = null; return r; };

// Things waiting on you: shared places, plan invites to answer, and past plans
// that need "Did you go?". Newest first. Used by Home and the tab dot.
export function friendAlerts(s) {
  if (!s) return [];
  const meId = s.me?.id;
  const out = [];
  (s.inbox || []).forEach((it) => out.push({ id: `share-${it.id}`, person: it.from, text: "shared a place with you", place: it.place?.name, to: "/places?places=shared", at: it.created }));
  openPlans(s).forEach((p) => {
    const mine = p.guests.find((g) => g.id === meId)?.status;
    if (planPast(p)) { if (planReviewable(p)) out.push({ id: `went-${p.id}`, person: p.mine ? null : p.owner, text: "Did you go?", place: p.place?.name, to: `/places?places=plans&went=${p.id}`, at: p.date }); }
    else if (!p.mine && mine === "invited") out.push({ id: `inv-${p.id}`, person: p.owner, text: "invited you to", place: p.place?.name, when: p.date, to: "/places?places=plans", at: p.created });
  });
  return out.sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")));
}

// Shared trips: the group shares the itinerary and saved places.
export const shareTrip = (tripId, to) => call("tripShare", { tripId, to });
export const setTripRole = (tripId, id, role) => call("tripRole", { tripId, id, role });
export const unshareTrip = (tripId, id) => call("tripUnshare", { tripId, id });
export const leaveTrip = (key) => call("tripLeave", { key });
export const sharedTrips = () => call("trips");
export const getSharedTrip = (key) => call("tripGet", { key });
export const setSharedTrip = (key, base, patch) => call("tripSet", { key, base, ...patch });

// Family calendar groups.
export const families = () => call("families");
export const createFamily = (name, people) => call("familyCreate", { name, people });
export const updateFamily = (fid, patch) => call("familyUpdate", { fid, ...patch });
export const joinFamily = (fid, accept) => call("familyJoin", { fid, accept });
export const leaveFamily = (fid) => call("familyLeave", { fid });
export const familyWeek = (fid) => call("familyWeek", { fid });

// The open plan for a saved place, if there is one (matched by Google place id, else by name).
const norm = (x) => String(x || "").trim().toLowerCase();
export function planForPlace(s, place) {
  if (!s || !place) return null;
  return openPlans(s).find((p) => (place.place_id && p.place?.place_id === place.place_id) || (norm(p.place?.name) && norm(p.place?.name) === norm(place.name))) || null;
}
export const planWhenShort = (p) => {
  if (!p?.date) return "";
  const d = new Date(`${p.date}T12:00:00`);
  const today = new Date(); today.setHours(12, 0, 0, 0);
  const diff = Math.round((d - today) / 86400000);
  const day = diff === 0 ? "Today" : diff === 1 ? "Tomorrow" : d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  return [day, planTime(p)].filter(Boolean).join(" at ");
};
export const planTime = (p) => (p?.time ? (() => { const [h, m] = String(p.time).split(":").map(Number); return Number.isNaN(h) ? p.time : `${((h + 11) % 12) + 1}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`; })() : "");

// The cached social state, kept fresh as it changes (plans, friends, inbox).
export function useSocialState() {
  const [st, setSt] = useState(cache);
  useEffect(() => {
    const on = (e) => setSt(e.detail);
    window.addEventListener("guia:social", on);
    if (!cache) loadSocial().catch(() => {});
    return () => window.removeEventListener("guia:social", on);
  }, []);
  return st;
}

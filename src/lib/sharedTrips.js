import { base44 } from "@/api/base44Client";
import { sharedTrips, getSharedTrip, setSharedTrip } from "@/lib/social";

// Trips shared in a group. The owner's trip holds the group's itinerary and
// saved places. Each friend gets their own copy of the trip (a "companion")
// for the parts that stay theirs: packing, budget, memories. Updates to the
// itinerary or saved places go through the friends' service, which merges
// them into the owner's trip; everything else saves to the person's own copy.

const GROUP = ["itinerary", "wish_list"];
const COVER = ["title", "cities", "country", "flag_emoji", "start_date", "end_date", "hero_image_url", "hero_image_pos", "description"];
const reg = new Map(); // tripId -> { key, mine, role, owner, members, base, rec }

export const sharedInfo = (id) => reg.get(id) || null;

const merge = (rec, s, withCover) => {
  const out = { ...rec, itinerary: s.itinerary || [], wish_list: s.wish_list || [], shared_from: s.mine ? null : s.owner, shared_with: s.members, share_role: s.role, share_key: s.key };
  if (withCover) COVER.forEach((k) => { if (s[k] !== undefined && s[k] !== null) out[k] = s[k]; });
  return out;
};
const remember = (id, s, rec) => {
  reg.set(id, { key: s.key, mine: s.mine, role: s.role, owner: s.owner, members: s.members, base: { itinerary: s.itinerary || [], wish_list: s.wish_list || [] }, rec });
};

// After loading trips: add (or create) the trips friends shared with me, with
// the group's latest plan, and note which of mine are shared.
export async function withSharedTrips(list) {
  const out = [...(list || [])];
  for (const t of out) {
    if (t.share_key && !t.shared_from_key) remember(t.id, { key: t.share_key, mine: true, role: "admin", members: t.shared_with || [], itinerary: t.itinerary, wish_list: t.wish_list }, t);
  }
  let shared = [];
  try { shared = (await sharedTrips()).trips || []; } catch { return out; }
  for (const s of shared) {
    let i = out.findIndex((t) => t.shared_from_key === s.key);
    if (i < 0) {
      const cover = {}; COVER.forEach((k) => { if (s[k] != null) cover[k] = s[k]; });
      try {
        const rec = await base44.entities.Trip.create({ ...cover, shared_from_key: s.key, itinerary: [], wish_list: [], packing_items: [], status: "planning" });
        out.push(rec); i = out.length - 1;
      } catch { continue; }
    }
    const m = merge(out[i], s, true);
    remember(out[i].id, s, m);
    out[i] = m;
  }
  // A copy of a trip I'm no longer in: hide it.
  const live = new Set(shared.map((s) => s.key));
  return out.filter((t) => !t.shared_from_key || live.has(t.shared_from_key));
}

// Fresh group plan for one trip (when it's opened).
export async function refreshShared(trip) {
  const r = reg.get(trip.id);
  if (!r) return trip;
  try {
    const s = await getSharedTrip(r.key);
    const m = merge(trip, s, !s.mine);
    remember(trip.id, s, m);
    return m;
  } catch { return trip; }
}

// Called by the Trip data wrapper for shared trips. Returns the trip as the
// group sees it, plus `group_note` when a change wasn't allowed.
export async function routeSharedUpdate(api, id, data) {
  const r = reg.get(id);
  const group = {}; const own = {};
  Object.entries(data || {}).forEach(([k, v]) => { (GROUP.includes(k) ? group : own)[k] = v; });
  // Friends' cover details come from the owner's trip; their own copy keeps the rest.
  if (!r.mine) COVER.forEach((k) => delete own[k]);
  let rec = r.rec || { id };
  let note = "";
  if (Object.keys(group).length) {
    const s = await setSharedTrip(r.key, r.base, group);
    note = s.blocked || "";
    rec = merge(rec, s, !s.mine);
    remember(id, s, rec);
  }
  if (Object.keys(own).length) {
    const saved = await api.update(id, own);
    rec = { ...rec, ...(saved || {}), ...own, itinerary: rec.itinerary, wish_list: rec.wish_list };
    reg.get(id).rec = rec;
  }
  if (note) window.dispatchEvent(new CustomEvent("guia:trip-note", { detail: note }));
  return rec;
}

// My trip was just shared (or unshared) from the group sheet.
export function noteOwnShare(trip, members, key) {
  if (!members.length) { reg.delete(trip.id); return { ...trip, shared_with: [], share_key: null }; }
  const t = { ...trip, shared_with: members, share_key: key };
  remember(trip.id, { key, mine: true, role: "admin", members, itinerary: trip.itinerary, wish_list: trip.wish_list }, t);
  return t;
}

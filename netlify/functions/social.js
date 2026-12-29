// netlify/functions/social.js
//
// Friends, shared places and plans between Guía members. Kept in its own
// Blobs store ("guia-social"), separate from each person's private data, and
// it only ever holds what people choose to share:
//
//   profiles/<uid>            { id, name ("Ana R."), first, avatar_url, findable }
//   requests/<to>/<from>      a pending friend request
//   friends/<uid>/<fid>       { id, name, avatar_url, since }
//   inbox/<uid>/<id>          a place someone shared with you
//   plans/<pid>               { id, owner, place, date, time, note, guests[], outside[{id,name,status}] }
//   planidx/<uid>/<pid>       { closed } — plans you made or were invited to
//   plantok/<token>           { id } — the "Answer in Guía" link for a plan (see plan-public.js)
//   reviews/<placeKey>/<uid>  a review shared with the Guía community
//                             { rid, rating, review, tag, share ("named"|"anon"), at, reports[], hidden }
//
// Emails are never returned to other people. Search only finds people who
// have "Let friends find me by name" on, and only shows name + photo.
// Shared places carry public details only, never notes, stars or "been there".
// POST { action, ...args }.

const { getStore, connectLambda } = require("@netlify/blobs");
const { randomUUID, randomBytes } = require("node:crypto");
const newPlanToken = () => randomBytes(16).toString("base64url");
const push = require("../lib/push.cjs");

const H = { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type, Authorization" };
const json = (statusCode, body) => ({ statusCode, headers: H, body: JSON.stringify(body) });

const PLACE_FIELDS = ["name", "type", "address", "photo_url", "photo_credit", "place_id", "lat", "lng", "maps_url", "website_url", "instagram_url", "tiktok_url", "custom"];
const publicPlace = (p = {}) => {
  const out = {};
  PLACE_FIELDS.forEach((k) => { if (p[k] !== undefined && p[k] !== null && p[k] !== "") out[k] = typeof p[k] === "string" ? p[k].slice(0, 600) : p[k]; });
  out.name = String(out.name || "A place").slice(0, 120);
  return out;
};
const clean = (s, n = 200) => String(s || "").replace(/[<>]/g, "").trim().slice(0, n);
const shortName = (full) => {
  const parts = clean(full, 80).split(/\s+/).filter(Boolean);
  if (!parts.length) return { first: "Guía friend", name: "Guía friend" };
  const first = parts[0][0].toUpperCase() + parts[0].slice(1);
  return { first, name: parts.length > 1 ? `${first} ${parts[parts.length - 1][0].toUpperCase()}.` : first };
};
const card = (p) => p && { id: p.id, name: p.name, first: p.first, avatar_url: p.avatar_url || null };

exports.handler = async (event, context) => {
  connectLambda(event);
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: H, body: "" };
  const user = context.clientContext && context.clientContext.user;
  if (!user) return json(401, { error: "Not signed in" });
  if (event.httpMethod !== "POST") return json(405, { error: "POST only" });
  const me = user.sub || user.email;
  const store = getStore("guia-social");
  const get = (k) => store.get(k, { type: "json" });
  const put = (k, v) => store.setJSON(k, v);
  const keys = async (prefix) => (await store.list({ prefix })).blobs.map((b) => b.key);
  const all = async (prefix) => (await Promise.all((await keys(prefix)).map((k) => get(k)))).filter(Boolean);
  const isFriend = async (fid) => !!(await get(`friends/${me}/${fid}`));

  // Members who haven't opened Guía since friends arrived don't have a card
  // yet. Make one from the name and photo they set in Settings (nothing else),
  // so friends can find them right away. Runs at most every 10 minutes.
  const backfill = async () => {
    const mark = await get("meta/backfill");
    if (mark && Date.now() - mark.at < 10 * 60 * 1000) return;
    await put("meta/backfill", { at: Date.now() });
    try {
      const data = getStore("guia-data");
      const { directories = [] } = await data.list({ directories: true });
      for (const dir of directories) {
        const uid = dir.replace(/\/$/, "");
        if (!uid || (await get(`profiles/${uid}`))) continue;
        const { blobs } = await data.list({ prefix: `${uid}/UserPreferences/` });
        const prefs = blobs[0] ? await data.get(blobs[0].key, { type: "json" }) : null;
        const full = clean(prefs && prefs.display_name, 80);
        if (!full) continue;
        await put(`profiles/${uid}`, { id: uid, full, ...shortName(full), avatar_url: (prefs && prefs.avatar_url) || null, findable: true, updated: new Date().toISOString(), auto: true });
      }
    } catch (e) { console.error("social backfill:", e.message); }
  };

  const meCard = async () => (await get(`profiles/${me}`)) || { id: me, name: "A friend", first: "A friend", avatar_url: null };
  const notify = (uid, type, payload) => push.sendPush(store, uid, type, payload).catch(() => 0);
  const whenText = (p) => (p.date ? new Date(`${p.date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" }) : "sometime soon");

  let body = {};
  try { body = JSON.parse(event.body || "{}"); } catch { return json(400, { error: "Bad request" }); }
  const { action } = body;

  try {
    // Keep my public card current (name and photo from Settings). Called on app start.
    if (action === "profile") {
      const old = (await get(`profiles/${me}`)) || {};
      const n = shortName(body.name || old.full || (user.user_metadata && user.user_metadata.full_name) || "");
      const prof = {
        id: me, full: clean(body.name || old.full, 80), ...n,
        avatar_url: body.avatar_url !== undefined ? (body.avatar_url ? clean(body.avatar_url, 600) : null) : (old.avatar_url || null),
        findable: body.findable !== undefined ? !!body.findable : old.findable !== false,
        updated: new Date().toISOString(),
      };
      await put(`profiles/${me}`, prof);
      // Friends see my latest name and photo.
      const fr = await keys(`friends/${me}/`);
      await Promise.all(fr.map(async (k) => {
        const fid = k.split("/").pop();
        const rec = await get(`friends/${fid}/${me}`);
        if (rec) await put(`friends/${fid}/${me}`, { ...rec, name: prof.name, first: prof.first, avatar_url: prof.avatar_url });
      }));
      return json(200, { profile: card(prof), findable: prof.findable });
    }

    // Everything the app needs in one call.
    if (action === "state") {
      const prof = await get(`profiles/${me}`);
      const [friends, incoming, inbox, idx] = await Promise.all([
        all(`friends/${me}/`), all(`requests/${me}/`), all(`inbox/${me}/`), keys(`planidx/${me}/`),
      ]);
      const plans = (await Promise.all(idx.map(async (k) => {
        const pid = k.split("/").pop();
        const [p, mine] = await Promise.all([get(`plans/${pid}`), get(k)]);
        if (!p) return null;
        if (!p.token) { p.token = newPlanToken(); await put(`plantok/${p.token}`, { id: p.id }); await put(`plans/${pid}`, p); }
        return { ...p, closed: !!(mine && mine.closed), mine: p.owner.id === me };
      }))).filter(Boolean);
      // Requests I've sent that are still waiting.
      const sent = [];
      for (const f of await all(`sentidx/${me}/`)) {
        if (await get(`requests/${f.id}/${me}`)) sent.push(f.id); else await store.delete(`sentidx/${me}/${f.id}`);
      }
      const sentPeople = (await Promise.all(sent.map((id) => get(`profiles/${id}`)))).filter((p) => p && p.findable !== false).map(card);
      return json(200, {
        me: card(prof), findable: prof ? prof.findable !== false : true,
        friends: friends.sort((a, b) => a.name.localeCompare(b.name)),
        incoming: incoming.map((r) => ({ ...r.from, plan: r.plan || null })), sent, sentPeople,
        inbox: inbox.sort((a, b) => String(b.created).localeCompare(String(a.created))),
        plans: plans.sort((a, b) => String(a.date || "9999").localeCompare(String(b.date || "9999"))),
      });
    }

    if (action === "search") {
      // Accents don't matter: "pia" finds Pía, "maria" finds María.
      const fold = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      const q = fold(clean(body.q, 40));
      if (q.length < 2) return json(200, { results: [] });
      await backfill();
      const profs = await all("profiles/");
      const [fr, inc] = await Promise.all([keys(`friends/${me}/`), keys(`requests/${me}/`)]);
      const frIds = new Set(fr.map((k) => k.split("/").pop()));
      const incIds = new Set(inc.map((k) => k.split("/").pop()));
      const results = [];
      for (const p of profs) {
        if (p.id === me || p.findable === false) continue;
        const words = fold(p.full || p.name).split(/\s+/);
        if (!words.some((w) => w.startsWith(q)) && !fold(p.name).startsWith(q)) continue;
        const status = frIds.has(p.id) ? "friend" : incIds.has(p.id) ? "incoming" : (await get(`requests/${p.id}/${me}`)) ? "sent" : "none";
        results.push({ ...card(p), status });
        if (results.length >= 15) break;
      }
      return json(200, { results });
    }

    if (action === "request") {
      const to = clean(body.to, 120);
      const them = await get(`profiles/${to}`);
      if (!them || to === me) return json(404, { error: "Not found" });
      if (await isFriend(to)) return json(200, { status: "friend" });
      const mine = await meCard();
      // They already asked me: that's a yes from both sides.
      if (await get(`requests/${me}/${to}`)) {
        const since = new Date().toISOString();
        await Promise.all([
          put(`friends/${me}/${to}`, { ...card(them), since }), put(`friends/${to}/${me}`, { ...card(mine), since }),
          store.delete(`requests/${me}/${to}`),
        ]);
        return json(200, { status: "friend" });
      }
      await put(`requests/${to}/${me}`, { from: card(mine), created: new Date().toISOString() });
      await put(`sentidx/${me}/${to}`, { id: to });
      await notify(to, "requests", { title: "Friend request", body: `${mine.name} wants to be friends on Guía.`, url: "/settings#friends", tag: `req-${me}` });
      return json(200, { status: "sent" });
    }

    if (action === "respond") {
      const from = clean(body.from, 120);
      const req = await get(`requests/${me}/${from}`);
      if (!req) return json(200, { status: "none" });
      await store.delete(`requests/${me}/${from}`);
      if (!body.accept) return json(200, { status: "declined" });
      const [them, mine] = await Promise.all([get(`profiles/${from}`), meCard()]);
      const since = new Date().toISOString();
      await Promise.all([put(`friends/${me}/${from}`, { ...card(them || req.from), since }), put(`friends/${from}/${me}`, { ...card(mine), since })]);
      await notify(from, "requests", { title: "You're friends", body: `${(mine && mine.name) || "Your friend"} accepted your friend request.`, url: "/settings#friends", tag: `req-${me}` });
      return json(200, { status: "friend" });
    }

    if (action === "unfriend") {
      const fid = clean(body.id, 120);
      await Promise.all([store.delete(`friends/${me}/${fid}`), store.delete(`friends/${fid}/${me}`)]);
      return json(200, { ok: true });
    }

    if (action === "share") {
      const to = (Array.isArray(body.to) ? body.to : []).map((x) => clean(x, 120)).slice(0, 20);
      const mine = await meCard();
      const place = publicPlace(body.place);
      let sent = 0;
      for (const fid of to) {
        if (!(await isFriend(fid))) continue;
        const id = randomUUID();
        await put(`inbox/${fid}/${id}`, { id, from: card(mine), place, note: clean(body.note, 240), created: new Date().toISOString() });
        await notify(fid, "shares", { title: `${mine.first} shared a place`, body: `${place.name}${body.note ? ` · “${clean(body.note, 80)}”` : ""}`, url: "/places?places=shared", tag: `share-${id}` });
        sent++;
      }
      return json(200, { sent });
    }

    // ---- Family calendar ----
    // families/<fid> { id, owner, name, members[{ id, name, first, color, avatar_url, account, status }] }
    // Members with a Guía account ("account": true) join by accepting; others
    // (a child, say) are names the owner adds events for. famidx/<uid>/<fid>.
    // Events stay in each person's own CalEvent records; only "family" ones
    // (details) and "busy" ones (time only) are read here.
    if (["families", "familyCreate", "familyUpdate", "familyJoin", "familyLeave", "familyWeek"].includes(action)) {
      const COLORS = ["#A7773F", "#7D8A53", "#A77C81", "#6F7D8C", "#B08A5B", "#8C6F5A", "#5A7D73", "#9A6A8C"];
      const data = getStore("guia-data");
      const mine = await meCard();
      const famOut = (f) => ({ ...f, isOwner: f.owner === me, myStatus: f.owner === me ? "joined" : ((f.members.find((m) => m.id === me) || {}).status || "invited") });
      const nextColor = (f) => COLORS.find((c) => !f.members.some((m) => m.color === c)) || COLORS[f.members.length % COLORS.length];
      const addPeople = async (f, list) => {
        for (const p of (Array.isArray(list) ? list : []).slice(0, 12)) {
          if (p.account) {
            const fid = clean(p.id, 120);
            if (!fid || f.members.some((m) => m.id === fid) || !(await isFriend(fid))) continue;
            const prof = (await get(`profiles/${fid}`)) || (await get(`friends/${me}/${fid}`));
            if (!prof) continue;
            f.members.push({ ...card({ ...prof, id: fid }), color: nextColor(f), account: true, status: "invited" });
            await put(`famidx/${fid}/${f.id}`, { since: new Date().toISOString() });
            await notify(fid, "shares", { title: `${mine.first} added you to ${f.name}`, body: "See the group's calendar in Guía", url: "/calendar?group=1", tag: `fam-${f.id}` });
          } else {
            const name = clean(p.name, 60); if (!name) continue;
            f.members.push({ id: `p-${Math.random().toString(36).slice(2, 10)}`, name, first: name.split(" ")[0], color: nextColor(f), account: false, status: "joined" });
          }
        }
      };
      const famGet = async (fid) => {
        const f = await get(`families/${clean(fid, 80)}`);
        if (!f || (f.owner !== me && !f.members.some((m) => m.id === me))) return null;
        return f;
      };

      if (action === "families") {
        const list = [];
        for (const k of await keys(`famidx/${me}/`)) {
          const f = await get(`families/${k.slice(`famidx/${me}/`.length)}`);
          if (f && (f.owner === me || f.members.some((m) => m.id === me))) list.push(famOut(f)); else await store.delete(k);
        }
        return json(200, { families: list });
      }
      if (action === "familyCreate") {
        const f = { id: `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, owner: me, name: clean(body.name, 60) || "Family", created: new Date().toISOString(), members: [] };
        f.members.push({ ...card(mine), color: COLORS[0], account: true, status: "joined" });
        await addPeople(f, body.people);
        await put(`families/${f.id}`, f);
        await put(`famidx/${me}/${f.id}`, { since: f.created });
        return json(200, famOut(f));
      }
      const f = await famGet(body.fid);
      if (!f) return json(404, { error: "This family group isn't available anymore." });
      if (action === "familyUpdate") {
        if (f.owner !== me) return json(403, { error: "Only the person who made the group can change it." });
        if (body.name) f.name = clean(body.name, 60);
        await addPeople(f, body.add);
        const drop = (Array.isArray(body.remove) ? body.remove : []).map((x) => clean(x, 120)).filter((x) => x !== me);
        for (const d of drop) await store.delete(`famidx/${d}/${f.id}`);
        f.members = f.members.filter((m) => !drop.includes(m.id));
        if (body.color && body.color.id) f.members = f.members.map((m) => (m.id === body.color.id ? { ...m, color: clean(body.color.value, 9) } : m));
        await put(`families/${f.id}`, f);
        return json(200, famOut(f));
      }
      if (action === "familyJoin") {
        if (body.accept) f.members = f.members.map((m) => (m.id === me ? { ...m, status: "joined" } : m));
        else { f.members = f.members.filter((m) => m.id !== me); await store.delete(`famidx/${me}/${f.id}`); }
        await put(`families/${f.id}`, f);
        return json(200, body.accept ? famOut(f) : { ok: true });
      }
      if (action === "familyLeave") {
        if (f.owner === me) {
          for (const m of f.members) await store.delete(`famidx/${m.id}/${f.id}`);
          await store.delete(`families/${f.id}`);
        } else {
          f.members = f.members.filter((m) => m.id !== me);
          await store.delete(`famidx/${me}/${f.id}`);
          await put(`families/${f.id}`, f);
        }
        return json(200, { ok: true });
      }
      if (f.owner !== me && (f.members.find((m) => m.id === me) || {}).status !== "joined") return json(403, { error: "Join the group to see the family week." });
      // familyWeek: everyone's shared events (busy ones without details).
      const people = f.members.filter((m) => m.account && m.status === "joined");
      const events = [];
      for (const p of people) {
        const { blobs } = await data.list({ prefix: `${p.id}/CalEvent/` });
        const recs = await Promise.all(blobs.map((b) => data.get(b.key, { type: "json" })));
        for (const e of recs) {
          if (!e || !e.date || e.visibility === "private") continue;
          const who = (Array.isArray(e.who) && e.who.length ? e.who : [p.id]).filter((id) => f.members.some((m) => m.id === id));
          const base = { id: e.id, owner: p.id, date: e.date, time: e.time || "", end_time: e.end_time || "", repeat: e.repeat || "none", every: e.every || 1, until: e.until || "", skip: e.skip || [], who: who.length ? who : [p.id], ...(e.kind === "birthday" ? { kind: "birthday", born_year: e.born_year || null } : {}) };
          events.push(e.visibility === "busy" ? { ...base, title: "Busy", busy: true } : { ...base, title: e.title || "Event", location: e.location || "", place_name: e.place_name || "", busy: false });
        }
      }
      return json(200, { family: famOut(f), events });
    }

    // ---- Shared trips ----
    // The trip stays in its owner's Journeys. The group shares the itinerary
    // and saved places; packing, budget and memories stay each person's own.
    // tripshares/<owner>__<tripId> { owner, ownerCard, tripId, members[{...card, role}] }
    // role "add" (add only) or "edit" (change and remove too). tripidx/<uid>/<key>.
    if (["tripShare", "tripRole", "tripUnshare", "tripLeave", "trips", "tripGet", "tripSet"].includes(action)) {
      const data = getStore("guia-data");
      const tripKey = (owner, tid) => `${owner}/Trip/${tid}`;
      const split = (k) => { const [owner, tid] = String(k || "").split("__"); return owner && tid ? { owner, tid } : null; };
      const SHARED = ["id", "title", "cities", "country", "flag_emoji", "start_date", "end_date", "hero_image_url", "hero_image_pos", "itinerary", "wish_list", "description"];
      const out = (key, sh, trip) => {
        const o = { key, mine: sh.owner === me, owner: sh.ownerCard, members: sh.members, role: sh.owner === me ? "admin" : ((sh.members.find((m) => m.id === me) || {}).role || "add") };
        SHARED.forEach((k) => { o[k] = trip[k] !== undefined ? trip[k] : (k === "itinerary" || k === "wish_list" || k === "cities" ? [] : null); });
        o.updated = trip.updated_date || "";
        return o;
      };
      const access = async (key) => {
        const p = split(key); if (!p) return null;
        const sh = await get(`tripshares/${key}`);
        if (!sh || (p.owner !== me && !sh.members.some((m) => m.id === me))) return null;
        const trip = await data.get(tripKey(p.owner, p.tid), { type: "json" });
        return trip ? { ...p, sh, trip } : null;
      };
      const saveGroup = async (key, sh) => {
        if (sh.members.length) await put(`tripshares/${key}`, sh); else await store.delete(`tripshares/${key}`);
        const t = await data.get(tripKey(sh.owner, sh.tripId), { type: "json" });
        if (t) await data.setJSON(tripKey(sh.owner, sh.tripId), { ...t, shared_with: sh.members, share_key: sh.members.length ? key : null });
      };

      if (action === "tripShare") {
        const tid = clean(body.tripId, 120);
        const trip = await data.get(tripKey(me, tid), { type: "json" });
        if (!trip) return json(404, { error: "Trip not found" });
        const key = `${me}__${tid}`;
        const mine = await meCard();
        const sh = (await get(`tripshares/${key}`)) || { owner: me, tripId: tid, members: [], created: new Date().toISOString() };
        sh.ownerCard = card(mine);
        for (const fid of (Array.isArray(body.to) ? body.to : []).map((x) => clean(x, 120)).slice(0, 20)) {
          if (sh.members.some((m) => m.id === fid) || !(await isFriend(fid))) continue;
          const prof = (await get(`profiles/${fid}`)) || (await get(`friends/${me}/${fid}`));
          if (!prof) continue;
          sh.members.push({ ...card({ ...prof, id: fid }), role: "add" });
          await put(`tripidx/${fid}/${key}`, { key, since: new Date().toISOString() });
          await notify(fid, "shares", { title: `${mine.first} added you to a trip`, body: clean(trip.title, 80) || "A trip", url: `/travel?sharedTrip=${encodeURIComponent(key)}`, tag: `trip-${key}` });
        }
        await saveGroup(key, sh);
        return json(200, { key, members: sh.members });
      }
      if (action === "tripRole" || action === "tripUnshare") {
        const key = `${me}__${clean(body.tripId, 120)}`;
        const sh = await get(`tripshares/${key}`);
        if (!sh) return json(200, { members: [] });
        const fid = clean(body.id, 120);
        if (action === "tripRole") sh.members = sh.members.map((m) => (m.id === fid ? { ...m, role: body.role === "edit" ? "edit" : "add" } : m));
        else {
          const drop = fid ? [fid] : sh.members.map((m) => m.id);
          sh.members = sh.members.filter((m) => !drop.includes(m.id));
          await Promise.all(drop.map((d) => store.delete(`tripidx/${d}/${key}`)));
        }
        await saveGroup(key, sh);
        return json(200, { key, members: sh.members });
      }
      if (action === "tripLeave") {
        const key = clean(body.key, 260);
        const sh = await get(`tripshares/${key}`);
        await store.delete(`tripidx/${me}/${key}`);
        if (sh) { sh.members = sh.members.filter((m) => m.id !== me); await saveGroup(key, sh); }
        return json(200, { ok: true });
      }
      if (action === "trips") {
        const trips = [];
        for (const k of await keys(`tripidx/${me}/`)) {
          const key = k.slice(`tripidx/${me}/`.length);
          const a = await access(key);
          if (a) trips.push(out(key, a.sh, a.trip)); else await store.delete(k);
        }
        return json(200, { trips });
      }

      const key = clean(body.key, 260);
      const a = await access(key);
      if (!a) return json(404, { error: "This trip isn't shared with you anymore." });
      if (action === "tripGet") return json(200, out(key, a.sh, a.trip));

      // tripSet: apply what changed since the copy the person had (base) onto
      // the newest trip, so the group's additions never overwrite each other.
      const role = a.owner === me ? "admin" : ((a.sh.members.find((m) => m.id === me) || {}).role || "add");
      const canEdit = role !== "add";
      const mine = await meCard();
      const who = mine.first || "A friend";
      const STAMP = ["added_by", "added_by_id"];
      const fp = (x) => JSON.stringify(Object.keys(x || {}).filter((k) => !STAMP.includes(k)).sort().map((k) => [k, x[k]]));
      const base = body.base || {};
      let blocked = false;
      const trip = { ...a.trip };

      if (Array.isArray(body.itinerary)) {
        const dk = (d) => d.date || `d${d.day}`;
        const cur = (trip.itinerary || []).map((d) => ({ ...d, activities: [...(d.activities || [])] }));
        const baseDays = Array.isArray(base.itinerary) ? base.itinerary : [];
        const subKeys = new Set(body.itinerary.map(dk));
        for (const sd of body.itinerary) {
          const bd = baseDays.find((d) => dk(d) === dk(sd));
          let cd = cur.find((d) => dk(d) === dk(sd));
          const subActs = sd.activities || [];
          const baseActs = (bd && bd.activities) || [];
          const baseSet = new Set(baseActs.map(fp)), subSet = new Set(subActs.map(fp));
          const added = subActs.filter((x) => !baseSet.has(fp(x))).map((x) => (x.added_by ? x : { ...x, added_by: who, added_by_id: me }));
          const removed = new Set(baseActs.filter((x) => !subSet.has(fp(x))).map(fp));
          if (removed.size && !canEdit) { blocked = true; }
          if (!cd) {
            const { activities: _acts, ...rest } = sd; void _acts;
            cd = { ...rest, activities: [] }; cur.push(cd);
          } else if (canEdit) {
            const { activities: _acts, ...rest } = sd; void _acts;
            Object.assign(cd, rest);
          }
          cd.activities = cd.activities.filter((x) => !(canEdit && removed.has(fp(x)))).concat(added.filter((x) => !cd.activities.some((y) => fp(y) === fp(x))))
            .sort((p, q) => String(p.time || "99").localeCompare(String(q.time || "99")));
        }
        const goneDays = baseDays.filter((d) => !subKeys.has(dk(d)));
        if (goneDays.length && !canEdit) blocked = true;
        trip.itinerary = cur.filter((d) => !(canEdit && goneDays.some((g) => dk(g) === dk(d))))
          .sort((p, q) => String(p.date || "").localeCompare(String(q.date || "")) || (Number(p.day) || 0) - (Number(q.day) || 0));
      }
      if (Array.isArray(body.wish_list)) {
        const cur = [...(trip.wish_list || [])];
        const baseW = Array.isArray(base.wish_list) ? base.wish_list : [];
        const baseById = new Map(baseW.map((w) => [w.id, w]));
        const subIds = new Set(body.wish_list.map((w) => w.id));
        for (const w of body.wish_list) {
          const b = baseById.get(w.id);
          const i = cur.findIndex((x) => x.id === w.id);
          if (!b) { if (i < 0) cur.push(w.added_by ? w : { ...w, added_by: who, added_by_id: me }); }
          else if (fp(b) !== fp(w)) { if (canEdit) { if (i >= 0) cur[i] = { ...cur[i], ...w }; } else blocked = true; }
        }
        const gone = baseW.filter((w) => !subIds.has(w.id));
        if (gone.length) { if (canEdit) { for (const g of gone) { const i = cur.findIndex((x) => x.id === g.id); if (i >= 0) cur.splice(i, 1); } } else blocked = true; }
        trip.wish_list = cur;
      }
      trip.updated_date = new Date().toISOString();
      await data.setJSON(tripKey(a.owner, a.tid), trip);
      return json(200, { ...out(key, a.sh, trip), blocked: blocked ? `Only ${a.sh.ownerCard?.first || "the trip's admin"} or someone who can edit can change or remove things here. Your additions were saved.` : "" });
    }

    // ---- Shared checklists ----
    // The list stays in its owner's own Notes; friends it's shared with read
    // and change it through here. shares/<owner>__<noteId> { owner, ownerCard,
    // noteId, members[] } and listidx/<uid>/<key> for the people it's shared with.
    if (["listShare", "listUnshare", "listLeave", "lists", "listGet", "listOp"].includes(action)) {
      const data = getStore("guia-data");
      const noteKey = (owner, nid) => `${owner}/Note/${nid}`;
      const split = (k) => { const [owner, nid] = String(k || "").split("__"); return owner && nid ? { owner, nid } : null; };
      const out = (key, sh, note) => ({
        key, mine: sh.owner === me, owner: sh.ownerCard, members: sh.members, id: note.id,
        title: note.title || "Untitled list", list_items: note.list_items || [], list_note: note.list_note || "", updated: note.updated_date || "",
      });
      const access = async (key) => {
        const p = split(key); if (!p) return null;
        const sh = await get(`shares/${key}`);
        if (!sh || (p.owner !== me && !sh.members.some((m) => m.id === me))) return null;
        const note = await data.get(noteKey(p.owner, p.nid), { type: "json" });
        return note ? { ...p, sh, note } : null;
      };
      const saveMembers = async (key, sh, note) => {
        if (sh.members.length) await put(`shares/${key}`, sh); else await store.delete(`shares/${key}`);
        const fresh = (await data.get(noteKey(sh.owner, sh.noteId), { type: "json" })) || note;
        await data.setJSON(noteKey(sh.owner, sh.noteId), { ...fresh, shared_with: sh.members, share_key: sh.members.length ? key : null });
      };

      if (action === "listShare") {
        const nid = clean(body.noteId, 120);
        const note = await data.get(noteKey(me, nid), { type: "json" });
        if (!note) return json(404, { error: "List not found" });
        const key = `${me}__${nid}`;
        const mine = await meCard();
        const sh = (await get(`shares/${key}`)) || { owner: me, noteId: nid, members: [], created: new Date().toISOString() };
        sh.ownerCard = card(mine);
        const to = (Array.isArray(body.to) ? body.to : []).map((x) => clean(x, 120)).slice(0, 20);
        for (const fid of to) {
          if (sh.members.some((m) => m.id === fid) || !(await isFriend(fid))) continue;
          const prof = (await get(`profiles/${fid}`)) || (await get(`friends/${me}/${fid}`));
          if (!prof) continue;
          sh.members.push(card({ ...prof, id: fid }));
          await put(`listidx/${fid}/${key}`, { key, since: new Date().toISOString() });
          await notify(fid, "shares", { title: `${mine.first} shared a list`, body: clean(note.title, 80) || "A checklist", url: `/notes?shared=${encodeURIComponent(key)}`, tag: `list-${key}` });
        }
        await saveMembers(key, sh, note);
        return json(200, { key, members: sh.members });
      }

      if (action === "listUnshare") {
        const nid = clean(body.noteId, 120);
        const key = `${me}__${nid}`;
        const sh = await get(`shares/${key}`);
        if (!sh) return json(200, { members: [] });
        const drop = body.id ? [clean(body.id, 120)] : sh.members.map((m) => m.id);
        sh.members = sh.members.filter((m) => !drop.includes(m.id));
        await Promise.all(drop.map((fid) => store.delete(`listidx/${fid}/${key}`)));
        await saveMembers(key, sh, await data.get(noteKey(me, nid), { type: "json" }) || {});
        return json(200, { members: sh.members });
      }

      if (action === "listLeave") {
        const key = clean(body.key, 260);
        const sh = await get(`shares/${key}`);
        await store.delete(`listidx/${me}/${key}`);
        if (sh) { sh.members = sh.members.filter((m) => m.id !== me); await saveMembers(key, sh, {}); }
        return json(200, { ok: true });
      }

      if (action === "lists") {
        const lists = [];
        for (const k of await keys(`listidx/${me}/`)) {
          const key = k.slice(`listidx/${me}/`.length);
          const a = await access(key);
          if (a) lists.push(out(key, a.sh, a.note)); else await store.delete(k);
        }
        return json(200, { lists: lists.sort((x, y) => String(y.updated).localeCompare(String(x.updated))) });
      }

      const key = clean(body.key, 260);
      const a = await access(key);
      if (!a) return json(404, { error: "This list isn't shared with you anymore." });
      if (action === "listGet") return json(200, out(key, a.sh, a.note));

      // listOp: apply small changes to the freshest copy so two people's
      // changes don't overwrite each other.
      const mine = await meCard();
      const who = a.owner === me ? (mine.first || "You") : mine.first;
      const items = [...(a.note.list_items || [])];
      const find = (op) => (items[op.idx] && items[op.idx].text === op.text ? op.idx : items.findIndex((i) => i.text === op.text));
      for (const op of (Array.isArray(body.ops) ? body.ops : []).slice(0, 50)) {
        if (op.type === "toggle") {
          const i = find(op); if (i < 0) continue;
          const checked = op.checked !== undefined ? !!op.checked : !items[i].checked;
          items[i] = { ...items[i], checked, checked_by: checked ? who : undefined, checked_by_id: checked ? me : undefined };
        } else if (op.type === "add") {
          const text = clean(op.text, 300); if (!text) continue;
          items.push({ text, checked: false, added_by: who, added_by_id: me, ...(op.aisle ? { aisle: clean(op.aisle, 20) } : {}) });
        } else if (op.type === "aisle") {
          const i = find(op); if (i >= 0) items[i] = { ...items[i], aisle: clean(op.aisle, 20) };
        } else if (op.type === "remove" && a.owner === me) {
          const i = find(op); if (i >= 0) items.splice(i, 1);
        } else if (op.type === "clear" && a.owner === me) {
          // Remember what was bought (the list's "usuals"), then clear it.
          const u = { ...(a.note.list_usuals || {}) };
          const day = new Date().toISOString().slice(0, 10);
          for (const it of items) if (it.checked) {
            const k = String(it.text || "").split(",")[0].replace(/\(.*?\)/g, "").trim().toLowerCase();
            if (!k || k.length > 60) continue;
            const t = String(it.text).split(",")[0].replace(/\(.*?\)/g, "").trim();
            u[k] = { text: (u[k] && u[k].text) || t.charAt(0).toUpperCase() + t.slice(1), n: ((u[k] && u[k].n) || 0) + 1, last: day, ...(it.aisle ? { aisle: it.aisle } : {}) };
          }
          a.note.list_usuals = u;
          for (let i = items.length - 1; i >= 0; i--) if (items[i].checked) items.splice(i, 1);
        }
      }
      const note = { ...a.note, list_items: items, updated_date: new Date().toISOString() };
      await data.setJSON(noteKey(a.owner, a.nid), note);
      return json(200, out(key, a.sh, note));
    }

    if (action === "dismiss") {
      await store.delete(`inbox/${me}/${clean(body.id, 120)}`);
      return json(200, { ok: true });
    }

    if (action === "plan") {
      const mine = await meCard();
      const guests = [];
      for (const fid of (Array.isArray(body.guests) ? body.guests : []).slice(0, 20)) {
        const f = await get(`friends/${me}/${clean(fid, 120)}`);
        if (f) guests.push({ id: f.id, name: f.name, first: f.first, avatar_url: f.avatar_url || null, status: "invited" });
      }
      // People found by name who aren't friends yet: they get the invite, and
      // saying "I'm in" also makes you friends. Only findable members.
      const invited = [];
      for (const uid of (Array.isArray(body.invite) ? body.invite : []).slice(0, 10)) {
        const id2 = clean(uid, 120);
        if (id2 === me || guests.some((g) => g.id === id2)) continue;
        const p = await get(`profiles/${id2}`);
        if (!p || p.findable === false) continue;
        guests.push({ id: p.id, name: p.name, first: p.first, avatar_url: p.avatar_url || null, status: "invited", newFriend: !(await isFriend(p.id)) });
        invited.push(p.id);
      }
      const id = randomUUID();
      const token = newPlanToken();
      const plan = {
        id, token, owner: card(mine), place: publicPlace(body.place),
        date: /^\d{4}-\d{2}-\d{2}$/.test(body.date || "") ? body.date : null, time: clean(body.time, 20) || null,
        note: clean(body.note, 240), guests,
        // A calendar event with guests: its own name ("Lunch with Pia") besides the place.
        ...(clean(body.title, 80) ? { title: clean(body.title, 80) } : {}),
        ...(body.kind === "party" ? { kind: "party", list_key: clean(body.list_key, 260) || "" } : {}),
        // People not on Guía, by name. Only the plan's maker marks their answer.
        outside: (Array.isArray(body.outside) ? body.outside : []).map((n) => clean(typeof n === "string" ? n : n && n.name, 40)).filter(Boolean).slice(0, 15)
          .map((name) => ({ id: randomUUID().slice(0, 8), name, status: "invited" })),
        created: new Date().toISOString(),
      };
      await put(`plans/${id}`, plan);
      await put(`plantok/${token}`, { id });
      await Promise.all([me, ...guests.map((g) => g.id)].map((u) => put(`planidx/${u}/${id}`, { closed: false })));
      for (const g of guests.filter((x) => x.newFriend)) {
        if (!(await get(`requests/${g.id}/${me}`))) {
          await put(`requests/${g.id}/${me}`, { from: card(mine), created: new Date().toISOString(), plan: { id, place: plan.place.name, date: plan.date, time: plan.time } });
          await put(`sentidx/${me}/${g.id}`, { id: g.id });
        }
      }
      for (const g of guests) await notify(g.id, "plans", { title: plan.kind === "party" ? `🎉 ${mine.first} invited you to a party` : `${mine.first} invited you`, body: `${plan.title || plan.place.name} · ${whenText(plan)}${plan.time ? ` at ${plan.time}` : ""}. Tap to answer.`, url: "/places?places=plans", tag: `plan-${id}` });
      return json(200, { plan: { ...plan, mine: true, closed: false } });
    }

    // The "Answer in Guía" link, opened by someone signed in to Guía. Anyone on
    // Guía with the link can answer: if they weren't on the plan yet, saying
    // "I'm in" or "Can't make it" adds them, and the plan shows up in their app.
    if (action === "planByToken" || action === "planAnswerToken") {
      const t = String(body.token || "");
      if (!/^[A-Za-z0-9_-]{16,64}$/.test(t)) return json(400, { error: "Bad link" });
      const ref = await get(`plantok/${t}`);
      const plan = ref && (await get(`plans/${ref.id}`));
      if (!plan) return json(404, { error: "This plan is no longer around." });
      const owner = plan.owner.id === me;
      let g = plan.guests.find((x) => x.id === me);
      if (action === "planAnswerToken" && !owner) {
        // Answered by name earlier on this phone, then signed in: drop the name answer.
        const merge = String(body.mergeOutside || "").slice(0, 20);
        const hadName = merge && Array.isArray(plan.outside) && plan.outside.some((o) => typeof o !== "string" && o.id === merge);
        if (merge && Array.isArray(plan.outside)) plan.outside = plan.outside.filter((o) => typeof o === "string" || o.id !== merge);
        // Answered by name, then joined Guía from the plan page: offer the host a friend request.
        if (hadName && plan.owner.id !== me && !(await isFriend(plan.owner.id)) && !(await get(`requests/${plan.owner.id}/${me}`))) {
          const mineCard = await meCard();
          await put(`requests/${plan.owner.id}/${me}`, { from: card(mineCard), created: new Date().toISOString(), plan: { id: plan.id, place: plan.place.name, date: plan.date, time: plan.time } });
          await put(`sentidx/${me}/${plan.owner.id}`, { id: plan.owner.id });
          await notify(plan.owner.id, "requests", { title: `${mineCard.first} joined Guía`, body: `They answered your ${plan.title || plan.place.name} plan. Add them as a friend?`, url: "/settings#friends", tag: `joined-${me}` });
        }
        const status = body.status === "out" ? "out" : "in";
        const was = g ? g.status : null;
        if (!g) {
          const mine = await meCard();
          g = { id: me, name: mine.name, first: mine.first, avatar_url: mine.avatar_url || null, status, viaLink: true };
          plan.guests.push(g);
          await put(`planidx/${me}/${plan.id}`, { closed: false });
        } else g.status = status;
        await put(`plans/${plan.id}`, plan);
        if (was !== status && !hadName) await notify(plan.owner.id, "plans", { title: status === "in" ? `${g.first || g.name} is in` : `${g.first || g.name} can't make it`, body: `${plan.title || plan.place.name} · ${whenText(plan)}`, url: "/places?places=plans", tag: `plan-${plan.id}` });
      }
      return json(200, { plan: { ...plan, mine: owner }, myStatus: owner ? "in" : g ? g.status : null });
    }

    // The host editing the guest list after the plan is made: add friends or
    // people not on Guía, remove a guest, or nudge someone who hasn't answered.
    if (action === "planAddGuests" || action === "planRemoveGuest" || action === "planRemind") {
      const pid = clean(body.id, 120);
      const plan = await get(`plans/${pid}`);
      if (!plan) return json(404, { error: "Plan not found" });
      if (plan.owner.id !== me) return json(403, { error: "Only the person who made the plan can change who's invited" });
      const mine = await meCard();
      if (action === "planAddGuests") {
        const added = [];
        for (const fid of (Array.isArray(body.guests) ? body.guests : []).slice(0, 20)) {
          const id2 = clean(fid, 120);
          if (id2 === me || plan.guests.some((g) => g.id === id2)) continue;
          const f = await get(`friends/${me}/${id2}`);
          if (!f) continue;
          plan.guests.push({ id: f.id, name: f.name, first: f.first, avatar_url: f.avatar_url || null, status: "invited" });
          added.push(f.id);
        }
        // Found by name on Guía, not friends yet: same as on a new plan.
        for (const uid of (Array.isArray(body.invite) ? body.invite : []).slice(0, 10)) {
          const id2 = clean(uid, 120);
          if (id2 === me || plan.guests.some((g) => g.id === id2)) continue;
          const p2 = await get(`profiles/${id2}`);
          if (!p2 || p2.findable === false) continue;
          const nf = !(await isFriend(p2.id));
          plan.guests.push({ id: p2.id, name: p2.name, first: p2.first, avatar_url: p2.avatar_url || null, status: "invited", newFriend: nf });
          added.push(p2.id);
          if (nf && !(await get(`requests/${p2.id}/${me}`))) {
            await put(`requests/${p2.id}/${me}`, { from: card(mine), created: new Date().toISOString(), plan: { id: pid, place: plan.place.name, date: plan.date, time: plan.time } });
            await put(`sentidx/${me}/${p2.id}`, { id: p2.id });
          }
        }
        plan.outside = (plan.outside || []).map((o, i) => (typeof o === "string" ? { id: `old${i}`, name: o, status: "invited" } : o));
        for (const n of (Array.isArray(body.outside) ? body.outside : []).slice(0, 15)) {
          const name = clean(n, 40);
          if (name && plan.outside.length < 30 && !plan.outside.some((o) => String(o.name).toLowerCase() === name.toLowerCase())) plan.outside.push({ id: randomUUID().slice(0, 8), name, status: "invited" });
        }
        await put(`plans/${pid}`, plan);
        for (const uid of added) {
          await put(`planidx/${uid}/${pid}`, { closed: false });
          await notify(uid, "plans", { title: `${mine.first} invited you`, body: `${plan.title || plan.place.name} · ${whenText(plan)}${plan.time ? ` at ${plan.time}` : ""}. Tap to answer.`, url: "/calendar", tag: `plan-${pid}` });
        }
      }
      if (action === "planRemoveGuest") {
        const gid = clean(body.guest, 120);
        if (gid === me) return json(400, { error: "You can't remove yourself. Cancel the plan instead." });
        plan.guests = plan.guests.filter((g) => g.id !== gid);
        await put(`plans/${pid}`, plan);
        await store.delete(`planidx/${gid}/${pid}`);
      }
      if (action === "planRemind") {
        const g = plan.guests.find((x) => x.id === clean(body.guest, 120));
        if (!g) return json(404, { error: "Not on this plan" });
        const last = g.reminded ? Date.parse(g.reminded) : 0;
        if (Date.now() - last < 6 * 3600 * 1000) return json(429, { error: "You reminded them recently. Give them a little time." });
        g.reminded = new Date().toISOString();
        await put(`plans/${pid}`, plan);
        await notify(g.id, "plans", { title: `${mine.first} is waiting on your answer`, body: `${plan.title || plan.place.name} · ${whenText(plan)}. Tap to answer.`, url: "/places?places=plans", tag: `plan-${pid}` });
      }
      return json(200, { plan: { ...plan, mine: true } });
    }

    // Add-ons on a plan: to-dos (who's doing what), a bring list guests can
    // claim, and shared costs split between people. The host's private budget
    // lives on their own calendar event, never here.
    if (action === "planExtras") {
      const pid = clean(body.id, 120);
      const plan = await get(`plans/${pid}`);
      if (!plan) return json(404, { error: "Plan not found" });
      const owner = plan.owner.id === me;
      const g = plan.guests.find((x) => x.id === me);
      if (!owner && (!g || g.status === "out")) return json(403, { error: "Not on this plan" });
      const x = plan.extras || (plan.extras = {});
      x.on = Array.isArray(x.on) ? x.on : [];
      x.todos = x.todos || []; x.bring = x.bring || []; x.costs = x.costs || []; x.settled = x.settled || {};
      const op = String(body.op || "");
      const item = (list) => list.find((t) => t.id === body.item);
      const mine = await meCard();
      const people = () => [plan.owner.id, ...plan.guests.filter((y) => y.status !== "out").map((y) => y.id), ...(plan.outside || []).filter((o) => typeof o !== "string" && o.status !== "out").map((o) => `o:${o.id}`)];
      const nameOf = (id) => (id === plan.owner.id ? plan.owner.first : plan.guests.find((y) => y.id === id)?.first || (plan.outside || []).find((o) => `o:${o.id}` === id)?.name || "Someone");
      const canEdit = (t) => owner || t.by === me;
      if (op === "on" || op === "off") {
        if (!owner) return json(403, { error: "Only the host can change this" });
        const k = clean(body.part, 12);
        if (!["todos", "bring", "budget", "notes"].includes(k)) return json(400, { error: "Bad part" });
        x.on = op === "on" ? [...new Set([...x.on, k])] : x.on.filter((y) => y !== k);
      } else if (op === "split") {
        if (!owner) return json(403, { error: "Only the host can change this" });
        x.split = !!body.value;
      } else if (op === "todoAdd" || op === "bringAdd") {
        const text = clean(body.text, 80);
        if (!text) return json(400, { error: "Add some text" });
        const list = op === "todoAdd" ? x.todos : x.bring;
        if (list.length >= 40) return json(400, { error: "That's a lot. Remove a few first." });
        const t = { id: randomUUID().slice(0, 8), text, by: me };
        if (op === "todoAdd") {
          t.done = false;
          t.assignee = owner && body.assignee && people().includes(body.assignee) ? body.assignee : null;
          t.due = /^\d{4}-\d{2}-\d{2}$/.test(body.due || "") ? body.due : null;
          if (t.assignee && t.assignee !== me && !t.assignee.startsWith("o:")) await notify(t.assignee, "plans", { title: `${mine.first} asked you to: ${text}`, body: `${plan.title || plan.place.name} · ${whenText(plan)}`, url: "/calendar", tag: `todo-${t.id}` });
        }
        list.push(t);
      } else if (op === "todoDone") {
        const t = item(x.todos); if (!t) return json(404, { error: "Not found" });
        if (!owner && t.assignee && t.assignee !== me) return json(403, { error: "That one is someone else's" });
        t.done = !!body.value;
      } else if (op === "todoSet") {
        const t = item(x.todos); if (!t) return json(404, { error: "Not found" });
        if (!owner) return json(403, { error: "Only the host can change this" });
        if (body.assignee !== undefined) {
          const a = body.assignee && people().includes(body.assignee) ? body.assignee : null;
          if (a && a !== t.assignee && a !== me && !a.startsWith("o:")) await notify(a, "plans", { title: `${mine.first} asked you to: ${t.text}`, body: `${plan.title || plan.place.name} · ${whenText(plan)}`, url: "/calendar", tag: `todo-${t.id}` });
          t.assignee = a;
        }
        if (body.due !== undefined) t.due = /^\d{4}-\d{2}-\d{2}$/.test(body.due || "") ? body.due : null;
      } else if (op === "claim") {
        const t = item(x.bring); if (!t) return json(404, { error: "Not found" });
        if (body.value) { if (t.claimed && t.claimed !== me) return json(409, { error: `${nameOf(t.claimed)} is already bringing that` }); t.claimed = me; }
        else if (t.claimed === me || owner) t.claimed = null;
      } else if (op === "costAdd") {
        if (!x.split) return json(400, { error: "Costs aren't shared on this plan" });
        const amount = Math.round(Number(body.amount) * 100) / 100;
        if (!(amount > 0 && amount < 100000)) return json(400, { error: "Add an amount" });
        const all = people();
        const paid = all.includes(body.paid_by) ? body.paid_by : me;
        if (!owner && paid !== me) return json(403, { error: "You can add what you paid" });
        const share = Array.isArray(body.share) ? body.share.filter((y) => all.includes(y)) : "all";
        x.costs.push({ id: randomUUID().slice(0, 8), label: clean(body.label, 60) || "Cost", amount, paid_by: paid, share: Array.isArray(share) && share.length ? share : "all", by: me });
      } else if (op === "settle") {
        const k = `${clean(body.from, 140)}>${clean(body.to, 140)}`;
        if (!owner && !k.endsWith(`>${me}`) && !k.startsWith(`${me}>`)) return json(403, { error: "Not yours to mark" });
        if (body.value) x.settled[k] = true; else delete x.settled[k];
      } else if (op === "delete") {
        const key = ["todos", "bring", "costs"].includes(body.list) ? body.list : null;
        const t = key && item(x[key]); if (!t) return json(404, { error: "Not found" });
        if (!canEdit(t) && !(key === "costs" && t.paid_by === me)) return json(403, { error: "Only the host or whoever added it can remove it" });
        x[key] = x[key].filter((y) => y.id !== t.id);
      } else return json(400, { error: "Unknown" });
      await put(`plans/${pid}`, plan);
      return json(200, { plan: { ...plan, mine: owner } });
    }

    // I'm in / Can't make it (guests), or edit/cancel (whoever made it).
    if (action === "planOutside") {
      const pid = clean(body.id, 120);
      const plan = await get(`plans/${pid}`);
      if (!plan) return json(404, { error: "Plan not found" });
      if (plan.owner.id !== me) return json(403, { error: "Only the person who made the plan can change it" });
      plan.outside = (plan.outside || []).map((o, i) => (typeof o === "string" ? { id: `old${i}`, name: o, status: "invited" } : o));
      if (body.add) plan.outside.push({ id: randomUUID().slice(0, 8), name: clean(body.add, 40), status: "invited" });
      if (body.remove) plan.outside = plan.outside.filter((o) => o.id !== body.remove);
      const g = plan.outside.find((o) => o.id === body.guest);
      if (g && ["invited", "in", "out"].includes(body.status)) g.status = body.status;
      await put(`plans/${pid}`, plan);
      return json(200, { plan: { ...plan, mine: true } });
    }

    if (action === "planRsvp" || action === "planEdit" || action === "planCancel") {
      const pid = clean(body.id, 120);
      const plan = await get(`plans/${pid}`);
      if (!plan) return json(404, { error: "Plan not found" });
      const owner = plan.owner.id === me;
      if (action === "planRsvp") {
        const g = plan.guests.find((x) => x.id === me);
        if (!g) return json(403, { error: "Not invited" });
        const was = g.status;
        g.status = body.status === "out" ? "out" : "in";
        // Invited by name: "I'm in" also accepts the friend request; "Can't make it" declines it.
        if (g.newFriend) {
          const req = await get(`requests/${me}/${plan.owner.id}`);
          if (req) await store.delete(`requests/${me}/${plan.owner.id}`);
          if (g.status === "in" && !(await isFriend(plan.owner.id))) {
            const [them, mine] = await Promise.all([get(`profiles/${plan.owner.id}`), meCard()]);
            const since = new Date().toISOString();
            await Promise.all([put(`friends/${me}/${plan.owner.id}`, { ...card(them || plan.owner), since }), put(`friends/${plan.owner.id}/${me}`, { ...card(mine), since })]);
          }
          g.newFriend = false;
        }
        if (was !== g.status) await notify(plan.owner.id, "plans", { title: g.status === "in" ? `${g.first || g.name} is in` : `${g.first || g.name} can't make it`, body: `${plan.title || plan.place.name} · ${whenText(plan)}`, url: "/places?places=plans", tag: `plan-${pid}` });
      } else if (!owner) return json(403, { error: "Only the person who made the plan can change it" });
      if (action === "planCancel") {
        if (plan.token) await store.delete(`plantok/${plan.token}`);
        await Promise.all([store.delete(`plans/${pid}`), ...[plan.owner.id, ...plan.guests.map((g) => g.id)].map((u) => store.delete(`planidx/${u}/${pid}`))]);
        return json(200, { cancelled: true });
      }
      if (action === "planEdit") {
        if (body.date !== undefined) plan.date = /^\d{4}-\d{2}-\d{2}$/.test(body.date || "") ? body.date : null;
        if (body.time !== undefined) plan.time = clean(body.time, 20) || null;
        if (body.note !== undefined) plan.note = clean(body.note, 240);
        if (body.title !== undefined) plan.title = clean(body.title, 80);
        if (body.place && typeof body.place === "object") plan.place = publicPlace(body.place);
      }
      await put(`plans/${pid}`, plan);
      return json(200, { plan: { ...plan, mine: owner } });
    }

    // "Did you go?" answered, or "Hide this plan" — just for me.
    if (action === "planClose") {
      const pid = clean(body.id, 120);
      if (await get(`planidx/${me}/${pid}`)) await put(`planidx/${me}/${pid}`, { closed: true });
      return json(200, { ok: true });
    }

    // ---- Phone notifications ----
    if (action === "pushKey") return json(200, { key: process.env.VAPID_PUBLIC_KEY || null });
    if (action === "pushSubscribe") {
      const sub = body.subscription;
      if (!sub || !sub.endpoint || !sub.keys) return json(400, { error: "Bad subscription" });
      const k = push.subKey(me, sub.endpoint);
      const old = await get(k);
      await put(k, { sub, prefs: { ...push.defaultPrefs(), ...((old && old.prefs) || {}), ...(body.prefs || {}) }, created: (old && old.created) || new Date().toISOString() });
      return json(200, { ok: true, prefs: (await get(k)).prefs });
    }
    if (action === "pushPrefs") {
      const k = push.subKey(me, body.endpoint || "");
      const rec = await get(k);
      if (!rec) return json(404, { error: "Not subscribed" });
      const prefs = { ...rec.prefs };
      push.TYPES.forEach((t) => { if (body.prefs && typeof body.prefs[t] === "boolean") prefs[t] = body.prefs[t]; });
      await put(k, { ...rec, prefs });
      return json(200, { prefs });
    }
    if (action === "pushStatus") {
      const rec = body.endpoint ? await get(push.subKey(me, body.endpoint)) : null;
      return json(200, { configured: push.ready(), subscribed: !!rec, prefs: rec ? rec.prefs : push.defaultPrefs() });
    }
    if (action === "pushUnsubscribe") {
      if (body.endpoint) await store.delete(push.subKey(me, body.endpoint));
      return json(200, { ok: true });
    }
    if (action === "pushTest") {
      const n = await notify(me, "requests", { title: "Notifications are on", body: "You'll hear from Guía when friends reach out.", url: "/settings#notifications", tag: "test" });
      return json(200, { sent: n });
    }

    // ---- Community reviews ----
    // Only reviews people chose to share ("named" or "anon") are stored here.
    // Who wrote an anonymous review is never returned. Reporters are never returned.
    const placeKey = (k) => { const v = String(k || "").replace(/[^A-Za-z0-9:_|.-]/g, "").slice(0, 180); return v.length > 2 ? v : null; };
    if (action === "reviewPut") {
      const key = placeKey(body.key);
      if (!key) return json(400, { error: "Bad place" });
      const k = `reviews/${key}/${me}`;
      const old = (await get(k)) || {};
      const rating = Math.max(0, Math.min(5, Math.round(Number(body.rating) || 0)));
      const share = body.share === "anon" ? "anon" : "named";
      await put(k, {
        rid: old.rid || randomUUID(), rating, review: clean(body.review, 1200), tag: clean(body.tag, 40),
        share, place_name: clean(body.name, 120), at: old.at || new Date().toISOString(), edited: old.at ? new Date().toISOString() : null,
        reports: old.reports || [], hidden: !!old.hidden,
      });
      return json(200, { ok: true });
    }
    if (action === "reviewDelete") {
      const key = placeKey(body.key);
      if (key) await store.delete(`reviews/${key}/${me}`);
      return json(200, { ok: true });
    }
    if (action === "reviewsGet") {
      const list = (Array.isArray(body.keys) ? body.keys : []).map(placeKey).filter(Boolean).slice(0, 80);
      const full = !!body.full;
      const out = {};
      const cards = {};
      await Promise.all(list.map(async (key) => {
        const ks = await keys(`reviews/${key}/`);
        const recs = (await Promise.all(ks.map(async (k) => { const r = await get(k); return r && { ...r, uid: k.split("/").pop() }; }))).filter((r) => r && !r.hidden);
        const rated = recs.filter((r) => r.rating > 0);
        const sum = {
          count: recs.length,
          avg: rated.length ? Math.round((rated.reduce((a, r) => a + r.rating, 0) / rated.length) * 10) / 10 : 0,
          goBack: recs.filter((r) => r.tag === "Would go back").length,
        };
        if (full) {
          const sorted = recs.sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 40);
          sum.reviews = await Promise.all(sorted.map(async (r) => {
            let who = null;
            if (r.share === "named") {
              if (!(r.uid in cards)) cards[r.uid] = card(await get(`profiles/${r.uid}`));
              const c = cards[r.uid];
              who = c ? { first: c.first || "Guía member", avatar_url: c.avatar_url || null } : { first: "Guía member", avatar_url: null };
            }
            return { rid: r.rid, rating: r.rating, review: r.review, tag: r.tag, at: r.at, who, mine: r.uid === me, reported: (r.reports || []).includes(me) };
          }));
        }
        out[key] = sum;
      }));
      return json(200, { places: out });
    }
    if (action === "reviewReport") {
      const key = placeKey(body.key);
      if (!key || !body.rid) return json(400, { error: "Bad request" });
      for (const k of await keys(`reviews/${key}/`)) {
        const r = await get(k);
        if (!r || r.rid !== body.rid) continue;
        if (k.endsWith(`/${me}`)) return json(400, { error: "That's your review" });
        const reports = [...new Set([...(r.reports || []), me])];
        await put(k, { ...r, reports, hidden: r.hidden || reports.length >= 3 });
        return json(200, { ok: true, hidden: reports.length >= 3 });
      }
      return json(404, { error: "Not found" });
    }

    return json(400, { error: "Unknown action" });
  } catch (err) {
    console.error("social error:", err);
    return json(500, { error: "Something went wrong" });
  }
};

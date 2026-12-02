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
//   plans/<pid>               { id, owner, place, date, time, sometime, note, guests[], outside[] }
//   planidx/<uid>/<pid>       { closed } — plans you made or were invited to
//
// Emails are never returned to other people. Search only finds people who
// have "Let friends find me by name" on, and only shows name + photo.
// Shared places carry public details only, never notes, stars or "been there".
// POST { action, ...args }.

const { getStore, connectLambda } = require("@netlify/blobs");
const { randomUUID } = require("node:crypto");

const H = { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type, Authorization" };
const json = (statusCode, body) => ({ statusCode, headers: H, body: JSON.stringify(body) });

const PLACE_FIELDS = ["name", "type", "address", "photo_url", "photo_credit", "place_id", "lat", "lng", "maps_url", "website_url", "instagram_url", "tiktok_url"];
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
        return { ...p, closed: !!(mine && mine.closed), mine: p.owner.id === me };
      }))).filter(Boolean);
      // Requests I've sent that are still waiting.
      const sent = [];
      for (const f of await all(`sentidx/${me}/`)) {
        if (await get(`requests/${f.id}/${me}`)) sent.push(f.id); else await store.delete(`sentidx/${me}/${f.id}`);
      }
      return json(200, {
        me: card(prof), findable: prof ? prof.findable !== false : true,
        friends: friends.sort((a, b) => a.name.localeCompare(b.name)),
        incoming: incoming.map((r) => r.from), sent,
        inbox: inbox.sort((a, b) => String(b.created).localeCompare(String(a.created))),
        plans: plans.sort((a, b) => String(a.date || "9999").localeCompare(String(b.date || "9999"))),
      });
    }

    if (action === "search") {
      const q = clean(body.q, 40).toLowerCase();
      if (q.length < 2) return json(200, { results: [] });
      await backfill();
      const profs = await all("profiles/");
      const [fr, inc] = await Promise.all([keys(`friends/${me}/`), keys(`requests/${me}/`)]);
      const frIds = new Set(fr.map((k) => k.split("/").pop()));
      const incIds = new Set(inc.map((k) => k.split("/").pop()));
      const results = [];
      for (const p of profs) {
        if (p.id === me || p.findable === false) continue;
        const words = String(p.full || p.name).toLowerCase().split(/\s+/);
        if (!words.some((w) => w.startsWith(q)) && !String(p.name).toLowerCase().startsWith(q)) continue;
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
      const mine = await get(`profiles/${me}`);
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
      return json(200, { status: "sent" });
    }

    if (action === "respond") {
      const from = clean(body.from, 120);
      const req = await get(`requests/${me}/${from}`);
      if (!req) return json(200, { status: "none" });
      await store.delete(`requests/${me}/${from}`);
      if (!body.accept) return json(200, { status: "declined" });
      const [them, mine] = await Promise.all([get(`profiles/${from}`), get(`profiles/${me}`)]);
      const since = new Date().toISOString();
      await Promise.all([put(`friends/${me}/${from}`, { ...card(them || req.from), since }), put(`friends/${from}/${me}`, { ...card(mine), since })]);
      return json(200, { status: "friend" });
    }

    if (action === "unfriend") {
      const fid = clean(body.id, 120);
      await Promise.all([store.delete(`friends/${me}/${fid}`), store.delete(`friends/${fid}/${me}`)]);
      return json(200, { ok: true });
    }

    if (action === "share") {
      const to = (Array.isArray(body.to) ? body.to : []).map((x) => clean(x, 120)).slice(0, 20);
      const mine = await get(`profiles/${me}`);
      const place = publicPlace(body.place);
      let sent = 0;
      for (const fid of to) {
        if (!(await isFriend(fid))) continue;
        const id = randomUUID();
        await put(`inbox/${fid}/${id}`, { id, from: card(mine), place, note: clean(body.note, 240), created: new Date().toISOString() });
        sent++;
      }
      return json(200, { sent });
    }

    if (action === "dismiss") {
      await store.delete(`inbox/${me}/${clean(body.id, 120)}`);
      return json(200, { ok: true });
    }

    if (action === "plan") {
      const mine = await get(`profiles/${me}`);
      const guests = [];
      for (const fid of (Array.isArray(body.guests) ? body.guests : []).slice(0, 20)) {
        const f = await get(`friends/${me}/${clean(fid, 120)}`);
        if (f) guests.push({ id: f.id, name: f.name, first: f.first, avatar_url: f.avatar_url || null, status: "invited" });
      }
      const id = randomUUID();
      const plan = {
        id, owner: card(mine), place: publicPlace(body.place),
        date: /^\d{4}-\d{2}-\d{2}$/.test(body.date || "") ? body.date : null, time: clean(body.time, 20) || null,
        note: clean(body.note, 240), guests, outside: (Array.isArray(body.outside) ? body.outside : []).map((n) => clean(n, 40)).filter(Boolean).slice(0, 10),
        created: new Date().toISOString(),
      };
      await put(`plans/${id}`, plan);
      await Promise.all([me, ...guests.map((g) => g.id)].map((u) => put(`planidx/${u}/${id}`, { closed: false })));
      return json(200, { plan: { ...plan, mine: true, closed: false } });
    }

    // I'm in / Can't make it (guests), or edit/cancel (whoever made it).
    if (action === "planRsvp" || action === "planEdit" || action === "planCancel") {
      const pid = clean(body.id, 120);
      const plan = await get(`plans/${pid}`);
      if (!plan) return json(404, { error: "Plan not found" });
      const owner = plan.owner.id === me;
      if (action === "planRsvp") {
        const g = plan.guests.find((x) => x.id === me);
        if (!g) return json(403, { error: "Not invited" });
        g.status = body.status === "out" ? "out" : "in";
      } else if (!owner) return json(403, { error: "Only the person who made the plan can change it" });
      if (action === "planCancel") {
        await Promise.all([store.delete(`plans/${pid}`), ...[plan.owner.id, ...plan.guests.map((g) => g.id)].map((u) => store.delete(`planidx/${u}/${pid}`))]);
        return json(200, { cancelled: true });
      }
      if (action === "planEdit") {
        if (body.date !== undefined) plan.date = /^\d{4}-\d{2}-\d{2}$/.test(body.date || "") ? body.date : null;
        if (body.time !== undefined) plan.time = clean(body.time, 20) || null;
        if (body.note !== undefined) plan.note = clean(body.note, 240);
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

    return json(400, { error: "Unknown action" });
  } catch (err) {
    console.error("social error:", err);
    return json(500, { error: "Something went wrong" });
  }
};

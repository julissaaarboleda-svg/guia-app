// netlify/functions/follow.js
//
// "Family can follow" for a trip. The traveler's app publishes a small,
// already-filtered snapshot of the trip (plan + check-ins) under a random
// token; anyone with the link can read that snapshot — nothing else.
//
//   GET  ?token=T              -> public snapshot (no emails, no owner id)
//   GET  ?token=T&photo=I      -> { url } Google photo for plan stop I (public, cached)
//   POST { action:"publish", token, snapshot }            (signed in, owner)
//   POST { action:"checkin", token, snapshot, checkin }   (signed in, owner) — also emails
//   POST { action:"stop", token }                         (signed in, owner)
//   POST { action:"subscribe", token, email }             (public)
//
// Emails go out through Resend when RESEND_API_KEY is set in Netlify
// (FOLLOW_FROM_EMAIL optional, e.g. "Guía <hello@yourdomain.com>").

const { getStore, connectLambda } = require("@netlify/blobs");
const crypto = require("crypto");
const push = require("../lib/push.cjs");

const CORS = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};
const json = (statusCode, body, extra = {}) => ({ statusCode, headers: { ...CORS, ...extra }, body: JSON.stringify(body) });
const okToken = (t) => typeof t === "string" && /^[A-Za-z0-9_-]{16,64}$/.test(t);
const okEmail = (e) => typeof e === "string" && e.length < 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const esc = (s) => String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function publicView(doc) {
  const { owner, followers, subscribers, photos, app_followers, ...rest } = doc; // eslint-disable-line no-unused-vars
  return rest;
}

const photoKey = (token, key) => `${token}/${crypto.createHash("sha1").update(key).digest("hex")}`;

async function sendEmails(doc, checkin, link) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { sent: 0, reason: "no-key" };
  const to = [...new Set([...(doc.followers || []).map((f) => f.email), ...(doc.subscribers || [])].filter(okEmail).map((e) => e.toLowerCase()))];
  if (!to.length) return { sent: 0 };
  const from = process.env.FOLLOW_FROM_EMAIL || "Guía <onboarding@resend.dev>";
  const who = doc.name || "Your traveler";
  const subject = `${who}: ${checkin.label}${checkin.place ? ` · ${checkin.place}` : ""}`;
  const html = `<div style="font-family:Georgia,serif;color:#2E2A27;max-width:480px">
    <p style="font-size:20px;margin:0 0 6px">${esc(who)} checked in</p>
    <p style="font-family:Arial,sans-serif;font-size:15px;margin:0"><b>${esc(checkin.label)}</b>${checkin.place ? ` · ${esc(checkin.place)}` : ""}</p>
    ${checkin.note ? `<p style="font-style:italic;font-size:15px">"${esc(checkin.note)}"</p>` : ""}
    ${checkin.photo_url ? `<p><img src="${esc(checkin.photo_url)}" alt="" style="max-width:100%;border-radius:12px"></p>` : ""}
    <p style="font-family:Arial,sans-serif"><a href="${esc(link)}" style="color:#2E2A27">See ${esc(doc.title || "the trip")} →</a></p>
    <p style="font-family:Arial,sans-serif;font-size:11px;color:#8A817A">Sent by Guía because ${esc(who)} shared this trip with you.</p></div>`;
  let sent = 0;
  // One email each, so people don't see each other's addresses.
  for (const addr of to.slice(0, 25)) {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [addr], subject, html }),
    }).catch(() => null);
    if (r && r.ok) sent += 1;
  }
  return { sent };
}

async function placePhoto(item) {
  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  if (!apiKey || !item?.place) return null;
  const q = [item.place, item.city].filter(Boolean).join(", ");
  const s = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": apiKey, "X-Goog-FieldMask": "places.photos" },
    body: JSON.stringify({ textQuery: q, pageSize: 1 }),
  });
  if (!s.ok) return null;
  const ref = (await s.json()).places?.[0]?.photos?.[0];
  if (!ref?.name) return null;
  const m = await fetch(`https://places.googleapis.com/v1/${ref.name}/media?maxWidthPx=400&skipHttpRedirect=true&key=${apiKey}`);
  if (!m.ok) return null;
  const d = await m.json();
  return d.photoUri ? { url: d.photoUri, credit: ref.authorAttributions?.[0]?.displayName || "" } : null;
}

exports.handler = async (event, context) => {
  connectLambda(event);
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: CORS, body: "" };
  const store = getStore("guia-follow");
  const photoStore = getStore("guia-follow-photos");

  try {
    if (event.httpMethod === "GET") {
      const q = event.queryStringParameters || {};
      if (!okToken(q.token)) return json(400, { error: "Bad link" });
      const doc = await store.get(q.token, { type: "json" });
      if (!doc || doc.stopped) return json(404, { error: "This trip isn't being shared." });
      if (q.photo != null) {
        const i = Number(q.photo);
        const items = (doc.days || []).flatMap((d) => d.items || []);
        const item = items[i];
        if (!item || item.hidden) return json(404, { error: "No photo" });
        const key = `${item.place}|${item.city || ""}`.toLowerCase();
        // Each photo is cached in its own entry, so loading photos never rewrites the
        // shared trip (which could undo a fresh check-in, a sign-up, or Stop sharing).
        let photo = doc.photos && key in doc.photos ? doc.photos[key] : undefined; // older links
        if (photo === undefined) {
          const pkey = photoKey(q.token, key);
          const cached = await photoStore.get(pkey, { type: "json" });
          if (cached) photo = cached.photo;
          else {
            photo = await placePhoto(item).catch(() => null);
            await photoStore.setJSON(pkey, { photo });
          }
        }
        return json(photo ? 200 : 404, photo || { error: "No photo" }, { "Cache-Control": "public, max-age=86400" });
      }
      return json(200, publicView(doc), { "Cache-Control": "no-store" });
    }

    if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed" });
    const body = JSON.parse(event.body || "{}");
    const { action, token } = body;
    if (!okToken(token)) return json(400, { error: "Bad token" });
    const existing = await store.get(token, { type: "json" });

    if (action === "subscribe") {
      if (!existing || existing.stopped) return json(404, { error: "This trip isn't being shared." });
      if (!okEmail(body.email)) return json(400, { error: "Enter a valid email." });
      const subs = new Set(existing.subscribers || []);
      if (subs.size >= 50) return json(400, { error: "This trip has too many followers." });
      subs.add(body.email.trim().toLowerCase());
      await store.setJSON(token, { ...existing, subscribers: [...subs] });
      return json(200, { ok: true });
    }

    const user = context.clientContext && context.clientContext.user;
    if (!user) return json(401, { error: "Not authenticated" });
    const me = user.sub || user.email;

    // Someone with Guía following (or unfollowing) a trip shared with them.
    if (action === "follow" || action === "unfollow") {
      if (!existing || existing.stopped) return json(404, { error: "This trip isn't being shared." });
      const list = (existing.app_followers || []).filter((f) => f.uid !== me);
      if (action === "follow") {
        if (list.length >= 50) return json(400, { error: "This trip has too many followers." });
        list.push({ uid: me, name: String(body.name || user.user_metadata?.full_name || "").slice(0, 60), at: Date.now() });
      }
      await store.setJSON(token, { ...existing, app_followers: list });
      return json(200, { ok: true });
    }

    const owner = me;
    if (existing && existing.owner !== owner) return json(403, { error: "Not yours" });

    if (action === "owner_info") {
      return json(200, { app_followers: (existing?.app_followers || []).map((f) => ({ name: f.name, at: f.at })), subscribers: (existing?.subscribers || []).length });
    }

    if (action === "stop") {
      if (existing) await store.delete(token);
      try {
        const { blobs } = await photoStore.list({ prefix: `${token}/` });
        await Promise.all((blobs || []).map((b) => photoStore.delete(b.key)));
      } catch (e) { console.error("follow: photo cleanup failed", e); }
      return json(200, { ok: true });
    }

    if (action === "publish" || action === "checkin") {
      const snap = body.snapshot || {};
      const size = JSON.stringify(snap).length;
      if (size > 400000) return json(413, { error: "Trip too large to share" });
      const doc = {
        ...snap,
        owner,
        subscribers: existing?.subscribers || [],
        app_followers: existing?.app_followers || [],
        photos: existing?.photos || {},
        updated: Date.now(),
      };
      await store.setJSON(token, doc);
      let mail = null;
      if (action === "checkin" && body.checkin) {
        const origin = (event.headers && (event.headers.origin || (event.headers.host ? `https://${event.headers.host}` : ""))) || "https://guiaapp.netlify.app";
        const base = /^https:\/\//.test(origin) ? origin : "https://guiaapp.netlify.app";
        mail = await sendEmails(doc, body.checkin, `${base}/f/${token}`);
        // Family with Guía: a phone alert (when push is set up and they allowed it).
        const social = getStore("guia-social");
        const c = body.checkin;
        let pushed = 0;
        for (const f of (doc.app_followers || []).slice(0, 50)) {
          pushed += await push.sendPush(social, f.uid, "shares", {
            title: `${doc.name || "Your traveler"}: ${c.label}`,
            body: [c.place, c.note ? `"${c.note}"` : ""].filter(Boolean).join(" · ") || doc.title || "",
            url: `/follow/${token}`,
            tag: `follow-${token}`,
          }).catch(() => 0);
        }
        mail = { ...(mail || {}), pushed };
      }
      return json(200, { ok: true, mail });
    }

    return json(400, { error: "Unknown action" });
  } catch (err) {
    console.error("follow error:", err);
    return json(500, { error: err.message || "Something went wrong" });
  }
};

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
//   POST { action:"subscribe", token, email }             (public) — emails a confirm link only
//   POST { action:"confirm", token, email, ts, code }     (public) — from that link; starts updates
//   POST { action:"unsubscribe", token, email, code }     (public) — "Stop these emails" link
//   POST { action:"remove_subscriber", token, email }     (signed in, owner)
//
// Nobody gets check-in emails until they tap the confirm link sent to that
// address, so a stranger with the link can't sign other people up. Pending
// sign-ups live in their own store (guia-follow-pending) and expire after 7 days.
//
// Emails go out through Resend when RESEND_API_KEY is set in Netlify
// (FOLLOW_FROM_EMAIL optional, e.g. "Guía <hello@yourdomain.com>").
// Confirm/unsubscribe links are signed with FOLLOW_SECRET (falls back to
// RESEND_API_KEY, which is always set when emails can go out).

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
const pendingKey = (token, email) => `${token}/${crypto.createHash("sha1").update(email).digest("hex")}`;

const PENDING_DAYS = 7;
const PENDING_MS = PENDING_DAYS * 24 * 60 * 60 * 1000;
const RESEND_GAP_MS = 10 * 60 * 1000; // one confirm email per address per 10 minutes
const MAX_PENDING = 20;

const secret = () => process.env.FOLLOW_SECRET || process.env.RESEND_API_KEY || "";
const sign = (parts) => crypto.createHmac("sha256", secret()).update(parts.join("|")).digest("base64url").slice(0, 32);
const sameCode = (a, b) => {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const x = Buffer.from(a); const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};
const confirmCode = (token, email, ts) => sign(["confirm", token, email, String(ts)]);
const unsubCode = (token, email) => sign(["unsub", token, email]);

const siteBase = (event) => {
  const origin = (event.headers && (event.headers.origin || (event.headers.host ? `https://${event.headers.host}` : ""))) || "";
  return /^https:\/\//.test(origin) ? origin : "https://guiaapp.netlify.app";
};

async function sendOne(key, to, subject, html) {
  const from = process.env.FOLLOW_FROM_EMAIL || "Guía <onboarding@resend.dev>";
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, html }),
  }).catch(() => null);
  return !!(r && r.ok);
}

async function sendConfirm(doc, email, link) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  const who = doc.name || "your traveler";
  const trip = doc.title || "their trip";
  const subject = `Confirm: get ${doc.name ? `${doc.name}'s` : "trip"} check-ins`;
  const html = `<div style="font-family:Georgia,serif;color:#3A352F;max-width:480px">
    <p style="font-size:22px;margin:0 0 8px">Want updates from ${esc(who)}'s trip?</p>
    <p style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;margin:0 0 18px">Someone asked for an email each time ${esc(who)} checks in on <b>${esc(trip)}</b>. If that was you, confirm below.</p>
    <p style="margin:0 0 18px"><a href="${esc(link)}" style="display:inline-block;background:#3A352F;color:#FAF9F6;font-family:Arial,sans-serif;font-size:15px;font-weight:bold;text-decoration:none;padding:13px 26px;border-radius:999px">Yes, send me updates</a></p>
    <p style="font-family:Arial,sans-serif;font-size:12.5px;color:#6F645C;margin:0">Didn't ask for this? Just ignore this email. You won't hear from us again.</p></div>`;
  return sendOne(key, email, subject, html);
}

async function sendEmails(doc, checkin, link) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { sent: 0, reason: "no-key" };
  const added = new Set((doc.followers || []).map((f) => String(f.email || "").toLowerCase()).filter(okEmail));
  const signedUp = new Set((doc.subscribers || []).map((e) => String(e).toLowerCase()).filter(okEmail));
  const to = [...new Set([...added, ...signedUp])];
  if (!to.length) return { sent: 0 };
  const who = doc.name || "Your traveler";
  const subject = `${who}: ${checkin.label}${checkin.place ? ` · ${checkin.place}` : ""}`;
  const body = `<div style="font-family:Georgia,serif;color:#2E2A27;max-width:480px">
    <p style="font-size:20px;margin:0 0 6px">${esc(who)} checked in</p>
    <p style="font-family:Arial,sans-serif;font-size:15px;margin:0"><b>${esc(checkin.label)}</b>${checkin.place ? ` · ${esc(checkin.place)}` : ""}</p>
    ${checkin.note ? `<p style="font-style:italic;font-size:15px">"${esc(checkin.note)}"</p>` : ""}
    ${checkin.photo_url ? `<p><img src="${esc(checkin.photo_url)}" alt="" style="max-width:100%;border-radius:12px"></p>` : ""}
    <p style="font-family:Arial,sans-serif"><a href="${esc(link)}" style="color:#2E2A27">See ${esc(doc.title || "the trip")} →</a></p>`;
  let sent = 0;
  // One email each, so people don't see each other's addresses.
  for (const addr of to.slice(0, 25)) {
    // People who signed up themselves get a one-tap way out; people the traveler added were added by her.
    const footer = signedUp.has(addr) && !added.has(addr)
      ? `You're getting this because you confirmed updates for this trip. <a href="${esc(`${link}?unsub=${encodeURIComponent(addr)}&c=${unsubCode(doc._token, addr)}`)}" style="color:#8A5E2C">Stop these emails</a>`
      : `Sent by Guía because ${esc(who)} shared this trip with you.`;
    const html = `${body}<p style="font-family:Arial,sans-serif;font-size:11px;color:#8A817A">${footer}</p></div>`;
    if (await sendOne(key, addr, subject, html)) sent += 1;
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
  const pendingStore = getStore("guia-follow-pending");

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

    // Asking for updates only sends a confirm link to that address. Nothing else is emailed
    // until the person who owns the inbox taps it.
    if (action === "subscribe") {
      if (!existing || existing.stopped) return json(404, { error: "This trip isn't being shared." });
      if (!okEmail(body.email)) return json(400, { error: "Enter a valid email." });
      if (!process.env.RESEND_API_KEY) return json(503, { error: "Email updates aren't available for this trip yet." });
      const email = body.email.trim().toLowerCase();
      if ((existing.subscribers || []).includes(email)) return json(200, { ok: true }); // already on; say nothing more
      if ((existing.subscribers || []).length >= 50) return json(400, { error: "This trip has too many followers." });
      const pkey = pendingKey(token, email);
      const prev = await pendingStore.get(pkey, { type: "json" });
      const now = Date.now();
      if (prev && now - prev.sent_at < RESEND_GAP_MS) return json(200, { ok: true }); // don't flood one inbox
      if (!prev) {
        const { blobs } = await pendingStore.list({ prefix: `${token}/` });
        if ((blobs || []).length >= MAX_PENDING) return json(429, { error: "Too many sign-ups waiting. Try again later." });
      }
      const at = prev && now - prev.at < PENDING_MS ? prev.at : now;
      const link = `${siteBase(event)}/f/${token}?confirm=${encodeURIComponent(email)}&ts=${at}&c=${confirmCode(token, email, at)}`;
      const ok = await sendConfirm(existing, email, link);
      if (!ok) return json(502, { error: "Couldn't send the email. Try again." });
      await pendingStore.setJSON(pkey, { email, at, sent_at: now });
      return json(200, { ok: true });
    }

    if (action === "confirm") {
      if (!existing || existing.stopped) return json(404, { error: "This trip isn't being shared." });
      const email = String(body.email || "").trim().toLowerCase();
      const ts = Number(body.ts);
      if (!okEmail(email) || !Number.isFinite(ts) || !secret() || !sameCode(body.code, confirmCode(token, email, ts))) return json(400, { error: "This confirm link isn't valid." });
      const subs = existing.subscribers || [];
      if (subs.includes(email)) return json(200, { ok: true, name: existing.name || "" });
      if (Date.now() - ts > PENDING_MS) return json(410, { error: "This confirm link has expired. Sign up again from the trip page." });
      if (subs.length >= 50) return json(400, { error: "This trip has too many followers." });
      // Re-read right before writing, so a check-in published a moment ago isn't undone.
      const fresh = (await store.get(token, { type: "json" })) || existing;
      await store.setJSON(token, { ...fresh, subscribers: [...new Set([...(fresh.subscribers || []), email])] });
      await pendingStore.delete(pendingKey(token, email)).catch(() => {});
      return json(200, { ok: true, name: existing.name || "" });
    }

    if (action === "unsubscribe") {
      const email = String(body.email || "").trim().toLowerCase();
      if (!okEmail(email) || !secret() || !sameCode(body.code, unsubCode(token, email))) return json(400, { error: "This link isn't valid." });
      if (existing && (existing.subscribers || []).includes(email)) {
        const fresh = (await store.get(token, { type: "json" })) || existing;
        await store.setJSON(token, { ...fresh, subscribers: (fresh.subscribers || []).filter((e) => e !== email) });
      }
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
      // Email sign-ups from the link: confirmed ones get check-ins, pending ones don't (and expire).
      let pending = [];
      try {
        const { blobs } = await pendingStore.list({ prefix: `${token}/` });
        const rows = await Promise.all((blobs || []).map(async (b) => ({ key: b.key, row: await pendingStore.get(b.key, { type: "json" }).catch(() => null) })));
        const now = Date.now();
        for (const { key, row } of rows) {
          if (!row || now - row.at > PENDING_MS) { await pendingStore.delete(key).catch(() => {}); continue; }
          pending.push({ email: row.email, at: row.at });
        }
      } catch (e) { console.error("follow: pending list failed", e); }
      const confirmed = existing?.subscribers || [];
      pending = pending.filter((p) => !confirmed.includes(p.email)).sort((a, b) => b.at - a.at);
      return json(200, {
        app_followers: (existing?.app_followers || []).map((f) => ({ name: f.name, at: f.at })),
        subscribers: confirmed.length,
        signups: [...confirmed.map((email) => ({ email, confirmed: true })), ...pending.map((p) => ({ email: p.email, at: p.at, confirmed: false }))],
      });
    }

    if (action === "remove_subscriber") {
      const email = String(body.email || "").trim().toLowerCase();
      if (!okEmail(email)) return json(400, { error: "Bad email" });
      await pendingStore.delete(pendingKey(token, email)).catch(() => {});
      if (existing && (existing.subscribers || []).includes(email)) {
        await store.setJSON(token, { ...existing, subscribers: existing.subscribers.filter((e) => e !== email) });
      }
      return json(200, { ok: true });
    }

    if (action === "stop") {
      if (existing) await store.delete(token);
      for (const s of [photoStore, pendingStore]) {
        try {
          const { blobs } = await s.list({ prefix: `${token}/` });
          await Promise.all((blobs || []).map((b) => s.delete(b.key)));
        } catch (e) { console.error("follow: cleanup failed", e); }
      }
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
        mail = await sendEmails({ ...doc, _token: token }, body.checkin, `${siteBase(event)}/f/${token}`);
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

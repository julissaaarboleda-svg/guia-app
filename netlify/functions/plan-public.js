// netlify/functions/plan-public.js
//
// The "Answer in Guía" link on a texted plan (/p/<token>), for people who
// aren't signed in. No account needed: they see the plan and answer with their
// name. Members who are signed in use social.js (planByToken / planAnswerToken)
// instead, so their answer is tied to their account.
//
//   GET  ?t=<token>                       → the plan, first names only
//   POST { t, name, status: "in"|"out" }  → adds or updates a guest by name
//
// Only what's needed to answer is shown: the place, when, the note, and first
// names with their answers. No emails, no account ids.
const { getStore, connectLambda } = require("@netlify/blobs");
const { randomUUID } = require("node:crypto");
const push = require("../lib/push.cjs");

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type", "Content-Type": "application/json" };
const json = (statusCode, body) => ({ statusCode, headers: CORS, body: JSON.stringify(body) });
const okToken = (t) => typeof t === "string" && /^[A-Za-z0-9_-]{16,64}$/.test(t);
const clean = (s, n = 40) => String(s || "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, n);
const first = (g) => g.first || String(g.name || "").split(" ")[0];
const MAX_OUTSIDE = 30;

function claimName(plan, id) {
  if (id === plan.owner.id) return first(plan.owner);
  const g = (plan.guests || []).find((x) => x.id === id);
  if (g) return first(g);
  const o = (plan.outside || []).find((x) => typeof x !== "string" && `o:${x.id}` === id);
  return o ? first(o) : "Someone";
}

function view(plan) {
  const outside = (plan.outside || []).map((o) => (typeof o === "string" ? { name: o, status: "invited" } : o));
  const people = [
    { name: first(plan.owner), status: "in", host: true },
    ...(plan.guests || []).map((g) => ({ name: first(g), status: g.status || "invited" })),
    ...outside.map((o) => ({ name: first(o), status: o.status || "invited" })),
  ].filter((p) => p.name);
  const pl = plan.place || {};
  return {
    host: first(plan.owner),
    title: plan.title || "",
    place: { name: pl.name, address: pl.address || "", custom: !!pl.custom, photo_url: pl.photo_url || null, maps_url: pl.maps_url || null, place_id: pl.place_id || null, lat: pl.lat ?? null, lng: pl.lng ?? null },
    date: plan.date || null, time: plan.time || null, note: plan.note || "", kind: plan.kind || null,
    people,
    // The bring list, so people not on Guía can claim something too.
    bring: (plan.extras?.on || []).includes("bring") ? (plan.extras.bring || []).map((b) => ({ id: b.id, text: b.text, claimed: b.claimed ? claimName(plan, b.claimed) : null, claimedId: b.claimed && String(b.claimed).startsWith("o:") ? String(b.claimed).slice(2) : null })) : [],
  };
}

exports.handler = async (event) => {
  connectLambda(event);
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: CORS, body: "" };
  const store = getStore("guia-social");
  const load = async (t) => {
    if (!okToken(t)) return null;
    const ref = await store.get(`plantok/${t}`, { type: "json" });
    return ref ? store.get(`plans/${ref.id}`, { type: "json" }) : null;
  };

  try {
    if (event.httpMethod === "GET") {
      const plan = await load((event.queryStringParameters || {}).t);
      if (!plan) return json(404, { error: "This plan is no longer around." });
      return json(200, view(plan));
    }
    if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed" });

    let body = {};
    try { body = JSON.parse(event.body || "{}"); } catch { return json(400, { error: "Bad request" }); }
    const plan = await load(body.t);
    if (!plan) return json(404, { error: "This plan is no longer around." });
    // Claim (or let go of) something on the bring list, once they've answered by name.
    if (body.claim) {
      const me = (plan.outside || []).find((o) => typeof o !== "string" && o.id === clean(body.as));
      if (!me) return json(403, { error: "Answer first, then you can pick something to bring." });
      const b = (plan.extras?.bring || []).find((x) => x.id === body.claim);
      if (!b) return json(404, { error: "That item is gone." });
      if (body.value === false) { if (b.claimed === `o:${me.id}`) b.claimed = null; }
      else if (b.claimed && b.claimed !== `o:${me.id}`) return json(409, { error: `${claimName(plan, b.claimed)} is already bringing that.` });
      else b.claimed = `o:${me.id}`;
      await store.setJSON(`plans/${plan.id}`, plan);
      return json(200, view(plan));
    }
    const name = clean(body.name);
    if (!name) return json(400, { error: "Add your name so they know who's coming." });
    const status = body.status === "out" ? "out" : "in";

    plan.outside = (plan.outside || []).map((o, i) => (typeof o === "string" ? { id: `old${i}`, name: o, status: "invited" } : o));
    const key = name.toLowerCase();
    let g = plan.outside.find((o) => String(o.name || "").toLowerCase() === key)
      || plan.outside.find((o) => first(o).toLowerCase() === key.split(" ")[0] && o.status === "invited");
    const was = g ? g.status : null;
    if (!g) {
      if (plan.outside.length >= MAX_OUTSIDE) return json(429, { error: "This plan is full." });
      g = { id: randomUUID().slice(0, 8), name, status, viaLink: true };
      plan.outside.push(g);
    } else g.status = status;
    await store.setJSON(`plans/${plan.id}`, plan);

    if (was !== status) {
      await push.sendPush(store, plan.owner.id, "plans", {
        title: status === "in" ? `${first(g)} is in` : `${first(g)} can't make it`,
        body: `${(plan.place && plan.place.name) || "Your plan"}`,
        url: "/places?places=plans", tag: `plan-${plan.id}`,
      }).catch(() => 0);
    }
    return json(200, { ...view(plan), you: { id: g.id, name: first(g), status } });
  } catch (e) {
    console.error("plan-public", e);
    return json(500, { error: "Something went wrong. Try again in a moment." });
  }
};

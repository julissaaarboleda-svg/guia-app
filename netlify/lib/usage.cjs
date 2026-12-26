// Monthly AI-use limits per account.
//
// Every AI request (text, image, file import) goes through withUsage(). It looks up the
// person's plan and how many AI uses they've had this month, refuses with 402 when they're
// over, and counts the use only when the request succeeds.
//
// Netlify environment variables:
//   GUIA_LIMITS=on          turn blocking on. Without it, uses are counted and shown but never blocked.
//   GUIA_PLUS_EMAILS=a@b.com,c@d.com   accounts treated as Plus (for the owner and testers).
// A Plus plan can also be stored per account in the "plans" Blobs store ({ plan: "plus" }),
// which is where a payment webhook would write it later.
const { getStore, connectLambda } = require("@netlify/blobs");

// Plus is "unlimited" with a fair-use ceiling. New accounts get a 30-day Plus trial once.
const LIMITS = { free: 10, trial: 150, plus: 500 };
const TRIAL_DAYS = 30;
// Everyone who joins before launch is a beta tester: Plus until launch day, then the founding offer.
// There is no launch date until the owner sets GUIA_LAUNCH_DATE (YYYY-MM-DD) in Netlify; until then
// the beta simply keeps going. Far-future stand-in so the date maths below still works.
const NO_LAUNCH = new Date("2099-12-31T06:00:00Z");
const launchSet = () => /^\d{4}-\d{2}-\d{2}$/.test(String(process.env.GUIA_LAUNCH_DATE || "").trim());
const launchDate = () => (launchSet() ? new Date(`${String(process.env.GUIA_LAUNCH_DATE).trim()}T06:00:00Z`) : NO_LAUNCH);
const CORS = { "Access-Control-Allow-Origin": "*", "Content-Type": "application/json" };

const monthKey = () => new Date().toISOString().slice(0, 7);
const userId = (user) => String(user.sub || user.email || "unknown");
const enforced = () => String(process.env.GUIA_LIMITS || "").toLowerCase() === "on";

// Returns { plan: "plus" | "trial" | "free", trialEnds? }. The first time an account is seen it
// gets a 30-day trial, recorded on the server so it can't be restarted.
async function planFor(user) {
  const plusList = String(process.env.GUIA_PLUS_EMAILS || "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
  if (user.email && plusList.includes(String(user.email).toLowerCase())) return { plan: "plus" };
  try {
    const store = getStore("plans");
    const key = `user-${userId(user)}`;
    let rec = await store.get(key, { type: "json" });
    if (rec && rec.plan === "plus" && (!rec.until || new Date(rec.until) > new Date())) return { plan: "plus" };
    const launch = launchDate();
    const beforeLaunch = Date.now() < launch.getTime();
    if (!rec || !rec.trial_ends) {
      const thirty = new Date(Date.now() + TRIAL_DAYS * 86400000);
      const ends = beforeLaunch && launch > thirty ? launch : thirty;
      rec = { ...(rec || {}), trial_started: new Date().toISOString(), trial_ends: ends.toISOString(), beta: beforeLaunch };
      await store.setJSON(key, rec);
    } else if (rec.beta && rec.trial_ends !== launch.toISOString()) {
      rec = { ...rec, trial_ends: launch.toISOString() }; // beta testers' Plus always ends on launch day, wherever it moves
      await store.setJSON(key, rec);
    }
    if (new Date(rec.trial_ends) > new Date()) return { plan: "trial", trialEnds: rec.trial_ends, beta: !!rec.beta };
    return { plan: "free", trialEnded: rec.trial_ends, beta: !!rec.beta };
  } catch (err) { console.error("plan lookup failed (treating as free):", err); }
  return { plan: "free" };
}

async function usageFor(user) {
  const p = await planFor(user);
  const plan = p.plan;
  const trialDaysLeft = p.trialEnds ? Math.max(0, Math.ceil((new Date(p.trialEnds) - Date.now()) / 86400000)) : null;
  const key = `ai-${userId(user)}-${monthKey()}`;
  let used = 0;
  try { used = Number((await getStore("usage").get(key, { type: "json" }))?.count) || 0; }
  catch (err) { console.error("usage read failed:", err); }
  const now = new Date();
  const resetDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const resets = resetDate.toISOString().slice(0, 10);
  const resetsLabel = resetDate.toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
  const noDate = !!p.beta && !launchSet();
  return { plan, used, limit: LIMITS[plan], enforced: enforced(), resets, resetsLabel, key, trialEnds: noDate ? null : (p.trialEnds || null), trialDaysLeft: noDate ? null : trialDaysLeft, trialEnded: p.trialEnded || null, beta: !!p.beta, launchSet: launchSet() };
}

async function recordUse(key, cost) {
  if (!cost) return;
  try {
    const store = getStore("usage");
    const rec = (await store.get(key, { type: "json" })) || { count: 0 };
    rec.count = (Number(rec.count) || 0) + cost;
    await store.setJSON(key, rec);
  } catch (err) { console.error("usage write failed:", err); }
}

// costOf(event) returns how many AI uses this request counts as (0 = free).
// plusOnly(event) returns true for features that need Plus or the trial (e.g. the credit assistant).
function withUsage(inner, costOf = () => 1, { plusOnly = () => false } = {}) {
  return async (event, context) => {
    connectLambda(event);
    const user = context.clientContext && context.clientContext.user;
    if (!user || event.httpMethod !== "POST") return inner(event, context);
    let cost = 1;
    try { cost = costOf(event); } catch { cost = 1; }
    let u = null;
    try {
      u = await usageFor(user);
      let gated = false;
      try { gated = plusOnly(event); } catch { gated = false; }
      if (gated && u.enforced && u.plan === "free") {
        return {
          statusCode: 402,
          headers: CORS,
          body: JSON.stringify({ error: "The credit assistant is part of Guía Plus.", code: "plus_only", plan: u.plan }),
        };
      }
      if (cost > 0 && u.enforced && u.used + cost > u.limit) {
        return {
          statusCode: 402,
          headers: CORS,
          body: JSON.stringify({
            error: u.plan !== "free"
              ? `You've reached this month's fair-use limit of ${u.limit} AI uses. It resets on ${u.resetsLabel}.`
              : `You've used all ${u.limit} free AI uses this month. Upgrade to Guía Plus for more, or wait until ${u.resetsLabel}.`,
            code: "ai_limit", plan: u.plan, used: u.used, limit: u.limit, resets: u.resets,
          }),
        };
      }
    } catch (err) { console.error("usage check failed (allowing):", err); }
    const res = await inner(event, context);
    if (u && res && res.statusCode === 200) await recordUse(u.key, cost);
    return res;
  };
}

module.exports = { withUsage, usageFor, LIMITS };

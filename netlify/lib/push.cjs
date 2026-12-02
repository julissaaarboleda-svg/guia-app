// Phone notifications (Web Push). Subscriptions live in the "guia-social"
// store at push/<uid>/<key> = { sub, prefs, created }. Keys come from Netlify
// environment variables VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY; without them
// nothing is sent and nothing breaks.
const webpush = require("web-push");
const { createHash } = require("node:crypto");

const TYPES = ["requests", "shares", "plans", "reminders"];
const ready = () => !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
let configured = false;
function setup() {
  if (configured || !ready()) return ready();
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:contact@julissaa.com", process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
  configured = true;
  return true;
}
const subKey = (uid, endpoint) => `push/${uid}/${createHash("sha256").update(String(endpoint)).digest("hex").slice(0, 32)}`;
const defaultPrefs = () => Object.fromEntries(TYPES.map((t) => [t, true]));

// type: one of TYPES. payload: { title, body, url, tag }
async function sendPush(store, uid, type, payload) {
  if (!setup() || !uid) return 0;
  let sent = 0;
  try {
    const { blobs } = await store.list({ prefix: `push/${uid}/` });
    for (const b of blobs) {
      const rec = await store.get(b.key, { type: "json" });
      if (!rec || !rec.sub || (rec.prefs && rec.prefs[type] === false)) continue;
      try {
        await webpush.sendNotification(rec.sub, JSON.stringify({ title: "Guía", ...payload }), { TTL: 60 * 60 * 24 });
        sent++;
      } catch (e) {
        if (e && (e.statusCode === 404 || e.statusCode === 410)) await store.delete(b.key); // phone unsubscribed
        else console.error("push send:", e && (e.statusCode || e.message));
      }
    }
  } catch (e) { console.error("push:", e.message); }
  return sent;
}

module.exports = { TYPES, ready, subKey, defaultPrefs, sendPush };

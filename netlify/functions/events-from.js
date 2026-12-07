// netlify/functions/events-from.js
//
// Reads a screenshot or photo of a calendar and returns its events, for a
// one-time import into Guía's calendar. Body: { image: { mimeType, data }, today: "YYYY-MM-DD" }
// Returns: { events: [{ title, date, time, end_time, location }] }. The picture isn't kept.
//
// mode "post": one event from a post someone saw (a link, or a screenshot of it).
// Body: { mode: "post", url? , image?, today } → { event, source, reason }.
// reason "social_blocked" means the link's site wouldn't let us read it.

const { GoogleGenAI } = require("@google/genai");
const { withUsage } = require("../lib/usage.cjs");
const { claudeEnabled, claudeText, fileBlock, CLAUDE_FAST_MODEL } = require("../lib/ai.cjs");
const { readLink, safeUrl } = require("../lib/linkread.cjs");

const CORS = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};
const reply = (statusCode, body) => ({ statusCode, headers: CORS, body: JSON.stringify(body) });

const ask = (today) => `This is a screenshot or photo of someone's calendar. Today is ${today}.
List every event you can see. Return only JSON: {"events":[{"title":"","date":"YYYY-MM-DD","time":"HH:MM","end_time":"HH:MM","location":""}]}
Rules: copy titles as written. Use 24-hour times; "" for all-day events or when no time shows. Work out each date from the calendar's month and day headers; if the year isn't shown, use the next date on or after today. Skip holidays and birthdays that look auto-added. At most 60 events. If there are none, return {"events":[]}.`;

const askPost = (today, text, n = 1) => `${text ? `Here is what a social media post or web page says:\n"""${text}"""\n\n` : n > 1 ? `These ${n} screenshots are all from the same social media post about an event (for example frames of the video and its caption). Use them together. ` : "This is a screenshot of a social media post or flyer about an event. "}Today is ${today}.
Pull out the one event it's promoting. Return only JSON:
{"found":true,"title":"","date":"YYYY-MM-DD","time":"HH:MM","end_time":"HH:MM","place_name":"","address":"","city":"","repeat":"none","dates":["YYYY-MM-DD"]}
Rules: title is the event's name, short (not the account name, no hashtags or emoji). Use 24-hour times; "" if not given. If the year isn't shown, use the next date on or after today. place_name is the venue (like "Discovery Green"). If the venue isn't named but the event is clearly hosted at a business (the posting account, or a business named in the event title, like "Genara Winter Market" posted by @shopgenara at a street address), use that business's name (like "Genara"). address only if written out. repeat is "weekly" or "monthly" only if the post says it recurs. dates lists every date mentioned for it (at most 8). If there's no event with a date, return {"found":false}.`;

function parseJson(text) {
  const s = String(text || ""); const a = s.indexOf("{"), b = s.lastIndexOf("}");
  if (a < 0 || b < 0) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; }
}
const str = (v, n = 200) => (typeof v === "string" ? v.trim().slice(0, n) : "");

const handler = async (event, context) => {
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: CORS, body: "" };
  if (event.httpMethod !== "POST") return reply(405, { error: "Method not allowed" });
  if (!(context.clientContext && context.clientContext.user)) return reply(401, { error: "Not authenticated" });
  let body;
  try { body = JSON.parse(event.body || "{}"); } catch { return reply(400, { error: "Bad request" }); }
  if (body.mode === "post") return fromPost(body);
  const img = body.image;
  if (!img || !img.data) return reply(400, { error: "No picture received." });
  if (String(img.data).length > 8_000_000) return reply(413, { error: "That picture is too large." });
  const today = /^\d{4}-\d{2}-\d{2}$/.test(body.today || "") ? body.today : new Date().toISOString().slice(0, 10);
  try {
    let found = null;
    if (claudeEnabled()) {
      try { found = parseJson(await claudeText({ content: [fileBlock(img.mimeType || "image/jpeg", img.data), { type: "text", text: ask(today) }], model: CLAUDE_FAST_MODEL, maxTokens: 3000, timeoutMs: 22000 })); }
      catch (e) { console.error("Claude events failed:", e.message); }
    }
    if (!found) {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const r = await ai.models.generateContent({ model: "gemini-3.6-flash", contents: [{ role: "user", parts: [{ inlineData: { mimeType: img.mimeType || "image/jpeg", data: img.data } }, { text: ask(today) }] }] });
      found = parseJson(r.text);
    }
    const events = (found?.events || [])
      .map((e) => ({ title: str(e.title), date: /^\d{4}-\d{2}-\d{2}$/.test(e.date || "") ? e.date : "", time: /^\d{2}:\d{2}$/.test(e.time || "") ? e.time : "", end_time: /^\d{2}:\d{2}$/.test(e.end_time || "") ? e.end_time : "", location: str(e.location) }))
      .filter((e) => e.title && e.date)
      .slice(0, 60);
    return reply(200, { events });
  } catch (err) {
    console.error("events-from failed:", err);
    return reply(500, { error: "Couldn't read that picture. Try a clearer screenshot." });
  }
};

const D = /^\d{4}-\d{2}-\d{2}$/, T = /^\d{2}:\d{2}$/;
async function fromPost(body) {
  const today = D.test(body.today || "") ? body.today : new Date().toISOString().slice(0, 10);
  // Several screenshots of one post (the video frames and the caption) are read together.
  const imgs = (Array.isArray(body.images) ? body.images : body.image ? [body.image] : []).filter((x) => x && x.data).slice(0, 4);
  const img = imgs[0] || null;
  if (imgs.reduce((t, x) => t + String(x.data).length, 0) > 5_500_000) return reply(413, { error: "Those pictures are too large together. Try fewer screenshots." });
  let text = "", source = null;
  if (!img) {
    const u = safeUrl(body.url);
    if (!u) return reply(400, { error: "That doesn't look like a link." });
    try {
      const r = await readLink(u, { fullText: true });
      source = { kind: r.src.kind, url: r.src.url, title: r.src.title };
      if (r.src.kind === "instagram" && !r.src.caption) return reply(200, { event: null, source, reason: "social_blocked" });
      text = r.text;
    } catch { return reply(200, { event: null, source, reason: "unreadable" }); }
    if (text.replace(/\s/g, "").length < 30) return reply(200, { event: null, source, reason: "unreadable" });
  }
  try {
    const prompt = askPost(today, img ? "" : text, imgs.length);
    let found = null;
    if (claudeEnabled()) {
      try { found = parseJson(await claudeText({ content: [...imgs.map((x) => fileBlock(x.mimeType || "image/jpeg", x.data)), { type: "text", text: prompt }], model: CLAUDE_FAST_MODEL, maxTokens: 800, timeoutMs: 20000 })); }
      catch (e) { console.error("Claude post event failed:", e.message); }
    }
    if (!found) {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const parts = [...imgs.map((x) => ({ inlineData: { mimeType: x.mimeType || "image/jpeg", data: x.data } })), { text: prompt }];
      const r = await ai.models.generateContent({ model: "gemini-3.6-flash", contents: [{ role: "user", parts }] });
      found = parseJson(r.text);
    }
    if (!found || found.found === false || !str(found.title) || !D.test(found.date || "")) return reply(200, { event: null, source, reason: "no_event" });
    const dates = [...new Set((Array.isArray(found.dates) ? found.dates : []).filter((d) => D.test(d)))].sort().slice(0, 8);
    return reply(200, {
      source,
      event: {
        title: str(found.title, 120), date: found.date,
        time: T.test(found.time || "") ? found.time : "", end_time: T.test(found.end_time || "") ? found.end_time : "",
        place_name: str(found.place_name, 120), address: str(found.address, 200), city: str(found.city, 80),
        repeat: ["weekly", "monthly"].includes(found.repeat) ? found.repeat : "none", dates,
      },
    });
  } catch (err) {
    console.error("events-from post failed:", err);
    return reply(500, { error: img ? "Couldn't read that picture. Try a clearer screenshot." : "Couldn't read that link. Try a screenshot of the post." });
  }
}

exports.handler = withUsage(handler, () => 1);

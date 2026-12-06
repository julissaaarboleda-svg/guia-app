// netlify/functions/events-from.js
//
// Reads a screenshot or photo of a calendar and returns its events, for a
// one-time import into Guía's calendar. Body: { image: { mimeType, data }, today: "YYYY-MM-DD" }
// Returns: { events: [{ title, date, time, end_time, location }] }. The picture isn't kept.

const { GoogleGenAI } = require("@google/genai");
const { withUsage } = require("../lib/usage.cjs");
const { claudeEnabled, claudeText, fileBlock, CLAUDE_FAST_MODEL } = require("../lib/ai.cjs");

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

exports.handler = withUsage(handler, () => 1);

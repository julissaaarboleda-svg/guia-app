// netlify/functions/voice-capture.js
//
// Quick capture: a voice note (or typed text) becomes things to save.
// Body: { audio?: { mimeType, data }, text?: "", today: "YYYY-MM-DD", weekday: "Thursday", friends?: ["Nolberto", ...] }
// Returns: { transcript, items: [{ type, title, date, time, place, people, notes }] }
// type is one of: task, event, note, post, grocery. The audio isn't kept here
// (the app stores its own copy with the person's files).

const { GoogleGenAI } = require("@google/genai");
const { withUsage } = require("../lib/usage.cjs");
const { claudeEnabled, claudeText, CLAUDE_FAST_MODEL } = require("../lib/ai.cjs");

const CORS = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};
const reply = (statusCode, body) => ({ statusCode, headers: CORS, body: JSON.stringify(body) });
const TYPES = ["task", "event", "note", "post", "grocery"];

const prompt = ({ today, weekday, friends, typed, spoken, places }) => `${typed ? `Someone ${spoken ? "said this voice note (written out by their phone's speech-to-text, so fix obvious mishearings)" : "typed this quick note"} to their planner app:\n"""${typed}"""\n\n` : "This is a voice note someone recorded for their planner app. They may mix English and Spanish, even in one sentence. First write down exactly what they said, each part in the language they said it in. Never translate. "}Today is ${weekday}, ${today}.
Then split it into the separate things they want to remember or do. Return only JSON:
{"transcript":"","items":[{"type":"task","title":"","date":"YYYY-MM-DD","time":"HH:MM","place":"","people":[""],"notes":"","target":""}]}
Types:
- task: something to do ("pay the school", "call the bank"), with a due date and time if they are said.
- event: something happening at a time or with people ("lunch with Ana Saturday at noon", "dentist Tuesday 3pm").
- post: an idea for a social media post ("post idea: chrome nails").
- grocery: an item to buy at the store ("we need oat milk and eggs" is two grocery items).
- note: anything else worth keeping (a thought, an idea, something to remember).
Rules: title is short and clear, in the same language they spoke, without the date or time in it. Work out dates from words like "Friday", "tomorrow", "next week" relative to today (use the next one on or after today). 24-hour time, "" if none. place is a venue or address only if said. people are names of people they'll be with (not the person speaking).${friends?.length ? ` Their friends' names, to match spelling: ${friends.slice(0, 80).join(", ")}.` : ""} Don't invent anything that wasn't said. "transcript" is what was said${typed ? " (copy the typed text)" : ""}. If there's nothing to save, return the transcript with one note item holding it. At most 15 items.${places?.length ? `
Where notes go: they keep these collections (C) and notes (N):
${places.map((p) => `${p.ref}: ${p.name}${p.in ? ` (in ${p.in})` : ""}`).join("\n")}
If they say where a note goes ("add to my Zoe notebook", "put this in recipes"), set "target" to the best matching ref, even if the words are loose or in Spanish. Prefer a note (N) inside that collection when it clearly fits (a quote goes in a note about quotes); otherwise use the collection (C). For a note added to an existing note, "notes" holds exactly what to add (the quote or thought itself, without the "add to..." part) and "title" is a short label. Leave "target" "" if they didn't say where.` : ""}`;

function parseJson(text) {
  const s = String(text || ""); const a = s.indexOf("{"), b = s.lastIndexOf("}");
  if (a < 0 || b < 0) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; }
}
const str = (v, n = 200) => (typeof v === "string" ? v.trim().slice(0, n) : "");

function cleanItems(raw) {
  return (Array.isArray(raw) ? raw : []).slice(0, 15).map((it) => ({
    type: TYPES.includes(it?.type) ? it.type : "note",
    title: str(it?.title, 160),
    date: /^\d{4}-\d{2}-\d{2}$/.test(it?.date || "") ? it.date : "",
    time: /^\d{2}:\d{2}$/.test(it?.time || "") ? it.time : "",
    place: str(it?.place, 160),
    people: (Array.isArray(it?.people) ? it.people : []).map((p) => str(p, 60)).filter(Boolean).slice(0, 10),
    notes: str(it?.notes, 1000),
    target: str(it?.target, 8),
  })).filter((it) => it.title);
}

const handler = async (event, context) => {
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: CORS, body: "" };
  if (event.httpMethod !== "POST") return reply(405, { error: "Method not allowed" });
  if (!(context.clientContext && context.clientContext.user)) return reply(401, { error: "Not authenticated" });
  let body;
  try { body = JSON.parse(event.body || "{}"); } catch { return reply(400, { error: "Bad request" }); }
  const typed = str(body.text, 4000);
  const audio = body.audio && body.audio.data ? body.audio : null;
  if (!typed && !audio) return reply(400, { error: "Nothing to read." });
  if (audio && String(audio.data).length > 5_800_000) return reply(413, { error: "That recording is too long. Try one under 2 minutes." });
  const today = /^\d{4}-\d{2}-\d{2}$/.test(body.today || "") ? body.today : new Date().toISOString().slice(0, 10);
  const weekday = str(body.weekday, 12) || new Date(`${today}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
  const friends = (Array.isArray(body.friends) ? body.friends : []).map((f) => str(f, 60)).filter(Boolean);
  const spoken = !!body.spoken;
  // Collections and notes the person keeps, so "add to my Zoe notebook" lands there.
  const places = (Array.isArray(body.places) ? body.places : []).slice(0, 120).map((p, i) => ({
    ref: `${p?.kind === "note" ? "N" : "C"}${i + 1}`, id: str(p?.id, 80), kind: p?.kind === "note" ? "note" : "collection", name: str(p?.name, 80), in: str(p?.in, 80),
  })).filter((p) => p.id && p.name);
  const withTargets = (items) => items.map((it) => {
    const hit = it.type === "note" && it.target ? places.find((p) => p.ref === it.target) : null;
    const { target, ...rest } = it; // eslint-disable-line no-unused-vars
    return hit ? { ...rest, target: { kind: hit.kind, id: hit.id, name: hit.name, in: hit.in } } : rest;
  });
  try {
    // Written words (typed, or spoken and written out by the phone) are sorted by Claude.
    if (typed && !audio && claudeEnabled()) {
      const text = await claudeText({ content: prompt({ today, weekday, friends, typed, spoken, places }), model: CLAUDE_FAST_MODEL, maxTokens: 1200, timeoutMs: 22000 });
      const found = parseJson(text);
      if (!found) return reply(502, { error: "Couldn't understand that. Try again." });
      const transcript = typed;
      let items = cleanItems(found.items);
      if (!items.length) items = [{ type: "note", title: transcript.slice(0, 60), date: "", time: "", place: "", people: [], notes: transcript }];
      return reply(200, { transcript, items: withTargets(items) });
    }
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const parts = [...(audio ? [{ inlineData: { mimeType: audio.mimeType || "audio/wav", data: audio.data } }] : []), { text: prompt({ today, weekday, friends, typed, spoken, places }) }];
    // Google's models are sometimes briefly overloaded (503). Try a second model,
    // then the first again after a short pause, while there's time left.
    const t0 = Date.now();
    const ask = (model) => ai.models.generateContent({ model, contents: [{ role: "user", parts }], config: { responseMimeType: "application/json", thinkingConfig: { thinkingLevel: "LOW" } } });
    const busy = (e) => /\b(503|429|500)\b|overloaded|high demand|UNAVAILABLE|RESOURCE_EXHAUSTED/i.test(String(e?.message || e));
    let r; let lastErr;
    for (const [model, wait] of [["gemini-3.6-flash", 0], ["gemini-3.8-flash", 0], ["gemini-3.6-flash", 1500]]) {
      if (Date.now() - t0 > 14000) break;
      if (wait) await new Promise((ok) => setTimeout(ok, wait));
      try { r = await ask(model); break; } catch (e) {
        lastErr = e; console.error(`voice-capture ${model} failed:`, String(e?.message || e).slice(0, 160));
        if (!busy(e) && !/not found|404/i.test(String(e?.message))) break;
      }
    }
    if (!r) throw lastErr || new Error("No answer");
    const found = parseJson(r.text);
    if (!found) return reply(502, { error: "Couldn't understand that. Try again." });
    const transcript = str(found.transcript, 4000) || typed;
    let items = cleanItems(found.items);
    if (!items.length && transcript) items = [{ type: "note", title: transcript.slice(0, 60), date: "", time: "", place: "", people: [], notes: transcript }];
    return reply(200, { transcript, items: withTargets(items) });
  } catch (e) {
    console.error("voice-capture failed:", audio ? `${audio.mimeType} ${String(audio.data).length}b` : "text", e.message);
    const overloaded = /\b(503|429)\b|overloaded|high demand|UNAVAILABLE|RESOURCE_EXHAUSTED/i.test(String(e?.message));
    if (overloaded) return reply(503, { error: "busy", detail: "The AI is busy right now." });
    return reply(500, { error: audio || spoken ? "Couldn't hear that clearly. Try again." : "Couldn't read that. Try again.", detail: String(e.message || "").slice(0, 160) });
  }
};

exports.handler = withUsage(handler, () => 1);

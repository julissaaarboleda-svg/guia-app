// netlify/functions/make-list.js
//
// "Import list": turns a recipe, build instructions, a sewing pattern, a packing
// guide (a link, a photo/PDF, or note text) into things to buy or gather,
// grouped the way you'd shop for them.
//
// Body: { url?: string, file?: { mimeType, data (base64), name }, text?: string }
// Returns: { title, groups: [{ name, items: [{ text, maybe_have }] }], reason? }
// Files are read once and not stored.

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

const ASK = `From this content, make the list of things someone needs to buy or gather to do it.
It could be a recipe (ingredients), furniture or DIY instructions (materials, hardware, tools), a sewing pattern (fabric, notions, thread), a packing guide, a party plan, or anything similar.
Return only JSON:
{"title":"short name of the project or dish, under 6 words","groups":[{"name":"group name","items":[{"text":"item with amount","maybe_have":false}]}],"key_info":"one short line with the most useful fact (oven temp and time, servings, finished size), or empty","steps":["step 1 in your own concise words","step 2"]}
Rules:
- Groups fit the topic (food: Produce, Meat & seafood, Dairy, Bakery, Pantry, Spices, Frozen; builds: Lumber, Hardware, Paint & finish, Tools; sewing: Fabric, Notions, Thread; otherwise sensible groups).
- Write each item short, item first, then the exact amount the source calls for, in the source's own units ("Vegetable glycerin, 4 g", "Sweet almond oil, 4 g", "Heavy cream, 1⅓ cups", "Wood screws 1¼ in, 24"). Never swap a real amount for a vague package size ("1 small bottle", "1 jar"); the amount must tell the person how much they need. If the source uses grams for a cooking recipe, you may add the common US measure in parentheses ("Gruyère, 164 g (about 1½ cups)"); for formulas measured by weight (skincare, soap, candles, resin, baking by weight) keep the grams exactly. If the source gives no amount, give only the name (or a count for tools). No prep notes ("for greasing", "for garnish", "shredded"). Combine duplicates into one line with the total.
- "maybe_have": true only for everyday kitchen staples most homes already have (salt, pepper, cooking oil, butter, flour, sugar, garlic powder, onion powder, paprika and other common dried spices, baking soda, vanilla, tap water) and everyday household tools (screwdriver, tape measure, scissors, iron, measuring cups, a pot). False for specialty ingredients, fragrances, essential oils, distilled water and specialty equipment (double boiler, immersion blender, beakers, scale). Still list them: true items go in the user's pantry section.
- Leave out steps, equipment that is only mentioned in passing, and anything that isn't something to get.
- "steps": the how-to steps, short and in order (at most 20), reworded concisely; [] if the content has none.
- At most 40 items. If the content has nothing to make a list from, return {"title":"","groups":[],"key_info":"","steps":[]}.`;

// "Upload" in a list's instructions: just the steps, as tidy rich text.
const ASK_STEPS = `Turn this into clear, concise instructions someone can follow.
Return only JSON: {"title":"short name","key_info":"one short line with the most useful fact (oven temp and time, servings, finished size), or empty","steps":["step 1","step 2"],"tips":["optional short tip"]}
Rules: reword in your own concise words; keep amounts and temperatures; at most 25 steps and 5 tips; leave out ads, stories and comments; if there are no instructions, return {"title":"","key_info":"","steps":[],"tips":[]}.`;

function parseJson(text) {
  const s = String(text || ""); const a = s.indexOf("{"), b = s.lastIndexOf("}");
  if (a < 0 || b < 0) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; }
}

async function ask({ text, file, files, prompt = ASK }) {
  const ASK = prompt;
  const list = files || (file ? [file] : null);
  const multi = list && list.length > 1 ? `\n\nThese ${list.length} files are parts of the same thing, in order. Combine them into one result.` : "";
  if (claudeEnabled()) {
    const content = list
      ? [...list.map((f) => fileBlock(f.mimeType, f.data)), { type: "text", text: ASK + multi + (text ? `\n\nAlso:\n${text}` : "") }]
      : `${ASK}\n\nContent:\n${text}`;
    try {
      const raw = await claudeText({ content, model: CLAUDE_FAST_MODEL, maxTokens: 4000, timeoutMs: list ? 15000 : 12000 });
      const got = parseJson(raw);
      // Only trust it if it found something; otherwise Gemini gets a turn.
      if (got && ((got.groups || []).length || (got.steps || []).length)) return got;
      console.log("make-list: Claude found nothing", list ? `(${list.length} file(s))` : "(text)", String(raw || "").slice(0, 160));
    } catch (e) { console.error("Claude make-list failed:", e.message); }
  }
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const parts = list ? [...list.map((f) => ({ inlineData: { mimeType: f.mimeType, data: f.data } })), { text: ASK + multi + (text ? `\n\nAlso:\n${text}` : "") }] : [{ text: `${ASK}\n\nContent:\n${text}` }];
  const r = await ai.models.generateContent({ model: "gemini-3.6-flash", contents: [{ role: "user", parts }] });
  return parseJson(r.text);
}

const READABLE = /^(image\/(jpeg|png|webp|gif)|application\/pdf)$/i;

const handler = async (event, context) => {
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: CORS, body: "" };
  if (event.httpMethod !== "POST") return reply(405, { error: "Method not allowed" });
  const user = context.clientContext && context.clientContext.user;
  if (!user) return reply(401, { error: "Not authenticated" });

  let body;
  try { body = JSON.parse(event.body || "{}"); } catch { return reply(400, { error: "Bad request" }); }
  try {
    let out;
    const stepsOnly = body.mode === "instructions";
    const prompt = stepsOnly ? ASK_STEPS : ASK;
    const files = Array.isArray(body.files) ? body.files.filter((f) => f && f.data).slice(0, 8) : (body.file && body.file.data ? [body.file] : []);
    if (files.length > 1) {
      if (files.reduce((n, f) => n + String(f.data).length, 0) > 18_000_000) return reply(413, { error: "Those files are too large together. Try fewer, or smaller screenshots." });
      const readable = files.filter((f) => READABLE.test(String(f.mimeType || "").toLowerCase()));
      const texts = files.filter((f) => /^text\//i.test(f.mimeType || "") || /\.(txt|md|csv)$/i.test(f.name || "")).map((f) => Buffer.from(f.data, "base64").toString("utf8")).join("\n\n").slice(0, 12000);
      if (!readable.length && !texts) return reply(200, { title: "", groups: [], reason: "unreadable" });
      out = readable.length ? await ask({ files: readable.map((f) => ({ mimeType: String(f.mimeType).toLowerCase(), data: f.data })), text: texts, prompt }) : await ask({ text: texts, prompt });
    } else if (files.length === 1) {
      body.file = files[0];
      if (String(body.file.data).length > 14_000_000) return reply(413, { error: "That file is too large. Try a screenshot of the list part." });
      const mt = String(body.file.mimeType || "").toLowerCase();
      if (READABLE.test(mt)) out = await ask({ file: { mimeType: mt, data: body.file.data }, prompt });
      else if (/^text\//.test(mt) || /\.(txt|md|csv)$/i.test(body.file.name || "")) out = await ask({ text: Buffer.from(body.file.data, "base64").toString("utf8").slice(0, 18000), prompt });
      else return reply(200, { title: "", groups: [], reason: "unreadable" });
    } else if (body.url) {
      const u = safeUrl(body.url);
      if (!u) return reply(400, { error: "That doesn't look like a web link." });
      const read = await readLink(u, { fullText: true });
      // Instagram often shows servers a sign-in page instead of the caption.
      if (read.src.kind === "instagram" && !read.src.caption) {
        const admin = /^contact@julissaa\.com$/i.test(user?.email || "");
        console.log("make-list instagram blocked:", read.src.igDebug);
        return reply(200, { title: "", groups: [], reason: "social_blocked", ...(admin ? { debug: read.src.igDebug || "" } : {}) });
      }
      if (read.text.length < 20) return reply(200, { title: "", groups: [], reason: "unreadable" });
      out = await ask({ text: read.text, prompt });
      // Social sites sometimes hand back a page without the caption.
      if (!(out && (out.groups || []).length) && /^(instagram|tiktok)$/.test(read.src.kind || "")) {
        console.log("make-list: nothing in", read.src.kind, "text:", read.text.slice(0, 160));
        return reply(200, { title: "", groups: [], reason: "social_blocked" });
      }
    } else if (body.text && String(body.text).trim().length > 10) {
      out = await ask({ text: String(body.text).slice(0, 18000), prompt });
    } else {
      return reply(400, { error: "Nothing to read." });
    }
    const clip = (a, n, len) => (Array.isArray(a) ? a : []).filter(Boolean).slice(0, n).map((x) => String(x).slice(0, len));
    const steps = clip(out && out.steps, 25, 400), tips = clip(out && out.tips, 5, 300);
    const keyInfo = String((out && out.key_info) || "").slice(0, 160);
    if (stepsOnly) return reply(200, { title: String((out && out.title) || "").slice(0, 60), key_info: keyInfo, steps, tips, reason: steps.length ? "" : "nothing_found" });
    const groups = ((out && out.groups) || [])
      .map((g) => ({ name: String(g.name || "Items").slice(0, 40), items: (g.items || []).filter((i) => i && i.text).slice(0, 40).map((i) => ({ text: String(i.text).slice(0, 120), maybe_have: !!i.maybe_have })) }))
      .filter((g) => g.items.length);
    return reply(200, { title: String((out && out.title) || "").slice(0, 60), groups, key_info: keyInfo, steps, reason: groups.length ? "" : "nothing_found" });
  } catch (err) {
    console.error("make-list failed:", err);
    return reply(500, { error: "Couldn't read that. Try a screenshot of the list part." });
  }
};

exports.handler = withUsage(handler, () => 1);

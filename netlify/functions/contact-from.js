// netlify/functions/contact-from.js
//
// Reads a business card photo, a screenshot, a website or an Instagram profile
// link and returns one contact for the Business > Contacts tab.
//
// Body: { url?: string, image?: { mimeType, data (base64) } }
// Returns: { contact: { name, company, kind, phone, email, instagram, website, notes }, source }
// The picture is read once and not stored.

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

const ASK = `Pull out ONE contact (a person or a business) from this content, for a small business owner's contact list.
Return only JSON: {"name":"","company":"","kind":"","phone":"","email":"","instagram":"","website":"","notes":""}
Rules: copy details exactly as written; leave a field "" when it isn't there, never guess a phone or email.
name = the person, or the business name when there's no person. company = the business when name is a person.
kind = one of "Client", "Supplier", "Venue", "Collaborator", or "" if unclear (fabric/material stores = Supplier; event spaces, markets = Venue).
instagram = the handle without @. website = a full address.
notes = under 15 words: what they do or sell, and the city, if given.
If it's an Instagram account link, turn the handle into the likely name (e.g. @glowbeautybar_htx -> "Glow Beauty Bar", notes "Houston").`;

function parseJson(text) {
  const s = String(text || ""); const a = s.indexOf("{"), b = s.lastIndexOf("}");
  if (a < 0 || b < 0) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; }
}

async function extract({ text, image }) {
  if (claudeEnabled()) {
    const content = image
      ? [fileBlock(image.mimeType, image.data), { type: "text", text: `${ASK}\n\nThe image is a business card, flyer or screenshot.` }]
      : `${ASK}\n\nContent:\n${text}`;
    try { return parseJson(await claudeText({ content, model: CLAUDE_FAST_MODEL, maxTokens: 500, timeoutMs: 20000 })); } catch (e) { console.error("Claude contact failed:", e.message); }
  }
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const parts = image ? [{ inlineData: { mimeType: image.mimeType, data: image.data } }, { text: ASK }] : [{ text: `${ASK}\n\nContent:\n${text}` }];
  const r = await ai.models.generateContent({ model: "gemini-3.6-flash", contents: [{ role: "user", parts }] });
  return parseJson(r.text);
}

const KINDS = ["Client", "Supplier", "Venue", "Collaborator"];
const str = (v, n = 200) => (typeof v === "string" ? v.trim().slice(0, n) : "");

const handler = async (event, context) => {
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: CORS, body: "" };
  if (event.httpMethod !== "POST") return reply(405, { error: "Method not allowed" });
  const user = context.clientContext && context.clientContext.user;
  if (!user) return reply(401, { error: "Not authenticated" });

  let body;
  try { body = JSON.parse(event.body || "{}"); } catch { return reply(400, { error: "Bad request" }); }
  try {
    let source = { kind: "photo", url: "" };
    let found;
    if (body.image && body.image.data) {
      if (String(body.image.data).length > 8_000_000) return reply(413, { error: "That picture is too large." });
      found = await extract({ image: { mimeType: body.image.mimeType || "image/jpeg", data: body.image.data } });
    } else {
      const u = safeUrl(body.url);
      if (!u) return reply(400, { error: "That doesn't look like a web link." });
      const read = await readLink(u, { fullText: true });
      source = { kind: read.src.kind, url: u.toString() };
      if (read.text.length < 8) return reply(200, { contact: null, source, reason: "unreadable" });
      found = await extract({ text: read.text });
      // Keep the address they pasted as the website (or Instagram) when the page didn't say.
      if (found) {
        if (read.src.kind === "instagram" && !found.instagram && read.src.author) found.instagram = read.src.author.replace(/^@/, "");
        if (read.src.kind === "web" && !found.website) found.website = u.origin;
      }
    }
    if (!found || !(str(found.name) || str(found.company))) return reply(200, { contact: null, source, reason: "no_contact" });
    const contact = {
      name: str(found.name) || str(found.company),
      company: str(found.name) ? str(found.company) : "",
      kind: KINDS.includes(found.kind) ? found.kind : "",
      phone: str(found.phone, 40),
      email: str(found.email, 120),
      instagram: str(found.instagram, 40).replace(/^@/, ""),
      website: str(found.website, 300),
      notes: str(found.notes, 200),
    };
    return reply(200, { contact, source });
  } catch (err) {
    console.error("contact-from failed:", err);
    return reply(500, { error: "Couldn't read that. Try a photo instead, or type it in." });
  }
};

exports.handler = withUsage(handler, () => 1);

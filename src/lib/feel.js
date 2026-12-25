// "How I feel": quick check-ins that aren't tied to one medicine.
// Saved as FeelLog records:
//   { at, day, level: 1–5 (higher is better), tags: [], took: [{ name, generic, strength, count, unit, routine_id }], note }
import { dayKey } from "@/lib/routines";

export const FEEL_LEVELS = [
  { v: 1, name: "Rough" }, { v: 2, name: "Low" }, { v: 3, name: "Okay" }, { v: 4, name: "Good" }, { v: 5, name: "Great" },
];
export const feelName = (v) => FEEL_LEVELS.find((l) => l.v === Number(v))?.name || "";
// Taller and darker means a better day.
export const feelColor = (v) => (v >= 5 ? "#3A352F" : v >= 4 ? "#8F7E74" : v >= 3 ? "#C6B3A2" : "#A8907F");

export const FEEL_TAGS = ["Tired", "Headache", "Cramps", "Stressed", "Slept badly", "Nauseous", "Sore", "Bloated", "Anxious", "Energized", "Calm"];

// Common over-the-counter medicines. Strengths are the usual ones on the box.
export const COMMON_MEDS = [
  { name: "Tylenol", generic: "Acetaminophen", strengths: ["325 mg", "500 mg", "650 mg"], unit: "tablets" },
  { name: "Advil", generic: "Ibuprofen", strengths: ["200 mg"], unit: "tablets" },
  { name: "Aspirin", generic: "Aspirin", strengths: ["81 mg", "325 mg"], unit: "tablets" },
  { name: "Aleve", generic: "Naproxen", strengths: ["220 mg"], unit: "tablets" },
  { name: "Excedrin", generic: "Acetaminophen, aspirin, caffeine", strengths: [], unit: "tablets" },
  { name: "Benadryl", generic: "Diphenhydramine", strengths: ["25 mg"], unit: "tablets" },
  { name: "Zyrtec", generic: "Cetirizine", strengths: ["10 mg"], unit: "tablets" },
  { name: "Claritin", generic: "Loratadine", strengths: ["10 mg"], unit: "tablets" },
  { name: "Tums", generic: "Calcium carbonate", strengths: [], unit: "chews" },
  { name: "Pepto-Bismol", generic: "Bismuth subsalicylate", strengths: [], unit: "doses" },
  { name: "Melatonin", generic: "Melatonin", strengths: ["1 mg", "3 mg", "5 mg", "10 mg"], unit: "tablets" },
  { name: "Imodium", generic: "Loperamide", strengths: ["2 mg"], unit: "tablets" },
];

const SING = { tablets: "tablet", capsules: "capsule", chews: "chew", doses: "dose", puffs: "puff", gummies: "gummy", drops: "drop", sprays: "spray" };
const fmtNum = (n) => (Math.round(n * 100) / 100).toLocaleString("en-US");

// "500 mg" → { n: 500, unit: "mg" }; anything else → null.
export function parseStrength(str) {
  const m = String(str || "").trim().match(/^([\d.,]+)\s*([a-zA-Zµ%]+)$/);
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, ""));
  return Number.isFinite(n) && n > 0 ? { n, unit: m[2] } : null;
}
// How much medicine in all: 2 × 500 mg → "1,000 mg". Empty when it can't be worked out.
export function totalAmount(strength, count) {
  const p = parseStrength(strength); const c = Number(count) || 0;
  return p && c ? `${fmtNum(p.n * c)} ${p.unit}` : "";
}
// The generic name: saved with the log, or known for common medicines (older logs).
export const genericOf = (t) => t.generic || COMMON_MEDS.find((m) => m.name.toLowerCase() === String(t.name || "").toLowerCase())?.generic || "";
const withGeneric = (t) => { const g = genericOf(t); return g && g.toLowerCase() !== String(t.name).toLowerCase() && !g.includes(",") ? `${t.name} (${g.toLowerCase()})` : t.name; };

// Written out: "Tylenol (acetaminophen) 2 × 500 mg = 1,000 mg", "Albuterol (albuterol)…".
// { short: true } is for buttons: "Tylenol 2 × 500 mg".
export function tookText(t, { short = false } = {}) {
  const n = Number(t.count) || 0;
  const name = short ? t.name : withGeneric(t);
  const tot = !short && n > 1 ? totalAmount(t.strength, n) : "";
  let base;
  if (t.strength && n && !t.routine_id) base = `${name} ${n} × ${t.strength}${tot ? ` = ${tot}` : ""}`;
  else if (n) base = `${name} ${n} ${n === 1 ? SING[t.unit] || t.unit || "" : t.unit || ""}`.trim() + (t.routine_id && !short && t.strength ? ` (${t.strength} each${tot ? `, ${tot}` : ""})` : "");
  else base = name;
  if (short) return base;
  const extra = [t.level_name, (t.triggers || []).join(", ").toLowerCase()].filter(Boolean).join("; ");
  return extra ? `${base} · ${extra}` : base;
}

export const feelDay = (l) => l.day || (l.at ? dayKey(new Date(l.at)) : "");

// The most recent time a medicine with this name was taken, from feel logs and from
// as-needed routine entries. { at, text } or null.
export function lastTaken(name, logs = [], routines = []) {
  const key = String(name || "").trim().toLowerCase();
  if (!key) return null;
  let best = null;
  logs.forEach((l) => (l.took || []).forEach((t) => {
    if (String(t.name).toLowerCase() === key && (!best || String(l.at) > String(best.at))) best = { at: l.at, text: tookText(t) };
  }));
  routines.filter((r) => String(r.name).toLowerCase() === key).forEach((r) => {
    const e = (r.entries || [])[0];
    if (e && (!best || String(e.at) > String(best.at))) best = { at: e.at, text: e.dose ? `${e.dose} ${r.med?.dose_unit || ""}`.trim() : r.name };
  });
  return best;
}

export function agoText(iso, now = new Date()) {
  const m = Math.round((now - new Date(iso)) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? "" : "s"} ago`;
}

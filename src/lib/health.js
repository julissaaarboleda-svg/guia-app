// Health inside Routines. A routine can be "as needed" (logged when used, never counted toward
// steps or streaks), can carry medication details, and can ask how you feel when you log it.
//   r.as_needed: true
//   r.med:      { form, strength, strength_unit, dose, dose_unit }
//   r.checkin:  { set, scale: "level"|"five"|"ten", symptoms: [], triggers: [] }
//   r.entries:  [{ id, at, day, dose, level, symptoms, triggers, note, wx }]  newest first

export const FORMS = [
  { key: "pill", label: "Pill / tablet", unit: "tablets" },
  { key: "capsule", label: "Capsule", unit: "capsules" },
  { key: "inhaler", label: "Inhaler", unit: "puffs" },
  { key: "injection", label: "Injection", unit: "doses" },
  { key: "liquid", label: "Liquid", unit: "mL" },
  { key: "drops", label: "Drops", unit: "drops" },
  { key: "spray", label: "Nasal spray", unit: "sprays" },
  { key: "cream", label: "Cream / patch", unit: "applications" },
  { key: "powder", label: "Powder", unit: "scoops" },
  { key: "gummy", label: "Gummy", unit: "gummies" },
  { key: "other", label: "Other", unit: "doses" },
];
export const STRENGTH_UNITS = ["mg", "mcg", "g", "mL", "units", "IU", "%"];
export const DOSE_UNITS = ["tablets", "capsules", "puffs", "doses", "mL", "drops", "sprays", "applications", "scoops", "gummies", "units"];
export const formOf = (k) => FORMS.find((f) => f.key === k) || null;

// Starter sets: fill in symptoms and triggers that people can then edit.
export const SETS = [
  { key: "asthma", label: "Asthma / breathing", scale: "level", symptoms: ["Tight chest", "Wheezing", "Short of breath", "Cough", "Tired"], triggers: ["Cold air", "Exercise", "Dust", "Pollen", "Smells", "Smoke", "Stress"] },
  { key: "allergies", label: "Allergies", scale: "level", symptoms: ["Sneezing", "Runny nose", "Itchy eyes", "Congestion", "Rash"], triggers: ["Pollen", "Dust", "Pets", "Food", "Mold"] },
  { key: "migraine", label: "Migraine / headache", scale: "ten", symptoms: ["Throbbing", "Aura", "Nausea", "Light sensitive", "Neck pain"], triggers: ["Poor sleep", "Screens", "Stress", "Skipped meal", "Weather", "Alcohol"] },
  { key: "digestion", label: "Digestion", scale: "level", symptoms: ["Bloating", "Cramps", "Heartburn", "Nausea"], triggers: ["Dairy", "Spicy food", "Large meal", "Stress", "Coffee"] },
  { key: "cycle", label: "Period / cycle", scale: "level", symptoms: ["Cramps", "Headache", "Bloating", "Mood swings", "Tired", "Hot flashes"], triggers: ["Poor sleep", "Stress", "Caffeine"] },
  { key: "pain", label: "Pain", scale: "ten", symptoms: ["Back", "Joints", "Neck", "Knees", "Muscles"], triggers: ["Sitting long", "Workout", "Lifting", "Weather"] },
  { key: "sleep", label: "Sleep", scale: "five", symptoms: ["Hard to fall asleep", "Woke up often", "Woke too early", "Restless"], triggers: ["Late screens", "Caffeine", "Stress", "Late meal"] },
  { key: "energy", label: "Energy", scale: "five", symptoms: [], triggers: ["Poor sleep", "Stress", "Skipped meal", "Workout", "Busy day"] },
  { key: "mood", label: "Mood", scale: "five", symptoms: ["Calm", "Anxious", "Low", "Irritable", "Happy"], triggers: ["Work", "Sleep", "People", "Weather", "Exercise"] },
  { key: "blank", label: "Blank: I'll add my own", scale: "level", symptoms: [], triggers: [] },
];
export const setOf = (k) => SETS.find((s) => s.key === k) || SETS[SETS.length - 1];

export const SCALES = {
  level: { label: "Mild · Moderate · Bad · Severe", values: [1, 2, 3, 4], names: ["Mild", "Moderate", "Bad", "Severe"] },
  five: { label: "1 to 5", values: [1, 2, 3, 4, 5], names: ["1", "2", "3", "4", "5"] },
  ten: { label: "1 to 10", values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], names: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"] },
};
// How a level reads, and a soft color for it (worse = warmer).
export function levelLabel(scale, v) {
  if (v == null) return "";
  const s = SCALES[scale] || SCALES.level;
  return scale === "level" ? s.names[v - 1] || "" : `${v} of ${s.values.length}`;
}
export function levelTone(scale, v) {
  const n = (SCALES[scale] || SCALES.level).values.length;
  // For 1–5 scales (energy, mood, sleep), higher is better; for symptoms, higher is worse.
  const bad = scale === "five" ? (n - v) / (n - 1) : (v - 1) / (n - 1);
  if (bad >= 0.66) return { bg: "#F6E9E7", fg: "#8A3F3A" };
  if (bad >= 0.33) return { bg: "#F3E8D6", fg: "#8A5F27" };
  return { bg: "#EFEBE6", fg: "#5E5249" };
}

// "1 capsule", "2 capsules", "1 puff"…
const SINGULAR = { tablets: "tablet", capsules: "capsule", puffs: "puff", doses: "dose", drops: "drop", sprays: "spray", applications: "application", scoops: "scoop", gummies: "gummy" };
export const doseText = (n, unit) => {
  if (n === "" || n == null) return "";
  const u = unit || "";
  return `${n} ${Number(n) === 1 ? SINGULAR[u] || u : u}`.trim();
};
export const medLabel = (m) => {
  if (!m) return "";
  const parts = [];
  if (m.generic) parts.push(String(m.generic).toLowerCase());
  if (m.strength) parts.push(`${m.strength} ${m.strength_unit || ""}`.trim());
  if (m.dose) parts.push(doseText(m.dose, m.dose_unit));
  return parts.join(" · ");
};

const pad = (n) => String(n).padStart(2, "0");
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const entryDay = (e) => e.day || (e.at ? keyOf(new Date(e.at)) : "");

export function countSince(r, days, today = new Date()) {
  const from = new Date(today); from.setDate(from.getDate() - (days - 1));
  const k = keyOf(from);
  return (r.entries || []).filter((e) => entryDay(e) >= k).length;
}
export function countOn(r, key) { return (r.entries || []).filter((e) => entryDay(e) === key).length; }
export function weekCount(r, today = new Date()) {
  const d = new Date(today); d.setHours(12); d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const k = keyOf(d);
  return (r.entries || []).filter((e) => entryDay(e) >= k).length;
}
export function topOf(entries, field) {
  const m = {};
  entries.forEach((e) => (e[field] || []).forEach((t) => { m[t] = (m[t] || 0) + 1; }));
  const best = Object.entries(m).sort((a, b) => b[1] - a[1])[0];
  return best ? best[0] : "";
}
export function usualTime(entries) {
  if (entries.length < 3) return "";
  const b = { Mornings: 0, Afternoons: 0, Evenings: 0, Nights: 0 };
  entries.forEach((e) => { const h = new Date(e.at).getHours(); b[h < 5 ? "Nights" : h < 12 ? "Mornings" : h < 17 ? "Afternoons" : h < 22 ? "Evenings" : "Nights"]++; });
  const top = Object.entries(b).sort((x, y) => y[1] - x[1])[0];
  return top[1] / entries.length >= 0.5 ? top[0] : "";
}
export const whenLabel = (iso) => {
  const d = new Date(iso); const now = new Date();
  const t = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  const k = keyOf(d); const tk = keyOf(now);
  const y = new Date(now); y.setDate(y.getDate() - 1);
  if (k === tk) return `Today ${t}`;
  if (k === keyOf(y)) return `Yesterday ${t}`;
  const days = Math.round((now - d) / 864e5);
  return days < 7 ? `${d.toLocaleDateString("en-US", { weekday: "short" })} ${t}` : `${d.toLocaleDateString("en-US", { month: "short", day: "numeric" })} ${t}`;
};

// A summary for a doctor: counts, patterns and each entry, as plain text.
export function summaryText(list, days, today = new Date()) {
  const from = new Date(today); from.setDate(from.getDate() - (days - 1));
  const fk = keyOf(from);
  const fmt = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const out = [`Health summary · ${fmt(from)} – ${fmt(today)}`, ""];
  list.forEach((r) => {
    const es = (r.entries || []).filter((e) => entryDay(e) >= fk);
    const scale = r.checkin?.scale || "level";
    out.push(`${r.name}${r.med ? ` (${medLabel(r.med)})` : ""}`);
    if (r.as_needed) out.push(`  Used ${es.length} ${es.length === 1 ? "time" : "times"}${es.length >= 3 ? `, about ${(es.length / (days / 7)).toFixed(1)} a week` : ""}${usualTime(es) ? `, mostly ${usualTime(es).toLowerCase()}` : ""}`);
    else out.push(`  ${es.length} check-ins`);
    const lv = es.filter((e) => e.level != null);
    if (lv.length) {
      const c = {}; lv.forEach((e) => { const l = levelLabel(scale, e.level); c[l] = (c[l] || 0) + 1; });
      out.push(`  How it felt: ${Object.entries(c).map(([k, v]) => `${k} ${v}`).join(", ")}`);
    }
    const tr = {}; es.forEach((e) => (e.triggers || []).forEach((t) => { tr[t] = (tr[t] || 0) + 1; }));
    if (Object.keys(tr).length) out.push(`  Triggers: ${Object.entries(tr).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k.toLowerCase()} ${v}`).join(", ")}`);
    es.forEach((e) => {
      const d = new Date(e.at);
      const bits = [e.dose ? `${e.dose} ${r.med?.dose_unit || ""}`.trim() : "", e.level != null ? levelLabel(scale, e.level) : "", (e.symptoms || []).join(", "), (e.triggers || []).join(", "), e.wx || "", e.note ? `“${e.note}”` : ""].filter(Boolean);
      out.push(`  - ${d.toLocaleDateString("en-US", { month: "short", day: "numeric" })} ${d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}${bits.length ? ` · ${bits.join(" · ")}` : ""}`);
    });
    out.push("");
  });
  return out.join("\n").trim();
}

// Supplement or medicine. Set on the routine as r.kind; otherwise guessed: anything taken
// when needed, and inhalers, injections and sprays, are medicines; vitamins and the like are supplements.
const SUPP_NAME = /vitamin|multivit|supplement|synbiotic|probiotic|prebiotic|collagen|magnesium|omega|fish oil|zinc|iron\b|biotin|creatine|melatonin|hyacera|turmeric|ashwagandha|elderberry|fiber|protein|electrolyte|calcium|b12|d3/i;
export function medKind(r) {
  if (r?.kind === "supplement" || r?.kind === "medicine") return r.kind;
  if (r?.as_needed) return "medicine";
  if (["inhaler", "injection", "spray", "drops"].includes(r?.med?.form)) return "medicine";
  if (SUPP_NAME.test(String(r?.name || ""))) return "supplement";
  return r?.med?.strength ? "medicine" : "supplement";
}

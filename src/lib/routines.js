// Routines: repeatable step lists (skincare, workouts, anything). One flexible shape:
// { name, color, slot: "morning"|"evening"|"anytime", days: null (every day) | [0-6, Sun=0],
//   steps: [{ id, text, note }], log: { "YYYY-MM-DD": [stepId, ...] }, best_streak }
export const ROUTINE_COLORS = [
  { key: "cognac", label: "Cognac", hex: "#A7773F" },
  { key: "olive", label: "Olive", hex: "#7D8A53" },
  { key: "mauve", label: "Dusty mauve", hex: "#A77C81" },
  { key: "charcoal", label: "Charcoal", hex: "#3A352F" },
];
export const colorOf = (r) => (ROUTINE_COLORS.find((c) => c.key === r?.color) || ROUTINE_COLORS[0]).hex;
export const SLOTS = [["morning", "Morning"], ["anytime", "Anytime"], ["evening", "Evening"]]; // order of the day
export const DAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
export const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const dayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

// "As needed" routines are logged when used, so they are never due (no steps count, no streak).
export const isScheduled = (r, d = new Date()) => !r.as_needed && (!r.days || r.days.length === 0 || r.days.includes(d.getDay()));
const dateOfKey = (key) => new Date(`${key}T12:00:00`);
// A step can be limited to certain weekdays (e.g. exfoliate Tue · Fri). These are the steps for one day.
export const stepOn = (st, d) => !st.days || st.days.length === 0 || st.days.includes(d.getDay());
export const stepsFor = (r, d = new Date()) => (r.steps || []).filter((st) => stepOn(st, d));
export const doneOn = (r, key) => {
  const ids = new Set(r.log?.[key] || []);
  return stepsFor(r, dateOfKey(key)).filter((s) => ids.has(s.id)).length;
};
export const completeOn = (r, key) => { const n = stepsFor(r, dateOfKey(key)).length; return n > 0 && doneOn(r, key) >= n; };
export const daysLabel = (days) => [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => DAY_SHORT[d]).join(" · ");

export const scheduleLabel = (r) => {
  if (!r.days || r.days.length === 0 || r.days.length === 7) return "Every day";
  return [...r.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => DAY_SHORT[d]).join(" · ");
};

// Current streak: completed scheduled days in a row. Today only counts once finished, and an
// unfinished today doesn't break it yet. Any earlier missed scheduled day restarts it at 0.
export function streaks(r, today = new Date()) {
  let current = 0;
  let d = new Date(today);
  if (isScheduled(r, d) && !completeOn(r, dayKey(d))) d = addDays(d, -1);
  for (let i = 0; i < 400; i++) {
    if (isScheduled(r, d)) {
      if (completeOn(r, dayKey(d))) current++;
      else break;
    }
    d = addDays(d, -1);
  }
  // Longest: scan from the first logged day to today.
  const keys = Object.keys(r.log || {}).sort();
  let longest = current, run = 0;
  if (keys.length) {
    let x = new Date(`${keys[0]}T12:00:00`);
    while (dayKey(x) <= dayKey(today)) {
      if (isScheduled(r, x)) {
        if (completeOn(r, dayKey(x))) { run++; longest = Math.max(longest, run); }
        else if (dayKey(x) !== dayKey(today)) run = 0;
      }
      x = addDays(x, 1);
    }
  }
  return { current, longest: Math.max(longest, Number(r.best_streak) || 0) };
}

// Share of scheduled days completed, from `from` through today (today counts only if finished).
export function completionRate(r, from, today = new Date()) {
  let sched = 0, done = 0;
  for (let x = new Date(from); dayKey(x) <= dayKey(today); x = addDays(x, 1)) {
    if (!isScheduled(r, x)) continue;
    const k = dayKey(x);
    const fin = completeOn(r, k);
    if (k === dayKey(today) && !fin) continue;
    sched++; if (fin) done++;
  }
  return { sched, done, pct: sched ? Math.round((done / sched) * 100) : 0 };
}

export const weekStart = (d = new Date()) => { const x = new Date(d); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
export const weekDays = (d = new Date()) => Array.from({ length: 7 }, (_, i) => addDays(weekStart(d), i));

// Toggle a step for a day and return the updated log (trimmed to roughly 13 months).
export function toggleStep(r, stepId, key = dayKey()) {
  const log = { ...(r.log || {}) };
  const ids = new Set(log[key] || []);
  ids.has(stepId) ? ids.delete(stepId) : ids.add(stepId);
  log[key] = [...ids];
  const cutoff = dayKey(addDays(new Date(), -400));
  Object.keys(log).forEach((k) => { if (k < cutoff || log[k].length === 0) delete log[k]; });
  return log;
}

// Week summary across routines, for the Life Progress ring.
export function weekSummary(routines, today = new Date()) {
  let sched = 0, done = 0;
  routines.forEach((r) => { const c = completionRate(r, weekStart(today), today); sched += c.sched; done += c.done; });
  return { sched, done };
}

// Mark every step done for today, or clear today if done is false.
export function setAllToday(r, done, key = dayKey()) {
  const log = { ...(r.log || {}) };
  if (done) log[key] = stepsFor(r, dateOfKey(key)).map((st) => st.id); else delete log[key];
  return log;
}

// Fold routine `other` into `base`: steps both share appear once; steps only in `other`
// are limited to `days`. Steps only in `base` that `other` lacks are limited to the remaining days.
export function combineRoutines(base, other, days) {
  const norm = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const otherKeys = new Set((other.steps || []).map((s) => norm(s.text)));
  const baseKeys = new Set((base.steps || []).map((s) => norm(s.text)));
  const rest = [0, 1, 2, 3, 4, 5, 6].filter((d) => !days.includes(d));
  const out = (base.steps || []).map((s) => (otherKeys.has(norm(s.text)) ? s : { ...s, days: s.days && s.days.length ? s.days : rest }));
  // Keep the other routine's order: insert its extra steps after the step that precedes them there.
  (other.steps || []).forEach((s, i) => {
    if (baseKeys.has(norm(s.text))) return;
    const prev = (other.steps || []).slice(0, i).reverse().find((p) => baseKeys.has(norm(p.text)));
    const at = prev ? out.findIndex((x) => norm(x.text) === norm(prev.text)) + 1 : 0;
    out.splice(at, 0, { id: Math.random().toString(36).slice(2, 10), text: s.text, note: s.note || "", days });
    baseKeys.add(norm(s.text));
  });
  return out;
}

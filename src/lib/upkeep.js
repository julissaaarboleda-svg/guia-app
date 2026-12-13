// Upkeep: things that repeat every few weeks, months or a year (home jobs, a haircut).
// Kept apart from daily routines so they never count toward today's steps or streaks.
// Shape: { name, area: "home" | "me", every, unit: "week"|"month"|"year", next_due, last_done, notes, history: [iso], color }

export const UNITS = ["week", "month", "year"];

const pad = (n) => String(n).padStart(2, "0");
export const isoDay = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const noon = (s) => new Date(`${String(s).slice(0, 10)}T12:00:00`);

export function addInterval(from, n, unit) {
  const d = noon(from);
  const k = Math.max(1, Number(n) || 1);
  if (unit === "week") d.setDate(d.getDate() + 7 * k);
  else {
    const day = d.getDate();
    d.setDate(1); d.setMonth(d.getMonth() + (unit === "year" ? 12 * k : k));
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, last));
  }
  return isoDay(d);
}

export const daysUntil = (s, today = new Date()) => (s ? Math.round((noon(s) - noon(isoDay(today))) / 864e5) : 9999);

export function everyLabel(u) {
  const n = Math.max(1, Number(u.every) || 1);
  if (n === 1) return `Every ${u.unit || "month"}`;
  return `Every ${n} ${u.unit || "month"}s`;
}

const fmt = (s, opts) => noon(s).toLocaleDateString("en-US", opts);
export function dueLabel(u, today = new Date()) {
  const d = daysUntil(u.next_due, today);
  if (d < 0) return `${-d} ${d === -1 ? "day" : "days"} late`;
  if (d === 0) return "due today";
  if (d === 1) return "due tomorrow";
  if (d < 7) return `due ${fmt(u.next_due, { weekday: "short" })}`;
  return `due ${fmt(u.next_due, { month: "short", day: "numeric" })}`;
}
export const shortDate = (s) => (s ? fmt(s, { month: "short", day: "numeric" }) : "");
export const longDate = (s) => (s ? fmt(s, { weekday: "short", month: "short", day: "numeric" }) : "");

// What changes when an item is done, snoozed or skipped.
export function markDone(u, today = new Date()) {
  const t = isoDay(today);
  return { last_done: t, next_due: addInterval(t, u.every, u.unit), history: [t, ...(u.history || []).filter((h) => h !== t)].slice(0, 24) };
}
export function snooze(u, today = new Date()) {
  const base = daysUntil(u.next_due, today) < 0 ? isoDay(today) : u.next_due;
  return { next_due: addInterval(base, 1, "week") };
}
export function skip(u, today = new Date()) {
  let next = addInterval(u.next_due || isoDay(today), u.every, u.unit);
  for (let i = 0; i < 60 && daysUntil(next, today) < 1; i++) next = addInterval(next, u.every, u.unit);
  return { next_due: next };
}

export const isDue = (u, today = new Date()) => daysUntil(u.next_due, today) <= 0;
export const dueSoon = (u, today = new Date()) => daysUntil(u.next_due, today) <= 7;
export const byDue = (a, b) => String(a.next_due || "9").localeCompare(String(b.next_due || "9"));

// Common jobs to pick from. Times are a sensible start; people change them later.
export const STARTER = [
  { name: "Clean bathrooms", every: 1, unit: "week", area: "home" },
  { name: "Change bed sheets", every: 2, unit: "week", area: "home" },
  { name: "Mop floors", every: 2, unit: "week", area: "home" },
  { name: "Clean out the fridge", every: 1, unit: "month", area: "home" },
  { name: "Replace AC filter", every: 3, unit: "month", area: "home" },
  { name: "Clean dishwasher filter", every: 1, unit: "month", area: "home" },
  { name: "Deep clean the oven", every: 3, unit: "month", area: "home" },
  { name: "Wash pillows and comforter", every: 6, unit: "month", area: "home" },
  { name: "Test smoke detectors", every: 6, unit: "month", area: "home" },
  { name: "Clean fridge coils", every: 6, unit: "month", area: "home" },
  { name: "Clean dryer vent", every: 1, unit: "year", area: "home" },
  { name: "Flush water heater", every: 1, unit: "year", area: "home" },
  { name: "Clean gutters", every: 6, unit: "month", area: "home" },
  { name: "Pest control", every: 3, unit: "month", area: "home" },
  { name: "Car oil change", every: 6, unit: "month", area: "home" },
  { name: "Haircut", every: 6, unit: "week", area: "me" },
  { name: "Nails", every: 3, unit: "week", area: "me" },
  { name: "Dentist cleaning", every: 6, unit: "month", area: "me" },
];

// A first due date for a picked item: a week out, so nothing starts out late. People can change it.
export const firstDue = (today = new Date()) => addInterval(isoDay(today), 1, "week");

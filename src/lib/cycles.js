// Cycles in Health: anything that comes back on a rhythm (a period, migraines,
// allergy flares). Pure date math, shared by the app and the morning reminders.
//
// A Cycle record: { name, kind: "period" | "other", usual_days, remind: "off" | "0" | "1" | "2",
//   show_calendar, ovulation, ov_remind: "off" | "start", starts: ["YYYY-MM-DD"], ov_tests: ["YYYY-MM-DD"] }

const DAY = 86400000;
const toD = (s) => new Date(`${s}T12:00:00`);
export const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const addDays = (s, n) => isoDay(new Date(toD(s).getTime() + n * DAY));
export const daysBetween = (a, b) => Math.round((toD(b) - toD(a)) / DAY);

export const startsOf = (c) => [...new Set((c?.starts || []).filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s)))].sort();

// The rhythm: Guía's own average once there are 2+ gaps, else the number you typed.
export function lengthOf(c) {
  const s = startsOf(c);
  const gaps = [];
  for (let i = 1; i < s.length; i++) { const g = daysBetween(s[i - 1], s[i]); if (g >= 10 && g <= 120) gaps.push(g); }
  const recent = gaps.slice(-6);
  const typed = Number(c?.usual_days) || 0;
  if (recent.length >= 2 && !c?.use_typed) {
    const avg = recent.reduce((a, b) => a + b, 0) / recent.length;
    const sd = Math.sqrt(recent.reduce((a, b) => a + (b - avg) ** 2, 0) / recent.length);
    return { days: Math.round(avg), learned: true, n: recent.length + 1, spread: Math.min(5, Math.max(2, Math.round(sd))) };
  }
  if (typed >= 5 && typed <= 365) return { days: typed, learned: false, n: s.length, spread: 2 };
  if (recent.length === 1) return { days: recent[0], learned: true, n: 2, spread: 3 };
  return null;
}

// How long each time lasts: Guía's average of logged ends (2+), else the number you typed.
export function durationOf(c) {
  const ends = c?.ends || {};
  const ds = startsOf(c).filter((s) => ends[s] && ends[s] >= s).map((s) => daysBetween(s, ends[s]) + 1).filter((d) => d >= 1 && d <= 30).slice(-6);
  const typed = Number(c?.usual_length) || 0;
  if (ds.length >= 2) return { days: Math.round(ds.reduce((a, b) => a + b, 0) / ds.length), learned: true, n: ds.length };
  if (typed >= 1 && typed <= 30) return { days: typed, learned: false, n: ds.length };
  if (ds.length === 1) return { days: ds[0], learned: true, n: 1 };
  return null;
}

// The end of one time it happened: logged, or assumed from the usual length.
export function endOf(c, start) {
  const e = (c?.ends || {})[start];
  if (e) return { end: e, assumed: false };
  const d = durationOf(c);
  return d ? { end: addDays(start, d.days - 1), assumed: true } : null;
}

// Where things stand today: day of cycle, next start (a range), estimated ovulation.
export function cycleNow(c, today = isoDay(new Date())) {
  const s = startsOf(c).filter((x) => x <= today);
  const last = s[s.length - 1] || null;
  const len = lengthOf(c);
  const dur = durationOf(c);
  const out = { last, len, dur, day: last ? daysBetween(last, today) + 1 : null, next: null, from: null, to: null, ov: null, ovFrom: null, ovTo: null, ovTested: false, late: false, active: false, needsEnd: false, lastEnd: null, lastEndAssumed: false };
  if (last) {
    // Is it happening now? Logged end, else the usual length; a period with
    // neither is "now" for its first week, then asks when it ended.
    const logged = (c.ends || {})[last];
    if (logged) { out.active = today <= logged; out.lastEnd = logged; }
    else if (dur) { out.active = out.day <= dur.days; out.lastEnd = addDays(last, dur.days - 1); out.lastEndAssumed = true; }
    else if (c.kind === "period") { out.active = out.day <= 7; out.needsEnd = !out.active; }
  }
  if (!last || !len) return out;
  // Step forward whole cycles if the expected start has passed with nothing logged for a long time.
  let next = addDays(last, len.days);
  out.late = today > addDays(next, len.spread);
  while (out.late && daysBetween(next, today) > len.days) next = addDays(next, len.days);
  out.next = next; out.from = addDays(next, -len.spread); out.to = addDays(next, len.spread);
  if (c.kind === "period" && c.ovulation) {
    const tested = (c.ov_tests || []).filter((x) => x > last).sort()[0];
    out.ov = tested || addDays(next, -14);
    out.ovTested = !!tested;
    out.ovFrom = addDays(out.ov, -5); out.ovTo = out.ov;
  }
  return out;
}

// Calendar shading: { "YYYY-MM-DD": [{ kind: "expected" | "fertile" | "ovulation" | "logged", name }] }
export function cycleDays(cycles, from, to, today = isoDay(new Date())) {
  const out = {};
  const put = (d, x) => { if (d >= from && d <= to) (out[d] = out[d] || []).push(x); };
  for (const c of cycles || []) {
    if (!c.show_calendar) continue;
    const today2 = today;
    for (const s of startsOf(c)) {
      const e = endOf(c, s);
      const end = e ? (e.end > today2 && !(c.ends || {})[s] ? today2 : e.end) : s;
      for (let d = s; d <= end; d = addDays(d, 1)) put(d, { kind: "logged", name: c.name, first: d === s });
    }
    const n = cycleNow(c, today);
    if (!n.next) continue;
    const len = n.len.days;
    // This cycle and the next two, so the month view always shows what's coming.
    for (let k = 0; k < 3; k++) {
      const nx = addDays(n.next, k * len);
      for (let d = addDays(nx, -n.len.spread); d <= addDays(nx, n.len.spread); d = addDays(d, 1)) put(d, { kind: "expected", name: c.name });
      if (c.kind === "period" && c.ovulation) {
        const ov = k === 0 ? n.ov : addDays(nx, -14);
        for (let d = addDays(ov, -5); d < ov; d = addDays(d, 1)) put(d, { kind: "fertile", name: c.name });
        put(ov, { kind: "ovulation", name: c.name });
      }
    }
  }
  return out;
}

const md = (s) => toD(s).toLocaleDateString("en-US", { month: "short", day: "numeric" });
export const rangeText = (a, b) => (a.slice(0, 7) === b.slice(0, 7) ? `${md(a)}–${toD(b).getDate()}` : `${md(a)} – ${md(b)}`);
export const dayText = md;

// Morning reminders due today for one cycle: [{ title, body, tag }]
export function remindersFor(c, today) {
  const n = cycleNow(c, today);
  const out = [];
  if (!n.next) return out;
  const lead = c.remind === "off" || c.remind == null ? null : Number(c.remind);
  if (lead != null && !n.late && !n.active && today === addDays(n.from, -lead)) {
    out.push({ title: lead === 0 ? `${c.name} may start any day now` : `${c.name} may start in about ${lead} day${lead === 1 ? "" : "s"}`, body: `Expected ${rangeText(n.from, n.to)}. Tap to log when it does.`, tag: `cycle-${c.id}-${n.next}` });
  }
  if (c.kind === "period" && c.ovulation && c.ov_remind === "start" && n.ovFrom === today) {
    out.push({ title: "Fertile window starts today (estimate)", body: `Estimated ovulation ${md(n.ov)}.`, tag: `cycle-ov-${c.id}-${n.ov}` });
  }
  return out;
}

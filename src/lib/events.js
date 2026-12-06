// Calendar events: repeats, a week of days, importing a calendar file (.ics),
// and the family callouts (free time, overlaps).

export const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const fromIso = (s) => { const [y, m, d] = String(s).slice(0, 10).split("-").map(Number); return new Date(y, (m || 1) - 1, d || 1); };
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const weekStart = (d) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); const wd = (x.getDay() + 6) % 7; return addDays(x, -wd); }; // Monday
export const weekDays = (start) => Array.from({ length: 7 }, (_, i) => addDays(start, i));

export const clock = (t) => {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  const ap = h >= 12 ? "PM" : "AM";
  const hh = h % 12 || 12;
  return `${hh}:${String(m || 0).padStart(2, "0")} ${ap}`;
};
const mins = (t) => { if (!t) return null; const [h, m] = t.split(":").map(Number); return h * 60 + (m || 0); };

// Every date an event happens on between from and to (ISO strings, inclusive).
export function occurrences(ev, from, to) {
  if (!ev?.date) return [];
  const out = [];
  const start = fromIso(ev.date);
  const end = fromIso(to);
  const first = fromIso(from);
  const until = ev.until ? fromIso(ev.until) : null;
  if (!ev.repeat || ev.repeat === "none") {
    if (ev.date >= from && ev.date <= to) out.push(ev.date);
    return out;
  }
  const skip = new Set(ev.skip || []);
  let d = new Date(start);
  for (let i = 0; i < 800 && d <= end; i++) {
    if (until && d > until) break;
    const s = iso(d);
    if (d >= first && !skip.has(s)) out.push(s);
    if (ev.repeat === "weekly") d = addDays(d, 7);
    else if (ev.repeat === "daily") d = addDays(d, 1);
    else if (ev.repeat === "monthly") { const n = new Date(start); n.setMonth(start.getMonth() + i + 1); if (n.getDate() !== start.getDate()) n.setDate(0); d = n; }
    else if (ev.repeat === "yearly") { const n = new Date(start); n.setFullYear(start.getFullYear() + i + 1); d = n; }
    else break;
  }
  return out;
}

// ---- Importing a calendar file (.ics from Google, Apple or Outlook) ----
const unfold = (t) => String(t || "").replace(/\r?\n[ \t]/g, "");
const unescape = (v) => String(v || "").replace(/\\n/gi, " ").replace(/\\,/g, ",").replace(/\\;/g, ";").replace(/\\\\/g, "\\").trim();
function parseWhen(prop, val) {
  // val: 20261208, 20261208T100000, 20261208T160000Z
  const m = String(val).match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/);
  if (!m) return null;
  if (!m[4]) return { date: `${m[1]}-${m[2]}-${m[3]}`, time: "" };
  if (m[7]) {
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]));
    return { date: iso(d), time: `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}` };
  }
  return { date: `${m[1]}-${m[2]}-${m[3]}`, time: `${m[4]}:${m[5]}` };
}

// Events from today through `months` ahead (plus repeating ones still going).
export function parseICS(text, months = 3, now = new Date()) {
  const lines = unfold(text).split(/\r?\n/);
  const today = iso(now);
  const horizon = iso(new Date(now.getFullYear(), now.getMonth() + months, now.getDate()));
  const out = [];
  let cur = null;
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") { cur = {}; continue; }
    if (line === "END:VEVENT") {
      if (cur && cur.title && cur.date) {
        const ev = { title: cur.title, date: cur.date, time: cur.time || "", end_time: cur.end_time || "", location: cur.location || "", repeat: cur.repeat || "none", until: cur.until || "" };
        const keep = ev.repeat === "none" ? ev.date >= today && ev.date <= horizon : (!ev.until || ev.until >= today) && ev.date <= horizon;
        if (keep && cur.status !== "CANCELLED") {
          if (ev.repeat !== "none" && ev.date < today) {
            const next = occurrences(ev, today, horizon)[0];
            if (next) out.push({ ...ev, date: next, first_date: ev.date }); // keep the pattern, start from the next one
          } else out.push(ev);
        }
      }
      cur = null; continue;
    }
    if (!cur) continue;
    const i = line.indexOf(":"); if (i < 0) continue;
    const prop = line.slice(0, i).toUpperCase(); const val = line.slice(i + 1);
    const name = prop.split(";")[0];
    if (name === "SUMMARY") cur.title = unescape(val).slice(0, 200);
    else if (name === "LOCATION") cur.location = unescape(val).slice(0, 200);
    else if (name === "STATUS") cur.status = val.trim().toUpperCase();
    else if (name === "DTSTART") { const w = parseWhen(prop, val); if (w) { cur.date = w.date; cur.time = w.time; } }
    else if (name === "DTEND") { const w = parseWhen(prop, val); if (w && w.time) cur.end_time = w.time; }
    else if (name === "RRULE") {
      const f = (val.match(/FREQ=(\w+)/) || [])[1];
      const interval = Number((val.match(/INTERVAL=(\d+)/) || [])[1] || 1);
      cur.repeat = interval === 1 && { DAILY: "daily", WEEKLY: "weekly", MONTHLY: "monthly", YEARLY: "yearly" }[f] || "none";
      const u = (val.match(/UNTIL=(\d{8})/) || [])[1];
      if (u) cur.until = `${u.slice(0, 4)}-${u.slice(4, 6)}-${u.slice(6, 8)}`;
    }
  }
  // Same event listed twice (exported from two calendars): keep one.
  const seen = new Set();
  return out.filter((e) => { const k = `${e.title}|${e.date}|${e.time}`; if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}

// ---- Family callouts ----
// items: [{ date, time, end_time, person }] for one week.
export function familyNotes(items, days, people) {
  const notes = [];
  const todayIso = iso(new Date());
  // Overlap: two different people with timed things at the same time.
  for (const d of days) {
    const ds = iso(d);
    const timed = items.filter((x) => x.date === ds && x.time).map((x) => ({ ...x, s: mins(x.time), e: mins(x.end_time) || mins(x.time) + 60 }));
    let found = null;
    for (let i = 0; i < timed.length && !found; i++) for (let j = i + 1; j < timed.length && !found; j++) {
      const a = timed[i], b = timed[j];
      if (a.person !== b.person && a.s < b.e && b.s < a.e) found = [a, b];
    }
    if (found && ds >= todayIso) {
      const name = (id) => (people.find((p) => p.id === id)?.first || "Someone");
      notes.push({ kind: "overlap", date: ds, text: `${name(found[0].person)} and ${name(found[1].person)} both have plans ${d.toLocaleDateString("en-US", { weekday: "short" })} at ${clock(found[0].time > found[1].time ? found[0].time : found[1].time)}` });
    }
  }
  // Free time: the first upcoming day with nothing, or nothing after 2 PM.
  for (const d of days) {
    const ds = iso(d);
    if (ds < todayIso) continue;
    const that = items.filter((x) => x.date === ds);
    const wk = d.toLocaleDateString("en-US", { weekday: "long" });
    if (!that.length) { notes.unshift({ kind: "free", date: ds, text: `Everyone's free ${ds === todayIso ? "today" : wk}` }); break; }
    const late = that.some((x) => !x.time || (mins(x.end_time) || mins(x.time) + 60) > 14 * 60);
    if (!late && people.length > 1) { notes.unshift({ kind: "free", date: ds, text: `Everyone's free ${ds === todayIso ? "today" : wk} after 2 PM` }); break; }
  }
  return notes;
}

export const PEOPLE_COLORS = ["#A7773F", "#7D8A53", "#A77C81", "#6F7D8C", "#B08A5B", "#8C6F5A", "#5A7D73", "#9A6A8C"];

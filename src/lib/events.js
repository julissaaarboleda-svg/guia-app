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
// ev.repeat: none | daily | weekly | monthly | yearly; ev.every: repeat every N (default 1).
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
  const every = Math.max(1, Number(ev.every) || 1);
  const skip = new Set(ev.skip || []);
  const nth = (k) => {
    if (ev.repeat === "daily") return addDays(start, k * every);
    if (ev.repeat === "weekly") return addDays(start, k * 7 * every);
    if (ev.repeat === "monthly") { const n = new Date(start.getFullYear(), start.getMonth() + k * every, 1); const last = new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate(); n.setDate(Math.min(start.getDate(), last)); return n; }
    if (ev.repeat === "yearly") { const n = new Date(start.getFullYear() + k * every, start.getMonth(), 1); const last = new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate(); n.setDate(Math.min(start.getDate(), last)); return n; }
    return null;
  };
  // Jump close to the window instead of walking from a start years ago.
  let k = 0;
  if (first > start) {
    const days = Math.floor((first - start) / 864e5);
    const per = { daily: 1, weekly: 7, monthly: 28, yearly: 365 }[ev.repeat] * every;
    k = Math.max(0, Math.floor(days / per) - 2);
  }
  if (ev.count) k = Math.min(k, Number(ev.count)); // don't skip past the last one
  for (let i = 0; i < 400; i++, k++) {
    if (ev.count && k >= Number(ev.count)) break;
    const d = nth(k); if (!d) break;
    if (d > end || (until && d > until)) break;
    const ds = iso(d);
    if (d >= first && !skip.has(ds)) out.push(ds);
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

const WD = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

// Events from today through `months` ahead (plus repeating ones still going).
// Returns { events, seen, latest } so an empty result can say why.
export function parseICS(text, months = 3, now = new Date()) {
  const lines = unfold(text).split(/\r?\n/);
  const today = iso(now);
  const horizon = iso(new Date(now.getFullYear(), now.getMonth() + months, now.getDate()));
  const raw = [];
  let cur = null;
  const calName = ((unfold(text).match(/^X-WR-CALNAME:(.*)$/m) || [])[1] || "").trim();
  for (const line of lines) {
    const L = line.trim();
    if (L === "BEGIN:VEVENT") { cur = { skip: [] }; continue; }
    if (L === "END:VEVENT") { if (cur) raw.push(cur); cur = null; continue; }
    if (!cur) continue;
    const i = L.indexOf(":"); if (i < 0) continue;
    const prop = L.slice(0, i).toUpperCase(); const val = L.slice(i + 1);
    const name = prop.split(";")[0];
    if (name === "SUMMARY") cur.title = unescape(val).slice(0, 200);
    else if (name === "CATEGORIES" && /birthday/i.test(val)) cur.bday = true;
    else if (name === "X-APPLE-OMIT-YEAR") cur.omitYear = true;
    else if (name === "LOCATION") cur.location = unescape(val).slice(0, 200);
    else if (name === "STATUS") cur.status = val.trim().toUpperCase();
    else if (name === "RECURRENCE-ID") cur.override = true;
    else if (name === "DTSTART") { const w = parseWhen(prop, val); if (w) { cur.date = w.date; cur.time = w.time; } }
    else if (name === "DTEND") { const w = parseWhen(prop, val); if (w && w.time) cur.end_time = w.time; }
    else if (name === "EXDATE") val.split(",").forEach((v) => { const w = parseWhen(prop, v); if (w) cur.skip.push(w.date); });
    else if (name === "RRULE") {
      const get = (k) => (val.match(new RegExp(`${k}=([^;]+)`)) || [])[1];
      cur.repeat = { DAILY: "daily", WEEKLY: "weekly", MONTHLY: "monthly", YEARLY: "yearly" }[get("FREQ")] || "none";
      cur.every = Number(get("INTERVAL") || 1);
      const u = get("UNTIL"); if (u) cur.until = `${u.slice(0, 4)}-${u.slice(4, 6)}-${u.slice(6, 8)}`;
      if (get("COUNT")) cur.count = Number(get("COUNT"));
      if (cur.repeat === "weekly" && get("BYDAY")) cur.byday = get("BYDAY").split(",").map((d) => WD[d.replace(/^[+-]?\d+/, "")]).filter((d) => d !== undefined);
    }
  }
  let seen = 0, latest = "";
  const out = [];
  for (const c of raw) {
    if (!c.title || !c.date || c.status === "CANCELLED") continue;
    seen++;
    const base = { title: c.title, date: c.date, time: c.time || "", end_time: c.end_time || "", location: c.location || "", repeat: c.repeat || "none", every: c.every || 1, until: c.until || "", count: c.count || 0, skip: c.skip };
    // Birthdays: from a Birthdays calendar, a Birthday category, or the word in the title.
    if (c.bday || (!c.time && looksLikeBirthday(c.title, calName))) {
      base.kind = "birthday"; base.title = birthdayName(c.title); base.repeat = "yearly"; base.every = 1; base.time = ""; base.end_time = "";
      const y = Number(c.date.slice(0, 4));
      if (!c.omitYear && y > 1900 && y < now.getFullYear() - 1 && (c.bday || /birthday/i.test(calName))) base.born_year = y;
    }
    // A weekly event on several days (Mon, Wed, Fri) becomes one per day.
    const variants = base.repeat === "weekly" && c.byday && c.byday.length
      ? c.byday.map((wd) => { const s0 = fromIso(base.date); const shift = (wd - s0.getDay() + 7) % 7; return { ...base, date: iso(addDays(s0, shift)), count: base.count ? Math.ceil(base.count / c.byday.length) : 0 }; })
      : [base];
    for (const ev of variants) {
      if (ev.repeat === "none") {
        if (ev.date > latest) latest = ev.date;
        if (ev.date >= today && ev.date <= horizon) out.push(ev);
        continue;
      }
      const next = occurrences(ev, today, horizon)[0];
      if (!next) { if (ev.date > latest) latest = ev.date; continue; }
      if (next > latest) latest = next;
      // Keep the pattern, starting from the next one (count no longer applies from there).
      out.push({ ...ev, date: next, first_date: ev.date, count: 0, until: ev.until || (ev.count ? iso(fromIso(occurrences({ ...ev, until: "" }, ev.date, "2100-01-01").slice(-1)[0] || ev.date)) : "") });
    }
  }
  const dedupe = new Set();
  const events = out.filter((e) => { const k = `${e.title}|${e.date}|${e.time}`; if (dedupe.has(k)) return false; dedupe.add(k); return true; })
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  return { events, seen, latest };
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

// ---- Birthdays ----
const BDAY_RX = /\b(birthday|bday|b-day|cumplea[nñ]os|cumple)\b/i;
// "Nolberto's Birthday" / "Cumpleaños de Ana" → "Nolberto" / "Ana"
export const birthdayName = (t) => String(t || "")
  .replace(/^(happy\s+)?(birthday|bday|b-day)\s*[:\-–]\s*/i, "")
  .replace(/^(feliz\s+)?cumplea[nñ]os\s+(de\s+)?/i, "").replace(/^cumple\s+(de\s+)?/i, "")
  .replace(/[’']s\s+(birthday|bday|b-day)\b.*$/i, "").replace(/\s+(birthday|bday|b-day)\b.*$/i, "")
  .replace(/[🎂🎉🎈🥳]/gu, "").trim() || String(t || "").trim();
export const looksLikeBirthday = (title, calName = "") => BDAY_RX.test(title) || BDAY_RX.test(calName);
export const turning = (ev, onDate) => (ev.born_year ? Number(String(onDate).slice(0, 4)) - Number(ev.born_year) : null);
export const possessive = (n) => (/s$/i.test(n) ? `${n}’` : `${n}’s`);

export const PEOPLE_COLORS = ["#A7773F", "#7D8A53", "#A77C81", "#6F7D8C", "#B08A5B", "#8C6F5A", "#5A7D73", "#9A6A8C"];

// Reports for the doctor export: one section per routine, for a week, a month or a year.
import { isScheduled, completeOn, dayKey } from "@/lib/routines";
import { entryDay, levelLabel, usualTime, medLabel, formOf, doseText } from "@/lib/health";
import { tookText, totalAmount, genericOf } from "@/lib/feel";

const noon = (k) => new Date(`${k}T12:00:00`);
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// The period: "week" (Mon–Sun), "month" or "year", stepped back by offset.
export function periodRange(kind, offset = 0, today = new Date()) {
  const t = new Date(today); t.setHours(12, 0, 0, 0);
  let from, to, label;
  if (kind === "week") {
    from = addDays(t, -((t.getDay() + 6) % 7) - 7 * offset); to = addDays(from, 6);
    label = `${MONTHS[from.getMonth()]} ${from.getDate()} – ${from.getMonth() === to.getMonth() ? "" : `${MONTHS[to.getMonth()]} `}${to.getDate()}, ${to.getFullYear()}`;
  } else if (kind === "year") {
    from = new Date(t.getFullYear() - offset, 0, 1, 12); to = new Date(t.getFullYear() - offset, 11, 31, 12);
    label = String(from.getFullYear());
  } else {
    from = new Date(t.getFullYear(), t.getMonth() - offset, 1, 12); to = new Date(from.getFullYear(), from.getMonth() + 1, 0, 12);
    label = from.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  }
  const end = to > t ? t : to; // never count days that haven't happened
  return { kind, from, to, end, label, fromKey: dayKey(from), toKey: dayKey(to), endKey: dayKey(end), isFuture: from > t };
}
// A custom range: any two dates.
export function customRange(fromKey, toKey, today = new Date()) {
  const t = new Date(today); t.setHours(12, 0, 0, 0);
  let [a, b] = [fromKey, toKey].sort();
  const from = noon(a), to = noon(b);
  const end = to > t ? t : to;
  const fmt = (d, y) => `${MONTHS[d.getMonth()]} ${d.getDate()}${y ? `, ${d.getFullYear()}` : ""}`;
  const label = `${fmt(from, from.getFullYear() !== to.getFullYear())} – ${fmt(to, true)}`;
  return { kind: "custom", from, to, end, label, fromKey: a, toKey: b, endKey: dayKey(end), isFuture: from > t, long: daysIn(a, b).length > 62 };
}
export const prevRange = (p) => p.kind === "custom"
  ? (() => { const n = daysIn(p.fromKey, p.toKey).length; const to = addDays(p.from, -1); return customRange(dayKey(addDays(to, -(n - 1))), dayKey(to)); })()
  : periodRange(p.kind, 0, p.kind === "week" ? addDays(p.from, -1) : p.kind === "year" ? new Date(p.from.getFullYear() - 1, 11, 31, 12) : addDays(p.from, -1));

const monthly = (p) => p.kind === "year" || (p.kind === "custom" && p.long);
const daysIn = (fromKey, endKey) => { const out = []; for (let d = noon(fromKey); dayKey(d) <= endKey; d = addDays(d, 1)) out.push(dayKey(d)); return out; };

// Buckets for the chart: days for a week or month, months for a year.
function buckets(p) {
  if (p.kind === "custom" && p.long) {
    const out = []; let d = new Date(p.from.getFullYear(), p.from.getMonth(), 1, 12);
    while (d <= p.to) { const y = d.getFullYear(), m = d.getMonth(); out.push({ label: MONTHS[m][0], match: (k) => Number(k.slice(0, 4)) === y && Number(k.slice(5, 7)) === m + 1 }); d = new Date(y, m + 1, 1, 12); }
    return out;
  }
  if (p.kind === "year") return MONTHS.map((m, i) => ({ label: m[0], match: (k) => Number(k.slice(5, 7)) === i + 1 && k.startsWith(String(p.from.getFullYear())) }));
  return daysIn(p.fromKey, p.toKey).map((k) => ({ label: p.kind === "week" ? "MTWTFSS"[(noon(k).getDay() + 6) % 7] : String(Number(k.slice(8))), match: (x) => x === k }));
}

export function buildReport(r, p) {
  const created = r.created_date ? dayKey(new Date(r.created_date)) : p.fromKey;
  const start = created > p.fromKey ? created : p.fromKey;
  const es = (r.entries || []).filter((e) => { const k = entryDay(e); return k >= p.fromKey && k <= p.toKey; }).sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const scale = r.checkin?.scale || "level";
  const unit = r.med?.dose_unit || formOf(r.med?.form)?.unit || "";
  const weeks = Math.max(1, (daysIn(p.fromKey, p.endKey).length) / 7);
  const rep = { id: r.id, name: r.name, med: medLabel(r.med), kind: r.as_needed ? "as_needed" : "scheduled", tiles: [], bars: [], patterns: [], rows: [], color: r.color };

  if (r.as_needed) {
    const doses = es.reduce((n, e) => n + (Number(e.dose) || 0), 0);
    rep.tiles = [[String(es.length), es.length === 1 ? "time used" : "times used"]];
    if (doses) rep.tiles.push([String(+doses.toFixed(1)), `${doses === 1 ? doseText(1, unit || "doses").replace(/^1 /, "") : unit || "doses"} total`]);
    rep.tiles.push([monthly(p) ? (es.length / Math.max(1, (weeks * 7) / 30.4)).toFixed(1) : (es.length / weeks).toFixed(1), monthly(p) ? "per month" : "per week"]);
    rep.bars = buckets(p).map((b) => ({ label: b.label, value: es.filter((e) => b.match(entryDay(e))).length }));
    rep.barsLabel = monthly(p) ? "Uses per month" : "Uses per day";
    const pp = prevRange(p);
    const before = (r.entries || []).filter((e) => { const k = entryDay(e); return k >= pp.fromKey && k <= pp.toKey; }).length;
    if (before || es.length) {
      const d = es.length - before;
      rep.compare = { text: d === 0 ? "Same as before" : `${d > 0 ? "↑" : "↓"} ${Math.abs(d)} ${Math.abs(d) === 1 ? "use" : "uses"} ${d > 0 ? "more" : "fewer"}`, worse: d > 0, vs: pp.label };
    }
  } else {
    // Today only counts once it's done, so an unchecked today isn't a miss yet.
    const sched = start <= p.endKey ? daysIn(start, p.endKey).filter((k) => isScheduled(r, noon(k)) && (k !== dayKey() || completeOn(r, k))) : [];
    const taken = sched.filter((k) => completeOn(r, k));
    const missed = sched.filter((k) => !completeOn(r, k) && k !== dayKey());
    let run = 0, best = 0; sched.forEach((k) => { run = completeOn(r, k) ? run + 1 : 0; best = Math.max(best, run); });
    const pct = sched.length ? Math.round((taken.length / sched.length) * 100) : 0;
    rep.tiles = [[`${taken.length} of ${sched.length}`, r.med ? "days taken" : "days done"], [`${pct}%`, "on track"], [String(best), "best streak"]];
    rep.bars = buckets(p).map((b) => {
      const inB = sched.filter((k) => b.match(k));
      return { label: b.label, value: inB.filter((k) => completeOn(r, k)).length, max: inB.length, off: !inB.length };
    });
    rep.barsLabel = monthly(p) ? "Days taken each month" : "Taken (filled) and missed (light)";
    rep.binary = !monthly(p);
    if (missed.length) rep.patterns.push(["Missed", missed.length > 8 ? `${missed.length} days` : missed.map((k) => `${MONTHS[noon(k).getMonth()]} ${noon(k).getDate()}`).join(", ")]);
    const pp = prevRange(p);
    const ps = r.created_date && dayKey(new Date(r.created_date)) > pp.fromKey ? dayKey(new Date(r.created_date)) : pp.fromKey;
    const psched = ps <= pp.endKey ? daysIn(ps, pp.endKey).filter((k) => isScheduled(r, noon(k))) : [];
    if (psched.length && sched.length) {
      const ppct = Math.round((psched.filter((k) => completeOn(r, k)).length / psched.length) * 100);
      const d = pct - ppct;
      rep.compare = { text: d === 0 ? "Same as before" : `${d > 0 ? "↑" : "↓"} ${Math.abs(d)} points`, worse: d < 0, vs: pp.label };
    }
    rep.empty = !sched.length;
  }

  const lv = es.filter((e) => e.level != null);
  if (lv.length) {
    const c = {}; lv.forEach((e) => { const l = levelLabel(scale, e.level); c[l] = (c[l] || 0) + 1; });
    rep.patterns.push([r.as_needed ? "How it felt" : "Check-ins", Object.entries(c).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(" · ")]);
  }
  const count = (f) => { const m = {}; es.forEach((e) => (e[f] || []).forEach((t) => { m[t] = (m[t] || 0) + 1; })); return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 4); };
  const tr = count("triggers"); if (tr.length) rep.patterns.push([r.as_needed ? "Top triggers" : "Affected by", tr.map(([k, v]) => `${k} ${v}`).join(" · ")]);
  const sy = count("symptoms"); if (sy.length) rep.patterns.push(["Symptoms", sy.map(([k, v]) => `${k} ${v}`).join(" · ")]);
  const ut = usualTime(es); if (ut) rep.patterns.push(["Most often", ut]);
  if (rep.compare) rep.patterns.push([`vs. ${rep.compare.vs}`, rep.compare.text, rep.compare.worse]);

  rep.rows = es.map((e) => {
    const d = new Date(e.at);
    return {
      when: `${MONTHS[d.getMonth()]} ${d.getDate()}`, time: d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }),
      level: e.level != null ? levelLabel(scale, e.level) : "", levelValue: e.level, scale,
      detail: [(e.symptoms || []).join(", "), (e.triggers || []).join(", ").toLowerCase(), e.wx].filter(Boolean).join(" · "),
      note: e.note || "", dose: e.dose ? doseText(e.dose, unit) : "",
      at: e.at, symptoms: e.symptoms || [], triggers: e.triggers || [], wx: e.wx || "", from_feel: e.from_feel || null,
    };
  });
  return rep;
}

// Plain text, for sharing where a PDF won't do.
export function reportText(reps, p, who) {
  const out = [`Health summary · ${p.label}${who ? ` · ${who}` : ""}`, ""];
  reps.forEach((r) => {
    out.push(`${r.name}${r.med ? ` (${r.med})` : ""}`);
    out.push(`  ${r.tiles.map(([a, b]) => `${a} ${b}`).join(" · ")}`);
    r.patterns.forEach(([k, v]) => out.push(`  ${k}: ${v}`));
    r.rows.forEach((x) => out.push(`  - ${x.when} ${x.time}${x.dose ? ` · ${x.dose}` : ""}${x.level ? ` · ${x.level}` : ""}${x.detail ? ` · ${x.detail}` : ""}${x.note ? ` · “${x.note}”` : ""}`));
    out.push("");
  });
  return out.join("\n").trim();
}

// ---- "Everything": one report across how you felt and the medicines picked ----------------
// sections: { feel, symptoms, daily, asNeeded, details, log, notes, weather }
export function buildEverything({ routines, logs = [], p, sections }) {
  const inP = (k) => k >= p.fromKey && k <= p.toKey;
  const dayOf = (l) => l.day || dayKey(new Date(l.at));
  const fl = logs.filter((l) => inP(dayOf(l))).sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const reps = routines.map((r) => buildReport(r, p));
  const out = { p, reps, sections };

  // How I felt
  const lv = fl.filter((l) => l.level != null);
  if (lv.length) {
    const byDay = {}; lv.forEach((l) => { (byDay[dayOf(l)] = byDay[dayOf(l)] || []).push(Number(l.level)); });
    const avgs = Object.values(byDay).map((v) => v.reduce((a, b) => a + b, 0) / v.length);
    const bars = buckets(p).map((b) => {
      const v = Object.entries(byDay).filter(([k]) => b.match(k)).flatMap(([, x]) => x);
      return { label: b.label, value: v.length ? v.reduce((a, c) => a + c, 0) / v.length : 0 };
    });
    out.feel = {
      logs: fl.length, avg: (lv.reduce((a, l) => a + Number(l.level), 0) / lv.length).toFixed(1),
      good: avgs.filter((v) => v >= 4).length, rough: avgs.filter((v) => v <= 2).length, bars,
      barsLabel: monthly(p) ? "Average each month" : "Average each day · gaps are days not logged",
    };
  }

  // Symptoms and triggers, from feel logs and the picked medicines' logs
  const sym = {}, trg = {};
  fl.forEach((l) => (l.tags || []).forEach((t) => { sym[t] = (sym[t] || 0) + 1; }));
  const fids = new Set(fl.map((l) => l.id));
  routines.forEach((r) => (r.entries || []).filter((e) => inP(entryDay(e))).forEach((e) => {
    if (!(e.from_feel && fids.has(e.from_feel))) (e.symptoms || []).forEach((t) => { sym[t] = (sym[t] || 0) + 1; }); // check-in tags are already counted
    (e.triggers || []).forEach((t) => { trg[t] = (trg[t] || 0) + 1; });
  }));
  const top = (m) => Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 8);
  out.symptoms = top(sym); out.triggers = top(trg);

  // Daily routines: days taken
  out.daily = reps.filter((r) => r.kind === "scheduled" && !r.empty).map((r) => {
    const [a] = r.tiles; const [taken, sched] = String(a[0]).split(" of ").map(Number);
    return { name: r.name, med: r.med, taken, sched, pct: sched ? Math.round((taken / sched) * 100) : 0 };
  });

  // As needed: picked as-needed routines, plus anything taken from a feel log that isn't in a routine
  const nameOf = (r) => (r.med?.generic && r.med.generic.toLowerCase() !== r.name.toLowerCase() ? `${r.name} (${r.med.generic.toLowerCase()})` : r.name);
  out.asNeeded = routines.filter((r) => r.as_needed).map((r) => {
    const rp = reps.find((x) => x.id === r.id);
    const doses = (r.entries || []).filter((e) => inP(entryDay(e))).reduce((n, e) => n + (Number(e.dose) || 0), 0);
    const amt = r.med?.strength ? totalAmount(`${r.med.strength} ${r.med.strength_unit || ""}`, doses) : "";
    return { name: nameOf(r), sub: [...rp.tiles.slice(0, 2).map(([v, l]) => `${v} ${l}`), amt ? `${amt} total` : ""].filter(Boolean).join(" · "), compare: rp.compare?.text || "", worse: !!rp.compare?.worse };
  });
  const otc = {};
  fl.forEach((l) => (l.took || []).filter((t) => !t.routine_id).forEach((t) => {
    const g = genericOf(t);
    const gen = g && g.toLowerCase() !== String(t.name).toLowerCase() && !g.includes(",") ? ` (${g.toLowerCase()})` : "";
    const k = `${t.name}${gen}${t.strength ? ` ${t.strength}` : ""}`;
    const o = (otc[k] = otc[k] || { name: k, times: 0, count: 0, unit: t.unit || "", strength: t.strength || "" });
    o.times += 1; o.count += Number(t.count) || 0;
  }));
  Object.values(otc).sort((a, b) => b.times - a.times).forEach((o) => out.asNeeded.push({
    name: o.name, sub: `${o.times} ${o.times === 1 ? "time" : "times"}${o.count ? ` · ${o.count} ${o.unit}` : ""}${totalAmount(o.strength, o.count) ? ` · ${totalAmount(o.strength, o.count)} total` : ""}`, compare: "", worse: false,
  }));

  // Every log, newest first
  const T = (iso) => { const d = new Date(iso); return { when: `${MONTHS[d.getMonth()]} ${d.getDate()}`, time: d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) }; };
  const rows = [];
  fl.forEach((l) => rows.push({
    at: l.at, ...T(l.at), kind: "feel",
    title: l.level != null ? `Felt ${["", "rough", "low", "okay", "good", "great"][l.level] || ""}` : (l.took || []).length ? l.took.map(tookText).join(", ") : "Check-in",
    detail: [(l.tags || []).join(", "), l.level != null ? (l.took || []).map(tookText).join(", ") : ""].filter(Boolean).join(" · "),
    note: l.note || "", wx: "",
  }));
  const feelIds = new Set(fl.map((l) => l.id));
  // A dose logged from a check-in shows once, on the check-in row.
  reps.forEach((r) => r.rows.filter((x) => !(x.from_feel && feelIds.has(x.from_feel))).forEach((x) => rows.push({
    at: x.at, when: x.when, time: x.time, kind: "med", title: `${r.name}${x.dose ? ` ${x.dose}` : ""}`, level: x.level, levelValue: x.levelValue, scale: x.scale,
    detail: [x.symptoms.join(", "), x.triggers.join(", ").toLowerCase()].filter(Boolean).join(" · "), note: x.note, wx: x.wx,
  })));
  out.log = rows.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  return out;
}

const SECTION_NAMES = { cycles: "Cycles", feel: "How I felt", symptoms: "Symptoms & triggers", daily: "Daily routines", asNeeded: "As-needed medicines", details: "Medicine details", log: "Every log" };
export const sectionName = (k) => SECTION_NAMES[k] || k;

// Plain text of the whole report.
export function everythingText(rep, who) {
  const s = rep.sections; const out = [`Health summary · ${rep.p.label}${who ? ` · ${who}` : ""}`, ""];
  if (s.feel && rep.feel) out.push("HOW I FELT", `  Average ${rep.feel.avg} of 5 · ${rep.feel.good} good days · ${rep.feel.rough} rough days · ${rep.feel.logs} check-ins`, "");
  if (s.symptoms && (rep.symptoms.length || rep.triggers.length)) {
    out.push("SYMPTOMS & TRIGGERS");
    if (rep.symptoms.length) out.push(`  Symptoms: ${rep.symptoms.map(([k, v]) => `${k} ${v}`).join(", ")}`);
    if (rep.triggers.length) out.push(`  Triggers: ${rep.triggers.map(([k, v]) => `${k} ${v}`).join(", ")}`);
    out.push("");
  }
  if (s.daily && rep.daily.length) { out.push("DAILY ROUTINES"); rep.daily.forEach((d) => out.push(`  ${d.name}${d.med ? ` (${d.med})` : ""}: ${d.taken} of ${d.sched} days (${d.pct}%)`)); out.push(""); }
  if (s.asNeeded && rep.asNeeded.length) { out.push("AS-NEEDED MEDICINES"); rep.asNeeded.forEach((a) => out.push(`  ${a.name}: ${a.sub}${a.compare ? ` · ${a.compare} vs before` : ""}`)); out.push(""); }
  if (s.details) rep.reps.forEach((r) => { if (!r.patterns.length) return; out.push(r.name.toUpperCase()); r.patterns.forEach(([k, v]) => out.push(`  ${k}: ${v}`)); out.push(""); });
  if (s.log && rep.log.length) {
    out.push("EVERY LOG");
    rep.log.forEach((x) => out.push(`  - ${x.when} ${x.time} · ${x.title}${x.level ? ` · ${x.level}` : ""}${x.detail ? ` · ${x.detail}` : ""}${s.weather && x.wx ? ` · ${x.wx}` : ""}${s.notes && x.note ? ` · “${x.note}”` : ""}`));
  }
  return out.join("\n").trim();
}

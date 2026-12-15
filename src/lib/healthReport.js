// Reports for the doctor export: one section per routine, for a week, a month or a year.
import { isScheduled, completeOn, dayKey } from "@/lib/routines";
import { entryDay, levelLabel, usualTime, medLabel, formOf, doseText } from "@/lib/health";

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
export const prevRange = (p) => periodRange(p.kind, 0, p.kind === "week" ? addDays(p.from, -1) : p.kind === "year" ? new Date(p.from.getFullYear() - 1, 11, 31, 12) : addDays(p.from, -1));

const daysIn = (fromKey, endKey) => { const out = []; for (let d = noon(fromKey); dayKey(d) <= endKey; d = addDays(d, 1)) out.push(dayKey(d)); return out; };

// Buckets for the chart: days for a week or month, months for a year.
function buckets(p) {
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
    if (doses) rep.tiles.push([String(+doses.toFixed(1)), `${unit || "doses"} total`]);
    rep.tiles.push([p.kind === "year" ? (es.length / Math.max(1, (weeks * 7) / 30.4)).toFixed(1) : (es.length / weeks).toFixed(1), p.kind === "year" ? "per month" : "per week"]);
    rep.bars = buckets(p).map((b) => ({ label: b.label, value: es.filter((e) => b.match(entryDay(e))).length }));
    rep.barsLabel = p.kind === "year" ? "Uses per month" : "Uses per day";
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
    rep.barsLabel = p.kind === "year" ? "Days taken each month" : "Taken (filled) and missed (light)";
    rep.binary = p.kind !== "year";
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

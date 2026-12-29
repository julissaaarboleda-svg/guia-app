import { useEffect, useMemo, useState } from "react";
import { X, ChevronLeft, ChevronRight, FileText } from "lucide-react";
import jsPDF from "jspdf";
import { Sheet } from "@/components/routines/UpkeepSheet";
import { levelTone } from "@/lib/health";
import { colorOf } from "@/lib/routines";
import { periodRange, customRange, buildEverything, everythingText, sectionName } from "@/lib/healthReport";
import { feelColor } from "@/lib/feel";
import { dayKey } from "@/lib/routines";
import { startsOf, lengthOf, durationOf, cycleNow, rangeText, dayText } from "@/lib/cycles";
import { saveFile } from "@/lib/saveFile";

const label = "text-[10.5px] font-semibold tracking-[0.14em] uppercase text-muted-foreground";
const colorFor = (r) => colorOf(r);

// One routine's section, on screen.
function Section({ rep, showRows = true }) {
  const c = colorFor(rep);
  const max = Math.max(1, ...rep.bars.map((b) => (rep.binary ? 1 : b.value)));
  return (
    <div className="bg-white border border-border rounded-2xl p-3.5 space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="font-heading text-[16px] text-foreground">{rep.name}</p>
        <span className="text-[11px] text-muted-foreground text-right">{[rep.med, rep.kind === "as_needed" ? "as needed" : ""].filter(Boolean).join(" · ")}</span>
      </div>
      {rep.empty ? <p className="text-[12.5px] text-muted-foreground">Not scheduled in this period.</p> : (
        <>
          <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${rep.tiles.length}, minmax(0,1fr))` }}>
            {rep.tiles.map(([v, l]) => (
              <div key={l} className="rounded-xl border border-border bg-[#FDFCFA] px-2.5 py-2">
                <p className="font-heading text-[18px] leading-none text-foreground">{v}</p>
                <p className="text-[10.5px] text-muted-foreground mt-1">{l}</p>
              </div>
            ))}
          </div>
          <div>
            <div className="flex items-end gap-[2px] h-10">
              {rep.bars.map((b, i) => (
                <div key={i} className="flex-1 rounded-[2px]" title={`${b.label}: ${b.value}`}
                  style={{ height: rep.binary ? (b.off ? 3 : b.value ? 40 : 12) : Math.max(3, (b.value / max) * 40), background: rep.binary ? (b.off ? "#F1ECE4" : b.value ? c : "#E8DFD2") : b.value ? c : "#EEE6DA" }} />
              ))}
            </div>
            {rep.bars.length <= 12 && <div className="flex gap-[2px] mt-1">{rep.bars.map((b, i) => <span key={i} className="flex-1 text-center text-[9.5px] text-muted-foreground">{b.label}</span>)}</div>}
            <p className="text-[10.5px] text-muted-foreground mt-1">{rep.barsLabel}</p>
          </div>
        </>
      )}
      {rep.patterns.length > 0 && (
        <div className="space-y-1">
          <p className={label}>Patterns</p>
          {rep.patterns.map(([k, v, bad]) => (
            <div key={k} className="flex justify-between gap-3 text-[12px]">
              <span className="text-muted-foreground flex-shrink-0">{k}</span>
              <span className={`text-right ${bad ? "text-[#8A3F3A]" : "text-foreground"}`}>{v}</span>
            </div>
          ))}
        </div>
      )}
      {showRows && rep.rows.length > 0 && (
        <div>
          <p className={`${label} mb-1`}>Every log</p>
          {rep.rows.slice(0, 60).map((x, i) => {
            const tone = x.levelValue != null ? levelTone(x.scale, x.levelValue) : null;
            return (
              <div key={i} className="grid grid-cols-[58px_minmax(0,1fr)_auto] gap-2 py-1.5 border-t border-border/60 text-[11.5px]">
                <span className="text-muted-foreground leading-tight">{x.when}<br />{x.time}</span>
                <span className="text-foreground leading-snug">
                  {x.level && <span className="text-[10.5px] px-1.5 py-0.5 rounded-full mr-1" style={{ background: tone.bg, color: tone.fg }}>{x.level}</span>}
                  {x.detail}
                  {x.note && <span className="block italic text-muted-foreground">“{x.note}”</span>}
                </span>
                <span className="text-right text-foreground whitespace-nowrap">{x.dose}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Draw the report on letter-size pages.
function makePdf(R, who) {
  const s = R.sections;
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 50, IW = W - M * 2;
  let y = M;
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const ink = (h) => doc.setTextColor(...hex(h));
  const fill = (h) => doc.setFillColor(...hex(h));
  const header = () => {
    doc.setFont("times", "normal"); doc.setFontSize(20); ink("#3A352F"); doc.text("Health summary", M, y + 4);
    doc.setFont("helvetica", "normal"); doc.setFontSize(10); ink("#6B625B");
    doc.text(`${R.p.label}${who ? ` · ${who}` : ""}`, W - M, y + 4, { align: "right" });
    y += 14; doc.setDrawColor(...hex("#A7773F")); doc.setLineWidth(1); doc.line(M, y, W - M, y); y += 22;
  };
  const room = (h) => { if (y + h > H - M) { doc.addPage(); y = M; header(); } };
  const heading = (t) => { room(40); doc.setFont("helvetica", "bold"); doc.setFontSize(8.5); ink("#8E8A84"); doc.text(t.toUpperCase(), M, y); doc.setFont("helvetica", "normal"); y += 14; };
  const safe = (t) => String(t).replace(/↑\s?/g, "up ").replace(/↓\s?/g, "down ");
  const kv = (k, v, bad) => {
    const lines = doc.splitTextToSize(safe(v), IW - 150); room(13 * lines.length + 2);
    doc.setFontSize(10); ink("#6B625B"); doc.text(String(k), M, y); ink(bad ? "#8A3F3A" : "#3A352F"); doc.text(lines, M + 150, y); y += 13 * lines.length + 2;
  };
  const tiles = (list) => {
    room(52); const tw = (IW - 8 * (list.length - 1)) / list.length;
    list.forEach(([v, l], i) => {
      const x = M + i * (tw + 8);
      doc.setDrawColor(...hex("#E6DDCF")); doc.setLineWidth(0.8); doc.roundedRect(x, y, tw, 40, 5, 5);
      doc.setFont("times", "normal"); doc.setFontSize(16); ink("#3A352F"); doc.text(String(v), x + 9, y + 19);
      doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); ink("#6B625B"); doc.text(String(l), x + 9, y + 32);
    });
    y += 52;
  };
  const bars = (list, max, colorFn, caption) => {
    const n = list.length, gap = 2, bw = (IW - gap * (n - 1)) / n, bh = 34; room(bh + 30);
    list.forEach((b, i) => { const h = b.value ? Math.max(2, (b.value / max) * bh) : 2; fill(b.value ? colorFn(b) : "#EEE6DA"); doc.rect(M + i * (bw + gap), y + bh - h, bw, h, "F"); if (n <= 12) { doc.setFontSize(7.5); ink("#6B625B"); doc.text(b.label, M + i * (bw + gap) + bw / 2, y + bh + 9, { align: "center" }); } });
    y += bh + (n <= 12 ? 20 : 10); doc.setFontSize(8); ink("#8E8A84"); doc.text(caption, M, y); y += 18;
  };

  header();
  if (s.feel && R.feel) {
    heading("How I felt");
    tiles([[R.feel.avg, "average of 5"], [String(R.feel.good), R.feel.good === 1 ? "good day" : "good days"], [String(R.feel.rough), R.feel.rough === 1 ? "rough day" : "rough days"], [String(R.feel.logs), R.feel.logs === 1 ? "check-in" : "check-ins"]]);
    bars(R.feel.bars, 5, (b) => feelColor(Math.round(b.value)), R.feel.barsLabel);
  }
  if (s.symptoms && (R.symptoms.length || R.triggers.length)) {
    heading("Symptoms & triggers");
    if (R.symptoms.length) kv("Symptoms", R.symptoms.map(([k, v]) => `${k} ${v}`).join(" · "));
    if (R.triggers.length) kv("Triggers", R.triggers.map(([k, v]) => `${k} ${v}`).join(" · "));
    y += 10;
  }
  if (s.cycles && R.cycles?.length) {
    heading("Cycles");
    R.cycles.forEach((c) => kv(c.name, c.text));
    y += 10;
  }
  if (s.daily && R.daily.length) {
    heading("Daily routines · days taken");
    R.daily.forEach((d) => {
      room(24); doc.setFontSize(10); ink("#3A352F"); doc.text(`${d.name}${d.med ? `  (${d.med})` : ""}`, M, y);
      ink("#6B625B"); doc.text(`${d.taken} of ${d.sched} · ${d.pct}%`, W - M, y, { align: "right" });
      y += 5; fill("#EFE8DF"); doc.rect(M, y, IW, 4, "F"); fill("#8F7E74"); doc.rect(M, y, IW * (d.pct / 100), 4, "F"); y += 16;
    });
    y += 6;
  }
  if (s.asNeeded && R.asNeeded.length) {
    heading("As-needed medicines");
    R.asNeeded.forEach((a) => kv(a.name, `${a.sub}${a.compare ? `   ${a.compare} vs before` : ""}`, a.worse));
    y += 10;
  }
  if (s.details) {
    R.reps.filter((r) => !r.empty).forEach((r) => {
      const c = colorOf(r); room(120);
      doc.setFont("times", "normal"); doc.setFontSize(14); ink(c); doc.text(r.name, M, y);
      doc.setFont("helvetica", "normal"); doc.setFontSize(9); ink("#6B625B");
      doc.text([r.med, r.kind === "as_needed" ? "as needed" : "scheduled"].filter(Boolean).join(" · "), W - M, y, { align: "right" });
      y += 12; tiles(r.tiles);
      const max = Math.max(1, ...r.bars.map((b) => (r.binary ? 1 : b.value)));
      bars(r.bars.map((b) => ({ ...b, value: r.binary ? (b.off ? 0 : b.value ? 1 : 0.25) : b.value })), r.binary ? 1 : max, () => c, r.barsLabel);
      r.patterns.forEach(([k, v, bad]) => kv(k, v, bad));
      y += 12;
    });
  }
  if (s.log && R.log.length) {
    heading("Every log");
    doc.setFontSize(8); ink("#8E8A84"); doc.text("WHEN", M, y); doc.text("DETAILS", M + 90, y);
    y += 5; doc.setDrawColor(...hex("#E6DDCF")); doc.line(M, y, W - M, y); y += 12;
    R.log.forEach((x) => {
      const det = [x.title, x.level, x.detail, s.weather ? x.wx : "", s.notes && x.note ? `“${x.note}”` : ""].filter(Boolean).join(" · ");
      const lines = doc.splitTextToSize(det || "–", IW - 90);
      room(12 * lines.length + 6);
      doc.setFontSize(9); ink("#3A352F"); doc.text(`${x.when}, ${x.time}`, M, y); doc.text(lines, M + 90, y);
      y += 12 * lines.length + 4;
    });
  }
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i); doc.setFontSize(8); ink("#8E8A84");
    doc.text("Made with Guía · not medical advice", M, H - 26); doc.text(`Page ${i} of ${pages}`, W - M, H - 26, { align: "right" });
  }
  return { blob: doc.output("blob"), pages };
}

const SECTIONS = ["feel", "symptoms", "cycles", "daily", "asNeeded", "details", "log"];
const EXTRAS = [["notes", "My notes"], ["weather", "Weather"]];
const DEFAULT_SECTIONS = { feel: true, symptoms: true, cycles: true, daily: true, asNeeded: true, details: true, log: true, notes: false, weather: false };
const PREF = "guia.healthExport";
const readPref = () => { try { return JSON.parse(localStorage.getItem(PREF) || "null"); } catch { return null; } };

function Toggle({ on, onChange, label: l, hint }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="w-full flex items-center gap-3 py-2.5 text-left">
      <span className="flex-1 min-w-0 text-[13.5px] text-foreground">{l}{hint && <span className="block text-[11px] text-muted-foreground">{hint}</span>}</span>
      <span className={`w-9 h-[22px] rounded-full relative transition-colors flex-shrink-0 ${on ? "bg-[#3A352F]" : "bg-[#DDD5CB]"}`}>
        <span className={`absolute top-[3px] w-4 h-4 rounded-full bg-[#FAF9F6] transition-all ${on ? "left-[17px]" : "left-[3px]"}`} />
      </span>
    </button>
  );
}

const card = "bg-white border border-border rounded-2xl p-3.5";

export default function HealthExport({ routines, logs = [], cycles = [], preselect, onClose, who = "" }) {
  const pref = readPref();
  const defaultIds = routines.filter((r) => r.as_needed || r.med || (r.entries || []).length).map((r) => r.id);
  const [ids, setIds] = useState(() => (preselect ? [preselect] : (pref?.ids?.filter((id) => routines.some((r) => r.id === id)) ?? defaultIds)));
  const [sections, setSections] = useState(() => ({ ...DEFAULT_SECTIONS, ...(pref?.sections || {}) }));
  const [kind, setKind] = useState("month");
  const [offset, setOffset] = useState(0);
  const [custom, setCustom] = useState(() => { const t = new Date(); const f = new Date(); f.setDate(f.getDate() - 29); return { from: dayKey(f), to: dayKey(t) }; });
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  // Remember picks for next time (not when opened from one medicine).
  useEffect(() => { try { localStorage.setItem(PREF, JSON.stringify({ sections, ids: preselect ? pref?.ids ?? ids : ids })); } catch { /* ignore */ } }, [sections, ids]);

  const p = useMemo(() => (kind === "custom" ? customRange(custom.from, custom.to) : periodRange(kind, offset)), [kind, offset, custom]);
  // Daily routines off leaves every daily one out: its chart, its logs, its days taken.
  const picked = useMemo(() => routines.filter((r) => ids.includes(r.id) && (sections.daily || r.as_needed)), [routines, ids, sections.daily]);
  const R = useMemo(() => {
    const rep = buildEverything({ routines: picked, logs, p, sections });
    // Cycles: the starts in this period, the average, and what's next.
    const from = dayKey(p.from), to = dayKey(p.to);
    rep.cycles = cycles.map((c) => {
      const inP = startsOf(c).filter((d) => d >= from && d <= to);
      const len = lengthOf(c); const n = cycleNow(c);
      const dur = durationOf(c); const ends = c.ends || {};
      const bits = [inP.length ? inP.map((d) => (ends[d] && ends[d] > d ? rangeText(d, ends[d]) : dayText(d))).join(", ") : "No starts logged in this period", len ? `${len.learned ? "average" : "usually"} every ${len.days} days` : "", dur ? `lasts about ${dur.days} day${dur.days === 1 ? "" : "s"}` : "", n.next && !n.late ? `next about ${rangeText(n.from, n.to)}` : ""];
      return { name: c.name, text: bits.filter(Boolean).join(" · ") };
    });
    return rep;
  }, [picked, logs, p, sections, cycles]);
  const fileName = `Health summary ${p.label.replace(/[^\w ]+/g, "").replace(/\s+/g, " ").trim()}.pdf`;
  const onCount = SECTIONS.filter((k) => sections[k] && (k !== "cycles" || cycles.length)).length;
  const nothing = !onCount || (!picked.length && !(sections.feel && R.feel) && !(sections.log && R.log.length) && !(sections.symptoms && R.symptoms.length) && !(sections.cycles && R.cycles.length));

  const pdfFile = () => new File([makePdf(R, who).blob], fileName, { type: "application/pdf" });
  const share = async () => {
    setBusy(true);
    try {
      const f = pdfFile();
      if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f], title: "Health summary" });
      else await saveFile(f, fileName, "application/pdf");
    } catch { /* cancelled */ }
    setBusy(false);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(everythingText(R, who)); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* ignore */ }
  };
  const set = (k, v) => setSections((x) => ({ ...x, [k]: v }));
  const meds = routines;

  return (
    <Sheet label="Export" onClose={onClose}>
      {(close) => (
        <div className="pb-2">
          <div className="flex items-start mt-1 mb-3">
            <h2 className="flex-1 font-heading text-[21px] text-foreground">Export for your doctor</h2>
            <button type="button" onClick={close} aria-label="Close" className="p-1 -mr-1 text-muted-foreground"><X className="w-5 h-5" strokeWidth={1.5} /></button>
          </div>
          <div className="grid grid-cols-4 bg-[#EFE8DC] rounded-xl p-1 text-[13px]" role="tablist" aria-label="Period">
            {[["week", "Week"], ["month", "Month"], ["year", "Year"], ["custom", "Custom"]].map(([k, l]) => (
              <button key={k} type="button" role="tab" aria-selected={kind === k} onClick={() => { setKind(k); setOffset(0); }}
                className={`py-1.5 rounded-lg ${kind === k ? "bg-[#3A352F] text-[#FAF9F6]" : "text-muted-foreground"}`}>{l}</button>
            ))}
          </div>
          {kind === "custom" ? (
            <div className="flex items-center gap-2 mt-2.5 mb-1 text-[13px]">
              <label className="flex-1"><span className="block text-[11px] text-muted-foreground mb-1">From</span>
                <input type="date" value={custom.from} max={custom.to} onChange={(e) => e.target.value && setCustom((c) => ({ ...c, from: e.target.value }))} className="w-full rounded-xl border border-border bg-card px-2.5 py-2 text-[16px] md:text-[13px]" /></label>
              <label className="flex-1"><span className="block text-[11px] text-muted-foreground mb-1">To</span>
                <input type="date" value={custom.to} min={custom.from} max={dayKey()} onChange={(e) => e.target.value && setCustom((c) => ({ ...c, to: e.target.value }))} className="w-full rounded-xl border border-border bg-card px-2.5 py-2 text-[16px] md:text-[13px]" /></label>
            </div>
          ) : (
            <div className="flex items-center justify-between mt-2.5 mb-1">
              <button type="button" onClick={() => setOffset((o) => o + 1)} aria-label="Earlier" className="p-1.5 text-muted-foreground"><ChevronLeft className="w-5 h-5" /></button>
              <span className="text-[14px] text-foreground">{p.label}</span>
              <button type="button" onClick={() => setOffset((o) => Math.max(0, o - 1))} disabled={offset === 0} aria-label="Later" className="p-1.5 text-muted-foreground disabled:opacity-30"><ChevronRight className="w-5 h-5" /></button>
            </div>
          )}

          <p className={`${label} mt-4 mb-1.5`}>What to include</p>
          <div className="bg-white border border-border rounded-2xl px-3.5 divide-y divide-border/60">
            {SECTIONS.filter((k) => k !== "cycles" || cycles.length).map((k) => <Toggle key={k} on={!!sections[k]} onChange={(v) => set(k, v)} label={sectionName(k)} hint={k === "details" ? "A chart and patterns for each medicine" : ""} />)}
            {EXTRAS.map(([k, l]) => <Toggle key={k} on={!!sections[k]} onChange={(v) => set(k, v)} label={l} hint={k === "notes" ? "Your notes in the log list" : "Temperature and sky in the log list"} />)}
          </div>

          {meds.length > 0 && (
            <>
              <div className="flex items-center mt-4 mb-1.5">
                <p className={`${label} flex-1`}>Medicines & routines</p>
                <button type="button" onClick={() => setIds(ids.length === meds.length ? [] : meds.map((r) => r.id))} className="text-[12px] text-[#A7773F]">{ids.length === meds.length ? "Clear all" : "Select all"}</button>
              </div>
              <div className="bg-white border border-border rounded-2xl px-3.5 divide-y divide-border/60">
                {meds.map((r) => {
                  const off = !sections.daily && !r.as_needed;
                  const on = ids.includes(r.id) && !off;
                  return (
                    <button key={r.id} type="button" role="checkbox" aria-checked={on} disabled={off} onClick={() => setIds((l) => (ids.includes(r.id) ? l.filter((x) => x !== r.id) : [...l, r.id]))} className={`w-full flex items-center gap-3 py-2.5 text-left ${off ? "opacity-45" : ""}`}>
                      <span className={`w-[18px] h-[18px] rounded-[6px] flex items-center justify-center flex-shrink-0 ${on ? "bg-[#3A352F] text-[#FAF9F6]" : "border border-[#C6B3A2] bg-white"}`}>{on && <span className="text-[11px] leading-none">✓</span>}</span>
                      <span className="flex-1 min-w-0 text-[13.5px] text-foreground truncate">{r.name}</span>
                      <span className="text-[11px] text-muted-foreground">{off ? "daily · off" : r.as_needed ? "as needed" : "daily"}</span>
                    </button>
                  );
                })}
              </div>
              {!sections.daily && meds.some((r) => !r.as_needed) && <p className="text-[11.5px] text-muted-foreground mt-1.5">Daily routines is off, so daily ones are left out of the PDF. Turn it on to include them.</p>}
            </>
          )}

          <div className="flex items-center gap-2.5 bg-[#F3EDE6] rounded-2xl px-3.5 py-3 mt-4">
            <FileText className="w-[18px] h-[18px] text-[#A7773F] flex-shrink-0" strokeWidth={1.6} />
            <span className="flex-1 text-[12.5px] text-foreground">{onCount} section{onCount === 1 ? "" : "s"} · {picked.length} medicine{picked.length === 1 ? "" : "s"}<span className="block text-[11px] text-muted-foreground">{p.label}</span></span>
          </div>

          {/* Preview: the same content as the PDF */}
          <div className="space-y-2.5 mt-3">
            {nothing && <p className="text-[13px] text-muted-foreground">Turn on a section or pick a medicine to see the report.</p>}
            {sections.feel && R.feel && (
              <div className={card}>
                <p className={`${label} mb-2`}>How I felt</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {[[R.feel.avg, "average of 5"], [R.feel.good, R.feel.good === 1 ? "good day" : "good days"], [R.feel.rough, R.feel.rough === 1 ? "rough day" : "rough days"]].map(([v, l]) => (
                    <div key={l} className="rounded-xl border border-border bg-[#FDFCFA] px-2.5 py-2"><p className="font-heading text-[18px] leading-none text-foreground">{v}</p><p className="text-[10.5px] text-muted-foreground mt-1">{l}</p></div>
                  ))}
                </div>
                <div className="flex items-end gap-[2px] h-10 mt-3">{R.feel.bars.map((b, i) => <div key={i} className="flex-1 rounded-[2px]" style={{ height: b.value ? Math.max(3, (b.value / 5) * 40) : 3, background: b.value ? feelColor(Math.round(b.value)) : "#EEE6DA" }} />)}</div>
                <p className="text-[10.5px] text-muted-foreground mt-1">{R.feel.barsLabel}</p>
              </div>
            )}
            {sections.symptoms && (R.symptoms.length > 0 || R.triggers.length > 0) && (
              <div className={card}>
                <p className={`${label} mb-1.5`}>Symptoms & triggers</p>
                {R.symptoms.length > 0 && <div className="flex justify-between gap-3 text-[12px]"><span className="text-muted-foreground">Symptoms</span><span className="text-right">{R.symptoms.map(([k, v]) => `${k} ${v}`).join(" · ")}</span></div>}
                {R.triggers.length > 0 && <div className="flex justify-between gap-3 text-[12px] mt-1"><span className="text-muted-foreground">Triggers</span><span className="text-right">{R.triggers.map(([k, v]) => `${k} ${v}`).join(" · ")}</span></div>}
              </div>
            )}
            {sections.cycles && R.cycles.length > 0 && (
              <div className={card}>
                <p className={`${label} mb-1.5`}>Cycles</p>
                {R.cycles.map((c) => <div key={c.name} className="flex justify-between gap-3 text-[12px] py-0.5"><span className="text-muted-foreground">{c.name}</span><span className="text-right">{c.text}</span></div>)}
              </div>
            )}
            {sections.daily && R.daily.length > 0 && (
              <div className={card}>
                <p className={`${label} mb-1.5`}>Daily routines · days taken</p>
                {R.daily.map((d) => (
                  <div key={d.name} className="py-1.5">
                    <div className="flex text-[12.5px]"><span className="flex-1 min-w-0 truncate">{d.name}</span><span className="text-muted-foreground">{d.taken} of {d.sched}</span></div>
                    <div className="h-[5px] rounded-full bg-[#EFE8DF] mt-1"><div className="h-full rounded-full bg-[#8F7E74]" style={{ width: `${d.pct}%` }} /></div>
                  </div>
                ))}
              </div>
            )}
            {sections.asNeeded && R.asNeeded.length > 0 && (
              <div className={card}>
                <p className={`${label} mb-1.5`}>As needed</p>
                {R.asNeeded.map((a) => (
                  <div key={a.name} className="flex items-baseline gap-2 py-1.5 border-t border-border/50 first:border-t-0 text-[12.5px]">
                    <span className="flex-1 min-w-0">{a.name}<span className="block text-[11px] text-muted-foreground">{a.sub}</span></span>
                    {a.compare && <span className={`text-[11.5px] ${a.worse ? "text-[#8A3F3A]" : "text-muted-foreground"}`}>{a.compare}</span>}
                  </div>
                ))}
              </div>
            )}
            {sections.details && R.reps.map((r) => <Section key={r.id} rep={r} showRows={false} />)}
            {sections.log && R.log.length > 0 && (
              <div className={card}>
                <p className={`${label} mb-1`}>Every log</p>
                {R.log.slice(0, 80).map((x, i) => {
                  const tone = x.levelValue != null ? levelTone(x.scale, x.levelValue) : null;
                  return (
                    <div key={i} className="grid grid-cols-[58px_minmax(0,1fr)] gap-2 py-1.5 border-t border-border/60 text-[11.5px]">
                      <span className="text-muted-foreground leading-tight">{x.when}<br />{x.time}</span>
                      <span className="text-foreground leading-snug">
                        {x.title}
                        {x.level && <span className="text-[10.5px] px-1.5 py-0.5 rounded-full ml-1" style={{ background: tone.bg, color: tone.fg }}>{x.level}</span>}
                        {(x.detail || (sections.weather && x.wx)) && <span className="block text-muted-foreground">{[x.detail, sections.weather ? x.wx : ""].filter(Boolean).join(" · ")}</span>}
                        {sections.notes && x.note && <span className="block italic text-muted-foreground">“{x.note}”</span>}
                      </span>
                    </div>
                  );
                })}
                {R.log.length > 80 && <p className="text-[11px] text-muted-foreground pt-1">+ {R.log.length - 80} more in the PDF</p>}
              </div>
            )}
          </div>

          <div className="flex gap-2 mt-4">
            <button type="button" disabled={nothing || busy} onClick={share} className="flex-1 h-11 rounded-full bg-[#3A352F] text-[#FAF9F6] text-[14px] disabled:opacity-40">{busy ? "Making PDF…" : "Share PDF"}</button>
            <button type="button" disabled={nothing} onClick={copy} className="flex-1 h-11 rounded-full border border-border bg-white text-[14px] text-foreground disabled:opacity-40">{copied ? "Copied" : "Copy as text"}</button>
          </div>
          <p className="text-[11px] text-muted-foreground text-center mt-2">Your picks are remembered for next time.</p>
        </div>
      )}
    </Sheet>
  );
}

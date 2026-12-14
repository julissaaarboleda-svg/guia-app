import { useMemo, useState } from "react";
import { X, ChevronLeft, ChevronRight } from "lucide-react";
import jsPDF from "jspdf";
import { Sheet } from "@/components/routines/UpkeepSheet";
import { levelTone } from "@/lib/health";
import { colorOf } from "@/lib/routines";
import { periodRange, buildReport, reportText } from "@/lib/healthReport";
import { saveFile } from "@/lib/saveFile";

const label = "text-[10.5px] font-semibold tracking-[0.14em] uppercase text-muted-foreground";
const colorFor = (r) => colorOf(r);

// One routine's section, on screen.
function Section({ rep }) {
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
      {rep.rows.length > 0 && (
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

// Draw the same report on letter-size pages.
function makePdf(reps, p, who) {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 50, IW = W - M * 2;
  let y = M;
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const ink = (h) => doc.setTextColor(...hex(h));
  const fill = (h) => doc.setFillColor(...hex(h));
  const header = () => {
    doc.setFont("times", "normal"); doc.setFontSize(20); ink("#2E2A27"); doc.text("Health summary", M, y + 4);
    doc.setFont("helvetica", "normal"); doc.setFontSize(10); ink("#6B625B");
    doc.text(`${p.label}${who ? ` · ${who}` : ""}`, W - M, y + 4, { align: "right" });
    y += 14; doc.setDrawColor(...hex("#A7773F")); doc.setLineWidth(1); doc.line(M, y, W - M, y); y += 20;
  };
  const room = (h) => { if (y + h > H - M) { doc.addPage(); y = M; header(); } };
  header();
  reps.forEach((r) => {
    const c = colorFor(r);
    room(120);
    doc.setFont("times", "normal"); doc.setFontSize(14); ink(c); doc.text(r.name, M, y);
    doc.setFont("helvetica", "normal"); doc.setFontSize(9); ink("#6B625B");
    doc.text([r.med, r.kind === "as_needed" ? "as needed" : "scheduled"].filter(Boolean).join(" · "), W - M, y, { align: "right" });
    y += 12;
    if (r.empty) { doc.setFontSize(10); doc.text("Not scheduled in this period.", M, y + 8); y += 26; return; }
    // tiles
    const tw = (IW - 8 * (r.tiles.length - 1)) / r.tiles.length;
    r.tiles.forEach(([v, l], i) => {
      const x = M + i * (tw + 8);
      doc.setDrawColor(...hex("#E6DDCF")); doc.setLineWidth(0.8); doc.roundedRect(x, y, tw, 40, 5, 5);
      doc.setFont("times", "normal"); doc.setFontSize(16); ink("#2E2A27"); doc.text(v, x + 9, y + 19);
      doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); ink("#6B625B"); doc.text(l, x + 9, y + 32);
    });
    y += 52;
    // bars
    const n = r.bars.length, gap = 2, bw = (IW - gap * (n - 1)) / n, bh = 34;
    const max = Math.max(1, ...r.bars.map((b) => (r.binary ? 1 : b.value)));
    r.bars.forEach((b, i) => {
      const h = r.binary ? (b.off ? 2 : b.value ? bh : 9) : Math.max(2, (b.value / max) * bh);
      fill(r.binary ? (b.off ? "#F1ECE4" : b.value ? c : "#E8DFD2") : b.value ? c : "#EEE6DA");
      doc.rect(M + i * (bw + gap), y + bh - h, bw, h, "F");
      if (n <= 12) { doc.setFontSize(7.5); ink("#6B625B"); doc.text(b.label, M + i * (bw + gap) + bw / 2, y + bh + 9, { align: "center" }); }
    });
    y += bh + (n <= 12 ? 20 : 10);
    doc.setFontSize(8); ink("#8E8A84"); doc.text(r.barsLabel, M, y); y += 14;
    // patterns
    r.patterns.forEach(([k, v, bad]) => {
      room(14);
      doc.setFontSize(9.5); ink("#6B625B"); doc.text(k, M, y);
      ink(bad ? "#8A3F3A" : "#2E2A27"); const lines = doc.splitTextToSize(v, IW - 120); doc.text(lines, M + 120, y);
      y += 13 * lines.length;
    });
    // log table
    if (r.rows.length) {
      y += 6; room(30);
      doc.setFontSize(8); ink("#8E8A84"); doc.text("WHEN", M, y); doc.text("DETAILS", M + 80, y); doc.text("DOSE", W - M, y, { align: "right" });
      y += 5; doc.setDrawColor(...hex("#E6DDCF")); doc.line(M, y, W - M, y); y += 11;
      r.rows.forEach((x) => {
        const det = [x.level, x.detail, x.note ? `“${x.note}”` : ""].filter(Boolean).join(" · ");
        const lines = doc.splitTextToSize(det || "–", IW - 80 - 60);
        room(12 * lines.length + 6);
        doc.setFontSize(9); ink("#2E2A27"); doc.text(`${x.when}, ${x.time}`, M, y);
        doc.text(lines, M + 80, y); doc.text(x.dose || "", W - M, y, { align: "right" });
        y += 12 * lines.length + 4;
      });
    }
    y += 18;
  });
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i); doc.setFontSize(8); ink("#8E8A84");
    doc.text("Made with Guía", M, H - 26); doc.text(`Page ${i} of ${pages}`, W - M, H - 26, { align: "right" });
  }
  return doc.output("blob");
}

export default function HealthExport({ routines, preselect, onClose, who = "" }) {
  const [ids, setIds] = useState(() => (preselect ? [preselect] : routines.filter((r) => r.as_needed || r.med || (r.entries || []).length).map((r) => r.id)));
  const [kind, setKind] = useState("month");
  const [offset, setOffset] = useState(0);
  const [busy, setBusy] = useState(false);
  const p = useMemo(() => periodRange(kind, offset), [kind, offset]);
  const reps = useMemo(() => routines.filter((r) => ids.includes(r.id)).map((r) => buildReport(r, p)), [routines, ids, p]);
  const fileName = `Health summary ${p.label.replace(/[^\w ]+/g, "").replace(/\s+/g, " ").trim()}.pdf`;

  const pdfFile = () => new File([makePdf(reps, p, who)], fileName, { type: "application/pdf" });
  const savePdf = async () => { setBusy(true); try { await saveFile(pdfFile()); } catch { /* ignore */ } setBusy(false); };
  const share = async () => {
    setBusy(true);
    try {
      const f = pdfFile();
      if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f], title: "Health summary" });
      else if (navigator.share) await navigator.share({ title: "Health summary", text: reportText(reps, p, who) });
      else await navigator.clipboard.writeText(reportText(reps, p, who));
    } catch { /* cancelled */ }
    setBusy(false);
  };

  return (
    <Sheet label="Export" onClose={onClose}>
      {(close) => (
        <div className="pb-2">
          <div className="flex items-start mt-1 mb-3">
            <h2 className="flex-1 font-heading text-[21px] text-foreground">Export for your doctor</h2>
            <button type="button" onClick={close} aria-label="Close" className="p-1 -mr-1 text-muted-foreground"><X className="w-5 h-5" strokeWidth={1.5} /></button>
          </div>
          <div className="grid grid-cols-3 bg-[#EFE8DC] rounded-xl p-1 text-[13px]" role="tablist" aria-label="Period">
            {[["week", "Week"], ["month", "Month"], ["year", "Year"]].map(([k, l]) => (
              <button key={k} type="button" role="tab" aria-selected={kind === k} onClick={() => { setKind(k); setOffset(0); }}
                className={`py-1.5 rounded-lg ${kind === k ? "bg-[#FFFDF9] text-foreground shadow-sm" : "text-muted-foreground"}`}>{l}</button>
            ))}
          </div>
          <div className="flex items-center justify-between mt-2.5 mb-3">
            <button type="button" onClick={() => setOffset((o) => o + 1)} aria-label="Earlier" className="p-1.5 text-muted-foreground"><ChevronLeft className="w-5 h-5" /></button>
            <span className="text-[14px] text-foreground">{p.label}</span>
            <button type="button" onClick={() => setOffset((o) => Math.max(0, o - 1))} disabled={offset === 0} aria-label="Later" className="p-1.5 text-muted-foreground disabled:opacity-30"><ChevronRight className="w-5 h-5" /></button>
          </div>
          <div className="flex flex-wrap gap-1.5 mb-3">
            {routines.map((r) => {
              const on = ids.includes(r.id);
              return (
                <button key={r.id} type="button" aria-pressed={on} onClick={() => setIds((l) => (on ? l.filter((x) => x !== r.id) : [...l, r.id]))}
                  className={`px-3 py-1.5 rounded-full text-[12.5px] border ${on ? "bg-[#A7773F] border-[#A7773F] text-white" : "border-border text-foreground"}`}>{on ? "✓ " : ""}{r.name}</button>
              );
            })}
          </div>
          <div className="space-y-2.5">
            {reps.length ? reps.map((r) => <Section key={r.id} rep={r} />) : <p className="text-[13px] text-muted-foreground">Pick at least one.</p>}
          </div>
          <div className="flex gap-2 mt-4">
            <button type="button" disabled={!reps.length || busy} onClick={share} className="flex-1 h-11 rounded-xl border border-border text-[14px] text-foreground disabled:opacity-40">Share</button>
            <button type="button" disabled={!reps.length || busy} onClick={savePdf} className="flex-1 h-11 rounded-xl bg-[#2E2A27] text-[#F7F3EC] text-[14px] disabled:opacity-40">{busy ? "Making PDF…" : "Save PDF"}</button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

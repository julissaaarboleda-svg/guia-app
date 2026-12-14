import { useMemo, useState } from "react";
import { X } from "lucide-react";
import jsPDF from "jspdf";
import { Sheet } from "@/components/routines/UpkeepSheet";
import { summaryText } from "@/lib/health";
import { saveFile } from "@/lib/saveFile";

const label = "text-[10.5px] font-semibold tracking-[0.14em] uppercase text-muted-foreground";
const PERIODS = [[14, "2 weeks"], [30, "30 days"], [90, "3 months"]];

// A clean summary for a doctor's visit: pick what to include and how far back.
export default function HealthExport({ routines, preselect, onClose }) {
  const [ids, setIds] = useState(() => (preselect ? [preselect] : routines.filter((r) => r.as_needed || (r.entries || []).length).map((r) => r.id)));
  const [days, setDays] = useState(30);
  const [busy, setBusy] = useState(false);
  const chosen = routines.filter((r) => ids.includes(r.id));
  const text = useMemo(() => summaryText(chosen, days), [chosen, days]);

  const savePdf = async () => {
    setBusy(true);
    try {
      const doc = new jsPDF({ unit: "pt", format: "letter" });
      const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 54;
      let y = M;
      const lines = text.split("\n");
      lines.forEach((ln, i) => {
        const head = i === 0; const name = !head && ln && !ln.startsWith("  ");
        doc.setFont("helvetica", head || name ? "bold" : "normal");
        doc.setFontSize(head ? 16 : name ? 12.5 : 10.5);
        doc.setTextColor(head ? "#2E2A27" : name ? "#A7773F" : "#2E2A27");
        const wrapped = ln ? doc.splitTextToSize(ln.replace(/^ {2}/, ""), W - M * 2 - (ln.startsWith("  ") ? 12 : 0)) : [""];
        wrapped.forEach((w) => {
          if (y > H - M) { doc.addPage(); y = M; }
          doc.text(w, M + (ln.startsWith("  ") ? 12 : 0), y);
          y += head ? 24 : name ? 18 : 14.5;
        });
        if (head) { doc.setFontSize(9); doc.setTextColor("#8E8A84"); doc.text("From Guía", M, y - 6); y += 8; }
      });
      const blob = doc.output("blob");
      await saveFile(blob, `Health summary ${new Date().toISOString().slice(0, 10)}.pdf`, "application/pdf");
    } catch { /* the preview is still there to copy */ }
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
          <p className={`${label} mb-2`}>Include</p>
          <div className="flex flex-wrap gap-1.5">
            {routines.map((r) => {
              const on = ids.includes(r.id);
              return (
                <button key={r.id} type="button" aria-pressed={on} onClick={() => setIds((l) => (on ? l.filter((x) => x !== r.id) : [...l, r.id]))}
                  className={`px-3 py-1.5 rounded-full text-[12.5px] border ${on ? "bg-[#A7773F] border-[#A7773F] text-white" : "border-border text-foreground"}`}>{on ? "✓ " : ""}{r.name}</button>
              );
            })}
          </div>
          <p className={`${label} mt-4 mb-2`}>Period</p>
          <div className="flex gap-1.5">
            {PERIODS.map(([d, l]) => (
              <button key={d} type="button" onClick={() => setDays(d)}
                className={`px-3 py-1.5 rounded-full text-[12.5px] border ${days === d ? "bg-[#A7773F] border-[#A7773F] text-white" : "border-border text-foreground"}`}>{l}</button>
            ))}
          </div>
          <pre className="mt-4 bg-white border border-border rounded-xl p-3 text-[11.5px] leading-relaxed text-[#5A524C] whitespace-pre-wrap font-body max-h-60 overflow-y-auto">{chosen.length ? text : "Pick at least one."}</pre>
          <div className="flex gap-2 mt-4">
            <button type="button" disabled={!chosen.length} onClick={() => { try { navigator.clipboard.writeText(text); } catch { /* ignore */ } }}
              className="flex-1 h-11 rounded-xl border border-border text-[14px] text-foreground disabled:opacity-40">Copy text</button>
            <button type="button" disabled={!chosen.length || busy} onClick={savePdf}
              className="flex-1 h-11 rounded-xl bg-[#2E2A27] text-[#F7F3EC] text-[14px] disabled:opacity-40">{busy ? "Making PDF…" : "Save PDF"}</button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

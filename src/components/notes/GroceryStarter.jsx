import { useEffect, useState } from "react";
import { X, Check, Repeat } from "lucide-react";
import { AISLES, STARTER } from "@/lib/aisles";

// Common groceries by store section: tap what you need, then add them all.
export default function GroceryStarterSheet({ existing = [], usuals = [], onClose, onAdd }) {
  const [picked, setPicked] = useState([]);
  useEffect(() => {
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);
  const have = new Set(existing.map((t) => String(t).toLowerCase().split(",")[0].trim()));
  const toggle = (text, aisle) => setPicked((p) => (p.some((x) => x.text === text) ? p.filter((x) => x.text !== text) : [...p, { text, aisle }]));

  return (
    <div className="fixed inset-0 z-[70] bg-black/30 flex items-end md:items-center justify-center" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full md:max-w-md bg-background rounded-t-3xl md:rounded-3xl max-h-[88dvh] flex flex-col">
        <div className="flex items-center justify-between px-5 pt-4">
          <h2 className="font-heading text-[20px] text-foreground">Grocery starter</h2>
          <button onClick={onClose} aria-label="Close" className="w-8 h-8 rounded-full flex items-center justify-center text-muted-foreground hover:bg-secondary"><X className="w-4 h-4" /></button>
        </div>
        <p className="px-5 text-[12.5px] text-muted-foreground">Tap what you need. You can add your own items after.</p>
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-3">
          {usuals.length > 0 && (
            <div>
              <p className="text-[10.5px] font-semibold tracking-[0.14em] uppercase mt-4 mb-2 text-[#A7773F] inline-flex items-center gap-1"><Repeat className="w-3 h-3" />Your usuals</p>
              <div className="flex flex-wrap gap-1.5">
                {usuals.slice(0, 20).map((u) => {
                  const on = picked.some((x) => x.text === u.text);
                  return (
                    <button key={u.text} onClick={() => toggle(u.text, u.aisle)}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[13px] border ${on ? "bg-[#E8EBDD] border-[#C9D1B0] text-[#566033]" : "bg-card border-border text-foreground"}`}>
                      {on && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}{u.text}<span className="text-[11px] text-muted-foreground">· {u.n}×</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {AISLES.filter((a) => STARTER[a.id]).map((a) => {
            const options = STARTER[a.id].filter((t) => !have.has(t.toLowerCase()) && !usuals.some((u) => u.text.toLowerCase() === t.toLowerCase()));
            if (!options.length) return null;
            return (
              <div key={a.id}>
                <p className="text-[10.5px] font-semibold tracking-[0.14em] uppercase mt-4 mb-2" style={{ color: a.color }}>{a.label}</p>
                <div className="flex flex-wrap gap-1.5">
                  {options.map((t) => {
                    const on = picked.some((x) => x.text === t);
                    return (
                      <button key={t} onClick={() => toggle(t, a.id)}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[13px] border ${on ? "bg-[#E8EBDD] border-[#C9D1B0] text-[#566033]" : "bg-card border-border text-foreground"}`}>
                        {on && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}{t}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
        <div className="px-5 pt-2 border-t border-border" style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 16px)" }}>
          <button onClick={() => { onAdd(picked); onClose(); }} disabled={!picked.length}
            className="w-full bg-[#A7773F] text-[#F7F3EC] py-3 rounded-full text-sm font-medium disabled:opacity-50">
            {picked.length ? `Add ${picked.length} ${picked.length === 1 ? "item" : "items"}` : "Pick a few items"}
          </button>
        </div>
      </div>
    </div>
  );
}

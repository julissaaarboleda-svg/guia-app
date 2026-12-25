import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X, Trash2, Pencil } from "lucide-react";
import DateInput from "@/components/DateInput";
import { UNITS, everyLabel, longDate, shortDate, markDone, snooze, skip, daysUntil, isoDay } from "@/lib/upkeep";

// A bottom sheet that slides up. Swipe down, tap outside or X to close.
export function Sheet({ label, onClose, children }) {
  const [shown, setShown] = useState(false);
  const [drag, setDrag] = useState(0);
  const startY = useRef(null);
  const close = () => { setShown(false); setTimeout(onClose, 260); };
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true));
    const onKey = (e) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { cancelAnimationFrame(id); window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, []);
  return createPortal(
    <div className="fixed inset-0 z-[85]" role="dialog" aria-modal="true" aria-label={label}>
      <button type="button" aria-label="Close" onClick={close}
        className={`absolute inset-0 bg-[#3A352F]/30 transition-opacity duration-300 ${shown ? "opacity-100" : "opacity-0"}`} />
      <div className="absolute left-0 right-0 bottom-0 max-w-lg mx-auto bg-[#FAF9F6] rounded-t-[22px] border-t border-[#E4DCCF] max-h-[88vh] flex flex-col"
        style={{ transform: shown ? `translateY(${drag}px)` : "translateY(100%)", transition: drag ? "none" : "transform 300ms cubic-bezier(.16,1,.3,1)", paddingBottom: "calc(env(safe-area-inset-bottom) + 16px)" }}>
        <div onTouchStart={(e) => { startY.current = e.touches[0].clientY; }}
          onTouchMove={(e) => { if (startY.current != null) setDrag(Math.max(0, e.touches[0].clientY - startY.current)); }}
          onTouchEnd={() => { if (drag > 90) close(); setDrag(0); startY.current = null; }}
          className="px-5 pt-2.5 pb-1 cursor-grab">
          <div className="w-9 h-1 rounded-full bg-[#D9CFBF] mx-auto" />
        </div>
        <div className="px-5 overflow-y-auto">{typeof children === "function" ? children(close) : children}</div>
      </div>
    </div>,
    document.body
  );
}

const chip = (on) => `px-3.5 py-1.5 rounded-full text-[12.5px] border ${on ? "bg-[#3A352F] border-[#3A352F] text-[#FAF9F6]" : "border-border text-muted-foreground"}`;
const FIELD = "w-full bg-card border border-border rounded-xl px-3 py-2.5 text-sm text-foreground outline-none focus:border-[#A7773F]";

// The "Every [n] [unit]" picker, shared by the routine form and this sheet.
export function EveryPicker({ every, unit, onChange }) {
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <span className="text-[13.5px] text-foreground">Every</span>
      <input type="number" inputMode="numeric" min="1" max="52" value={every} onChange={(e) => onChange({ every: e.target.value === "" ? "" : Math.max(1, Math.min(52, Number(e.target.value) || 1)), unit })}
        aria-label="How many" className="w-14 bg-card border border-border rounded-xl px-2 py-1.5 text-[14px] text-center outline-none focus:border-[#A7773F]" />
      {UNITS.map((u) => (
        <button key={u} type="button" onClick={() => onChange({ every, unit: u })} className={chip(unit === u)}>{Number(every) === 1 ? u : `${u}s`}</button>
      ))}
    </div>
  );
}

// One upkeep item: last done, next, notes, and done / snooze / skip.
export default function UpkeepSheet({ item, onSave, onDelete, onClose }) {
  const [notes, setNotes] = useState(item.notes || "");
  const [editing, setEditing] = useState(false);
  const [f, setF] = useState({ name: item.name, every: item.every || 1, unit: item.unit || "month", next_due: item.next_due, area: item.area || "home" });
  const late = daysUntil(item.next_due) < 0;
  const saveNotes = () => { if ((item.notes || "") !== notes.trim()) onSave(item, { notes: notes.trim() }); };
  const act = (patch, close) => { saveNotes(); onSave(item, patch); close(); };
  return (
    <Sheet label={item.name} onClose={() => { saveNotes(); onClose(); }}>
      {(close) => editing ? (
        <div className="pb-2">
          <div className="flex items-center justify-between mb-3 mt-1">
            <h2 className="font-heading text-[21px] text-foreground">Edit</h2>
            <button type="button" onClick={() => setEditing(false)} aria-label="Back" className="p-1 text-muted-foreground"><X className="w-5 h-5" strokeWidth={1.5} /></button>
          </div>
          <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={FIELD} aria-label="Name" />
          <p className="text-[10.5px] font-semibold tracking-[0.14em] uppercase text-muted-foreground mt-4 mb-2">Group</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setF({ ...f, area: "home" })} className={chip(f.area === "home")}>Home upkeep</button>
            <button type="button" onClick={() => setF({ ...f, area: "me" })} className={chip(f.area === "me")}>Every so often</button>
          </div>
          <p className="text-[10.5px] font-semibold tracking-[0.14em] uppercase text-muted-foreground mt-4 mb-2">Repeats</p>
          <EveryPicker every={f.every} unit={f.unit} onChange={(p) => setF({ ...f, ...p })} />
          <p className="text-[10.5px] font-semibold tracking-[0.14em] uppercase text-muted-foreground mt-4 mb-2">Next on</p>
          <DateInput value={f.next_due} onChange={(e) => setF({ ...f, next_due: e.target.value || f.next_due })} />
          <div className="flex gap-2 mt-5">
            <button type="button" onClick={() => { if (!confirm("Delete this and its history?")) return; onDelete(item); close(); }}
              className="h-11 px-4 rounded-xl border border-border text-[#8F5F65] inline-flex items-center gap-1.5 text-[14px]"><Trash2 className="w-4 h-4" />Delete</button>
            <button type="button" disabled={!f.name.trim()} onClick={() => { onSave(item, { ...f, name: f.name.trim(), every: Number(f.every) || 1 }); setEditing(false); }}
              className="flex-1 h-11 rounded-xl bg-[#3A352F] text-[#FAF9F6] text-[14px] disabled:opacity-50">Save</button>
          </div>
        </div>
      ) : (
        <div className="pb-2">
          <div className="flex items-start gap-3 mt-1">
            <div className="flex-1 min-w-0">
              <h2 className="font-heading text-[22px] leading-tight text-foreground">{item.name}</h2>
              <p className="font-heading italic text-[13.5px] text-muted-foreground mt-0.5">{item.area === "me" ? "Every so often" : "Home upkeep"} · {everyLabel(item).toLowerCase()}</p>
            </div>
            <button type="button" onClick={() => setEditing(true)} aria-label="Edit" className="p-1.5 text-muted-foreground"><Pencil className="w-[18px] h-[18px]" strokeWidth={1.6} /></button>
            <button type="button" onClick={close} aria-label="Close" className="p-1 -mr-1 text-muted-foreground"><X className="w-5 h-5" strokeWidth={1.5} /></button>
          </div>
          <div className="grid grid-cols-2 gap-2 mt-4">
            <div className="rounded-xl bg-[#EFE8DC] px-3 py-2.5"><p className="text-[11px] text-muted-foreground">Last done</p><p className="text-[15px] text-foreground mt-0.5">{item.last_done ? shortDate(item.last_done) : "Not yet"}</p></div>
            <div className={`rounded-xl px-3 py-2.5 ${late ? "bg-[#F6E9E7]" : "bg-[#EFE8DC]"}`}><p className="text-[11px] text-muted-foreground">Next</p><p className={`text-[15px] mt-0.5 ${late ? "text-[#8F3F3A]" : "text-foreground"}`}>{longDate(item.next_due)}</p></div>
          </div>
          <label className="block mt-3">
            <span className="text-[11px] text-muted-foreground">Notes</span>
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={saveNotes} rows={2}
              placeholder="Filter size, brand, who to call…" className={`${FIELD} mt-1 text-[13.5px] resize-none`} />
          </label>
          <div className="flex gap-2 mt-3">
            <button type="button" onClick={() => act(markDone(item), close)} className="flex-1 h-11 rounded-xl bg-[#8F7E74] text-white text-[14px] font-medium">Mark done</button>
            <button type="button" onClick={() => act(snooze(item), close)} className="flex-1 h-11 rounded-xl border border-[#CFC4B3] text-foreground text-[14px]">Snooze 1 week</button>
          </div>
          <button type="button" onClick={() => act(skip(item), close)} className="w-full py-2.5 text-[13px] text-[#A7773F]">Skip this time</button>
          {(item.history || []).length > 0 && (
            <>
              <p className="text-[10.5px] font-semibold tracking-[0.14em] uppercase text-muted-foreground mt-1">History</p>
              <p className="text-[13px] text-muted-foreground mt-1">{item.history.slice(0, 8).map(shortDate).join(" · ")}</p>
            </>
          )}
        </div>
      )}
    </Sheet>
  );
}

export { isoDay };

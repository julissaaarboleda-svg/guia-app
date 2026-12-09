import { useState } from "react";
import { Check, Star, ChevronDown } from "lucide-react";
import { activeFocus } from "@/lib/weekly";

// All week: a slim strip with the 3 picks as chips (tasks among them are starred in Today).
// The weekly review itself comes as a pop-up (WeeklyPopup); "Change" reopens its picks.
export default function WeekFocus({ prefs, isDone, onToggle }) {
  const focus = activeFocus(prefs);
  // Folded to one line unless opened; remembered on this device.
  const [open, setOpen] = useState(() => { try { return localStorage.getItem("guia-home-top3-open") === "1"; } catch { return false; } });
  const toggle = () => setOpen((o) => { try { localStorage.setItem("guia-home-top3-open", o ? "0" : "1"); } catch { /* fine */ } return !o; });
  if (!focus) return null;

  const items = focus ? focus.items : [];
  const doneCount = items.filter((it) => isDone(it)).length;

  return (
    <div className="space-y-3">
      {focus && (
        <section className={`rounded-2xl bg-card border border-border/60 px-4 ${open ? "pt-2.5 pb-3.5" : "py-2.5"}`}>
          <div className="flex items-center gap-2">
            <button type="button" onClick={toggle} aria-expanded={open} className="flex-1 min-w-0 flex items-center gap-2 text-left">
              <Star className="w-4 h-4 text-[#A7773F] flex-shrink-0" strokeWidth={1.8} />
              <span className="font-heading text-[15px] text-foreground">Top 3 This Week</span>
              <span className="ml-auto text-[12px] text-muted-foreground whitespace-nowrap">{doneCount} of {items.length} done</span>
              <ChevronDown className={`w-4 h-4 text-muted-foreground flex-shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
            </button>
            <button type="button" onClick={() => window.dispatchEvent(new CustomEvent("guia:weekly-open", { detail: { mode: "change" } }))} className="text-[12px] text-[#A7773F] pl-2">Change</button>
          </div>
          {open && <>
          <div className="h-1 rounded-full bg-[#EFE8DC] overflow-hidden mt-2.5 mb-3">
            <div className="h-full rounded-full bg-[#A7773F] transition-all duration-300" style={{ width: `${items.length ? Math.round((doneCount / items.length) * 100) : 0}%` }} />
          </div>
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-0.5 px-0.5">
            {items.map((it) => {
              const done = isDone(it);
              return (
                <button key={it.id} type="button" onClick={() => onToggle(it, !done)} title={it.text}
                  className={`inline-flex items-center gap-1.5 shrink-0 max-w-[70%] text-[12.5px] rounded-full px-3 py-1.5 border transition-colors ${done ? "bg-[#EEF0E4] border-[#D6DCC2] text-[#566033]" : "bg-card border-border text-foreground"}`}>
                  {done && <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.4} />}
                  <span className="truncate">{it.text}</span>
                </button>
              );
            })}
          </div>
          </>}
        </section>
      )}
    </div>
  );
}

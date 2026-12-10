import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { addDays, addMonths, endOfMonth, format, getDay, isValid, parseISO, startOfMonth } from "date-fns";

// Guía's own date picker, used everywhere a date is picked (in place of the
// phone's blue calendar). <DateField> is a drop-in for <input type="date">:
// same value ("yyyy-MM-dd"), min, max and onChange(e) with e.target.value.

const iso = (d) => format(d, "yyyy-MM-dd");
const parse = (s) => { if (!s) return null; const d = parseISO(String(s).slice(0, 10)); return isValid(d) ? d : null; };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function DatePickerSheet({ open, value, min, max, title, onPick, onClose }) {
  const today = new Date();
  const [month, setMonth] = useState(() => startOfMonth(parse(value) || today));
  const [sel, setSel] = useState(value || "");
  const [years, setYears] = useState(false); // month and year view
  useEffect(() => {
    if (!open) return;
    setSel(value || ""); setMonth(startOfMonth(parse(value) || new Date())); setYears(false);
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    const esc = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", esc);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", esc); };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const cells = useMemo(() => {
    const first = startOfMonth(month), last = endOfMonth(month);
    const out = Array.from({ length: getDay(first) }, () => null);
    for (let d = first; d <= last; d = addDays(d, 1)) out.push(d);
    return out;
  }, [month]);
  if (!open) return null;

  const minD = parse(min), maxD = parse(max);
  const allowed = (d) => (!minD || iso(d) >= iso(minD)) && (!maxD || iso(d) <= iso(maxD));
  const todayIso = iso(today);
  const quick = [["Today", today], ["Tomorrow", addDays(today, 1)], ["Next week", addDays(today, 7)], ["In a month", addMonths(today, 1)]].filter(([, d]) => allowed(d));
  const pickNow = (d) => { onPick(iso(d)); onClose(); };
  const selD = parse(sel);

  return createPortal(
    <div className="fixed inset-0 z-[95] bg-black/30 flex items-end md:items-center justify-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title || "Pick a date"} onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-sm bg-[#FBF9F5] rounded-t-3xl md:rounded-3xl px-4 pt-4" style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 14px)" }}>
        <div className="flex items-center justify-between mb-3">
          <button type="button" onClick={() => setYears((y) => !y)} aria-expanded={years} className="font-heading text-[20px] text-foreground">
            {format(month, "MMMM")} <span className="text-muted-foreground">{format(month, "yyyy")}</span>
          </button>
          <div className="flex gap-1.5">
            <button type="button" aria-label={years ? "Previous year" : "Previous month"} onClick={() => setMonth((m) => addMonths(m, years ? -12 : -1))} className="w-8 h-8 rounded-full border border-border text-[#A7773F] flex items-center justify-center"><ChevronLeft className="w-4 h-4" /></button>
            <button type="button" aria-label={years ? "Next year" : "Next month"} onClick={() => setMonth((m) => addMonths(m, years ? 12 : 1))} className="w-8 h-8 rounded-full border border-border text-[#A7773F] flex items-center justify-center"><ChevronRight className="w-4 h-4" /></button>
          </div>
        </div>

        {years ? (
          <div className="grid grid-cols-4 gap-2 py-2">
            {MONTHS.map((m, i) => (
              <button key={m} type="button" onClick={() => { setMonth(new Date(month.getFullYear(), i, 1)); setYears(false); }}
                className={`py-3 rounded-xl text-[14px] ${i === month.getMonth() ? "bg-[#A7773F] text-white" : "bg-card border border-border text-foreground"}`}>{m}</button>
            ))}
            <p className="col-span-4 text-center text-[11.5px] text-muted-foreground pt-1">Use the arrows to change the year</p>
          </div>
        ) : (
          <>
            {quick.length > 0 && (
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar mb-3">
                {quick.map(([l, d]) => (
                  <button key={l} type="button" onClick={() => pickNow(d)} className="px-3 py-1 rounded-full border border-border bg-card text-[12px] text-muted-foreground whitespace-nowrap flex-shrink-0">{l}</button>
                ))}
              </div>
            )}
            <div className="grid grid-cols-7 text-center">
              {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => <span key={i} className="text-[10.5px] text-muted-foreground pb-1.5">{d}</span>)}
              {cells.map((d, i) => {
                if (!d) return <span key={`e${i}`} />;
                const v = iso(d), ok = allowed(d), isSel = sel === v, isToday = v === todayIso;
                return (
                  <button key={v} type="button" disabled={!ok} onClick={() => setSel(v)} aria-pressed={isSel} aria-label={format(d, "EEEE, MMMM d, yyyy")}
                    className="h-10 flex items-center justify-center disabled:opacity-30">
                    <span className={`w-9 h-9 rounded-full flex items-center justify-center text-[14.5px] ${isSel ? "bg-[#A7773F] text-white" : isToday ? "border border-[#A7773F] text-[#A7773F]" : "text-foreground"}`}>{d.getDate()}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}

        <div className="flex items-center justify-between mt-3">
          <button type="button" onClick={() => { onPick(""); onClose(); }} className="text-[13px] text-muted-foreground px-1 py-2">{value ? "Clear" : "Cancel"}</button>
          <button type="button" disabled={!sel} onClick={() => { onPick(sel); onClose(); }} className="bg-[#A7773F] text-white rounded-full px-5 py-2.5 text-[13.5px] disabled:opacity-40">
            {selD ? format(selD, "EEE, MMM d") : "Pick a date"}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

export const prettyDate = (v, withYear) => {
  const d = parse(v);
  if (!d) return "";
  return format(d, withYear || d.getFullYear() !== new Date().getFullYear() ? "EEE, MMM d, yyyy" : "EEE, MMM d");
};

export default function DateField({ value, onChange, min, max, className = "", placeholder = "Pick a date", disabled, children, ...rest }) {
  const [open, setOpen] = useState(false);
  const label = rest["aria-label"] || placeholder;
  const fire = (v) => onChange?.({ target: { value: v }, currentTarget: { value: v } });
  return (
    <>
      <button type="button" disabled={disabled} onClick={() => setOpen(true)} aria-label={value ? `${label}: ${prettyDate(value, true)}` : label}
        className={`text-left truncate ${className}`}>
        {children || (value ? prettyDate(value) : <span className="text-muted-foreground">{placeholder}</span>)}
      </button>
      <DatePickerSheet open={open} value={value} min={min} max={max} title={label} onPick={fire} onClose={() => setOpen(false)} />
    </>
  );
}

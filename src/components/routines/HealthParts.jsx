import { useState } from "react";
import { X, Plus, Minus, ChevronDown } from "lucide-react";
import { Sheet } from "@/components/routines/UpkeepSheet";
import { describeWx } from "@/lib/welcome";
import { FORMS, STRENGTH_UNITS, DOSE_UNITS, SETS, SCALES, formOf, setOf, doseText } from "@/lib/health";

const label = "text-[10.5px] font-semibold tracking-[0.14em] uppercase text-muted-foreground";
const FIELD = "w-full bg-card border border-border rounded-xl px-3 py-2.5 text-sm text-foreground outline-none focus:border-[#A7773F]";
const chip = (on, tone = "#A7773F") => ({
  className: `px-3 py-1.5 rounded-full text-[12.5px] border ${on ? "text-white" : "border-border text-foreground"}`,
  style: on ? { background: tone, borderColor: tone } : undefined,
});

// A native dropdown, styled like the other fields.
export function Select({ value, onChange, children, ariaLabel, className = "" }) {
  return (
    <span className={`relative block ${className}`}>
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={ariaLabel}
        className={`${FIELD} appearance-none pr-8`}>{children}</select>
      <ChevronDown className="w-4 h-4 text-muted-foreground absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
    </span>
  );
}

export function Switch({ on, onToggle, title, sub }) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex-1 min-w-0">
        <p className="text-[14px] text-foreground">{title}</p>
        {sub && <p className="text-[11.5px] text-muted-foreground">{sub}</p>}
      </div>
      <button type="button" role="switch" aria-checked={on} aria-label={title} onClick={onToggle}
        className="relative w-10 h-6 rounded-full flex-shrink-0 transition-colors" style={{ backgroundColor: on ? "#A7773F" : "#E7D9C6" }}>
        <span className="absolute top-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-all" style={{ left: on ? "18px" : "2px" }} />
      </button>
    </div>
  );
}

// Form, strength and usual dose, with dropdowns so doses read (and chart) cleanly.
export function MedFields({ med, onChange }) {
  const m = med || {};
  const set = (p) => onChange({ ...m, ...p });
  const strengthUnits = STRENGTH_UNITS.includes(m.strength_unit) || !m.strength_unit ? STRENGTH_UNITS : [m.strength_unit, ...STRENGTH_UNITS];
  const doseUnits = DOSE_UNITS.includes(m.dose_unit) || !m.dose_unit ? DOSE_UNITS : [m.dose_unit, ...DOSE_UNITS];
  return (
    <div className="space-y-2.5 mt-3">
      <div>
        <p className="text-[11.5px] text-muted-foreground mb-1">Form</p>
        <Select value={m.form || ""} ariaLabel="Form" onChange={(v) => set({ form: v || null, dose_unit: formOf(v)?.unit || m.dose_unit || "doses" })}>
          <option value="">Choose…</option>
          {FORMS.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
        </Select>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_104px] gap-2">
        <div>
          <p className="text-[11.5px] text-muted-foreground mb-1">Strength · optional</p>
          <input inputMode="decimal" value={m.strength || ""} onChange={(e) => set({ strength: e.target.value.replace(/[^0-9.,/]/g, "") })} placeholder="e.g. 90" className={FIELD} aria-label="Strength" />
        </div>
        <div>
          <p className="text-[11.5px] text-muted-foreground mb-1">Unit</p>
          <Select value={m.strength_unit || "mg"} ariaLabel="Strength unit" onChange={(v) => set({ strength_unit: v })}>
            {strengthUnits.map((u) => <option key={u} value={u}>{u}</option>)}
          </Select>
        </div>
      </div>
      <div className="grid grid-cols-[80px_minmax(0,1fr)] gap-2">
        <div>
          <p className="text-[11.5px] text-muted-foreground mb-1">Usual dose</p>
          <input inputMode="decimal" value={m.dose ?? ""} onChange={(e) => set({ dose: e.target.value.replace(/[^0-9.]/g, "") })} placeholder="1" className={FIELD} aria-label="Usual dose" />
        </div>
        <div>
          <p className="text-[11.5px] text-muted-foreground mb-1">Counted in</p>
          <Select value={m.dose_unit || formOf(m.form)?.unit || "doses"} ariaLabel="Counted in" onChange={(v) => set({ dose_unit: v })}>
            {doseUnits.map((u) => <option key={u} value={u}>{u}</option>)}
          </Select>
        </div>
      </div>
    </div>
  );
}

// A list of chips you can add to or remove from.
function EditableChips({ items, onChange, placeholder }) {
  const [adding, setAdding] = useState("");
  const add = () => { const v = adding.trim(); if (v && !items.some((x) => x.toLowerCase() === v.toLowerCase())) onChange([...items, v]); setAdding(""); };
  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {items.map((t) => (
          <span key={t} className="inline-flex items-center gap-1 pl-3 pr-1.5 py-1 rounded-full border border-border text-[12.5px] text-foreground bg-card">
            {t}
            <button type="button" onClick={() => onChange(items.filter((x) => x !== t))} aria-label={`Remove ${t}`} className="p-0.5 text-muted-foreground"><X className="w-3.5 h-3.5" /></button>
          </span>
        ))}
      </div>
      <div className="flex gap-2 mt-2">
        <input value={adding} onChange={(e) => setAdding(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
          placeholder={placeholder} className={`${FIELD} py-2 text-[13px]`} />
        <button type="button" onClick={add} disabled={!adding.trim()} aria-label="Add" className="px-3 rounded-xl border border-border text-[#A7773F] disabled:opacity-40"><Plus className="w-4 h-4" /></button>
      </div>
    </div>
  );
}

// "Ask how I feel": a starter set, a scale, and your own symptoms and triggers.
export function CheckinFields({ checkin, onChange }) {
  const c = checkin || {};
  const set = (p) => onChange({ ...c, ...p });
  return (
    <div className="space-y-3 mt-3 bg-[#FBF8F3] border border-border/70 rounded-2xl p-3.5">
      <div>
        <p className="text-[11.5px] text-muted-foreground mb-1">Start from</p>
        <Select value={c.set || "blank"} ariaLabel="Start from" onChange={(v) => { const s = setOf(v); set({ set: v, scale: s.scale, symptoms: [...s.symptoms], triggers: [...s.triggers] }); }}>
          {SETS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
        </Select>
      </div>
      <div>
        <p className="text-[11.5px] text-muted-foreground mb-1">How it's rated</p>
        <Select value={c.scale || "level"} ariaLabel="Scale" onChange={(v) => set({ scale: v })}>
          {Object.entries(SCALES).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
        </Select>
      </div>
      <div>
        <p className={`${label} mb-1.5`}>What you might feel</p>
        <EditableChips items={c.symptoms || []} onChange={(v) => set({ symptoms: v })} placeholder="Add one, e.g. Wheezing" />
      </div>
      <div>
        <p className={`${label} mb-1.5`}>Possible triggers</p>
        <EditableChips items={c.triggers || []} onChange={(v) => set({ triggers: v })} placeholder="Add one, e.g. Cold air" />
      </div>
    </div>
  );
}

// The weather right now, if Home looked it up in the last few hours (no extra lookup).
export function currentWx() {
  try {
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (!k || !k.startsWith("guia-wx3-")) continue;
      const c = JSON.parse(sessionStorage.getItem(k) || "null");
      if (c && Date.now() - c.at < 3 * 3600e3 && c.data?.temp != null) {
        const l = describeWx(c.data.code).label;
        return `${c.data.temp}°${l ? ` ${l.toLowerCase()}` : ""}`;
      }
    }
  } catch { /* ignore */ }
  return "";
}
const localInput = (d) => { const p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };

// Log a dose and/or how you feel. Everything past the first button is optional.
export default function LogSheet({ routine: r, onSave, onClose, checkinOnly = false }) {
  const asNeeded = !!r.as_needed && !checkinOnly;
  const ck = r.checkin;
  const scale = SCALES[ck?.scale || "level"] || SCALES.level;
  const [when, setWhen] = useState(localInput(new Date()));
  const [editWhen, setEditWhen] = useState(false);
  const [dose, setDose] = useState(Number(r.med?.dose) || 1);
  const [level, setLevel] = useState(null);
  const [sym, setSym] = useState([]);
  const [trig, setTrig] = useState([]);
  const [note, setNote] = useState("");
  const [noteOpen, setNoteOpen] = useState(false);
  const toggle = (list, setList, t) => setList(list.includes(t) ? list.filter((x) => x !== t) : [...list, t]);
  const unit = r.med?.dose_unit || formOf(r.med?.form)?.unit || "doses";
  const step = unit === "mL" ? 0.5 : 1;

  const save = (close) => {
    const at = new Date(when);
    const d = Number.isNaN(at.getTime()) ? new Date() : at;
    const p = (n) => String(n).padStart(2, "0");
    onSave({
      id: Math.random().toString(36).slice(2, 10), at: d.toISOString(), day: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`,
      dose: asNeeded && r.med ? dose : null, level, symptoms: sym, triggers: trig, note: note.trim(), wx: currentWx(),
    });
    close();
  };

  const title = checkinOnly ? (ck?.set === "energy" ? "How's your energy?" : ck?.set === "mood" ? "How's your mood?" : "How do you feel?") : r.name;
  return (
    <Sheet label={title} onClose={onClose}>
      {(close) => (
        <div className="pb-2">
          <div className="flex items-start gap-3 mt-1 mb-3">
            <div className="flex-1 min-w-0">
              <h2 className="font-heading text-[21px] leading-tight text-foreground">{title}</h2>
              {checkinOnly ? <p className="text-[12px] text-muted-foreground mt-0.5">{r.name} · optional, Skip just checks it off</p> : r.med && <p className="text-[12px] text-muted-foreground mt-0.5">{[r.med.strength ? `${r.med.strength} ${r.med.strength_unit || ""}` : "", formOf(r.med.form)?.label].filter(Boolean).join(" · ")}</p>}
            </div>
            <button type="button" onClick={close} aria-label="Close" className="p-1 -mr-1 text-muted-foreground"><X className="w-5 h-5" strokeWidth={1.5} /></button>
          </div>

          {!checkinOnly && (
            <div className="bg-card border border-border rounded-2xl px-3.5 py-2.5 flex items-center gap-2">
              {editWhen
                ? <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className="flex-1 bg-transparent text-[14px] outline-none" aria-label="When" />
                : <span className="flex-1 text-[14px] text-foreground">Now · {new Date(when).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</span>}
              {!editWhen && <button type="button" onClick={() => setEditWhen(true)} className="text-[13px] text-[#A7773F]">Change</button>}
            </div>
          )}
          {asNeeded && r.med && (
            <div className="bg-card border border-border rounded-2xl px-3.5 py-2 mt-2 flex items-center justify-between">
              <span className="text-[14px] text-foreground">Dose</span>
              <span className="flex items-center gap-3">
                <button type="button" onClick={() => setDose((v) => Math.max(step, +(v - step).toFixed(2)))} aria-label="Less" className="w-8 h-8 rounded-full border border-border flex items-center justify-center"><Minus className="w-4 h-4" /></button>
                <span className="text-[14px] min-w-[72px] text-center">{doseText(dose, unit)}</span>
                <button type="button" onClick={() => setDose((v) => +(v + step).toFixed(2))} aria-label="More" className="w-8 h-8 rounded-full border border-border flex items-center justify-center"><Plus className="w-4 h-4" /></button>
              </span>
            </div>
          )}

          {ck && (
            <>
              <p className={`${label} mt-4 mb-2`}>{checkinOnly ? "Rate it" : "How do you feel? · optional"}</p>
              <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${scale.values.length > 5 ? 5 : scale.values.length}, minmax(0,1fr))` }}>
                {scale.values.map((v, i) => (
                  <button key={v} type="button" aria-pressed={level === v} onClick={() => setLevel(level === v ? null : v)}
                    className={`py-2 rounded-xl border text-[12.5px] ${level === v ? "bg-[#3A352F] border-[#3A352F] text-white" : "border-border text-foreground bg-card"}`}>{scale.names[i]}</button>
                ))}
              </div>
              {(ck.symptoms || []).length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2.5">
                  {ck.symptoms.map((t) => { const on = sym.includes(t); const c = chip(on); return <button key={t} type="button" aria-pressed={on} onClick={() => toggle(sym, setSym, t)} className={c.className} style={c.style}>{t}</button>; })}
                </div>
              )}
              {(ck.triggers || []).length > 0 && (
                <>
                  <p className={`${label} mt-3 mb-2`}>{ck.set === "energy" || ck.set === "mood" || ck.set === "sleep" ? "What might be affecting it" : "Possible trigger"}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {ck.triggers.map((t) => { const on = trig.includes(t); const c = chip(on, "#8F7E74"); return <button key={t} type="button" aria-pressed={on} onClick={() => toggle(trig, setTrig, t)} className={c.className} style={c.style}>{t}</button>; })}
                  </div>
                </>
              )}
            </>
          )}

          {noteOpen ? (
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="A note, e.g. after walking outside" className={`${FIELD} mt-3 text-[13.5px]`} aria-label="Note" />
          ) : (
            <button type="button" onClick={() => setNoteOpen(true)} className="mt-3 inline-flex items-center gap-1 text-[13px] text-[#A7773F]"><Plus className="w-4 h-4" />Add a note</button>
          )}

          <div className="flex gap-2 mt-4">
            {checkinOnly && <button type="button" onClick={close} className="flex-1 h-11 rounded-xl border border-border text-[14px] text-foreground">Skip</button>}
            <button type="button" onClick={() => save(close)} className="flex-1 h-11 rounded-xl bg-[#3A352F] text-[#FAF9F6] text-[14px]">{checkinOnly ? "Save" : "Log it"}</button>
          </div>
          {currentWx() && <p className="text-[11px] text-muted-foreground text-center mt-2">Weather is added on its own · {currentWx()}</p>}
        </div>
      )}
    </Sheet>
  );
}

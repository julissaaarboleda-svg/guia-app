import { useState } from "react";
import { X, Plus, ChevronRight, Trash2 } from "lucide-react";
import { Sheet } from "@/components/routines/UpkeepSheet";
import { MedFields, CheckinFields, Switch } from "@/components/routines/HealthParts";
import { ent } from "@/lib/freshEntities";
import { SLOTS, DAY_LETTERS, scheduleLabel } from "@/lib/routines";
import { medLabel, setOf, medKind } from "@/lib/health";
import { toast } from "@/components/ui/use-toast";

const label = "text-[10.5px] tracking-[0.13em] uppercase text-muted-foreground";
const FIELD = "w-full bg-card border border-border rounded-xl px-3 py-2.5 text-[16px] md:text-sm text-foreground outline-none focus:border-[#3A352F]";
const pill = (on) => `px-3.5 py-1.5 rounded-full text-[12.5px] border ${on ? "bg-[#3A352F] border-[#3A352F] text-[#FAF9F6]" : "border-border text-muted-foreground bg-card"}`;
const newId = () => Math.random().toString(36).slice(2, 10);

// Add or edit one medicine or supplement. Saved as a Routine of type "supplements", so
// daily ones keep their check-offs and streaks, and as-needed ones keep their logs.
export function MedEditor({ routine, kind: startKind, onClose, onSaved }) {
  const r = routine || {};
  const [name, setName] = useState(r.name || "");
  const [kind, setKind] = useState(r.id ? medKind(r) : startKind || "supplement");
  const [asNeeded, setAsNeeded] = useState(!!r.as_needed);
  const [med, setMed] = useState(r.med || { form: "capsule", dose: 1, dose_unit: "capsules" });
  const [slot, setSlot] = useState(r.slot && r.slot !== "home" ? r.slot : "morning");
  const [days, setDays] = useState(r.days && r.days.length ? r.days : null);
  const [ask, setAsk] = useState(!!r.checkin);
  const [checkin, setCheckin] = useState(r.checkin || (() => { const s = setOf("blank"); return { set: "blank", scale: s.scale, symptoms: [], triggers: [] }; }));
  const [busy, setBusy] = useState(false);

  const save = async (close) => {
    if (!name.trim()) { toast({ title: "Give it a name first." }); return; }
    setBusy(true);
    const patch = {
      name: name.trim(), type: "supplements", kind, med, as_needed: asNeeded,
      slot: asNeeded ? "anytime" : slot, days: asNeeded ? null : days,
      checkin: asNeeded && ask ? checkin : asNeeded ? null : r.checkin || null,
    };
    try {
      if (r.id) {
        // A daily one needs at least one step to check off.
        if (!asNeeded && !(r.steps || []).length) patch.steps = [{ id: newId(), text: "Take" }];
        await ent.Routine.update(r.id, patch);
      } else {
        await ent.Routine.create({ ...patch, color: "cognac", steps: asNeeded ? [] : [{ id: newId(), text: "Take" }], log: {}, entries: [], best_streak: 0 });
      }
      onSaved?.(); close();
    } catch { toast({ title: "Couldn't save. Try again.", variant: "destructive" }); }
    setBusy(false);
  };
  const remove = async (close) => {
    if (!confirm(`Delete ${r.name} and its history?`)) return;
    try { await ent.Routine.delete(r.id); onSaved?.(); close(); } catch { toast({ title: "Couldn't delete. Try again.", variant: "destructive" }); }
  };

  return (
    <Sheet label={r.id ? r.name : "Add a medicine"} onClose={onClose}>
      {(close) => (
        <div className="pb-2">
          <div className="flex items-start mt-1 mb-3">
            <h2 className="flex-1 font-heading text-[21px] text-foreground leading-tight">{r.id ? "Edit medicine" : "Add a medicine or supplement"}</h2>
            <button type="button" onClick={close} aria-label="Close" className="p-1 -mr-1 text-muted-foreground"><X className="w-5 h-5" strokeWidth={1.5} /></button>
          </div>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name, e.g. Magnesium" className={FIELD} />
          <input value={med.generic || ""} onChange={(e) => setMed((m) => ({ ...m, generic: e.target.value }))} placeholder="Generic name (optional), e.g. albuterol" className={`${FIELD} mt-2 text-[13px] py-2`} />

          <p className={`${label} mt-4 mb-2`}>Type</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setKind("supplement")} className={pill(kind === "supplement")}>Supplement</button>
            <button type="button" onClick={() => setKind("medicine")} className={pill(kind === "medicine")}>Medicine</button>
          </div>

          <p className={`${label} mt-4 mb-2`}>How you take it</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setAsNeeded(false)} className={pill(!asNeeded)}>Every day</button>
            <button type="button" onClick={() => setAsNeeded(true)} className={pill(asNeeded)}>When needed</button>
          </div>

          <MedFields med={med} onChange={setMed} />

          {!asNeeded ? (
            <>
              <p className={`${label} mt-4 mb-2`}>When</p>
              <div className="flex gap-2 flex-wrap">{SLOTS.map(([k, l]) => <button key={k} type="button" onClick={() => setSlot(k)} className={pill(slot === k)}>{l}</button>)}</div>
              <p className={`${label} mt-4 mb-2`}>Days</p>
              <div className="flex gap-2 flex-wrap items-center">
                <button type="button" onClick={() => setDays(null)} className={pill(!days)}>Every day</button>
                {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                  const on = !!days && days.includes(d);
                  return (
                    <button key={d} type="button" aria-pressed={on} onClick={() => setDays((l) => { const cur = l || []; const n = on ? cur.filter((x) => x !== d) : [...cur, d]; return n.length && n.length < 7 ? n : null; })}
                      className={`w-8 h-8 rounded-full text-[12px] border ${on ? "bg-[#3A352F] border-[#3A352F] text-[#FAF9F6]" : "border-border text-muted-foreground bg-card"}`}>{DAY_LETTERS[d]}</button>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="mt-4">
              <Switch on={ask} onToggle={() => setAsk((v) => !v)} title="Ask how it felt when I log it" sub="How bad, symptoms and possible triggers" />
              {ask && <CheckinFields checkin={checkin} onChange={setCheckin} />}
            </div>
          )}

          <div className="flex items-center gap-2 mt-5">
            <button type="button" disabled={busy} onClick={() => save(close)} className="px-6 py-2.5 rounded-full bg-[#3A352F] text-[#FAF9F6] text-[14px] font-medium disabled:opacity-60">{busy ? "Saving…" : "Save"}</button>
            <button type="button" onClick={close} className="px-4 py-2 text-muted-foreground text-[14px]">Cancel</button>
            {r.id && <button type="button" onClick={() => remove(close)} className="ml-auto text-[13px] text-muted-foreground inline-flex items-center gap-1"><Trash2 className="w-4 h-4" strokeWidth={1.5} />Delete</button>}
          </div>
        </div>
      )}
    </Sheet>
  );
}

// Every medicine and supplement, daily and as needed.
export function MedsSheet({ meds, onClose, onEdit, onAdd }) {
  const daily = meds.filter((r) => medKind(r) === "supplement");
  const needed = meds.filter((r) => medKind(r) === "medicine");
  const Row = ({ r, sub }) => (
    <button type="button" onClick={() => onEdit(r)} className="w-full flex items-center gap-3 py-2.5 border-t border-border/60 first:border-t-0 text-left">
      <span className="flex-1 min-w-0">
        <span className="block text-[14px] text-foreground truncate">{r.name}</span>
        <span className="block text-[11.5px] text-muted-foreground truncate">{sub}</span>
      </span>
      <ChevronRight className="w-4 h-4 text-muted-foreground" />
    </button>
  );
  return (
    <Sheet label="My medicines" onClose={onClose}>
      {(close) => (
        <div className="pb-2">
          <div className="flex items-start mt-1 mb-3">
            <h2 className="flex-1 font-heading text-[22px] text-foreground">My medicines</h2>
            <button type="button" onClick={close} aria-label="Close" className="p-1 -mr-1 text-muted-foreground"><X className="w-5 h-5" strokeWidth={1.5} /></button>
          </div>
          <p className={`${label} mb-1.5`}>Supplements</p>
          <div className="bg-card border border-border rounded-2xl px-3.5">
            {daily.length ? daily.map((r) => <Row key={r.id} r={r} sub={[medLabel(r.med), r.as_needed ? "when needed" : SLOTS.find(([k]) => k === r.slot)?.[1], !r.as_needed && r.days?.length ? scheduleLabel(r) : ""].filter(Boolean).join(" · ") || "Every day"} />)
              : <p className="py-3 text-[13px] text-muted-foreground">None yet.</p>}
          </div>
          <p className={`${label} mt-4 mb-1.5`}>Medicines</p>
          <div className="bg-card border border-border rounded-2xl px-3.5">
            {needed.length ? needed.map((r) => <Row key={r.id} r={r} sub={[medLabel(r.med), r.as_needed ? "when needed" : SLOTS.find(([k]) => k === r.slot)?.[1], r.checkin ? "asks how it felt" : ""].filter(Boolean).join(" · ")} />)
              : <p className="py-3 text-[13px] text-muted-foreground">None yet. Add an inhaler or a prescription.</p>}
          </div>
          <button type="button" onClick={() => { close(); setTimeout(onAdd, 280); }} className="mt-4 w-full h-11 rounded-full bg-[#3A352F] text-[#FAF9F6] text-[14px] inline-flex items-center justify-center gap-1"><Plus className="w-4 h-4" />Add a medicine or supplement</button>
        </div>
      )}
    </Sheet>
  );
}

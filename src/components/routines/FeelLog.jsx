import { useEffect, useMemo, useState } from "react";
import { X, Heart, Minus, Plus, Trash2, Download } from "lucide-react";
import { Sheet } from "@/components/routines/UpkeepSheet";
import { ent } from "@/lib/freshEntities";
import { dayKey, setAllToday } from "@/lib/routines";
import { typeOf } from "@/lib/routineTypes";
import { formOf, SCALES, levelLabel } from "@/lib/health";
import { currentWx } from "@/components/routines/HealthParts";
import { FEEL_LEVELS, FEEL_TAGS, COMMON_MEDS, feelName, feelColor, tookText, lastTaken, agoText, feelDay, parseStrength, totalAmount } from "@/lib/feel";
import { toast } from "@/components/ui/use-toast";
import FeelFace from "@/components/routines/FeelFace";

const newId = () => Math.random().toString(36).slice(2, 10);
const label = "text-[10.5px] tracking-[0.13em] uppercase text-muted-foreground";
const chipCls = (on) => `px-3 py-1.5 rounded-full text-[12.5px] border transition-colors ${on ? "bg-[#E8E2DA] border-[#C6B3A2] text-foreground" : "bg-card border-border text-foreground"}`;
const timeOf = (iso) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const hhmm = (d) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

// Medicines in the person's own list (Supplements & meds).
const yoursOf = (routines) => routines.filter((r) => typeOf(r) === "supplements");

export function useFeelLogs() {
  const [logs, setLogs] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const load = async () => {
    try { setLogs(((await ent.FeelLog.list()) || []).sort((a, b) => String(b.at).localeCompare(String(a.at)))); } catch { /* keep what's there */ }
    setLoaded(true);
  };
  // The welcome screen's check-in saves on its own: pick it up here too.
  useEffect(() => { load(); const on = () => load(); window.addEventListener("guia:feel-saved", on); return () => window.removeEventListener("guia:feel-saved", on); }, []);
  return [logs, setLogs, load, loaded];
}

// ---- the log sheet -------------------------------------------------------------------------
export function FeelSheet({ routines: given, logs = [], initialLevel = null, preselect = null, onClose, onSaved }) {
  const [routines, setRoutines] = useState(given || []);
  useEffect(() => { if (!given) ent.Routine.list().then((l) => setRoutines(l || [])).catch(() => {}); }, [given]);

  const [level, setLevel] = useState(initialLevel);
  const [tags, setTags] = useState([]);
  const [took, setTook] = useState([]); // [{ key, name, generic, strength, count, unit, routine_id, when: "now"|"HH:MM" }]
  const [note, setNote] = useState("");
  const [editing, setEditing] = useState(null); // key of the medicine being adjusted
  const [newTag, setNewTag] = useState(null);
  const [other, setOther] = useState(null);
  const [busy, setBusy] = useState(false);

  const yours = yoursOf(routines);
  // Opened from a medicine's Log button: start with it picked.
  const [didPick, setDidPick] = useState(false);
  useEffect(() => {
    if (didPick || !preselect) return;
    const r = routines.find((x) => x.id === preselect);
    if (r) { setDidPick(true); pickYours(r); }
  }, [routines, preselect, didPick]);
  const usedBefore = useMemo(() => {
    const known = new Set([...yours.map((r) => r.name.toLowerCase()), ...COMMON_MEDS.map((m) => m.name.toLowerCase())]);
    const out = [];
    logs.forEach((l) => (l.took || []).forEach((t) => { const k = String(t.name).toLowerCase(); if (!known.has(k)) { known.add(k); out.push({ name: t.name, strengths: t.strength ? [t.strength] : [], unit: t.unit || "doses" }); } }));
    return out.slice(0, 8);
  }, [logs, yours]);
  const allTags = useMemo(() => {
    const extra = [];
    logs.forEach((l) => (l.tags || []).forEach((t) => { if (!FEEL_TAGS.includes(t) && !extra.includes(t)) extra.push(t); }));
    // A picked medicine that asks how it felt brings its own symptoms (e.g. Wheezing).
    const fromMeds = took.flatMap((t) => t.ck?.symptoms || []).filter((t) => !FEEL_TAGS.includes(t) && !extra.includes(t));
    const base = [...FEEL_TAGS, ...extra.slice(0, 8), ...fromMeds.filter((t, i, a) => a.indexOf(t) === i)];
    return [...base, ...tags.filter((t) => !base.includes(t))];
  }, [logs, tags, took]);

  const isOn = (key) => took.some((t) => t.key === key);
  const pickYours = (r) => {
    const key = `r:${r.id}`;
    if (isOn(key)) { setEditing(key); return; }
    const m = r.med || {};
    setTook((l) => [...l, { key, name: r.name, generic: m.generic || "", strength: m.strength ? `${m.strength} ${m.strength_unit || ""}`.trim() : "", count: Number(m.dose) || 1, unit: m.dose_unit || formOf(m.form)?.unit || "doses", routine_id: r.id, as_needed: !!r.as_needed, ck: r.as_needed ? r.checkin || null : null, level: null, triggers: [], when: "now" }]);
    setEditing(key);
  };
  const pickCommon = (m) => {
    const key = `c:${m.name.toLowerCase()}`;
    if (isOn(key)) { setEditing(key); return; }
    setTook((l) => [...l, { key, name: m.name, generic: m.generic || "", strength: m.strengths.length === 1 ? m.strengths[0] : (m.strengths[1] || m.strengths[0] || ""), count: 1, unit: m.unit || "doses", when: "now" }]);
    setEditing(key);
  };
  const upd = (key, patch) => setTook((l) => l.map((t) => (t.key === key ? { ...t, ...patch } : t)));
  const remove = (key) => { setTook((l) => l.filter((t) => t.key !== key)); setEditing(null); };

  const atFor = (when) => {
    if (!when || when === "now") return new Date().toISOString();
    const [h, m] = when.split(":").map(Number); const d = new Date(); d.setHours(h, m, 0, 0);
    if (d > new Date()) d.setDate(d.getDate() - 1); // a time later than now means yesterday
    return d.toISOString();
  };

  const save = async () => {
    if (busy) return;
    if (level == null && !tags.length && !took.length && !note.trim()) { toast({ title: "Pick how you feel, or add something first." }); return; }
    setBusy(true);
    const at = new Date().toISOString();
    // New medicines marked "Save to My medicines" become as-needed medicines first.
    const pool = [...routines];
    for (const t of took.filter((x) => x.save && !x.routine_id)) {
      const ps = parseStrength(t.strength);
      try {
        const made = await ent.Routine.create({
          name: t.name, type: "supplements", as_needed: true, color: "cognac", slot: "anytime", days: null, steps: [], log: {}, entries: [], best_streak: 0,
          med: { form: "pill", strength: ps ? String(ps.n) : "", strength_unit: ps ? ps.unit : "", dose: 1, dose_unit: t.unit || "tablets", generic: t.generic || "" },
        });
        if (made?.id) { t.routine_id = made.id; pool.push({ ...made, entries: [] }); }
      } catch { /* logged as a one-off instead */ }
    }
    const items = took.map((t) => ({ name: t.name, generic: t.generic || "", strength: t.strength || "", count: Number(t.count) || 0, unit: t.unit || "", routine_id: t.routine_id || null, at: atFor(t.when), ...(t.ck ? { level: t.level ?? null, level_name: t.level != null ? (SCALES[t.ck.scale || "level"] || SCALES.level).names[(SCALES[t.ck.scale || "level"] || SCALES.level).values.indexOf(t.level)] : "", triggers: t.triggers || [] } : {}) }));
    try {
      const rec = await ent.FeelLog.create({ at, day: dayKey(new Date(at)), level, tags, took: items, note: note.trim() });
      // Your own medicines also count in their routine: an as-needed one gets an entry, a daily one is checked off.
      for (const t of took.filter((x) => x.routine_id)) {
        const r = pool.find((x) => x.id === t.routine_id); if (!r) continue;
        const when = atFor(t.when);
        try {
          if (r.as_needed) {
            const e = { id: newId(), at: when, day: dayKey(new Date(when)), dose: Number(t.count) || "", level: t.level ?? null, symptoms: tags, triggers: t.triggers || [], note: note.trim(), wx: currentWx(), from_feel: rec?.id || null };
            await ent.Routine.update(r.id, { entries: [e, ...(r.entries || [])].sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 500) });
          } else {
            await ent.Routine.update(r.id, { log: setAllToday(r, true, dayKey(new Date(when))) });
          }
        } catch { /* the feel log is saved either way */ }
      }
      onSaved?.(rec);
      onClose();
    } catch {
      toast({ title: "Couldn't save. Try again.", variant: "destructive" });
    }
    setBusy(false);
  };

  const ed = took.find((t) => t.key === editing);
  const edMeta = ed && (COMMON_MEDS.find((m) => `c:${m.name.toLowerCase()}` === ed.key) || usedBefore.find((m) => `c:${m.name.toLowerCase()}` === ed.key));
  const last = ed && lastTaken(ed.name, logs, routines.filter((r) => r.as_needed));

  return (
    <Sheet label="How are you feeling?" onClose={onClose}>
      {(close) => (
        <div className="pb-2">
          <div className="flex items-start mt-1">
            <h2 className="flex-1 font-heading text-[22px] text-foreground leading-tight">How are you feeling?</h2>
            <button type="button" onClick={close} aria-label="Close" className="p-1 -mr-1 text-muted-foreground"><X className="w-5 h-5" strokeWidth={1.5} /></button>
          </div>
          <p className="text-[12px] text-muted-foreground">{new Date().toLocaleDateString("en-US", { weekday: "short" })}, {timeOf(new Date())}</p>

          <div className="grid grid-cols-5 gap-1.5 mt-3" role="radiogroup" aria-label="How you feel">
            {FEEL_LEVELS.map((l) => {
              const on = level === l.v;
              return (
                <button key={l.v} type="button" role="radio" aria-checked={on} onClick={() => setLevel(on ? null : l.v)}
                  className={`rounded-2xl border py-2 text-center transition-colors ${on ? "bg-[#3A352F] border-[#3A352F]" : "bg-card border-border"}`}>
                  <FeelFace v={l.v} size={30} color={on ? "#FAF9F6" : undefined} className="mx-auto" />
                  <span className={`block text-[10.5px] mt-1 ${on ? "text-[#E8E2DA]" : "text-muted-foreground"}`}>{l.name}</span>
                </button>
              );
            })}
          </div>

          <p className={`${label} mt-5 mb-2`}>Anything going on?</p>
          <div className="flex flex-wrap gap-1.5">
            {allTags.map((t) => {
              const on = tags.includes(t);
              return <button key={t} type="button" aria-pressed={on} onClick={() => setTags((l) => (on ? l.filter((x) => x !== t) : [...l, t]))} className={chipCls(on)}>{t}</button>;
            })}
            {newTag == null
              ? <button type="button" onClick={() => setNewTag("")} className="px-3 py-1.5 rounded-full text-[12.5px] border border-dashed border-[#C6B3A2] text-[#A7773F]">+ Add</button>
              : (
                <span className="flex gap-1.5 w-full mt-1">
                  <input autoFocus value={newTag} onChange={(e) => setNewTag(e.target.value)} placeholder="e.g. Dizzy" className="flex-1 min-w-0 rounded-xl border border-border bg-card px-3 py-2 text-[16px] md:text-[13px] outline-none focus:border-[#3A352F]" />
                  <button type="button" onClick={() => { const t = newTag.trim(); if (t && !tags.includes(t)) setTags((l) => [...l, t]); setNewTag(null); }} className="px-3.5 rounded-xl bg-[#3A352F] text-[#FAF9F6] text-[13px]">Add</button>
                </span>
              )}
          </div>

          <p className={`${label} mt-5 mb-2`}>Took anything?</p>
          {yours.length > 0 && (
            <>
              <p className="text-[11px] text-muted-foreground mb-1.5">Yours</p>
              <div className="flex flex-wrap gap-1.5 mb-2.5">
                {yours.map((r) => { const t = took.find((x) => x.key === `r:${r.id}`); return <button key={r.id} type="button" aria-pressed={!!t} onClick={() => pickYours(r)} className={chipCls(!!t)}>{t ? tookText(t, { short: true }) : r.name}</button>; })}
              </div>
            </>
          )}
          <p className="text-[11px] text-muted-foreground mb-1.5">Common</p>
          <div className="flex flex-wrap gap-1.5">
            {[...COMMON_MEDS, ...usedBefore].map((m) => { const t = took.find((x) => x.key === `c:${m.name.toLowerCase()}`); return <button key={m.name} type="button" aria-pressed={!!t} onClick={() => pickCommon(m)} className={chipCls(!!t)}>{t ? tookText(t, { short: true }) : m.name}</button>; })}
            {took.filter((t) => t.key.startsWith("o:")).map((t) => <button key={t.key} type="button" aria-pressed onClick={() => setEditing(t.key)} className={chipCls(true)}>{tookText(t, { short: true })}</button>)}
            {other == null
              ? <button type="button" onClick={() => setOther("")} className="px-3 py-1.5 rounded-full text-[12.5px] border border-dashed border-[#C6B3A2] text-[#A7773F]">+ Add a medicine</button>
              : (
                <span className="flex gap-1.5 w-full mt-1">
                  <input autoFocus value={other} onChange={(e) => setOther(e.target.value)} placeholder="Medicine name" className="flex-1 min-w-0 rounded-xl border border-border bg-card px-3 py-2 text-[16px] md:text-[13px] outline-none focus:border-[#3A352F]" />
                  <button type="button" onClick={() => { const n = other.trim(); if (n) { const key = `o:${n.toLowerCase()}`; if (!isOn(key)) setTook((l) => [...l, { key, name: n, generic: "", strength: "", count: 1, unit: "tablets", when: "now", save: false }]); setEditing(key); } setOther(null); }} className="px-3.5 rounded-xl bg-[#3A352F] text-[#FAF9F6] text-[13px]">Add</button>
                </span>
              )}
          </div>

          {ed && (
            <div className="mt-3 rounded-2xl border border-border bg-card p-3.5">
              <div className="flex items-start">
                <div className="flex-1 min-w-0">
                  <p className="font-heading text-[18px] text-foreground leading-tight">{ed.name}</p>
                  {ed.generic && <p className="text-[11.5px] text-muted-foreground">{ed.generic}</p>}
                </div>
                <button type="button" onClick={() => remove(ed.key)} className="text-[12px] text-muted-foreground inline-flex items-center gap-1"><Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />Remove</button>
              </div>
              {edMeta?.strengths?.length > 1 && (
                <>
                  <p className={`${label} mt-3 mb-1.5`}>Strength</p>
                  <div className="flex flex-wrap gap-1.5">{edMeta.strengths.map((s) => <button key={s} type="button" aria-pressed={ed.strength === s} onClick={() => upd(ed.key, { strength: s })} className={chipCls(ed.strength === s)}>{s}</button>)}</div>
                </>
              )}
              {!edMeta?.strengths?.length && !ed.routine_id && (
                <div className="flex gap-2 mt-3">
                  <label className="flex-1 min-w-0">
                    <span className={`${label} block mb-1.5`}>Strength <span className="normal-case tracking-normal">(optional)</span></span>
                    <input value={ed.strength} onChange={(e) => upd(ed.key, { strength: e.target.value })} placeholder="e.g. 500 mg" className="w-full rounded-xl border border-border bg-background px-3 py-2 text-[16px] md:text-[13px] outline-none focus:border-[#3A352F]" />
                  </label>
                  {ed.key.startsWith("o:") && (
                    <label className="flex-1 min-w-0">
                      <span className={`${label} block mb-1.5`}>Generic <span className="normal-case tracking-normal">(optional)</span></span>
                      <input value={ed.generic || ""} onChange={(e) => upd(ed.key, { generic: e.target.value })} placeholder="e.g. famotidine" className="w-full rounded-xl border border-border bg-background px-3 py-2 text-[16px] md:text-[13px] outline-none focus:border-[#3A352F]" />
                    </label>
                  )}
                </div>
              )}
              <p className={`${label} mt-3 mb-1.5`}>How many</p>
              <div className="flex items-center gap-3">
                <button type="button" aria-label="Fewer" onClick={() => upd(ed.key, { count: Math.max(1, (Number(ed.count) || 1) - 1) })} className="w-9 h-9 rounded-full border border-border bg-background flex items-center justify-center"><Minus className="w-4 h-4" /></button>
                <span className="font-heading text-[24px] text-foreground w-8 text-center" aria-live="polite">{ed.count}</span>
                <button type="button" aria-label="More" onClick={() => upd(ed.key, { count: (Number(ed.count) || 0) + 1 })} className="w-9 h-9 rounded-full border border-border bg-background flex items-center justify-center"><Plus className="w-4 h-4" /></button>
                <span className="text-[12.5px] text-muted-foreground">{ed.unit}</span>
              </div>
              {Number(ed.count) > 1 && totalAmount(ed.strength, ed.count) && <p className="text-[12px] text-muted-foreground mt-1.5">That's {totalAmount(ed.strength, ed.count)} in all.</p>}
              <p className={`${label} mt-3 mb-1.5`}>When</p>
              <div className="flex items-center gap-1.5">
                <button type="button" aria-pressed={ed.when === "now"} onClick={() => upd(ed.key, { when: "now" })} className={chipCls(ed.when === "now")}>Now</button>
                {ed.when === "now"
                  ? <button type="button" onClick={() => { const d = new Date(Date.now() - 60 * 60000); upd(ed.key, { when: hhmm(d) }); }} className={chipCls(false)}>Earlier…</button>
                  : <input type="time" value={ed.when} onChange={(e) => upd(ed.key, { when: e.target.value || "now" })} className="rounded-full border border-[#C6B3A2] bg-[#E8E2DA] px-3 py-1 text-[13px] outline-none" />}
              </div>
              {ed.ck && (
                <>
                  <p className={`${label} mt-3 mb-1.5`}>How bad?</p>
                  <div className="flex flex-wrap gap-1.5">
                    {(SCALES[ed.ck.scale || "level"] || SCALES.level).values.map((v, i) => {
                      const nm = (SCALES[ed.ck.scale || "level"] || SCALES.level).names[i]; const on = ed.level === v;
                      return <button key={v} type="button" aria-pressed={on} onClick={() => upd(ed.key, { level: on ? null : v })} className={`px-3 py-1.5 rounded-full text-[12.5px] border ${on ? "bg-[#3A352F] border-[#3A352F] text-[#FAF9F6]" : "bg-background border-border text-foreground"}`}>{nm}</button>;
                    })}
                  </div>
                  {(ed.ck.triggers || []).length > 0 && (
                    <>
                      <p className={`${label} mt-3 mb-1.5`}>Possible triggers</p>
                      <div className="flex flex-wrap gap-1.5">
                        {ed.ck.triggers.map((tr) => { const on = (ed.triggers || []).includes(tr); return <button key={tr} type="button" aria-pressed={on} onClick={() => upd(ed.key, { triggers: on ? ed.triggers.filter((x) => x !== tr) : [...(ed.triggers || []), tr] })} className={chipCls(on)}>{tr}</button>; })}
                      </div>
                    </>
                  )}
                </>
              )}
              {last && <p className="mt-3 rounded-xl bg-[#F3EDE6] px-3 py-2 text-[12px] text-foreground">Last {ed.name}: {agoText(last.at)} ({last.text.replace(`${ed.name} `, "") || last.text})</p>}
              {ed.key.startsWith("o:") && (
                <button type="button" role="switch" aria-checked={!!ed.save} onClick={() => upd(ed.key, { save: !ed.save })} className="mt-3 w-full flex items-center gap-3 text-left">
                  <span className="flex-1 text-[13px] text-foreground">Save to My medicines<span className="block text-[11px] text-muted-foreground">So it's one tap next time, under Yours</span></span>
                  <span className={`w-9 h-[22px] rounded-full relative flex-shrink-0 ${ed.save ? "bg-[#3A352F]" : "bg-[#DDD5CB]"}`}><span className={`absolute top-[3px] w-4 h-4 rounded-full bg-[#FAF9F6] transition-all ${ed.save ? "left-[17px]" : "left-[3px]"}`} /></span>
                </button>
              )}
              <button type="button" onClick={() => setEditing(null)} className="mt-3 px-4 py-2 rounded-full bg-[#3A352F] text-[#FAF9F6] text-[13px]">Done</button>
            </div>
          )}

          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Note (optional)"
            className="mt-4 w-full rounded-xl border border-border bg-card px-3 py-2.5 text-[16px] md:text-[13.5px] text-foreground outline-none focus:border-[#3A352F] resize-none" />

          <div className="flex items-center gap-2 mt-4">
            <button type="button" onClick={save} disabled={busy} className="px-6 py-2.5 rounded-full bg-[#3A352F] text-[#FAF9F6] text-[14px] font-medium disabled:opacity-60">{busy ? "Saving…" : "Save"}</button>
            <button type="button" onClick={close} className="px-4 py-2 text-muted-foreground text-[14px]">Cancel</button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

// ---- history -------------------------------------------------------------------------------
export function FeelHistory({ logs, meds = [], onClose, onLog, onExport, onDelete, onDeleteEntry }) {
  const [span, setSpan] = useState("week");
  const days = span === "week" ? 7 : 30;
  const keys = Array.from({ length: days }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - (days - 1 - i)); return dayKey(d); });
  const inSpan = logs.filter((l) => feelDay(l) >= keys[0]);
  const avgOn = (k) => { const v = logs.filter((l) => feelDay(l) === k && l.level != null).map((l) => Number(l.level)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0; };
  const tagCount = {}; inSpan.forEach((l) => (l.tags || []).forEach((t) => { tagCount[t] = (tagCount[t] || 0) + 1; }));
  const topTags = Object.entries(tagCount).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const tookCount = {}; inSpan.forEach((l) => (l.took || []).forEach((t) => { tookCount[t.name] = (tookCount[t.name] || 0) + 1; }));
  const topTook = Object.entries(tookCount).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const feelIds = new Set(logs.map((l) => l.id));
  const items = [
    ...logs.map((l) => ({ at: l.at, l })),
    ...meds.flatMap((r) => (r.entries || []).filter((e) => !(e.from_feel && feelIds.has(e.from_feel))).map((e) => ({ at: e.at, r, e }))),
  ].sort((a, b) => String(b.at).localeCompare(String(a.at)));

  return (
    <Sheet label="How I feel" onClose={onClose}>
      {(close) => (
        <div className="pb-2">
          <div className="flex items-start mt-1 mb-3">
            <h2 className="flex-1 font-heading text-[22px] text-foreground">How I feel</h2>
            <button type="button" onClick={close} aria-label="Close" className="p-1 -mr-1 text-muted-foreground"><X className="w-5 h-5" strokeWidth={1.5} /></button>
          </div>
          <div className="flex items-center gap-4 border-b border-border mb-3 text-[13px]">
            {[["week", "Week"], ["month", "Month"]].map(([k, l]) => (
              <button key={k} type="button" onClick={() => setSpan(k)} className={`pb-2 -mb-px border-b-2 ${span === k ? "border-[#3A352F] text-foreground" : "border-transparent text-muted-foreground"}`}>{l}</button>
            ))}
            <button type="button" onClick={() => { close(); setTimeout(onExport, 280); }} className="ml-auto pb-2 text-[#A7773F] inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" strokeWidth={1.6} />Export PDF</button>
          </div>
          <div className="rounded-2xl border border-border bg-card p-3.5">
            <div className="flex items-end gap-[3px] h-16" role="img" aria-label={`How you felt each day over the last ${days} days`}>
              {keys.map((k) => { const v = avgOn(k); return <div key={k} className="flex-1 rounded-[3px]" style={{ height: v ? `${(v / 5) * 100}%` : 3, background: v ? feelColor(Math.round(v)) : "#EFE8DF" }} />; })}
            </div>
            {span === "week" && <div className="flex gap-[3px] mt-1">{keys.map((k) => <span key={k} className="flex-1 text-center text-[10px] text-muted-foreground">{"SMTWTFS"[new Date(`${k}T12:00:00`).getDay()]}</span>)}</div>}
            <p className="text-[12px] text-foreground mt-2.5">{topTags.length ? topTags.map(([t, n]) => `${t} ${n}`).join(" · ") : "No tags yet"}</p>
            {topTook.length > 0 && <p className="text-[11.5px] text-muted-foreground mt-0.5">Took: {topTook.map(([t, n]) => `${t} ${n}×`).join(" · ")}</p>}
          </div>

          <p className={`${label} mt-5 mb-1.5`}>History</p>
          {items.length === 0 ? <p className="text-[13px] text-muted-foreground">Nothing logged yet.</p> : (
            <div className="rounded-2xl border border-border bg-card px-3.5">
              {items.slice(0, 80).map(({ l, r, e }, i) => r ? (
                <div key={`m-${e.id}`} className={`flex items-start gap-2 py-2.5 ${i ? "border-t border-border/70" : ""}`}>
                  <div className="flex-1 min-w-0 text-[13px]">
                    <p className="text-foreground">
                      {new Date(e.at).toLocaleDateString("en-US", { month: "short", day: "numeric" })} {timeOf(e.at)} · {r.name}{e.dose ? ` ${e.dose} ${r.med?.dose_unit || ""}`.trimEnd() : ""}
                      {e.level != null && <span className="ml-1.5 text-[11px] px-2 py-0.5 rounded-full bg-[#F3E8D6] text-[#8A5F27]">{levelLabel(r.checkin?.scale || "level", e.level)}</span>}
                    </p>
                    {[(e.symptoms || []).join(", "), (e.triggers || []).join(", ").toLowerCase()].filter(Boolean).length > 0 && <p className="text-[12px] text-muted-foreground">{[(e.symptoms || []).join(", "), (e.triggers || []).join(", ").toLowerCase()].filter(Boolean).join(" · ")}</p>}
                    {e.note && <p className="text-[12px] italic text-muted-foreground">“{e.note}”</p>}
                  </div>
                  {onDeleteEntry && <button type="button" onClick={() => onDeleteEntry(r, e)} aria-label="Delete entry" className="p-1 text-muted-foreground hover:text-foreground"><Trash2 className="w-4 h-4" strokeWidth={1.4} /></button>}
                </div>
              ) : (
                <div key={l.id || i} className={`flex items-start gap-2 py-2.5 ${i ? "border-t border-border/70" : ""}`}>
                  <div className="flex-1 min-w-0 text-[13px]">
                    <p className="text-foreground">
                      {new Date(l.at).toLocaleDateString("en-US", { month: "short", day: "numeric" })} {timeOf(l.at)}
                      {l.level != null && <span className="ml-1.5 text-[11px] px-2 py-0.5 rounded-full bg-[#EFEBE6] text-[#5E5249]">{feelName(l.level)}</span>}
                    </p>
                    {(l.tags || []).length > 0 && <p className="text-[12px] text-muted-foreground">{l.tags.join(", ")}</p>}
                    {(l.took || []).length > 0 && <p className="text-[12px] text-muted-foreground">{l.took.map(tookText).join(" · ")}</p>}
                    {l.note && <p className="text-[12px] italic text-muted-foreground">“{l.note}”</p>}
                  </div>
                  <button type="button" onClick={() => onDelete(l)} aria-label="Delete entry" className="p-1 text-muted-foreground hover:text-foreground"><Trash2 className="w-4 h-4" strokeWidth={1.4} /></button>
                </div>
              ))}
            </div>
          )}
          <button type="button" onClick={() => { close(); setTimeout(onLog, 280); }} className="mt-4 w-full h-11 rounded-full bg-[#3A352F] text-[#FAF9F6] text-[14px]">Log how I feel</button>
        </div>
      )}
    </Sheet>
  );
}

// ---- the row at the top of Routines --------------------------------------------------------
export function FeelRow({ logs, onLog, onOpen, onExport }) {
  const today = dayKey();
  const t = logs.find((l) => feelDay(l) === today);
  const sub = t ? `Today: ${[t.level != null ? feelName(t.level) : "", (t.tags || []).slice(0, 2).join(", ").toLowerCase()].filter(Boolean).join(" · ") || "logged"}` : "Log how you're feeling";
  return (
    <div className="bg-card/60 border border-border/70 rounded-2xl flex items-center gap-3 pl-3.5 pr-2.5 py-3 mb-2.5">
      <button type="button" onClick={onOpen} className="flex-1 min-w-0 flex items-center gap-3 text-left">
        <span className="w-8 h-8 rounded-[10px] flex items-center justify-center flex-shrink-0 bg-[#F3EDE6] text-[#A7773F]"><Heart className="w-[17px] h-[17px]" strokeWidth={1.7} /></span>
        <span className="flex-1 min-w-0">
          <span className="block font-heading text-[16.5px] text-foreground leading-tight">How I feel</span>
          <span className="block text-[11.5px] text-muted-foreground truncate mt-0.5">{sub}</span>
        </span>
      </button>
      <button type="button" onClick={onExport} className="text-[12.5px] text-[#A7773F] px-1.5 py-1">Export</button>
      <button type="button" onClick={onLog} className="text-[12.5px] px-3.5 py-1.5 rounded-full bg-[#3A352F] text-[#FAF9F6] flex-shrink-0">Log</button>
    </div>
  );
}

// ---- Home: a small check-in card until today is logged -------------------------------------
export function FeelHomeCard({ logs, onPick }) {
  const today = dayKey();
  if (logs.some((l) => feelDay(l) === today)) return null;
  return (
    <div className="bg-card border border-border rounded-2xl px-4 py-3">
      <p className="text-[13px] text-foreground flex items-center gap-2"><Heart className="w-4 h-4 text-[#A7773F]" strokeWidth={1.7} />How are you feeling today?</p>
      <div className="grid grid-cols-5 gap-1.5 mt-2.5">
        {FEEL_LEVELS.map((l) => (
          <button key={l.v} type="button" onClick={() => onPick(l.v)} aria-label={l.name} className="rounded-xl border border-border bg-background py-1.5">
            <FeelFace v={l.v} size={26} className="mx-auto" />
            <span className="block text-[9.5px] text-muted-foreground mt-0.5">{l.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

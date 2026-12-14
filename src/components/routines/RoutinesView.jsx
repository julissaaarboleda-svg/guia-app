import { useState, useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { ent } from "@/lib/freshEntities";
import { Plus, Check, ArrowLeft, X, Trash2, Flame, Upload, Link2, Loader2, EyeOff, FileText, HeartPulse, ChevronDown, Home as HomeIcon } from "lucide-react";
import {
  ROUTINE_COLORS, SLOTS, DAY_LETTERS, colorOf, dayKey, isScheduled, doneOn, completeOn,
  scheduleLabel, streaks, completionRate, weekDays, toggleStep, stepsFor, stepOn, daysLabel, setAllToday, combineRoutines,
} from "@/lib/routines";
import UpkeepSection from "@/components/routines/UpkeepSection";
import { EveryPicker } from "@/components/routines/UpkeepSheet";
import DateInput from "@/components/DateInput";
import { firstDue } from "@/lib/upkeep";
import LogSheet, { MedFields, CheckinFields, Switch } from "@/components/routines/HealthParts";
import HealthExport from "@/components/routines/HealthExport";
import { useAuth } from "@/lib/AuthContext";
import { TYPES, typeOf, iconFor, byDayOrder } from "@/lib/routineTypes";
import { dueLabel } from "@/lib/upkeep";
import { medLabel, setOf, weekCount, countSince, countOn, topOf, usualTime, whenLabel, levelLabel, levelTone, entryDay } from "@/lib/health";

const newId = () => Math.random().toString(36).slice(2, 10);
const fmtTime = (t) => { const [h, m] = String(t).split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
const blank = () => ({ name: "", color: "cognac", slot: "morning", days: null, steps: [] });
// A routine saved without steps gets one hidden step, so it works as a single check everywhere.
const isSimple = (r) => (r.steps || []).length === 1 && !!r.steps[0].implicit;
const toForm = (r) => ({ ...r, steps: (r.steps || []).filter((st) => !st.implicit), _implicitId: (r.steps || []).find((st) => st.implicit)?.id, _isMed: !!r.med, _ask: !!r.checkin });
const label = "text-[10.5px] font-semibold tracking-[0.14em] uppercase text-muted-foreground";
const FIELD = "w-full bg-card border border-border rounded-xl px-3 py-2.5 text-sm text-foreground outline-none focus:border-[#A7773F]";

function Tick({ on, color }) {
  return (
    <span className="w-[22px] h-[22px] rounded-full flex items-center justify-center flex-shrink-0 transition-colors"
      style={on ? { background: color, border: `1.5px solid ${color}` } : { border: "1.5px solid #CDBFA8" }}>
      {on && <Check className="w-3 h-3 text-white" strokeWidth={2.6} />}
    </span>
  );
}

export default function RoutinesView({ addSignal = 0 }) {
  const [routines, setRoutines] = useState([]);
  const [upkeep, setUpkeep] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [openId, setOpenId] = useState(null);
  const [form, setForm] = useState(null); // { ...routine } while adding/editing
  const today = dayKey();
  const fileRef = useRef(null);
  const [reading, setReading] = useState(false);
  const [importErr, setImportErr] = useState("");
  const [found, setFound] = useState(null); // routines read from a file, waiting for review
  const [logFor, setLogFor] = useState(null); // { id, checkinOnly } while the log sheet is open
  const [exportOpen, setExportOpen] = useState(false);
  const { user } = useAuth() || {};
  const [openGroups, setOpenGroups] = useState(null); // which type groups are open; null = the busiest one

  const [linkOpen, setLinkOpen] = useState(false);
  const [link, setLink] = useState("");
  const readFile = async (file, url) => {
    if (!file && !url) return;
    if (file && file.size > 4 * 1024 * 1024) { setImportErr("That file is over 4 MB. Try a smaller PDF or a screenshot."); return; }
    setImportErr(""); setReading(true);
    try {
      const res = await base44.integrations.Core.ImportFinanceFile(url ? { url, mode: "routine" } : { file, mode: "routine" });
      const list = (res.routines || []).map((r, i) => ({
        ...r, include: true,
        color: ROUTINE_COLORS[i % ROUTINE_COLORS.length].key,
        days: r.days && r.days.length && r.days.length < 7 ? r.days : null,
        steps: r.steps.map((st) => ({ id: newId(), text: st.text, note: st.note || "", days: st.days || null })),
      }));
      if (!list.length) setImportErr(url ? "No routine steps were found on that page." : "No routine steps were found in that file.");
      else if (url) setLinkOpen(false);
      else if (list.length === 1) setForm(list[0]);
      else setFound(list);
    } catch (err) {
      setImportErr(err.message || "Couldn't read that file. Try again.");
    }
    setReading(false);
  };
  const saveFound = async () => {
    for (const r of found.filter((x) => x.include)) {
      await ent.Routine.create({ name: r.name, color: r.color, slot: r.slot, days: r.days, steps: r.steps, log: {}, best_streak: 0 });
    }
    setFound(null); load();
  };
  const importBtn = (
    <>
      <input ref={fileRef} type="file" accept="application/pdf,image/*,image/heic,image/heif,.heic,.heif,.txt" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; readFile(f); }} />
      <span className="inline-flex items-center gap-4 flex-wrap">
        <button type="button" disabled={reading} onClick={() => fileRef.current?.click()}
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#A7773F] disabled:opacity-60">
          {reading ? <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} /> : <Upload className="w-4 h-4" strokeWidth={1.5} />}
          {reading ? "Reading…" : "Import from a file"}
        </button>
        {!reading && (
          <button type="button" onClick={() => setLinkOpen((v) => !v)} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#A7773F]">
            <Link2 className="w-4 h-4" strokeWidth={1.5} /> From a link
          </button>
        )}
      </span>
      {linkOpen && (
        <span className="flex gap-2 w-full mt-2">
          <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="Paste a link to a routine" inputMode="url" autoCapitalize="none"
            className="flex-1 min-w-0 bg-card border border-border rounded-xl px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-[#A7773F]" />
          <button type="button" disabled={reading || !link.trim()} onClick={() => readFile(null, link.trim())}
            className="px-4 rounded-xl bg-[#A7773F] text-[#F7F3EC] text-sm disabled:opacity-50">{reading ? "Reading…" : "Read"}</button>
        </span>
      )}
    </>
  );

  // A failed refresh keeps what's on screen and tries once more, instead of emptying the list.
  const loadUpkeep = () => ent.Upkeep.list("created_date").then((l) => setUpkeep(l || [])).catch(() => {});
  const load = async (tries = 2) => {
    loadUpkeep();
    try {
      const list = await ent.Routine.list("created_date");
      setRoutines(list);
    } catch {
      if (tries > 1) { setTimeout(() => load(tries - 1), 1500); return; }
    }
    setLoaded(true);
  };
  useEffect(() => { load(); }, []);
  // Opened from Home with ?edit=<id>: jump straight into editing that routine.
  const editAsked = useRef(false);
  useEffect(() => {
    if (editAsked.current || !routines.length) return;
    let id = null;
    try { id = new URLSearchParams(window.location.search).get("edit"); } catch { /* ignore */ }
    if (!id) return;
    editAsked.current = true;
    const r = routines.find((x) => x.id === id);
    if (r) setForm(toForm(r));
  }, [routines]);
  useEffect(() => { if (addSignal) setForm(blank()); }, [addSignal]);

  const save = async (r, patch) => {
    setRoutines((list) => list.map((x) => (x.id === r.id ? { ...x, ...patch } : x)));
    try { await ent.Routine.update(r.id, patch); } catch { load(); }
  };
  const addEntry = (r, e) => {
    const fresh = routines.find((x) => x.id === r.id) || r;
    save(fresh, { entries: [e, ...(fresh.entries || [])].sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 500) });
  };
  const removeEntry = (r, id) => { if (confirm("Delete this entry?")) save(r, { entries: (r.entries || []).filter((e) => e.id !== id) }); };
  // A routine that asks how you feel: finishing it today opens a quick check-in (once a day).
  const maybeAsk = (r, log) => {
    if (!r.checkin || r.as_needed) return;
    if (!completeOn({ ...r, log }, today) || countOn(r, today) > 0) return;
    setTimeout(() => setLogFor({ id: r.id, checkinOnly: true }), 350);
  };
  const tick = (r, stepId) => {
    const next = { ...r, log: toggleStep(r, stepId, today) };
    const s = streaks(next);
    save(r, { log: next.log, best_streak: Math.max(Number(r.best_streak) || 0, s.longest) });
    maybeAsk(r, next.log);
  };

  // Tick every step at once (or clear them all if the routine is already done today).
  const setAll = (r, done) => {
    const log = setAllToday(r, done, today);
    const s = streaks({ ...r, log });
    save(r, { log, best_streak: Math.max(Number(r.best_streak) || 0, s.longest) });
    if (done) maybeAsk(r, log);
  };

  const submit = async () => {
    if (form.every_mode) {
      if (!form.name.trim()) return;
      const c = await ent.Upkeep.create({ name: form.name.trim(), area: form.slot === "home" ? "home" : "me", every: Number(form.every) || 1, unit: form.unit || "month", next_due: form.next_due || firstDue(), last_done: null, notes: (form.hint || "").trim(), history: [] });
      if (c?.id) setUpkeep((l) => [...l.filter((x) => x.id !== c.id), c]);
      setForm(null); loadUpkeep(); return;
    }
    let steps = (form.steps || []).filter((s) => s.text.trim()).map((s) => ({ id: s.id, text: s.text.trim(), note: (s.note || "").trim(), days: s.days && s.days.length && s.days.length < 7 ? s.days : null }));
    if (!form.name.trim()) return;
    if (!steps.length) steps = [{ id: form._implicitId || newId(), text: form.name.trim(), note: "", days: null, implicit: true }];
    const data = {
      name: form.name.trim(), hint: (form.hint || "").trim() || null, color: form.color, slot: form.slot,
      days: !form.as_needed && form.days && form.days.length && form.days.length < 7 ? form.days : null, steps,
      remind_at: form.as_needed ? null : form.remind_at || null, hide_home: !!form.hide_home,
      type: form.type || null,
      as_needed: !!form.as_needed, med: form._isMed ? { strength_unit: "mg", ...(form.med || {}), dose_unit: form.med?.dose_unit || ({ pill: "tablets", capsule: "capsules", inhaler: "puffs", injection: "doses", liquid: "mL", drops: "drops", spray: "sprays", cream: "applications", powder: "scoops", gummy: "gummies" }[form.med?.form] || "doses") } : null,
      checkin: form._ask ? { set: "blank", scale: "level", symptoms: [], triggers: [], ...(form.checkin || {}) } : null,
    };
    if (form.id) {
      await ent.Routine.update(form.id, data);
      setRoutines((list) => list.map((x) => (x.id === form.id ? { ...x, ...data } : x)));
      if (form._mergeFrom) {
        try { await ent.Routine.delete(form._mergeFrom); } catch { /* still saved */ }
        setRoutines((list) => list.filter((x) => x.id !== form._mergeFrom));
      }
    }
    else {
      const c = await ent.Routine.create({ ...data, log: {}, best_streak: 0 });
      if (c?.id) { setRoutines((list) => [...list.filter((x) => x.id !== c.id), c]); setOpenId(c.id); }
    }
    setForm(null); load();
  };
  const remove = async (id) => {
    if (!confirm("Delete this routine and its history?")) return;
    await ent.Routine.delete(id);
    setRoutines((list) => list.filter((x) => x.id !== id));
    setForm(null); setOpenId(null); load();
  };

  // History of logs and check-ins, newest first.
  const history = (r) => {
    const es = r.entries || [];
    if (!es.length) return null;
    const scale = r.checkin?.scale || "level";
    return (
      <div className="bg-card border border-border rounded-2xl px-4">
        {es.slice(0, 40).map((e) => {
          const tone = e.level != null ? levelTone(scale, e.level) : null;
          const bits = [(e.symptoms || []).join(", "), (e.triggers || []).join(", ").toLowerCase(), e.wx].filter(Boolean).join(" · ");
          return (
            <div key={e.id} className="py-2.5 border-b border-border/60 last:border-0 flex gap-2">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[13.5px] text-foreground">{whenLabel(e.at)}{e.dose ? ` · ${e.dose} ${r.med?.dose_unit || ""}` : ""}</span>
                  {tone && <span className="text-[10.5px] px-2 py-0.5 rounded-full" style={{ background: tone.bg, color: tone.fg }}>{levelLabel(scale, e.level)}</span>}
                </div>
                {bits && <p className="text-[11.5px] text-muted-foreground mt-0.5">{bits}</p>}
                {e.note && <p className="text-[12px] text-foreground/80 mt-0.5 italic">“{e.note}”</p>}
              </div>
              <button type="button" onClick={() => removeEntry(r, e.id)} aria-label="Delete entry" className="p-1 text-muted-foreground/60 self-start"><Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} /></button>
            </div>
          );
        })}
      </div>
    );
  };
  const logSheet = logFor && (() => {
    const r = routines.find((x) => x.id === logFor.id);
    return r ? <LogSheet key={`${r.id}-${logFor.checkinOnly}`} routine={r} checkinOnly={logFor.checkinOnly} onSave={(e) => addEntry(r, e)} onClose={() => setLogFor(null)} /> : null;
  })();
  const exportSheet = exportOpen && <HealthExport who={user?.full_name || ""} routines={routines.filter((r) => (r.entries || []).length || r.as_needed || r.med || r.checkin)} preselect={typeof exportOpen === "string" ? exportOpen : null} onClose={() => setExportOpen(false)} />;

  // ---------- form ----------
  if (form) {
    const set = (p) => setForm((f) => ({ ...f, ...p }));
    const setStep = (i, p) => set({ steps: form.steps.map((s, j) => (j === i ? { ...s, ...p } : s)) });
    const picking = Array.isArray(form.days);
    return (
      <div className="px-4 py-4 max-w-xl">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-heading text-[24px] text-foreground">{form.id ? "Edit routine" : "New routine"}</h2>
          <button onClick={() => setForm(null)} aria-label="Close" className="p-1 text-muted-foreground"><X className="w-5 h-5" strokeWidth={1.5} /></button>
        </div>
        <input value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="Name, e.g. Facial routine" className={FIELD} />
        <input value={form.hint || ""} onChange={(e) => set({ hint: e.target.value })} placeholder={form.every_mode ? "Notes (optional), e.g. filter size 20x25x1" : "Short reminder (optional), e.g. With breakfast"} className={`${FIELD} text-[13px] py-2 mt-2`} />

        {!form.every_mode && <>
        <p className={`${label} mt-4 mb-2`}>Color</p>
        <div className="flex gap-2 flex-wrap">
          {ROUTINE_COLORS.map((c) => (
            <button key={c.key} type="button" onClick={() => set({ color: c.key })}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-full border text-[12.5px] ${form.color === c.key ? "border-foreground/50 text-foreground" : "border-border text-muted-foreground"}`}>
              <span className="w-3.5 h-3.5 rounded-full" style={{ background: c.hex }} />{c.label}
            </button>
          ))}
        </div>

        </>}
        {!form.every_mode && <>
          <p className={`${label} mt-4 mb-2`}>Type</p>
          <div className="flex gap-2 flex-wrap">
            {TYPES.map((t) => {
              const on = (form.type || typeOf({ ...form, med: form._isMed ? form.med || {} : null })) === t.key;
              return (
                <button key={t.key} type="button" onClick={() => set({ type: t.key })}
                  className={`px-3.5 py-1.5 rounded-full text-[12.5px] border inline-flex items-center gap-1.5 ${on ? "bg-[#A7773F] border-[#A7773F] text-[#F7F3EC]" : "border-border text-muted-foreground"}`}>
                  <t.icon className="w-3.5 h-3.5" strokeWidth={1.8} />{t.label}
                </button>
              );
            })}
          </div>
        </>}
        <p className={`${label} mt-4 mb-2`}>When</p>
        <div className="flex gap-2 flex-wrap">
          {SLOTS.map(([k, l]) => (
            <button key={k} type="button" onClick={() => set({ slot: k, ...(form.slot === "home" ? { every_mode: false } : {}) })}
              className={`px-3.5 py-1.5 rounded-full text-[12.5px] border ${form.slot === k ? "bg-[#A7773F] border-[#A7773F] text-[#F7F3EC]" : "border-border text-muted-foreground"}`}>{l}</button>
          ))}
          {!form.id && (
            <button type="button" onClick={() => set({ slot: "home", every_mode: true, every: form.every || 1, unit: form.unit || "month", next_due: form.next_due || firstDue() })}
              className={`whitespace-nowrap px-3.5 py-1.5 rounded-full text-[12.5px] border ${form.slot === "home" ? "bg-[#A7773F] border-[#A7773F] text-[#F7F3EC]" : "border-border text-muted-foreground"}`}>Home upkeep</button>
          )}
        </div>

        <p className={`${label} mt-4 mb-2`}>Repeats</p>
        <div className="flex gap-2 mb-2 flex-wrap">
          <button type="button" onClick={() => set({ days: null, every_mode: false, as_needed: false, slot: form.slot === "home" ? "anytime" : form.slot })} className={`px-3.5 py-1.5 rounded-full text-[12.5px] border ${!picking && !form.every_mode && !form.as_needed ? "bg-[#A7773F] border-[#A7773F] text-[#F7F3EC]" : "border-border text-muted-foreground"}`}>Every day</button>
          <button type="button" onClick={() => set({ days: picking ? form.days : [1, 3, 5], every_mode: false, as_needed: false, slot: form.slot === "home" ? "anytime" : form.slot })} className={`px-3.5 py-1.5 rounded-full text-[12.5px] border ${picking && !form.every_mode && !form.as_needed ? "bg-[#A7773F] border-[#A7773F] text-[#F7F3EC]" : "border-border text-muted-foreground"}`}>Pick days</button>
          {!form.id && <button type="button" onClick={() => set({ every_mode: true, as_needed: false, every: form.every || 1, unit: form.unit || "month", next_due: form.next_due || firstDue() })} className={`px-3.5 py-1.5 rounded-full text-[12.5px] border ${form.every_mode ? "bg-[#A7773F] border-[#A7773F] text-[#F7F3EC]" : "border-border text-muted-foreground"}`}>Every…</button>}
          <button type="button" onClick={() => set({ as_needed: true, every_mode: false, days: null, slot: form.slot === "home" ? "anytime" : form.slot })} className={`px-3.5 py-1.5 rounded-full text-[12.5px] border ${form.as_needed ? "bg-[#A7773F] border-[#A7773F] text-[#F7F3EC]" : "border-border text-muted-foreground"}`}>As needed</button>
        </div>
        {form.every_mode && (
          <div className="space-y-3">
            <EveryPicker every={form.every} unit={form.unit} onChange={(p) => set(p)} />
            <div><p className="text-[12px] text-muted-foreground mb-1.5">Next on</p><DateInput value={form.next_due || ""} onChange={(e) => set({ next_due: e.target.value })} /></div>
            <p className="text-[11.5px] text-muted-foreground">{form.slot === "home" ? "Shows in Home upkeep when it's due." : "Shows in Every so often when it's due."} It won't count toward today's steps or streaks.</p>
          </div>
        )}
        {form.as_needed && <p className="text-[11.5px] text-muted-foreground">Log it whenever you use it. It won't count toward today's steps or streaks.</p>}
        {picking && !form.every_mode && !form.as_needed && (
          <div className="flex gap-1.5">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => {
              const on = form.days.includes(d);
              return (
                <button key={d} type="button" onClick={() => set({ days: on ? form.days.filter((x) => x !== d) : [...form.days, d] })}
                  className={`w-9 h-9 rounded-full text-[12.5px] border ${on ? "bg-[#2E2A27] border-[#2E2A27] text-[#F7F3EC]" : "border-border text-muted-foreground"}`}>{DAY_LETTERS[d]}</button>
              );
            })}
          </div>
        )}

        {!form.every_mode && (
          <div className="mt-4 pt-4 border-t border-border/60 space-y-3">
            <div>
              <Switch on={!!form._isMed} onToggle={() => set({ _isMed: !form._isMed })} title="It's a medication or supplement" sub="Form, strength and dose, so it reads clearly and exports cleanly." />
              {form._isMed && <MedFields med={form.med} onChange={(m) => set({ med: m })} />}
            </div>
            <div>
              <Switch on={!!form._ask} onToggle={() => set({ _ask: !form._ask, checkin: form.checkin || (() => { const st = setOf("blank"); return { set: st.key, scale: st.scale, symptoms: [], triggers: [] }; })() })}
                title="Ask how I feel" sub={form.as_needed ? "When you log it: how bad, symptoms, triggers and a note. All optional." : "When you check it off: a quick rating, with Skip."} />
              {form._ask && <CheckinFields checkin={form.checkin} onChange={(c) => set({ checkin: c })} />}
            </div>
          </div>
        )}
        {!form.every_mode && !form.as_needed && <>
        <p className={`${label} mt-4 mb-2`}>Reminder</p>
        <div className="flex items-center gap-2 flex-wrap">
          <button type="button" onClick={() => set({ remind_at: null })} className={`px-3.5 py-1.5 rounded-full text-[12.5px] border ${!form.remind_at ? "bg-[#A7773F] border-[#A7773F] text-[#F7F3EC]" : "border-border text-muted-foreground"}`}>Off</button>
          <button type="button" onClick={() => set({ remind_at: form.remind_at || (form.slot === "evening" ? "21:00" : form.slot === "anytime" ? "12:00" : "07:00") })}
            className={`px-3.5 py-1.5 rounded-full text-[12.5px] border ${form.remind_at ? "bg-[#A7773F] border-[#A7773F] text-[#F7F3EC]" : "border-border text-muted-foreground"}`}>Remind me</button>
          {form.remind_at && (
            <input type="time" value={form.remind_at} onChange={(e) => set({ remind_at: e.target.value || null })}
              className="bg-secondary border border-input rounded-full px-3 py-1 text-[13px] text-foreground outline-none focus:border-ring" />
          )}
        </div>
        {form.remind_at && <p className="text-[11.5px] text-muted-foreground mt-1.5">Shows up with an alert in your calendar on the days above, once Calendar sync is on (Settings).</p>}

        <div className="flex items-center gap-3 mt-4 pt-4 border-t border-border/60">
          <div className="flex-1 min-w-0">
            <p className="text-[14px] text-foreground">Show on Home</p>
            <p className="text-[11.5px] text-muted-foreground">Off: track it here in Routines only. Reminders still come.</p>
          </div>
          <button type="button" role="switch" aria-checked={!form.hide_home} aria-label="Show on Home" onClick={() => set({ hide_home: !form.hide_home })}
            className="relative w-10 h-6 rounded-full flex-shrink-0 transition-colors" style={{ backgroundColor: !form.hide_home ? "#A7773F" : "#E7D9C6" }}>
            <span className="absolute top-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-all" style={{ left: !form.hide_home ? "18px" : "2px" }} />
          </button>
        </div>

        <p className={`${label} mt-4 mb-1`}>Steps · optional</p>
        {!form.steps.length && <p className="text-[12px] text-muted-foreground mb-2">No steps needed. It'll be one simple check each day.</p>}
        <div className="space-y-2">
          {form.steps.map((s, i) => (
            <div key={s.id} className="flex gap-2 items-start">
              <span className="text-xs text-muted-foreground w-4 pt-3 text-right">{i + 1}</span>
              <div className="flex-1 space-y-1.5">
                <input value={s.text} onChange={(e) => setStep(i, { text: e.target.value })} placeholder="Step, e.g. Cleanser or Shoulder press" className={FIELD} />
                <input value={s.note || ""} onChange={(e) => setStep(i, { note: e.target.value })} placeholder="How to (optional), e.g. with food · 3 × 10" className={`${FIELD} text-[13px] py-2`} />
                <div className="flex items-center gap-1 flex-wrap">
                  <span className="text-[11px] text-muted-foreground mr-1">{s.days && s.days.length ? "Only on" : "Every time · or only on"}</span>
                  {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                    const on = (s.days || []).includes(d);
                    return (
                      <button key={d} type="button" onClick={() => setStep(i, { days: on ? (s.days || []).filter((x) => x !== d) : [...(s.days || []), d] })}
                        className={`w-6 h-6 rounded-full text-[10.5px] border ${on ? "bg-[#2E2A27] border-[#2E2A27] text-[#F7F3EC]" : "border-border text-muted-foreground"}`}>{DAY_LETTERS[d]}</button>
                    );
                  })}
                </div>
              </div>
              <button type="button" onClick={() => set({ steps: form.steps.filter((_, j) => j !== i) })} aria-label="Remove step" className="p-2 mt-1 text-muted-foreground"><X className="w-4 h-4" strokeWidth={1.5} /></button>
            </div>
          ))}
        </div>
        <button type="button" onClick={() => set({ steps: [...form.steps, { id: newId(), text: "", note: "" }] })}
          className="mt-2 inline-flex items-center gap-1 text-[13px] font-medium text-[#A7773F]"><Plus className="w-4 h-4" strokeWidth={1.5} /> Add step</button>

        {form.id && routines.some((r) => r.id !== form.id) && !form._mergeFrom && (
          <div className="mt-5 bg-card border border-border rounded-2xl p-3.5">
            {!form._combining ? (
              <button type="button" onClick={() => set({ _combining: { otherId: "", days: [] } })} className="text-[13px] font-medium text-[#A7773F]">Combine with another routine</button>
            ) : (
              <>
                <p className="text-[13px] text-foreground mb-2">Fold another routine into this one. Shared steps appear once; its extra steps only show on the days you pick.</p>
                <select value={form._combining.otherId} onChange={(e) => set({ _combining: { ...form._combining, otherId: e.target.value } })}
                  className="w-full bg-background border border-border rounded-lg px-2 py-2 text-[13px] mb-2">
                  <option value="">Choose a routine</option>
                  {routines.filter((r) => r.id !== form.id).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
                <p className="text-[11.5px] text-muted-foreground mb-1.5">Its extra steps happen on</p>
                <div className="flex gap-1.5 mb-3">
                  {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                    const on = form._combining.days.includes(d);
                    return <button key={d} type="button" onClick={() => set({ _combining: { ...form._combining, days: on ? form._combining.days.filter((x) => x !== d) : [...form._combining.days, d] } })}
                      className={`w-8 h-8 rounded-full text-[12px] border ${on ? "bg-[#2E2A27] border-[#2E2A27] text-[#F7F3EC]" : "border-border text-muted-foreground"}`}>{DAY_LETTERS[d]}</button>;
                  })}
                </div>
                <div className="flex gap-4">
                  <button type="button" disabled={!form._combining.otherId || !form._combining.days.length}
                    onClick={() => { const other = routines.find((r) => r.id === form._combining.otherId); set({ steps: combineRoutines(form, other, form._combining.days), _mergeFrom: other.id, _combining: null }); }}
                    className="text-[13px] font-medium text-[#F7F3EC] bg-[#2E2A27] px-4 py-1.5 rounded-full disabled:opacity-40">Combine</button>
                  <button type="button" onClick={() => set({ _combining: null })} className="text-[13px] text-muted-foreground">Cancel</button>
                </div>
              </>
            )}
          </div>
        )}
        {form._mergeFrom && <p className="mt-4 text-[12.5px] text-[#8A5F27] bg-[#F3E8D6] rounded-lg px-3 py-2">Combined. Check the steps above, then Save. "{routines.find((r) => r.id === form._mergeFrom)?.name}" will be removed when you save.</p>}
        </>}

        <div className="flex items-center gap-4 mt-6">
          <button onClick={submit} disabled={!form.name.trim()}
            className="bg-[#A7773F] text-[#F7F3EC] px-6 py-2.5 rounded-full text-sm font-medium disabled:opacity-40">{form.every_mode ? "Save" : "Save routine"}</button>
          {form.id && <button onClick={() => remove(form.id)} className="inline-flex items-center gap-1 text-sm text-[#8F5F65]"><Trash2 className="w-4 h-4" strokeWidth={1.5} /> Delete</button>}
        </div>
      </div>
    );
  }

  // ---------- review routines found in a file ----------
  if (found) {
    const n = found.filter((r) => r.include).length;
    return (
      <div className="px-4 py-4 max-w-xl">
        <div className="flex items-center justify-between mb-1">
          <h2 className="font-heading text-[24px] text-foreground">Found {found.length} routines</h2>
          <button onClick={() => setFound(null)} aria-label="Close" className="p-1 text-muted-foreground"><X className="w-5 h-5" strokeWidth={1.5} /></button>
        </div>
        <p className="text-[12.5px] text-muted-foreground mb-3">Untick any you don't want. You can edit each one after saving.</p>
        {found.map((r, i) => (
          <div key={i} className="bg-card border border-border rounded-2xl px-4 py-3 mb-2" style={{ borderLeft: `4px solid ${colorOf(r)}`, opacity: r.include ? 1 : 0.5 }}>
            <button type="button" onClick={() => setFound(found.map((x, j) => (j === i ? { ...x, include: !x.include } : x)))} className="w-full flex items-center gap-3 text-left">
              <Tick on={r.include} color={colorOf(r)} />
              <span className="min-w-0">
                <span className="block font-heading text-[16px] text-foreground truncate">{r.name}</span>
                <span className="block text-[11.5px] text-muted-foreground">{SLOTS.find(([k]) => k === r.slot)?.[1]} · {scheduleLabel(r)}{isSimple(r) ? "" : ` · ${r.steps.length} steps`}</span>
              </span>
            </button>
            {!isSimple(r) && <p className="text-[12px] text-muted-foreground mt-1.5 ml-[34px] line-clamp-2">{r.steps.map((st) => st.text).join(" · ")}</p>}
          </div>
        ))}
        <button onClick={saveFound} disabled={!n} className="mt-3 bg-[#A7773F] text-[#F7F3EC] px-6 py-2.5 rounded-full text-sm font-medium disabled:opacity-40">Save {n} routine{n === 1 ? "" : "s"}</button>
      </div>
    );
  }

  // ---------- one routine ----------
  const open = routines.find((r) => r.id === openId);
  if (open && open.as_needed) {
    const c = colorOf(open);
    const es = open.entries || [];
    const recent = es.filter((e) => entryDay(e) >= dayKey(new Date(Date.now() - 29 * 864e5)));
    const trig = topOf(recent, "triggers"); const when = usualTime(recent);
    return (
      <div className="px-4 py-4 max-w-xl">
        <button onClick={() => setOpenId(null)} className="inline-flex items-center gap-1 text-[13px] text-muted-foreground mb-3"><ArrowLeft className="w-4 h-4" strokeWidth={1.5} /> Routines</button>
        <div className="flex items-baseline justify-between">
          <h2 className="font-heading text-[26px] text-foreground leading-tight">{open.name}</h2>
          <button onClick={() => setForm(toForm(open))} className="text-[13px] font-medium text-[#A7773F]">Edit</button>
        </div>
        <p className="font-heading italic text-[14px] text-muted-foreground mb-4">{SLOTS.find(([k]) => k === open.slot)?.[1] || "Anytime"} · as needed{open.med ? ` · ${medLabel(open.med)}` : ""}</p>
        <div className="grid grid-cols-3 gap-2 mb-4">
          <div className="rounded-2xl p-3 text-white" style={{ background: c }}><p className="font-heading text-[22px] leading-none">{weekCount(open)}</p><p className="text-[11px] opacity-85 mt-1">this week</p></div>
          <div className="rounded-2xl p-3 bg-card border border-border"><p className="font-heading text-[22px] leading-none">{countSince(open, 30)}</p><p className="text-[11px] text-muted-foreground mt-1">last 30 days</p></div>
          <div className="rounded-2xl p-3 bg-card border border-border min-w-0"><p className="text-[14px] leading-tight text-foreground truncate">{trig || when || "–"}</p><p className="text-[11px] text-muted-foreground mt-1">{trig ? "top trigger" : when ? "usually" : "pattern"}</p></div>
        </div>
        <div className="flex gap-2 mb-5">
          {weekDays().map((d) => {
            const k = dayKey(d); const n = countOn(open, k); const isToday = k === today;
            return (
              <div key={k} className="flex-1 text-center">
                <p className="text-[10.5px] text-muted-foreground">{DAY_LETTERS[d.getDay()]}</p>
                <span className="mx-auto mt-1 rounded-full w-8 h-8 max-w-full flex items-center justify-center text-[11.5px]"
                  style={n ? { background: c, color: "#fff" } : { border: `1.5px solid ${isToday ? "#2E2A27" : "#E4DACB"}` }}>{n || ""}</span>
              </div>
            );
          })}
        </div>
        <div className="flex gap-2 mb-4">
          <button type="button" onClick={() => setExportOpen(open.id)} className="flex-1 h-11 rounded-xl border border-border text-[14px] text-foreground inline-flex items-center justify-center gap-1.5"><FileText className="w-4 h-4" strokeWidth={1.6} />Export</button>
          <button type="button" onClick={() => setLogFor({ id: open.id })} className="flex-1 h-11 rounded-xl text-white text-[14px]" style={{ background: c }}>Log</button>
        </div>
        <p className={`${label} mb-1.5`}>History</p>
        {history(open) || <p className="text-[13px] text-muted-foreground">Nothing logged yet. Tap Log when you use it.</p>}
        {logSheet}{exportSheet}
      </div>
    );
  }
  if (open) {
    const c = colorOf(open);
    const s = streaks(open);
    const month = completionRate(open, new Date(new Date().getFullYear(), new Date().getMonth(), 1));
    const todayOn = isScheduled(open);
    const ids = new Set(open.log?.[today] || []);
    return (
      <div className="px-4 py-4 max-w-xl">
        <button onClick={() => setOpenId(null)} className="inline-flex items-center gap-1 text-[13px] text-muted-foreground mb-3"><ArrowLeft className="w-4 h-4" strokeWidth={1.5} /> Routines</button>
        <div className="flex items-baseline justify-between">
          <h2 className="font-heading text-[26px] text-foreground leading-tight">{open.name}</h2>
          <button onClick={() => setForm(toForm(open))} className="text-[13px] font-medium text-[#A7773F]">Edit</button>
        </div>
        <p className="font-heading italic text-[14px] text-muted-foreground mb-4">{SLOTS.find(([k]) => k === open.slot)?.[1] || "Anytime"} · {scheduleLabel(open).toLowerCase()}{open.remind_at ? ` · reminder ${fmtTime(open.remind_at)}` : ""}</p>

        <div className="grid grid-cols-3 gap-2 mb-4">
          <div className="rounded-2xl p-3 text-white" style={{ background: c }}>
            <p className="font-heading text-[22px] leading-none flex items-center gap-1"><Flame className="w-4 h-4" strokeWidth={1.8} />{s.current}</p>
            <p className="text-[11px] opacity-85 mt-1">{open.days ? "in a row" : "day streak"}</p>
          </div>
          <div className="rounded-2xl p-3 bg-card border border-border"><p className="font-heading text-[22px] leading-none">{s.longest}</p><p className="text-[11px] text-muted-foreground mt-1">longest</p></div>
          <div className="rounded-2xl p-3 bg-card border border-border"><p className="font-heading text-[22px] leading-none">{month.sched ? `${month.pct}%` : "–"}</p><p className="text-[11px] text-muted-foreground mt-1">this month</p></div>
        </div>

        <div className="flex gap-2 mb-5">
          {weekDays().map((d) => {
            const k = dayKey(d); const sched = isScheduled(open, d); const fin = completeOn(open, k); const isToday = k === today;
            return (
              <div key={k} className="flex-1 text-center">
                <p className="text-[10.5px] text-muted-foreground">{DAY_LETTERS[d.getDay()]}</p>
                <span className="block mx-auto mt-1 rounded-full w-8 h-8 max-w-full"
                  style={fin ? { background: c } : { border: `1.5px ${sched ? "solid" : "dashed"} ${isToday ? "#2E2A27" : "#E4DACB"}` }} />
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between mb-1.5">
          <p className={label}>{isSimple(open) ? (todayOn ? "Today" : "Not scheduled today") : todayOn ? "Today's steps" : "Steps · not scheduled today"}</p>
          {stepsFor(open).length > 1 && (completeOn(open, today)
            ? <button onClick={() => setAll(open, false)} className="text-[12.5px] text-muted-foreground">Clear all</button>
            : <button onClick={() => setAll(open, true)} className="inline-flex items-center gap-1 text-[12.5px] font-medium px-3 py-1 rounded-full text-white" style={{ background: c }}><Check className="w-3.5 h-3.5" strokeWidth={2.4} /> Complete all</button>)}
        </div>
        <div className="bg-card border border-border rounded-2xl px-4">
          {stepsFor(open).map((st) => {
            const on = ids.has(st.id);
            return (
              <button key={st.id} onClick={() => tick(open, st.id)} className="w-full flex items-center gap-3 py-3 border-b border-border/60 last:border-0 text-left">
                <Tick on={on} color={c} />
                <span className="min-w-0">
                  <span className={`block text-[14.5px] ${on ? "line-through text-muted-foreground" : "text-foreground"}`}>{st.text}</span>
                  {(st.note || st.days) && <span className="block text-[11.5px] text-muted-foreground">{[st.days && st.days.length ? daysLabel(st.days) : "", st.note].filter(Boolean).join(" · ")}</span>}
                </span>
              </button>
            );
          })}
        </div>
        {(open.steps || []).some((st) => !stepOn(st, new Date())) && (
          <div className="mt-3">
            <p className={`${label} mb-1`}>Not today</p>
            {(open.steps || []).filter((st) => !stepOn(st, new Date())).map((st) => (
              <p key={st.id} className="text-[13px] text-muted-foreground py-1">{st.text} <span className="text-[11px]">· {daysLabel(st.days)}</span></p>
            ))}
          </div>
        )}
        {completeOn(open, today) && <p className="text-[13px] text-[#566033] mt-3">All done for today.</p>}
        {open.med && !open.checkin && (
          <button type="button" onClick={() => setExportOpen(open.id)} className="mt-5 w-full h-11 rounded-xl border border-border text-[14px] text-foreground inline-flex items-center justify-center gap-1.5"><FileText className="w-4 h-4" strokeWidth={1.6} />Report for your doctor</button>
        )}
        {open.checkin && (
          <div className="mt-5">
            <div className="flex items-center justify-between mb-1.5">
              <p className={label}>How you felt</p>
              <span className="flex items-center gap-3">
                {(open.entries || []).length > 0 && <button type="button" onClick={() => setExportOpen(open.id)} className="text-[12.5px] text-muted-foreground inline-flex items-center gap-1"><FileText className="w-3.5 h-3.5" />Export</button>}
                <button type="button" onClick={() => setLogFor({ id: open.id, checkinOnly: true })} className="text-[12.5px] font-medium text-[#A7773F]">+ Check in</button>
              </span>
            </div>
            {history(open) || <p className="text-[13px] text-muted-foreground">When you finish this routine, you'll be asked how you feel.</p>}
          </div>
        )}
        {logSheet}{exportSheet}
      </div>
    );
  }

  // ---------- list ----------
  const dueToday = routines.filter((r) => isScheduled(r));
  const totalSteps = dueToday.reduce((t, r) => t + stepsFor(r).length, 0);
  const doneSteps = dueToday.reduce((t, r) => t + doneOn(r, today), 0);
  const left = dueToday.filter((r) => !completeOn(r, today)).length;

  return (
    <div className="px-4 pt-2 pb-4 max-w-2xl">
      {loaded && routines.length === 0 && (
        <div className="text-center py-10">
          <p className="font-heading text-[20px] text-foreground mb-1">Small steps, every day</p>
          <p className="text-sm text-muted-foreground mb-4">Build a facial routine, a workout, or anything you repeat.</p>
          <button onClick={() => setForm(blank())} className="bg-[#A7773F] text-[#F7F3EC] px-5 py-2.5 rounded-full text-sm font-medium">+ New routine</button>
          <div className="mt-4">{importBtn}</div>
          <p className="text-[11.5px] text-muted-foreground mt-1">A PDF, photo or link to a workout plan or skincare routine.</p>
          {importErr && <p className="text-[12.5px] text-[#8F5F65] mt-2">{importErr}</p>}
        </div>
      )}
      {loaded && routines.length === 0 && <div className="text-left"><UpkeepSection items={upkeep} setItems={setUpkeep} reload={loadUpkeep} /></div>}
      {routines.length > 0 && (
        <>
          {/* Today's progress, slim, with New beside it. */}
          <div className="flex items-center gap-3 mb-3">
            <div className="flex-1 min-w-0">
              {totalSteps > 0 ? (
                <>
                  <p className="text-[12.5px] text-muted-foreground truncate"><span className="text-foreground">Today</span> · {doneSteps} of {totalSteps} steps · {left ? `${left} left` : "all done"}</p>
                  <div className="h-1 rounded-full bg-[#EFE8DC] mt-1.5 overflow-hidden">
                    <div className="h-full rounded-full bg-[#A7773F] transition-all" style={{ width: `${Math.round((doneSteps / totalSteps) * 100)}%` }} />
                  </div>
                </>
              ) : <p className="text-[12.5px] text-muted-foreground">Nothing due today</p>}
            </div>
            <button type="button" data-tour="plan-new" onClick={() => setForm(blank())} aria-label="New routine"
              className="h-10 pl-3 pr-4 rounded-full bg-[#A7773F] text-white text-[13px] font-medium flex-shrink-0 inline-flex items-center gap-1 hover:opacity-90"><Plus className="w-4 h-4" strokeWidth={2} /> New</button>
          </div>
          {(() => {
            const daily = routines.filter((r) => !r.as_needed);
            const needed = routines.filter((r) => r.as_needed);
            const groups = TYPES.map((t) => {
              const list = daily.filter((r) => typeOf(r) === t.key);
              const due = list.filter((r) => isScheduled(r) && stepsFor(r).length);
              const done = due.filter((r) => completeOn(r, today));
              // What's left first, in the order of the day; finished and off-day ones sink.
              const rank = (r) => (isScheduled(r) && stepsFor(r).length ? (completeOn(r, today) ? 1 : 0) : 2);
              return { ...t, list: [...list].sort((a, b) => rank(a) - rank(b) || byDayOrder(a, b)), due, done };
            }).filter((g) => g.list.length);
            const openSet = openGroups || (() => { const g = [...groups].sort((a, b) => (b.due.length - b.done.length) - (a.due.length - a.done.length))[0]; return g ? [g.key] : []; })();
            const flip = (k) => setOpenGroups(openSet.includes(k) ? openSet.filter((x) => x !== k) : [...openSet, k]);
            const Head = ({ k, icon: I, bg, fg, title, sub, right }) => (
              <div className="flex items-center gap-3 pl-3.5 pr-2 py-3">
                <button type="button" onClick={() => flip(k)} aria-expanded={openSet.includes(k)} className="flex-1 min-w-0 flex items-center gap-3 text-left">
                  <span className="w-8 h-8 rounded-[10px] flex items-center justify-center flex-shrink-0" style={{ background: bg, color: fg }}><I className="w-[17px] h-[17px]" strokeWidth={1.7} /></span>
                  <span className="flex-1 min-w-0">
                    <span className="block font-heading text-[16.5px] text-foreground leading-tight">{title}</span>
                    {sub && <span className="block text-[11.5px] text-muted-foreground truncate mt-0.5">{sub}</span>}
                  </span>
                </button>
                {right}
                <button type="button" onClick={() => flip(k)} aria-label={openSet.includes(k) ? `Close ${title}` : `Open ${title}`} className="p-1.5 text-muted-foreground">
                  <ChevronDown className={`w-4 h-4 transition-transform ${openSet.includes(k) ? "rotate-180" : ""}`} />
                </button>
              </div>
            );
            const card = (r) => {
              const c = colorOf(r); const s = streaks(r); const sched = isScheduled(r);
              const n = stepsFor(r).length; const d = doneOn(r, today); const fin = sched && n > 0 && d >= n;
              const I = iconFor(r);
              const slotL = SLOTS.find(([k]) => k === r.slot)?.[1] || "Anytime";
              const dose = r.med?.dose ? `${r.med.dose} ${r.med.dose_unit || ""}`.trim() : "";
              const state = !sched ? "rest day" : fin ? "done today" : isSimple(r) ? "" : `${d} of ${n} steps`;
              return (
                <div key={r.id} className={`flex items-center gap-3 rounded-[14px] border pl-2.5 pr-1.5 py-2 transition-colors ${fin ? "bg-[#F6F3EC] border-border/50" : "bg-card border-border/70 hover:border-[#A7773F]/40"}`}>
                  <button onClick={() => setOpenId(r.id)} className="flex-1 min-w-0 flex items-center gap-3 text-left">
                    <span className="w-9 h-9 rounded-[11px] flex items-center justify-center flex-shrink-0" style={{ background: `${c}1A`, color: c }}><I className="w-[18px] h-[18px]" strokeWidth={1.6} /></span>
                    <span className="flex-1 min-w-0">
                      <span className="flex items-center gap-2">
                        <span className={`font-heading text-[15px] truncate ${fin ? "text-muted-foreground" : "text-foreground"}`}>{r.name}</span>
                        {s.current > 0 && <span className="text-[11px] font-medium px-1.5 py-0.5 rounded-full whitespace-nowrap inline-flex items-center gap-0.5" style={{ color: c, background: `${c}1F` }}><Flame className="w-3 h-3" strokeWidth={2} />{s.current}</span>}
                      </span>
                      <span className="block text-[11px] text-muted-foreground mt-0.5 truncate">
                        {[r.remind_at ? fmtTime(r.remind_at) : slotL, dose || (r.med ? medLabel(r.med) : ""), r.days?.length ? scheduleLabel(r) : "", state].filter(Boolean).join(" · ")}
                        {r.checkin && <HeartPulse className="inline w-3 h-3 ml-1 -mt-0.5 text-[#A77C81]" aria-label="Asks how you feel" />}
                      </span>
                      {r.hide_home && <span className="inline-flex items-center gap-1 mt-1 text-[10.5px] px-2 py-0.5 rounded-full bg-[#EFE8DC] text-[#6B635C]"><EyeOff className="w-3 h-3" />Hidden from Home</span>}
                    </span>
                  </button>
                  {n > 0 && sched && (
                    <button onClick={() => setAll(r, !fin)} aria-label={fin ? `Undo ${r.name}` : `Complete ${r.name}`} title={fin ? "Undo" : "Complete all steps"} className="p-1.5 flex-shrink-0">
                      <span className="w-8 h-8 rounded-full flex items-center justify-center transition-colors" style={fin ? { background: "#7D8A53" } : { border: `1.5px solid ${c}` }}>
                        <Check className="w-4 h-4" strokeWidth={2.2} style={{ color: fin ? "#fff" : c }} />
                      </span>
                    </button>
                  )}
                </div>
              );
            };
            const lastNeed = needed.map((r) => ({ r, e: (r.entries || [])[0] })).filter((x) => x.e).sort((a, b) => String(b.e.at).localeCompare(String(a.e.at)))[0];
            const upSoon = [...upkeep].sort((a, b) => String(a.next_due).localeCompare(String(b.next_due)));
            return (
              <div className="space-y-2.5">
                {groups.map((g) => (
                  <div key={g.key} className="bg-card/60 border border-border/70 rounded-2xl">
                    <Head k={g.key} icon={g.icon} bg={g.bg} fg={g.fg} title={g.label}
                      right={<span className="text-[12px] text-muted-foreground whitespace-nowrap">{g.due.length ? `${g.done.length} of ${g.due.length}` : `${g.list.length}`}</span>} />
                    {openSet.includes(g.key) && <div className="px-2.5 pb-2.5 space-y-1.5">{g.list.map(card)}</div>}
                  </div>
                ))}
                {needed.length > 0 && (
                  <div className="bg-card/60 border border-border/70 rounded-2xl">
                    <Head k="needed" icon={HeartPulse} bg="#EEF0E4" fg="#566033" title="As needed"
                      sub={lastNeed ? `${lastNeed.r.name} · ${whenLabel(lastNeed.e.at).toLowerCase()}${weekCount(lastNeed.r) ? ` · ${weekCount(lastNeed.r)} this week` : ""}` : needed.map((r) => r.name).join(", ")}
                      right={needed.length === 1 ? <button type="button" onClick={() => setLogFor({ id: needed[0].id })} aria-label={`Log ${needed[0].name}`} className="text-[12.5px] px-3 py-1.5 rounded-full border border-[#7D8A53] text-[#566033]">Log</button> : null} />
                    {openSet.includes("needed") && (
                      <div className="px-2.5 pb-2.5 space-y-1.5">
                        {needed.map((r) => {
                          const c = colorOf(r); const last = (r.entries || [])[0]; const wk = weekCount(r); const I = iconFor(r);
                          return (
                            <div key={r.id} className="flex items-center gap-3 rounded-[14px] border bg-card border-border/70 pl-2.5 pr-2 py-2">
                              <button onClick={() => setOpenId(r.id)} className="flex-1 min-w-0 flex items-center gap-3 text-left">
                                <span className="w-9 h-9 rounded-[11px] flex items-center justify-center flex-shrink-0" style={{ background: `${c}1A`, color: c }}><I className="w-[18px] h-[18px]" strokeWidth={1.6} /></span>
                                <span className="flex-1 min-w-0">
                                  <span className="block font-heading text-[15px] text-foreground truncate">{r.name}</span>
                                  <span className="block text-[11px] text-muted-foreground mt-0.5 truncate">{[r.med?.strength ? `${r.med.strength} ${r.med.strength_unit || ""}`.trim() : "", last ? `last ${whenLabel(last.at).toLowerCase()}` : "not logged yet", wk ? `${wk} this week` : ""].filter(Boolean).join(" · ")}</span>
                                </span>
                              </button>
                              <button type="button" onClick={() => setLogFor({ id: r.id })} aria-label={`Log ${r.name}`} className="text-[12.5px] px-3 py-1.5 rounded-full border flex-shrink-0" style={{ color: c, borderColor: c }}>Log</button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
                <div className="bg-card/60 border border-border/70 rounded-2xl">
                  <Head k="upkeep" icon={HomeIcon} bg="#EEF0E4" fg="#566033" title="Home upkeep"
                    sub={upSoon.length ? `${upSoon[0].name} ${dueLabel(upSoon[0])}${upSoon.length > 1 ? ` · ${upSoon.length - 1} more` : ""}` : "AC filter, sheets, dryer vent… pick from a starter list"} />
                  {openSet.includes("upkeep") && <div className="px-3 pb-3"><UpkeepSection items={upkeep} setItems={setUpkeep} reload={loadUpkeep} bare /></div>}
                </div>
              </div>
            );
          })()}
          <div className="mt-4 flex items-center gap-5 flex-wrap">
            {importBtn}
          </div>
          {importErr && <p className="text-[12.5px] text-[#8F5F65] mt-2">{importErr}</p>}
        </>
      )}
      {logSheet}{exportSheet}
    </div>
  );
}

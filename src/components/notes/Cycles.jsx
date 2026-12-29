import { useState } from "react";
import { X, Plus, Trash2, Loader2, RefreshCw } from "lucide-react";
import { ent } from "@/lib/freshEntities";
import { cycleNow, lengthOf, durationOf, endOf, startsOf, rangeText, dayText, isoDay, daysBetween } from "@/lib/cycles";

// Notes › Health › Cycles: anything that comes back on a rhythm.
// Each card shows the day of the cycle and when it's next expected (a range,
// since cycles shift). Optional: an estimated ovulation day for a period.

const isPeriodName = (n) => /period|menstru|regla|cycle/i.test(n || "");
const field = "w-full bg-card border border-border rounded-xl px-3 py-2.5 text-[14px] text-foreground focus:outline-none focus:border-[#A7773F]";
const lbl = "text-[10.5px] font-semibold tracking-[0.14em] uppercase text-muted-foreground mt-4 mb-1.5";

function Chips({ value, onChange, options }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map(([v, l]) => (
        <button key={v} type="button" onClick={() => onChange(v)} className={`px-3 py-1.5 rounded-full text-[12.5px] border ${value === v ? "bg-[#3A352F] text-[#FAF9F6] border-[#3A352F]" : "bg-card border-border text-foreground"}`}>{l}</button>
      ))}
    </div>
  );
}
function Switch({ on, onToggle, title, sub }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={onToggle} className="w-full flex items-center gap-3 py-2 text-left">
      <span className="flex-1 min-w-0 text-[13.5px] text-foreground">{title}{sub && <span className="block text-[11.5px] text-muted-foreground">{sub}</span>}</span>
      <span className={`w-10 h-6 rounded-full relative transition-colors flex-shrink-0 ${on ? "bg-[#3A352F]" : "bg-[#DDD5CB]"}`}><span className={`absolute top-[3px] w-[18px] h-[18px] rounded-full bg-[#FAF9F6] transition-all ${on ? "left-[19px]" : "left-[3px]"}`} /></span>
    </button>
  );
}
function Sheet({ title, onClose, children, footer }) {
  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-full sm:max-w-md bg-background rounded-t-3xl sm:rounded-3xl border border-border max-h-[90vh] flex flex-col">
        <div className="flex items-center px-5 pt-4 pb-2">
          <h2 className="flex-1 font-heading text-[22px] text-foreground">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1 -mr-1 text-muted-foreground"><X className="w-5 h-5" strokeWidth={1.5} /></button>
        </div>
        <div className="px-5 pb-4 overflow-y-auto">{children}</div>
        {footer && <div className="px-5 pt-3 border-t border-border" style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 14px)" }}>{footer}</div>}
      </div>
    </div>
  );
}

// New or edit.
export function CycleSheet({ cycle, onClose, onSaved }) {
  const editing = !!cycle?.id;
  const [f, setF] = useState(() => ({
    name: cycle?.name || "", last: startsOf(cycle).slice(-1)[0] || isoDay(new Date()),
    usual_days: cycle?.usual_days ? String(cycle.usual_days) : "", usual_length: cycle?.usual_length ? String(cycle.usual_length) : "", remind: cycle?.remind ?? "2",
    show_calendar: cycle?.show_calendar ?? true, ovulation: cycle?.ovulation ?? false, ov_remind: cycle?.ov_remind || "off", use_typed: !!cycle?.use_typed,
  }));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const period = cycle?.kind === "period" || isPeriodName(f.name);
  const learned = editing ? lengthOf({ ...cycle, use_typed: false }) : null;

  const save = async () => {
    if (!f.name.trim()) return;
    setBusy(true); setErr("");
    const days = Math.round(Number(f.usual_days)) || null;
    const lasts = Math.round(Number(f.usual_length)) || null;
    const starts = editing ? startsOf(cycle) : [];
    if (!editing && f.last) starts.push(f.last);
    const rec = { name: f.name.trim(), kind: period ? "period" : "other", usual_days: days && days >= 5 && days <= 365 ? days : null, usual_length: lasts && lasts >= 1 && lasts <= 30 ? lasts : null, remind: f.remind, show_calendar: !!f.show_calendar, ovulation: period && !!f.ovulation, ov_remind: period && f.ovulation ? f.ov_remind : "off", starts: [...new Set(starts)].sort(), use_typed: !!f.use_typed && !!days };
    try { if (editing) await ent.Cycle.update(cycle.id, rec); else await ent.Cycle.create({ ...rec, ov_tests: [], ends: {} }); onSaved(); onClose(); }
    catch { setErr("Couldn't save. Check your connection and try again."); setBusy(false); }
  };
  const del = async () => {
    if (!window.confirm(`Delete ${cycle.name} and everything logged for it?`)) return;
    setBusy(true);
    try { await ent.Cycle.delete(cycle.id); onSaved(); onClose(); } catch { setErr("Couldn't delete. Try again."); setBusy(false); }
  };

  return (
    <Sheet title={editing ? `Edit ${cycle.name}` : "New cycle"} onClose={onClose} footer={(
      <div className="flex items-center gap-2">
        {editing && <button type="button" onClick={del} disabled={busy} aria-label="Delete" className="w-11 h-11 rounded-full border border-border flex items-center justify-center text-muted-foreground"><Trash2 className="w-4 h-4" /></button>}
        <button type="button" onClick={save} disabled={busy || !f.name.trim()} className="flex-1 h-11 rounded-full bg-[#3A352F] text-[#FAF9F6] text-[14px] font-medium disabled:opacity-50 inline-flex items-center justify-center gap-1.5">{busy && <Loader2 className="w-4 h-4 animate-spin" />}{editing ? "Save" : "Start tracking"}</button>
      </div>
    )}>
      <input value={f.name} onChange={(e) => set("name")(e.target.value)} placeholder="What do you want to track?" autoComplete="off" maxLength={40} className={field} autoFocus={!editing} />
      {!editing && <p className="text-[11.5px] text-muted-foreground mt-1.5">Ideas: period, migraines, allergy flares, a skin flare-up</p>}

      {!editing && (
        <>
          <p className={lbl}>Last time it started</p>
          <input type="date" value={f.last} max={isoDay(new Date())} onChange={(e) => set("last")(e.target.value)} className={field} />
        </>
      )}

      <p className={lbl}>Usually every</p>
      <div className="flex items-center gap-2">
        <input type="number" inputMode="numeric" min={5} max={365} value={f.usual_days} onChange={(e) => set("usual_days")(e.target.value)} placeholder="28" autoComplete="off" className={`${field} w-24 text-center`} />
        <span className="text-[13.5px] text-muted-foreground">days</span>
      </div>
      <p className="text-[11.5px] text-muted-foreground mt-1.5">
        {learned?.learned
          ? `From what you've logged: about ${learned.days} days (last ${learned.n}).`
          : "Leave it blank if you're not sure. Guía learns your real average from what you log."}
      </p>
      {learned?.learned && Number(f.usual_days) > 0 && (
        <Switch on={f.use_typed} onToggle={() => set("use_typed")(!f.use_typed)} title={`Use my ${Math.round(Number(f.usual_days))} days instead`} sub={`Instead of the ${learned.days}-day average`} />
      )}

      <p className={lbl}>Usually lasts</p>
      <div className="flex items-center gap-2">
        <input type="number" inputMode="numeric" min={1} max={30} value={f.usual_length} onChange={(e) => set("usual_length")(e.target.value)} placeholder={period ? "5" : ""} autoComplete="off" className={`${field} w-24 text-center`} />
        <span className="text-[13.5px] text-muted-foreground">days</span>
      </div>
      <p className="text-[11.5px] text-muted-foreground mt-1.5">{editing && durationOf({ ...cycle, usual_length: null })?.learned ? `From what you've logged: about ${durationOf({ ...cycle, usual_length: null }).days} days.` : "Optional. Leave blank for things that don't last days, like a migraine. Guía learns this from when you tap It ended."}</p>

      <p className={lbl}>Remind me</p>
      <Chips value={f.remind} onChange={set("remind")} options={[["off", "Off"], ["2", "2 days before"], ["1", "1 day before"], ["0", "When it's due"]]} />

      <div className="mt-3 border-t border-border/60 pt-1">
        <Switch on={f.show_calendar} onToggle={() => set("show_calendar")(!f.show_calendar)} title="Show on my calendar" sub="Expected days as a soft shade. Only you see it." />
        {period && (
          <>
            <Switch on={f.ovulation} onToggle={() => set("ovulation")(!f.ovulation)} title="Estimate ovulation" sub="About 14 days before your next period, with the fertile window before it" />
            {f.ovulation && (
              <>
                <p className={lbl}>Ovulation reminder</p>
                <Chips value={f.ov_remind} onChange={set("ov_remind")} options={[["off", "Off"], ["start", "When the window starts"]]} />
                <p className="text-[11.5px] text-muted-foreground mt-2">An estimate from the calendar, not a measurement. It can be off by days when cycles vary, so don't rely on it for birth control or timing a pregnancy.</p>
              </>
            )}
          </>
        )}
      </div>
      {err && <p className="text-[12.5px] text-[#9A4A3A] mt-3">{err}</p>}
    </Sheet>
  );
}

// "It started" (today or another day), and a positive ovulation test.
function LogDaySheet({ title, sub, onClose, onSave, min }) {
  const [d, setD] = useState(isoDay(new Date()));
  const [busy, setBusy] = useState(false);
  return (
    <Sheet title={title} onClose={onClose} footer={(
      <button type="button" disabled={busy || !d} onClick={async () => { setBusy(true); await onSave(d); }} className="w-full h-11 rounded-full bg-[#3A352F] text-[#FAF9F6] text-[14px] font-medium disabled:opacity-50">Save</button>
    )}>
      {sub && <p className="text-[12.5px] text-muted-foreground -mt-1 mb-3">{sub}</p>}
      <div className="flex gap-1.5 mb-2">
        {[[0, "Today"], [1, "Yesterday"]].filter(([n]) => !min || isoDay(new Date(Date.now() - n * 86400000)) >= min).map(([n, l]) => { const v = isoDay(new Date(Date.now() - n * 86400000)); return <button key={n} type="button" onClick={() => setD(v)} className={`px-3 py-1.5 rounded-full text-[12.5px] border ${d === v ? "bg-[#3A352F] text-[#FAF9F6] border-[#3A352F]" : "bg-card border-border"}`}>{l}</button>; })}
      </div>
      <input type="date" value={d} min={min} max={isoDay(new Date())} onChange={(e) => setD(e.target.value)} className={field} />
    </Sheet>
  );
}

function HistorySheet({ cycle, onClose, onSaved, onEdit }) {
  const starts = startsOf(cycle).slice().reverse();
  const len = lengthOf(cycle);
  const dur = durationOf(cycle);
  const [ending, setEnding] = useState(null); // a start date to add its end
  const remove = async (key, d) => {
    if (!window.confirm(`Remove ${dayText(d)}?`)) return;
    const list = (cycle[key] || []).filter((x) => x !== d);
    await ent.Cycle.update(cycle.id, { [key]: list }).catch(() => {});
    onSaved();
  };
  return (
    <Sheet title={cycle.name} onClose={onClose} footer={<button type="button" onClick={onEdit} className="w-full h-11 rounded-full border border-border text-[14px]">Edit settings</button>}>
      <p className="text-[12.5px] text-muted-foreground -mt-1">{[len ? `${len.learned ? "Average" : "Usually"} every ${len.days} days${len.learned ? `, from your last ${len.n}` : ""}` : "Log a few starts to see your average", dur ? `lasts about ${dur.days} day${dur.days === 1 ? "" : "s"}` : ""].filter(Boolean).join(" · ")}</p>
      <p className={lbl}>Each time</p>
      {starts.length ? (
        <div className="rounded-2xl border border-border/70 bg-card px-3.5">
          {starts.map((d, i) => {
            const prev = starts[i + 1];
            return (
              <div key={d} className={`flex items-center gap-2 py-2.5 ${i ? "border-t border-border/60" : ""}`}>
                <span className="flex-1 min-w-0 text-[13.5px] text-foreground">
                  {(() => { const e = (cycle.ends || {})[d]; return e ? `${rangeText(d, e)}, ${new Date(`${d}T12:00:00`).getFullYear()}` : new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }); })()}
                  <span className="block text-[11.5px] text-muted-foreground">
                    {[(cycle.ends || {})[d] ? `${daysBetween(d, cycle.ends[d]) + 1} day${daysBetween(d, cycle.ends[d]) ? "s" : ""}` : "", prev ? `${daysBetween(prev, d)} days after the one before` : ""].filter(Boolean).join(" · ")}
                  </span>
                </span>
                {!(cycle.ends || {})[d] && (cycle.kind === "period" || cycle.usual_length) && <button type="button" onClick={() => setEnding(d)} className="text-[12px] text-[#8A5F27] px-1">Add end</button>}
                <button type="button" onClick={() => remove("starts", d)} aria-label={`Remove ${d}`} className="p-1 text-muted-foreground"><Trash2 className="w-4 h-4" strokeWidth={1.4} /></button>
              </div>
            );
          })}
        </div>
      ) : <p className="text-[13px] text-muted-foreground">Nothing logged yet.</p>}
      {ending && <LogDaySheet title="When did it end?" sub={`Started ${dayText(ending)}.`} min={ending} onClose={() => setEnding(null)} onSave={async (d) => { await ent.Cycle.update(cycle.id, { ends: { ...(cycle.ends || {}), [ending]: d } }).catch(() => {}); setEnding(null); onSaved(); }} />}
      {cycle.ovulation && (cycle.ov_tests || []).length > 0 && (
        <>
          <p className={lbl}>Positive ovulation tests</p>
          <div className="rounded-2xl border border-border/70 bg-card px-3.5">
            {[...cycle.ov_tests].sort().reverse().map((d, i) => (
              <div key={d} className={`flex items-center gap-2 py-2.5 ${i ? "border-t border-border/60" : ""}`}>
                <span className="flex-1 text-[13.5px]">{dayText(d)}</span>
                <button type="button" onClick={() => remove("ov_tests", d)} aria-label={`Remove ${d}`} className="p-1 text-muted-foreground"><Trash2 className="w-4 h-4" strokeWidth={1.4} /></button>
              </div>
            ))}
          </div>
        </>
      )}
    </Sheet>
  );
}

function CycleCard({ c, onChange, onSymptom, onOpen }) {
  const [logging, setLogging] = useState(null); // "start" | "end" | "ov"
  const n = cycleNow(c);
  const reminder = c.remind && c.remind !== "off" ? (c.remind === "0" ? "reminder when it's due" : `reminder ${c.remind} day${c.remind === "1" ? "" : "s"} before`) : "";
  const save = async (patch) => { await ent.Cycle.update(c.id, patch).catch(() => {}); setLogging(null); onChange(); };
  const addTo = (key, d) => save({ [key]: [...new Set([...(c[key] || []), d])].sort() });
  const endIt = (d) => save({ ends: { ...(c.ends || {}), [n.last]: d } });
  // During it: the bar fills over its usual length. After: over the whole cycle.
  const pct = n.active ? (n.dur ? Math.min(100, Math.round((n.day / n.dur.days) * 100)) : 0) : n.day && n.len ? Math.min(100, Math.round((n.day / n.len.days) * 100)) : 0;
  const right = !n.day ? "Not logged yet"
    : n.active ? `Day ${n.day}${n.dur ? ` of about ${n.dur.days}` : ""} · now`
    : `Day ${n.day} of your cycle`;
  const prevEnd = n.last && !n.active ? endOf(c, n.last) : null;
  return (
    <div className="rounded-[14px] border bg-card border-border/70 px-3.5 py-3">
      <button type="button" onClick={onOpen} className="w-full text-left">
        <span className="flex items-baseline gap-2">
          <span className="flex-1 min-w-0 font-heading text-[15.5px] text-foreground truncate">{c.name}</span>
          <span className={`text-[11.5px] whitespace-nowrap ${n.active ? "text-[#7E5A5E]" : "text-muted-foreground"}`}>{right}</span>
        </span>
        {pct > 0 && <span className="block h-[5px] rounded-full bg-[#EFE8DF] mt-2 overflow-hidden"><span className="block h-full rounded-full bg-[#A77C81]" style={{ width: `${pct}%` }} /></span>}
        {n.active ? (
          <span className="block text-[11.5px] text-muted-foreground mt-1.5">Started {dayText(n.last)}{n.dur ? ` · usually lasts about ${n.dur.days} day${n.dur.days === 1 ? "" : "s"}` : ""}</span>
        ) : (
          <>
            {n.last && prevEnd && <span className="block text-[11.5px] text-muted-foreground mt-1.5">Last one: {prevEnd.end > n.last ? rangeText(n.last, prevEnd.end) : dayText(n.last)}{prevEnd.end > n.last ? ` (${prevEnd.assumed ? "about " : ""}${daysBetween(n.last, prevEnd.end) + 1} days)` : ""}</span>}
            <span className={`block text-[11.5px] text-muted-foreground ${n.last && prevEnd ? "mt-0.5" : "mt-1.5"}`}>
              {!n.last ? "Tap It started the next time it does."
                : n.needsEnd ? `Started ${dayText(n.last)}. When did it end?`
                : !n.len ? "Next: log one more start and Guía learns how often it comes."
                : n.late ? `Expected ${rangeText(n.from, n.to)}. Tap It started when it does.`
                : [`Next: about ${rangeText(n.from, n.to)}`, reminder].filter(Boolean).join(" · ")}
            </span>
            {n.ov && !n.late && <span className="block text-[11.5px] text-muted-foreground mt-0.5">{n.ovTested ? "Ovulation" : "Ovulation about"} {dayText(n.ov)}{n.ovTested ? " (from your test)" : " (estimate)"} · fertile window {rangeText(n.ovFrom, n.ovTo)}</span>}
          </>
        )}
      </button>
      <div className="flex flex-wrap gap-1.5 mt-2.5">
        {n.active || n.needsEnd
          ? <button type="button" onClick={() => setLogging("end")} className="h-8 px-3 rounded-full bg-[#3A352F] text-[#FAF9F6] text-[12px]">{n.needsEnd ? "Add the end day" : "It ended"}</button>
          : <button type="button" onClick={() => setLogging("start")} className="h-8 px-3 rounded-full bg-[#3A352F] text-[#FAF9F6] text-[12px]">It started</button>}
        <button type="button" onClick={onSymptom} className="h-8 px-3 rounded-full border border-border text-[12px]">Log a symptom</button>
        {c.ovulation && !n.active && <button type="button" onClick={() => setLogging("ov")} className="h-8 px-3 rounded-full border border-border text-[12px]">Positive test</button>}
        <button type="button" onClick={onOpen} className="h-8 px-3 rounded-full border border-border text-[12px]">History</button>
      </div>
      {logging === "start" && <LogDaySheet title={`${c.name} started`} sub="Pick the day it started." onClose={() => setLogging(null)} onSave={(d) => addTo("starts", d)} />}
      {logging === "end" && <LogDaySheet title="When did it end?" sub={`Started ${dayText(n.last)}.`} min={n.last} onClose={() => setLogging(null)} onSave={endIt} />}
      {logging === "ov" && <LogDaySheet title="Positive ovulation test" sub="Guía uses this day instead of the estimate for this cycle." onClose={() => setLogging(null)} onSave={(d) => addTo("ov_tests", d)} />}
    </div>
  );
}

// The group in Health, styled like Supplements and Medicines.
export default function CyclesGroup({ cycles, reload, Head, open, onFlip, onSymptom }) {
  const [editing, setEditing] = useState(null); // a cycle, or {} for new
  const [hist, setHist] = useState(null);
  const first = cycles[0] ? cycleNow(cycles[0]) : null;
  const sub = !cycles.length ? "Period, migraines, flare-ups…" : first?.day ? (first.active ? `${cycles[0].name}: day ${first.day} · now` : `${cycles[0].name}: day ${first.day} of your cycle${first.len && !first.late ? ` · next about ${dayText(first.from)}` : ""}`) : `${cycles.length} tracked`;
  return (
    <div className="bg-card/60 border border-border/70 rounded-2xl">
      <Head open={open} onFlip={onFlip} icon={RefreshCw} bg="#F1E6E7" fg="#A77C81" title="Cycles" sub={sub} />
      {open && (
        <div className="px-2.5 pb-2.5 space-y-1.5">
          {cycles.map((c) => <CycleCard key={c.id} c={c} onChange={reload} onSymptom={onSymptom} onOpen={() => setHist(c)} />)}
          <button type="button" onClick={() => setEditing({})} className="w-full flex items-center justify-center gap-1 rounded-[14px] border border-dashed border-border py-2 text-[12.5px] text-[#A7773F]">
            <Plus className="w-3.5 h-3.5" strokeWidth={1.8} />Track a cycle
          </button>
        </div>
      )}
      {editing && <CycleSheet cycle={editing.id ? editing : null} onClose={() => setEditing(null)} onSaved={reload} />}
      {hist && <HistorySheet cycle={cycles.find((x) => x.id === hist.id) || hist} onClose={() => setHist(null)} onSaved={reload} onEdit={() => { const c = cycles.find((x) => x.id === hist.id) || hist; setHist(null); setTimeout(() => setEditing(c), 250); }} />}
    </div>
  );
}

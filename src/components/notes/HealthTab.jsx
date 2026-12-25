import { useEffect, useState } from "react";
import { Check, Flame, Trash2, Pill, Download, MoreVertical, ChevronDown, Heart } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ent } from "@/lib/freshEntities";
import { useAuth } from "@/lib/AuthContext";
import { dayKey, isScheduled, stepsFor, completeOn, setAllToday, streaks, SLOTS } from "@/lib/routines";
import { typeOf } from "@/lib/routineTypes";
import { whenLabel, medLabel, levelLabel, doseText, weekCount, medKind } from "@/lib/health";
import { feelName, tookText, feelDay } from "@/lib/feel";
import HealthExport from "@/components/routines/HealthExport";
import { FeelSheet, FeelHistory, useFeelLogs } from "@/components/routines/FeelLog";
import { MedEditor, MedsSheet } from "@/components/notes/Medicines";

const label = "text-[10.5px] tracking-[0.13em] uppercase text-muted-foreground";

// Notes › Health: everything about your body and medicine in one place.
//   Today: daily supplements and meds to check off (same records Home shows).
//   Log: how you feel, symptoms and anything you took, including as-needed medicines.
//   Recent, history, My medicines and the doctor export.
export default function HealthTab({ onCount }) {
  const { user } = useAuth() || {};
  const [routines, setRoutines] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [logs, setLogs, loadFeel] = useFeelLogs();
  const [feelOpen, setFeelOpen] = useState(null);
  const [hist, setHist] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [medsOpen, setMedsOpen] = useState(false);
  const [editing, setEditing] = useState(null); // a routine, or {} for a new one
  // Sections fold; the choice is remembered on this device.
  const openPref = (k, dflt = true) => { try { const v = localStorage.getItem(`guia.health.${k}`); return v ? v === "open" : dflt; } catch { return dflt; } };
  const [suppOpen, setSuppOpen] = useState(() => openPref("supp", false)); // starts folded
  const [medOpen, setMedOpen] = useState(() => openPref("med"));
  const [recentOpen, setRecentOpen] = useState(() => { try { return localStorage.getItem("guia.health.recent") !== "closed"; } catch { return true; } });
  const [moreRecent, setMoreRecent] = useState(false);
  const flip = (key, v, set) => { set(v); try { localStorage.setItem(key, v ? "open" : "closed"); } catch { /* ignore */ } };

  const loadR = () => ent.Routine.list().then((l) => setRoutines(l || [])).catch(() => {}).finally(() => setLoaded(true));
  useEffect(() => { loadR(); }, []);
  useEffect(() => { onCount?.(logs.length); }, [logs.length]);

  const today = dayKey();
  const meds = routines.filter((r) => r.as_needed || typeOf(r) === "supplements");
  const daily = meds.filter((r) => !r.as_needed);
  const asNeeded = meds.filter((r) => r.as_needed);
  const order = (r) => SLOTS.findIndex(([k]) => k === r.slot);
  const dueOf = (list) => list.filter((r) => isScheduled(r) && stepsFor(r).length).sort((a, b) => order(a) - order(b));
  const supps = meds.filter((r) => medKind(r) === "supplement");
  const medsOnly = meds.filter((r) => medKind(r) === "medicine");
  const dueSupp = dueOf(supps);
  const dueMed = dueOf(daily.filter((r) => medKind(r) === "medicine"));
  const todayLog = logs.find((l) => feelDay(l) === today);

  const tick = async (r) => {
    const fin = completeOn(r, today);
    const log = setAllToday(r, !fin, today);
    const next = { ...r, log };
    const best = Math.max(Number(r.best_streak) || 0, streaks(next).longest);
    setRoutines((l) => l.map((x) => (x.id === r.id ? { ...next, best_streak: best } : x)));
    try { await ent.Routine.update(r.id, { log, best_streak: best }); } catch { loadR(); }
  };
  const delFeel = async (l) => {
    if (!confirm("Delete this check-in?")) return;
    setLogs((x) => x.filter((y) => y.id !== l.id));
    try { await ent.FeelLog.delete(l.id); } catch { loadFeel(); }
    // Doses saved from this check-in go with it.
    for (const r of routines.filter((x) => (x.entries || []).some((e) => e.from_feel === l.id))) {
      const entries = r.entries.filter((e) => e.from_feel !== l.id);
      setRoutines((list) => list.map((x) => (x.id === r.id ? { ...x, entries } : x)));
      try { await ent.Routine.update(r.id, { entries }); } catch { /* reload fixes it */ }
    }
  };
  const delEntry = async (r, e) => {
    if (!confirm("Delete this entry?")) return;
    const entries = (r.entries || []).filter((x) => x.id !== e.id);
    setRoutines((l) => l.map((x) => (x.id === r.id ? { ...x, entries } : x)));
    try { await ent.Routine.update(r.id, { entries }); } catch { loadR(); }
  };

  // Check-ins and as-needed doses together, newest first (a dose logged from a check-in shows once).
  const feelIds = new Set(logs.map((l) => l.id));
  const recent = [
    ...logs.slice(0, 20).map((l) => ({ at: l.at, l })),
    ...asNeeded.flatMap((r) => (r.entries || []).slice(0, 10).filter((e) => !(e.from_feel && feelIds.has(e.from_feel))).map((e) => ({ at: e.at, r, e }))),
  ].sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 10);
  const shown = moreRecent ? recent : recent.slice(0, 3);

  return (
    <div className="space-y-5">
      {/* Log */}
      <div className="flex items-center gap-3 pt-1">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2.5">
            <p className="font-heading text-[21px] text-foreground leading-tight">How are you today?</p>
            <button type="button" onClick={() => setFeelOpen({})} className="h-8 pl-2.5 pr-3.5 rounded-full bg-[#F3EDE6] border border-[#E2D3C0] text-[#8A5F27] text-[13px] font-medium flex-shrink-0 inline-flex items-center gap-1 hover:bg-[#EDE3D6]">
              <Heart className="w-3.5 h-3.5" strokeWidth={1.9} />Log
            </button>
          </div>
          <p className="text-[12px] text-muted-foreground truncate">
            {todayLog ? [todayLog.level != null ? feelName(todayLog.level) : "Logged", (todayLog.tags || []).slice(0, 2).join(", ").toLowerCase()].filter(Boolean).join(" · ") : "Feelings, symptoms, or anything you took"}
          </p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="p-2 -mr-2 text-muted-foreground hover:text-foreground hover:bg-secondary rounded-lg transition-colors" aria-label="Health actions">
              <MoreVertical className="w-5 h-5" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48 rounded-lg">
            <DropdownMenuItem onClick={() => setMedsOpen(true)} className="gap-2 cursor-pointer"><Pill className="w-4 h-4" /> My medicines</DropdownMenuItem>
            <DropdownMenuItem onClick={() => setExportOpen(true)} className="gap-2 cursor-pointer"><Download className="w-4 h-4" /> Export PDF</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Supplements, then medicines (daily ones to check off, as-needed ones to log) */}
      {[
        { key: "supp", title: "Supplements", items: dueSupp, extra: asNeeded.filter((r) => medKind(r) === "supplement"), open: suppOpen, setOpen: setSuppOpen, empty: "Add the vitamins and supplements you take to check them off here.", hasAny: supps.length > 0 },
        { key: "med", title: "Medicines", items: dueMed, extra: asNeeded.filter((r) => medKind(r) === "medicine"), open: medOpen, setOpen: setMedOpen, empty: "Add a medicine you take every day, or one you take when needed, like an inhaler.", hasAny: medsOnly.length > 0 },
      ].map((sec) => {
        const done = sec.items.filter((r) => completeOn(r, today)).length;
        return (
          <section key={sec.key}>
            <div className="flex items-center mb-2">
              <button type="button" onClick={() => flip(`guia.health.${sec.key}`, !sec.open, sec.setOpen)} aria-expanded={sec.open} className="flex-1 flex items-center gap-1.5 text-left">
                <ChevronDown className={`w-3.5 h-3.5 text-muted-foreground transition-transform ${sec.open ? "" : "-rotate-90"}`} />
                <span className={label}>{sec.title}{sec.items.length ? ` · ${done} of ${sec.items.length} today` : ""}</span>
              </button>
              <button type="button" onClick={() => setEditing({ kind: sec.key === "med" ? "medicine" : "supplement" })} className="text-[12px] text-[#A7773F]">+ Add</button>
            </div>
            {!sec.open ? null : sec.items.length || (sec.extra || []).length ? (
              <div className="rounded-2xl border border-border bg-card px-3.5">
                {sec.items.map((r, i) => {
                  const fin = completeOn(r, today); const st = streaks(r).current;
                  const sub = [r.med?.dose ? doseText(r.med.dose, r.med.dose_unit) : medLabel(r.med), SLOTS.find(([k]) => k === r.slot)?.[1]?.toLowerCase()].filter(Boolean).join(" · ");
                  return (
                    <div key={r.id} className={`flex items-center gap-3 py-2.5 ${i ? "border-t border-border/70" : ""}`}>
                      <button type="button" onClick={() => tick(r)} aria-label={fin ? `Undo ${r.name}` : `Took ${r.name}`}
                        className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 transition-colors ${fin ? "bg-[#8F7E74]" : "border-[1.5px] border-[#C6B3A2]"}`}>
                        {fin && <Check className="w-4 h-4 text-white" strokeWidth={2.4} />}
                      </button>
                      <button type="button" onClick={() => setEditing(r)} className="flex-1 min-w-0 text-left">
                        <span className={`block text-[14px] truncate ${fin ? "text-muted-foreground" : "text-foreground"}`}>{r.name}</span>
                        {sub && <span className="block text-[11.5px] text-muted-foreground truncate">{sub}</span>}
                      </button>
                      {st > 0 && <span className="text-[11px] text-[#8F7E74] inline-flex items-center gap-0.5"><Flame className="w-3 h-3" strokeWidth={2} />{st}</span>}
                    </div>
                  );
                })}
                {(sec.extra || []).map((r, i) => {
                  const last = (r.entries || [])[0]; const wk = weekCount(r);
                  return (
                    <div key={r.id} className={`flex items-center gap-3 py-2.5 ${i || sec.items.length ? "border-t border-border/70" : ""}`}>
                      <span className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 bg-[#F3EDE6] text-[#A7773F]"><Pill className="w-3.5 h-3.5" strokeWidth={1.8} /></span>
                      <button type="button" onClick={() => setEditing(r)} className="flex-1 min-w-0 text-left">
                        <span className="block text-[14px] text-foreground truncate">{r.name}</span>
                        <span className="block text-[11.5px] text-muted-foreground truncate">{["When needed", last ? `last ${whenLabel(last.at).replace(/^Today/, "today").replace(/^Yesterday/, "yesterday")}` : "", wk ? `${wk} this week` : ""].filter(Boolean).join(" · ")}</span>
                      </button>
                      <button type="button" onClick={() => setFeelOpen({ pick: r.id })} aria-label={`Log ${r.name}`} className="text-[12.5px] px-3 py-1.5 rounded-full border border-[#C6B3A2] text-foreground flex-shrink-0">Log</button>
                    </div>
                  );
                })}
              </div>
            ) : loaded && (
              <button type="button" onClick={() => setEditing({ kind: sec.key === "med" ? "medicine" : "supplement" })} className="w-full rounded-2xl border border-dashed border-border bg-card px-4 py-3.5 text-left text-[13px] text-muted-foreground">
                {sec.hasAny ? "Nothing due today." : sec.empty}
              </button>
            )}
          </section>
        );
      })}

      {/* Recent */}
      {recent.length > 0 && (
        <section>
          <div className="flex items-center mb-2">
            <button type="button" onClick={() => flip("guia.health.recent", !recentOpen, setRecentOpen)} aria-expanded={recentOpen} className="flex-1 flex items-center gap-1.5 text-left">
              <ChevronDown className={`w-3.5 h-3.5 text-muted-foreground transition-transform ${recentOpen ? "" : "-rotate-90"}`} />
              <span className={label}>Recent</span>
            </button>
            <button type="button" onClick={() => setHist(true)} className="text-[12px] text-[#A7773F]">See all</button>
          </div>
          {recentOpen && <div className="rounded-2xl border border-border bg-card px-3.5">
            {shown.map((x, i) => (
              <div key={x.l ? `f-${x.l.id}` : `m-${x.e.id}`} className={`flex items-start gap-2 py-2.5 ${i ? "border-t border-border/70" : ""}`}>
                <div className="flex-1 min-w-0 text-[13px]">
                  <p className="text-[11.5px] text-muted-foreground">{whenLabel(x.at)}</p>
                  {x.l ? (
                    <>
                      {x.l.level == null && (x.l.took || []).length ? (
                        <>
                          <p className="text-foreground">{x.l.took.map(tookText).join(" · ")}</p>
                          {(x.l.tags || []).length > 0 && <p className="text-[12px] text-muted-foreground">{x.l.tags.join(", ")}</p>}
                        </>
                      ) : (
                        <>
                          <p className="text-foreground">{x.l.level != null ? `Felt ${feelName(x.l.level).toLowerCase()}` : "Check-in"}</p>
                          {((x.l.tags || []).length > 0 || (x.l.took || []).length > 0) && <p className="text-[12px] text-muted-foreground">{[(x.l.tags || []).join(", "), (x.l.took || []).map(tookText).join(" · ")].filter(Boolean).join(" · ")}</p>}
                        </>
                      )}
                    </>
                  ) : (
                    <>
                      <p className="text-foreground">
                        {x.r.name}{x.e.dose ? ` · ${doseText(x.e.dose, x.r.med?.dose_unit)}` : ""}
                        {x.e.level != null && <span className="ml-1.5 text-[11px] px-2 py-0.5 rounded-full bg-[#F3E8D6] text-[#8A5F27]">{levelLabel(x.r.checkin?.scale || "level", x.e.level)}</span>}
                      </p>
                      {[(x.e.symptoms || []).join(", "), (x.e.triggers || []).join(", ").toLowerCase()].filter(Boolean).length > 0 && <p className="text-[12px] text-muted-foreground">{[(x.e.symptoms || []).join(", "), (x.e.triggers || []).join(", ").toLowerCase()].filter(Boolean).join(" · ")}</p>}
                    </>
                  )}
                </div>
                <button type="button" onClick={() => (x.l ? delFeel(x.l) : delEntry(x.r, x.e))} aria-label="Delete" className="p-1 text-muted-foreground"><Trash2 className="w-4 h-4" strokeWidth={1.4} /></button>
              </div>
            ))}
            {recent.length > 3 && (
              <button type="button" onClick={() => setMoreRecent((v) => !v)} className="w-full border-t border-border/70 py-2.5 text-[12.5px] text-[#A7773F]">
                {moreRecent ? "Show less" : `Show ${recent.length - 3} more`}
              </button>
            )}
          </div>}
        </section>
      )}


      {feelOpen && <FeelSheet routines={routines} logs={logs} initialLevel={feelOpen.level ?? null} preselect={feelOpen.pick || null} onClose={() => setFeelOpen(null)} onSaved={() => { loadFeel(); loadR(); }} />}
      {hist && <FeelHistory logs={logs} meds={asNeeded} onClose={() => setHist(false)} onLog={() => setFeelOpen({})} onExport={() => setExportOpen(true)} onDelete={delFeel} onDeleteEntry={delEntry} />}
      {exportOpen && <HealthExport who={user?.full_name || ""} logs={logs} routines={meds} onClose={() => setExportOpen(false)} />}
      {medsOpen && <MedsSheet meds={meds} onClose={() => setMedsOpen(false)} onEdit={(r) => { setMedsOpen(false); setTimeout(() => setEditing(r), 280); }} onAdd={() => setEditing({})} />}
      {editing && <MedEditor routine={editing.id ? editing : null} kind={editing.kind} onClose={() => setEditing(null)} onSaved={loadR} />}
    </div>
  );
}

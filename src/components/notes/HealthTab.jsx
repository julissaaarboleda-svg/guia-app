import { useEffect, useState } from "react";
import { Check, Flame, Trash2, Pill, Download, MoreVertical, ChevronDown, Plus, Stethoscope, History } from "lucide-react";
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
import CyclesGroup from "@/components/notes/Cycles";

// The same header as Plan › Routines groups.
function GroupHead({ open, onFlip, icon: I, bg, fg, title, sub, right }) {
  return (
    <div className="flex items-center gap-3 pl-3.5 pr-2 py-3">
      <button type="button" onClick={onFlip} aria-expanded={open} className="flex-1 min-w-0 flex items-center gap-3 text-left">
        <span className="w-8 h-8 rounded-[10px] flex items-center justify-center flex-shrink-0" style={{ background: bg, color: fg }}><I className="w-[17px] h-[17px]" strokeWidth={1.7} /></span>
        <span className="flex-1 min-w-0">
          <span className="block font-heading text-[16.5px] text-foreground leading-tight">{title}</span>
          {sub && <span className="block text-[11.5px] text-muted-foreground truncate mt-0.5">{sub}</span>}
        </span>
      </button>
      {right}
      <button type="button" onClick={onFlip} aria-label={open ? `Close ${title}` : `Open ${title}`} className="p-1.5 text-muted-foreground">
        <ChevronDown className={`w-4 h-4 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
    </div>
  );
}

// Notes › Health: everything about your body and medicine in one place.
//   Today: daily supplements and meds to check off (same records Home shows).
//   Log: how you feel, symptoms and anything you took, including as-needed medicines.
//   Recent, history, My medicines and the doctor export.
export default function HealthTab({ onCount }) {
  const { user } = useAuth() || {};
  const [routines, setRoutines] = useState([]);
  const [, setLoaded] = useState(false);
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

  const [cycles, setCycles] = useState([]);
  const [cycOpen, setCycOpen] = useState(() => openPref("cycles"));
  const loadC = () => ent.Cycle.list().then((l) => setCycles((l || []).slice().sort((a, b) => String(a.created_date || "").localeCompare(String(b.created_date || ""))))).catch(() => {});
  useEffect(() => { loadC(); }, []);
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
            <button type="button" onClick={() => setFeelOpen({})} className="h-7 px-3 rounded-full bg-[#F3EDE6] border border-[#E2D3C0] text-[#8A5F27] text-[12px] font-medium flex-shrink-0 hover:bg-[#EDE3D6]">Log</button>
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

      {/* Groups, styled like Plan › Routines: a card per group that opens in place. */}
      <div className="space-y-2.5">
        {[
          { key: "supp", title: "Supplements", icon: Pill, bg: "#F3E8D6", fg: "#8A5F27", items: dueSupp, extra: asNeeded.filter((r) => medKind(r) === "supplement"), open: suppOpen, setOpen: setSuppOpen, add: "Add a supplement", kind: "supplement", hasAny: supps.length > 0 },
          { key: "med", title: "Medicines", icon: Stethoscope, bg: "#EFEBE6", fg: "#6E6158", items: dueMed, extra: asNeeded.filter((r) => medKind(r) === "medicine"), open: medOpen, setOpen: setMedOpen, add: "Add a medicine", kind: "medicine", hasAny: medsOnly.length > 0 },
        ].map((g) => {
          const done = g.items.filter((r) => completeOn(r, today)).length;
          const all = [...g.items, ...g.extra];
          const sub = !all.length ? (g.hasAny ? "Nothing due today" : g.key === "med" ? "Inhaler, prescriptions…" : "Vitamins, probiotics…") : g.items.length ? "" : `${g.extra.length} when needed`;
          return (
            <div key={g.key} className="bg-card/60 border border-border/70 rounded-2xl">
              <GroupHead open={g.open} onFlip={() => flip(`guia.health.${g.key}`, !g.open, g.setOpen)} icon={g.icon} bg={g.bg} fg={g.fg} title={g.title} sub={sub}
                right={g.items.length ? <span className="text-[12px] text-muted-foreground whitespace-nowrap">{done} of {g.items.length}</span> : null} />
              {g.open && (
                <div className="px-2.5 pb-2.5 space-y-1.5">
                  {g.items.map((r) => {
                    const fin = completeOn(r, today); const st = streaks(r).current;
                    const line = [r.med?.dose ? doseText(r.med.dose, r.med.dose_unit) : medLabel(r.med), SLOTS.find(([k]) => k === r.slot)?.[1]?.toLowerCase(), fin ? "done today" : ""].filter(Boolean).join(" · ");
                    return (
                      <div key={r.id} className={`flex items-center gap-3 rounded-[14px] border pl-3.5 pr-1.5 py-2 transition-colors ${fin ? "bg-[#F6F3EC] border-border/50" : "bg-card border-border/70"}`}>
                        <button type="button" onClick={() => setEditing(r)} className="flex-1 min-w-0 text-left">
                          <span className="flex items-center gap-2">
                            <span className={`font-heading text-[15px] truncate ${fin ? "text-muted-foreground" : "text-foreground"}`}>{r.name}</span>
                            {st > 0 && <span className="text-[11px] font-medium px-1.5 py-0.5 rounded-full whitespace-nowrap inline-flex items-center gap-0.5 text-[#8A5F27] bg-[#F3E8D6]"><Flame className="w-3 h-3" strokeWidth={2} />{st}</span>}
                          </span>
                          {line && <span className="block text-[11px] text-muted-foreground mt-0.5 truncate">{line}</span>}
                        </button>
                        <button type="button" onClick={() => tick(r)} aria-label={fin ? `Undo ${r.name}` : `Took ${r.name}`} className="p-1.5 flex-shrink-0">
                          <span className="w-8 h-8 rounded-full flex items-center justify-center transition-colors" style={fin ? { background: "#8F7E74" } : { border: "1.5px solid #C6B3A2" }}>
                            <Check className="w-4 h-4" strokeWidth={2.2} style={{ color: fin ? "#fff" : "#A7773F" }} />
                          </span>
                        </button>
                      </div>
                    );
                  })}
                  {g.extra.map((r) => {
                    const last = (r.entries || [])[0]; const wk = weekCount(r);
                    return (
                      <div key={r.id} className="flex items-center gap-3 rounded-[14px] border bg-card border-border/70 pl-3.5 pr-2 py-2">
                        <button type="button" onClick={() => setEditing(r)} className="flex-1 min-w-0 text-left">
                          <span className="block font-heading text-[15px] text-foreground truncate">{r.name}</span>
                          <span className="block text-[11px] text-muted-foreground mt-0.5 truncate">{["When needed", last ? `last ${whenLabel(last.at).replace(/^Today/, "today").replace(/^Yesterday/, "yesterday")}` : "", wk ? `${wk} this week` : ""].filter(Boolean).join(" · ")}</span>
                        </button>
                        <button type="button" onClick={() => setFeelOpen({ pick: r.id })} aria-label={`Log ${r.name}`} className="text-[12.5px] px-3 py-1.5 rounded-full border border-[#C6B3A2] text-[#8A5F27] flex-shrink-0">Log</button>
                      </div>
                    );
                  })}
                  <button type="button" onClick={() => setEditing({ kind: g.kind })} className="w-full flex items-center justify-center gap-1 rounded-[14px] border border-dashed border-border py-2 text-[12.5px] text-[#A7773F]">
                    <Plus className="w-3.5 h-3.5" strokeWidth={1.8} />{g.add}
                  </button>
                </div>
              )}
            </div>
          );
        })}

        <CyclesGroup cycles={cycles} reload={loadC} Head={GroupHead} open={cycOpen} onFlip={() => flip("guia.health.cycles", !cycOpen, setCycOpen)} onSymptom={() => setFeelOpen({})} />

        {recent.length > 0 && (
          <div className="bg-card/60 border border-border/70 rounded-2xl">
            <GroupHead open={recentOpen} onFlip={() => flip("guia.health.recent", !recentOpen, setRecentOpen)} icon={History} bg="#EFEBE6" fg="#6E6158" title="Recent"
              sub={`Last: ${whenLabel(recent[0].at).replace(/^Today/, "today").replace(/^Yesterday/, "yesterday")}`} />
            {recentOpen && (
              <div className="px-2.5 pb-2.5">
                <div className="rounded-[14px] border border-border/70 bg-card px-3.5">
                  {shown.map((x, i) => (
                    <div key={x.l ? `f-${x.l.id}` : `m-${x.e.id}`} className={`flex items-start gap-2 py-2.5 ${i ? "border-t border-border/70" : ""}`}>
                      <div className="flex-1 min-w-0 text-[13px]">
                        <p className="text-[11.5px] text-muted-foreground">{whenLabel(x.at)}</p>
                        {x.l ? (
                          x.l.level == null && (x.l.took || []).length ? (
                            <>
                              <p className="text-foreground">{x.l.took.map(tookText).join(" · ")}</p>
                              {(x.l.tags || []).length > 0 && <p className="text-[12px] text-muted-foreground">{x.l.tags.join(", ")}</p>}
                            </>
                          ) : (
                            <>
                              <p className="text-foreground">{x.l.level != null ? `Felt ${feelName(x.l.level).toLowerCase()}` : "Check-in"}</p>
                              {((x.l.tags || []).length > 0 || (x.l.took || []).length > 0) && <p className="text-[12px] text-muted-foreground">{[(x.l.tags || []).join(", "), (x.l.took || []).map(tookText).join(" · ")].filter(Boolean).join(" · ")}</p>}
                            </>
                          )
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
                  <div className="flex border-t border-border/70 text-[12.5px] text-[#A7773F]">
                    {recent.length > 3 && <button type="button" onClick={() => setMoreRecent((v) => !v)} className="flex-1 py-2.5">{moreRecent ? "Show less" : `Show ${recent.length - 3} more`}</button>}
                    <button type="button" onClick={() => setHist(true)} className="flex-1 py-2.5">See all</button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {feelOpen && <FeelSheet routines={routines} logs={logs} initialLevel={feelOpen.level ?? null} preselect={feelOpen.pick || null} onClose={() => setFeelOpen(null)} onSaved={() => { loadFeel(); loadR(); }} />}
      {hist && <FeelHistory logs={logs} meds={asNeeded} onClose={() => setHist(false)} onLog={() => setFeelOpen({})} onExport={() => setExportOpen(true)} onDelete={delFeel} onDeleteEntry={delEntry} />}
      {exportOpen && <HealthExport who={user?.full_name || ""} logs={logs} routines={meds} cycles={cycles} onClose={() => setExportOpen(false)} />}
      {medsOpen && <MedsSheet meds={meds} onClose={() => setMedsOpen(false)} onEdit={(r) => { setMedsOpen(false); setTimeout(() => setEditing(r), 280); }} onAdd={() => setEditing({})} />}
      {editing && <MedEditor routine={editing.id ? editing : null} kind={editing.kind} onClose={() => setEditing(null)} onSaved={loadR} />}
    </div>
  );
}

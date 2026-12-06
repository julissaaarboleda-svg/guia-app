import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Check, Flame, Star, CalendarOff, ChevronRight } from "lucide-react";
import { getModule } from "@/lib/homeModules";
import RoutineSheet from "@/components/home/RoutineSheet";
import { colorOf, dayKey, isScheduled, doneOn, completeOn, stepsFor, streaks, scheduleLabel, DAY_SHORT } from "@/lib/routines";
// The last 7 days for one routine, oldest first: done, missed, off (not scheduled or before it existed), or today's progress.
// This week, Monday to Sunday: the dots start fresh every Monday and fill in as the week goes.
function weekDots(r) {
  const out = [];
  const created = String(r.created_date || "").slice(0, 10);
  const today = new Date();
  const todayKey = dayKey(today);
  for (let i = 0; i < 7; i++) {
    const d = new Date(today); d.setDate(today.getDate() - ((today.getDay() + 6) % 7) + i);
    const key = dayKey(d);
    const n = stepsFor(r, d).length;
    if (key > todayKey) out.push({ key, state: isScheduled(r, d) && n ? "future" : "off" });
    else if ((created && key < created) || !isScheduled(r, d) || !n) out.push({ key, state: "off" });
    else if (key === todayKey) out.push({ key, state: "today", frac: Math.min(1, doneOn(r, key) / n) });
    else out.push({ key, state: completeOn(r, key) ? "done" : "missed" });
  }
  return out;
}

// Routines in the order of the day.
const SLOT_ORDER = { morning: 0, anytime: 1, evening: 2 };
const fmtTime = (t) => { const [h, m] = String(t).split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m || 0).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };

// When an off-day routine is next due: "Tomorrow", "Next: Mon", or null.
const nextDue = (r) => {
  for (let i = 1; i <= 7; i++) {
    const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + i);
    if (isScheduled(r, d) && stepsFor(r, d).length) return i === 1 ? "Tomorrow" : `Next: ${DAY_SHORT[d.getDay()]}`;
  }
  return null;
};

const fmtShort = (d) => { try { return new Date(`${String(d).slice(0, 10)}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" }); } catch { return ""; } };

export default function TodaysFocus({ items, total = 0, starIds, onComplete, routines = [], onRoutineToggle, onRoutineStep, overdue = 0, undated = [] }) {
  const [sheetId, setSheetId] = useState(null);
  const navigate = useNavigate();
  const sheetRoutine = sheetId ? routines.find((x) => x.id === sheetId) : null;
  // The bug: sub-item ids (goal sub-tasks, project tasks, packing items)
  // are built from their array index. Completing one shifts every later
  // item's index down by one, so a completely different item can inherit
  // the id that was just marked "completing" a moment ago — making it look
  // auto-checked. Rather than change the id scheme (which the parent's
  // completion logic likely depends on via `subIndex`), this keeps its own
  // frozen copy of the list and only re-syncs from the parent once nothing
  // is mid-animation — so a shifted list from the parent can never arrive
  // while a completion is still playing out.
  const [localItems, setLocalItems] = useState(items);
  const [completingIds, setCompletingIds] = useState(new Set());

  useEffect(() => {
    if (completingIds.size === 0) setLocalItems(items);
  }, [items, completingIds.size]);

  const handleComplete = (it) => {
    if (completingIds.has(it.id)) return;
    setCompletingIds((prev) => new Set(prev).add(it.id));
    setTimeout(() => {
      onComplete(it);
      setCompletingIds((prev) => {
        const next = new Set(prev);
        next.delete(it.id);
        return next;
      });
    }, 320);
  };

  return (
    <section>
      <div className="flex items-end justify-between mb-2.5">
        <h2 className="font-heading text-[20px] text-foreground">Today</h2>
        <Link to="/goals" className="flex items-center gap-1 text-[11px] font-medium text-[#A7773F] transition-colors">
          {total > localItems.length ? `View All (${total})` : "View all"} <ArrowRight className="w-3 h-3" />
        </Link>
      </div>
      {(() => {
        const today = dayKey();
        const due = routines.filter((r) => isScheduled(r) && stepsFor(r).length);
        const off = routines.filter((r) => !(isScheduled(r) && stepsFor(r).length) && (r.steps || []).length);
        const doneCount = due.filter((r) => completeOn(r, today)).length;
        const head = "flex items-center justify-between px-3.5 pt-2.5 pb-1 text-[10px] tracking-[0.14em] uppercase text-muted-foreground";
        return (
          <div className="rounded-2xl bg-card border border-border/60 overflow-hidden">
            {(localItems.length > 0 || due.length > 0 || off.length > 0) && (
              <div className={head}>
                <span>Tasks</span>
                {overdue > 0 && <Link to="/goals?view=tasks" className="normal-case tracking-normal text-[11px] font-medium text-[#8F5F65]">{overdue} overdue</Link>}
              </div>
            )}
      {localItems.length === 0 ? (
        <p className="text-[13px] text-muted-foreground font-body py-4 text-center">Nothing pressing today. A calm, open day.</p>
      ) : (
        <div>
          {localItems.map((it, i) => {
            const mod = getModule(it.module);
            const Icon = mod.Icon;
            const isCompleting = completingIds.has(it.id);
            return (
              <div
                key={it.id}
                className={`flex items-center gap-3 px-3.5 py-2 transition-opacity duration-300 ${i !== 0 ? "border-t border-border/40" : ""} ${isCompleting ? "opacity-40" : ""}`}
              >
                <button
                  onClick={() => handleComplete(it)}
                  aria-label="Mark complete"
                  disabled={isCompleting}
                  className={`w-4 h-4 rounded-full border flex items-center justify-center flex-shrink-0 transition-colors group ${
                    isCompleting ? "border-forest bg-forest/10" : "border-muted-foreground/30 hover:border-forest hover:bg-forest/10"
                  }`}
                >
                  <Check className={`w-2.5 h-2.5 text-forest transition-opacity ${isCompleting ? "opacity-100" : "opacity-0 [@media(hover:hover)]:group-hover:opacity-60"}`} />
                </button>
                <div className={`flex-1 min-w-0 ${it.path ? "cursor-pointer" : ""}`} role={it.path ? "link" : undefined} onClick={() => it.path && navigate(it.path)}>
                  <p className="font-body text-[13.5px] text-foreground leading-snug flex items-center gap-1 min-w-0">
                    <span className="truncate">{it.title}</span>
                    {it.kind === "task" && starIds?.has(it.refId) && <Star className="w-3 h-3 text-[#A7773F] flex-shrink-0" strokeWidth={2} aria-label="One of this week's 3" />}
                  </p>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span
                      className="w-3.5 h-3.5 rounded-full flex items-center justify-center flex-shrink-0"
                      style={{ backgroundColor: `${mod.color}18`, color: mod.color }}
                    >
                      <Icon className="w-2 h-2" />
                    </span>
                    <span className="font-body text-[10px] text-muted-foreground truncate">{it.kind === "goal" && it.sub ? it.sub : mod.label}{(it.priority === "high" || it.priority === "urgent") && it.kind !== "goal" && it.kind !== "bill" ? ` · ${it.priority === "urgent" ? "Urgent" : "High"}` : ""}</span>
                  </div>
                </div>
                <span className={`text-[9.5px] font-body font-medium px-2 py-0.5 rounded-full flex-shrink-0 whitespace-nowrap ${it.dueIn < 0 ? "bg-[#F4E6E7] text-[#8F5F65]" : "bg-[#F3E8D6] text-[#8A5F27]"}`}>
                  {it.dueIn < 0 ? `Overdue · ${fmtShort(it.due)}` : "Today"}
                </span>
              </div>
            );
          })}
        </div>
      )}
            {(due.length > 0 || off.length > 0) && (
              <>
                <div className={`${head} border-t border-border/60 mt-1`}>
                  <span>Routines</span>
                  <span className="normal-case tracking-normal text-[11px]">{due.length ? `${doneCount} of ${due.length} done today` : "None due today"}</span>
                </div>
                <div className="grid grid-cols-2 gap-2 px-3 pt-1 pb-3">
                  {[...due].sort((x, y) => (SLOT_ORDER[x.slot] ?? 1) - (SLOT_ORDER[y.slot] ?? 1) || String(x.remind_at || "99").localeCompare(String(y.remind_at || "99")) || String(x.name).localeCompare(String(y.name))).map((r) => {
                    const c = colorOf(r); const n = stepsFor(r).length; const d = doneOn(r, today); const fin = d >= n;
                    const streak = (() => { try { return streaks(r).current || 0; } catch { return 0; } })();
                    const slot = { morning: "Morning", evening: "Evening" }[r.slot] || "Anytime";
                    return (
                      <div key={r.id} className="rounded-xl border border-border/60 bg-background/40 px-2.5 py-2 flex items-center gap-2">
                        <button type="button" onClick={() => setSheetId(r.id)} className="flex-1 min-w-0 text-left">
                          <span className="flex items-center text-[9.5px] tracking-[0.14em] uppercase font-medium" style={{ color: c }}>
                            <span className="truncate">{r.remind_at ? fmtTime(r.remind_at) : slot}</span>
                            {streak >= 2 && <span className="ml-auto pl-1 tracking-normal inline-flex items-center gap-0.5 text-[#A7773F] flex-shrink-0" title={`${streak}-day streak`}><Flame className="w-3 h-3" strokeWidth={2} />{streak}</span>}
                          </span>
                          <span className="block font-heading text-[14px] leading-[1.25] text-foreground truncate">{r.name.replace(/^(morning|evening)\s*[·:-]\s*/i, "")}</span>
                          <span className="flex gap-[3px] mt-1.5" aria-label="Last 7 days">
                            {weekDots(r).map((dt) => (
                              <span key={dt.key} className="w-[9px] h-[9px] rounded-full box-border"
                                style={dt.state === "done" ? { background: c }
                                  : dt.state === "missed" ? { border: `1.5px solid ${c}55` }
                                  : dt.state === "today" ? { background: `conic-gradient(${c} 0 ${Math.round(dt.frac * 100)}%, #EFE9DF ${Math.round(dt.frac * 100)}% 100%)`, boxShadow: `0 0 0 1px ${c}40` }
                                  : dt.state === "future" ? { border: "1px solid #E2D9C9" }
                                  : { background: "#F2EEE6" }} />
                            ))}
                          </span>
                        </button>
                        <button onClick={() => onRoutineToggle?.(r, !fin)} aria-label={fin ? `Undo ${r.name}` : `Complete ${r.name}`}
                          className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 transition-colors"
                          style={fin ? { background: c } : { border: `1.5px solid ${c}` }}>
                          <Check className="w-3.5 h-3.5" strokeWidth={2.4} style={{ color: fin ? "#fff" : c }} />
                        </button>
                      </div>
                    );
                  })}
                  {off.map((r) => {
                    const c = colorOf(r);
                    const when = nextDue(r);
                    return (
                      <button key={r.id} type="button" onClick={() => setSheetId(r.id)}
                        className="rounded-xl border border-dashed border-border bg-[#FBF8F3] px-2.5 py-2 flex items-center gap-2 text-left">
                        <span className="flex-1 min-w-0">
                          <span className="block text-[9.5px] tracking-[0.14em] uppercase font-medium text-muted-foreground truncate">{scheduleLabel(r)}</span>
                          <span className="block font-heading text-[14px] leading-[1.25] text-muted-foreground truncate">{r.name.replace(/^(morning|evening)\s*[·:-]\s*/i, "")}</span>
                          <span className="flex gap-[3px] mt-1.5" aria-label="Last 7 days">
                            {weekDots(r).map((dt) => (
                              <span key={dt.key} className="w-[9px] h-[9px] rounded-full box-border"
                                style={dt.state === "done" ? { background: c }
                                  : dt.state === "missed" ? { border: `1.5px solid ${c}55` }
                                  : dt.state === "future" ? { border: "1px solid #E2D9C9" }
                                  : { background: "#F2EEE6" }} />
                            ))}
                          </span>
                        </span>
                        {when && <span className="text-[10.5px] text-muted-foreground flex-shrink-0 whitespace-nowrap">{when}</span>}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        );
      })()}
      {undated.length > 0 && (
        <Link to="/goals?view=tasks" className="mt-2 flex items-center gap-2 px-1 text-[12.5px] text-muted-foreground hover:text-foreground">
          <CalendarOff className="w-4 h-4 flex-shrink-0" strokeWidth={1.6} />
          <span className="flex-1 min-w-0 truncate">{undated.length} {undated.length === 1 ? "task" : "tasks"} with no date{undated.length <= 2 ? `: ${undated.map((u) => u.title).join(", ")}` : ""}</span>
          <ChevronRight className="w-4 h-4 flex-shrink-0 text-muted-foreground/60" />
        </Link>
      )}
      {sheetRoutine && (
        <RoutineSheet routine={sheetRoutine}
          timeLabel={sheetRoutine.remind_at ? fmtTime(sheetRoutine.remind_at) : ({ morning: "Morning", evening: "Evening" }[sheetRoutine.slot] || "Anytime")}
          onStep={(r, id) => onRoutineStep?.(r, id)} onAll={(r, done) => onRoutineToggle?.(r, done)} onClose={() => setSheetId(null)} />
      )}
    </section>
  );
}

import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, Flame, CalendarOff, ChevronRight } from "lucide-react";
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


// Home: today's routines, and to-dos with no date. Dated to-dos live in the day view above.
export default function TodaysFocus({ routines = [], onRoutineToggle, onRoutineStep, undated = [] }) {
  const [sheetId, setSheetId] = useState(null);
  const sheetRoutine = sheetId ? routines.find((x) => x.id === sheetId) : null;
  return (
    <section>
      {(() => {
        const today = dayKey();
        const due = routines.filter((r) => isScheduled(r) && stepsFor(r).length);
        const off = routines.filter((r) => !(isScheduled(r) && stepsFor(r).length) && (r.steps || []).length);
        const doneCount = due.filter((r) => completeOn(r, today)).length;
        const head = "flex items-center justify-between px-3.5 pt-2.5 pb-1 text-[10px] tracking-[0.14em] uppercase text-muted-foreground";
        if (!due.length && !off.length) return null;
        return (
          <div className="rounded-2xl bg-card border border-border/60 overflow-hidden">
            {(due.length > 0 || off.length > 0) && (
              <>
                <div className={head}>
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

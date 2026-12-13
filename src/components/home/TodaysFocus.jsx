import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, Flame, CalendarOff, ChevronRight, ChevronDown, Leaf, Sunrise, Moon, Clock, Dumbbell, UtensilsCrossed, BookOpen, Droplets, Pill, Sparkles, Footprints, Heart, Languages } from "lucide-react";
import RoutineSheet from "@/components/home/RoutineSheet";
import { colorOf, dayKey, isScheduled, doneOn, completeOn, stepsFor, streaks, scheduleLabel, DAY_SHORT } from "@/lib/routines";
// A small icon for each routine pill: from its name, otherwise from its time of day.
const NAME_ICONS = [
  [/workout|gym|exercise|train|yoga|pilates|stretch/i, Dumbbell], [/walk|run|steps/i, Footprints], [/meal|eat|breakfast|lunch|dinner|food|fast/i, UtensilsCrossed],
  [/language|spanish|english|french|italian|portuguese/i, Languages], [/read|book|study|journal|write/i, BookOpen], [/water|drink|hydrat/i, Droplets],
  [/vitamin|supplement|synbiotic|medic|pill/i, Pill], [/skin|face|hair|beauty|self.?care/i, Sparkles], [/pray|meditat|gratitude|breath/i, Heart],
];
const iconFor = (r) => (NAME_ICONS.find(([re]) => re.test(r.name || "")) || [])[1] || ({ morning: Sunrise, evening: Moon }[r.slot] || Clock);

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
export default function TodaysFocus({ routines = [], onRoutineToggle, onRoutineStep, undated = [], upkeepDue = 0 }) {
  const [sheetId, setSheetId] = useState(null);
  // Routines start folded to the header line; opening is remembered on this device.
  const [open, setOpen] = useState(() => { try { return localStorage.getItem("guia-home-routines-shown") === "1"; } catch { return false; } });
  const toggle = () => setOpen((o) => { try { localStorage.setItem("guia-home-routines-shown", o ? "0" : "1"); } catch { /* fine */ } return !o; });
  const sheetRoutine = sheetId ? routines.find((x) => x.id === sheetId) : null;
  return (
    <section>
      {(() => {
        const today = dayKey();
        const due = routines.filter((r) => isScheduled(r) && stepsFor(r).length);
        const off = routines.filter((r) => !(isScheduled(r) && stepsFor(r).length) && (r.steps || []).length);
        const doneCount = due.filter((r) => completeOn(r, today)).length;
        if (!due.length && !off.length && !upkeepDue) return null;
        return (
          <div className="rounded-2xl bg-card border border-border/60 overflow-hidden">
            <button type="button" onClick={toggle} aria-expanded={open} className={`w-full flex items-center gap-2 px-4 text-left ${open ? "pt-3 pb-1" : "py-2.5"}`}>
              <Leaf className="w-4 h-4 text-[#7D8A53] flex-shrink-0" strokeWidth={1.8} />
              <span className="font-heading text-[15px] text-foreground">Routines</span>
              <span className="ml-auto text-[12px] text-muted-foreground whitespace-nowrap">{due.length ? (upkeepDue ? `${doneCount} of ${due.length}` : `${doneCount} of ${due.length} done today`) : (upkeepDue ? "" : "None due today")}{upkeepDue ? <>{due.length ? " · " : ""}<span className="text-[#566033]">{upkeepDue} upkeep due</span></> : null}</span>
              <ChevronDown className={`w-4 h-4 text-muted-foreground flex-shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
            </button>
            {/* One pill per routine, two across, in the order of the day. */}
            {open && <>
            <div className="grid grid-cols-2 gap-2 px-3.5 pt-1.5 pb-2">
              {[...due].sort((x, y) => (SLOT_ORDER[x.slot] ?? 1) - (SLOT_ORDER[y.slot] ?? 1) || String(x.remind_at || "99").localeCompare(String(y.remind_at || "99")) || String(x.name).localeCompare(String(y.name))).map((r) => {
                const c = colorOf(r); const n = stepsFor(r).length; const d = doneOn(r, today); const fin = d >= n;
                const streak = (() => { try { return streaks(r).current || 0; } catch { return 0; } })();
                const slot = { morning: "Morning", evening: "Evening" }[r.slot] || "Anytime";
                const Icon = iconFor(r);
                const name = r.name.replace(/^(morning|evening)\s*[·:-]\s*/i, "");
                return (
                  <div key={r.id} className={`min-w-0 flex items-center gap-2 rounded-full border pl-3 pr-1.5 py-1.5 transition-colors ${fin ? "bg-[#F5F2EA] border-border/50" : "bg-background/60 border-border/70"}`}>
                    <button type="button" onClick={() => setSheetId(r.id)} className="flex-1 flex items-center gap-2.5 min-w-0 text-left">
                      <Icon className="w-5 h-5 flex-shrink-0 text-[#A7773F]" strokeWidth={1.5} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1 text-[10.5px] font-medium leading-none" style={{ color: c }}>
                          {r.remind_at ? fmtTime(r.remind_at) : slot}
                          {streak >= 2 && <span className="inline-flex items-center gap-0.5 text-[#A7773F]" title={`${streak}-day streak`}><Flame className="w-3 h-3" strokeWidth={2} />{streak}</span>}
                        </span>
                        <span className={`block text-[13.5px] leading-tight mt-0.5 truncate ${fin ? "text-muted-foreground line-through decoration-[1px]" : "text-foreground"}`}>{name}</span>
                      </span>
                    </button>
                    <button onClick={() => onRoutineToggle?.(r, !fin)} aria-label={fin ? `Undo ${r.name}` : `Complete ${r.name}`}
                      className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 transition-colors"
                      style={fin ? { background: c } : { border: "1.5px solid #D9CFC1" }}>
                      {fin && <Check className="w-3.5 h-3.5" strokeWidth={2.4} style={{ color: "#fff" }} />}
                    </button>
                  </div>
                );
              })}
              {off.map((r) => {
                const Icon = iconFor(r);
                const when = nextDue(r);
                return (
                  <button key={r.id} type="button" onClick={() => setSheetId(r.id)}
                    className="min-w-0 flex items-center gap-2.5 rounded-full border border-dashed border-border bg-[#FBF8F3] pl-3 pr-3.5 py-1.5 text-left">
                    <Icon className="w-[18px] h-[18px] flex-shrink-0 text-muted-foreground" strokeWidth={1.6} />
                    <span className="min-w-0">
                      <span className="block text-[10.5px] leading-none text-muted-foreground">{when || scheduleLabel(r)}</span>
                      <span className="block text-[13.5px] leading-tight mt-0.5 truncate text-muted-foreground">{r.name.replace(/^(morning|evening)\s*[·:-]\s*/i, "")}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            <Link to="/goals?view=routines" className="flex items-center justify-end gap-0.5 px-4 pb-3 text-[12px] text-[#A7773F]">All routines<ChevronRight className="w-3.5 h-3.5" /></Link>
            </>}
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

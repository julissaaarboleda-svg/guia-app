import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Trophy, Sparkles } from "lucide-react";
import { streaks } from "@/lib/routines";
import { isoDay } from "@/lib/upkeep";

const localDay = (s) => (s ? isoDay(new Date(s)) : "");
const dayName = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { weekday: "long" });

// This week's wins, and one small suggestion worked out from your own plan (no AI, no cost).
export default function WeekWins({ tasks = [], routines = [], upkeep = [], onMove }) {
  const [moved, setMoved] = useState(null);
  const today = isoDay();

  const wins = useMemo(() => {
    const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    const monday = isoDay(d);
    const inWeek = (k) => k && k >= monday && k <= today;
    const tasksDone = tasks.filter((t) => t.completed && inWeek(localDay(t.completed_at))).length;
    const upDone = upkeep.reduce((n, u) => n + (u.history || []).filter(inWeek).length, 0);
    const streak = routines.reduce((m, r) => { try { return Math.max(m, streaks(r).current || 0); } catch { return m; } }, 0);
    const parts = [];
    if (tasksDone) parts.push(`${tasksDone} ${tasksDone === 1 ? "task" : "tasks"} done`);
    if (upDone) parts.push(`${upDone} upkeep`);
    if (streak >= 2) parts.push(`${streak}-day streak`);
    return parts;
  }, [tasks, routines, upkeep, today]);

  const insight = useMemo(() => {
    const open = tasks.filter((t) => !t.completed && t.due_date);
    // The next 7 days, starting tomorrow: find a crowded day and a lighter one.
    const days = Array.from({ length: 7 }, (_, i) => { const x = new Date(`${today}T12:00:00`); x.setDate(x.getDate() + i + 1); return isoDay(x); });
    const count = (k) => open.filter((t) => t.due_date === k).length + upkeep.filter((u) => u.next_due === k).length;
    let busy = null, light = null;
    days.forEach((k) => {
      const n = count(k);
      if (!busy || n > busy.n) busy = { k, n };
      if (!light || n < light.n) light = { k, n };
    });
    if (busy && busy.n >= 4 && light && busy.n - light.n >= 3) {
      const t = open.find((x) => x.due_date === busy.k && !x.due_time && !x.business_entry_id) || open.find((x) => x.due_date === busy.k && !x.due_time);
      if (t) return { kind: "move", text: `${dayName(busy.k)} has ${busy.n} things planned. Move "${t.title}" to ${dayName(light.k)}?`, task: t, to: light.k };
    }
    const late = open.filter((t) => t.due_date < today).length;
    if (late >= 3) return { kind: "late", text: `${late} tasks are overdue. Pick one and finish it today.` };
    return null;
  }, [tasks, upkeep, today]);

  if (!wins.length && !insight && !moved) return null;
  return (
    <section className="rounded-2xl bg-[#EEF0E4] border border-[#DCE1CB] px-4 py-3" aria-label="This week">
      <div className="flex items-center gap-2.5 text-[#4F5835]">
        <Trophy className="w-[18px] h-[18px] flex-shrink-0" strokeWidth={1.7} />
        <span className="text-[13px]">{wins.length ? `This week: ${wins.join(" · ")}` : "A fresh week. One small win counts."}</span>
      </div>
      {(insight || moved) && (
        <div className="flex items-center gap-2.5 mt-2.5 pt-2.5 border-t border-[#D5DAC2]">
          <Sparkles className="w-[18px] h-[18px] flex-shrink-0 text-[#A7773F]" strokeWidth={1.7} />
          <span className="flex-1 min-w-0 text-[12.5px] text-[#5A524C] leading-snug">{moved || insight.text}</span>
          {!moved && insight.kind === "move" && (
            <button type="button" onClick={async () => { await onMove?.(insight.task, insight.to); setMoved(`Moved to ${dayName(insight.to)}.`); }}
              className="flex-shrink-0 text-[12px] text-[#8A5F27] border border-[#D9C3A3] bg-[#FDFCFA] rounded-full px-3 py-1">Move</button>
          )}
          {!moved && insight.kind === "late" && (
            <Link to="/goals?view=tasks" className="flex-shrink-0 text-[12px] text-[#8A5F27] border border-[#D9C3A3] bg-[#FDFCFA] rounded-full px-3 py-1">See</Link>
          )}
        </div>
      )}
    </section>
  );
}

import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { iso, addDays, weekStart, weekDays, clock } from "@/lib/events";
import { buildDayItems, KIND_COLOR } from "@/lib/calendarItems";

// Home: this week at a glance, and what's next. Tap a day to open the calendar there.
export default function WeekStrip({ events, tasks, goals, fin, trips, plans, meId }) {
  const navigate = useNavigate();
  const now = new Date();
  const todayIso = iso(now);
  const days = weekDays(weekStart(now));
  const ahead = [...days, ...weekDays(addDays(weekStart(now), 7))]; // for "next" when this week is done
  const items = useMemo(() => buildDayItems({ events, tasks, goals, fin, trips, plans, meId }, ahead), [events, tasks, goals, fin, trips, plans, meId]); // eslint-disable-line react-hooks/exhaustive-deps

  const nowHM = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const today = items.filter((x) => x.date === todayIso);
  const nextToday = today.find((x) => x.time && x.time >= nowHM) || today.find((x) => !x.time && (x.kind === "event" || x.kind === "plan"));
  const tomorrowIso = iso(addDays(now, 1));
  const nextLater = !nextToday && items.find((x) => x.date === tomorrowIso);
  const next = nextToday || nextLater;

  return (
    <section className="bg-card border border-border/60 rounded-2xl px-2.5 pt-2.5 pb-2" aria-label="This week">
      <div className="grid grid-cols-7 gap-1">
        {days.map((d) => {
          const ds = iso(d);
          const dots = [...new Set(items.filter((x) => x.date === ds).map((x) => KIND_COLOR[x.kind]))].slice(0, 3);
          const on = ds === todayIso;
          return (
            <button key={ds} type="button" onClick={() => navigate(`/calendar?date=${ds}`)} aria-label={d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
              className={`rounded-xl py-1.5 flex flex-col items-center ${on ? "bg-[#2E2A27] text-[#F7F3EC]" : ds < todayIso ? "text-muted-foreground/60" : "text-muted-foreground"}`}>
              <span className="text-[10px]">{d.toLocaleDateString("en-US", { weekday: "narrow" })}</span>
              <span className={`text-[14px] font-medium ${on ? "" : "text-foreground"}`}>{d.getDate()}</span>
              <span className="flex gap-0.5 h-1.5 mt-0.5">{dots.map((c) => <span key={c} className="w-1.5 h-1.5 rounded-full" style={{ background: c }} />)}</span>
            </button>
          );
        })}
      </div>
      <button type="button" onClick={() => navigate(`/calendar${next ? `?date=${next.date}` : ""}`)} className="w-full flex items-center gap-2 border-t border-border/60 mt-2 pt-2 px-1.5 text-left">
        {next && <span className="w-[3px] h-4 rounded-full flex-shrink-0" style={{ background: KIND_COLOR[next.kind] }} />}
        <span className="flex-1 min-w-0 truncate text-[12.5px] text-foreground">
          {next ? <>{nextToday ? "Next" : "Tomorrow"}: <span className="font-medium">{next.title}</span>{next.time ? ` · ${clock(next.time)}` : ""}</> : <span className="text-muted-foreground">Nothing planned today</span>}
        </span>
        <span className="text-[12px] text-[#A7773F] font-medium inline-flex items-center flex-shrink-0">Calendar <ChevronRight className="w-3.5 h-3.5" /></span>
      </button>
    </section>
  );
}

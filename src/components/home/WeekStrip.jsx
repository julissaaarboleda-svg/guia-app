import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { iso, addDays, weekStart, weekDays, clock, occurrences, possessive } from "@/lib/events";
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
  // Nothing left today: the next day that has something.
  const nextLater = !nextToday && items.find((x) => x.date > todayIso);
  const next = nextToday || nextLater;

  // Birthdays: today, or coming up within a week (when asked to be reminded early).
  const bdays = (events || []).filter((e) => e.kind === "birthday").map((e) => {
    const d = occurrences(e, todayIso, iso(addDays(now, 7)))[0];
    return d ? { e, d, n: Math.round((new Date(`${d}T12:00:00`) - new Date(`${todayIso}T12:00:00`)) / 864e5) } : null;
  }).filter(Boolean).filter((b) => b.n === 0 || (b.n === 7 || b.n <= 3) && b.e.remind_set && b.e.remind !== "day").sort((a, b) => a.n - b.n);
  const bday = bdays[0];
  const firstName = (n) => String(n || "").split(" ")[0];

  return (
    <section className="bg-card border border-border/60 rounded-2xl px-2.5 pt-2.5 pb-2" aria-label="This week">
      {bday && (
        <button type="button" onClick={() => navigate(`/calendar?date=${bday.d}`)} className="w-full flex items-center gap-2 bg-[#F1E4E5] text-[#7E5358] rounded-full px-3 py-1.5 mb-2 text-left text-[12.5px]">
          <span aria-hidden="true">{bday.n === 0 ? "🎉" : "🎂"}</span>
          <span className="flex-1 min-w-0 truncate">
            {bday.n === 0 ? <>It's <b className="font-medium">{possessive(bday.e.title)}</b> birthday today</> : <><b className="font-medium">{possessive(firstName(bday.e.title))}</b> birthday is {bday.n === 1 ? "tomorrow" : new Date(`${bday.d}T12:00:00`).toLocaleDateString("en-US", { weekday: "long" })}{bday.n === 7 ? " next week" : ""}</>}
          </span>
          <ChevronRight className="w-3.5 h-3.5 flex-shrink-0" />
        </button>
      )}
      <div className="flex items-baseline justify-between px-1.5 pb-1 text-[11px] text-muted-foreground">
        <span>{days[0].getMonth() === days[6].getMonth() ? days[0].toLocaleDateString("en-US", { month: "long" }) : `${days[0].toLocaleDateString("en-US", { month: "short" })} – ${days[6].toLocaleDateString("en-US", { month: "short" })}`}</span>
        <span>{days[0].toLocaleDateString("en-US", { month: "short", day: "numeric" })} – {days[6].toLocaleDateString("en-US", days[0].getMonth() === days[6].getMonth() ? { day: "numeric" } : { month: "short", day: "numeric" })}</span>
      </div>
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
          {next ? <>{nextToday ? "Next" : next.date === tomorrowIso ? "Tomorrow" : new Date(`${next.date}T12:00:00`).toLocaleDateString("en-US", next.date <= iso(addDays(now, 6)) ? { weekday: "long" } : { month: "short", day: "numeric" })}: <span className="font-medium">{next.title}</span>{next.time ? ` · ${clock(next.time)}` : ""}</> : <span className="text-muted-foreground">Nothing planned today</span>}
        </span>
        <span className="text-[12px] text-[#A7773F] font-medium inline-flex items-center flex-shrink-0">Calendar <ChevronRight className="w-3.5 h-3.5" /></span>
      </button>
    </section>
  );
}

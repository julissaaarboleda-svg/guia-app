import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronLeft, ChevronRight, ChevronDown, ChevronUp, AlertCircle, Check, Star, CalendarDays } from "lucide-react";
import { iso, addDays, clock, occurrences, possessive } from "@/lib/events";
import { buildDayItems, KIND_COLOR } from "@/lib/calendarItems";
import { getModule } from "@/lib/homeModules";
import { daysUntil, dueLabel } from "@/lib/upkeep";

const fmtShort = (d) => { try { return new Date(`${String(d).slice(0, 10)}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" }); } catch { return ""; } };
// Kinds that come from the to-do side (checked off here), not the calendar side.
const TODO_KINDS = new Set(["task", "step", "bill"]);
// Small category tag on each to-do: a soft brand color per category.
const TAG_STYLE = {
  personal: "bg-[#F4E6E7] text-[#8F5F65]", health: "bg-[#F4E6E7] text-[#8F5F65]", family: "bg-[#F4E6E7] text-[#8F5F65]",
  school: "bg-[#EEF0E4] text-[#566033]", education: "bg-[#EEF0E4] text-[#566033]", work: "bg-[#EEF0E4] text-[#566033]", career: "bg-[#EEF0E4] text-[#566033]", business: "bg-[#EEF0E4] text-[#566033]",
  finance: "bg-[#F3E8D6] text-[#8A5F27]", money: "bg-[#F3E8D6] text-[#8A5F27]", home: "bg-[#F3E8D6] text-[#8A5F27]",
  upkeep: "bg-[#E9EDDC] text-[#4F5835]",
};
const UPKEEP_COLOR = "#7D8A53";
const tagStyle = (t) => TAG_STYLE[String(t || "").toLowerCase()] || "bg-[#EFE9DF] text-[#6F6760]";

// Home's day view: a fixed Monday–Sunday week (arrows move between weeks). Tap a day to see what's on it.
// Overdue sits on one line above, opening to the list.
export default function WeekStrip({ events, tasks, goals, fin, trips, plans, meId, focusAll = [], onComplete, starIds, upkeep = [], onUpkeepDone }) {
  const navigate = useNavigate();
  const now = new Date();
  const todayIso = iso(now);
  const [week, setWeek] = useState(0); // 0 = this week
  const monday = addDays(now, -((now.getDay() + 6) % 7) + week * 7);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(monday, i)), [todayIso, week]); // eslint-disable-line react-hooks/exhaustive-deps
  const items = useMemo(() => buildDayItems({ events, tasks, goals, fin, trips, plans, meId }, days), [events, tasks, goals, fin, trips, plans, meId, days]);
  const [sel, setSel] = useState(todayIso);
  const [openOverdue, setOpenOverdue] = useState(false);
  const [done, setDone] = useState(new Set()); // fading out after a check
  const inView = (ds) => ds >= iso(days[0]) && ds <= iso(days[6]);
  // Keep the chosen day inside the week shown (and on today after midnight).
  const selIso = inView(sel) ? sel : inView(todayIso) ? todayIso : iso(days[0]);
  const goWeek = (n) => { const w = week + n; setWeek(w); setSel(w === 0 ? todayIso : iso(addDays(now, -((now.getDay() + 6) % 7) + w * 7))); };

  const overdue = focusAll.filter((it) => it.dueIn < 0);

  // The chosen day: calendar items, plus (today) the to-dos due today from every tab.
  const dayList = useMemo(() => {
    const cal = items.filter((x) => x.date === selIso);
    // Upkeep: on its day; today also picks up anything late, with a check to mark it done.
    const up = upkeep.filter((u) => (selIso === todayIso ? daysUntil(u.next_due) <= 0 : u.next_due === selIso)).map((u) => ({
      key: `up-${u.id}`, kind: "upkeep", title: u.name, sub: selIso === todayIso && daysUntil(u.next_due) < 0 ? dueLabel(u) : "", tag: "Upkeep",
      to: "/goals?view=routines", upkeep: selIso === todayIso ? u : null,
    }));
    if (selIso !== todayIso) return [...cal.map((x) => ({ ...x, todo: x.ref || null })), ...up];
    const todos = focusAll.filter((it) => it.dueIn === 0).map((it) => ({ key: it.id, kind: it.kind === "bill" ? "bill" : "task", title: it.title, sub: it.kind === "goal" && it.sub ? it.sub : "", tag: it.tag || getModule(it.module).label, to: it.path, todo: it }));
    return [...cal.filter((x) => !TODO_KINDS.has(x.kind)), ...todos, ...up];
  }, [items, focusAll, selIso, todayIso, upkeep]);

  const check = (key, todo, up) => {
    if (done.has(key)) return;
    setDone((s) => new Set(s).add(key));
    setTimeout(() => { if (up) onUpkeepDone?.(up); else onComplete?.(todo); setDone((s) => { const n = new Set(s); n.delete(key); return n; }); }, 320);
  };

  // Birthdays: today, or coming up within a week (when asked to be reminded early).
  const bdays = (events || []).filter((e) => e.kind === "birthday").map((e) => {
    const d = occurrences(e, todayIso, iso(addDays(now, 7)))[0];
    return d ? { e, d, n: Math.round((new Date(`${d}T12:00:00`) - new Date(`${todayIso}T12:00:00`)) / 864e5) } : null;
  }).filter(Boolean).filter((b) => b.n === 0 || (b.n === 7 || b.n <= 3) && b.e.remind_set && b.e.remind !== "day").sort((a, b) => a.n - b.n);
  const bday = bdays[0];
  const firstName = (n) => String(n || "").split(" ")[0];

  const selDate = new Date(`${selIso}T12:00:00`);
  const dayName = selIso === todayIso ? "Today" : selIso === iso(addDays(now, 1)) ? "Tomorrow" : selDate.toLocaleDateString("en-US", { weekday: "long" });
  const first = days[0], last = days[6];
  const sameMonth = first.getMonth() === last.getMonth();

  const Circle = ({ k, todo, up }) => (
    <button type="button" onClick={() => check(k, todo, up)} aria-label="Mark complete"
      className={`w-[18px] h-[18px] rounded-full border flex items-center justify-center flex-shrink-0 transition-colors ${done.has(k) ? "border-forest bg-forest/10" : "border-muted-foreground/30"}`}>
      <Check className={`w-2.5 h-2.5 text-forest ${done.has(k) ? "opacity-100" : "opacity-0"}`} />
    </button>
  );

  return (
    <section className="bg-card border border-border/60 rounded-2xl overflow-hidden" aria-label="Your days">
      <div className="px-2.5 pt-2 pb-1">
        {bday && (
          <button type="button" onClick={() => navigate(`/calendar?date=${bday.d}`)} className="w-full flex items-center gap-2 bg-[#F1E4E5] text-[#7E5358] rounded-full px-3 py-1.5 mb-2 text-left text-[12.5px]">
            <span aria-hidden="true">{bday.n === 0 ? "🎉" : "🎂"}</span>
            <span className="flex-1 min-w-0 truncate">
              {bday.n === 0 ? <>It's <b className="font-medium">{possessive(bday.e.title)}</b> birthday today</> : <><b className="font-medium">{possessive(firstName(bday.e.title))}</b> birthday is {bday.n === 1 ? "tomorrow" : new Date(`${bday.d}T12:00:00`).toLocaleDateString("en-US", { weekday: "long" })}{bday.n === 7 ? " next week" : ""}</>}
            </span>
            <ChevronRight className="w-3.5 h-3.5 flex-shrink-0" />
          </button>
        )}
        <div className="flex items-center gap-1 px-1.5 pt-0.5 pb-1">
          <button type="button" onClick={() => navigate("/calendar")} className="flex-1 min-w-0 text-left font-heading text-[15px] text-foreground truncate">
            {sameMonth ? `${first.toLocaleDateString("en-US", { month: "short" })} ${first.getDate()} – ${last.getDate()}` : `${fmtShort(iso(first))} – ${fmtShort(iso(last))}`}
          </button>
          {week !== 0 && <button type="button" onClick={() => { setWeek(0); setSel(todayIso); }} className="text-[12px] text-[#A7773F] px-2">This week</button>}
          <button type="button" onClick={() => goWeek(-1)} aria-label="Previous week" className="w-8 h-8 flex items-center justify-center text-muted-foreground"><ChevronLeft className="w-4 h-4" /></button>
          <button type="button" onClick={() => goWeek(1)} aria-label="Next week" className="w-8 h-8 flex items-center justify-center text-muted-foreground"><ChevronRight className="w-4 h-4" /></button>
        </div>
        <div className="grid grid-cols-7 gap-1">
          {days.map((d) => {
            const ds = iso(d);
            const dots = [...new Set([...items.filter((x) => x.date === ds).map((x) => KIND_COLOR[x.kind]), ...(upkeep.some((u) => u.next_due === ds) ? [UPKEEP_COLOR] : [])])].slice(0, 3);
            const on = ds === selIso;
            return (
              <button key={ds} type="button" onClick={() => setSel(ds)} aria-pressed={on} aria-label={d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
                className={`rounded-xl py-1 flex flex-col items-center transition-colors ${on ? "bg-[#3A352F] text-[#FAF9F6]" : "text-muted-foreground"}`}>
                <span className="text-[10px]">{ds === todayIso && !on ? "Today" : d.toLocaleDateString("en-US", { weekday: "narrow" })}</span>
                <span className={`text-[13.5px] font-medium leading-tight ${on ? "" : "text-foreground"}`}>{d.getDate()}</span>
                <span className="flex gap-0.5 h-1.5 mt-0.5">{dots.map((c) => <span key={c} className="w-1.5 h-1.5 rounded-full" style={{ background: on ? "#FAF9F6" : c }} />)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {overdue.length > 0 && (
        <>
          <button type="button" onClick={() => setOpenOverdue((o) => !o)} aria-expanded={openOverdue}
            className="w-full flex items-center gap-2 border-t border-border/60 bg-[#FAF1F1] px-4 py-2 text-left text-[12.5px] text-[#8F5F65]">
            <AlertCircle className="w-4 h-4 flex-shrink-0" strokeWidth={1.8} />
            <span className="flex-1 font-medium">{overdue.length} overdue</span>
            {openOverdue ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {openOverdue && overdue.map((it) => (
            <div key={it.id} className={`flex items-center gap-3 px-4 py-2.5 border-t border-border/40 bg-[#FDF9F9] transition-opacity duration-300 ${done.has(it.id) ? "opacity-40" : ""}`}>
              <Circle k={it.id} todo={it} />
              <button type="button" onClick={() => it.path && navigate(it.path)} className="flex-1 min-w-0 text-left">
                <span className="flex items-center gap-1 text-[13.5px] text-foreground leading-snug min-w-0">
                  <span className="truncate">{it.title}</span>
                  {it.kind === "task" && starIds?.has(it.refId) && <Star className="w-3 h-3 text-[#A7773F] flex-shrink-0" strokeWidth={2} aria-label="One of this week's 3" />}
                </span>
                <span className="block text-[11px] text-muted-foreground truncate">{it.kind === "goal" && it.sub ? it.sub : getModule(it.module).label} · was due {fmtShort(it.due)}</span>
              </button>
            </div>
          ))}
        </>
      )}

      <div className="flex items-baseline justify-between border-t border-border/60 px-4 pt-2.5 pb-0.5">
        <h2 className="font-heading text-[15px] text-foreground">{dayName}</h2>
        <span className="text-[11.5px] text-muted-foreground">{selDate.toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>
      </div>
      {dayList.length === 0 ? (
        <p className="px-4 pt-0.5 pb-2.5 text-[12.5px] text-muted-foreground">
          {selIso === todayIso ? (overdue.length ? "Nothing else planned today." : "Nothing planned today. A calm, open day.") : "Nothing planned."}
        </p>
      ) : (
        <div className="pb-1">
          {dayList.map((x) => (
            <div key={x.key} className={`flex items-center gap-3 px-4 transition-opacity duration-300 ${done.has(x.key) ? "opacity-40" : ""}`}>
              {x.upkeep ? <Circle k={x.key} up={x.upkeep} /> : x.todo ? <Circle k={x.key} todo={x.todo} /> : <span className="w-[3px] h-6 rounded-full flex-shrink-0 mx-[7.5px]" style={{ background: KIND_COLOR[x.kind] || UPKEEP_COLOR }} />}
              <button type="button" onClick={() => (x.to ? navigate(x.to) : navigate(`/calendar?date=${selIso}`))} className="flex-1 min-w-0 flex items-center gap-2 text-left py-2 border-b border-border/40">
                <span className="flex-1 min-w-0">
                  <span className="block text-[13.5px] text-foreground leading-snug truncate">{x.title}</span>
                  {(x.sub || x.time) && <span className={`block text-[11px] truncate ${x.kind === "upkeep" ? "text-[#A0504A]" : "text-muted-foreground"}`}>{x.kind === "event" || x.ev ? x.sub : [x.time ? clock(x.time) : "", x.sub].filter(Boolean).join(" · ")}</span>}
                </span>
                {x.tag && <span className={`flex-shrink-0 text-[10.5px] px-2 py-0.5 rounded-full ${tagStyle(x.tag)}`}>{x.tag}</span>}
                <ChevronRight className="w-4 h-4 text-muted-foreground/70 flex-shrink-0" />
              </button>
            </div>
          ))}
        </div>
      )}
      <button type="button" onClick={() => navigate(`/calendar?date=${selIso}`)} className="w-full flex items-center gap-3 px-4 py-2.5 text-left text-[13px] text-foreground">
        <CalendarDays className="w-4 h-4 text-muted-foreground flex-shrink-0" strokeWidth={1.6} />
        <span className="flex-1">View full calendar</span>
        <ChevronRight className="w-4 h-4 text-muted-foreground/70" />
      </button>
    </section>
  );
}

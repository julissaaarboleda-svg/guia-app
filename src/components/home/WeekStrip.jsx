import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronRight, ChevronDown, ChevronUp, AlertCircle, Check, Plus, Star } from "lucide-react";
import { iso, addDays, clock, occurrences, possessive } from "@/lib/events";
import { buildDayItems, KIND_COLOR } from "@/lib/calendarItems";
import { getModule } from "@/lib/homeModules";

const fmtShort = (d) => { try { return new Date(`${String(d).slice(0, 10)}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" }); } catch { return ""; } };
// Kinds that come from the to-do side (checked off here), not the calendar side.
const TODO_KINDS = new Set(["task", "step", "bill"]);

// Home's day view: the next 7 days starting today. Tap a day to see what's on it.
// Overdue sits on one line above, opening to the list.
export default function WeekStrip({ events, tasks, goals, fin, trips, plans, meId, focusAll = [], onComplete, starIds }) {
  const navigate = useNavigate();
  const now = new Date();
  const todayIso = iso(now);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(now, i)), [todayIso]); // eslint-disable-line react-hooks/exhaustive-deps
  const items = useMemo(() => buildDayItems({ events, tasks, goals, fin, trips, plans, meId }, days), [events, tasks, goals, fin, trips, plans, meId, days]);
  const [sel, setSel] = useState(todayIso);
  const [openOverdue, setOpenOverdue] = useState(false);
  const [done, setDone] = useState(new Set()); // fading out after a check
  const selIso = sel < todayIso ? todayIso : sel; // after midnight

  const overdue = focusAll.filter((it) => it.dueIn < 0);

  // The chosen day: calendar items, plus (today) the to-dos due today from every tab.
  const dayList = useMemo(() => {
    const cal = items.filter((x) => x.date === selIso);
    if (selIso !== todayIso) return cal.map((x) => ({ ...x, todo: x.ref || null }));
    const todos = focusAll.filter((it) => it.dueIn === 0).map((it) => ({ key: it.id, kind: it.kind === "bill" ? "bill" : "task", title: it.title, sub: it.kind === "goal" && it.sub ? it.sub : getModule(it.module).label, to: it.path, todo: it }));
    return [...cal.filter((x) => !TODO_KINDS.has(x.kind)), ...todos];
  }, [items, focusAll, selIso, todayIso]);

  const check = (key, todo) => {
    if (done.has(key)) return;
    setDone((s) => new Set(s).add(key));
    setTimeout(() => { onComplete?.(todo); setDone((s) => { const n = new Set(s); n.delete(key); return n; }); }, 320);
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

  const Circle = ({ k, todo }) => (
    <button type="button" onClick={() => check(k, todo)} aria-label="Mark complete"
      className={`w-[18px] h-[18px] rounded-full border flex items-center justify-center flex-shrink-0 transition-colors ${done.has(k) ? "border-forest bg-forest/10" : "border-muted-foreground/30"}`}>
      <Check className={`w-2.5 h-2.5 text-forest ${done.has(k) ? "opacity-100" : "opacity-0"}`} />
    </button>
  );

  return (
    <section className="bg-card border border-border/60 rounded-2xl overflow-hidden" aria-label="Your days">
      <div className="px-2.5 pt-2.5 pb-1.5">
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
          <span>{sameMonth ? first.toLocaleDateString("en-US", { month: "long" }) : `${first.toLocaleDateString("en-US", { month: "short" })} – ${last.toLocaleDateString("en-US", { month: "short" })}`}</span>
          <span>{first.toLocaleDateString("en-US", { month: "short", day: "numeric" })} – {last.toLocaleDateString("en-US", sameMonth ? { day: "numeric" } : { month: "short", day: "numeric" })}</span>
        </div>
        <div className="grid grid-cols-7 gap-1">
          {days.map((d) => {
            const ds = iso(d);
            const dots = [...new Set(items.filter((x) => x.date === ds).map((x) => KIND_COLOR[x.kind]))].slice(0, 3);
            const on = ds === selIso;
            return (
              <button key={ds} type="button" onClick={() => setSel(ds)} aria-pressed={on} aria-label={d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
                className={`rounded-xl py-1.5 flex flex-col items-center transition-colors ${on ? "bg-[#2E2A27] text-[#F7F3EC]" : "text-muted-foreground"}`}>
                <span className="text-[10px]">{ds === todayIso && !on ? "Today" : d.toLocaleDateString("en-US", { weekday: "narrow" })}</span>
                <span className={`text-[14px] font-medium ${on ? "" : "text-foreground"}`}>{d.getDate()}</span>
                <span className="flex gap-0.5 h-1.5 mt-0.5">{dots.map((c) => <span key={c} className="w-1.5 h-1.5 rounded-full" style={{ background: on ? "#F7F3EC" : c }} />)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {overdue.length > 0 && (
        <>
          <button type="button" onClick={() => setOpenOverdue((o) => !o)} aria-expanded={openOverdue}
            className="w-full flex items-center gap-2 border-t border-border/60 bg-[#FAF1F1] px-4 py-2.5 text-left text-[13px] text-[#8F5F65]">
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

      <div className="flex items-baseline justify-between border-t border-border/60 px-4 pt-3 pb-1">
        <h2 className="font-heading text-[18px] text-foreground">{dayName}</h2>
        <span className="text-[11.5px] text-muted-foreground">{selDate.toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>
      </div>
      {dayList.length === 0 ? (
        <p className="px-4 pt-1 pb-3 text-[13px] text-muted-foreground">
          {selIso === todayIso ? (overdue.length ? "Nothing else planned today." : "Nothing planned today. A calm, open day.") : "Nothing planned."}
        </p>
      ) : (
        <div className="pb-1">
          {dayList.map((x) => (
            <div key={x.key} className={`flex items-center gap-3 px-4 py-2.5 transition-opacity duration-300 ${done.has(x.key) ? "opacity-40" : ""}`}>
              {x.todo ? <Circle k={x.key} todo={x.todo} /> : <span className="w-[3px] h-6 rounded-full flex-shrink-0 mx-[7.5px]" style={{ background: KIND_COLOR[x.kind] }} />}
              <button type="button" onClick={() => (x.to ? navigate(x.to) : navigate(`/calendar?date=${selIso}`))} className="flex-1 min-w-0 text-left">
                <span className="block text-[13.5px] text-foreground leading-snug truncate">{x.title}</span>
                {(x.sub || x.time) && <span className="block text-[11px] text-muted-foreground truncate">{x.kind === "event" ? x.sub : [x.time ? clock(x.time) : "", x.sub].filter(Boolean).join(" · ")}</span>}
              </button>
            </div>
          ))}
        </div>
      )}
      <div className="flex items-center justify-between border-t border-border/60 px-4 py-2.5">
        <button type="button" onClick={() => navigate(`/calendar?date=${selIso}&add=1`)} className="inline-flex items-center gap-1 text-[12.5px] text-muted-foreground">
          <Plus className="w-3.5 h-3.5" /> Add to this day
        </button>
        <button type="button" onClick={() => navigate(`/calendar?date=${selIso}`)} className="inline-flex items-center text-[12.5px] text-[#A7773F] font-medium">
          Calendar <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </section>
  );
}

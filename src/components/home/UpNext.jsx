import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CircleCheck, Target, Receipt, Users, CalendarDays } from "lucide-react";
import { getModule } from "@/lib/homeModules";
import AdjustableImage from "@/components/ui/AdjustableImage";
import Avatar from "@/components/social/Avatar";

const KIND = {
  task: { Icon: CircleCheck, color: "#A7773F" },
  step: { Icon: Target, color: "#A7773F" },
  bill: { Icon: Receipt, color: "#A77C81" },
  plan: { Icon: Users, color: "#7D8A53" },
  event: { Icon: CalendarDays, color: "#A7773F" },
};

const EV = { event: { Icon: CalendarDays, color: "#A7773F" }, plan: { Icon: Users, color: "#7D8A53" } };

export default function UpNext({ items, comingUp = [] }) {
  const showList = comingUp.length > 0;
  // One sliding row, closest first. It moves on by itself every few seconds,
  // and holds still while you're touching it (or for a bit after you swipe).
  const rowRef = useRef(null);
  const [at, setAt] = useState(0);
  const held = useRef(0);
  useEffect(() => {
    const el = rowRef.current;
    if (!el || items.length < 2) return undefined;
    const t = setInterval(() => {
      if (Date.now() < held.current || el.scrollWidth <= el.clientWidth + 4 || document.hidden) return;
      const cards = [...el.children];
      const i = cards.findIndex((c) => c.offsetLeft - el.offsetLeft >= el.scrollLeft + 4);
      const next = i === -1 || el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 ? 0 : i;
      el.scrollTo({ left: cards[next].offsetLeft - el.offsetLeft, behavior: "smooth" });
    }, 5000);
    return () => clearInterval(t);
  }, [items.length]);
  const onScroll = () => {
    const el = rowRef.current; if (!el) return;
    const cards = [...el.children];
    let best = 0, dist = Infinity;
    cards.forEach((c, i) => { const d = Math.abs(c.offsetLeft - el.offsetLeft - el.scrollLeft); if (d < dist) { dist = d; best = i; } });
    setAt(best);
  };
  const hold = () => { held.current = Date.now() + 9000; };
  return (
    <section className="h-full flex flex-col">
      <div className="flex items-end justify-between mb-2.5">
        <h2 className="font-heading text-[20px] text-foreground">Up Next</h2>
      </div>

      {items.length === 0 && showList ? null : items.length === 0 ? (
        <p className="text-[12px] text-muted-foreground font-body py-4 text-center flex-1 flex items-center justify-center">No trips or events coming up.</p>
      ) : (
        <>
        <div ref={rowRef} onScroll={onScroll} onTouchStart={hold} onPointerDown={hold} onWheel={hold} className="flex gap-2.5 overflow-x-auto no-scrollbar snap-x snap-mandatory flex-1 lg:grid lg:grid-cols-1 lg:overflow-visible lg:content-start">
          {items.map((it) => {
            if (EV[it.kind]) {
              const k = EV[it.kind]; const I = k.Icon; const days = it._days;
              return (
                <Link key={it.id} to={it.path} className="snap-start flex flex-shrink-0 w-full sm:w-[320px] lg:w-auto rounded-2xl border border-border/60 bg-card overflow-hidden hover:border-[#A7773F]/50 transition-colors">
                  <div className="w-[96px] flex-shrink-0 relative overflow-hidden" style={it.image ? undefined : { backgroundColor: "#F3EDE6" }}>
                    {it.image ? <img src={it.image} alt="" className="absolute inset-0 w-full h-full object-cover" /> : <span className="absolute inset-0 flex items-center justify-center"><I className="w-7 h-7" style={{ color: k.color }} strokeWidth={1.5} /></span>}
                    <span className="absolute left-2 top-2 bg-[#FAF9F6] rounded-lg px-1.5 py-1 text-center leading-none">
                      <span className="block text-[8.5px] tracking-[0.12em] text-muted-foreground uppercase">{it.badge.dow}</span>
                      <span className="block font-heading text-[16px] mt-0.5 text-foreground">{it.badge.day}</span>
                    </span>
                  </div>
                  <div className="flex-1 min-w-0 p-3 flex flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-heading text-[17px] text-foreground leading-tight truncate">{it.title}</p>
                      <span className="text-[10px] font-body font-medium px-2 py-0.5 rounded-full bg-muted text-muted-foreground flex-shrink-0">{it.status}</span>
                    </div>
                    <p className="font-body text-[11px] text-muted-foreground mt-0.5 line-clamp-2">{it.dateLabel}</p>
                    <div className="flex items-end justify-between gap-3 mt-auto pt-2">
                      <span className="flex flex-col leading-none whitespace-nowrap"><span className="font-heading text-[26px] text-[#A7773F]">{days}</span><span className="text-[11px] font-body text-muted-foreground mt-1">{days === 1 ? "day to go" : "days to go"}</span></span>
                      {it.guests?.length > 0 && (
                        <span className="flex items-center pl-1.5">
                          {it.guests.map((g) => <span key={g.id} className="-ml-1.5 rounded-full ring-2 ring-card"><Avatar person={g} size={22} /></span>)}
                          {it.answer && <span className="text-[11px] text-[#8A5F27] ml-1.5">Answer?</span>}
                        </span>
                      )}
                    </div>
                  </div>
                </Link>
              );
            }
            const mod = getModule(it.module);
            const Icon = mod.Icon;
            const days = it._days;
            const countdownEl = days == null ? (
              <span className="font-heading text-xl text-[#A7773F]">{it.countdown}</span>
            ) : days === 0 ? (
              <span className="font-heading text-xl text-[#A7773F]">Today</span>
            ) : days === 1 ? (
              <span className="flex flex-col leading-none whitespace-nowrap"><span className="font-heading text-[26px] text-[#A7773F]">1</span><span className="text-[11px] font-body text-muted-foreground mt-1">day to go</span></span>
            ) : (
              <span className="flex flex-col leading-none whitespace-nowrap"><span className="font-heading text-[26px] text-[#A7773F]">{days}</span><span className="text-[11px] font-body text-muted-foreground mt-1">days to go</span></span>
            );
            return (
              <Link
                key={it.id}
                to={it.path}
                className="snap-start flex flex-shrink-0 w-full sm:w-[320px] lg:w-auto rounded-2xl border border-border/60 bg-card overflow-hidden hover:border-[#A7773F]/50 transition-colors"
              >
                {it.image ? (
                  <div className="w-[96px] flex-shrink-0 relative overflow-hidden">
                    <AdjustableImage src={it.image} pos={it.imagePos} className="absolute inset-0" />
                  </div>
                ) : (
                  <div
                    className="w-[96px] flex-shrink-0 flex items-center justify-center"
                    style={{ backgroundColor: it.accentColor ? `${it.accentColor}1F` : `${mod.color}14` }}
                  >
                    <Icon className="w-8 h-8" style={{ color: it.accentColor || mod.color }} strokeWidth={1.5} />
                  </div>
                )}
                <div className="flex-1 min-w-0 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-heading text-[17px] text-foreground leading-tight truncate">{it.title}</p>
                    {it.status && (
                      <span className="text-[10px] font-body font-medium px-2 py-0.5 rounded-full bg-muted text-muted-foreground capitalize flex-shrink-0">{it.status}</span>
                    )}
                  </div>
                  <p className="font-body text-[11px] text-muted-foreground mt-0.5">{it.dateLabel}</p>
                  <div className="flex items-end justify-between gap-3 mt-2">
                    {countdownEl}
                    {it.readiness && (
                      <span className="flex gap-3 text-[10.5px] text-muted-foreground font-body flex-shrink-0">
                        {[["Packing", it.readiness.packed, it.readiness.pack, "#A7773F", "packed"], ["Itinerary", it.readiness.planned, it.readiness.days, "#7D8A53", "days planned"]].map(([l, a, b, c, w]) => {
                          const C = 2 * Math.PI * 15;
                          const f = b ? Math.min(1, a / b) : 0;
                          return (
                            <span key={l} className="flex flex-col items-center" aria-label={`${l}: ${a} of ${b} ${w}`}>
                              <svg width="38" height="38" viewBox="0 0 38 38" aria-hidden="true">
                                <circle cx="19" cy="19" r="15" fill="none" stroke="#EFE9DF" strokeWidth="3.5" />
                                {f > 0 && <circle cx="19" cy="19" r="15" fill="none" stroke={c} strokeWidth="3.5" strokeLinecap="round" strokeDasharray={`${f * C} ${C}`} transform="rotate(-90 19 19)" />}
                                <text x="19" y="22.5" textAnchor="middle" className="fill-foreground" style={{ fontSize: String(a).length + String(b).length > 3 ? 9.5 : 10.5 }}>{a}/{b}</text>
                              </svg>
                              <span className="mt-0.5">{l}</span>
                            </span>
                          );
                        })}
                      </span>
                    )}
                    {it.todos && (() => {
                      const C = 2 * Math.PI * 15; const { done: a, total: b } = it.todos; const f = b ? Math.min(1, a / b) : 0;
                      return (
                        <span className="flex flex-col items-center text-[10.5px] text-muted-foreground font-body flex-shrink-0" aria-label={`To-dos: ${a} of ${b} done`}>
                          <svg width="38" height="38" viewBox="0 0 38 38" aria-hidden="true">
                            <circle cx="19" cy="19" r="15" fill="none" stroke="#EFE9DF" strokeWidth="3.5" />
                            {f > 0 && <circle cx="19" cy="19" r="15" fill="none" stroke="#A77C81" strokeWidth="3.5" strokeLinecap="round" strokeDasharray={`${f * C} ${C}`} transform="rotate(-90 19 19)" />}
                            <text x="19" y="22.5" textAnchor="middle" className="fill-foreground" style={{ fontSize: 10.5 }}>{a}/{b}</text>
                          </svg>
                          <span className="mt-0.5">To-dos</span>
                        </span>
                      );
                    })()}
                    {it.amount != null && (
                      <span className="text-[11px] font-body text-muted-foreground">${Number(it.amount).toLocaleString()}</span>
                    )}
                  </div>
                  {it.todos?.next && <p className="font-body text-[11px] text-muted-foreground mt-1.5 truncate">Next: {it.todos.next}</p>}
                </div>
              </Link>
            );
          })}
        </div>
        {items.length > 1 && (
          <div className="flex justify-center gap-1.5 mt-2.5 lg:hidden" aria-hidden="true">
            {items.map((it, i) => <span key={it.id} className={`w-1.5 h-1.5 rounded-full transition-colors ${i === at ? "bg-[#3A352F]" : "bg-[#DDD5CB]"}`} />)}
          </div>
        )}
        </>
      )}

      {showList && (
        <div className={`rounded-2xl border border-border/60 bg-card px-3.5 pb-1 ${items.length ? "mt-2.5" : ""}`}>
          <div className="flex items-center justify-between pt-2.5 pb-1.5">
            <span className="text-[10.5px] font-semibold tracking-[0.14em] uppercase text-muted-foreground">Coming up</span>
            <Link to="/calendar" className="flex items-center gap-1 text-[11px] font-medium text-[#A7773F]">Calendar <ArrowRight className="w-3 h-3" /></Link>
          </div>
          {comingUp.map((c) => {
            const k = KIND[c.kind] || KIND.task; const Icon = k.Icon;
            return (
              <Link key={c.id} to={c.path} className="flex items-center gap-2.5 py-2.5 border-t border-border/40">
                <span className="w-[26px] h-[26px] rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: `${k.color}1A`, color: k.color }}>
                  <Icon className="w-[15px] h-[15px]" strokeWidth={1.7} />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[13.5px] text-foreground truncate">{c.title}</span>
                  <span className="block text-[10.5px] text-muted-foreground truncate">{c.sub}</span>
                </span>
                <span className="text-[11px] text-muted-foreground flex-shrink-0">{c.when}</span>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}

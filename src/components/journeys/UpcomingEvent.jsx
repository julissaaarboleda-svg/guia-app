import { useState } from "react";
import { parseISO, format } from "date-fns";
import { Plane, BedDouble, CalendarClock, Wallet, Luggage, ChevronDown, ChevronUp, ChevronRight, CalendarDays } from "lucide-react";
import { getActivityType } from "@/components/travel/itinerary/activityTypes";
import { flightInfo } from "@/components/travel/itinerary/flightInfo";

function iconForEvent(text) {
  const t = (text || "").toLowerCase();
  if (/(flight|arrival|depart|airport|land)/.test(t)) return Plane;
  if (/(hotel|check-in|checkin|check in|checkout|stay)/.test(t)) return BedDouble;
  return CalendarClock;
}

// Locations are often stored as the full "City, State, Country" string from
// the search picker — too long for this card's single-line subtitle, so
// trim to "City, State" (or just "City") the same way TimelineCard does.
function shortLocation(str) {
  if (!str) return str;
  const parts = str.split(",").map((s) => s.trim()).filter(Boolean);
  if (parts.length >= 3) return `${parts[0]}, ${parts[1]}`;
  return str;
}

function formatTime12(t) {
  if (!t) return null;
  const [h, m] = t.split(":").map(Number);
  if (isNaN(h)) return t;
  const period = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m || 0).padStart(2, "0")} ${period}`;
}


// When nothing is scheduled yet, Next up suggests the next thing to do for the trip.
function nextStep(trip) {
  const acts = (trip.itinerary || []).flatMap((d) => d.activities || []);
  const hasFlight = (trip.flights || []).length > 0 || acts.some((a) => a.departure?.city || a.arrival?.city || getActivityType(a).key === "flight");
  const hasStay = (trip.stay_info || []).length > 0 || acts.some((a) => getActivityType(a).key === "hotel");
  if (!hasFlight) return { Icon: Plane, title: "Add your flights", sub: "Then stays and activities", cta: "Add flight", tab: "Itinerary", add: "flight" };
  if (!hasStay) return { Icon: BedDouble, title: "Add where you're staying", sub: "Check-in and check-out", cta: "Add stay", tab: "Itinerary", add: "hotel" };
  if (acts.filter((a) => getActivityType(a).key === "activity" || getActivityType(a).key === "restaurant").length === 0) return { Icon: CalendarClock, title: "Plan your first day", sub: "Activities and reservations", cta: "Add activity", tab: "Itinerary", add: "activity" };
  if (!trip.budget_target) return { Icon: Wallet, title: "Set a budget", sub: "Know what you're aiming for", cta: "Set budget", tab: "Budget" };
  if (!(trip.packing_items || []).length) return { Icon: Luggage, title: "Build your packing list", sub: "Based on the forecast", cta: "Open packing", tab: "Packing" };
  return null;
}

// Says plainly that tapping the card opens that day in the itinerary.
function OpenRow({ date }) {
  return (
    <span className="flex items-center justify-between px-4 py-2.5 border-t border-border/40 bg-[#FBF9F5] font-body text-[12.5px] text-foreground">
      <span className="inline-flex items-center gap-1.5"><CalendarDays className="w-3.5 h-3.5 text-[#A7773F]" strokeWidth={1.8} /> Open {format(date, "MMM d")} in itinerary</span>
      <ChevronRight className="w-4 h-4 text-muted-foreground/60" />
    </span>
  );
}

export default function UpcomingEvent({ trip, onNavigate }) {
  const [expanded, setExpanded] = useState(false);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const upcomingDays = (trip.itinerary || [])
    .filter((d) => d.date)
    .map((d) => ({ ...d, _d: parseISO(d.date) }))
    .filter((d) => d._d >= startOfToday)
    .sort((a, b) => a._d - b._d);

  const events = [];
  for (const day of upcomingDays) {
    const acts = [...(day.activities || [])].sort((a, b) => (a.time || "99").localeCompare(b.time || "99"));
    if (acts.length > 0) {
      acts.forEach((act) => {
        // Flights carry departure/arrival objects (same shape TimelineCard
        // uses) — when present, show the real route + times instead of a
        // generic single-location subtitle.
        const f = flightInfo(act);
        const isFlight = getActivityType(act).key === "flight" || act.departure?.city || act.arrival?.city || f.parsed;
        if (isFlight) {
          events.push({
            date: day._d,
            dateStr: day.date,
            isFlight: true,
            f,
            title: [f.airline, f.flightNumber].filter(Boolean).join(" ") || "Flight",
            depTime: formatTime12(f.depTime),
            arrTime: formatTime12(f.arrTime),
          });
        } else {
          events.push({
            date: day._d,
            dateStr: day.date,
            title: act.name || act.activity || day.title || trip.title,
            subtitle: shortLocation(act.location) || (trip.cities || [])[0] || trip.country,
          });
        }
      });
    } else if (day.title) {
      events.push({ date: day._d, dateStr: day.date, title: day.title, subtitle: (trip.cities || [])[0] || trip.country });
    }
    if (events.length >= 3) break;
  }
  if (events.length === 0) {
    const step = nextStep(trip);
    if (!step) return null;
    const { Icon, title, sub, cta, tab, add } = step;
    return (
      <section>
        <h2 className="font-heading text-[17px] text-foreground leading-tight mb-3">Next up</h2>
        <div className="bg-card border border-border/50 rounded-[18px] p-4 flex items-center gap-3">
          <span className="w-10 h-10 rounded-full bg-[#F0E6D6] flex items-center justify-center flex-shrink-0">
            <Icon className="w-4 h-4 text-[#8B6B3E]" strokeWidth={1.6} />
          </span>
          <div className="flex-1 min-w-0">
            <p className="font-body text-[14px] text-foreground font-medium leading-tight">{title}</p>
            <p className="font-body text-[12px] text-muted-foreground mt-0.5">{sub}</p>
          </div>
          <button onClick={() => onNavigate(tab, null, add)} className="bg-[#2E2A27] text-[#F7F3EC] font-body text-[12px] font-medium rounded-full px-4 py-2 flex-shrink-0">{cta}</button>
        </div>
      </section>
    );
  }


  const shown = expanded ? events.slice(0, 3) : events.slice(0, 1);

  return (
    <section>
      <div className="flex items-end justify-between mb-3">
        <h2 className="font-heading text-[17px] text-foreground leading-tight">Next up</h2>
        <button
          onClick={() => onNavigate("Itinerary")}
          className="font-body text-[12.5px] text-[#A7773F] hover:opacity-80 transition-opacity"
        >
          Full itinerary →
        </button>
      </div>

      <div className="bg-card border border-border/50 rounded-[18px] overflow-hidden">
        {shown.map((ev, i) => {
          const daysUntil = Math.round((ev.date - startOfToday) / (1000 * 60 * 60 * 24));
          const when = daysUntil > 1 ? `In ${daysUntil} days` : daysUntil === 1 ? "Tomorrow" : "Today";
          const open = () => onNavigate("Itinerary", ev.dateStr);
          if (ev.isFlight) {
            const f = ev.f;
            return (
              <button key={i} onClick={open} className={`w-full text-left ${i > 0 ? "border-t border-border/40" : ""}`}>
                <div className="px-4 py-3.5">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <p className="font-body text-[11.5px] text-muted-foreground truncate">{format(ev.date, "EEE, MMM d")} · {ev.title}</p>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    {f.seat && <span className="font-body text-[10.5px] px-2 py-0.5 rounded-full bg-[#F2EAE0] text-[#8B6B3E]">Seat {f.seat}</span>}
                    <span className="font-body text-[10.5px] px-2 py-0.5 rounded-full bg-[#EFE9DF] text-olive">{when}</span>
                  </div>
                </div>
                <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
                  <div>
                    <p className="font-heading text-[24px] leading-none text-foreground">{f.depCode || shortLocation(f.depCity) || "—"}</p>
                    <p className="font-body text-[12px] text-muted-foreground mt-1">{ev.depTime || shortLocation(f.depCity)}</p>
                  </div>
                  <div className="flex flex-col items-center text-[#A7773F]">
                    <div className="w-full flex items-center gap-1">
                      <span className="flex-1 border-t border-dashed border-[#CFC5B8]" />
                      <Plane className="w-3.5 h-3.5" strokeWidth={1.8} />
                      <span className="flex-1 border-t border-dashed border-[#CFC5B8]" />
                    </div>
                    {f.duration && <span className="font-body text-[10.5px] text-muted-foreground mt-1">{f.duration}</span>}
                  </div>
                  <div className="text-right">
                    <p className="font-heading text-[24px] leading-none text-foreground">{f.arrCode || shortLocation(f.arrCity) || "—"}</p>
                    <p className="font-body text-[12px] text-muted-foreground mt-1">{ev.arrTime || shortLocation(f.arrCity)}</p>
                  </div>
                </div>
                </div>
                <OpenRow date={ev.date} />
              </button>
            );
          }
          const Icon = iconForEvent(ev.title);
          return (
            <button key={i} onClick={open} className={`w-full text-left ${i > 0 ? "border-t border-border/40" : ""}`}>
              <div className="flex items-center gap-3 px-4 py-3.5">
              <div className="flex flex-col items-center justify-center w-12 h-12 rounded-[12px] bg-[#F4EFE7] flex-shrink-0">
                <span className="font-body text-[11px] text-muted-foreground leading-none">{format(ev.date, "MMM")}</span>
                <span className="font-heading text-[18px] text-foreground leading-none mt-1">{format(ev.date, "d")}</span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-body text-[14px] text-foreground font-medium leading-tight truncate flex items-center gap-1.5"><Icon className="w-3.5 h-3.5 text-[#A7773F] flex-shrink-0" strokeWidth={1.7} />{ev.title}</p>
                {ev.subtitle && <p className="font-body text-[12px] text-muted-foreground mt-0.5 truncate">{ev.subtitle}</p>}
              </div>
              <span className="font-body text-[10.5px] px-2 py-0.5 rounded-full bg-[#EFE9DF] text-olive flex-shrink-0">{when}</span>
              </div>
              <OpenRow date={ev.date} />
            </button>
          );
        })}
      </div>
      {events.length > 1 && (
        <button onClick={() => setExpanded((e) => !e)}
          className="w-full mt-2 inline-flex items-center justify-center gap-1 font-body text-[12.5px] text-muted-foreground hover:text-foreground">
          {expanded ? <>Collapse <ChevronUp className="w-3.5 h-3.5" /></> : <>Expand <ChevronDown className="w-3.5 h-3.5" /></>}
        </button>
      )}
    </section>
  );
}

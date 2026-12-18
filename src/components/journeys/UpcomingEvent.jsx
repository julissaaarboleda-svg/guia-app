import { parseISO, format } from "date-fns";
import { Plane, BedDouble, CalendarClock, Wallet, Luggage, ChevronRight } from "lucide-react";
import { getActivityType } from "@/components/travel/itinerary/activityTypes";
import { flightInfo } from "@/components/travel/itinerary/flightInfo";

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

export default function UpcomingEvent({ trip, onNavigate }) {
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


  const ev = events[0];
  const then = events[1];
  const open = () => onNavigate("Itinerary", ev.dateStr);
  const thenText = then
    ? then.isFlight
      ? `Then ${[then.f.depCode, then.f.arrCode].filter(Boolean).join(" → ") || then.title}${then.depTime ? ` at ${then.depTime}` : ""}`
      : `Then ${then.title}${then.dateStr !== ev.dateStr ? ` · ${format(then.date, "EEE, MMM d")}` : ""}`
    : "";

  return (
    <section>
      <div className="flex items-baseline justify-between mb-2">
        <h2 className="font-heading text-[17px] text-foreground leading-tight">Next up</h2>
        <button onClick={() => onNavigate("Itinerary")} className="font-body text-[12px] text-[#A7773F] hover:opacity-80">Itinerary →</button>
      </div>
      <button onClick={open} className="w-full text-left bg-card border border-border rounded-2xl px-4 py-3">
        {ev.isFlight ? (
          <>
            <div className="flex items-center justify-between gap-2 mb-1.5 font-body text-[11.5px] text-muted-foreground">
              <span className="truncate">{format(ev.date, "EEE, MMM d")} · {ev.title}</span>
              {ev.f.seat && <span className="flex-shrink-0">Seat {ev.f.seat}</span>}
            </div>
            <div className="flex items-center gap-2.5">
              <div>
                <p className="font-heading text-[22px] leading-none text-foreground">{ev.f.depCode || shortLocation(ev.f.depCity) || "—"}</p>
                <p className="font-body text-[11.5px] text-muted-foreground mt-1">{ev.depTime}</p>
              </div>
              <div className="flex-1 flex items-center gap-1 text-[#A7773F]">
                <span className="flex-1 border-t border-dashed border-[#D9CFC2]" />
                <Plane className="w-3.5 h-3.5" strokeWidth={1.8} />
                <span className="flex-1 border-t border-dashed border-[#D9CFC2]" />
              </div>
              <div className="text-right">
                <p className="font-heading text-[22px] leading-none text-foreground">{ev.f.arrCode || shortLocation(ev.f.arrCity) || "—"}</p>
                <p className="font-body text-[11.5px] text-muted-foreground mt-1">{ev.arrTime}</p>
              </div>
              <ChevronRight className="w-4 h-4 text-muted-foreground/50 flex-shrink-0" />
            </div>
          </>
        ) : (
          <div className="flex items-center gap-3">
            <div className="flex flex-col items-center justify-center w-11 h-11 rounded-xl bg-[#F4EFE7] flex-shrink-0">
              <span className="font-body text-[10.5px] text-muted-foreground leading-none">{format(ev.date, "MMM")}</span>
              <span className="font-heading text-[17px] text-foreground leading-none mt-0.5">{format(ev.date, "d")}</span>
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-body text-[14px] text-foreground font-medium truncate">{ev.title}</p>
              {ev.subtitle && <p className="font-body text-[12px] text-muted-foreground truncate">{ev.subtitle}</p>}
            </div>
            <ChevronRight className="w-4 h-4 text-muted-foreground/50 flex-shrink-0" />
          </div>
        )}
        {thenText && <p className="font-body text-[11.5px] text-muted-foreground mt-2.5 pt-2 border-t border-border/60 truncate">{thenText}</p>}
      </button>
    </section>
  );
}

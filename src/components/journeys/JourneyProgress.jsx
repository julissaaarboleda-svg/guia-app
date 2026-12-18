import { Route, Luggage, Wallet, Bookmark, ChevronRight } from "lucide-react";
import { computePlanningProgress } from "@/lib/journeyAi";

// "Get ready" — what's left to plan, one row per tab.
export default function JourneyProgress({ trip, onNavigate }) {
  const itinerary = trip.itinerary || [];
  const totalDays = itinerary.length;
  const planned = itinerary.filter((d) => d.activities && d.activities.length > 0).length;
  const saved = (trip.about_info?.hot_spots || []).length + (trip.wish_list?.items || []).length;
  const packing = trip.packing_items || [];
  const packed = packing.filter((p) => p.packed).length;
  const spent = (trip.expense_items || []).reduce((s, e) => s + (e.amount || 0), 0);
  const pct = computePlanningProgress(trip);
  const left = totalDays - planned;

  const rows = [
    { tab: "Itinerary", Icon: Route, label: !totalDays ? "Plan your days" : left > 0 ? `Plan ${left} more day${left !== 1 ? "s" : ""}` : "Every day planned", value: totalDays ? `${planned} of ${totalDays}` : "", done: totalDays > 0 && left <= 0 },
    { tab: "Packing", Icon: Luggage, label: !packing.length ? "Start your packing list" : packed === 0 ? "Start packing" : packed < packing.length ? "Keep packing" : "All packed", value: packing.length ? `${packed} of ${packing.length}` : "", done: packing.length > 0 && packed === packing.length },
    { tab: "Budget", Icon: Wallet, label: trip.budget_target ? "Track spending" : "Set a budget", value: trip.budget_target ? `$${spent.toLocaleString()} of $${trip.budget_target.toLocaleString()}` : "" },
    { tab: "About", Icon: Bookmark, label: saved ? "Saved places" : "Save places to try", value: saved ? String(saved) : "" },
  ];

  return (
    <section>
      <div className="flex items-baseline justify-between mb-2">
        <h2 className="font-heading text-[17px] text-foreground leading-tight">Get ready</h2>
        <span className="font-body text-[12px] text-muted-foreground">{pct}%</span>
      </div>
      <div className="bg-card border border-border rounded-2xl overflow-hidden">
        <div className="h-[3px] bg-[#EEE8DF]"><div className="h-full bg-[#A7773F] transition-all" style={{ width: `${pct}%` }} /></div>
        {rows.map((r, i) => (
          <button
            key={r.tab}
            onClick={() => onNavigate(r.tab)}
            className={`w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-secondary/40 transition-colors ${i ? "border-t border-border/60" : ""}`}
          >
            <r.Icon className={`w-4 h-4 flex-shrink-0 ${r.done ? "text-olive" : "text-[#A7773F]"}`} strokeWidth={1.7} />
            <span className={`flex-1 min-w-0 font-body text-[13.5px] truncate ${r.done ? "text-muted-foreground" : "text-foreground"}`}>{r.label}</span>
            {r.value && <span className="font-body text-[12px] text-muted-foreground flex-shrink-0">{r.value}</span>}
            <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/50 flex-shrink-0" />
          </button>
        ))}
      </div>
    </section>
  );
}

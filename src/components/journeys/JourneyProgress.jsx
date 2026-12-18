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

  const budgetPct = trip.budget_target ? Math.round((spent / trip.budget_target) * 100) : null;
  const rings = [
    { tab: "Itinerary", label: "Itinerary", value: totalDays ? planned / totalDays : 0, text: totalDays ? `${planned}/${totalDays}` : "—", aria: totalDays ? `${planned} of ${totalDays} days planned` : "No days yet" },
    { tab: "Packing", label: "Packing", value: packing.length ? packed / packing.length : 0, text: packing.length ? `${packed}/${packing.length}` : "—", aria: packing.length ? `${packed} of ${packing.length} packed` : "No packing list yet" },
    { tab: "Budget", label: "Budget", value: budgetPct != null ? Math.min(1, budgetPct / 100) : 0, text: budgetPct != null ? `${budgetPct}%` : "—", aria: budgetPct != null ? `${budgetPct}% of budget used` : "No budget yet", over: budgetPct != null && budgetPct > 100 },
    { tab: "About", label: "Saved", value: null, text: String(saved), aria: `${saved} saved ${saved === 1 ? "place" : "places"}` },
  ];
  const C = 2 * Math.PI * 15;

  return (
    <section>
      <div className="flex items-baseline justify-between mb-2">
        <h2 className="font-heading text-[17px] text-foreground leading-tight">Get ready</h2>
        <span className="font-body text-[12px] text-muted-foreground">{pct}%</span>
      </div>
      <div className="bg-card border border-border rounded-2xl px-1 py-3 flex">
        {rings.map((r) => (
          <button key={r.tab} onClick={() => onNavigate(r.tab)} aria-label={r.aria} className="flex-1 min-w-0 flex flex-col items-center gap-1">
            <svg width="48" height="48" viewBox="0 0 36 36" aria-hidden="true">
              <circle cx="18" cy="18" r="15" fill={r.value == null ? "#F7F3EC" : "none"} stroke="#ECE6DC" strokeWidth="3" />
              {r.value > 0 && (
                <circle cx="18" cy="18" r="15" fill="none" stroke={r.over ? "#8F6368" : "#2E2A27"} strokeWidth="3" strokeLinecap="round"
                  strokeDasharray={`${Math.max(1.5, r.value * C)} ${C}`} transform="rotate(-90 18 18)" />
              )}
              <text x="18" y="21" textAnchor="middle" fontSize={r.text.length > 4 ? 7.5 : 9} fill="#2E2A27" fontFamily="Inter, sans-serif">{r.text}</text>
            </svg>
            <span className="font-body text-[11px] text-foreground">{r.label}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

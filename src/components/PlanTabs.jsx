import { useNavigate } from "react-router-dom";
import { SquareCheck, Target, RefreshCw, MapPin } from "lucide-react";

// The Plan tab's row: Tasks, Goals and Routines live on /goals; Saved Places on /places.
export const PLAN_TABS = [
  { id: "tasks", label: "Tasks", Icon: SquareCheck },
  { id: "goals", label: "Goals", Icon: Target },
  { id: "routines", label: "Routines", Icon: RefreshCw },
  { id: "places", label: "Saved Places", Icon: MapPin },
];

export default function PlanTabs({ active, onSelect }) {
  const navigate = useNavigate();
  const go = (id) => {
    if (id === active) return;
    if (id === "places") { navigate("/places"); return; }
    if (onSelect && active !== "places") { onSelect(id); return; }
    navigate(`/goals?view=${id}`);
  };
  return (
    <div data-tour="plan-tabs" className="flex gap-1.5 overflow-x-auto no-scrollbar" role="tablist" aria-label="Plan">
      {PLAN_TABS.map(({ id, label, Icon }) => {
        const on = id === active;
        return (
          <button key={id} type="button" role="tab" aria-selected={on} onClick={() => go(id)}
            className={`inline-flex items-center gap-1 pl-2.5 pr-3 py-1.5 rounded-full font-body text-[12.5px] font-medium whitespace-nowrap flex-shrink-0 border transition-colors ${
              on ? "bg-[#2E2A27] border-[#2E2A27] text-[#F7F3EC]" : "bg-card border-border text-muted-foreground hover:text-foreground"
            }`}>
            <Icon className={`w-3.5 h-3.5 ${on ? "text-[#D9B98C]" : "text-muted-foreground"}`} strokeWidth={1.8} />{label}
          </button>
        );
      })}
    </div>
  );
}

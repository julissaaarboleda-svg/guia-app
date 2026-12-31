import { useNavigate } from "react-router-dom";
import { SquareCheck, Target, RefreshCw, MapPin, Camera } from "lucide-react";

// The Plan tab's row: Tasks, Goals, Routines and Posts live on /goals; Places on /places.
export const PLAN_TABS = [
  { id: "tasks", label: "Tasks", Icon: SquareCheck },
  { id: "goals", label: "Goals", Icon: Target },
  { id: "routines", label: "Routines", Icon: RefreshCw },
  { id: "places", label: "Places", Icon: MapPin },
  { id: "posts", label: "Posts", Icon: Camera },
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
      {PLAN_TABS.map(({ id, label }) => {
        const on = id === active;
        return (
          <button key={id} type="button" role="tab" aria-selected={on} onClick={() => go(id)}
            className={`flex-1 justify-center inline-flex items-center px-2.5 py-1 rounded-full font-body text-[12px] font-medium whitespace-nowrap flex-shrink-0 border transition-colors ${
              on ? "bg-[#3A352F] border-[#3A352F] text-[#FAF9F6]" : "bg-card border-border text-muted-foreground hover:text-foreground"
            }`}>
            {label}
          </button>
        );
      })}
    </div>
  );
}

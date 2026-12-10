import { useRef } from "react";
import { Star, UtensilsCrossed, Coffee, Palette, MapPin, Landmark } from "lucide-react";
import { parseISO, format } from "date-fns";

const ICON = { restaurant: UtensilsCrossed, cafe: Coffee, museum: Palette, attractions: Landmark, experience: MapPin };
const dayLabel = (date) => { try { return format(parseISO(date), "EEE, MMM d"); } catch { return date; } };

function useHoldToRemove(onHold) {
  const t = useRef(null);
  const held = useRef(false);
  const start = (p) => { held.current = false; clearTimeout(t.current); t.current = setTimeout(() => { held.current = true; onHold(p); }, 550); };
  const stop = () => clearTimeout(t.current);
  return (p) => ({
    onTouchStart: () => start(p), onTouchEnd: stop, onTouchMove: stop,
    onContextMenu: (e) => { e.preventDefault(); onHold(p); },
  });
}

export function StarButton({ on, onClick, label }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on} aria-label={on ? `Unstar ${label}` : `Star ${label}`} className="w-9 h-9 -mr-1.5 flex items-center justify-center flex-shrink-0">
      <Star className={`w-[18px] h-[18px] ${on ? "text-[#A7773F] fill-[#A7773F]" : "text-[#C9BBA8]"}`} strokeWidth={1.7} />
    </button>
  );
}

// Memories → Places: every place you went, in the order of your days. Star your favorites.
export default function PlacesByDay({ went, others, onStar, onStarOther, onHide }) {
  const hold = useHoldToRemove((p) => { if (window.confirm(`Remove ${p.name} from this trip's memories? It stays on your itinerary.`)) onHide(p); });
  const dates = [...new Set(went.map((p) => p.date))];
  if (!went.length && !others.length) {
    return <p className="text-sm text-muted-foreground py-8 text-center">Places from your itinerary show up here once each day has happened.</p>;
  }
  return (
    <div className="space-y-4">
      {dates.map((date) => {
        const list = went.filter((p) => p.date === date);
        const first = list[0];
        return (
          <section key={date}>
            <p className="font-body text-[12px] text-muted-foreground mb-1.5">{first.dayNum ? `Day ${first.dayNum} · ` : ""}{dayLabel(date)}{first.city ? ` · ${first.city}` : ""}</p>
            <div className="bg-card border border-border rounded-2xl overflow-hidden">
              {list.map((p, i) => {
                const Icon = ICON[p.category] || MapPin;
                return (
                  <div key={p.key} {...hold(p)} className={`flex items-center gap-3 px-3 py-2 select-none [-webkit-touch-callout:none] ${i ? "border-t border-border/60" : ""}`}>
                    <span className="w-10 h-10 rounded-[10px] bg-[#EFE9DF] text-[#A7773F] flex items-center justify-center flex-shrink-0 overflow-hidden">
                      {p.image ? <img src={p.image} alt="" className="w-full h-full object-cover" loading="lazy" /> : <Icon className="w-4 h-4" strokeWidth={1.6} />}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[14px] text-foreground truncate">{p.name}</span>
                      {(p.label || p.location) && <span className="block text-[11.5px] text-muted-foreground truncate">{[p.label, p.location].filter(Boolean).join(" · ")}</span>}
                    </span>
                    <StarButton on={p.starred} onClick={() => onStar(p)} label={p.name} />
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
      {others.length > 0 && (
        <section>
          <p className="font-body text-[12px] text-muted-foreground mb-1.5">Also saved</p>
          <div className="bg-card border border-border rounded-2xl overflow-hidden">
            {others.map((p, i) => (
              <div key={p.id} className={`flex items-center gap-3 px-3 py-2 ${i ? "border-t border-border/60" : ""}`}>
                <span className="w-10 h-10 rounded-[10px] bg-[#EFE9DF] overflow-hidden flex-shrink-0">{p.image && <img src={p.image} alt="" className="w-full h-full object-cover" />}</span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[14px] text-foreground truncate">{p.name}</span>
                  {p.city && <span className="block text-[11.5px] text-muted-foreground truncate">{p.city}</span>}
                </span>
                <StarButton on onClick={() => onStarOther(p)} label={p.name} />
              </div>
            ))}
          </div>
        </section>
      )}
      <p className="text-center font-body text-[11.5px] text-muted-foreground">Tap ☆ to favorite · press and hold to remove a place you skipped</p>
    </div>
  );
}

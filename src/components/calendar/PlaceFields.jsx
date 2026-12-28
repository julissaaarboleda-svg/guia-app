import { useEffect, useRef, useState } from "react";
import { MapPin, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";

const field = "w-full bg-card border border-border rounded-xl px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-[#A7773F]";

// Search as you type (Google places). Picking one fills the place name and address.
function useSearch(text, enabled, kind) {
  const [hits, setHits] = useState([]);
  const [busy, setBusy] = useState(false);
  const timer = useRef(null);
  useEffect(() => {
    if (!enabled || !text || text.trim().length < 2) { setHits([]); return undefined; }
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      setBusy(true);
      try { const { predictions } = await base44.integrations.Core.SearchPlacesAutocomplete({ input: text, kind }); setHits((predictions || []).slice(0, 5)); }
      catch { setHits([]); } finally { setBusy(false); }
    }, 300);
    return () => clearTimeout(timer.current);
  }, [text, enabled]);
  return [hits, busy, () => setHits([])];
}

function Hits({ hits, onPick }) {
  if (!hits.length) return null;
  return (
    <ul className="mt-1 bg-card border border-border rounded-xl overflow-hidden">
      {hits.map((h) => (
        <li key={h.placeId || h.description}>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => onPick(h)} className="w-full flex items-start gap-2 px-3 py-2 text-left hover:bg-secondary border-t border-border/50 first:border-t-0">
            <MapPin className="w-3.5 h-3.5 text-[#A7773F] mt-0.5 flex-shrink-0" />
            <span className="min-w-0">
              <span className="block text-[13px] text-foreground truncate">{h.name || String(h.description || "").split(",")[0]}</span>
              <span className="block text-[11.5px] text-muted-foreground truncate">{h.secondary || h.description}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export default function PlaceFields({ placeName, address, onChange }) {
  const [typing, setTyping] = useState(null); // "name" | "address" | null
  const [nameHits, nameBusy, clearName] = useSearch(placeName, typing === "name", "place");
  const [addrHits, addrBusy, clearAddr] = useSearch(address, typing === "address");
  const pick = (h) => {
    const name = h.name || String(h.description || "").split(",")[0];
    const addr = h.secondary || h.description || "";
    // A street address (picked in the address box) is someone's home or a building, not a business with photos.
    onChange(typing === "name" ? { place_name: name, location: addr, place_id: h.placeId || "", place_is_address: false } : { location: h.description || addr, place_id: h.placeId || "", place_name: placeName || "", place_is_address: true });
    setTyping(null); clearName(); clearAddr();
  };
  return (
    <div className="mt-2 space-y-2">
      <div>
        <div className="relative">
          <input value={placeName} onChange={(e) => { setTyping("name"); onChange({ place_name: e.target.value, place_id: "" }); }} onBlur={() => setTimeout(() => setTyping(null), 150)}
            placeholder="Place name (optional), like Mia's Café" className={field} />
          {nameBusy && <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground absolute right-3 top-3.5" />}
        </div>
        {typing === "name" && <Hits hits={nameHits} onPick={pick} />}
      </div>
      <div>
        <div className="relative">
          <input value={address} onChange={(e) => { setTyping("address"); onChange({ location: e.target.value, place_id: "" }); }} onBlur={() => setTimeout(() => setTyping(null), 150)}
            placeholder="Address (optional)" className={field} />
          {addrBusy && <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground absolute right-3 top-3.5" />}
        </div>
        {typing === "address" && <Hits hits={addrHits} onPick={pick} />}
      </div>
    </div>
  );
}

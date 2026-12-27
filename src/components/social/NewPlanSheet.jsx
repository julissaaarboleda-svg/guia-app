import { useEffect, useRef, useState } from "react";
import { X, Bookmark, Search, HeartHandshake, ArrowLeft, Loader2, MapPin } from "lucide-react";
import { base44 } from "@/api/base44Client";

// "New plan": first pick where — one of your saved places, a place you search
// for, or somewhere else you type yourself (someone's home, the office). Then
// the usual plan sheet (SharePlanSheet, mode "plan") takes over for when and who.
// A typed spot is marked custom: it shows a house icon instead of a photo, and its
// address only goes to the people invited — it's never added to Saved places.
const OPTIONS = [
  { k: "mine", Icon: Bookmark, title: "One of my places", sub: (n) => `Pick from your ${n} saved place${n === 1 ? "" : "s"}` },
  { k: "find", Icon: Search, title: "Find a place", sub: () => "A restaurant, park, anywhere" },
  { k: "else", Icon: HeartHandshake, title: "Somewhere else", sub: () => "Someone's home, the office…" },
];

export default function NewPlanSheet({ places = [], onPick, onClose }) {
  const [shown, setShown] = useState(false);
  const [step, setStep] = useState(null); // null | "mine" | "find" | "else"
  const [q, setQ] = useState("");
  const [preds, setPreds] = useState([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [spot, setSpot] = useState({ name: "", address: "" });
  const tRef = useRef(null);

  useEffect(() => { requestAnimationFrame(() => setShown(true)); }, []);
  const close = () => { setShown(false); setTimeout(onClose, 220); };
  const pick = (place) => { setShown(false); setTimeout(() => onPick(place), 200); };

  useEffect(() => {
    if (step !== "find") return;
    clearTimeout(tRef.current);
    if (q.trim().length < 2) { setPreds([]); return; }
    tRef.current = setTimeout(async () => {
      try { const r = await base44.integrations.Core.SearchPlacesAutocomplete({ input: q.trim() }); setPreds(r.predictions || []); setErr(""); }
      catch { setErr("Couldn't search right now. Check your connection."); }
    }, 280);
    return () => clearTimeout(tRef.current);
  }, [q, step]);

  const choosePrediction = async (p) => {
    setBusy(true); setErr("");
    try {
      const d = await base44.integrations.Core.LookupPlace({ place_id: p.placeId });
      const place = { name: d.name || p.description.split(",")[0], address: d.address || p.description, place_id: p.placeId, maps_url: d.mapsUrl || null, type: (d.primaryType || "").replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase()), website_url: d.website || null };
      try {
        const city = (place.address || "").split(",").slice(-3, -2)[0]?.trim() || "";
        const ph = await base44.integrations.Core.GetPlacePhoto({ name: place.name, city });
        if (ph?.url) { place.photo_url = ph.url; place.photo_credit = ph.attribution || null; }
      } catch { /* a photo is a nice-to-have */ }
      pick(place);
    } catch { setErr("Couldn't open that place. Try another."); setBusy(false); }
  };

  const submitElse = () => {
    if (!spot.name.trim()) { setErr("Add a name, like \"Martha's house\"."); return; }
    pick({ name: spot.name.trim().slice(0, 80), address: spot.address.trim().slice(0, 200), custom: true });
  };

  const list = places.filter((p) => !q.trim() || `${p.name} ${p.address || ""}`.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 40);

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center">
      <div className={`absolute inset-0 bg-black/40 transition-opacity duration-200 ${shown ? "opacity-100" : "opacity-0"}`} onClick={close} />
      <div role="dialog" aria-modal="true" aria-label="New plan"
        className={`relative w-full sm:max-w-md bg-background rounded-t-3xl sm:rounded-3xl border border-border shadow-2xl max-h-[88vh] overflow-y-auto px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] transition-transform duration-200 ${shown ? "translate-y-0" : "translate-y-full sm:translate-y-4"}`}>
        <div className="w-9 h-1 rounded-full bg-border mx-auto mb-3" />
        <div className="flex items-center gap-2 mb-3">
          {step && <button onClick={() => { setStep(null); setQ(""); setErr(""); }} aria-label="Back" className="w-8 h-8 -ml-1 flex items-center justify-center text-muted-foreground"><ArrowLeft className="w-4 h-4" /></button>}
          <h3 className="font-heading text-[24px] leading-tight flex-1">{step === "mine" ? "Pick a place" : step === "find" ? "Find a place" : step === "else" ? "Somewhere else" : "New plan"}</h3>
          <button onClick={close} aria-label="Close" className="w-8 h-8 flex items-center justify-center text-muted-foreground"><X className="w-4 h-4" /></button>
        </div>

        {!step && (
          <>
            <p className="text-[10.5px] tracking-[0.16em] uppercase text-muted-foreground mb-2">Where</p>
            {OPTIONS.filter((o) => o.k !== "mine" || places.length).map(({ k, Icon, title, sub }) => (
              <button key={k} onClick={() => setStep(k)} className="w-full flex items-center gap-3 p-3 mb-2 rounded-2xl border border-border bg-card text-left hover:border-foreground/30">
                <span className="w-9 h-9 rounded-xl bg-[#F3EDE6] text-[#A7773F] flex items-center justify-center flex-shrink-0"><Icon className="w-[18px] h-[18px]" strokeWidth={1.7} /></span>
                <span className="flex-1 min-w-0"><span className="block text-[14px] font-medium text-foreground">{title}</span><span className="block text-[12px] text-muted-foreground">{sub(places.length)}</span></span>
              </button>
            ))}
          </>
        )}

        {(step === "mine" || step === "find") && (
          <div className="relative mb-3">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={step === "mine" ? "Search your places" : "Search a place or address"}
              className="w-full bg-card border border-border rounded-xl pl-10 pr-3.5 py-3 text-[15px] outline-none focus:border-foreground/40" />
          </div>
        )}

        {step === "mine" && (
          <div className="divide-y divide-border/60">
            {list.map((p) => (
              <button key={p.id} onClick={() => pick(p)} className="w-full flex items-center gap-3 py-2.5 text-left">
                {p.photo_url ? <img src={p.photo_url} alt="" className="w-10 h-10 rounded-lg object-cover flex-shrink-0" /> : <span className="w-10 h-10 rounded-lg bg-[#F3EDE6] flex items-center justify-center flex-shrink-0"><MapPin className="w-4 h-4 text-[#A7773F]" /></span>}
                <span className="flex-1 min-w-0"><span className="block font-heading text-[16px] text-foreground truncate">{p.name}</span><span className="block text-[12px] text-muted-foreground truncate">{[p.type, p.address].filter(Boolean).join(" · ")}</span></span>
              </button>
            ))}
            {!list.length && <p className="text-[13px] text-muted-foreground py-4 text-center">No saved places match.</p>}
          </div>
        )}

        {step === "find" && (
          <div className="divide-y divide-border/60">
            {busy && <div className="py-6 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>}
            {!busy && preds.map((p) => (
              <button key={p.placeId} onClick={() => choosePrediction(p)} className="w-full flex items-center gap-3 py-2.5 text-left">
                <MapPin className="w-4 h-4 text-[#A7773F] flex-shrink-0" />
                <span className="flex-1 min-w-0 text-[14px] text-foreground truncate">{p.description}</span>
              </button>
            ))}
          </div>
        )}

        {step === "else" && (
          <div>
            <label htmlFor="np-name" className="block text-[12px] text-muted-foreground mb-1.5">Name</label>
            <input id="np-name" autoFocus value={spot.name} onChange={(e) => { setSpot((s) => ({ ...s, name: e.target.value })); setErr(""); }} placeholder="Martha's house" maxLength={80} aria-describedby="np-err"
              className="w-full bg-card border border-border rounded-xl px-3.5 py-3 text-[15px] outline-none focus:border-foreground/40 mb-3" />
            <label htmlFor="np-addr" className="block text-[12px] text-muted-foreground mb-1.5">Address <span className="text-muted-foreground/80">(optional)</span></label>
            <input id="np-addr" value={spot.address} onChange={(e) => setSpot((s) => ({ ...s, address: e.target.value }))} placeholder="Only the people you invite see it" maxLength={200}
              className="w-full bg-card border border-border rounded-xl px-3.5 py-3 text-[15px] outline-none focus:border-foreground/40" />
            <p className="text-[11.5px] text-muted-foreground mt-2 mb-4">It won't be added to your saved places.</p>
            <button onClick={submitElse} className="w-full rounded-full bg-[#3A352F] text-[#FAF9F6] py-3 text-[15px] font-medium">Next: when and who</button>
          </div>
        )}

        <p id="np-err" aria-live="polite" className="text-[13px] text-rose-600 mt-2">{err}</p>
      </div>
    </div>
  );
}

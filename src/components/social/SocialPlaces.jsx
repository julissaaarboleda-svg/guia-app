import { useEffect, useState } from "react";
import { Navigation, MapPin, MessageSquare, Loader2, Plus, Home, Check } from "lucide-react";
import Avatar from "@/components/social/Avatar";
import { loadSocial, socialCache, openPlans, planPast, planReviewable, closePlan, rsvpPlan, dismissShared, planText, guestList, planWhenShort } from "@/lib/social";

// Top of Saved places. "Coming up" always shows your upcoming plans as cards
// (photo, when, who's in) — no tap needed to find them. Past plans that still
// need "Did you go?" sit just below. "Shared with you" opens places friends sent.
const mapsFor = (pl) => pl.maps_url || (pl.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${pl.name} ${pl.address}`)}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(pl.name)}`);
const street = (a) => String(a || "").split(",")[0].replace(/^\d+\s+/, "").replace(/\s+(Unit|Suite|Ste|#).*$/i, "");

function PlaceThumb({ place }) {
  return place.photo_url
    ? <img src={place.photo_url} alt="" className="w-12 h-12 rounded-xl object-cover flex-shrink-0" />
    : <span className="w-12 h-12 rounded-xl bg-[#E3D6C3] flex items-center justify-center flex-shrink-0"><MapPin className="w-4 h-4 text-[#A7773F]" /></span>;
}

function PlanCard({ p, meId, onOpen, toast }) {
  const [busy, setBusy] = useState(null);
  const list = guestList(p);
  const ins = list.filter((g) => g.status === "in").length;
  const waiting = list.filter((g) => g.status === "invited").length;
  const mine = p.guests.find((g) => g.id === meId)?.status;
  const canNav = !p.place.custom || !!p.place.address;
  const d = p.date ? new Date(`${p.date}T12:00:00`) : null;
  const who = p.kind === "party" ? (p.mine ? "Your party" : `${p.owner.first || p.owner.name}'s party`) : p.mine ? "Your plan" : `${p.owner.first || p.owner.name}'s plan`;
  const rsvp = async (st) => { setBusy(st); try { await rsvpPlan(p.id, st); toast?.({ title: st === "in" ? "You're in" : "Got it, you can't make it" }); } catch { toast?.({ title: "That didn't go through. Try again." }); } setBusy(null); };
  return (
    <div className="bg-card border border-border/60 rounded-2xl overflow-hidden">
      <button type="button" onClick={() => onOpen?.(p)} className="relative block w-full h-[120px] bg-[#9E8B78] text-left" aria-label={`Open ${p.place.name}`}>
        {p.place.photo_url
          ? <img src={p.place.photo_url} alt="" className="absolute inset-0 w-full h-full object-cover" />
          : p.place.custom && <span className="absolute inset-0 bg-[#F3EDE6] flex items-center justify-center"><Home className="w-8 h-8 text-[#A7773F]" strokeWidth={1.5} /></span>}
        {d && (
          <span className="absolute top-2.5 left-2.5 bg-[#FAF9F6] text-[#3A352F] rounded-xl px-2.5 py-1 text-center leading-tight shadow-sm">
            <span className="block text-[9.5px] tracking-[0.12em] text-muted-foreground uppercase">{d.toLocaleDateString("en-US", { weekday: "short" })}</span>
            <span className="block font-heading text-[20px] leading-none">{d.getDate()}</span>
          </span>
        )}
      </button>
      <div className="p-3.5">
        <div className="flex items-start gap-2">
          <button type="button" onClick={() => onOpen?.(p)} className="flex-1 min-w-0 text-left">
            <p className="font-heading text-[21px] leading-tight text-foreground truncate">{p.kind === "party" ? "🎉 " : ""}{p.title || p.place.name}</p>
            <p className="text-[12.5px] text-muted-foreground mt-0.5 truncate">{[planWhenShort(p) || "Date to be set", p.place.custom ? p.note : p.place.type, p.place.custom ? "" : street(p.place.address)].filter(Boolean).join(" · ")}</p>
          </button>
          <span className={`text-[11px] rounded-full px-2.5 py-1 flex-shrink-0 ${p.mine ? "bg-[#3A352F] text-[#FAF9F6]" : "bg-[#F3EDE6] text-[#8A5F27]"}`}>{who}</span>
        </div>
        {(() => {
          const lk = "inline-flex items-center gap-1 text-[12.5px] text-foreground";
          const faces = (
            <span className="flex items-center pl-1.5 min-w-0">
              {list.slice(0, 4).map((g) => (
                <span key={g.id} className={`-ml-1.5 rounded-full ring-2 ring-card ${g.status === "out" ? "opacity-40" : ""}`}>
                  {g.outside
                    ? <span className="w-[22px] h-[22px] rounded-full bg-[#E4DCCF] text-[#5A4630] text-[9.5px] flex items-center justify-center">{String(g.name || "?")[0].toUpperCase()}</span>
                    : <Avatar person={g} size={22} />}
                </span>
              ))}
              <span className="text-[11.5px] text-muted-foreground ml-1.5 truncate">{ins} in{waiting ? ` · ${waiting} waiting` : ""}</span>
            </span>
          );
          const go = canNav && <a href={mapsFor(p.place)} target="_blank" rel="noopener noreferrer" className={lk}><Navigation className="w-3.5 h-3.5" />Go</a>;
          const details = <button type="button" onClick={() => onOpen?.(p)} className={lk}>Details ›</button>;
          return p.mine ? (
            <div className="flex items-center justify-between gap-3 mt-3 pt-2.5 border-t border-border/60">
              {faces}
              <span className="flex items-center gap-3.5 flex-shrink-0">
                {go}
                <button type="button" onClick={async () => { try { await navigator.share({ text: planText(p) }); } catch { /* closed */ } }} className={lk}><MessageSquare className="w-3.5 h-3.5" />Text</button>
                {details}
              </span>
            </div>
          ) : (
            <>
              <div className="mt-2.5">{faces}</div>
              <div className="flex items-center justify-between gap-3 mt-2.5 pt-2.5 border-t border-border/60">
                <span className="flex items-center gap-3.5">
                  <button type="button" disabled={!!busy} onClick={() => rsvp("in")} className={`${lk} ${mine === "in" ? "font-medium" : ""}`}>{busy === "in" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : mine === "in" && <Check className="w-3.5 h-3.5" />}{mine === "in" ? "You're in" : "I'm in"}</button>
                  <button type="button" disabled={!!busy} onClick={() => rsvp("out")} className={`${lk} ${mine === "out" ? "font-medium" : "text-muted-foreground"}`}>{busy === "out" && <Loader2 className="w-3.5 h-3.5 animate-spin" />}Can't make it</button>
                </span>
                <span className="flex items-center gap-3.5 flex-shrink-0">{go}{details}</span>
              </div>
            </>
          );
        })()}
      </div>
    </div>
  );
}

export default function SocialPlaces({ meId: meIdProp, onSavePlace, onMarkVisited, onOpenPlan, onNewPlan, startOpen = null, toast }) {
  const [s, setS] = useState(socialCache());
  const [open, setOpen] = useState(startOpen === "shared" ? "shared" : null);
  const [busy, setBusy] = useState(null);

  useEffect(() => {
    const on = (e) => setS(e.detail);
    window.addEventListener("guia:social", on);
    loadSocial(true).catch(() => {});
    return () => window.removeEventListener("guia:social", on);
  }, []);
  useEffect(() => { if (startOpen === "shared") setOpen("shared"); }, [startOpen]);

  const plans = openPlans(s);
  const upcoming = plans.filter((p) => !planPast(p));
  // Past plans at a real place get their own small "Did you go?" list below
  // Coming up, for two weeks; after that they quietly drop off.
  const twoWeeksAgo = new Date(Date.now() - 14 * 86400000).toISOString().slice(0, 10);
  const past = plans.filter((p) => planPast(p) && planReviewable(p) && p.date >= twoWeeksAgo);
  const inbox = s?.inbox || [];
  const meId = s?.me?.id || meIdProp;
  if (!plans.length && !inbox.length && !onNewPlan) return null;
  const run = async (id, fn, msg) => { setBusy(id); try { await fn(); if (msg) toast?.({ title: msg }); } catch { toast?.({ title: "That didn't go through. Try again." }); } finally { setBusy(null); } };

  return (
    <div className="space-y-2.5">
      {(upcoming.length > 0 || onNewPlan) && (
        <div className="flex items-center justify-between px-0.5 pt-1">
          <p className="text-[10.5px] tracking-[0.16em] uppercase text-muted-foreground">Coming up{upcoming.length ? ` · ${upcoming.length}` : ""}</p>
          {onNewPlan && <button type="button" onClick={onNewPlan} className="text-[12.5px] text-foreground flex items-center gap-0.5 py-1"><Plus className="w-3.5 h-3.5" />New plan</button>}
        </div>
      )}
      {upcoming.map((p) => <PlanCard key={p.id} p={p} meId={meId} onOpen={onOpenPlan} toast={toast} />)}

      {past.length > 0 && <p className="text-[10.5px] tracking-[0.16em] uppercase text-muted-foreground px-0.5 pt-2">Did you go?</p>}
      {past.map((p) => (
        <div key={p.id} className="bg-card border border-border/60 rounded-2xl px-3.5 py-3 flex items-center gap-3">
          <button type="button" onClick={() => onOpenPlan?.(p)} className="flex-1 min-w-0 flex items-center gap-3 text-left">
            <PlaceThumb place={p.place} />
            <span className="min-w-0">
              <span className="block font-heading text-[15.5px] text-foreground leading-snug truncate">{p.title || p.place.name}</span>
              <span className="block text-[12px] text-muted-foreground">{planWhenShort(p)}</span>
            </span>
          </button>
          <button type="button" disabled={busy === p.id} onClick={() => run(p.id, async () => { await onMarkVisited?.(p.place); await closePlan(p.id); }, "Marked as been there")} className="h-8 px-3.5 rounded-full bg-[#3A352F] text-[#FAF9F6] text-[12px] flex-shrink-0">Yes</button>
          <button type="button" disabled={busy === p.id} onClick={() => run(p.id, () => closePlan(p.id))} className="h-8 px-3 rounded-full border border-border text-[12px] flex-shrink-0">No</button>
        </div>
      ))}

      {inbox.length > 0 && (
        <div className="flex gap-1.5">
          <button type="button" onClick={() => setOpen((o) => (o === "shared" ? null : "shared"))}
            className={`relative px-3 py-1 rounded-full text-[12px] font-medium whitespace-nowrap border transition-colors ${open === "shared" ? "bg-[#3A352F] text-[#FAF9F6] border-[#3A352F]" : "border-[#E6D3B0] bg-[#F3E8D6] text-[#8A5F27]"}`}>
            Shared with you · {inbox.length}
            {open !== "shared" && <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#A8907F] border-2 border-background" />}
          </button>
        </div>
      )}

      {open === "shared" && inbox.map((it) => (
        <div key={it.id} className="bg-card border border-border/60 rounded-2xl p-3.5">
          <div className="flex gap-3">
            <PlaceThumb place={it.place} />
            <div className="min-w-0 flex-1">
              <p className="font-heading text-[16px] text-foreground leading-snug truncate">{it.place.name}</p>
              <p className="text-[12px] text-muted-foreground flex items-center gap-1.5 mt-0.5"><Avatar person={it.from} size={18} />from {it.from.first || it.from.name}</p>
              {it.note && <p className="text-[13px] text-foreground mt-1">“{it.note}”</p>}
            </div>
          </div>
          <div className="mt-3 pt-3 border-t border-border/60 flex items-center gap-2">
            <button type="button" disabled={busy === it.id} onClick={() => run(it.id, async () => { await onSavePlace?.(it.place, it.from); await dismissShared(it.id); }, "Saved to your places")} className="h-8 px-4 rounded-full bg-[#3A352F] text-[#FAF9F6] text-[12.5px]">Save to my places</button>
            <button type="button" disabled={busy === it.id} onClick={() => run(it.id, () => dismissShared(it.id))} className="h-8 px-4 rounded-full border border-border text-[12.5px] text-muted-foreground">No thanks</button>
          </div>
        </div>
      ))}
    </div>
  );
}

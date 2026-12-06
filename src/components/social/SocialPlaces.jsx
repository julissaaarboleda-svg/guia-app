import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Navigation, MapPin, MessageSquare } from "lucide-react";
import Avatar from "@/components/social/Avatar";
import { loadSocial, socialCache, openPlans, planPast, rsvpPlan, cancelPlan, closePlan, dismissShared, planText, guestList, markOutside } from "@/lib/social";

// Top of Saved places: "Plans" and "Shared with you" chips that open the
// plans you're part of and places friends sent you. A dot means something
// is waiting on you (a plan to answer, or "Did you go?").
const whenLabel = (p) => {
  if (!p.date) return "Sometime";
  const d = new Date(`${p.date}T12:00:00`);
  return `${d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}${p.time ? ` · ${fmtTime(p.time)}` : ""}`;
};
const fmtTime = (t) => { const [h, m] = String(t).split(":").map(Number); if (Number.isNaN(h)) return t; return `${((h + 11) % 12) + 1}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`; };
const mapsFor = (pl) => pl.maps_url || (pl.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${pl.name} ${pl.address}`)}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(pl.name)}`);

function PlaceThumb({ place }) {
  return place.photo_url
    ? <img src={place.photo_url} alt="" className="w-12 h-12 rounded-xl object-cover flex-shrink-0" />
    : <span className="w-12 h-12 rounded-xl bg-[#E3D6C3] flex items-center justify-center flex-shrink-0"><MapPin className="w-4 h-4 text-[#A7773F]" /></span>;
}

export default function SocialPlaces({ meId: meIdProp, onSavePlace, onMarkVisited, startOpen = null, toast }) {
  const [s, setS] = useState(socialCache());
  const [open, setOpen] = useState(startOpen);
  const [busy, setBusy] = useState(null);

  useEffect(() => {
    const on = (e) => setS(e.detail);
    window.addEventListener("guia:social", on);
    loadSocial(true).catch(() => {});
    return () => window.removeEventListener("guia:social", on);
  }, []);
  useEffect(() => { if (startOpen) setOpen(startOpen); }, [startOpen]);

  const plans = openPlans(s);
  const inbox = s?.inbox || [];
  if (!plans.length && !inbox.length) return null;

  const myStatus = (p) => p.guests.find((g) => g.id === (s?.me?.id || meIdProp))?.status;
  const waitingPlans = plans.filter((p) => planPast(p) || (!p.mine && myStatus(p) === "invited")).length;
  const run = async (id, fn, msg) => { setBusy(id); try { await fn(); if (msg) toast?.({ title: msg }); } catch { toast?.({ title: "That didn't go through. Try again." }); } finally { setBusy(null); } };

  const chip = (key, label, n, dot) => (
    <button type="button" onClick={() => setOpen((o) => (o === key ? null : key))}
      className={`relative px-3 py-1 rounded-full text-[12px] font-medium whitespace-nowrap border transition-colors ${open === key ? "bg-[#2E2A27] text-[#F7F3EC] border-[#2E2A27]" : "border-[#E6D3B0] bg-[#F3E8D6] text-[#8A5F27]"}`}>
      {label} · {n}
      {dot && open !== key && <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#A77C81] border-2 border-background" />}
    </button>
  );

  return (
    <div className="space-y-2.5">
      <div className="flex gap-1.5">
        {plans.length > 0 && chip("plans", "Plans", plans.length, waitingPlans > 0)}
        {inbox.length > 0 && chip("shared", "Shared with you", inbox.length, true)}
      </div>

      {open === "plans" && plans.map((p) => {
        const past = planPast(p);
        const mine = myStatus(p);
        return (
          <div key={p.id} className="bg-card border border-border/60 rounded-2xl p-3.5">
            <div className="flex gap-3">
              <PlaceThumb place={p.place} />
              <div className="min-w-0 flex-1">
                <p className="font-heading text-[16px] text-foreground leading-snug truncate">{p.kind === "party" ? "🎉 " : ""}{p.place.name}</p>
                <p className="text-[12.5px] text-[#8A5F2F]">{whenLabel(p)}</p>
                <p className="text-[11.5px] text-muted-foreground">{p.kind === "party" ? (p.mine ? "Your party" : `${p.owner.first || p.owner.name}'s party`) : p.mine ? "Your plan" : `${p.owner.first || p.owner.name}'s plan`}</p>
              </div>
              <a href={mapsFor(p.place)} target="_blank" rel="noopener noreferrer" aria-label="Directions" className="w-9 h-9 rounded-full border border-border flex items-center justify-center flex-shrink-0"><Navigation className="w-4 h-4 text-[#A7773F]" /></a>
            </div>
            {p.note && <p className="text-[13px] text-foreground mt-2">{p.note}</p>}
            {p.list_key && (
              <Link to={`/notes?shared=${encodeURIComponent(p.list_key)}`} className="mt-2 inline-flex items-center gap-1.5 text-[12.5px] text-[#A7773F] font-medium">Party list ›</Link>
            )}
            {(() => {
              const list = guestList(p);
              const inCount = list.filter((g) => g.status === "in").length;
              const legacy = (p.outside || []).some((o) => typeof o === "string");
              const meId = s?.me?.id || meIdProp;
              return (
                <div className="mt-3">
                  <p className="text-[10.5px] tracking-[0.14em] uppercase font-semibold text-[#A7773F] mb-0.5">Guest list · {inCount} of {list.length} in</p>
                  {list.map((g) => {
                    const canMark = p.mine && g.outside;
                    const pill = g.status === "in" ? ["In", "bg-[#E4E9D5] text-[#566033]"] : g.status === "out" ? ["Can't make it", "bg-[#F3E3E5] text-[#8F5F65]"] : [canMark ? "Tap to mark" : "Invited", "bg-[#EFE8DC] text-[#8A5F2F]"];
                    const row = (
                      <>
                        {g.outside ? <span className="w-[26px] h-[26px] rounded-full bg-[#E4DCCF] text-[#5A4630] text-[11px] flex items-center justify-center flex-shrink-0">{String(g.name || "?")[0].toUpperCase()}</span> : <Avatar person={g} size={26} />}
                        <span className="flex-1 min-w-0 text-[13.5px] truncate">
                          {g.outside ? g.name : (g.first || g.name)}
                          {g.id === meId && <span className="text-[11px] text-muted-foreground"> · you</span>}
                          {g.outside && <span className="text-[11px] text-muted-foreground"> · not on Guía</span>}
                        </span>
                        <span className={`text-[11.5px] rounded-full px-2.5 py-0.5 flex-shrink-0 ${pill[1]}`}>{pill[0]}</span>
                      </>
                    );
                    const next = { invited: "in", in: "out", out: "invited" }[g.status] || "in";
                    return canMark ? (
                      <button key={g.id} type="button" disabled={busy === `${p.id}-${g.id}`} onClick={() => run(`${p.id}-${g.id}`, () => markOutside(p.id, g.id, next))}
                        className="w-full flex items-center gap-2.5 py-2 border-t border-border/50 text-left">{row}</button>
                    ) : <div key={g.id} className="flex items-center gap-2.5 py-2 border-t border-border/50">{row}</div>;
                  })}
                  {legacy && <p className="text-[12px] text-muted-foreground py-1.5 border-t border-border/50">+ friends not on Guía</p>}
                  {p.mine && list.some((g) => g.outside) && <p className="text-[11.5px] text-muted-foreground mt-1">Tap someone not on Guía to mark their answer after they text you back.</p>}
                </div>
              );
            })()}

            {past ? (
              <div className="mt-3 pt-3 border-t border-border/60 flex items-center gap-2">
                <p className="text-[13px] flex-1">Did you go?</p>
                <button type="button" disabled={busy === p.id} onClick={() => run(p.id, async () => { await onMarkVisited?.(p.place); await closePlan(p.id); }, "Marked as been there")} className="h-8 px-4 rounded-full bg-[#2E2A27] text-[#F7F3EC] text-[12.5px]">Yes</button>
                <button type="button" disabled={busy === p.id} onClick={() => run(p.id, () => closePlan(p.id))} className="h-8 px-4 rounded-full border border-border text-[12.5px]">Not this time</button>
              </div>
            ) : p.mine ? (
              <div className="mt-3 pt-3 border-t border-border/60 flex items-center gap-2">
                <button type="button" onClick={async () => { try { await navigator.share({ text: planText(p) }); } catch { /* closed */ } }} className="h-8 px-3 rounded-full border border-border text-[12.5px] flex items-center gap-1.5"><MessageSquare className="w-3.5 h-3.5" />Text the plan</button>
                <span className="flex-1" />
                <button type="button" disabled={busy === p.id} onClick={() => { if (window.confirm("Cancel this plan for everyone?")) run(p.id, () => cancelPlan(p.id), "Plan cancelled"); }} className="text-[12.5px] text-muted-foreground">Cancel plan</button>
              </div>
            ) : (
              <div className="mt-3 pt-3 border-t border-border/60 flex items-center gap-2">
                <button type="button" disabled={busy === p.id} onClick={() => run(p.id, () => rsvpPlan(p.id, "in"))} className={`h-8 px-4 rounded-full text-[12.5px] ${mine === "in" ? "bg-[#7D8A53] text-white" : "border border-[#7D8A53] text-[#5E6A3B]"}`}>{mine === "in" ? "You're in" : "I'm in"}</button>
                <button type="button" disabled={busy === p.id} onClick={() => run(p.id, () => rsvpPlan(p.id, "out"))} className={`h-8 px-4 rounded-full text-[12.5px] ${mine === "out" ? "bg-[#A77C81] text-white" : "border border-border text-muted-foreground"}`}>Can't make it</button>
              </div>
            )}
          </div>
        );
      })}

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
            <button type="button" disabled={busy === it.id} onClick={() => run(it.id, async () => { await onSavePlace?.(it.place, it.from); await dismissShared(it.id); }, "Saved to your places")} className="h-8 px-4 rounded-full bg-[#2E2A27] text-[#F7F3EC] text-[12.5px]">Save to my places</button>
            <button type="button" disabled={busy === it.id} onClick={() => run(it.id, () => dismissShared(it.id))} className="h-8 px-4 rounded-full border border-border text-[12.5px] text-muted-foreground">No thanks</button>
          </div>
        </div>
      ))}
    </div>
  );
}

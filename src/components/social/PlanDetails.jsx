import { useState } from "react";
import { Link } from "react-router-dom";
import { MessageSquare, MoreHorizontal } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import Avatar from "@/components/social/Avatar";
import { planPast, planReviewable, rsvpPlan, cancelPlan, closePlan, planText, guestList, markOutside, removeOutside, removePlanGuest, remindPlanGuest } from "@/lib/social";
import PlanExtras from "@/components/social/PlanExtras";
import AddPeopleSheet from "@/components/social/AddPeopleSheet";

// A plan's note, guest list and actions (Text the plan / Cancel, I'm in / Can't
// make it, or "Did you go?" once it's past). Used on the Coming up card's place
// page and for past plans in Saved places.
export default function PlanDetails({ plan: p, meId, onMarkVisited, toast, onCancelled, ev, onEv }) {
  const [busy, setBusy] = useState(null);
  const [adding, setAdding] = useState(false);
  const run = async (id, fn, msg) => { setBusy(id); try { await fn(); if (msg) toast?.({ title: msg }); } catch (e) { toast?.({ title: /recently/i.test(String(e?.message)) ? "You reminded them recently. Give them a little time." : "That didn't go through. Try again." }); } finally { setBusy(null); } };
  const past = planPast(p);
  const mine = p.guests.find((g) => g.id === meId)?.status;
  return (
    <>
    {p.note && <p className="text-[13px] text-foreground mt-2">{p.note}</p>}
    {p.list_key && (
      <Link to={`/notes?shared=${encodeURIComponent(p.list_key)}`} className="mt-2 inline-flex items-center gap-1.5 text-[12.5px] text-[#A7773F] font-medium">Party list ›</Link>
    )}
    {(() => {
      const list = guestList(p);
      const inCount = list.filter((g) => g.status === "in").length;
      const legacy = (p.outside || []).some((o) => typeof o === "string");
      return (
        <div className="mt-3">
          <p className="text-[10.5px] tracking-[0.14em] uppercase font-semibold text-[#A7773F] mb-0.5">Guest list · {inCount} of {list.length} in</p>
          {list.map((g) => {
            const canMark = p.mine && g.outside;
            const pill = g.status === "in" ? ["In", "bg-[#E4E9D5] text-[#566033]"] : g.status === "out" ? ["Can't make it", "bg-[#F3E3E5] text-[#8F5F65]"] : ["Invited", "bg-[#EFE8DC] text-[#8A5F2F]"];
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
            return canMark ? (
              <div key={g.id} className="flex items-center gap-2.5 py-2 border-t border-border/50">
                {row}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button type="button" aria-label={`Options for ${g.name}`} disabled={busy === `${p.id}-${g.id}`} className="w-7 h-7 -mr-1 flex items-center justify-center text-muted-foreground"><MoreHorizontal className="w-4 h-4" /></button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-44">
                    {g.status !== "in" && <DropdownMenuItem onClick={() => run(`${p.id}-${g.id}`, () => markOutside(p.id, g.id, "in"))}>Mark as in</DropdownMenuItem>}
                    {g.status !== "invited" && <DropdownMenuItem onClick={() => run(`${p.id}-${g.id}`, () => markOutside(p.id, g.id, "invited"))}>Mark as invited</DropdownMenuItem>}
                    {g.status !== "out" && <DropdownMenuItem onClick={() => run(`${p.id}-${g.id}`, () => markOutside(p.id, g.id, "out"))}>Can't make it</DropdownMenuItem>}
                    <DropdownMenuItem className="text-rose-600" onClick={() => { if (window.confirm(`Remove ${g.name} from this plan?`)) run(`${p.id}-${g.id}`, () => removeOutside(p.id, g.id), "Removed"); }}>Remove from plan</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ) : p.mine && !g.owner && g.id !== meId ? (
              <div key={g.id} className="flex items-center gap-2.5 py-2 border-t border-border/50">
                {row}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button type="button" aria-label={`Options for ${g.first || g.name}`} disabled={busy === `${p.id}-${g.id}`} className="w-7 h-7 -mr-1 flex items-center justify-center text-muted-foreground"><MoreHorizontal className="w-4 h-4" /></button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-44">
                    {g.status === "invited" && <DropdownMenuItem onClick={() => run(`${p.id}-${g.id}`, () => remindPlanGuest(p.id, g.id), `Reminder sent to ${g.first || g.name}`)}>Send a reminder</DropdownMenuItem>}
                    <DropdownMenuItem className="text-rose-600" onClick={() => { if (window.confirm(`Remove ${g.first || g.name} from this plan?`)) run(`${p.id}-${g.id}`, () => removePlanGuest(p.id, g.id), "Removed"); }}>Remove from plan</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ) : <div key={g.id} className="flex items-center gap-2.5 py-2 border-t border-border/50">{row}</div>;
          })}
          {legacy && <p className="text-[12px] text-muted-foreground py-1.5 border-t border-border/50">+ friends not on Guía</p>}
          {p.mine && !planPast(p) && <button type="button" onClick={() => setAdding(true)} className="w-full text-left py-2.5 border-t border-border/50 text-[13px] text-[#8A5F27]">+ Add people</button>}
          {adding && <AddPeopleSheet plan={p} onClose={() => setAdding(false)} toast={toast} />}
        </div>
      );
    })()}

    {<PlanExtras plan={p} meId={meId} ev={ev} onEv={onEv} toast={toast} />}

    {past && !planReviewable(p) ? null : past ? (
      <div className="mt-3 pt-3 border-t border-border/60 flex items-center gap-2">
        <p className="text-[13px] flex-1">Did you go?</p>
        <button type="button" disabled={busy === p.id} onClick={() => run(p.id, async () => { await onMarkVisited?.(p.place); await closePlan(p.id); }, "Marked as been there")} className="h-8 px-4 rounded-full bg-[#3A352F] text-[#FAF9F6] text-[12.5px]">Yes</button>
        <button type="button" disabled={busy === p.id} onClick={() => run(p.id, () => closePlan(p.id))} className="h-8 px-4 rounded-full border border-border text-[12.5px]">Not this time</button>
      </div>
    ) : p.mine ? (
      <div className="mt-3 pt-3 border-t border-border/60 flex items-center gap-2">
        <button type="button" onClick={async () => { try { await navigator.share({ text: planText(p) }); } catch { /* closed */ } }} className="h-8 px-3 rounded-full border border-border text-[12.5px] flex items-center gap-1.5"><MessageSquare className="w-3.5 h-3.5" />Text the plan</button>
        <span className="flex-1" />
        <button type="button" disabled={busy === p.id} onClick={() => { if (window.confirm("Cancel this plan for everyone?")) run(p.id, async () => { await cancelPlan(p.id); await onCancelled?.(); }, "Plan cancelled"); }} className="text-[12.5px] text-muted-foreground">Cancel plan</button>
      </div>
    ) : (
      <div className="mt-3 pt-3 border-t border-border/60 flex items-center gap-2">
        <button type="button" disabled={busy === p.id} onClick={() => run(p.id, () => rsvpPlan(p.id, "in"))} className={`h-8 px-4 rounded-full text-[12.5px] ${mine === "in" ? "bg-[#8F7E74] text-white" : "border border-[#8F7E74] text-[#5E6A3B]"}`}>{mine === "in" ? "You're in" : "I'm in"}</button>
        <button type="button" disabled={busy === p.id} onClick={() => run(p.id, () => rsvpPlan(p.id, "out"))} className={`h-8 px-4 rounded-full text-[12.5px] ${mine === "out" ? "bg-[#A8907F] text-white" : "border border-border text-muted-foreground"}`}>Can't make it</button>
      </div>
    )}
    </>
  );
}

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { base44 } from "@/api/base44Client";
import { ent } from "@/lib/freshEntities";
import Avatar from "@/components/social/Avatar";
import { loadSocial, syncProfile, respondFriend, rsvpPlan } from "@/lib/social";

// On app start: keep your public card (name + photo) current, then show any
// friend requests one at a time, like Chapter I. Waits for the welcome screen,
// weekly review and tours to finish. "Not now" keeps the request for later.
const BOOT = { done: false };
const busy = () => !!document.querySelector("[data-guia-overlay]:not([data-friend-popup])") || window.__guiaTour;

export default function FriendRequestPopup() {
  const [queue, setQueue] = useState([]);
  const [shown, setShown] = useState(false);
  const [working, setWorking] = useState(false);

  useEffect(() => {
    if (BOOT.done) return;
    BOOT.done = true;
    let alive = true; let timer;
    (async () => {
      try {
        const [me, prefs] = await Promise.all([base44.auth.me().catch(() => null), ent.UserPreferences.list().then((l) => l[0]).catch(() => null)]);
        const name = prefs?.display_name || me?.full_name || "";
        await syncProfile({ name, avatar_url: prefs?.avatar_url || null }).catch(() => {});
        const s = await loadSocial(true);
        const waiting = s?.incoming || [];
        if (!alive || !waiting.length) return;
        const show = () => {
          if (!alive) return;
          if (busy()) { timer = setTimeout(show, 700); return; }
          setQueue(waiting); requestAnimationFrame(() => setShown(true));
        };
        timer = setTimeout(show, 1200);
      } catch { /* offline: try next time */ }
    })();
    return () => { alive = false; clearTimeout(timer); };
  }, []);

  const p = queue[0];
  if (!p) return null;
  // A request that came with a plan is answered as the plan: I'm in also
  // makes you friends, Can't make it declines both.
  const next = async (accept) => {
    if (accept !== null) {
      setWorking(true);
      try { if (p.plan) await rsvpPlan(p.plan.id, accept ? "in" : "out"); else await respondFriend(p.id, accept); } catch { /* still in Saved places / Settings */ }
      setWorking(false);
    }
    setQueue((q) => q.slice(1));
  };
  const when = p.plan?.date ? new Date(`${p.plan.date}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }) : "sometime soon";

  return createPortal(
    <div data-guia-overlay data-friend-popup className={`fixed inset-0 z-[96] flex items-center justify-center px-6 transition-opacity duration-300 ${shown ? "opacity-100" : "opacity-0"}`}>
      <div className="absolute inset-0 bg-[#2E2A27]/45" />
      <div className="relative w-full max-w-sm bg-[#F7F3EC] rounded-3xl px-6 py-7 text-center shadow-2xl">
        <div className="flex justify-center mb-3"><Avatar person={p} size={60} /></div>
        {p.plan ? (
          <>
            <p className="font-heading text-[21px] text-[#2E2A27] leading-snug">{p.name} invited you to {p.plan.place}</p>
            <p className="text-[13.5px] text-[#6B625A] mt-1.5">{when}{p.plan.time ? ` at ${p.plan.time}` : ""}. Saying you're in also makes you friends on Guía.</p>
            <div className="flex gap-2 justify-center mt-5">
              <button type="button" disabled={working} onClick={() => next(false)} className="h-10 px-5 rounded-full border border-[#D6CAB8] text-[13.5px] text-[#6B625A]">Can't make it</button>
              <button type="button" disabled={working} onClick={() => next(true)} className="h-10 px-6 rounded-full bg-[#2E2A27] text-[#F7F3EC] text-[13.5px]">{working ? "…" : "I'm in"}</button>
            </div>
            <button type="button" onClick={() => next(null)} className="text-[12.5px] text-[#8A8076] mt-3">Decide later</button>
          </>
        ) : (
          <>
            <p className="font-heading text-[21px] text-[#2E2A27] leading-snug">{p.name} wants to be friends</p>
            <p className="text-[13.5px] text-[#6B625A] mt-1.5">You'll be able to share places and make plans together.</p>
            <div className="flex gap-2 justify-center mt-5">
              <button type="button" disabled={working} onClick={() => next(null)} className="h-10 px-5 rounded-full border border-[#D6CAB8] text-[13.5px] text-[#6B625A]">Not now</button>
              <button type="button" disabled={working} onClick={() => next(true)} className="h-10 px-6 rounded-full bg-[#2E2A27] text-[#F7F3EC] text-[13.5px]">{working ? "…" : "Accept"}</button>
            </div>
          </>
        )}
        {queue.length > 1 && <p className="text-[11.5px] text-[#8A8076] mt-3">{queue.length - 1} more after this</p>}
      </div>
    </div>,
    document.body
  );
}

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronRight, Bell, Loader2 } from "lucide-react";
import Avatar from "@/components/social/Avatar";
import { friendAlerts } from "@/lib/social";
import { pushState, turnOnPush } from "@/lib/push";

// Home, under the greeting: up to two lines for things friends are waiting on,
// and (once) an offer to turn on phone notifications.
const day = (d) => new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { weekday: "short" });
const ASKED = "guia-push-asked";

export default function FriendAlerts({ social }) {
  const nav = useNavigate();
  const items = friendAlerts(social).slice(0, 2);
  const [push, setPush] = useState(null);
  const [asked, setAsked] = useState(() => { try { return !!localStorage.getItem(ASKED); } catch { return true; } });
  const [working, setWorking] = useState(false);

  useEffect(() => { if (items.length && !asked && !push) pushState().then(setPush).catch(() => {}); }, [items.length, asked]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!items.length) return null;

  const done = () => { try { localStorage.setItem(ASKED, "1"); } catch { /* fine */ } setAsked(true); };
  const showOffer = !asked && push && ["off", "home-screen"].includes(push.state);

  return (
    <div className="-mt-1 mb-4 space-y-2">
      {items.map((it) => (
        <button key={it.id} type="button" onClick={() => nav(it.to)}
          className="w-full flex items-center gap-2.5 bg-card border border-[#E6D3B0] rounded-2xl px-3 py-2.5 text-left">
          {it.person ? <Avatar person={it.person} size={30} /> : <span className="w-[30px] h-[30px] rounded-full bg-[#EFE8DC] flex-shrink-0" />}
          <span className="flex-1 min-w-0 text-[13.5px] truncate">
            {it.person && <span className="font-medium">{it.person.first || it.person.name} </span>}
            {it.text}{it.place ? ` ${it.text === "Did you go?" ? `· ${it.place}` : it.place}` : ""}{it.when ? ` · ${day(it.when)}` : ""}
          </span>
          <ChevronRight className="w-4 h-4 text-[#A7773F] flex-shrink-0" />
        </button>
      ))}
      {showOffer && (
        <div className="bg-card border border-border rounded-2xl p-3.5 flex gap-3">
          <span className="w-9 h-9 rounded-full bg-[#EFE8DC] flex items-center justify-center flex-shrink-0"><Bell className="w-[18px] h-[18px] text-[#A7773F]" /></span>
          <div className="min-w-0">
            <p className="font-heading text-[16px] leading-snug">Know when friends reach out</p>
            <p className="text-[12.5px] text-muted-foreground mt-0.5">
              {push.state === "home-screen" ? "Add Guía to your Home Screen first. Settings shows you how." : "Get a notification for friend requests, shared places and plans."}
            </p>
            <div className="flex gap-2 mt-2.5">
              <button type="button" onClick={done} className="h-8 px-3.5 rounded-full border border-border text-[12.5px] text-muted-foreground">Not now</button>
              <button type="button" disabled={working} onClick={async () => {
                if (push.state === "home-screen") { done(); nav("/settings#notifications"); return; }
                setWorking(true);
                try { setPush(await turnOnPush()); } catch { nav("/settings#notifications"); }
                finally { setWorking(false); done(); }
              }} className="h-8 px-4 rounded-full bg-[#2E2A27] text-[#F7F3EC] text-[12.5px] flex items-center gap-1.5">
                {working && <Loader2 className="w-3.5 h-3.5 animate-spin" />}{push.state === "home-screen" ? "Show me how" : "Turn on"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

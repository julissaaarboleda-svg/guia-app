import { useEffect, useState } from "react";
import AppNotifications from "@/components/social/AppNotifications";
import { isNativeApp } from "@/lib/localNotify";
import { Info, CheckCircle2, BellRing, Share, SquarePlus, Loader2 } from "lucide-react";
import { pushState, turnOnPush, turnOffPush, setPushPrefs, isIOS } from "@/lib/push";

// Settings → Notifications. Three states: add Guía to the Home Screen first
// (iPhone in Safari), ready to turn on, or on (with a switch per kind).
const KINDS = [
  { key: "requests", label: "Friend requests" },
  { key: "shares", label: "Shared places" },
  { key: "plans", label: "Plan invites and answers" },
  { key: "reminders", label: "Reminder the morning before a plan" },
];

function Toggle({ on, onClick, label }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={onClick}
      className="relative w-10 h-6 rounded-full flex-shrink-0 transition-colors" style={{ backgroundColor: on ? "#A7773F" : "#E7D9C6" }}>
      <span className="absolute top-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-all" style={{ left: on ? "18px" : "2px" }} />
    </button>
  );
}

export function HomeScreenSteps() {
  const Step = ({ n, children }) => (
    <div className="flex gap-3 items-start py-2.5 border-t border-[#EFE8DC]">
      <span className="w-6 h-6 rounded-full bg-[#2E2A27] text-[#F7F3EC] text-[12px] flex items-center justify-center flex-shrink-0">{n}</span>
      <p className="text-[13.5px] leading-[1.5]">{children}</p>
    </div>
  );
  const Key = ({ Icon, children }) => <span className="inline-flex items-center gap-1 bg-[#EFE8DC] rounded-md px-1.5 py-px text-[12.5px] text-[#5A4630] align-baseline"><Icon className="w-3.5 h-3.5" />{children}</span>;
  return (
    <div>
      <div className="bg-[#F3E8D6] rounded-xl px-3 py-2.5 my-3 flex gap-2 text-[13px] text-[#5A4630]">
        <Info className="w-[17px] h-[17px] text-[#A7773F] flex-shrink-0 mt-px" />
        <span>On iPhone, notifications only work when Guía is on your Home Screen and you open it from there.</span>
      </div>
      <p className="text-[10.5px] tracking-[0.14em] uppercase font-semibold text-[#A7773F] mb-1">Add Guía to your Home Screen</p>
      <Step n={1}>Open <b className="font-medium">guiaapp.netlify.app</b> in <b className="font-medium">Safari</b>.</Step>
      <Step n={2}>Tap the Share button <Key Icon={Share}>Share</Key> at the bottom of the screen.</Step>
      <Step n={3}>Scroll down and tap <Key Icon={SquarePlus}>Add to Home Screen</Key>, then <b className="font-medium">Add</b>.</Step>
      <Step n={4}>Close Safari and open Guía from the new icon on your Home Screen.</Step>
      <Step n={5}>Come back to Settings and tap <b className="font-medium">Turn on notifications</b>.</Step>
    </div>
  );
}

// In the iPhone/Android app, alerts are scheduled on the phone; on the web, they're push.
export default function NotificationSettings() {
  return isNativeApp() ? <AppNotifications /> : <WebNotificationSettings />;
}

function WebNotificationSettings() {
  const [st, setSt] = useState(null);
  const [working, setWorking] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    pushState().then(setSt).catch(() => setSt({ state: "off" }));
    if (window.location.hash === "#notifications") setTimeout(() => document.getElementById("notifications")?.scrollIntoView({ behavior: "smooth", block: "start" }), 300);
  }, []);

  const turnOn = async () => {
    setWorking(true); setErr("");
    try { setSt(await turnOnPush()); }
    catch (e) { if (e?.message === "not-configured") setSt({ state: "not-ready" }); else setErr("Couldn't turn them on. Try again."); }
    finally { setWorking(false); }
  };
  const flip = async (key) => {
    const prefs = { ...(st.prefs || {}), [key]: !(st.prefs?.[key] !== false) };
    setSt((s) => ({ ...s, prefs }));
    try { await setPushPrefs(st.endpoint, { [key]: prefs[key] }); } catch { setErr("Couldn't save that. Try again."); }
  };

  return (
    <section id="notifications" className="bg-card border border-border rounded-2xl p-5">
      <h2 className="font-heading text-lg text-foreground">Notifications</h2>
      {!st ? (
        <div className="py-3"><Loader2 className="w-4 h-4 animate-spin text-[#A7773F]" /></div>
      ) : st.state === "on" ? (
        <>
          <p className="flex items-center gap-2 text-[12.5px] text-[#5E6A3B] mt-2 mb-1"><BellRing className="w-4 h-4" />On for this {isIOS() ? "phone" : "device"}</p>
          {KINDS.map((k) => (
            <div key={k.key} className="flex items-center gap-3 py-2.5 border-t border-[#EFE8DC]">
              <span className="flex-1 text-[13.5px]">{k.label}</span>
              <Toggle on={st.prefs?.[k.key] !== false} onClick={() => flip(k.key)} label={k.label} />
            </div>
          ))}
          <button type="button" onClick={async () => setSt(await turnOffPush())} className="text-[12.5px] text-muted-foreground mt-2">Turn off on this {isIOS() ? "phone" : "device"}</button>
        </>
      ) : (
        <>
          <p className="text-[13px] text-muted-foreground mt-1 leading-[1.5]">Get a heads-up when a friend sends a request, shares a place, or invites you to a plan.</p>
          {st.state === "app" ? (
            <div className="bg-[#F3E8D6] rounded-xl px-3 py-2.5 mt-3 text-[13px] text-[#5A4630] flex gap-2">
              <Info className="w-[17px] h-[17px] text-[#A7773F] flex-shrink-0 mt-px" />
              <span>Notifications in the app are coming in an update. Until then, the calendar sync and friend alerts on Home keep you posted.</span>
            </div>
          ) : st.state === "home-screen" ? <HomeScreenSteps /> : st.state === "not-ready" ? (
            <div className="bg-[#F3E8D6] rounded-xl px-3 py-2.5 mt-3 text-[13px] text-[#5A4630] flex gap-2">
              <Info className="w-[17px] h-[17px] text-[#A7773F] flex-shrink-0 mt-px" />
              <span>Phone notifications are coming soon. You'll be able to turn them on right here, and What's new will let you know.</span>
            </div>
          ) : st.state === "unsupported" ? (
            <p className="text-[13px] text-[#5A4630] bg-[#F3E8D6] rounded-xl px-3 py-2.5 mt-3">This browser can't show notifications. Try Safari on iPhone (from the Home Screen) or Chrome.</p>
          ) : st.state === "blocked" ? (
            <p className="text-[13px] text-[#5A4630] bg-[#F3E8D6] rounded-xl px-3 py-2.5 mt-3">Notifications are blocked for Guía. To allow them, open your phone's Settings → Notifications → Guía and turn on Allow Notifications, then come back here.</p>
          ) : (
            <>
              {isIOS() && <p className="flex items-center gap-2 text-[12.5px] text-[#5E6A3B] mt-3"><CheckCircle2 className="w-4 h-4" />Guía is on your Home Screen</p>}
              <button type="button" disabled={working} onClick={turnOn} className="mt-3 w-full h-11 rounded-full bg-[#2E2A27] text-[#F7F3EC] text-[13.5px] flex items-center justify-center gap-2">
                {working && <Loader2 className="w-4 h-4 animate-spin" />}Turn on notifications
              </button>
              <p className="text-[12px] text-muted-foreground mt-2 text-center">Your phone will ask to allow them. Tap Allow.</p>
            </>
          )}
        </>
      )}
      {err && <p className="text-[12.5px] text-destructive mt-2">{err}</p>}
    </section>
  );
}

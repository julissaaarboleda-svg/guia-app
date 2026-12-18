import { useEffect, useState } from "react";
import { Loader2, BellRing, Info } from "lucide-react";
import { getPrefs, setPrefs, permission, askPermission, rescheduleAll } from "@/lib/localNotify";

const ROWS = [
  ["summary", "Morning summary", "What's due today, in one alert"],
  ["events", "Events", "30 minutes before"],
  ["tasks", "Tasks", "15 minutes before, if they have a time"],
  ["routines", "Routines and supplements", "At each routine's reminder time"],
  ["bills", "Bills", "The evening before they're due"],
  ["upkeep", "Home upkeep", "On the day it's due"],
  ["social", "Birthdays and plans", "Shoots, posts and plans with friends too"],
];

function Toggle({ on, onClick, label }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={onClick}
      className="relative w-10 h-6 rounded-full flex-shrink-0 transition-colors" style={{ backgroundColor: on ? "#A7773F" : "#E7D9C6" }}>
      <span className="absolute top-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-all" style={{ left: on ? "18px" : "2px" }} />
    </button>
  );
}
const TIME = "bg-background border border-border rounded-lg px-2 py-1 text-[12.5px] text-foreground outline-none focus:border-[#A7773F]";

// Settings for alerts in the iPhone/Android app (scheduled on the phone).
export default function AppNotifications() {
  const [perm, setPerm] = useState(null);
  const [p, setP] = useState(getPrefs());
  const [count, setCount] = useState(null);

  useEffect(() => { permission().then(setPerm); }, []);
  const update = (patch) => {
    const next = { ...p, ...patch };
    setP(next); setPrefs(next);
    rescheduleAll().then(setCount);
  };
  const turnOn = async () => {
    setPerm("asking");
    const r = await askPermission();
    setPerm(r);
    if (r === "granted") rescheduleAll().then(setCount);
  };

  return (
    <section id="notifications" className="bg-card border border-border rounded-2xl p-5">
      <h2 className="font-heading text-lg text-foreground">Notifications</h2>
      {perm === null || perm === "asking" ? (
        <div className="py-3"><Loader2 className="w-4 h-4 animate-spin text-[#A7773F]" /></div>
      ) : perm === "granted" ? (
        <>
          <p className="flex items-center gap-2 text-[12.5px] text-[#5E6A3B] mt-2 mb-1"><BellRing className="w-4 h-4" />On for this phone{count != null ? ` · ${count} coming up` : ""}</p>
          {ROWS.map(([k, title, sub]) => (
            <div key={k} className="flex items-center gap-3 py-2.5 border-t border-[#EFE8DC]">
              <span className="flex-1 min-w-0">
                <span className="block text-[13.5px] text-foreground">{title}</span>
                <span className="block text-[11.5px] text-muted-foreground">{sub}</span>
              </span>
              {k === "summary" && p.summary && <input type="time" value={p.summary_time} onChange={(e) => e.target.value && update({ summary_time: e.target.value })} className={TIME} aria-label="Summary time" />}
              <Toggle on={!!p[k]} onClick={() => update({ [k]: !p[k] })} label={title} />
            </div>
          ))}
          <div className="flex items-center gap-3 py-2.5 border-t border-[#EFE8DC] flex-wrap">
            <span className="flex-1 min-w-0">
              <span className="block text-[13.5px] text-foreground">Quiet hours</span>
              <span className="block text-[11.5px] text-muted-foreground">Alerts wait until it's over</span>
            </span>
            {p.quiet && (
              <span className="flex items-center gap-1 text-[12px] text-muted-foreground">
                <input type="time" value={p.quiet_from} onChange={(e) => e.target.value && update({ quiet_from: e.target.value })} className={TIME} aria-label="Quiet from" />
                –
                <input type="time" value={p.quiet_to} onChange={(e) => e.target.value && update({ quiet_to: e.target.value })} className={TIME} aria-label="Quiet until" />
              </span>
            )}
            <Toggle on={!!p.quiet} onClick={() => update({ quiet: !p.quiet })} label="Quiet hours" />
          </div>
          <p className="text-[11.5px] text-muted-foreground mt-2">If the morning summary is on, bills, untimed tasks and upkeep are in it instead of separate alerts.</p>
        </>
      ) : perm === "denied" ? (
        <p className="text-[13px] text-[#5A4630] bg-[#F3E8D6] rounded-xl px-3 py-2.5 mt-3">Notifications are off for Guía. To allow them, open your phone's Settings → Notifications → Guía and turn on Allow Notifications, then come back here.</p>
      ) : perm === "unsupported" ? (
        <div className="bg-[#F3E8D6] rounded-xl px-3 py-2.5 mt-3 text-[13px] text-[#5A4630] flex gap-2">
          <Info className="w-[17px] h-[17px] text-[#A7773F] flex-shrink-0 mt-px" />
          <span>This version of the app can't show alerts yet. An app update adds them.</span>
        </div>
      ) : (
        <>
          <p className="text-[13px] text-muted-foreground mt-1 leading-[1.5]">Get alerts for what's due: events, tasks, routines, bills and upkeep, plus a morning summary.</p>
          <button type="button" onClick={turnOn} className="mt-3 w-full h-11 rounded-full bg-[#2E2A27] text-[#F7F3EC] text-[13.5px]">Turn on notifications</button>
          <p className="text-[12px] text-muted-foreground mt-2 text-center">Your phone will ask to allow them. Tap Allow.</p>
        </>
      )}
    </section>
  );
}

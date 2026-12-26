import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { X, Users, MousePointerClick, ListChecks, Sparkles, MapPin, Target, Wallet, Plane, Home, Bell, Camera, Mic, CalendarDays , PenLine, BookOpen, HeartPulse, Star } from "lucide-react";
import { RELEASES } from "@/lib/whatsNew";

const ICONS = { pen: PenLine, book: BookOpen, users: Users, pointer: MousePointerClick, list: ListChecks, place: MapPin, goal: Target, money: Wallet, trip: Plane, home: Home, bell: Bell, camera: Camera, sparkles: Mic, calendar: CalendarDays, heart: HeartPulse, star: Star };

// The "What's new" list. One release (from the welcome card or Home), or the
// last few (from Settings). onLeave runs before a link navigates away, so the
// welcome screen can close first.
export default function WhatsNewSheet({ releases = RELEASES.slice(0, 1), onClose, onLeave }) {
  const nav = useNavigate();
  const [shown, setShown] = useState(false);
  useEffect(() => { requestAnimationFrame(() => setShown(true)); }, []);
  const close = () => { setShown(false); setTimeout(onClose, 220); };
  const go = (to) => { onLeave?.(); close(); setTimeout(() => nav(to), 230); };

  return createPortal(
    <div className={`fixed inset-0 z-[101] flex items-end sm:items-center justify-center transition-opacity duration-200 ${shown ? "opacity-100" : "opacity-0"}`}>
      <div className="absolute inset-0 bg-[#3A352F]/40" onClick={close} />
      <div className={`relative w-full sm:max-w-md bg-[#FAF9F6] text-[#3A352F] rounded-t-3xl sm:rounded-3xl px-5 pt-4 max-h-[85vh] overflow-y-auto transition-transform duration-200 ${shown ? "translate-y-0" : "translate-y-6"}`} style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 20px)" }}>
        <div className="w-10 h-1 rounded-full bg-[#D9D0C3] mx-auto mb-3" />
        <div className="flex items-start justify-between">
          <p className="font-heading text-[23px]">What's new</p>
          <button type="button" onClick={close} aria-label="Close" className="p-1 text-[#8A8076]"><X className="w-5 h-5" /></button>
        </div>
        {releases.map((r) => (
          <div key={r.id} className="mt-2">
            <p className="text-[10.5px] tracking-[0.14em] uppercase font-semibold text-[#A7773F]">New in Guía · {r.date}</p>
            {r.items.map((it) => {
              const Icon = ICONS[it.icon] || Sparkles;
              return (
                <div key={it.title} className="flex gap-3 py-3 border-b border-[#E4DCCF] last:border-b-0">
                  <span className="w-9 h-9 rounded-full bg-[#EFE8DC] flex items-center justify-center flex-shrink-0"><Icon className="w-[18px] h-[18px] text-[#A7773F]" strokeWidth={1.7} /></span>
                  <div className="min-w-0">
                    <p className="text-[14.5px]">{it.title}</p>
                    <p className="text-[13px] text-[#6B625A] leading-[1.5] mt-0.5">{it.body}</p>
                    {it.link && <button type="button" onClick={() => go(it.link.to)} className="text-[13px] text-[#8A5F2F] mt-1">{it.link.label} ›</button>}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
        <div className="flex justify-end mt-3"><button type="button" onClick={close} className="h-10 px-6 rounded-full bg-[#3A352F] text-[#FAF9F6] text-[13.5px]">Got it</button></div>
      </div>
    </div>,
    document.body
  );
}

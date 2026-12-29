import { useEffect, useRef, useState } from "react";
import FeelFace from "@/components/routines/FeelFace";
import { FEEL_LEVELS, feelName } from "@/lib/feel";
import { motion } from "framer-motion";
import { Mic, Plus, Target, Plane, Sun, CloudSun, Cloud, CloudFog, CloudDrizzle, CloudRain, Snowflake, CloudLightning, Moon } from "lucide-react";
import { getWeather, describeWx, hourLabel } from "@/lib/welcome";

const WX_ICON = { sun: Sun, sunCloud: CloudSun, cloud: Cloud, fog: CloudFog, drizzle: CloudDrizzle, rain: CloudRain, snow: Snowflake, storm: CloudLightning };
const WET = ["rain", "drizzle", "storm", "snow"];

// Small weather pill at the end of the status line. Hidden until a city is set.
function WeatherPill({ place }) {
  const [wx, setWx] = useState(null);
  useEffect(() => {
    let alive = true;
    if (place) getWeather(place).then((w) => { if (alive) setWx(w); }).catch(() => {});
    else setWx(null);
    return () => { alive = false; };
  }, [place?.lat, place?.lon]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!wx || Number.isNaN(wx.temp)) return null;
  const w = describeWx(wx.code);
  const Icon = !wx.isDay && w.icon === "sun" ? Moon : WX_ICON[w.icon] || Sun;
  const rainSoon = wx.rainFrom != null && wx.rainFrom > new Date().getHours();
  const wet = rainSoon || WET.includes(w.icon);
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-[1px] rounded-full flex-shrink-0 ${wet ? "bg-[#A77C8118] text-[#8F5F65]" : "bg-[#A7773F14] text-[#8A5F2F]"}`}>
      <Icon className="w-3.5 h-3.5" strokeWidth={1.6} />
      {wx.temp}°{rainSoon ? ` · rain at ${hourLabel(wx.rainFrom)}` : ""}
    </span>
  );
}

// Stays pinned under the header while Home scrolls, and gets more compact once pinned.
export default function Greeting({ dateStr, greeting, firstName, status, place, onCapture, phrase, phraseYear, phrasePhoto, feelLevel, onFeel }) {
  const sentinel = useRef(null);
  const [stuck, setStuck] = useState(false);

  // Shrink after a real scroll, grow back only near the top. The gap between the two
  // keeps it from flipping back and forth during the iPhone bounce at the top,
  // which made Home shake (the header changing size moves everything under it).
  useEffect(() => {
    const el = sentinel.current;
    const root = el?.closest("main");
    const target = root || window;
    const top = () => (root ? root.scrollTop : window.scrollY);
    let raf = 0;
    const on = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const y = top();
        setStuck((s) => (s ? y > 8 : y > 48));
      });
    };
    on();
    target.addEventListener("scroll", on, { passive: true });
    return () => { target.removeEventListener("scroll", on); if (raf) cancelAnimationFrame(raf); };
  }, []);

  return (
    <>
      <div ref={sentinel} aria-hidden="true" className="h-px -mb-px" />
      <div
        className={`sticky top-0 z-[25] bg-background -mx-6 px-6 md:-mx-10 md:px-10 lg:-mx-12 lg:px-12 transition-[padding] duration-200 ${stuck ? "py-2 border-b border-border/50" : "py-0 border-b border-transparent"}`}
      >
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
          className="flex items-center gap-3"
        >
          <div className="flex-1 min-w-0">
          <p className={`font-body text-muted-foreground text-[10px] tracking-[0.22em] uppercase ${stuck ? "mb-0.5" : "mb-2"}`}>{dateStr}</p>
          <h1 className={`font-heading text-foreground font-semibold leading-tight truncate transition-[font-size] duration-200 ${stuck ? "text-[1.1rem]" : "text-[1.5rem] sm:text-[1.75rem]"}`}>
            {greeting}, {firstName}.
          </h1>
          {/* The phrase for the year, like a subtitle. Hidden while pinned and compact. */}
          {phrase && !stuck && (
            <p className="font-heading italic text-[17px] text-[#8F7E74] leading-tight mt-0.5 truncate flex items-center gap-1.5">
              {phrasePhoto && <img src={phrasePhoto} alt="" className="w-5 h-5 rounded-full object-cover flex-shrink-0" />}
              {phrase}{phraseYear && <span className="font-body not-italic text-[10.5px] tracking-[0.16em] ml-1.5">· {phraseYear}</span>}
            </p>
          )}
          {status || place ? (
            <p className={`font-body text-[13px] text-muted-foreground/90 font-normal leading-snug flex items-center gap-1.5 min-w-0 ${stuck ? "mt-0.5" : "mt-2"}`}>
              {status ? <>
                {status.startsWith("✈") ? <Plane className="w-3.5 h-3.5 flex-shrink-0 text-[#A7773F]" strokeWidth={1.5} /> : <Target className="w-3.5 h-3.5 flex-shrink-0 text-[#A7773F]" strokeWidth={1.5} />}
                <span className="truncate min-w-0">{status.replace(/^[^\p{L}\p{N}]+/u, "")}</span>
              </> : null}
              <WeatherPill place={place} />
              {feelLevel && onFeel && <button type="button" onClick={() => onFeel(feelLevel, true)} aria-label={`Today: ${feelName(feelLevel)}`} className="flex items-center gap-1 rounded-full bg-card border border-border/60 pl-1 pr-2 py-0.5 text-[11.5px] text-muted-foreground flex-shrink-0"><FeelFace v={feelLevel} size={16} />{feelName(feelLevel)}</button>}
            </p>
          ) : null}
          </div>
          {onCapture && (
            <div className="flex items-center gap-1.5 flex-shrink-0" data-tour="home-capture">
              <button type="button" onClick={() => onCapture("type")} aria-label="Quick add by typing"
                className={`rounded-full border border-border bg-card text-[#A7773F] flex items-center justify-center transition-all ${stuck ? "w-8 h-8" : "w-10 h-10"}`}><Plus className="w-[18px] h-[18px]" strokeWidth={1.8} /></button>
              <button type="button" onClick={() => onCapture("voice")} aria-label="Quick add by voice"
                className={`rounded-full bg-[#3A352F] text-white flex items-center justify-center transition-all ${stuck ? "w-8 h-8" : "w-10 h-10"}`}><Mic className="w-[18px] h-[18px]" strokeWidth={1.8} /></button>
            </div>
          )}
        </motion.div>
        {/* Didn't check in on the welcome screen: a quiet row here instead. */}
        {onFeel && feelLevel === null && !stuck && (
          <div className="flex items-center gap-1.5 mt-3 mb-1">
            <span className="flex-1 text-[12.5px] text-muted-foreground">How are you feeling?</span>
            {FEEL_LEVELS.map((l) => (
              <button key={l.v} type="button" onClick={() => onFeel(l.v)} aria-label={l.name} className="w-9 h-9 rounded-full border border-border bg-card flex items-center justify-center"><FeelFace v={l.v} size={22} /></button>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

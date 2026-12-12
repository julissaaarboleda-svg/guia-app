import { useEffect, useRef, useState } from "react";

// Julissa's own videos behind the top of the daily welcome. Wide clips show as
// a photo across the top (centered on the best part); tall clips use their tall
// version on phones. The bottom fades into the welcome's background.
// To add a clip: put its -wide (and -tall, if filmed upright) files in
// public/welcome, list it below with its place, and add it to a pool.
// Captions: name is the spot (if there is one), place is always "City, State, Country".
const V = 4;
const CLIPS = {
  "morning-1": { pos: "45% 50%", name: "Sugarloaf Mountain", place: "Rio de Janeiro, RJ, Brazil" },
  "morning-2": { pos: "40% 50%", name: "Sugarloaf Mountain", place: "Rio de Janeiro, RJ, Brazil" },
  "morning-3": { tall: true, pos: "50% 62%", tone: "contrast(1.12) saturate(1.15) brightness(0.92)" }, // misty lake (Pexels): toned down so the haze isn't white
  "afternoon-2": { tall: true, pos: "40% 60%" }, // willow in the park (Pexels)
  evening: { pos: "55% 50%", name: "The Acropolis", place: "Athens, Attica, Greece" }, // at sunset
  "evening-2": { tall: true, pos: "50% 50%", name: "The Acropolis", place: "Athens, Attica, Greece" }, // Julissa walking
  night: { tall: true, place: "New York City, NY, USA" }, // the skyline at night
  "night-2": { tall: true, pos: "50% 45%", place: "Houston, TX, USA" }, // driving toward downtown
  "rain-day": { tall: true }, // rain on leaves (Pexels)
  "rain-day-3": { tall: true, name: "Chapultepec Castle", place: "Mexico City, CDMX, Mexico" }, // the castle gardens in the rain, Julissa's clip
  "rain-night": { tall: true, pos: "50% 55%" }, // wet street at night (Pexels)
};
// Each moment rotates through its pool, a different clip each day.
const POOLS = {
  morning: ["morning-1", "morning-3", "morning-2"],
  afternoon: ["afternoon-2"],
  evening: ["evening-2", "evening"],
  night: ["night-2", "night"],
  rainDay: ["rain-day-3", "rain-day"],
  rainNight: ["rain-night"],
};
const dayNum = () => { const d = new Date(); return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / 864e5); };
const pick = (pool) => POOLS[pool][dayNum() % POOLS[pool].length];

export function pickClip({ night, part, mood, birthday, nowH, sunset }) {
  if (birthday || mood === "snow") return null;
  // The sunset pool until about 45 minutes after sunset (7 PM if unknown), then night.
  const dusk = night && nowH >= 12 && nowH < (sunset != null ? sunset + 0.75 : 19);
  if (mood === "rain" || mood === "storm") return pick(night && !dusk ? "rainNight" : "rainDay");
  if (night) return pick(dusk ? "evening" : "night");
  if (part === "morning") return pick("morning");
  if (part === "afternoon") return pick("afternoon");
  return pick("evening");
}

export default function WelcomeVideo({ clip, bg, height }) {
  const ref = useRef(null);
  const [still, setStill] = useState(() => {
    try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; }
  });
  const c = CLIPS[clip];
  const narrow = typeof window !== "undefined" && window.innerWidth < 700;
  const file = `/welcome/${clip}-${c?.tall && narrow ? "tall" : "wide"}`;
  useEffect(() => {
    const v = ref.current;
    if (!v || still) return;
    const p = v.play();
    // Low Power Mode and some browsers won't autoplay: keep the still frame.
    if (p && p.catch) p.catch(() => setStill(true));
  }, [clip, still]);
  // iPhone blends the page color into the top of the screen (a soft fog over
  // the video). While a video shows, the page behind it and the status bar are
  // painted dark so nothing pale sits on top of the clip.
  useEffect(() => {
    if (!c) return;
    const tone = bg === "#F7F3EC" ? "#2E2A27" : bg;
    const html = document.documentElement, body = document.body;
    const meta = document.querySelector('meta[name="theme-color"]');
    const prev = { h: html.style.backgroundColor, b: body.style.backgroundColor, m: meta?.getAttribute("content") };
    html.style.backgroundColor = tone; body.style.backgroundColor = tone; meta?.setAttribute("content", tone);
    return () => { html.style.backgroundColor = prev.h; body.style.backgroundColor = prev.b; if (meta && prev.m) meta.setAttribute("content", prev.m); };
  }, [c, bg]);
  if (!c) return null;
  // A tall clip shown wide was already cropped when it was made, so it stays centered.
  // On a wide screen the video is cropped top and bottom, and the bottom is under
  // the fade, so the framing leans toward the top: sky, skylines and faces.
  const x = (c.pos || "50% 50%").split(" ")[0];
  const style = { objectPosition: narrow ? c.pos || "50% 50%" : `${c.tall ? "50%" : x} 30%`, ...(c.tone ? { filter: c.tone } : {}) };
  return (
    <div className={`absolute inset-x-0 top-0 overflow-hidden pointer-events-none ${height ? "" : "h-[56vh] min-h-[300px] max-h-[620px]"}`} style={height ? { height } : undefined} aria-hidden="true">
      {still ? (
        <img src={`${file}.jpg?v=${V}`} alt="" className="absolute inset-0 w-full h-full object-cover" style={style} />
      ) : (
        <video ref={ref} src={`${file}.mp4?v=${V}`} poster={`${file}.jpg?v=${V}`} autoPlay muted loop playsInline preload="auto"
          onError={() => setStill(true)} className="absolute inset-0 w-full h-full object-cover" style={style} />
      )}
      <div className="absolute inset-0" style={{ background: `linear-gradient(180deg, ${bg}00 0%, ${bg}00 58%, ${bg}59 76%, ${bg}D9 90%, ${bg} 100%)` }} />
      {c.place && (
        <span className="absolute right-4 text-right text-white/90 leading-tight" style={{ top: "calc(env(safe-area-inset-top) + 64px)", textShadow: "0 1px 8px rgba(0,0,0,.45)" }}>
          {c.name && <span className="block font-heading italic text-[13px]">{c.name}</span>}
          <span className={`block ${c.name ? "text-[10.5px] tracking-wide mt-0.5 text-white/85" : "font-heading italic text-[13px]"}`}>{c.place}</span>
        </span>
      )}
    </div>
  );
}

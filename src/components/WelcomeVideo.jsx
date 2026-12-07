import { useEffect, useRef, useState } from "react";

// Julissa's own videos behind the top of the daily welcome. Wide clips show as
// a photo across the top (centered on the best part); tall clips use their tall
// version on phones. The bottom fades into the welcome's background.
// To swap a clip: replace the file in public/welcome and bump V.
const V = 3;
const CLIPS = {
  "morning-1": { pos: "45% 50%" },
  "morning-2": { pos: "40% 50%" },
  "morning-3": { tall: true, pos: "50% 62%" }, // misty lake (Pexels, free to use)
  "afternoon-2": { tall: true, pos: "40% 60%" }, // willow in the park (Pexels)
  "evening-2": { tall: true, pos: "50% 50%" }, // Julissa walking at the Acropolis at sunset
  night: { tall: true },
  "rain-day": { tall: true }, // rain on leaves (Pexels)
  "rain-day-2": { tall: true, pos: "50% 58%" }, // Julissa at the castle on a gray day
  "rain-night": { tall: true, pos: "50% 55%" }, // wet street at night (Pexels)
};

export function pickClip({ night, part, mood, birthday, nowH, sunset }) {
  if (birthday || mood === "snow") return null;
  // The sunset clip until about 45 minutes after sunset (7 PM if unknown), then the city at night.
  const dusk = night && nowH >= 12 && nowH < (sunset != null ? sunset + 0.75 : 19);
  if (mood === "rain" || mood === "storm") return night && !dusk ? "rain-night" : new Date().getDate() % 2 ? "rain-day" : "rain-day-2";
  if (night) return dusk ? "evening-2" : "night";
  if (part === "morning") return ["morning-1", "morning-2", "morning-3"][new Date().getDate() % 3];
  if (part === "afternoon") return "afternoon-2";
  return "evening-2";
}

export default function WelcomeVideo({ clip, bg }) {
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
  if (!c) return null;
  // A tall clip shown wide was already cropped when it was made, so it stays centered.
  const style = { objectPosition: c.tall && !narrow ? "50% 50%" : c.pos || "50% 50%" };
  return (
    <div className="absolute inset-x-0 top-0 h-[56vh] min-h-[300px] max-h-[560px] overflow-hidden pointer-events-none" aria-hidden="true">
      {still ? (
        <img src={`${file}.jpg?v=${V}`} alt="" className="absolute inset-0 w-full h-full object-cover" style={style} />
      ) : (
        <video ref={ref} src={`${file}.mp4?v=${V}`} poster={`${file}.jpg?v=${V}`} autoPlay muted loop playsInline preload="auto"
          onError={() => setStill(true)} className="absolute inset-0 w-full h-full object-cover" style={style} />
      )}
      <div className="absolute inset-0" style={{ background: `linear-gradient(180deg, ${bg}00 0%, ${bg}1A 45%, ${bg}D9 78%, ${bg} 100%)` }} />
    </div>
  );
}

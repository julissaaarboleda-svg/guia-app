import { useMemo } from "react";

// Full-screen weather on the welcome: rain sliding down the glass, falling
// snow, heat shimmer, blowing leaves, or a storm's soft flash. Sits behind the
// cards and never takes taps. Nothing moves when "Reduce motion" is on.
const r = (a, b, seed) => a + ((Math.sin(seed * 9301 + 49297) + 1) / 2) * (b - a);

export default function WeatherFX({ mood, night = false, plane = false }) {
  const items = useMemo(() => {
    if (mood === "rain" || mood === "storm") return Array.from({ length: mood === "storm" ? 16 : 22 }, (_, i) => ({ l: r(2, 98, i), h: r(8, 17, i + 50), d: r(mood === "storm" ? 1.6 : 2.2, mood === "storm" ? 2.8 : 4.5, i + 90), dl: r(0, 4, i + 130) }));
    if (mood === "snow") return Array.from({ length: 26 }, (_, i) => ({ l: r(0, 96, i), z: r(3, 7, i + 40), d: r(6, 11, i + 80), dl: r(0, 10, i + 120) }));
    if (mood === "wind") return Array.from({ length: 8 }, (_, i) => ({ t: r(8, 85, i), d: r(4, 7, i + 30), dl: r(0, 6, i + 60), c: ["#7D8A53", "#A7773F", "#A77C81"][i % 3] }));
    if (mood === "heat") return [0, 1, 2, 3, 4];
    if (mood === "confetti") return Array.from({ length: 28 }, (_, i) => ({ l: r(0, 97, i), d: r(4, 8, i + 20), dl: r(0, 7, i + 70), c: ["#A7773F", "#7D8A53", "#A77C81", "#E6C79A"][i % 4] }));
    return [];
  }, [mood]);
  if (!mood && !plane) return null;
  const dropBg = night ? "rgba(159,176,208,.16)" : "rgba(125,138,83,.16)";
  const dropBd = night ? "rgba(247,243,236,.16)" : "rgba(46,42,39,.13)";
  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden z-0" aria-hidden="true">
      <style>{`
        @keyframes wfxSlide{0%{transform:translateY(-30px)}100%{transform:translateY(110vh)}}
        @keyframes wfxSnow{0%{transform:translate(0,-10px)}50%{transform:translate(14px,50vh)}100%{transform:translate(-6px,110vh)}}
        @keyframes wfxBlow{0%{transform:translate(0,0) rotate(0)}50%{transform:translate(55vw,6vh) rotate(220deg)}100%{transform:translate(115vw,-2vh) rotate(480deg)}}
        @keyframes wfxShim{0%,100%{transform:translateX(-8px) scaleX(.9);opacity:.15}50%{transform:translateX(8px) scaleX(1.05);opacity:.6}}
        @keyframes wfxFlash{0%,86%,100%{opacity:0}88%{opacity:.55}91%{opacity:0}93%{opacity:.3}}
        @keyframes wfxConf{0%{transform:translate(0,-16px) rotate(0)}50%{transform:translate(22px,50vh) rotate(180deg)}100%{transform:translate(-10px,110vh) rotate(380deg)}}
        @keyframes wfxPlane{0%{transform:translate(-50px,30px) rotate(-8deg);opacity:0}8%{opacity:1}92%{opacity:1}100%{transform:translate(calc(100vw + 50px),-30px) rotate(-8deg);opacity:0}}
        @media (prefers-reduced-motion: reduce){.wfx *{animation:none !important}.wfx-move{display:none}}
      `}</style>
      <div className="wfx absolute inset-0">
        {mood === "storm" && <div className="absolute inset-0" style={{ background: night ? "#E6C79A" : "#FFF6E3", opacity: 0, animation: "wfxFlash 5s linear infinite" }} />}
        {(mood === "rain" || mood === "storm") && items.map((d, i) => (
          <span key={i} className="wfx-move absolute top-0" style={{ left: `${d.l}%`, width: 6, height: d.h, borderRadius: "50% 50% 45% 45%", background: dropBg, border: `1px solid ${dropBd}`, animation: `wfxSlide ${d.d}s linear infinite`, animationDelay: `-${d.dl}s` }} />
        ))}
        {mood === "snow" && items.map((f, i) => (
          <span key={i} className="wfx-move absolute -top-2.5 rounded-full" style={{ left: `${f.l}%`, width: f.z, height: f.z, background: "#fff", border: "1px solid rgba(46,42,39,.16)", animation: `wfxSnow ${f.d}s linear infinite`, animationDelay: `-${f.dl}s` }} />
        ))}
        {mood === "wind" && items.map((f, i) => (
          <span key={i} className="wfx-move absolute -left-8" style={{ top: `${f.t}%`, animation: `wfxBlow ${f.d}s linear infinite`, animationDelay: `-${f.dl}s` }}>
            <svg width="16" height="10" viewBox="0 0 16 10"><path d="M1 5 Q8 -3 15 5 Q8 13 1 5z" fill={f.c} opacity=".75" /></svg>
          </span>
        ))}
        {mood === "confetti" && items.map((f, i) => (
          <span key={i} className="wfx-move absolute -top-3 rounded-[2px]" style={{ left: `${f.l}%`, width: 6, height: 9, background: f.c, animation: `wfxConf ${f.d}s linear infinite`, animationDelay: `-${f.dl}s` }} />
        ))}
        {plane && (
          <span className="wfx-move absolute left-0" style={{ top: "calc(env(safe-area-inset-top) + 56px)", animation: "wfxPlane 7s ease-in-out infinite" }}>
            <svg width="34" height="20" viewBox="0 0 34 20"><path d="M2 12 L30 6 Q34 5 32 9 L8 15z M14 9 L10 2 L13 2 L20 8z M14 13 L12 19 L15 19 L19 12z" fill={night ? "#E6C79A" : "#A7773F"} /></svg>
          </span>
        )}
        {mood === "heat" && (
          <div className="absolute left-0 right-0" style={{ top: "calc(env(safe-area-inset-top) + 120px)" }}>
            {items.map((i) => <span key={i} className="absolute left-12 right-12 h-[2px] rounded" style={{ top: i * 10, background: "rgba(167,119,63,.25)", animation: "wfxShim 2.4s ease-in-out infinite", animationDelay: `${i * 0.35}s` }} />)}
          </div>
        )}
      </div>
    </div>
  );
}

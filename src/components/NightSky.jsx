// The welcome screen's night sky: tonight's real moon phase with soft rings
// of light, twinkling stars, an occasional shooting star, and the weather on
// top (clouds, rain, snow, fog or lightning). Still when "Reduce motion" is on.
export const NIGHT = { sky: "#1E2235", top: "#1A1D2E", hill: "#262A40", gold: "#E6C79A", text: "#F7F3EC", soft: "#D9D2C6", muted: "#A9A2B8", faint: "#8F89A3", mauve: "#D8B3B7" };

// 0 = new moon, 0.5 = full. Based on a known new moon and the 29.53-day cycle.
export function moonPhase(d = new Date()) {
  const ref = Date.UTC(2000, 0, 6, 18, 14);
  const p = (((d.getTime() - ref) / 86400000) % 29.530588853 + 29.530588853) % 29.530588853 / 29.530588853;
  const names = ["new moon", "waxing crescent", "first quarter moon", "waxing gibbous", "full moon", "waning gibbous", "last quarter moon", "waning crescent"];
  return { p, name: names[Math.round(p * 8) % 8] };
}

const STARS = [[30, 22, 1.6, 0], [70, 64, 1.1, 1.2], [104, 30, 2, 0.6], [214, 16, 1.2, 2.1], [246, 52, 2, 0.3], [282, 28, 1.1, 1.7], [184, 10, 1.1, 2.6], [18, 86, 1.1, 0.9], [298, 92, 1.6, 2.3], [132, 96, 1, 1.4], [262, 100, 1.2, 0.2]];

export default function NightSky({ kind = "sun" }) {
  const { p } = moonPhase();
  const cx = 160, cy = 58, r = 24;
  // Shadow disc slides across the moon: covered at new, clear at full.
  const dx = p <= 0.5 ? -(p / 0.5) * 2 * r : 2 * r * (1 - (p - 0.5) / 0.5);
  const newish = Math.abs(dx) < 4;
  const cloudy = ["cloud", "rain", "drizzle", "storm", "snow", "fog"].includes(kind);
  const N = NIGHT;
  return (
    <svg viewBox="0 0 320 130" width="100%" height="130" aria-hidden="true" style={{ overflow: "visible" }}>
      <style>{`
        @keyframes nsTw{0%,100%{opacity:.25}50%{opacity:1}}
        @keyframes nsShoot{0%{opacity:0;transform:translate(0,0)}3%{opacity:.9}12%{opacity:0;transform:translate(230px,-70px)}100%{opacity:0}}
        @keyframes nsRise{from{transform:translateY(18px);opacity:0}to{transform:none;opacity:1}}
        @keyframes nsGlow{0%,100%{opacity:.5}50%{opacity:1}}
        @keyframes nsDrift{0%,100%{transform:translateX(-10px)}50%{transform:translateX(12px)}}
        @keyframes nsFall{0%{transform:translateY(-4px);opacity:0}20%{opacity:.9}80%{opacity:.9}100%{transform:translateY(26px);opacity:0}}
        @keyframes nsFlake{0%{transform:translate(0,-4px);opacity:0}20%{opacity:1}100%{transform:translate(6px,28px);opacity:0}}
        @keyframes nsFlash{0%,88%,100%{opacity:0}90%{opacity:.35}93%{opacity:0}95%{opacity:.22}}
        .ns-tw{animation:nsTw 3.2s ease-in-out infinite}.ns-shoot{animation:nsShoot 7s ease-in 1.5s infinite;opacity:0}
        .ns-rise{animation:nsRise 1.1s cubic-bezier(.16,1,.3,1) both}.ns-glow{animation:nsGlow 5s ease-in-out infinite}
        .ns-drift{animation:nsDrift 10s ease-in-out infinite}.ns-fall{animation:nsFall 1.3s linear infinite}.ns-flake{animation:nsFlake 3.2s linear infinite}.ns-flash{animation:nsFlash 5s linear infinite}
        @media (prefers-reduced-motion: reduce){.ns-tw,.ns-shoot,.ns-rise,.ns-glow,.ns-drift,.ns-fall,.ns-flake,.ns-flash{animation:none}.ns-shoot{display:none}}
      `}</style>
      <defs><clipPath id="ns-moon"><circle cx={cx} cy={cy} r={r} /></clipPath></defs>
      {kind === "storm" && <rect className="ns-flash" x="-40" y="-60" width="400" height="190" fill={N.gold} />}
      {STARS.map(([x, y, s, d], i) => (
        <circle key={i} className="ns-tw" style={{ animationDelay: `${d}s` }} cx={x} cy={y} r={s} fill={i % 4 === 1 ? N.gold : i % 5 === 3 ? N.mauve : N.text} opacity={cloudy ? 0.5 : 1} />
      ))}
      {!cloudy && <line className="ns-shoot" x1="20" y1="40" x2="62" y2="28" stroke={N.text} strokeWidth="1.4" strokeLinecap="round" />}
      <g className="ns-rise">
        <circle className="ns-glow" cx={cx} cy={cy} r={r + 16} fill="none" stroke={N.gold} strokeOpacity=".16" />
        <circle className="ns-glow" style={{ animationDelay: "1.2s" }} cx={cx} cy={cy} r={r + 32} fill="none" stroke={N.gold} strokeOpacity=".08" />
        {newish ? (
          <circle cx={cx} cy={cy} r={r} fill="none" stroke={N.gold} strokeOpacity=".45" strokeWidth="1.2" />
        ) : (
          <g clipPath="url(#ns-moon)">
            <circle cx={cx} cy={cy} r={r} fill={N.gold} />
            <circle cx={cx + dx} cy={cy} r={r} fill={N.sky} />
          </g>
        )}
      </g>
      {cloudy && kind !== "fog" && [[140, 66, 1.1, ""], [205, 76, 0.85, "6s"]].map(([x, y, s, d], i) => (
        <g key={i} className="ns-drift" style={{ animationDelay: d }}>
          <g transform={`translate(${x} ${y}) scale(${s})`}>
            <path d="M-34 10 a14 14 0 0 1 6-26 a20 20 0 0 1 38-6 a15 15 0 0 1 22 16 a11 11 0 0 1-2 16z" fill="#2C3150" stroke={N.text} strokeOpacity=".18" strokeWidth="1.2" />
          </g>
        </g>
      ))}
      {(kind === "rain" || kind === "drizzle" || kind === "storm") && Array.from({ length: kind === "drizzle" ? 5 : 9 }, (_, i) => {
        const x = 118 + (114 * i) / (kind === "drizzle" ? 4 : 8);
        return <line key={i} className="ns-fall" style={{ animationDelay: `${(i * 0.23) % 1.3}s` }} x1={x} y1="84" x2={x - 3} y2="92" stroke="#9FB0D0" strokeWidth="2" strokeLinecap="round" />;
      })}
      {kind === "snow" && Array.from({ length: 8 }, (_, i) => <circle key={i} className="ns-flake" style={{ animationDelay: `${(i * 0.5) % 3.2}s` }} cx={118 + 16 * i} cy="84" r="2.3" fill={N.text} />)}
      {kind === "fog" && [74, 88, 102].map((y, i) => <line key={y} className="ns-drift" style={{ animationDelay: `${i}s` }} x1={70 + i * 10} y1={y} x2={250 - i * 10} y2={y} stroke={N.text} strokeOpacity=".22" strokeWidth="3" strokeLinecap="round" />)}
      <path d="M-600 122 Q -200 112 -40 120 Q 60 112 160 118 T 360 114 Q 520 108 920 120 L 920 140 L -600 140 Z" fill={N.hill} />
    </svg>
  );
}

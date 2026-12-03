import { useEffect, useState } from "react";

// Afternoon sky: a dotted path from sunrise to sunset, the sun gliding up to
// where it really is right now, and a solid trail for the part of the day
// already traveled. Rays turn slowly. Still when "Reduce motion" is on.
const L = "#A7773F", INK = "#2E2A27", R = 90, CX = 160, CY = 122;
const pt = (f) => { const a = Math.PI * (1 - f); return [CX + R * Math.cos(a), CY - R * Math.sin(a)]; };
const short = (h) => { const H = Math.floor(h), M = Math.round((h - H) * 60) % 60; return `${((H + 11) % 12) + 1}:${String(M).padStart(2, "0")}`; };

export default function SunArc({ rise, set }) {
  const now = new Date().getHours() + new Date().getMinutes() / 60;
  const target = Math.min(1, Math.max(0, (now - rise) / (set - rise)));
  const still = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const [f, setF] = useState(still ? target : 0);
  useEffect(() => {
    if (still) return;
    let raf; const t0 = performance.now();
    const step = (n) => { const k = Math.min(1, (n - t0 - 300) / 2600); if (k > 0) setF(target * (1 - Math.pow(1 - k, 3))); if (k < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, still]);
  const [x, y] = pt(f);
  return (
    <svg viewBox="0 0 320 132" width="100%" height="132" aria-hidden="true">
      <style>{`@keyframes saSpin{to{transform:rotate(360deg)}}.sa-rays{animation:saSpin 18s linear infinite;transform-box:fill-box;transform-origin:center}@media (prefers-reduced-motion: reduce){.sa-rays{animation:none}}`}</style>
      <path d={`M${CX - R} ${CY} A${R} ${R} 0 0 1 ${CX + R} ${CY}`} fill="none" stroke={L} strokeOpacity=".35" strokeDasharray="2 6" strokeLinecap="round" strokeWidth="2" />
      {f > 0.005 && <path d={`M${CX - R} ${CY} A${R} ${R} 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)}`} fill="none" stroke={L} strokeOpacity=".7" strokeLinecap="round" strokeWidth="2" />}
      <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
        <g className="sa-rays">
          <g stroke={L} strokeWidth="2.5" strokeLinecap="round" opacity=".7">
            {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => { const rad = (a * Math.PI) / 180; return <line key={a} x1={Math.cos(rad) * 27} y1={Math.sin(rad) * 27} x2={Math.cos(rad) * 35} y2={Math.sin(rad) * 35} />; })}
          </g>
        </g>
        <circle r="20" fill={L} opacity=".92" />
      </g>
      <text x={CX - R - 8} y={CY + 6} fontSize="9" fill="#9A9088" textAnchor="end" fontFamily="Inter, sans-serif">{short(rise)}</text>
      <text x={CX + R + 8} y={CY + 6} fontSize="9" fill="#9A9088" fontFamily="Inter, sans-serif">{short(set)}</text>
      <line x1="90" y1={CY + 6} x2="230" y2={CY + 6} stroke={INK} strokeOpacity=".22" />
    </svg>
  );
}

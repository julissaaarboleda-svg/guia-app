// Champagne afternoon backdrop for the daily welcome: a soft glow, wispy clouds
// drifting at both edges, and layered dunes along the bottom horizon.
export const CHAMPAGNE = {
  top: "#EDE2D6",
  bg: "linear-gradient(180deg, #EDE2D6 0%, #F3E9DE 35%, #F6EEE4 65%, #EFE3D4 100%)",
};

function Cloud({ className, style, flip }) {
  return (
    <svg viewBox="0 0 160 40" className={className} style={{ ...style, transform: flip ? "scaleX(-1)" : undefined }} aria-hidden="true">
      <g fill="#FBF6EF">
        <ellipse cx="70" cy="24" rx="62" ry="11" />
        <ellipse cx="95" cy="16" rx="34" ry="12" fill="#FCF8F2" />
        <ellipse cx="45" cy="28" rx="44" ry="8" fill="#F8F0E6" />
      </g>
    </svg>
  );
}

export default function AfternoonSky() {
  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden z-0" aria-hidden="true">
      <style>{`
        @keyframes asL{0%,100%{translate:0 0}50%{translate:14px 0}}
        @keyframes asR{0%,100%{translate:0 0}50%{translate:-16px 0}}
        .as-l{animation:asL 10s ease-in-out infinite}.as-r{animation:asR 12s ease-in-out infinite}
        @media (prefers-reduced-motion: reduce){.as-l,.as-r{animation:none}}
      `}</style>
      <div className="absolute inset-x-0 top-0 h-[45%]" style={{ background: "radial-gradient(ellipse 70% 60% at 50% 18%, rgba(251,244,234,.9), rgba(251,244,234,0))" }} />
      <div className="absolute inset-0" style={{ filter: "blur(3px)", opacity: 0.85 }}>
        <Cloud className="as-l absolute w-[46%] max-w-[230px]" style={{ left: "-14%", top: "27%" }} />
        <Cloud className="as-r absolute w-[44%] max-w-[220px]" style={{ right: "-14%", top: "24%" }} flip />
        <Cloud className="as-l absolute w-[34%] max-w-[170px]" style={{ left: "-10%", top: "63%" }} />
        <Cloud className="as-r absolute w-[32%] max-w-[160px]" style={{ right: "-10%", top: "58%" }} flip />
      </div>
      <svg className="absolute inset-x-0 bottom-0 w-full h-[27%]" viewBox="0 0 250 150" preserveAspectRatio="none">
        <defs>
          <linearGradient id="asD1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#E9DCCB" /><stop offset="1" stopColor="#E3D3C0" /></linearGradient>
          <linearGradient id="asD2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#E0CDB7" /><stop offset="1" stopColor="#D9C3AB" /></linearGradient>
          <linearGradient id="asD3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#D6BEA4" /><stop offset="1" stopColor="#CFB497" /></linearGradient>
        </defs>
        <path d="M0 28 C40 18 70 22 105 14 C140 6 175 10 205 4 C225 0 240 2 250 0 L250 150 L0 150Z" fill="url(#asD1)" />
        <path d="M0 50 C35 42 75 38 120 44 C160 50 200 36 250 32 L250 150 L0 150Z" fill="url(#asD2)" />
        <path d="M0 78 C50 66 95 72 140 66 C185 60 220 68 250 62 L250 150 L0 150Z" fill="url(#asD3)" />
      </svg>
    </div>
  );
}

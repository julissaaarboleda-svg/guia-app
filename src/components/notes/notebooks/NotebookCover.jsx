// A notebook's cover, drawn at any width (height is 1.36x). One look, set by
// cover.style: "title" (name on leather), "monogram", or "photo".
export const LEATHERS = [
  { id: "charcoal", color: "#3A352F", ink: "gold" },
  { id: "cognac", color: "#A7773F", ink: "ivory" },
  { id: "olive", color: "#7D8A53", ink: "ivory" },
  { id: "mauve", color: "#A77C81", ink: "gold" },
  { id: "linen", color: "#E9E1D4", ink: "charcoal" },
  { id: "navy", color: "#1F3A4D", ink: "gold" },
];
// Ready-made covers to tap; Customize changes any part.
export const PRESETS = [
  { style: "title", leather: "charcoal", ink: "gold" },
  { style: "monogram", leather: "olive", ink: "ivory", frame: "oval", letter_style: "serif", one: true },
  { style: "monogram", leather: "mauve", ink: "gold", frame: "none", letter_style: "italic", one: true },
  { style: "monogram", leather: "linen", ink: "charcoal", frame: "circle", letter_style: "initials" },
  { style: "title", leather: "cognac", ink: "ivory" },
  { style: "monogram", leather: "navy", ink: "gold", frame: "crest", letter_style: "serif", one: true },
  { style: "monogram", leather: "charcoal", ink: "gold", frame: "oval", letter_style: "classic" },
];
export const INKS = { gold: "#E2C893", ivory: "#FAF9F6", charcoal: "#3A352F", cognac: "#A7773F" };
export const FRAMES = ["oval", "circle", "crest", "none"];
export const LETTER_STYLES = ["serif", "italic", "initials", "classic"];

export const leatherOf = (id) => LEATHERS.find((l) => l.id === id) || LEATHERS[0];
export const initialsOf = (name) => String(name || "").trim().split(/\s+/).filter(Boolean).map((w) => w[0].toUpperCase()).join("").slice(0, 3);
export const defaultCover = () => ({ style: "title", leather: "charcoal", ink: "gold", frame: "oval", letters: "", letter_style: "serif", photo: "" });

const SERIF = "'Cormorant Garamond', Georgia, serif";

function Letters({ cover, ink, px }) {
  const raw = (cover.letters || "J").toUpperCase().replace(/[^A-Z0-9ÁÉÍÓÚÑ]/g, "").slice(0, 3) || "J";
  const st = cover.letter_style || "serif";
  const font = { fontFamily: SERIF, color: ink, lineHeight: 1 };
  if (st === "classic" && raw.length === 3) {
    return <span style={{ ...font, fontSize: px * 0.85 }}><span style={{ fontSize: px * 0.55 }}>{raw[0]}</span>{raw[2]}<span style={{ fontSize: px * 0.55 }}>{raw[1]}</span></span>;
  }
  if (st === "initials" || st === "classic") {
    return <span style={{ ...font, fontSize: px * 0.42, letterSpacing: "0.18em", marginRight: "-0.18em" }}>{raw}</span>;
  }
  const size = raw.length === 1 ? px : raw.length === 2 ? px * 0.66 : px * 0.5;
  return <span style={{ ...font, fontSize: size, fontStyle: st === "italic" ? "italic" : "normal" }}>{raw}</span>;
}

export default function NotebookCover({ notebook, width = 90, className = "" }) {
  const cover = { ...defaultCover(), ...(notebook?.cover || {}) };
  const lth = leatherOf(cover.leather);
  const ink = INKS[cover.ink] || INKS.gold;
  const W = width; const H = Math.round(width * 1.36);
  const base = { width: W, height: H, borderRadius: `${W * 0.04}px ${W * 0.11}px ${W * 0.11}px ${W * 0.04}px`, background: lth.color, boxShadow: `${W * 0.025}px ${W * 0.035}px 0 #D9CFC2` };
  const spine = <span className="absolute top-0 bottom-0" style={{ left: W * 0.085, width: 1, background: cover.leather === "linen" ? "rgba(46,42,39,.12)" : "rgba(247,243,236,.18)" }} />;
  const px = W * 0.36;

  if (cover.style === "photo" && cover.photo) {
    return (
      <span className={`relative block overflow-hidden flex-shrink-0 ${className}`} style={base}>
        <img src={cover.photo} alt="" className="absolute inset-0 w-full h-full object-cover" />
        <span className="absolute inset-0" style={{ background: "linear-gradient(to top, rgba(0,0,0,.5), rgba(0,0,0,0) 60%)" }} />
        {spine}
        <span className="absolute text-white" style={{ left: W * 0.14, right: W * 0.08, bottom: W * 0.1, fontFamily: SERIF, fontSize: W * 0.14, lineHeight: 1.1 }}>{W >= 50 ? notebook?.name : ""}</span>
      </span>
    );
  }
  if (cover.style === "monogram") {
    const fr = cover.frame || "oval";
    const frameStyle = fr === "oval" ? { width: W * 0.44, height: W * 0.66, borderRadius: W * 0.22, border: `1px solid ${ink}` }
      : fr === "circle" ? { width: W * 0.56, height: W * 0.56, borderRadius: "50%", border: `1px solid ${ink}` }
      : { width: W * 0.56, height: W * 0.7 };
    return (
      <span className={`relative flex items-center justify-center flex-shrink-0 ${className}`} style={base}>
        {spine}
        <span className="relative flex items-center justify-center" style={frameStyle}>
          {fr === "crest" && <span className="absolute" style={{ top: 0, color: ink, fontSize: W * 0.11 }}>❦</span>}
          <Letters cover={cover} ink={ink} px={px} />
          {fr === "crest" && <span className="absolute" style={{ bottom: 0, color: ink, fontSize: W * 0.11, transform: "rotate(180deg)" }}>❦</span>}
        </span>
      </span>
    );
  }
  return (
    <span className={`relative flex flex-col items-center justify-center flex-shrink-0 text-center ${className}`} style={base}>
      {spine}
      {W >= 50 && <span style={{ fontFamily: SERIF, color: ink, fontSize: W * 0.15, lineHeight: 1.15, padding: `0 ${W * 0.12}px`, wordBreak: "break-word" }}>{notebook?.name || "Notebook"}</span>}
      <span style={{ width: W * 0.18, height: 1, background: ink, opacity: 0.6, marginTop: W >= 50 ? W * 0.06 : 0 }} />
    </span>
  );
}

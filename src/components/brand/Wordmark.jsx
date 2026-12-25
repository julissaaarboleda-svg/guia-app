// The Guía wordmark: lowercase italic "guía" in Cormorant with the accent in cognac.
// Drawn from the font's own outlines (public/guia-logo*.svg), so it looks the same everywhere.
export default function Wordmark({ light = false, className = "h-8 w-auto", alt = "Guía" }) {
  return <img src={light ? "/guia-logo-light.svg" : "/guia-logo.svg"} alt={alt} className={className} draggable={false} />;
}

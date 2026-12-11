import { motion } from "framer-motion";
import AdjustableImage from "@/components/ui/AdjustableImage";
import HeroRings from "@/components/home/HeroRings";

export const BANNER_MODES = [
  { id: "photo_rings", label: "Photo + Progress" },
  { id: "photo_quote", label: "Photo + Quote" },
  { id: "photo", label: "Photo only" },
  { id: "quote", label: "Quote only" },
  { id: "hide", label: "Hide" },
];
export default function EditorialHero({ image, imagePos, quote, mode, rings = [], onCustomize }) {
  if (mode === "hide") return null;
  const split = mode === "photo_rings" && rings.length > 0;
  const showQuote = mode === "photo_quote" || mode === "quote";
  const showPhoto = mode === "photo_quote" || mode === "photo" || mode === "photo_rings";
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
      className={`relative w-full rounded-[24px] ${split ? "h-[188px] lg:h-[210px] border border-border/60 bg-card" : "h-[150px] lg:h-[190px]"}`}
    >
      {split && (
        <div className="absolute inset-y-0 right-0 left-[46%] lg:left-[55%]">
          <HeroRings circles={rings} onCustomize={onCustomize} />
        </div>
      )}
      <div className={`absolute inset-y-0 left-0 overflow-hidden ${showPhoto && !image ? "bg-[#EFE8DC] animate-pulse" : "bg-charcoal"} ${split ? "right-[54%] lg:right-[45%] rounded-l-[24px]" : "right-0 rounded-[24px]"}`}>
        {showPhoto && image && (
          <AdjustableImage src={image} pos={imagePos} className="absolute inset-0" />
        )}
        {mode === "quote" && (
          <div className="absolute inset-0 bg-gradient-to-br from-charcoal via-olive/30 to-charcoal" />
        )}
        {!split && <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-black/30" />}
        {showQuote && quote && (
          <div className="absolute bottom-3.5 left-5 right-16 max-w-[85%] z-10">
            <p className="font-heading italic text-[#F5F1EB] text-[15px] sm:text-xl leading-snug drop-shadow-md line-clamp-3">
              {quote.text}
            </p>
            <p className="font-body text-[#F5F1EB]/70 text-[11px] mt-1 tracking-wide">— {quote.author}</p>
          </div>
        )}
      </div>
      {/* In Photo + Progress the rings' own "Customize" opens the same window. */}
      {!split && (
        <button type="button" onClick={onCustomize}
          className="absolute z-20 bottom-4 right-5 bg-white/15 backdrop-blur-md text-white border border-white/20 rounded-full px-2.5 py-1 text-[11px] font-body font-medium hover:bg-white/25 transition-colors">
          Customize
        </button>
      )}
    </motion.div>
  );
}

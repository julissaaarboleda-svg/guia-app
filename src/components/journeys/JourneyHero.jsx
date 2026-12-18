import { Edit2, ImageIcon } from "lucide-react";
import AdjustableImage from "@/components/ui/AdjustableImage";
import { tripCountdown, tripRangeLabel, tripLength } from "@/lib/tripDates";

export default function JourneyHero({ trip, onOpen, onCustomize, onEditTrip, generating }) {
  const count = tripCountdown(trip);
  const len = tripLength(trip);
  const range = tripRangeLabel(trip);
  const cities = (trip.cities || []).map((c) => c.split(",")[0].trim()).filter(Boolean);
  const sub = [cities.join(" · "), len ? `${len} day${len !== 1 ? "s" : ""}` : ""].filter(Boolean).join(" · ");

  return (
    <div
      onClick={onOpen}
      className="relative w-full min-h-[210px] rounded-[24px] overflow-hidden cursor-pointer shadow-[0_20px_50px_-28px_rgba(0,0,0,0.4)]"
    >
      {trip.hero_image_url ? (
        <AdjustableImage src={trip.hero_image_url} pos={trip.hero_image_pos} className="absolute inset-0" />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-[#C9A574] via-[#A7773F] to-[#7A5628]" />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-black/20" />

      {generating && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-black/40 backdrop-blur-sm">
          <div className="w-7 h-7 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          <p className="font-body text-[12px] text-white/90 tracking-wide">Composing your cover…</p>
        </div>
      )}

      <div className="absolute top-0 left-0 right-0 z-10 flex items-center justify-between px-4 pt-4">
        <span className="font-body text-[9.5px] uppercase tracking-[0.18em] text-white bg-white/20 backdrop-blur-sm px-3 py-1 rounded-full">
          {count && count.big.startsWith("Day") ? "Traveling" : "Planning"}{range && <span className="text-white/80"> · {range}</span>}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            onClick={(e) => { e.stopPropagation(); onCustomize(); }}
            className="p-1.5 text-white bg-white/20 backdrop-blur-sm rounded-full hover:bg-white/30 transition-colors"
            aria-label="Customize cover photo"
          >
            <ImageIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); onEditTrip(); }}
            className="p-1.5 text-white bg-white/20 backdrop-blur-sm rounded-full hover:bg-white/30 transition-colors"
            aria-label="Edit trip details"
          >
            <Edit2 className="w-3.5 h-3.5" strokeWidth={1.6} />
          </button>
        </div>
      </div>

      <div className="absolute bottom-0 left-0 right-0 z-10 px-5 pb-4 flex items-end justify-between gap-3 [text-shadow:0_1px_4px_rgba(0,0,0,0.45)]">
        <div className="min-w-0">
          <h1 className="font-heading text-[28px] sm:text-[32px] leading-[1.05] text-white font-semibold tracking-tight truncate">{trip.title}</h1>
          {sub && <p className="font-body text-[12.5px] text-white/85 mt-1 truncate">{sub}</p>}
        </div>
        {count && (
          <div className="text-right flex-shrink-0">
            <p className="font-heading text-[34px] leading-none text-white">{count.big}</p>
            <p className="font-body text-[11px] text-white/80 mt-1">{count.small}</p>
          </div>
        )}
      </div>
    </div>
  );
}

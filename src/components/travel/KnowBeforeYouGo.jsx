import { useState, useEffect } from "react";
import { Sun, DollarSign, Bus, IdCard, ShieldCheck, X, ExternalLink, ChevronDown } from "lucide-react";
import { format } from "date-fns";
import { getTripWeather } from "@/lib/packingAi";
import { getUsdRate, currencyCode, formatRate } from "@/lib/countryInfo";

// Weather reuses Packing's shared, cached forecast (getTripWeather). Visa,
// safety and getting around come from a dated lookup saved on the trip
// (lookupKnowBeforeYouGo), and link to the official State Department page.

const norm = (s) => String(s || "").split(",")[0].trim().toLowerCase();

function visaTone(status) {
  if (/no (visa|passport)/i.test(status)) return "bg-[#E8EDDD] text-[#4E5A2E]";
  return "bg-[#FAEEDA] text-[#854F0B]";
}
function safetyTone(level) {
  if (level <= 1) return "bg-[#E8EDDD] text-[#4E5A2E]";
  if (level === 2) return "bg-[#FAEEDA] text-[#854F0B]";
  return "bg-[#F8E3DC] text-[#8A3B22]";
}

// One row per topic, closed by default so the page stays calm; tap to open.
function InfoRow({ Icon, title, badge, badgeClass, points, loading, open, onToggle, first }) {
  const hint = !badge && points?.length ? `${points.length} tip${points.length !== 1 ? "s" : ""}` : "";
  return (
    <div className={first ? "" : "border-t border-border/60"}>
      <button onClick={onToggle} className="w-full flex items-center gap-2 px-3.5 py-3 text-left" aria-expanded={open}>
        <Icon className="w-4 h-4 text-[#A7773F] flex-shrink-0" strokeWidth={1.8} />
        <span className="font-body text-[13.5px] font-medium text-foreground flex-shrink-0">{title}</span>
        <span className="flex-1 min-w-0 flex justify-end">
          {loading ? (
            <span className="h-3 w-24 rounded bg-secondary animate-pulse" />
          ) : badge ? (
            <span className={`font-body text-[11px] px-2 py-0.5 rounded-full truncate ${badgeClass}`}>{badge}</span>
          ) : hint ? (
            <span className="font-body text-[11.5px] text-muted-foreground">{hint}</span>
          ) : null}
        </span>
        <ChevronDown className={`w-4 h-4 text-muted-foreground/60 flex-shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && !loading && (
        points?.length ? (
          <ul className="px-3.5 pb-3 -mt-1 space-y-1 font-body text-[13px] text-foreground/80 leading-snug list-disc pl-[38px] marker:text-[#A7773F]">
            {points.map((p, i) => <li key={i}>{p}</li>)}
          </ul>
        ) : (
          <p className="px-3.5 pb-3 -mt-1 pl-[38px] font-body text-[12.5px] text-muted-foreground">Check the official page below.</p>
        )
      )}
    </div>
  );
}

export default function KnowBeforeYouGo({ trip, know, loading, error }) {
  const [open, setOpen] = useState(null);
  const [row, setRow] = useState(null);
  const [weather, setWeather] = useState(null);
  const [weatherLoading, setWeatherLoading] = useState(true);

  useEffect(() => {
    if (!trip) return;
    let alive = true;
    setWeatherLoading(true);
    getTripWeather(trip)
      .then((w) => { if (alive) { setWeather(w); setWeatherLoading(false); } })
      .catch(() => { if (alive) setWeatherLoading(false); });
    return () => { alive = false; };
  }, [trip?.id]);

  const code = currencyCode(know?.currency);
  const [rate, setRate] = useState(null);
  useEffect(() => {
    if (!code) { setRate(null); return; }
    let alive = true;
    getUsdRate(code).then((r) => { if (alive) setRate(r); });
    return () => { alive = false; };
  }, [code]);
  const rateText = formatRate(rate, code);

  // The main destination's forecast, not whichever city happens to be first.
  const main = norm((trip?.cities || [])[0]);
  const w = (weather || []).find((x) => norm(x.city) === main && x.high != null) || (weather || []).find((x) => x.high != null) || null;
  const domesticOrUsd = know?.domestic || code === "USD";
  const curName = know?.currency?.name || "";

  return (
    <section>
      <h2 className="font-heading text-[17px] text-foreground leading-tight mb-2">Know before you go</h2>
      <div className="grid grid-cols-2 gap-2">
        <button onClick={() => setOpen("weather")} className="text-left bg-[#EFE9DF] rounded-2xl px-3.5 py-3 hover:opacity-90 transition-opacity min-w-0">
          <p className="font-body text-[11.5px] text-muted-foreground flex items-center gap-1.5 truncate">
            <Sun className="w-3.5 h-3.5 text-[#A7773F] flex-shrink-0" strokeWidth={1.8} />
            {w ? [String(w.city || "").split(",")[0], w.condition].filter(Boolean).join(" · ") : "Forecast"}
          </p>
          <p className="font-body text-[15px] text-foreground mt-1 truncate">{weatherLoading ? "…" : w ? `${w.low ?? w.high}–${w.high}°` : "—"}</p>
        </button>
        <button onClick={() => setOpen("currency")} className="text-left bg-[#EFE9DF] rounded-2xl px-3.5 py-3 hover:opacity-90 transition-opacity min-w-0">
          <p className="font-body text-[11.5px] text-muted-foreground flex items-center gap-1.5 truncate">
            <DollarSign className="w-3.5 h-3.5 text-[#A7773F] flex-shrink-0" strokeWidth={1.8} />
            {curName || "Local currency"}
          </p>
          <p className="font-body text-[15px] text-foreground mt-1 truncate">
            {loading ? "…" : domesticOrUsd ? "US dollar" : rateText || (code ? code : error ? "Couldn't load" : "—")}
          </p>
        </button>
      </div>

      <div className="mt-2 bg-card border border-border rounded-2xl overflow-hidden">
        <InfoRow first Icon={IdCard} title={know?.domestic ? "ID" : "Visa"} loading={loading} open={row === "visa"} onToggle={() => setRow(row === "visa" ? null : "visa")}
          badge={know?.visa?.status} badgeClass={visaTone(know?.visa?.status || "")} points={know?.visa?.points} />
        <InfoRow Icon={ShieldCheck} title="Safety" loading={loading} open={row === "safety"} onToggle={() => setRow(row === "safety" ? null : "safety")}
          badge={know?.safety?.level ? `Level ${know.safety.level}${know.safety.label ? ` · ${know.safety.label}` : ""}` : ""}
          badgeClass={safetyTone(know?.safety?.level || 0)} points={know?.safety?.points} />
        <InfoRow Icon={Bus} title="Getting around" loading={loading} open={row === "transport"} onToggle={() => setRow(row === "transport" ? null : "transport")} points={know?.transport?.points} />
      </div>
      {(know || error) && !loading && (
        <p className="mt-2 font-body text-[11px] text-muted-foreground">
          {know?.at ? `Looked up ${format(new Date(know.at), "MMM d")} · ` : error ? "Couldn't look this up right now · " : ""}
          <a href={know?.officialUrl || "https://travel.state.gov/content/travel/en/traveladvisories/traveladvisories.html"} target="_blank" rel="noopener noreferrer" className="text-[#A7773F] hover:underline inline-flex items-center gap-0.5">
            Official State Dept page <ExternalLink className="w-3 h-3" />
          </a>
        </p>
      )}

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4 pb-24 md:pb-0 bg-black/45 backdrop-blur-sm" onClick={() => setOpen(null)}>
          <div className="bg-card border border-border rounded-3xl w-full max-w-md p-5 shadow-[0_20px_50px_-28px_rgba(0,0,0,0.4)]" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-secondary flex items-center justify-center">
                  {open === "weather" ? <Sun className="w-4 h-4 text-[#A7773F]" strokeWidth={1.8} /> : <DollarSign className="w-4 h-4 text-[#A7773F]" strokeWidth={1.8} />}
                </div>
                <h3 className="font-heading text-[17px] text-foreground">{open === "weather" ? "Weather" : "Currency"}</h3>
              </div>
              <button onClick={() => setOpen(null)} className="text-muted-foreground hover:text-foreground transition-colors" aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>
            {open === "weather" ? (
              (weather || []).length > 0 ? (
                <div className="space-y-2">
                  {weather.map((x, i) => (
                    <div key={i} className="flex items-center justify-between text-sm">
                      <span className="text-foreground font-medium">{x.city}</span>
                      <span className="text-muted-foreground">
                        {x.high == null ? "Forecast unavailable" : `${x.low ?? x.high}–${x.high}°F${x.condition ? ` · ${x.condition}` : ""}`}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="font-body text-sm text-muted-foreground">No forecast yet. See the Packing tab.</p>
              )
            ) : domesticOrUsd ? (
              <p className="font-body text-sm text-muted-foreground">They use the US dollar, so no exchange needed.</p>
            ) : (
              <>
                <p className="font-body text-sm text-foreground font-medium">{curName}{code ? ` (${code})` : ""}</p>
                {rateText && <p className="font-heading text-[22px] text-foreground my-2">{rateText}</p>}
                <p className="font-body text-sm text-muted-foreground leading-relaxed">Card acceptance varies, so it's worth carrying some local cash.</p>
                {rateText && (
                  <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener noreferrer" className="block mt-3 font-body text-[11px] text-muted-foreground hover:underline">
                    Today's rate · Rates by Exchange Rate API
                  </a>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

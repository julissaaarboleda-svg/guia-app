import { useState, useEffect } from "react";
import { Sun, DollarSign, Train, IdCard as Passport, ShieldCheck, X, ExternalLink } from "lucide-react";
import { getTripWeather } from "@/lib/packingAi";
import { getUsdRate, currencyCode, formatRate } from "@/lib/countryInfo";

const CARDS = [
  { id: "weather", title: "Weather", Icon: Sun },
  { id: "currency", title: "Currency", Icon: DollarSign },
  { id: "transportation", title: "Transport", Icon: Train },
  { id: "visa", title: "Visa", Icon: Passport },
  { id: "safety", title: "Safety", Icon: ShieldCheck },
];

// NOTE: Weather used to be its own AI-generated field here (know.weather),
// separate from Packing tab's fetchWeather() — two AI calls guessing at the
// same trip's weather, sometimes with different numbers. Now this card reuses
// Packing's shared, cached forecast (getTripWeather) instead of generating its
// own. generateHappeningAndKnow() no longer asks the model for weather at all.
export default function KnowBeforeYouGo({ trip, know, loading, error }) {
  const [open, setOpen] = useState(null);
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

  const item = open ? CARDS.find((c) => c.id === open) : null;
  const isWeatherOpen = item?.id === "weather";
  const data = item && !isWeatherOpen && know ? know[item.id] : null;

  return (
    <section>
      <h2 className="font-heading text-[17px] text-foreground leading-tight mb-2">Know before you go</h2>
      <div className="grid grid-cols-2 gap-2">
        {CARDS.slice(0, 2).map((c) => {
          const isWeather = c.id === "weather";
          const d = isWeather ? null : (know ? know[c.id] : null);
          const isLoading = isWeather ? weatherLoading : loading;
          const big = isWeather
            ? (weather?.[0]?.high != null ? `${weather[0].low ?? weather[0].high}–${weather[0].high}°` : null)
            : rateText || (d?.summary && !/unavailable/i.test(d.summary) ? d.summary : null);
          const small = isWeather ? (weather?.[0] ? [weather[0].city, weather[0].condition].filter(Boolean).join(" · ") : "Forecast") : rateText && d?.summary ? d.summary.replace(/\s*\(.*\)$/, "") : "Local currency";
          return (
            <button key={c.id} onClick={() => setOpen(c.id)} className="text-left bg-[#EFE9DF] rounded-2xl px-3.5 py-3 hover:opacity-90 transition-opacity min-w-0">
              <p className="font-body text-[11.5px] text-muted-foreground flex items-center gap-1.5 truncate"><c.Icon className="w-3.5 h-3.5 text-[#A7773F] flex-shrink-0" strokeWidth={1.8} />{small}</p>
              <p className="font-body text-[15px] text-foreground mt-1 truncate">{isLoading ? "…" : big || (error && !isWeather ? "Tap to retry" : "—")}</p>
            </button>
          );
        })}
      </div>
      <div className="flex gap-1.5 mt-2">
        {CARDS.slice(2).map((c) => (
          <button key={c.id} onClick={() => setOpen(c.id)} className="flex-1 inline-flex items-center justify-center gap-1.5 bg-card border border-border rounded-full py-2 font-body text-[12px] text-foreground hover:border-foreground/20 transition-colors">
            <c.Icon className="w-3.5 h-3.5 text-[#A7773F]" strokeWidth={1.8} />{c.title}
          </button>
        ))}
      </div>

      {item && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center px-4 pb-24 md:pb-0 bg-black/45 backdrop-blur-sm"
          onClick={() => setOpen(null)}
        >
          <div
            className="bg-card border border-border rounded-3xl w-full max-w-md p-5 shadow-[0_20px_50px_-28px_rgba(0,0,0,0.4)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-secondary flex items-center justify-center">
                  <item.Icon className="w-4 h-4 text-accent" strokeWidth={1.8} />
                </div>
                <h3 className="font-heading text-[17px] text-foreground">{item.title === "Transport" ? "Transportation" : item.title === "Visa" ? "Visa & Entry" : item.title}</h3>
              </div>
              <button onClick={() => setOpen(null)} className="text-muted-foreground hover:text-foreground transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            {isWeatherOpen ? (
              (weather || []).length > 0 ? (
                <div className="space-y-2">
                  {weather.map((w, i) => (
                    <div key={i} className="flex items-center justify-between text-sm">
                      <span className="text-foreground font-medium">{w.city}</span>
                      <span className="text-muted-foreground">
                        {w.high == null ? "Forecast unavailable" : `${w.low ?? w.high}–${w.high}°F${w.condition ? ` · ${w.condition}` : ""}`}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="font-body text-sm text-muted-foreground">No forecast yet — see the Packing tab.</p>
              )
            ) : error && !data ? (
              <p className="font-body text-sm text-muted-foreground">Couldn't load this right now — close and reopen this card to try again.</p>
            ) : (
              <>
                <p className="font-body text-sm text-foreground font-medium mb-1">{data?.summary || "—"}</p>
                {item.id === "currency" && rateText && (
                  <p className="font-heading text-[22px] text-foreground my-2">{rateText}</p>
                )}
                <p className="font-body text-sm text-muted-foreground leading-relaxed">{data?.detail || ""}</p>
                {item.id === "currency" && rateText && (
                  <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener noreferrer" className="block mt-3 font-body text-[11px] text-muted-foreground hover:underline">
                    Today's rate · Rates by Exchange Rate API
                  </a>
                )}
                {data?.searchUrl && (
                  <a
                    href={data.searchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 mt-3 font-body text-sm font-medium text-accent hover:underline"
                  >
                    Check current official guidance <ExternalLink className="w-3.5 h-3.5" />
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

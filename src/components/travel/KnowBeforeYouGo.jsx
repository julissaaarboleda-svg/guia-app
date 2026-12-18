import { useState, useEffect } from "react";
import { Sun, DollarSign, Bus, IdCard, ShieldCheck, X, ExternalLink, ChevronDown, ChevronRight } from "lucide-react";
import { format } from "date-fns";
import { getTripWeather } from "@/lib/packingAi";
import { getUsdRate, currencyCode, formatRate } from "@/lib/countryInfo";

// Weather reuses Packing's shared, cached forecast (getTripWeather). Visa,
// safety and getting around come from a dated lookup saved on the trip
// (lookupKnowBeforeYouGo), and link to the official State Department page.

const norm = (s) => String(s || "").split(",")[0].trim().toLowerCase();

function shortVisa(status) {
  if (!status) return "";
  if (/no passport/i.test(status)) return "No passport needed";
  if (/no visa/i.test(status)) return "Not needed";
  return status.length > 22 ? `${status.slice(0, 20)}…` : status;
}
const safetyDot = (level) => (level <= 1 ? "#7D8A53" : level === 2 ? "#C9A042" : "#C46A4E");

// One row per topic: a short value on the right; tap to open the details
// (or, for weather and money, a small card).
function InfoRow({ Icon, title, value, dot, points, loading, open, onToggle, first, opensCard }) {
  return (
    <div className={first ? "" : "border-t border-border/60"}>
      <button onClick={onToggle} className="w-full flex items-center gap-2.5 px-3.5 py-3 text-left" aria-expanded={opensCard ? undefined : open}>
        <Icon className="w-4 h-4 text-[#A7773F] flex-shrink-0" strokeWidth={1.8} />
        <span className="font-body text-[13.5px] text-foreground flex-shrink-0">{title}</span>
        <span className="flex-1 min-w-0 flex justify-end">
          {loading ? (
            <span className="h-3 w-20 rounded bg-secondary animate-pulse" />
          ) : value ? (
            <span className={`font-body text-[12.5px] truncate inline-flex items-center gap-1.5 ${dot === "#C46A4E" ? "text-[#8A3B22]" : "text-muted-foreground"}`}>
              {dot && <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: dot }} />}
              {value}
            </span>
          ) : null}
        </span>
        {opensCard
          ? <ChevronRight className="w-4 h-4 text-muted-foreground/50 flex-shrink-0" />
          : <ChevronDown className={`w-4 h-4 text-muted-foreground/50 flex-shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />}
      </button>
      {open && !loading && !opensCard && (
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
      <div className="flex items-baseline justify-between mb-2">
        <h2 className="font-heading text-[17px] text-foreground leading-tight">Know before you go</h2>
        {know?.at && <span className="font-body text-[11.5px] text-muted-foreground">{format(new Date(know.at), "MMM d")}</span>}
      </div>
      <div className="bg-card border border-border rounded-2xl overflow-hidden">
        <InfoRow first opensCard Icon={Sun} title="Weather" loading={weatherLoading} onToggle={() => setOpen("weather")}
          value={w ? `${w.low ?? w.high}–${w.high}°${w.condition ? ` · ${String(w.condition).split(" ")[0]}` : ""}` : "—"} />
        <InfoRow opensCard Icon={DollarSign} title="Money" loading={loading} onToggle={() => setOpen("currency")}
          value={domesticOrUsd ? "US dollar" : rateText || code || (error ? "Couldn't load" : "—")} />
        <InfoRow Icon={IdCard} title={know?.domestic ? "ID" : "Visa"} loading={loading} open={row === "visa"} onToggle={() => setRow(row === "visa" ? null : "visa")}
          value={shortVisa(know?.visa?.status)} points={know?.visa?.points} />
        <InfoRow Icon={ShieldCheck} title="Safety" loading={loading} open={row === "safety"} onToggle={() => setRow(row === "safety" ? null : "safety")}
          value={know?.safety?.level ? `Level ${know.safety.level}` : ""} dot={know?.safety?.level ? safetyDot(know.safety.level) : ""} points={[...(know?.safety?.label ? [`State Dept: ${know.safety.label}`] : []), ...(know?.safety?.points || [])]} />
        <InfoRow Icon={Bus} title="Getting around" loading={loading} open={row === "transport"} onToggle={() => setRow(row === "transport" ? null : "transport")}
          value={know?.transport?.points?.length ? `${know.transport.points.length} tips` : ""} points={know?.transport?.points} />
      </div>
      {(know || error) && !loading && (
        <a href={know?.officialUrl || "https://travel.state.gov/content/travel/en/traveladvisories/traveladvisories.html"} target="_blank" rel="noopener noreferrer"
          className="mt-2 inline-flex items-center gap-1 font-body text-[11.5px] text-[#A7773F] hover:underline">
          {error && !know ? "Couldn't look this up. " : ""}Official State Dept page <ExternalLink className="w-3 h-3" />
        </a>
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

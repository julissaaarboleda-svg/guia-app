import { Sun, Cloud, CloudRain, CloudSun, CloudSnow, Wind, Droplets, ExternalLink, Plus, Umbrella } from "lucide-react";

function WeatherIcon({ condition }) {
  const c = (condition || "").toLowerCase();
  const cls = "w-3.5 h-3.5 flex-shrink-0 text-[#A7773F]";
  if (/thunder|rain|shower|drizzle/.test(c)) return <CloudRain className={cls} />;
  if (/snow/.test(c)) return <CloudSnow className={cls} />;
  if (/partly|mostly cloudy|overcast/.test(c)) return <CloudSun className={cls} />;
  if (/cloud/.test(c)) return <Cloud className={cls} />;
  if (/fog|mist|haze/.test(c)) return <Droplets className={cls} />;
  if (/wind/.test(c)) return <Wind className={cls} />;
  return <Sun className={cls} />;
}

const short = (c) => String(c || "").split(",")[0].replace(/ de indias$/i, "").trim();

// Items the forecast calls for — simple rules, no AI, so it's instant.
export function weatherSuggestions(cities) {
  const out = [];
  const add = (name, category, why) => { if (!out.some((o) => o.name === name)) out.push({ name, category, why }); };
  const known = cities.filter((c) => c.high != null);
  known.forEach((c) => {
    const cond = (c.condition || "").toLowerCase();
    if (c.high >= 82) { add("Sunscreen", "toiletries"); add("Sun hat", "clothing"); add("Sunglasses", "essentials"); }
    if (/rain|shower|drizzle|thunder/.test(cond)) { add("Compact umbrella", "essentials"); add("Rain jacket", "clothing"); }
    if (/snow/.test(cond) || c.low <= 32) { add("Gloves", "clothing"); add("Warm hat", "clothing"); add("Waterproof boots", "clothing"); }
    else if (c.low <= 50) add(`Warm jacket for ${short(c.city)}`, "clothing");
  });
  const hot = known.some((c) => c.high >= 82);
  known.forEach((c) => { if (hot && c.high < 75 && c.low > 50) add(`Light layer for ${short(c.city)}`, "clothing"); });
  return out;
}

export default function WeatherSummary({ cities, loading, forecastUrl, items = [], onAdd }) {
  const have = items.map((i) => (i.name || "").toLowerCase());
  const suggestions = loading ? [] : weatherSuggestions(cities).filter((s) => !have.some((h) => h.includes(s.name.toLowerCase().split(" for ")[0])));
  if (!loading && cities.length === 0) return null;
  return (
    <div className="space-y-2.5">
      <div className="flex gap-2 overflow-x-auto no-scrollbar">
        {loading
          ? [0, 1].map((i) => <div key={i} className="h-8 w-36 rounded-full bg-muted animate-pulse flex-shrink-0" />)
          : cities.map((c, i) => (
            <span key={i} className="flex-shrink-0 inline-flex items-center gap-1.5 bg-card border border-border rounded-full px-3 h-8 font-body text-[12px] text-foreground">
              <WeatherIcon condition={c.condition} />
              {short(c.city)} {c.high != null ? `${c.low ?? c.high}–${c.high}°` : "—"}
            </span>
          ))}
        {forecastUrl && !loading && (
          <a href={forecastUrl} target="_blank" rel="noopener noreferrer" aria-label="Full forecast"
            className="flex-shrink-0 inline-flex items-center gap-1 px-2 h-8 font-body text-[11.5px] text-[#A7773F]">
            Forecast <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>
      {suggestions.length > 0 && onAdd && (
        <div className="bg-card border border-border rounded-2xl px-3.5 py-3">
          <p className="font-body text-[13px] font-medium text-foreground flex items-center gap-1.5">
            <Umbrella className="w-4 h-4 text-[#A7773F]" strokeWidth={1.8} /> Pack for the weather
          </p>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {suggestions.map((s) => (
              <button key={s.name} onClick={() => onAdd({ name: s.name, category: s.category })}
                className="inline-flex items-center gap-1 border border-border rounded-full px-2.5 h-7 font-body text-[12px] text-foreground hover:bg-secondary/60">
                <Plus className="w-3 h-3" /> {s.name}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

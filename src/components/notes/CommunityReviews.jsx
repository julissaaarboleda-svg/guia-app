import { useEffect, useState } from "react";
import { User } from "lucide-react";
import { loadReviews, reportReview } from "@/lib/community";

// "From the Guía community" on a place: average stars, count, and the newest
// reviews people shared. Your own review isn't repeated here.
const day = (iso) => (iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "");
const Stars = ({ n, size = 12 }) => (
  <span className="tracking-[1px]" style={{ fontSize: size, color: "#A7773F" }}>{"★".repeat(n)}<span style={{ color: "#D9CBB3" }}>{"★".repeat(5 - n)}</span></span>
);

export default function CommunityReviews({ place }) {
  const [data, setData] = useState(null);
  const [all, setAll] = useState(false);
  const [reported, setReported] = useState({});
  useEffect(() => {
    let alive = true;
    setData(null); setAll(false);
    loadReviews(place).then((d) => alive && setData(d)).catch(() => alive && setData({ count: 0 }));
    return () => { alive = false; };
  }, [place?.id, place?.place_id, place?.name]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!data) return null;
  const others = (data.reviews || []).filter((r) => !r.mine);
  if (!data.count || (!others.length && data.count <= 1)) return null;
  const list = all ? others : others.slice(0, 3);
  const avg = Math.round(data.avg || 0);
  const report = async (rid) => {
    setReported((r) => ({ ...r, [rid]: true }));
    try { await reportReview(place, rid); } catch { /* already reported or gone */ }
  };

  return (
    <div className="mt-5">
      <p className="text-[10.5px] font-semibold tracking-[0.14em] uppercase text-muted-foreground mb-1.5">From the Guía community</p>
      <div className="flex items-baseline gap-2 flex-wrap">
        {data.avg > 0 && <span className="font-heading text-[30px] leading-none text-foreground">{data.avg.toFixed(1)}</span>}
        {data.avg > 0 && <Stars n={avg} size={15} />}
        <span className="text-[12px] text-muted-foreground">
          {data.count} review{data.count === 1 ? "" : "s"}{data.goBack ? ` · ${data.goBack} would go back` : ""}
        </span>
      </div>
      <div className="mt-2 divide-y divide-border/60 border-t border-border/60">
        {list.map((r) => (
          <div key={r.rid} className="py-2.5">
            <div className="flex items-center gap-2">
              {r.who?.avatar_url
                ? <img src={r.who.avatar_url} alt="" className="w-[26px] h-[26px] rounded-full object-cover" />
                : <span className={`w-[26px] h-[26px] rounded-full flex items-center justify-center text-[11px] ${r.who ? "bg-[#C6B3A2] text-[#3A352F]" : "bg-[#E8E2DA] text-[#8F7E74]"}`}>
                    {r.who ? (r.who.first || "G")[0] : <User className="w-3.5 h-3.5" strokeWidth={1.6} />}
                  </span>}
              <span className="text-[13px] text-foreground">{r.who ? r.who.first : "A Guía member"}</span>
              {r.rating > 0 && <Stars n={r.rating} />}
              <span className="ml-auto text-[11px] text-muted-foreground">{day(r.at)}</span>
            </div>
            {r.tag && <p className="text-[12px] text-[#8A5F27] mt-1">{r.tag}</p>}
            {r.review && <p className="text-[13.5px] text-foreground leading-relaxed mt-1 whitespace-pre-wrap">{r.review}</p>}
            {reported[r.rid] || r.reported
              ? <p className="text-[11px] text-muted-foreground mt-1">Reported. Thanks for letting us know.</p>
              : <button type="button" onClick={() => report(r.rid)} className="text-[11px] text-muted-foreground mt-1">Report</button>}
          </div>
        ))}
      </div>
      {others.length > 3 && (
        <button type="button" onClick={() => setAll(!all)} className="text-[12.5px] text-[#A7773F] mt-1">
          {all ? "Show fewer" : `See all ${others.length} reviews`}
        </button>
      )}
    </div>
  );
}

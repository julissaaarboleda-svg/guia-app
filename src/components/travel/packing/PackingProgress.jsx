import { Luggage, Loader2, RefreshCw } from "lucide-react";

// Progress and the "trip changed" prompt share one card, with one button.
export default function PackingProgress({ packed, total, hasList, generating, onBuild, needsUpdate }) {
  const pct = total > 0 ? Math.round((packed / total) * 100) : 0;
  return (
    <div className="bg-card border border-border rounded-2xl p-4">
      {hasList ? (
        <>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-heading text-[28px] leading-none text-foreground">{pct}%</span>
            <span className="font-body text-[12px] text-muted-foreground">{packed} of {total} packed</span>
          </div>
          <div className="w-full h-1.5 bg-[#ECE6DC] rounded-full overflow-hidden mt-2.5">
            <div className="h-full rounded-full transition-all bg-[#3A352F]" style={{ width: `${pct}%` }} />
          </div>
          {needsUpdate ? (
            <div className="mt-3 flex items-center gap-2 bg-[#F4EFE7] rounded-xl px-3 py-2">
              <RefreshCw className="w-3.5 h-3.5 text-foreground flex-shrink-0" strokeWidth={1.8} />
              <p className="flex-1 font-body text-[12.5px] text-foreground">Your trip changed. Refresh the list?</p>
              <button onClick={onBuild} disabled={generating}
                className="inline-flex items-center gap-1 px-3 h-7 rounded-full bg-[#3A352F] text-[#FAF9F6] font-body text-[12px] font-medium hover:opacity-90 disabled:opacity-60">
                {generating ? <Loader2 className="w-3 h-3 animate-spin" /> : null} Update
              </button>
            </div>
          ) : (
            <button onClick={onBuild} disabled={generating}
              className="mt-3 inline-flex items-center gap-1.5 font-body text-[12px] text-muted-foreground hover:text-foreground disabled:opacity-60">
              {generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.8} />}
              {generating ? "Updating your list…" : "Refresh packing list"}
            </button>
          )}
        </>
      ) : (
        <div className="text-center py-2">
          <span className="inline-flex w-10 h-10 rounded-full bg-[#F2EAE0] items-center justify-center">
            <Luggage className="w-5 h-5 text-[#A7773F]" strokeWidth={1.6} />
          </span>
          <p className="font-heading text-[18px] text-foreground mt-1.5">Start your packing list</p>
          <p className="font-body text-[12.5px] text-muted-foreground">Built from your trip, the weather and your plans.</p>
          <button onClick={onBuild} disabled={generating}
            className="mt-3 inline-flex items-center gap-1.5 px-4 h-10 rounded-full bg-[#3A352F] text-[#FAF9F6] font-body text-[13px] font-medium hover:opacity-90 disabled:opacity-60">
            {generating && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Build my packing list
          </button>
        </div>
      )}
    </div>
  );
}

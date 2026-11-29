import { useState } from "react";
import { resetTours } from "@/lib/appTours";

// Settings: replay the first-visit tours on every tab.
export default function TourSettings() {
  const [state, setState] = useState("idle"); // idle | saving | done | error
  const go = async () => {
    setState("saving");
    try { await resetTours(); setState("done"); } catch { setState("error"); }
  };
  return (
    <section className="bg-card border border-border rounded-2xl p-5 flex items-center gap-3">
      <div className="flex-1 min-w-0">
        <h2 className="font-heading text-lg text-foreground">Tab tours</h2>
        <p className="text-xs text-muted-foreground">
          {state === "done" ? "Done. Each tab shows its tour the next time you open it."
            : state === "error" ? "Couldn't reset. Try again."
            : "The short walkthrough that circles each part of a tab."}
        </p>
      </div>
      <button type="button" onClick={go} disabled={state === "saving" || state === "done"}
        className="h-9 px-4 rounded-full border border-[#A7773F] text-[#8A5F2F] text-[12.5px] flex-shrink-0 disabled:opacity-60">
        {state === "saving" ? "Resetting…" : state === "done" ? "Reset" : "Show again"}
      </button>
    </section>
  );
}

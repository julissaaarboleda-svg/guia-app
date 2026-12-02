import { useState } from "react";
import WhatsNewSheet from "@/components/WhatsNewSheet";
import { RELEASES } from "@/lib/whatsNew";

// Settings: the last few "New in Guía" updates.
export default function WhatsNewSettings() {
  const [open, setOpen] = useState(false);
  if (!RELEASES.length) return null;
  return (
    <section className="bg-card border border-border rounded-2xl p-5 flex items-center gap-3">
      <div className="flex-1 min-w-0">
        <h2 className="font-heading text-lg text-foreground">What's new</h2>
        <p className="text-xs text-muted-foreground">Recent updates to Guía.</p>
      </div>
      <button type="button" onClick={() => setOpen(true)} className="h-9 px-4 rounded-full border border-[#A7773F] text-[#8A5F2F] text-[12.5px] flex-shrink-0">See updates</button>
      {open && <WhatsNewSheet releases={RELEASES.slice(0, 3)} onClose={() => setOpen(false)} />}
    </section>
  );
}

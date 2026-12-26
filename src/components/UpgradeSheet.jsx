import { useEffect, useState } from "react";
import { X, Check } from "lucide-react";
import { getAiUsage } from "@/api/base44Client";
import { UPGRADE_EVENT, PRICES, money } from "@/lib/upgrade";

// The Guía Plus upgrade sheet: Plus or Family, monthly or yearly, and the founding-member price
// during the beta. Opens through openUpgrade() (src/lib/upgrade.js). Payments aren't connected yet,
// so Continue explains what happens instead of charging.
const PERKS = [
  "Unlimited routines, goals, places and trips",
  "Finance, Business and Journeys",
  "Voice capture in English and Spanish",
  "Plan together with friends",
];

function Wordmark() {
  return (
    <div className="font-heading italic text-[30px] leading-none text-center text-foreground" role="img" aria-label="guía">
      gu<span className="relative inline-block">ı<b aria-hidden="true" className="absolute left-[.08em] top-[-.06em] text-[#A7773F] font-medium not-italic">´</b></span>a
    </div>
  );
}

export function UpgradeSheet({ limit, reason, usage, onClose }) {
  const [step, setStep] = useState(limit || reason === "ai" ? "limit" : "plans");
  const [yearly, setYearly] = useState(true);
  const [family, setFamily] = useState(false);
  const [note, setNote] = useState("");
  const founding = !usage || usage.beta || !usage.launchSet;
  const hasPlus = usage && (usage.plan === "plus" || usage.plan === "trial");

  const plusYear = founding ? PRICES.plus.founding : PRICES.plus.year;
  const total = family
    ? (yearly ? `${money(PRICES.family.year)} a year` : `${money(PRICES.family.month)} a month`)
    : (yearly ? `${money(plusYear)} a year` : `${money(PRICES.plus.month)} a month`);

  const go = () => {
    if (hasPlus && usage.beta) setNote("You already have everything in Guía Plus during the beta. When we launch, you'll be able to lock in $39.99 a year for life.");
    else if (hasPlus) setNote("You already have Guía Plus. Upgrades to Family open very soon.");
    else setNote("Upgrades open very soon. We'll let you know the moment you can join.");
  };

  const limitTitle = reason === "ai" && !limit
    ? <>You've used this month's <em>AI uses</em></>
    : <>You have <em>{limit?.used ?? limit?.max} of {limit?.max}</em> {limit?.what}</>;
  const limitBody = reason === "ai" && !limit
    ? `Free includes ${usage?.limit || 10} a month, and they come back${usage?.resetsLabel ? ` on ${usage.resetsLabel}` : " next month"}. Plus gives you a generous monthly allowance.`
    : `Free keeps ${limit?.max} ${limit?.what}. Plus gives you as many as you like, and everything stays yours either way.`;

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label="Guía Plus" className="relative w-full sm:max-w-md bg-[#FAF9F6] rounded-t-3xl sm:rounded-3xl shadow-2xl border border-border max-h-[92vh] overflow-y-auto px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="w-9 h-1 rounded-full bg-border mx-auto mb-3" />
        <button onClick={onClose} aria-label="Close" className="absolute top-3 right-3 w-8 h-8 flex items-center justify-center text-muted-foreground"><X className="w-4 h-4" /></button>

        {step === "limit" ? (
          <div className="pt-1">
            <h3 className="font-heading text-[26px] leading-tight text-foreground mb-1.5 pr-8">{limitTitle}</h3>
            <p className="text-[14px] text-muted-foreground mb-4">{limitBody}</p>
            <button onClick={() => setStep("plans")} className="w-full rounded-full bg-[#3A352F] text-[#FAF9F6] py-3 text-[15px] font-medium mb-2">See Guía Plus</button>
            <button onClick={onClose} className="w-full rounded-full border border-border py-3 text-[14px] text-foreground">Not now</button>
          </div>
        ) : (
          <div>
            <Wordmark />
            <h3 className="font-heading text-[26px] leading-tight text-center text-foreground mt-2 mb-1">Everything that matters, <em>in one place.</em></h3>
            {founding && <p className="text-[12.5px] text-center text-[#8A5F27] bg-[#F3EDE6] rounded-xl px-3 py-2 my-3">Founding member · $39.99 a year, kept for life</p>}

            <div className="flex bg-[#EFE9DF] rounded-full p-[3px] my-3" role="group" aria-label="Billing">
              {[["Monthly", false], ["Yearly · save 30%", true]].map(([label, y]) => (
                <button key={label} onClick={() => setYearly(y)} aria-pressed={yearly === y}
                  className={`flex-1 rounded-full py-2 text-[13px] ${yearly === y ? "bg-white text-foreground font-medium" : "text-muted-foreground"}`}>{label}</button>
              ))}
            </div>

            <button onClick={() => setFamily(false)} aria-pressed={!family}
              className={`w-full text-left bg-white rounded-2xl mb-2.5 ${!family ? "border-2 border-[#3A352F] p-[13px]" : "border border-border p-3.5"}`}>
              <div className="flex justify-between items-baseline">
                <span className="font-heading text-[22px] text-foreground">Guía Plus</span>
                <span className="text-[15px] text-foreground">
                  {yearly && founding && <s className="text-[12px] text-[#8F7E74] mr-1">{money(PRICES.plus.year)}</s>}
                  <span className="font-medium">{yearly ? money(plusYear) : money(PRICES.plus.month)}</span>
                  <span className="text-[12px] text-muted-foreground"> {yearly ? "/ yr" : "/ mo"}</span>
                </span>
              </div>
              <p className="text-[12.5px] text-muted-foreground">Just you, everything unlocked</p>
            </button>
            <button onClick={() => setFamily(true)} aria-pressed={family}
              className={`w-full text-left bg-white rounded-2xl mb-3 ${family ? "border-2 border-[#3A352F] p-[13px]" : "border border-border p-3.5"}`}>
              <div className="flex justify-between items-baseline">
                <span className="font-heading text-[22px] text-foreground">Guía Family</span>
                <span className="text-[15px] text-foreground">
                  <span className="font-medium">{yearly ? money(PRICES.family.year) : money(PRICES.family.month)}</span>
                  <span className="text-[12px] text-muted-foreground"> {yearly ? "/ yr" : "/ mo"}</span>
                </span>
              </div>
              <p className="text-[12.5px] text-muted-foreground">Up to 6 people, each with their own space</p>
            </button>

            <ul className="mb-4 space-y-1.5">
              {PERKS.map((p) => (
                <li key={p} className="flex gap-2.5 text-[13.5px] text-foreground"><Check className="w-4 h-4 mt-0.5 text-[#A7773F] flex-shrink-0" aria-hidden="true" />{p}</li>
              ))}
            </ul>

            <p aria-live="polite" aria-atomic="true" className={note ? "text-[13px] text-foreground bg-[#F3E8D6] rounded-lg px-3 py-2 mb-3" : "sr-only"}>{note}</p>
            {note
              ? <button onClick={onClose} className="w-full rounded-full bg-[#3A352F] text-[#FAF9F6] py-3 text-[15px] font-medium">Got it</button>
              : <button onClick={go} className="w-full rounded-full bg-[#3A352F] text-[#FAF9F6] py-3 text-[15px] font-medium">Continue · {total}</button>}
            <p className="text-[11.5px] text-[#8F7E74] text-center mt-2.5">
              {yearly ? "Renews yearly" : "Renews monthly"}. Cancel any time in Settings.<br />
              <a href="https://myguia.app/terms" target="_blank" rel="noreferrer" className="underline">Terms</a> · <a href="https://myguia.app/privacy" target="_blank" rel="noreferrer" className="underline">Privacy</a>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

// Mounted once in App.jsx. Opens the sheet whenever openUpgrade() is called.
export default function UpgradeHost() {
  const [open, setOpen] = useState(null);
  const [usage, setUsage] = useState(null);
  useEffect(() => {
    const on = (e) => {
      setOpen({ ...(e.detail || {}), k: Date.now() });
      getAiUsage().then(setUsage).catch(() => {});
    };
    window.addEventListener(UPGRADE_EVENT, on);
    return () => window.removeEventListener(UPGRADE_EVENT, on);
  }, []);
  if (!open) return null;
  return <UpgradeSheet key={open.k} limit={open.limit} reason={open.reason} usage={usage} onClose={() => setOpen(null)} />;
}

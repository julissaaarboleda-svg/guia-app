import { useState } from "react";
import { Copy, Check, Plus, X, Trash2, IdCard, ChevronRight } from "lucide-react";
import { ent } from "@/lib/freshEntities";
import { toast } from "@/components/ui/use-toast";

// Business details, shown as a line under the business switcher: legal name, D-U-N-S, EIN, Texas taxpayer number,
// address, website, phone, plus any extra numbers. Each copies with one tap; the private
// numbers stay masked until "Show". Saved on the Business record as `details`.

const FIELDS = [
  { key: "legal_name", label: "Legal name", placeholder: "Julissa Arboleda LLC" },
  { key: "duns", label: "D-U-N-S", placeholder: "00-000-0000", mode: "numeric" },
  { key: "ein", label: "EIN", placeholder: "00-0000000", mode: "numeric", secret: true },
  { key: "tx_taxpayer", label: "Texas taxpayer no.", placeholder: "11 digits", mode: "numeric", secret: true },
  { key: "address", label: "Address", placeholder: "Street, city, state", multi: true },
  { key: "website", label: "Website", placeholder: "example.com", mode: "url" },
  { key: "phone", label: "Phone", placeholder: "(000) 000-0000", mode: "tel" },
];

const mask = (v) => { const s = String(v); const tail = s.replace(/\D/g, "").slice(-4) || s.slice(-4); return `•••••${tail}`; };

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    try {
      const t = document.createElement("textarea"); t.value = text; t.style.position = "fixed"; t.style.opacity = "0";
      document.body.appendChild(t); t.select(); const ok = document.execCommand("copy"); t.remove(); return ok;
    } catch { return false; }
  }
}

function Row({ label, value, secret, multi }) {
  const [shown, setShown] = useState(false);
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (await copyText(value)) { setCopied(true); setTimeout(() => setCopied(false), 1400); }
    else toast({ title: "Couldn't copy. Press and hold to select it instead." });
  };
  return (
    <div className="flex items-center gap-3 py-2.5 border-t border-border">
      <div className="flex-1 min-w-0">
        <p className="text-[10.5px] tracking-[0.12em] uppercase text-muted-foreground">{label}</p>
        <p className={`text-[15px] text-foreground mt-0.5 select-text ${multi ? "whitespace-pre-line leading-snug" : "truncate"}`}>
          {secret && !shown ? mask(value) : value}
          {secret && (
            <button type="button" onClick={() => setShown((s) => !s)} className="ml-2 text-[12px] text-[#A7773F]">{shown ? "Hide" : "Show"}</button>
          )}
        </p>
      </div>
      <button type="button" onClick={copy} aria-label={`Copy ${label}`} className="p-1.5 -mr-1.5 text-muted-foreground hover:text-foreground">
        {copied ? <Check className="w-[18px] h-[18px] text-[#A7773F]" strokeWidth={1.6} /> : <Copy className="w-[18px] h-[18px]" strokeWidth={1.5} />}
      </button>
    </div>
  );
}

function EditSheet({ business, onClose, onSaved }) {
  const d = business.details || {};
  const [vals, setVals] = useState(() => Object.fromEntries(FIELDS.map((f) => [f.key, d[f.key] || (f.key === "legal_name" ? business.name || "" : "")])));
  const [extra, setExtra] = useState(() => (d.extra || []).map((x) => ({ ...x })));
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (busy) return;
    setBusy(true);
    const details = Object.fromEntries(FIELDS.map((f) => [f.key, String(vals[f.key] || "").trim()]));
    details.extra = extra.map((x) => ({ label: String(x.label || "").trim(), value: String(x.value || "").trim() })).filter((x) => x.label || x.value);
    try {
      const u = await ent.Business.update(business.id, { details });
      onSaved({ ...business, ...u, details });
      onClose();
    } catch {
      toast({ title: "Couldn't save. Try again.", variant: "destructive" });
    } finally { setBusy(false); }
  };

  const input = "w-full rounded-xl border border-border bg-card px-3 py-2.5 text-[16px] md:text-[14px] text-foreground outline-none focus:border-[#3A352F]";

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative w-full sm:max-w-md max-h-[88vh] overflow-y-auto bg-background rounded-t-3xl sm:rounded-3xl border border-border p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="flex items-start justify-between mb-1">
          <h2 className="font-heading text-[22px] text-foreground leading-tight">Business details</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground" aria-label="Close"><X className="w-5 h-5" strokeWidth={1.5} /></button>
        </div>
        <p className="font-heading italic text-[15px] text-muted-foreground mb-4">Only you can see these.</p>

        <div className="space-y-3">
          {FIELDS.map((f) => (
            <label key={f.key} className="block">
              <span className="block text-[11.5px] text-muted-foreground mb-1">{f.label}</span>
              {f.multi
                ? <textarea rows={2} value={vals[f.key]} placeholder={f.placeholder} onChange={(e) => setVals((v) => ({ ...v, [f.key]: e.target.value }))} className={`${input} resize-none`} />
                : <input value={vals[f.key]} placeholder={f.placeholder} inputMode={f.mode === "numeric" ? "text" : f.mode} autoComplete="off" autoCapitalize={f.mode ? "off" : "words"}
                    onChange={(e) => setVals((v) => ({ ...v, [f.key]: e.target.value }))} className={input} />}
            </label>
          ))}

          {extra.map((x, i) => (
            <div key={i} className="gap-2 items-end" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1.3fr) auto" }}>
              <label className="block min-w-0">
                <span className="block text-[11.5px] text-muted-foreground mb-1">Name</span>
                <input value={x.label} placeholder="Bank account" onChange={(e) => setExtra((l) => l.map((y, j) => (j === i ? { ...y, label: e.target.value } : y)))} className={input} />
              </label>
              <label className="block min-w-0">
                <span className="block text-[11.5px] text-muted-foreground mb-1">Number</span>
                <input value={x.value} autoComplete="off" onChange={(e) => setExtra((l) => l.map((y, j) => (j === i ? { ...y, value: e.target.value } : y)))} className={input} />
              </label>
              <button type="button" onClick={() => setExtra((l) => l.filter((_, j) => j !== i))} aria-label="Remove" className="pb-3 text-muted-foreground hover:text-rose-400">
                <Trash2 className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>
          ))}
          <button type="button" onClick={() => setExtra((l) => [...l, { label: "", value: "" }])} className="inline-flex items-center gap-1 text-[13px] text-[#A7773F]">
            <Plus className="w-3.5 h-3.5" strokeWidth={1.8} /> Add a number
          </button>
        </div>

        <div className="flex items-center gap-2 mt-5">
          <button type="button" onClick={save} disabled={busy} className="px-5 py-2.5 rounded-full bg-[#3A352F] text-[#FAF9F6] text-sm font-medium disabled:opacity-60">{busy ? "Saving…" : "Save"}</button>
          <button type="button" onClick={onClose} className="px-4 py-2 text-muted-foreground text-sm hover:text-foreground">Cancel</button>
        </div>
      </div>
    </div>
  );
}

// One quiet line under the business switcher (D-U-N-S · EIN). Tap it to see every number,
// each with copy; Edit opens the form.
export default function BusinessDetailsStrip({ business, onBusinessChange }) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  if (!business) return null;
  const d = business.details || {};
  const rows = [
    ...FIELDS.filter((f) => String(d[f.key] || "").trim()).map((f) => ({ label: f.label, value: d[f.key], secret: f.secret, multi: f.multi })),
    ...(d.extra || []).filter((x) => x.value).map((x) => ({ label: x.label || "Number", value: x.value, secret: true })),
  ];
  const peek = [
    d.duns && `D-U-N-S ${d.duns}`,
    d.ein && `EIN •${String(d.ein).replace(/\D/g, "").slice(-4)}`,
    !d.duns && !d.ein && d.legal_name && d.legal_name,
  ].filter(Boolean).join(" · ");

  return (
    <>
      <button type="button" onClick={() => (rows.length ? setOpen(true) : setEditing(true))}
        className="mt-2.5 flex items-center gap-1.5 max-w-full text-left text-[12.5px] text-muted-foreground hover:text-foreground">
        <IdCard className="w-[15px] h-[15px] shrink-0" strokeWidth={1.5} />
        {rows.length ? <span className="truncate">{peek || "Business details"}</span> : <span>Add business details <span className="text-[#A7773F]">(D-U-N-S, EIN…)</span></span>}
        <ChevronRight className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={() => setOpen(false)} />
          <div className="relative w-full sm:max-w-md max-h-[88vh] overflow-y-auto bg-background rounded-t-3xl sm:rounded-3xl border border-border p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <div className="flex items-start gap-3 mb-2">
              <h2 className="font-heading text-[22px] text-foreground leading-tight flex-1">Business details</h2>
              <button type="button" onClick={() => { setOpen(false); setEditing(true); }} className="text-[13px] text-[#A7773F] pt-1">Edit</button>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="text-muted-foreground hover:text-foreground pt-0.5"><X className="w-5 h-5" strokeWidth={1.5} /></button>
            </div>
            <div className="bg-card border border-border rounded-2xl px-4 [&>div:first-child]:border-t-0">
              {rows.map((r, i) => <Row key={`${r.label}-${i}`} {...r} />)}
            </div>
          </div>
        </div>
      )}
      {editing && <EditSheet business={business} onClose={() => setEditing(false)} onSaved={onBusinessChange} />}
    </>
  );
}

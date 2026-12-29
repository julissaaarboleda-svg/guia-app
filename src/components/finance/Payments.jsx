import { useEffect, useRef, useState } from "react";
import { X, Check, ChevronRight, ChevronDown, Loader2, ImagePlus, Trash2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { ent } from "@/lib/freshEntities";
import DateInput from "@/components/DateInput";
import {
  PROVIDERS, FREQS, freqLabel, isPayLater, planInfo, buildSchedule, stepDate, allPayments, payPatch, dueLabel, shortDay, parseDay, todayIso, loanOwed,
} from "@/lib/payments";

const money = (n) => `$${(Number(n) || 0).toLocaleString(undefined, { minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2, maximumFractionDigits: 2 })}`;
const money0 = (n) => `$${Math.round(Number(n) || 0).toLocaleString()}`;
const field = "w-full bg-card border border-border rounded-xl px-3.5 py-2.5 text-[14px] text-foreground outline-none focus:border-[#A7773F]";
const lbl = "block text-[10.5px] font-semibold tracking-[0.14em] uppercase text-muted-foreground mb-1.5";
const chip = (on) => `px-3.5 py-1.5 rounded-full text-[12.5px] border transition-colors ${on ? "bg-[#3A352F] text-[#FAF9F6] border-[#3A352F]" : "border-border text-foreground bg-card"}`;

function useLockScroll() {
  useEffect(() => {
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);
}

export function Sheet({ title, onClose, children, footer }) {
  useLockScroll();
  return (
    <div className="fixed inset-0 z-[70] bg-black/30 flex items-end md:items-center justify-center" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full md:max-w-md bg-background rounded-t-3xl md:rounded-3xl max-h-[90dvh] flex flex-col">
        <div className="flex items-center justify-between px-5 pt-4 pb-1">
          <h2 className="font-heading text-[22px] text-foreground">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="w-8 h-8 rounded-full flex items-center justify-center text-muted-foreground hover:bg-secondary"><X className="w-4 h-4" /></button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-3">{children}</div>
        {footer && <div className="px-5 pt-2 border-t border-border" style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 16px)" }}>{footer}</div>}
      </div>
    </div>
  );
}

// A small "2 of 4" bar made of one segment per payment.
export function Segments({ made, count }) {
  const n = Math.min(count, 12);
  return (
    <span className="flex gap-[3px] items-center">
      {Array.from({ length: n }).map((_, i) => <span key={i} className="h-[3px] w-[18px] rounded-full" style={{ background: i < Math.round((made / count) * n) ? "#3A352F" : "#E8E2DA" }} />)}
    </span>
  );
}

// ---- One group on the Payments tab: a row that opens its list ----
export function Group({ icon: Icon, title, sub, open, onToggle, onAdd, children }) {
  return (
    <div>
      <button type="button" onClick={onToggle} aria-expanded={open} className="w-full bg-card border border-border rounded-2xl px-4 py-3 flex items-center gap-3 text-left">
        <Icon className="w-5 h-5 text-muted-foreground flex-shrink-0" strokeWidth={1.5} />
        <span className="flex-1 min-w-0"><span className="block text-[14.5px] text-foreground">{title}</span><span className="block text-[11.5px] text-muted-foreground truncate">{sub}</span></span>
        {open ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
      </button>
      {open && (
        <div className="mt-2">
          {children}
          {onAdd && <button type="button" onClick={onAdd} className="text-[13px] text-[#A7773F] px-1 py-2">+ Add</button>}
        </div>
      )}
    </div>
  );
}

// ---- Past due + next 30 days ----
export function PaymentsOverview({ items, onChanged }) {
  const [review, setReview] = useState(false);
  const [all, setAll] = useState(false);
  const pays = allPayments(items, 30);
  const late = pays.filter((p) => p.overdue);
  const soon = pays.filter((p) => !p.overdue);
  const owed = items.filter((i) => i.type === "loan").reduce((t, l) => t + Math.max(0, loanOwed(l)), 0);
  const shown = all ? soon : soon.slice(0, 5);
  return (
    <div className="space-y-3">
      {late.length > 0 && (
        <div className="rounded-2xl bg-[#F4E6E7] px-4 py-3 flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-[14px] text-[#6E4A4F]">{late.length} payment{late.length === 1 ? "" : "s"} past due · {money0(late.reduce((t, p) => t + p.amount, 0))}</p>
            <p className="text-[12px] text-[#8F5F65]">Did you already pay {late.length === 1 ? "it" : "these"}?</p>
          </div>
          <button onClick={() => setReview(true)} className="text-[12.5px] px-3.5 py-1.5 rounded-full bg-[#3A352F] text-[#FAF9F6] flex-shrink-0">Review</button>
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <div className="bg-card border border-border rounded-2xl px-3.5 py-3"><p className="text-[11.5px] text-muted-foreground">Next 30 days</p><p className="font-heading text-[20px] text-foreground leading-tight mt-0.5">{money0(soon.reduce((t, p) => t + p.amount, 0))}</p></div>
        <div className="bg-card border border-border rounded-2xl px-3.5 py-3"><p className="text-[11.5px] text-muted-foreground">Total owed</p><p className="font-heading text-[20px] text-foreground leading-tight mt-0.5">{money0(owed)}</p></div>
      </div>
      {soon.length > 0 && (
        <div>
          <p className={lbl}>Next 30 days</p>
          <div className="bg-card border border-border rounded-2xl divide-y divide-border/60">
            {shown.map((p) => {
              const d = parseDay(p.date);
              return (
                <div key={p.key} className="flex items-center gap-3 px-3.5 py-2.5">
                  <span className="w-9 text-center leading-tight flex-shrink-0"><span className="block text-[9.5px] tracking-wider uppercase text-muted-foreground">{d.toLocaleDateString("en-US", { month: "short" })}</span><span className="block font-heading text-[17px] text-foreground">{d.getDate()}</span></span>
                  <span className="flex-1 min-w-0"><span className="block text-[14px] text-foreground truncate">{p.name}</span><span className="block text-[11.5px] text-muted-foreground">{p.sub}</span></span>
                  <span className="text-[14px] text-foreground flex-shrink-0">{money(p.amount)}</span>
                </div>
              );
            })}
            {soon.length > 5 && <button onClick={() => setAll((v) => !v)} className="w-full py-2.5 text-[12.5px] text-muted-foreground">{all ? "Show fewer" : `Show all ${soon.length} ›`}</button>}
          </div>
        </div>
      )}
      {review && <PastDueSheet items={items} late={late} onClose={() => setReview(false)} onChanged={onChanged} />}
    </div>
  );
}

function PastDueSheet({ items, late, onClose, onChanged }) {
  const [hide, setHide] = useState([]);
  const [busy, setBusy] = useState(false);
  const rows = late.filter((p) => !hide.includes(p.key));
  const markPaid = async (list) => {
    setBusy(true);
    // Payments on the same loan share one schedule, so apply them one after another on a fresh copy.
    let local = items.map((i) => ({ ...i }));
    for (const p of list) {
      const patch = payPatch(local, p, true);
      if (!patch) continue;
      try { await ent.FinanceItem.update(p.id, patch); } catch { /* the reload shows what saved */ }
      local = local.map((i) => (i.id === p.id ? { ...i, ...patch } : i));
    }
    setHide((h) => [...h, ...list.map((p) => p.key)]);
    setBusy(false);
    onChanged && onChanged();
    if (list.length === rows.length) onClose();
  };
  return (
    <Sheet title="Did you pay these?" onClose={onClose}
      footer={rows.length > 1 && <button disabled={busy} onClick={() => markPaid(rows)} className="w-full h-12 rounded-full bg-[#3A352F] text-[#FAF9F6] text-[14.5px] inline-flex items-center justify-center gap-2">{busy && <Loader2 className="w-4 h-4 animate-spin" />}I paid all of them</button>}>
      <p className="text-[13px] text-muted-foreground mb-2">Mark what you've paid. Anything you leave stays past due.</p>
      <div className="divide-y divide-border/60">
        {rows.map((p) => (
          <div key={p.key} className="flex items-center gap-2.5 py-2.5">
            <span className="flex-1 min-w-0"><span className="block text-[14px] text-foreground truncate">{p.name}</span><span className="block text-[11.5px] text-[#8F5F65]">{shortDay(p.date)} · {money(p.amount)}</span></span>
            <button disabled={busy} onClick={() => markPaid([p])} className="text-[12.5px] px-3 py-1.5 rounded-full border border-border bg-card text-foreground inline-flex items-center gap-1"><Check className="w-3.5 h-3.5" />Paid</button>
            <button disabled={busy} onClick={() => setHide((h) => [...h, p.key])} className="text-[12.5px] px-2 py-1.5 text-muted-foreground">Not yet</button>
          </div>
        ))}
        {!rows.length && <p className="py-4 text-[13.5px] text-muted-foreground">All set.</p>}
      </div>
    </Sheet>
  );
}

// ---- Pay later plans ----
export function PayLaterList({ items, onEdit }) {
  const [all, setAll] = useState(false);
  const plans = items.filter(isPayLater).map((l) => ({ l, ...planInfo(l) }))
    .sort((a, b) => (!!a.next === !!b.next ? String(a.next?.date || a.last?.date).localeCompare(String(b.next?.date || b.last?.date)) : a.next ? -1 : 1));
  const active = plans.filter((p) => p.next);
  const done = plans.filter((p) => !p.next);
  const shown = all ? active : active.slice(0, 2);
  if (!plans.length) return <p className="text-[13px] text-muted-foreground px-1 py-1">No pay later plans yet. Add one, or read them from a screenshot of your app.</p>;
  const row = ({ l, made, count, left, next }) => (
    <button key={l.id} type="button" onClick={() => onEdit(l)} className="w-full text-left px-3.5 py-3">
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-[14px] text-foreground truncate">{l.name}{l.provider && <span className="text-[11.5px] text-muted-foreground"> · {l.provider}</span>}</span>
        <span className="text-[14px] text-foreground flex-shrink-0">{next ? <>{money(next.amount)} <span className="text-[12px] text-muted-foreground">{dueLabel(next)}</span></> : <span className="text-[12px] text-[#566033]">Paid off</span>}</span>
      </span>
      <span className="flex items-center gap-2 mt-1.5"><Segments made={made} count={count} /><span className="text-[11px] text-muted-foreground truncate">{made} of {count} · {freqLabel(l.frequency)}{left > 0 ? ` · ${money(left)} left` : ""}</span></span>
    </button>
  );
  return (
    <div className="bg-card border border-border rounded-2xl divide-y divide-border/60">
      {shown.map(row)}
      {active.length > 2 && <button onClick={() => setAll((v) => !v)} className="w-full py-2.5 text-[12.5px] text-muted-foreground">{all ? "Show fewer" : `Show ${active.length - 2} more ›`}</button>}
      {all && done.map(row)}
      {!active.length && done.map(row)}
    </div>
  );
}

const blank = () => ({ name: "", provider: "Four", other: "", total: "", count: 4, made: 1, frequency: "biweekly", next: "" });
const formOf = (l) => {
  const p = planInfo(l);
  return { name: l.name || "", provider: PROVIDERS.some((x) => x.k === l.provider) ? l.provider : l.provider ? "Other" : "Four", other: PROVIDERS.some((x) => x.k === l.provider) ? "" : (l.provider || ""), total: String(l.total_amount || p.schedule.reduce((t, x) => t + Number(x.amount || 0), 0) || ""), count: p.count || 4, made: p.made, frequency: l.frequency || "biweekly", next: p.next?.date || "" };
};

// Add or edit a plan. New plans can also be read from a screenshot of the pay later app.
export function PayLaterSheet({ plan, onClose, onSaved }) {
  const [f, setF] = useState(() => (plan ? formOf(plan) : blank()));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [reading, setReading] = useState(false);
  const [found, setFound] = useState(null); // plans read from a screenshot, each { ...form, on }
  const [showPays, setShowPays] = useState(false);
  const fileRef = useRef(null);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const provider = (x) => (x.provider === "Other" ? x.other.trim() : x.provider);
  const preview = (x) => {
    const total = Number(x.total), n = Number(x.count) || 0, m = Number(x.made) || 0;
    if (!(total > 0) || !n || !x.next) return "";
    const each = total / n, left = n - m;
    if (left <= 0) return "All paid.";
    const then = left > 1 ? stepDate(x.next, x.frequency, 1) : null;
    return `${money(Math.round(each * 100) / 100)} each · ${left} left${then ? ` · then ${shortDay(then)}` : ""} · done ${shortDay(stepDate(x.next, x.frequency, left - 1))}`;
  };
  const valid = (x) => x.name.trim() && Number(x.total) > 0 && Number(x.count) >= 1 && (Number(x.made) >= Number(x.count) || x.next);
  const dataOf = (x, old) => ({
    type: "loan", subtype: "pay_later", name: x.name.trim(), provider: provider(x) || null, frequency: x.frequency,
    total_amount: Number(x.total), monthly_payment: Math.round((Number(x.total) / Number(x.count)) * 100) / 100,
    schedule: buildSchedule({ total: x.total, count: x.count, made: x.made, freq: x.frequency, next: x.next || todayIso() }, old?.schedule || []),
    reduces_balance: true,
  });
  const save = async () => {
    if (!valid(f)) { setErr("Add the store, the total, and the next payment date."); return; }
    setBusy(true); setErr("");
    try {
      if (plan) await ent.FinanceItem.update(plan.id, dataOf(f, plan));
      else await ent.FinanceItem.create(dataOf(f));
      onSaved && onSaved(); onClose();
    } catch { setErr("Couldn't save. Check your connection and try again."); setBusy(false); }
  };
  const remove = async () => {
    if (!confirm(`Delete the ${plan.name} plan?`)) return;
    setBusy(true);
    try { await ent.FinanceItem.delete(plan.id); onSaved && onSaved(); onClose(); } catch { setBusy(false); }
  };
  const togglePay = async (id) => {
    const schedule = (plan.schedule || []).map((p) => (p.id === id ? { ...p, paid: !p.paid, held: p.paid ? true : false } : p));
    await ent.FinanceItem.update(plan.id, { schedule });
    plan.schedule = schedule;
    setF(formOf(plan));
    onSaved && onSaved();
  };
  const read = async (file) => {
    if (!file) return;
    setReading(true); setErr("");
    try {
      const res = await base44.integrations.Core.ImportFinanceFile({ file, mode: "paylater" });
      const list = (res.plans || []).map((p) => {
        const count = Number(p.payments_total) || 4, made = Math.min(count, Number(p.payments_made) || 0);
        const prov = PROVIDERS.find((x) => x.k.toLowerCase() === String(p.provider || "").toLowerCase());
        const freq = prov ? prov.freq : f.frequency;
        // Pay-in-4 takes the first payment at checkout, so the next one is `made` steps after the order date.
        let next = p.next_date || (p.order_date ? stepDate(p.order_date, freq, made) : "");
        while (next && next < todayIso()) next = stepDate(next, freq, 1);
        return { ...blank(), on: true, name: String(p.store || "").slice(0, 60), provider: prov ? prov.k : f.provider, total: String(p.total || ""), count, made, frequency: freq, next };
      }).filter((p) => p.name && Number(p.total) > 0);
      if (!list.length) setErr("No plans were found in that screenshot.");
      else setFound(list);
    } catch (e) { setErr(e?.message || "Couldn't read that screenshot."); }
    setReading(false);
  };
  const saveFound = async () => {
    const pick = found.filter((x) => x.on);
    if (pick.some((x) => !valid(x))) { setErr("Each plan needs its next payment date."); return; }
    setBusy(true); setErr("");
    try {
      for (const x of pick) await ent.FinanceItem.create(dataOf(x));
      onSaved && onSaved(); onClose();
    } catch { setErr("Couldn't save everything. Check your connection and try again."); setBusy(false); }
  };

  if (found) {
    const setOne = (i, k, v) => setFound((xs) => xs.map((x, j) => (j === i ? { ...x, [k]: v, ...(k === "provider" ? { frequency: PROVIDERS.find((p) => p.k === v)?.freq || x.frequency } : {}) } : x)));
    const n = found.filter((x) => x.on).length;
    return (
      <Sheet title={`Found ${found.length} plan${found.length === 1 ? "" : "s"}`} onClose={onClose}
        footer={<><button disabled={busy || !n} onClick={saveFound} className="w-full h-12 rounded-full bg-[#3A352F] text-[#FAF9F6] text-[14.5px] disabled:opacity-45 inline-flex items-center justify-center gap-2">{busy && <Loader2 className="w-4 h-4 animate-spin" />}Save {n} plan{n === 1 ? "" : "s"}</button>{err && <p className="text-[12.5px] text-[#8F5F65] mt-2 text-center">{err}</p>}</>}>
        <p className="text-[13px] text-muted-foreground mb-3">Check each one, especially the next payment date. Untick any you don't want.</p>
        <div className="space-y-3">
          {found.map((x, i) => (
            <div key={i} className={`bg-card border border-border rounded-2xl p-3.5 ${x.on ? "" : "opacity-50"}`}>
              <div className="flex items-center gap-2.5">
                <button onClick={() => setOne(i, "on", !x.on)} aria-label={x.on ? "Leave out" : "Include"} className={`w-[22px] h-[22px] rounded-full border flex items-center justify-center flex-shrink-0 ${x.on ? "bg-[#3A352F] border-[#3A352F]" : "border-[#CFC7B8]"}`}>{x.on && <Check className="w-3 h-3 text-white" strokeWidth={3} />}</button>
                <input value={x.name} onChange={(e) => setOne(i, "name", e.target.value)} aria-label="Store" className="flex-1 min-w-0 bg-transparent text-[15px] text-foreground outline-none" />
                <span className="text-[14px] text-foreground">{money(x.total)}</span>
              </div>
              {x.on && (
                <div className="mt-2.5 space-y-2">
                  <div className="flex gap-1.5 flex-wrap">{PROVIDERS.slice(0, 4).map((p) => <button key={p.k} onClick={() => setOne(i, "provider", p.k)} className={chip(x.provider === p.k)}>{p.k}</button>)}</div>
                  <div className="flex gap-1.5 flex-wrap">{FREQS.map(([k, l]) => <button key={k} onClick={() => setOne(i, "frequency", k)} className={chip(x.frequency === k)}>{l}</button>)}</div>
                  <div className="flex items-center gap-2">
                    <span className="text-[12.5px] text-muted-foreground flex-shrink-0">{x.made} of {x.count} paid · next</span>
                    <DateInput value={x.next} onChange={(e) => setOne(i, "next", e.target.value)} className={`${field} py-2`} />
                  </div>
                  {preview(x) && <p className="text-[11.5px] text-muted-foreground">{preview(x)}</p>}
                </div>
              )}
            </div>
          ))}
        </div>
      </Sheet>
    );
  }

  const info = plan ? planInfo(plan) : null;
  return (
    <Sheet title={plan ? plan.name || "Pay later plan" : "Add a pay later plan"} onClose={onClose}
      footer={<><button disabled={busy} onClick={save} className="w-full h-12 rounded-full bg-[#3A352F] text-[#FAF9F6] text-[14.5px] inline-flex items-center justify-center gap-2">{busy && <Loader2 className="w-4 h-4 animate-spin" />}Save</button>{err && <p className="text-[12.5px] text-[#8F5F65] mt-2 text-center">{err}</p>}</>}>
      {!plan && (
        <>
          <button onClick={() => fileRef.current?.click()} disabled={reading} className="w-full flex items-center gap-3 bg-card border border-dashed border-[#D9D0C4] rounded-2xl px-4 py-3 text-left mb-4">
            {reading ? <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /> : <ImagePlus className="w-5 h-5 text-muted-foreground" strokeWidth={1.5} />}
            <span className="flex-1"><span className="block text-[14px] text-foreground">{reading ? "Reading your screenshot…" : "Read from a screenshot"}</span><span className="block text-[11.5px] text-muted-foreground">Your orders screen in Four, Klarna or Afterpay</span></span>
          </button>
          <input ref={fileRef} type="file" accept="image/*,image/heic,image/heif,.heic,.heif" className="hidden" onChange={(e) => { read(e.target.files?.[0]); e.target.value = ""; }} />
        </>
      )}
      <div className="grid grid-cols-2 gap-2">
        <div className="col-span-2"><label className={lbl}>Store</label><input value={f.name} onChange={(e) => set("name")(e.target.value)} placeholder="Ulta Beauty" autoComplete="off" className={field} /></div>
        <div><label className={lbl}>Total</label><input type="number" inputMode="decimal" value={f.total} onChange={(e) => set("total")(e.target.value)} placeholder="44.26" autoComplete="off" className={field} /></div>
        <div><label className={lbl}>Payments</label>
          <div className="flex items-center gap-1.5">
            <select value={f.made} onChange={(e) => set("made")(Number(e.target.value))} aria-label="Payments made" className={`${field} px-2`}>{Array.from({ length: Number(f.count) + 1 }).map((_, i) => <option key={i} value={i}>{i}</option>)}</select>
            <span className="text-[12.5px] text-muted-foreground">of</span>
            <select value={f.count} onChange={(e) => { const c = Number(e.target.value); setF((x) => ({ ...x, count: c, made: Math.min(x.made, c) })); }} aria-label="Number of payments" className={`${field} px-2`}>{[2, 3, 4, 6, 8, 10, 12, 18, 24, 36].map((n) => <option key={n} value={n}>{n}</option>)}</select>
          </div>
        </div>
      </div>
      <p className={`${lbl} mt-4`}>Paid with</p>
      <div className="flex flex-wrap gap-1.5">
        {[...PROVIDERS.map((p) => p.k), "Other"].map((k) => <button key={k} onClick={() => setF((x) => ({ ...x, provider: k, frequency: PROVIDERS.find((p) => p.k === k)?.freq || x.frequency }))} className={chip(f.provider === k)}>{k}</button>)}
      </div>
      {f.provider === "Other" && <input value={f.other} onChange={(e) => set("other")(e.target.value)} placeholder="Name" autoComplete="off" className={`${field} mt-2`} />}
      <p className={`${lbl} mt-4`}>How often</p>
      <div className="flex flex-wrap gap-1.5">{FREQS.map(([k, l]) => <button key={k} onClick={() => set("frequency")(k)} className={chip(f.frequency === k)}>{l}</button>)}</div>
      {Number(f.made) < Number(f.count) && (
        <>
          <p className={`${lbl} mt-4`}>Next payment</p>
          <DateInput value={f.next} onChange={(e) => set("next")(e.target.value)} className={field} />
        </>
      )}
      {preview(f) && <p className="text-[12px] text-muted-foreground mt-2">{preview(f)}</p>}

      {plan && info && info.count > 0 && (
        <div className="mt-5">
          <button onClick={() => setShowPays((v) => !v)} className="w-full flex items-center justify-between text-[13px] text-foreground py-1">
            <span>Payments · {info.made} of {info.count} paid</span>{showPays ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
          </button>
          {showPays && (
            <div className="bg-card border border-border rounded-2xl divide-y divide-border/60 mt-1.5">
              {info.schedule.map((p) => (
                <div key={p.id} className="flex items-center gap-3 px-3.5 py-2.5">
                  <button onClick={() => togglePay(p.id)} aria-label={p.paid ? "Mark not paid" : "Mark paid"} className={`w-[20px] h-[20px] rounded-full border flex items-center justify-center flex-shrink-0 ${p.paid ? "bg-[#566033] border-[#566033]" : "border-[#CFC7B8]"}`}>{p.paid && <Check className="w-3 h-3 text-white" strokeWidth={3} />}</button>
                  <span className={`flex-1 text-[13.5px] ${p.paid ? "text-muted-foreground" : "text-foreground"}`}>{p.date ? shortDay(p.date) : "No date"}{p.held && !p.paid ? " · not paid" : ""}</span>
                  <span className="text-[13.5px] text-foreground">{money(p.amount)}</span>
                </div>
              ))}
            </div>
          )}
          <p className="text-[11.5px] text-muted-foreground mt-1.5">Payments mark themselves paid on their date. Tap one to change it.</p>
          <button onClick={remove} disabled={busy} className="mt-4 inline-flex items-center gap-1.5 text-[13px] text-[#8F5F65]"><Trash2 className="w-4 h-4" />Delete plan</button>
        </div>
      )}
    </Sheet>
  );
}

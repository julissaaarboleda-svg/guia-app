// Everything you pay, in one place: bills, subscriptions, loans and cards, and pay later plans.
// A pay later plan is a loan with subtype "pay_later", a provider, a frequency and a payment schedule.
import { isPaid, dueInfo, isCanceled } from "@/lib/financeHelpers";

export const PROVIDERS = [
  { k: "Four", freq: "biweekly" },
  { k: "Klarna", freq: "biweekly" },
  { k: "Afterpay", freq: "biweekly" },
  { k: "Affirm", freq: "monthly" },
  { k: "Zip", freq: "biweekly" },
  { k: "Sezzle", freq: "biweekly" },
  { k: "PayPal", freq: "biweekly" },
];
export const FREQS = [["biweekly", "Every 2 weeks"], ["monthly", "Monthly"], ["weekly", "Weekly"]];
export const freqLabel = (f) => (FREQS.find(([k]) => k === f) || FREQS[0])[1].toLowerCase();

export const isPayLater = (i) => i.type === "loan" && i.subtype === "pay_later";

const pad = (n) => String(n).padStart(2, "0");
export const isoOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayIso = () => isoOf(new Date());
export const parseDay = (iso) => { const [y, m, d] = String(iso || "").split("-").map(Number); return new Date(y, (m || 1) - 1, d || 1); };
export const shortDay = (iso) => parseDay(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const daysBetween = (a, b) => Math.round((parseDay(b) - parseDay(a)) / 86400000);

// Moves a date by n payments of the given frequency (n can be negative).
export function stepDate(iso, freq, n) {
  const d = parseDay(iso);
  if (freq === "monthly") {
    const day = d.getDate();
    const t = new Date(d.getFullYear(), d.getMonth() + n, 1);
    t.setDate(Math.min(day, new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate()));
    return isoOf(t);
  }
  d.setDate(d.getDate() + n * (freq === "weekly" ? 7 : 14));
  return isoOf(d);
}

const r2 = (n) => Math.round(Number(n) * 100) / 100;
const uid = () => Math.random().toString(36).slice(2, 9);

// count payments adding up to total; the first `made` are paid; payment made+1 falls on `next`.
// The last payment takes the rounding so the plan adds up exactly.
export function buildSchedule({ total, count, made, freq, next }, old = []) {
  const n = Math.max(1, Math.min(48, Math.round(Number(count) || 4)));
  const m = Math.max(0, Math.min(n, Math.round(Number(made) || 0)));
  const each = r2(Number(total) / n);
  const out = [];
  for (let i = 0; i < n; i++) {
    const amount = i === n - 1 ? r2(Number(total) - each * (n - 1)) : each;
    const date = next ? stepDate(next, freq, i - m) : null;
    out.push({ id: old[i]?.id || uid(), date, amount, paid: i < m });
  }
  return out;
}

const sum = (xs) => xs.reduce((t, p) => t + (Number(p.amount) || 0), 0);
const sched = (l) => (Array.isArray(l.schedule) ? [...l.schedule].sort((a, b) => String(a.date).localeCompare(String(b.date))) : []);

// What's left on a loan, card or plan.
export function loanOwed(l) {
  if (isPayLater(l)) return sum(sched(l).filter((p) => !p.paid));
  return l.payoff_amount != null && l.payoff_amount !== "" ? Number(l.payoff_amount) : (Number(l.total_amount) || 0) - (Number(l.amount_paid) || 0);
}

export function planInfo(l) {
  const s = sched(l);
  const unpaid = s.filter((p) => !p.paid);
  return { schedule: s, made: s.length - unpaid.length, count: s.length, left: sum(unpaid), next: unpaid[0] || null, last: s[s.length - 1] || null };
}

// Pay later payments mark themselves paid once their date has passed, unless you said you didn't pay one (held).
export function autoPaidPatches(items, today = todayIso()) {
  const out = [];
  for (const l of items) {
    if (!isPayLater(l) || !Array.isArray(l.schedule)) continue;
    let changed = false;
    const schedule = l.schedule.map((p) => {
      if (!p.paid && !p.held && p.date && p.date < today) { changed = true; return { ...p, paid: true, auto: true }; }
      return p;
    });
    if (changed) out.push({ id: l.id, schedule });
  }
  return out;
}

// Next renewal on or after today for a subscription.
function nextRenewal(sub, today) {
  if (!sub.renewal_date) return null;
  let d = sub.renewal_date;
  const f = sub.billing_cycle === "yearly" ? (x) => { const t = parseDay(x); t.setFullYear(t.getFullYear() + 1); return isoOf(t); }
    : sub.billing_cycle === "quarterly" ? (x) => stepDate(x, "monthly", 3)
    : sub.billing_cycle === "weekly" ? (x) => stepDate(x, "weekly", 1)
    : (x) => stepDate(x, "monthly", 1);
  for (let i = 0; i < 400 && d < today; i++) d = f(d);
  return d;
}

// Every payment from a year back up to `days` ahead. { key, kind, id, payId?, name, sub, date, amount, overdue }
export function allPayments(items, days = 30, today = todayIso()) {
  const end = stepDate(today, "weekly", 0);
  const endD = parseDay(end); endD.setDate(endD.getDate() + days);
  const to = isoOf(endD);
  const from = (() => { const d = parseDay(today); d.setFullYear(d.getFullYear() - 1); return isoOf(d); })();
  const out = [];
  const push = (x) => { if (x.date && x.date >= from && x.date <= to) out.push({ ...x, overdue: x.date < today }); };
  for (const i of items) {
    if (isCanceled(i)) continue;
    if (i.type === "bill") {
      if (isPaid(i)) continue;
      const info = dueInfo(i);
      if (info.date) push({ key: `b-${i.id}`, kind: "bill", id: i.id, name: i.name, sub: "bill", date: isoOf(info.date), amount: Number(i.amount) || 0 });
    } else if (i.type === "subscription") {
      const d = nextRenewal(i, today);
      if (d) push({ key: `s-${i.id}`, kind: "sub", id: i.id, name: i.name, sub: "renews", date: d, amount: Number(i.amount) || 0 });
    } else if (i.type === "loan") {
      const s = sched(i);
      if (s.length) {
        const pl = isPayLater(i);
        s.forEach((p, idx) => {
          if (p.paid) return;
          push({ key: `l-${i.id}-${p.id}`, kind: pl ? "paylater" : "loan", id: i.id, payId: p.id, name: i.name, sub: pl ? `${i.provider || "Pay later"} ${idx + 1} of ${s.length}` : i.subtype === "credit_card" ? "card" : "loan", date: p.date, amount: Number(p.amount) || 0 });
        });
      } else if (i.due_date && !i.paid) {
        push({ key: `l-${i.id}`, kind: "loan", id: i.id, name: i.name, sub: i.subtype === "credit_card" ? "card" : "loan", date: i.due_date, amount: Number(i.monthly_payment) || 0 });
      }
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
}

// The change that marks one payment paid (or not paid), for ent.FinanceItem.update(id, patch).
export function payPatch(items, pay, paid = true) {
  const item = items.find((i) => i.id === pay.id);
  if (!item) return null;
  if (pay.kind === "bill") return { paid, paid_month: paid ? `${todayIso().slice(0, 7)}` : null };
  if (pay.payId) return { schedule: (item.schedule || []).map((p) => (p.id === pay.payId ? { ...p, paid, held: !paid && isPayLater(item) ? true : p.held } : p)) };
  if (pay.kind === "loan") return { paid };
  return null;
}

export const dueLabel = (p, today = todayIso()) => {
  const n = daysBetween(today, p.date);
  if (n < 0) return `Overdue · ${shortDay(p.date)}`;
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  return shortDay(p.date);
};

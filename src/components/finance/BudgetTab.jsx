import { billInMonth } from "@/lib/financeHelpers";
import { useState, useEffect, useRef } from "react";
import { ent } from "@/lib/freshEntities";
import { ChevronLeft, ChevronRight, ChevronDown, Pencil, Trash2, X } from "lucide-react";
import BudgetChart from "@/components/finance/BudgetChart";
import { TopCard, TopStats, TopPill } from "@/components/finance/TopCard";
import { monthView, monthsWithData, throughLabel, monthOf } from "@/lib/spending";
import PurchasesSheet from "@/components/finance/PurchasesSheet";

const nk = (x) => String(x || "").toLowerCase().replace(/[^a-z0-9]/g, "");

function monthKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}
function formatMonth(date) {
  return date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
}
const fmt = (n) => `$${Number(n || 0).toLocaleString()}`;

const PRESET_CATEGORIES = [
  "Housing", "Utilities", "Groceries", "Dining", "Transportation",
  "Insurance", "Healthcare", "Personal", "Entertainment",
  "Savings", "Debt", "Subscriptions", "Education", "Gifts", "Other"
];
const CATEGORIES = [...PRESET_CATEGORIES.slice(0, -1), "Shopping", "Other"];

export default function BudgetTab() {
  const [monthDate, setMonthDate] = useState(new Date());
  const [buckets, setBuckets] = useState([]);
  const [income, setIncome] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({});
  const [editingIncome, setEditingIncome] = useState(false);
  const [incomeInput, setIncomeInput] = useState("");
  const [bills, setBills] = useState([]);
  const [fixedCollapsed, setFixedCollapsed] = useState(true);
  const [spendCollapsed, setSpendCollapsed] = useState(true);
  const [spendTo, setSpendTo] = useState(null);
  const jumped = useRef(false);
  const [showedLatest, setShowedLatest] = useState(false);
  const [statements, setStatements] = useState([]);
  const [carried, setCarried] = useState(null);
  const [sorting, setSorting] = useState(false);

  const mk = monthKey(monthDate);

  const load = async () => {
    const [allBuckets, allIncome, allBills, allSubs, allLoans, allStatements] = await Promise.all([
      ent.BudgetBucket.list("-created_date"),
      ent.MonthlyIncome.list("-created_date"),
      ent.FinanceItem.filter({ type: "bill" }),
      ent.FinanceItem.filter({ type: "subscription" }),
      ent.FinanceItem.filter({ type: "loan" }),
      ent.SpendingStatement.list().catch(() => []),
    ]);
    // Statements are usually for last month, so open on the latest month that has spending.
    if (!jumped.current) {
      jumped.current = true;
      const ms = monthsWithData(allStatements || []);
      const last = ms[ms.length - 1];
      // Open on this month; if its statement isn't in yet, offer the latest month that has one.
      if (last && !ms.includes(mk) && last < mk) setShowedLatest(last);

    }
    const view = monthView(allStatements || [], mk);
    setStatements(allStatements || []);
    // A bucket with no amount typed in takes its "spent" from the matching statement category.
    const manualBuckets = allBuckets.filter(b => b.month === mk).map(b => {
      if (!view || b.spent_manual || Number(b.spent_amount) > 0) return b;
      const c = view.categories.find(x => nk(x.name) === nk(b.name) || (b.category && nk(x.name) === nk(b.category)));
      return c ? { ...b, spent_amount: Math.round(c.total), _spentAuto: true } : b;
    });
    const manualNames = manualBuckets.map(b => b.name?.toLowerCase().trim());
    const fixedBills = allBills.filter(b => b.is_fixed && b.billing_cycle && b.billing_cycle !== "one_time" && billInMonth(b, mk));
    const billAutoBuckets = fixedBills
      .filter(b => !manualNames.includes(b.name?.toLowerCase().trim()))
      .map(b => ({
        id: `auto_${b.id}`,
        name: b.name,
        allocated_amount: b.amount || 0,
        spent_amount: b.amount || 0,
        is_fixed: true,
        due_day: b.due_day || null,
        category: b.category || "",
        month: mk,
        _auto: true,
      }));
    const activeSubs = allSubs.filter(s => !s.canceled_on).filter(s => !manualNames.includes(s.name?.toLowerCase().trim()));
    const subMonthlyTotal = activeSubs.reduce((sum, s) => {
      const amt = s.amount || 0;
      if (s.billing_cycle === "yearly") return sum + amt / 12;
      if (s.billing_cycle === "quarterly") return sum + amt / 3;
      if (s.billing_cycle === "weekly") return sum + amt * 4.33;
      return sum + amt;
    }, 0);
    const subAutoBuckets = activeSubs.length > 0 ? [{
      id: "auto_subs_aggregate",
      name: "Subscriptions",
      allocated_amount: Math.round(subMonthlyTotal),
      spent_amount: Math.round(subMonthlyTotal),
      is_fixed: true,
      due_day: null,
      category: "Subscriptions",
      month: mk,
      _auto: true,
    }] : [];
    const loanMonthly = allLoans.reduce((t, l) => {
      if (Array.isArray(l.schedule) && l.schedule.length) {
        return t + l.schedule.filter(p => String(p.date || "").slice(0, 7) === mk).reduce((a, p) => a + Number(p.amount || 0), 0);
      }
      return t + (l.paid ? 0 : Number(l.monthly_payment || 0));
    }, 0);
    const loanAutoBuckets = loanMonthly > 0 && !manualNames.includes("loans") ? [{
      id: "auto_loans_aggregate",
      name: "Loans",
      allocated_amount: Math.round(loanMonthly * 100) / 100,
      spent_amount: Math.round(loanMonthly * 100) / 100,
      is_fixed: true,
      due_day: null,
      category: "Loans",
      month: mk,
      _auto: true,
      _from: "loans",
    }] : [];
    const base = [...billAutoBuckets, ...subAutoBuckets, ...loanAutoBuckets, ...manualBuckets];
    // Statement spending with no bucket of its own joins the budget as an automatic line.
    // Housing, utilities, insurance and subscriptions are left out: they're already in fixed bills.
    const covered = ["Housing", "Utilities", "Insurance", "Subscriptions"];
    const spendAuto = view ? view.categories
      .filter(c => !covered.includes(c.name) && !base.some(b => nk(b.name) === nk(c.name) || (b.category && nk(b.category) === nk(c.name))))
      .map(c => ({
        id: `auto_spend_${nk(c.name)}`, name: c.name, allocated_amount: Math.round(c.total), spent_amount: Math.round(c.total),
        is_fixed: false, due_day: null, category: c.name, month: mk, _auto: true, _from: "statements",
      })) : [];
    setSpendTo(view ? view.to : null);
    setBuckets([...base, ...spendAuto]);
    const inc = allIncome.find(i => i.month === mk);
    setIncome(inc || null);
    // No income typed for this month yet: carry the last month that has one, so the plan doesn't read as all "over".
    const prior = inc ? null : allIncome.filter(i => i.month < mk && Number(i.amount) > 0).sort((a, b) => b.month.localeCompare(a.month))[0];
    setCarried(prior || null);
    setIncomeInput(inc?.amount?.toString() || "");
    setBills(fixedBills);
  };

  useEffect(() => { load(); }, [mk]);

  const changeMonth = (delta) => {
    setShowedLatest(false);
    const d = new Date(monthDate);
    d.setMonth(d.getMonth() + delta);
    setMonthDate(d);
  };

  const saveIncome = async () => {
    const amt = Number(incomeInput) || 0;
    if (income?.id) {
      await ent.MonthlyIncome.update(income.id, { amount: amt });
    } else {
      await ent.MonthlyIncome.create({ amount: amt, month: mk });
    }
    setEditingIncome(false);
    load();
  };

  const openAdd = () => {
    setForm({ name: "", allocated_amount: "", spent_amount: "", is_fixed: false, due_day: "", category: "", customCategory: "" });
    setEditingId(null);
    setShowForm(true);
  };

  const setLimit = (b) => {
    const preset = PRESET_CATEGORIES.includes(b.name);
    setForm({ name: b.name, allocated_amount: "", spent_amount: "", is_fixed: false, due_day: "", category: preset ? b.name : "__new__", customCategory: preset ? "" : b.name });
    setEditingId(null);
    setShowForm(true);
  };

  const openEdit = (b) => {
    setForm({
      name: b.name || "",
      allocated_amount: b.allocated_amount?.toString() || "",
      spent_amount: b.spent_amount?.toString() || "",
      is_fixed: b.is_fixed || false,
      due_day: b.due_day?.toString() || "",
      category: b.category || "",
      customCategory: "",
    });
    setEditingId(b.id);
    setShowForm(true);
  };

  const saveBucket = async () => {
    if (!form.name) return;
    const data = {
      name: form.name,
      allocated_amount: Number(form.allocated_amount) || 0,
      spent_amount: Number(form.spent_amount) || 0,
      spent_manual: Number(form.spent_amount) > 0,
      is_fixed: form.is_fixed,
      due_day: form.due_day ? Number(form.due_day) : null,
      category: form.category === "__new__" ? (form.customCategory || "") : (form.category || ""),
      month: mk,
    };
    if (editingId) {
      await ent.BudgetBucket.update(editingId, data);
    } else {
      await ent.BudgetBucket.create(data);
    }
    setShowForm(false);
    setEditingId(null);
    load();
  };

  const removeBucket = async (id) => {
    await ent.BudgetBucket.delete(id);
    load();
  };

  const incomeAmount = income?.amount || carried?.amount || 0;
  const carriedLabel = !income?.amount && carried ? new Date(Number(carried.month.slice(0, 4)), Number(carried.month.slice(5)) - 1, 1).toLocaleDateString("en-US", { month: "short" }) : "";
  const allocated = buckets.reduce((s, b) => s + (b.allocated_amount || 0), 0);
  const remaining = incomeAmount - allocated;
  const fixedAllocated = buckets.filter(b => b.is_fixed).reduce((s, b) => s + (b.allocated_amount || 0), 0);
  const allocPct = incomeAmount > 0 ? Math.min((allocated / incomeAmount) * 100, 100) : 0;
  const fixedBuckets = buckets.filter(b => b.is_fixed);
  const stmtBuckets = buckets.filter(b => b._from === "statements");
  const variableBuckets = buckets.filter(b => !b.is_fixed && b._from !== "statements");

  const BucketCard = ({ b }) => {
    const pct = b.allocated_amount > 0
      ? Math.min(((b.spent_amount || 0) / b.allocated_amount) * 100, 100)
      : 0;
    const left = (b.allocated_amount || 0) - (b.spent_amount || 0);
    return (
      <div className="bg-card border border-border rounded-2xl p-4">
        <div className="flex items-start justify-between gap-2 mb-2">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <p className="font-heading text-base text-foreground">{b.name}</p>
              {b._auto && <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#F0E6D6] text-[#8B6B3E] font-body">{b._from === "loans" ? "From loans" : b._from === "statements" ? "From statements" : "From bill"}</span>}
            </div>
            {b.category && nk(b.category) !== nk(b.name) && (
              <p className="text-xs text-muted-foreground">
                {b.category}{b.due_day ? ` · Day ${b.due_day}` : ""}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <span className="font-heading text-base text-foreground">{fmt(b.allocated_amount)}</span>
            {b._from === "statements" && (
              <button onClick={() => setLimit(b)} className="text-xs text-[#A7773F]">Set a limit</button>
            )}
            {!b._auto && (
              <>
                <button onClick={() => openEdit(b)} className="text-muted-foreground/60 hover:text-foreground transition-colors">
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => removeBucket(b.id)} className="text-muted-foreground/40 hover:text-rose-400 transition-colors">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>
        {!b._auto && (
          <>
            <div className="flex items-baseline gap-2 mb-1.5">
              <span className="text-sm text-foreground">{fmt(b.spent_amount)} of {fmt(b.allocated_amount)}</span>
              {b._spentAuto && <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#E4E9D5] text-[#566033] font-body">from statements</span>}
            </div>
            <div className="h-1.5 bg-muted rounded-full overflow-hidden mb-1.5">
              <div className={`h-full rounded-full transition-all duration-300 ${left < 0 ? "bg-destructive" : "bg-[#3A352F]"}`} style={{ width: `${pct}%` }} />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">{Math.round(pct)}% used</span>
              <span className={`text-xs ${left < 0 ? "text-[#8F5F65]" : "text-[#A7773F]"}`}>{left < 0 ? `${fmt(-left)} over` : `${fmt(left)} left`}</span>
            </div>
          </>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="font-heading text-[17px] text-foreground">Budget</h2>
        <button onClick={openAdd} className="font-body text-[13px] font-medium text-[#A7773F] px-1 py-1.5 hover:opacity-80 transition-opacity">+ Add bucket</button>
      </div>

      {/* Month navigator */}
      <div className="flex items-center justify-center gap-4">
        <button onClick={() => changeMonth(-1)} className="p-2 text-muted-foreground hover:text-foreground transition-colors">
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="font-heading text-foreground text-sm min-w-[120px] text-center">{formatMonth(monthDate)}</span>
        <button onClick={() => changeMonth(1)} className="p-2 text-muted-foreground hover:text-foreground transition-colors">
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {showedLatest && mk > showedLatest && (() => {
        const [yy, mm] = showedLatest.split("-").map(Number);
        const d = new Date(yy, mm - 1, 1);
        return <p className="text-[12px] text-muted-foreground text-center -mt-2">No {formatMonth(monthDate).split(" ")[0]} statement yet. <button onClick={() => { setShowedLatest(false); setMonthDate(d); }} className="text-[#A7773F]">See {d.toLocaleDateString("en-US", { month: "long" })} ›</button></p>;
      })()}

      {/* The month's plan */}
      <TopCard title={formatMonth(monthDate).split(" ")[0]} label={remaining < 0 ? "Planned over income" : "Left to plan"}>
        <div className="flex items-end justify-between gap-3 mt-2">
          <p className="font-heading fin-serif text-[46px] leading-[0.95]">{remaining < 0 ? "−" : ""}{fmt(Math.round(Math.abs(remaining) * 100) / 100)}</p>
          {incomeAmount > 0 && <TopPill>{Math.round((allocated / incomeAmount) * 100)}% planned</TopPill>}
        </div>
        <div className="h-[5px] rounded-full bg-[#A39489] mt-3.5 overflow-hidden"><div className="h-full rounded-full bg-[#FAF9F6] transition-all duration-300" style={{ width: `${allocPct}%` }} /></div>
        {editingIncome ? (
          <div className="flex items-center gap-2 mt-3.5 pt-3 border-t border-[#A39489]">
            <span className="text-[12px] text-[#EFE8DF]">Income</span>
            <input type="number" inputMode="decimal" value={incomeInput} onChange={e => setIncomeInput(e.target.value)} autoFocus aria-label="Monthly income"
              className="flex-1 min-w-0 bg-[#FAF9F6] text-[#3A352F] rounded-lg px-2.5 py-1.5 text-[15px] outline-none" />
            <button onClick={saveIncome} className="text-[12px] bg-[#FAF9F6] text-[#5E514A] px-3 py-1.5 rounded-full">Save</button>
            <button onClick={() => { setEditingIncome(false); setIncomeInput(income?.amount?.toString() || ""); }} className="text-[12px] text-[#EFE8DF]">Cancel</button>
          </div>
        ) : (
          <TopStats items={[
            { value: fmt(incomeAmount), label: carriedLabel ? `Income · from ${carriedLabel}` : "Income · edit", onClick: () => { setIncomeInput(String(incomeAmount || "")); setEditingIncome(true); } },
            { value: fmt(Math.round(allocated)), label: "Planned" },
            { value: fmt(Math.round(fixedAllocated)), label: "Bills & loans" },
          ]} />
        )}
      </TopCard>

      {/* Chart */}
      {buckets.length > 0 && <BudgetChart buckets={buckets} income={incomeAmount} onDetails={() => { try { document.getElementById("budget-buckets")?.scrollIntoView({ behavior: "smooth", block: "start" }); } catch { /* old browsers */ } }} />}

      {/* Fixed expenses */}
      <div id="budget-buckets" className="scroll-mt-40" />
      {fixedBuckets.length > 0 && (
        <div>
          <button type="button" onClick={() => setFixedCollapsed(c => !c)} className="flex items-center gap-1.5 w-full mb-2">
            {fixedCollapsed ? <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" /> : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />}
            <h3 className="text-[12px] text-muted-foreground">Bills and loans</h3>
            <span className="text-xs text-muted-foreground ml-auto">{fmt(fixedAllocated)}</span>
          </button>
          {!fixedCollapsed && (
            <div className="space-y-3">
              {fixedBuckets.map(b => <BucketCard key={b.id} b={b} />)}
            </div>
          )}
        </div>
      )}

      {/* Everyday spending from statements — one collapsed group */}
      {stmtBuckets.length > 0 && (
        <div>
          <button type="button" onClick={() => setSpendCollapsed(c => !c)} className="flex items-center gap-1.5 w-full mb-2">
            {spendCollapsed ? <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" /> : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />}
            <h3 className="text-[12px] text-muted-foreground">Everyday spending</h3>
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#E4E9D5] text-[#566033] font-body">from statements{throughLabel(spendTo) ? ` · ${throughLabel(spendTo)}` : ""}</span>
            <span className="text-xs text-muted-foreground ml-auto">{fmt(stmtBuckets.reduce((t, b) => t + (b.allocated_amount || 0), 0))}</span>
          </button>
          {!spendCollapsed && (
            <div className="bg-card border border-border rounded-2xl px-4 divide-y divide-border">
              {stmtBuckets.map(b => (
                <div key={b.id} className="flex items-center justify-between py-2.5">
                  <span className="text-[14px] text-foreground">{b.name}</span>
                  <span className="flex items-center gap-3">
                    <span className="text-[14px] text-foreground">{fmt(b.allocated_amount)}</span>
                    <button onClick={() => setLimit(b)} className="text-xs text-[#A7773F]">Set a limit</button>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {(() => {
        const other = stmtBuckets.find((b) => nk(b.name) === nk("Other"));
        if (!other || !(other.allocated_amount > 0)) return null;
        const n = statements.reduce((t, s) => t + (Array.isArray(s.rows) ? s.rows.filter((r) => monthOf(r.d) === mk && nk(r.c || "Other") === nk("Other")).length : 0), 0);
        return (
          <div className="bg-card border border-border rounded-2xl px-4 py-3 flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <p className="text-[14px] text-foreground">{fmt(other.allocated_amount)} is in Other</p>
              <p className="text-[11.5px] text-muted-foreground">{n ? `${n} purchase${n === 1 ? "" : "s"} not sorted yet` : "Purchases that didn't fit a category"}</p>
            </div>
            <button onClick={() => setSorting(true)} className="text-[12.5px] px-3.5 py-1.5 rounded-full border border-border text-foreground flex-shrink-0">Sort these</button>
          </div>
        );
      })()}
      {sorting && <PurchasesSheet statements={statements} monthKey={mk} category="Other" categories={CATEGORIES} onClose={() => setSorting(false)} onSaved={load} />}

      {/* Variable expenses */}
      {variableBuckets.length > 0 && (
        <div>
          <h3 className="text-[12px] text-muted-foreground mb-3">Variable expenses</h3>
          <div className="space-y-3">
            {variableBuckets.map(b => <BucketCard key={b.id} b={b} />)}
          </div>
        </div>
      )}

      {/* Empty state */}
      {buckets.length === 0 && (
        <div className="text-center py-10 text-muted-foreground bg-card border border-border rounded-2xl">
          <p className="font-heading text-base text-foreground">No budget buckets yet.</p>
          <p className="text-xs mt-1 px-6">Mark a bill as fixed and recurring to fill your budget automatically, or add a bucket.</p>
        </div>
      )}

      {/* Add/Edit form modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setShowForm(false)} />
          <div className="relative bg-card border border-border rounded-2xl p-6 w-full max-w-md space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-foreground">{editingId ? "Edit bucket" : "New budget bucket"}</h2>
              <button onClick={() => setShowForm(false)} className="text-muted-foreground hover:text-foreground">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-foreground mb-1">Name</label>
              <input
                value={form.name || ""}
                onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                placeholder="e.g., Rent, Groceries"
                autoFocus
                className="w-full bg-secondary border border-input rounded-lg px-3 py-2 text-foreground text-sm outline-none focus:border-ring"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-foreground mb-1">Allocated</label>
                <input type="number" value={form.allocated_amount || ""} onChange={e => setForm(f => ({ ...f, allocated_amount: e.target.value }))} placeholder="2000"
                  className="w-full bg-secondary border border-input rounded-lg px-3 py-2 text-foreground text-sm outline-none focus:border-ring" />
              </div>
              <div>
                <label className="block text-xs font-medium text-foreground mb-1">Spent</label>
                <input type="number" value={form.spent_amount || ""} onChange={e => setForm(f => ({ ...f, spent_amount: e.target.value }))} placeholder="0"
                  className="w-full bg-secondary border border-input rounded-lg px-3 py-2 text-foreground text-sm outline-none focus:border-ring" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-foreground mb-1">Due day (optional)</label>
                <input type="number" value={form.due_day || ""} onChange={e => setForm(f => ({ ...f, due_day: e.target.value }))} placeholder="15"
                  className="w-full bg-secondary border border-input rounded-lg px-3 py-2 text-foreground text-sm outline-none focus:border-ring" />
              </div>
              <div>
                <label className="block text-xs font-medium text-foreground mb-1">Category (optional)</label>
                <select
                  value={form.category === "__new__" ? "__new__" : form.category || ""}
                  onChange={e => setForm(f => ({ ...f, category: e.target.value, customCategory: e.target.value === "__new__" ? (f.customCategory || "") : "" }))}
                  className="w-full bg-secondary border border-input rounded-lg px-3 py-2 text-foreground text-sm outline-none focus:border-ring"
                >
                  <option value="">None</option>
                  {[...new Set([...PRESET_CATEGORIES, ...buckets.map(bk => bk.category).filter(Boolean)])].map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                  <option value="__new__">+ Add new category...</option>
                </select>
                {form.category === "__new__" && (
                  <input
                    value={form.customCategory || ""}
                    onChange={e => setForm(f => ({ ...f, customCategory: e.target.value }))}
                    placeholder="Enter category name"
                    autoFocus
                    className="w-full bg-secondary border border-input rounded-lg px-3 py-2 text-foreground text-sm outline-none focus:border-ring mt-2"
                  />
                )}
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
              <input type="checkbox" checked={form.is_fixed || false} onChange={e => setForm(f => ({ ...f, is_fixed: e.target.checked }))} className="rounded" />
              Fixed expense
            </label>
            <div className="flex gap-2">
              <button onClick={saveBucket} className="flex-1 bg-[#3A352F] text-[#FAF9F6] py-2 rounded-full font-heading text-sm hover:opacity-90 transition-opacity">
                {editingId ? "Save" : "Add"}
              </button>
              <button onClick={() => setShowForm(false)} className="px-4 py-2 text-muted-foreground text-sm hover:text-foreground transition-colors">Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
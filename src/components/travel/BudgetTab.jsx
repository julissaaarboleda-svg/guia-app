import { useState, useRef, useEffect } from "react";
import { Link } from "react-router-dom";
import { ent } from "@/lib/freshEntities";
import { Plus, Trash2, DollarSign, Edit2, Check, X, ChevronDown, Plane, Building2 } from "lucide-react";
import { getActivityType } from "./itinerary/activityTypes";
import { flightInfo } from "./itinerary/flightInfo";
import { tripRange } from "@/lib/tripDates";
import { getUsdRate, currencyCode } from "@/lib/countryInfo";
import { parseISO, differenceInCalendarDays } from "date-fns";
import { toast } from "sonner";
import DateInput from "@/components/DateInput";

const CATEGORIES = ["Flights", "Hotel", "Food", "Activities", "Transport", "Shopping", "Other"];

// Brand-friendly colors per category so each one always reads the same way.
const CATEGORY_COLORS = {
  Flights: "#A7773F",
  Hotel: "#5A6F45",
  Food: "#A77C81",
  Activities: "#8B6B3E",
  Transport: "#6B655D",
  Shopping: "#C9A86A",
  Other: "#B8AE9F",
};

const money = (n) => `$${Math.round(n).toLocaleString()}`;

// Flights and stays from the itinerary — the big costs, entered once.
function bookedItems(trip) {
  const out = [];
  (trip.itinerary || []).forEach((d, di) => (d.activities || []).forEach((a, ai) => {
    if (a._companionKey || /arrival|check-?out/i.test(a.activity || "")) return;
    const key = a.category === "flight" || a.category === "hotel" ? a.category : getActivityType(a).key;
    if (key !== "flight" && key !== "hotel") return;
    let label = a.name || a.activity || "";
    if (key === "flight") {
      const f = flightInfo(a);
      label = [f.airline, f.depCode && f.arrCode ? `${f.depCode} → ${f.arrCode}` : ""].filter(Boolean).join(" · ") || label || "Flight";
    }
    out.push({ di, ai, key, label, cost: Number(a.cost) || 0 });
  }));
  return out;
}

function BookedRow({ item, onSave }) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(item.cost ? String(item.cost) : "");
  const Icon = item.key === "flight" ? Plane : Building2;
  return (
    <div className="flex items-center gap-2.5 px-4 py-2.5">
      <Icon className="w-4 h-4 text-[#A7773F] flex-shrink-0" strokeWidth={1.7} />
      <span className="flex-1 min-w-0 text-[13px] text-foreground truncate">{item.label}</span>
      {editing ? (
        <span className="flex items-center gap-1">
          <input type="number" inputMode="decimal" value={val} onChange={(e) => setVal(e.target.value)} autoFocus placeholder="0"
            className="w-20 bg-muted border border-border rounded-lg h-8 px-2 text-[13px] text-right outline-none" />
          <button onClick={() => { onSave(Number(val) || 0); setEditing(false); }} className="w-8 h-8 rounded-full bg-[#3A352F] text-[#FAF9F6] flex items-center justify-center" aria-label="Save cost">
            <Check className="w-3.5 h-3.5" />
          </button>
        </span>
      ) : (
        <button onClick={() => setEditing(true)} className={`text-[13px] ${item.cost ? "text-foreground" : "text-muted-foreground"}`}>
          {item.cost ? money(item.cost) : "Add cost"}
        </button>
      )}
    </div>
  );
}

const fmtDay = (d) => {
  const dt = new Date(String(d).length === 10 ? `${d}T12:00:00` : d);
  return Number.isNaN(dt.getTime()) ? "" : dt.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

// One thin stacked bar + a legend, instead of four rings (several of them empty).
function SpendingBreakdown({ expenses, totalSpent }) {
  const totals = {};
  expenses.forEach((e) => { const c = e.category || "Other"; totals[c] = (totals[c] || 0) + (Number(e.amount) || 0); });
  const rows = Object.entries(totals).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  if (rows.length === 0) return null;
  return (
    <div className="bg-card border border-border rounded-2xl p-4">
      <h3 className="font-heading text-[17px] text-foreground mb-3">Where it's going</h3>
      <div className="flex h-2 rounded-full overflow-hidden gap-px bg-[#E7D9C6]">
        {rows.map(([label, amt]) => (
          <div key={label} style={{ width: `${(amt / totalSpent) * 100}%`, background: CATEGORY_COLORS[label] || CATEGORY_COLORS.Other }} />
        ))}
      </div>
      <div className="mt-3 space-y-1.5">
        {rows.map(([label, amt]) => (
          <div key={label} className="flex items-center gap-2 text-[13px]">
            <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: CATEGORY_COLORS[label] || CATEGORY_COLORS.Other }} />
            <span className="text-foreground flex-1">{label}</span>
            <span className="text-muted-foreground text-[12px]">{Math.round((amt / totalSpent) * 100)}%</span>
            <span className="text-foreground font-medium w-20 text-right">${amt.toLocaleString()}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function BudgetTab({ trip, onUpdate }) {
  const [form, setForm] = useState({ name: "", category: "Food", amount: "", date: "" });
  // Expenses can be typed in the local currency and are saved in dollars.
  const localCode = currencyCode(trip.explore_know?.know?.currency);
  const hasLocal = localCode && localCode !== "USD";
  const [inLocal, setInLocal] = useState(false);
  const [rate, setRate] = useState(null);
  useEffect(() => {
    if (!hasLocal) return;
    let alive = true;
    getUsdRate(localCode).then((r) => { if (alive) setRate(r); });
    return () => { alive = false; };
  }, [localCode, hasLocal]);
  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetInput, setBudgetInput] = useState(String(trip.budget_target || ""));
  const [expandedCats, setExpandedCats] = useState(new Set());
  const [showForm, setShowForm] = useState(false);
  // Latest trip + a save queue so two quick adds/removes can't overwrite each other.
  const latestRef = useRef(trip);
  latestRef.current = trip;
  const queueRef = useRef(Promise.resolve());
  const save = (compute) => {
    queueRef.current = queueRef.current
      .then(async () => {
        const patch = compute(latestRef.current);
        if (!patch) return;
        const result = await ent.Trip.update(trip.id, patch);
        if (result) { latestRef.current = result; onUpdate(result); }
      })
      .catch((err) => { console.error("Budget save failed:", err); toast.error("Couldn't save that change. Try again."); });
    return queueRef.current;
  };

  // A Finance money goal saving for this trip (optional, linked from either side).
  const [goal, setGoal] = useState(null);
  const [goalBusy, setGoalBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    ent.FinanceItem.list().then((list) => { if (alive) setGoal((list || []).find((x) => x.type === "savings_goal" && x.trip_id === trip.id) || null); }).catch(() => {});
    return () => { alive = false; };
  }, [trip.id]);
  const startSaving = async () => {
    setGoalBusy(true);
    try {
      const g = await ent.FinanceItem.create({ type: "savings_goal", goal_kind: "save", name: `${trip.title} trip`, trip_id: trip.id, target_amount: Number(trip.budget_target) || null, current_amount: 0, target_date: trip.start_date || null, notes: "" });
      setGoal(g);
      toast.success("Money goal created in Finance");
    } catch { toast.error("Couldn't create the goal. Try again."); }
    setGoalBusy(false);
  };

  const expenses = trip.expense_items || [];
  const budgetTarget = trip.budget_target || 0;
  const totalSpent = expenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const booked = bookedItems(trip);
  const bookedTotal = booked.reduce((s2, b) => s2 + b.cost, 0);
  const used = bookedTotal + totalSpent;
  const left = budgetTarget - used;
  const isOverBudget = budgetTarget > 0 && used > budgetTarget;
  // Daily allowance over the days still ahead.
  const { start: tStart, end: tEnd } = tripRange(trip);
  let daysLeft = 0;
  if (tStart && tEnd) {
    const today = new Date();
    const s0 = parseISO(tStart), e0 = parseISO(tEnd);
    const from = today > s0 ? today : s0;
    daysLeft = Math.max(0, differenceInCalendarDays(e0, from) + 1);
  }
  const perDay = daysLeft > 0 && left > 0 ? left / daysLeft : 0;

  const saveCost = (b, cost) => save((t) => {
    const itin = (t.itinerary || []).map((d) => ({ ...d, activities: [...(d.activities || [])] }));
    if (!itin[b.di]?.activities?.[b.ai]) return null;
    itin[b.di].activities[b.ai] = { ...itin[b.di].activities[b.ai], cost };
    return { itinerary: itin };
  });
  const localAmt = Number(form.amount) || 0;
  const usdPreview = inLocal && rate ? localAmt / rate : null;

  // Group expenses by category, keeping each item's original index so
  // "remove" still targets the right entry in the flat expense_items array.
  const expenseGroups = [];
  const groupMap = new Map();
  expenses.forEach((e, idx) => {
    const cat = e.category || "Other";
    if (!groupMap.has(cat)) {
      const group = { category: cat, items: [], total: 0 };
      groupMap.set(cat, group);
      expenseGroups.push(group);
    }
    const group = groupMap.get(cat);
    group.items.push({ ...e, idx });
    group.total += Number(e.amount) || 0;
  });
  expenseGroups.sort((a, b) => b.total - a.total);

  const toggleCategory = (cat) => {
    setExpandedCats((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat); else next.add(cat);
      return next;
    });
  };

  const saveBudget = async () => {
    const nextBudget = budgetInput ? Number(budgetInput) : null;
    await save(() => ({ budget_target: nextBudget }));
    setEditingBudget(false);
    // Linked money goal: ask before changing its target, never change it silently.
    if (goal && nextBudget && Number(goal.target_amount) !== nextBudget
      && window.confirm(`Update your "${goal.name}" money goal target to $${nextBudget.toLocaleString()} too?`)) {
      try { const g = await ent.FinanceItem.update(goal.id, { target_amount: nextBudget }); setGoal(g || { ...goal, target_amount: nextBudget }); } catch { /* keep as is */ }
    }
  };

  const addExpense = async () => {
    if (!form.name.trim() || !form.amount) return;
    let entry = { ...form, name: form.name.trim(), amount: Number(form.amount) };
    if (inLocal) {
      if (!rate) { toast.error("Today's rate isn't loaded yet. Try again in a moment."); return; }
      entry = { ...entry, amount: Math.round((Number(form.amount) / rate) * 100) / 100, local_amount: Number(form.amount), local_currency: localCode };
    }
    setForm({ name: "", category: form.category, amount: "", date: "" });
    setShowForm(false);
    await save((t) => ({ expense_items: [...(t.expense_items || []), entry] }));
  };

  const removeExpense = (idx) => save((t) => ({ expense_items: (t.expense_items || []).filter((_, i) => i !== idx) }));

  return (
    <div className="space-y-4 font-body">
      {/* Budget summary */}
      {editingBudget ? (
        <div className="bg-card border border-border rounded-2xl p-5">
          <label className="text-xs text-muted-foreground mb-1.5 block">Budget ($)</label>
          <div className="flex gap-2">
            <input
              type="number"
              value={budgetInput}
              onChange={e => setBudgetInput(e.target.value)}
              onKeyDown={e => e.key === "Enter" && saveBudget()}
              className="flex-1 bg-card border border-border rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-foreground/40"
              placeholder="0"
              autoFocus
            />
            <button onClick={saveBudget} className="flex items-center gap-1 bg-[#3A352F] text-[#FAF9F6] px-4 py-2 rounded-full text-xs font-medium hover:opacity-90 transition-colors">
              <Check className="w-3.5 h-3.5" /> Save
            </button>
            <button onClick={() => { setEditingBudget(false); setBudgetInput(String(trip.budget_target || "")); }} className="px-2 text-muted-foreground hover:text-foreground transition-colors">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : budgetTarget > 0 ? (
        <div className="bg-card border border-border rounded-2xl p-4">
          <div className="flex items-baseline justify-between">
            <span className="text-[12px] text-muted-foreground">{isOverBudget ? "Over budget by" : "Left to spend"}</span>
            <button onClick={() => setEditingBudget(true)} className="inline-flex items-center gap-1 text-[12px] text-muted-foreground hover:text-foreground">
              of {money(budgetTarget)} <Edit2 className="w-3 h-3" />
            </button>
          </div>
          <p className={`font-heading text-[30px] leading-tight ${isOverBudget ? "text-[#8F6368]" : "text-foreground"}`}>{money(Math.abs(left))}</p>
          <div className="h-1.5 bg-[#ECE6DC] rounded-full overflow-hidden flex mt-2">
            <div className="h-full bg-[#3A352F]" style={{ width: `${Math.min(100, (bookedTotal / budgetTarget) * 100)}%` }} />
            <div className="h-full bg-[#8C857E]" style={{ width: `${Math.max(0, Math.min(100 - (bookedTotal / budgetTarget) * 100, (totalSpent / budgetTarget) * 100))}%` }} />
          </div>
          <div className="flex gap-4 mt-2 text-[11.5px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-sm bg-[#3A352F]" /> Booked {money(bookedTotal)}</span>
            <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-sm bg-[#8C857E]" /> Spent {money(totalSpent)}</span>
          </div>
          {perDay > 0 && (
            <p className="mt-3 bg-[#F4EFE7] rounded-xl px-3 py-2 text-[12.5px] text-foreground">
              About <span className="font-medium">{money(perDay)} a day</span> for {daysLeft} day{daysLeft !== 1 ? "s" : ""}
            </p>
          )}
        </div>
      ) : (
        <div className="bg-card border border-border rounded-2xl p-4 text-center">
          <p className="font-heading text-[18px] text-foreground">Set a budget</p>
          <p className="text-[12.5px] text-muted-foreground mt-0.5">See what's left and how much you can spend each day.</p>
          {used > 0 && <p className="text-[12px] text-muted-foreground mt-1">So far: {money(bookedTotal)} booked · {money(totalSpent)} spent</p>}
          <button onClick={() => setEditingBudget(true)} className="mt-3 px-4 h-9 rounded-full bg-[#3A352F] text-[#FAF9F6] text-[13px] font-medium">Set budget</button>
        </div>
      )}

      {goal ? (
        <Link to="/finance?tab=savings_goal" className="flex items-center gap-3 bg-card border border-border rounded-2xl px-4 py-3">
          <span className="w-2.5 h-2.5 rounded-full bg-[#8F7E74] flex-shrink-0" />
          <span className="flex-1 min-w-0 text-[13.5px] text-foreground">Saving: ${Number(goal.current_amount || 0).toLocaleString()}{goal.target_amount ? ` of $${Number(goal.target_amount).toLocaleString()}` : ""}</span>
          <span className="text-[11.5px] text-muted-foreground">Money goal ›</span>
        </Link>
      ) : (
        <button type="button" onClick={startSaving} disabled={goalBusy} className="text-[12.5px] text-[#A7773F] disabled:opacity-60">
          {goalBusy ? "Creating…" : "+ Start saving for this trip"}
        </button>
      )}

      {booked.length > 0 && (
        <div>
          <p className="text-[10.5px] tracking-[0.12em] uppercase text-muted-foreground mb-1.5 px-1">From your itinerary</p>
          <div className="bg-card border border-border rounded-2xl divide-y divide-border/60">
            {booked.map((b) => <BookedRow key={`${b.di}-${b.ai}`} item={b} onSave={(c) => saveCost(b, c)} />)}
          </div>
        </div>
      )}

      {/* Add expense — collapsed until tapped */}
      {!showForm ? (
        <button
          onClick={() => setShowForm(true)}
          className="w-full flex items-center justify-center gap-1.5 bg-[#3A352F] text-[#FAF9F6] rounded-2xl py-3 text-sm font-medium hover:opacity-90"
        >
          <Plus className="w-4 h-4" strokeWidth={1.5} /> Add expense
        </button>
      ) : (
        <div className="bg-card border border-border rounded-2xl p-4 space-y-3">
          <h3 className="font-heading text-[17px] text-foreground">New expense</h3>
          <input
            placeholder="What was it?"
            value={form.name}
            onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
            onKeyDown={e => e.key === "Enter" && addExpense()}
            autoFocus
            className="w-full bg-card border border-border rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-foreground/40 transition-colors"
          />
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map(c => (
              <button key={c} type="button" onClick={() => setForm(f => ({ ...f, category: c }))}
                className={`px-3 py-1.5 rounded-full text-[12px] font-medium transition-colors ${form.category === c ? "bg-[#3A352F] text-[#FAF9F6]" : "border border-border text-muted-foreground"}`}>
                {c}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="relative">
              <input
                type="number"
                inputMode="decimal"
                placeholder={inLocal ? `Amount (${localCode})` : "Amount ($)"}
                value={form.amount}
                onChange={e => setForm(f => ({ ...f, amount: e.target.value }))}
                className={`w-full bg-card border border-border rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-foreground/40 ${hasLocal ? "pr-16" : ""}`}
              />
              {hasLocal && (
                <button type="button" onClick={() => setInLocal((v) => !v)}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 h-7 px-2.5 rounded-full bg-[#3A352F] text-[#FAF9F6] text-[11px] font-medium">
                  {inLocal ? localCode : "USD"}
                </button>
              )}
            </div>
            <DateInput
              value={form.date}
              onChange={e => setForm(f => ({ ...f, date: e.target.value }))}
              className="w-full bg-card border border-border rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-foreground/40"
            />
          </div>
          {inLocal && (
            <p className="text-[11.5px] text-muted-foreground -mt-1">
              {usdPreview != null ? `≈ $${usdPreview.toFixed(2)} at today's rate` : "Getting today's rate…"}
            </p>
          )}
          <div className="flex gap-2">
            <button
              onClick={addExpense}
              className="flex-1 flex items-center justify-center gap-1.5 bg-[#3A352F] text-[#FAF9F6] px-4 py-2.5 rounded-full text-sm font-medium hover:opacity-90 transition-colors"
            >
              <Plus className="w-4 h-4" strokeWidth={1.5} /> Add expense
            </button>
            <button onClick={() => { setShowForm(false); setForm({ name: "", category: form.category, amount: "", date: "" }); }} className="px-4 py-2 text-muted-foreground text-sm hover:text-foreground transition-colors">Cancel</button>
          </div>
        </div>
      )}

      <SpendingBreakdown expenses={expenses} totalSpent={totalSpent} />

      {/* Expense list — grouped by category, collapsed by default so a
          trip with many expenses doesn't turn into one long scroll. */}
      {expenses.length > 0 ? (
        <div className="bg-card border border-border rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-border flex items-center justify-between">
            <h3 className="font-heading text-[17px] text-foreground">Expenses</h3>
            <span className="text-xs text-muted-foreground">{expenses.length} items</span>
          </div>
          <div className="divide-y divide-border">
            {expenseGroups.map((group) => {
              const isOpen = expandedCats.has(group.category);
              return (
                <div key={group.category}>
                  <button
                    onClick={() => toggleCategory(group.category)}
                    className="w-full flex items-center justify-between px-4 py-3 hover:bg-secondary/40 transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      <ChevronDown className={`w-3.5 h-3.5 text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`} />
                      <span className="text-sm text-foreground font-medium">{group.category}</span>
                      <span className="text-xs text-muted-foreground">({group.items.length})</span>
                    </div>
                    <span className="text-sm font-semibold text-foreground">${group.total.toLocaleString()}</span>
                  </button>
                  {isOpen && (
                    <div className="divide-y divide-border/60 bg-muted/30">
                      {group.items.map((e) => (
                        <div key={e.idx} className="flex items-center gap-3 pl-9 pr-4 py-2.5">
                          <div className="flex-1 min-w-0">
                            <p className="text-sm text-foreground truncate">{e.name}</p>
                            {(e.date || e.local_amount) && (
                              <span className="text-xs text-muted-foreground">
                                {[e.date ? fmtDay(e.date) : "", e.local_amount ? `${Number(e.local_amount).toLocaleString()} ${e.local_currency}` : ""].filter(Boolean).join(" · ")}
                              </span>
                            )}
                          </div>
                          <span className="text-sm font-medium text-foreground flex-shrink-0">${Number(e.amount).toLocaleString()}</span>
                          <button onClick={() => removeExpense(e.idx)} className="text-muted-foreground hover:text-destructive transition-colors flex-shrink-0">
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="px-4 py-3 border-t border-border bg-muted flex justify-between items-center">
            <span className="text-sm font-medium text-foreground">Total spent</span>
            <span className="text-base font-bold text-foreground">${totalSpent.toLocaleString()}</span>
          </div>
        </div>
      ) : (
        <div className="text-center py-10 text-muted-foreground">
          <DollarSign className="w-8 h-8 mx-auto mb-2 opacity-30" />
          <p className="text-sm">No expenses yet. Add items above.</p>
        </div>
      )}
    </div>
  );
}

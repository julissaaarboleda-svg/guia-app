import { useState } from "react";
import { Plus, X, Check, Loader2 } from "lucide-react";
import Avatar from "@/components/social/Avatar";
import { planExtras, editPlan } from "@/lib/social";
import { planPeople, settleUp, money } from "@/lib/split";

// Add-ons for an event or plan: To-dos, Bring list, Budget (private, or split
// with guests), Notes. Nothing shows until the host adds it, so a plain
// dinner stays plain. The private budget lives on the host's own calendar
// event (ev); everything guests see lives on the plan.

const PARTS = [["todos", "To-dos"], ["bring", "Bring list"], ["budget", "Budget"], ["notes", "Notes"]];
const input = "flex-1 min-w-0 bg-card border border-border rounded-xl px-3 py-2 text-[13.5px] focus:outline-none focus:border-[#A7773F]";
const card = "bg-card border border-border/70 rounded-2xl px-3.5 py-3 mt-2.5";
const head = "text-[10.5px] font-semibold tracking-[0.14em] uppercase text-muted-foreground";
const uid = () => Math.random().toString(36).slice(2, 10);

function Face({ p, size = 22 }) {
  if (!p) return null;
  return p.outside
    ? <span className="rounded-full bg-[#E4DCCF] text-[#5A4630] flex items-center justify-center flex-shrink-0" style={{ width: size, height: size, fontSize: size * 0.42 }}>{String(p.name || "?")[0].toUpperCase()}</span>
    : <Avatar person={p.person || p} size={size} />;
}

function AddLine({ placeholder, onAdd, busy }) {
  const [v, setV] = useState("");
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (v.trim()) { onAdd(v.trim()); setV(""); } }} className="flex items-center gap-2 pt-2">
      <input value={v} onChange={(e) => setV(e.target.value)} placeholder={placeholder} maxLength={80} autoComplete="off" className={input} />
      <button type="submit" disabled={!v.trim() || busy} className={`px-3 py-2 rounded-xl text-[12.5px] font-medium ${v.trim() ? "bg-[#3A352F] text-white" : "bg-secondary text-muted-foreground"}`}>Add</button>
    </form>
  );
}

function Chips({ options, value, onChange, multi }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map(([v, l]) => {
        const on = multi ? (value || []).includes(v) : value === v;
        return <button key={v} type="button" onClick={() => onChange(multi ? (on ? value.filter((x) => x !== v) : [...(value || []), v]) : v)} className={`px-2.5 py-1 rounded-full text-[12px] border ${on ? "bg-[#3A352F] text-[#FAF9F6] border-[#3A352F]" : "bg-card border-border"}`}>{l}</button>;
      })}
    </div>
  );
}

export default function PlanExtras({ plan, meId, ev, onEv, toast }) {
  const [busy, setBusy] = useState(false);
  const [openTodo, setOpenTodo] = useState(null);
  const [costForm, setCostForm] = useState(null);
  const [note, setNote] = useState(plan.note || "");
  const x = plan.extras || {};
  const on = x.on || [];
  const host = !!plan.mine;
  const people = planPeople(plan);
  const inPeople = planPeople(plan, true);
  const byId = Object.fromEntries(people.map((p) => [p.id, p]));
  const nameOf = (id) => (id === meId ? "You" : byId[id]?.name || "Someone");

  const run = async (op, rest, ok) => {
    setBusy(true);
    try { await planExtras(plan.id, op, rest); if (ok) toast?.({ title: ok }); }
    catch (e) { toast?.({ title: e?.message || "Couldn't save. Try again." }); }
    finally { setBusy(false); }
  };

  // Guests only see parts that have something in them.
  const show = (k) => on.includes(k) && (host || (k === "todos" ? (x.todos || []).length : k === "bring" ? (x.bring || []).length : k === "budget" ? x.split && (x.costs || []).length : k === "notes" ? !!plan.note : false));
  const addable = host ? PARTS.filter(([k]) => !on.includes(k)) : [];

  const todos = x.todos || [];
  const bring = x.bring || [];
  const priv = ev?.budget_items || [];
  const target = Number(ev?.budget_target) || 0;
  const privTotal = priv.reduce((a, b) => a + (Number(b.amount) || 0), 0);
  const su = x.split ? settleUp(plan) : null;

  return (
    <div className="mt-1">
      {show("todos") && (
        <div className={card}>
          <div className="flex items-center justify-between"><p className={head}>To-dos{todos.length ? ` · ${todos.filter((t) => t.done).length} of ${todos.length}` : ""}</p>{host && !todos.length && <button type="button" onClick={() => run("off", { part: "todos" })} className="text-[11.5px] text-muted-foreground">Remove</button>}</div>
          {todos.map((t) => {
            const mineT = !t.assignee || t.assignee === meId || host;
            const a = t.assignee ? byId[t.assignee] : null;
            return (
              <div key={t.id} className="border-t border-border/50 first:border-t-0">
                <div className="flex items-center gap-2.5 py-2">
                  <button type="button" disabled={!mineT || busy} onClick={() => run("todoDone", { item: t.id, value: !t.done })} aria-label={t.done ? "Mark not done" : "Mark done"} className={`w-[18px] h-[18px] rounded-[5px] border flex items-center justify-center flex-shrink-0 ${t.done ? "bg-[#3A352F] border-[#3A352F]" : "border-[#CFC5B8]"} disabled:opacity-50`}>{t.done && <Check className="w-3 h-3 text-white" />}</button>
                  <span className={`flex-1 min-w-0 text-[13.5px] ${t.done ? "line-through text-muted-foreground" : "text-foreground"}`}>{t.text}</span>
                  <button type="button" disabled={!host} onClick={() => setOpenTodo(openTodo === t.id ? null : t.id)} className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground flex-shrink-0">
                    {t.due && <span>{new Date(`${t.due}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>}
                    {a ? <Face p={a} size={20} /> : <span>{host ? "Assign" : "Anyone"}</span>}
                  </button>
                </div>
                {host && openTodo === t.id && (
                  <div className="pb-2.5 space-y-2">
                    <Chips options={[["", "Anyone"], ...people.map((p) => [p.id, p.id === meId ? "Me" : p.name])]} value={t.assignee || ""} onChange={(v) => run("todoSet", { item: t.id, assignee: v || null })} />
                    <div className="flex items-center gap-2">
                      <span className="text-[12px] text-muted-foreground">Due</span>
                      <input type="date" value={t.due || ""} onChange={(e) => run("todoSet", { item: t.id, due: e.target.value || null })} className="bg-card border border-border rounded-xl px-2.5 py-1.5 text-[13px]" />
                      <button type="button" onClick={() => { setOpenTodo(null); run("delete", { list: "todos", item: t.id }); }} className="ml-auto text-[12px] text-[#9A4A3A]">Remove</button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          <AddLine placeholder="Add a to-do" busy={busy} onAdd={(text) => run("todoAdd", { text })} />
        </div>
      )}

      {show("bring") && (
        <div className={card}>
          <div className="flex items-center justify-between"><p className={head}>Bring list{bring.length ? " · guests can claim" : ""}</p>{host && !bring.length && <button type="button" onClick={() => run("off", { part: "bring" })} className="text-[11.5px] text-muted-foreground">Remove</button>}</div>
          {bring.map((b) => {
            const who = b.claimed ? byId[b.claimed] : null;
            return (
              <div key={b.id} className="flex items-center gap-2.5 py-2 border-t border-border/50 first:border-t-0">
                <span className="flex-1 min-w-0 text-[13.5px] text-foreground">{b.text}</span>
                {b.claimed ? (
                  <span className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
                    <Face p={who || { name: "?", outside: true }} size={20} />{nameOf(b.claimed)}
                    {(b.claimed === meId || host) && <button type="button" onClick={() => run("claim", { item: b.id, value: false })} aria-label="Let go" className="p-0.5"><X className="w-3 h-3" /></button>}
                  </span>
                ) : (
                  <button type="button" disabled={busy} onClick={() => run("claim", { item: b.id, value: true })} className="text-[12px] text-[#8A5F27]">I'll bring it</button>
                )}
                {(host || b.by === meId) && !b.claimed && <button type="button" onClick={() => run("delete", { list: "bring", item: b.id })} aria-label="Remove" className="p-0.5 text-muted-foreground"><X className="w-3.5 h-3.5" /></button>}
              </div>
            );
          })}
          <AddLine placeholder="Add something to bring" busy={busy} onAdd={(text) => run("bringAdd", { text })} />
        </div>
      )}

      {show("budget") && (
        <div className={card}>
          {!x.split ? (
            <>
              <div className="flex items-baseline justify-between">
                <p className={head}>Budget{host && !priv.length && <button type="button" onClick={() => run("off", { part: "budget" })} className="ml-2 normal-case tracking-normal font-normal text-[11.5px]">Remove</button>}</p>
                <span className="text-[13px] text-foreground">{money(privTotal)}{target ? <span className="text-muted-foreground"> of {money(target)}</span> : ""}</span>
              </div>
              {target > 0 && <span className="block h-[6px] rounded-full bg-[#EFE8DF] mt-2 overflow-hidden"><span className="block h-full rounded-full" style={{ width: `${Math.min(100, (privTotal / target) * 100)}%`, background: privTotal > target ? "#A0504A" : "#A7773F" }} /></span>}
              {ev ? (
                <>
                  {priv.map((c) => (
                    <div key={c.id} className="flex items-center gap-2 py-2 border-t border-border/50 first:border-t-0 mt-1 text-[13.5px]">
                      <span className="flex-1">{c.label}</span><span>{money(c.amount)}</span>
                      <button type="button" onClick={() => onEv({ budget_items: priv.filter((y) => y.id !== c.id) })} aria-label="Remove" className="p-0.5 text-muted-foreground"><X className="w-3.5 h-3.5" /></button>
                    </div>
                  ))}
                  <CostLine onAdd={(label, amount) => onEv({ budget_items: [...priv, { id: uid(), label, amount }] })} />
                  <div className="flex items-center gap-2 mt-2">
                    <span className="text-[12px] text-muted-foreground">Total budget</span>
                    <input type="number" inputMode="decimal" defaultValue={target || ""} onBlur={(e) => onEv({ budget_target: Number(e.target.value) || null })} placeholder="Optional" className="w-28 bg-card border border-border rounded-xl px-2.5 py-1.5 text-[13px]" />
                  </div>
                  <p className="text-[11.5px] text-muted-foreground mt-2">Only you see the budget.</p>
                </>
              ) : <p className="text-[12px] text-muted-foreground mt-1">Turn on Split costs to share costs with your guests.</p>}
              <button type="button" role="switch" aria-checked={false} onClick={() => run("split", { value: true }, "Costs are shared now")} className="w-full flex items-center gap-3 pt-3 mt-2 border-t border-border/50 text-left">
                <span className="flex-1 text-[13px]">Split costs<span className="block text-[11.5px] text-muted-foreground">Guests see shared costs and what they owe</span></span>
                <span className="w-10 h-6 rounded-full bg-[#DDD5CB] relative flex-shrink-0"><span className="absolute top-[3px] left-[3px] w-[18px] h-[18px] rounded-full bg-[#FAF9F6]" /></span>
              </button>
            </>
          ) : (
            <>
              <div className="flex items-baseline justify-between">
                <p className={head}>Costs · split {inPeople.length} ways</p>
                <span className="text-[13px]">{money(su.total)} total</span>
              </div>
              {(x.costs || []).map((c) => (
                <div key={c.id} className="flex items-center gap-2 py-2 border-t border-border/50 first:border-t-0 mt-1">
                  <span className="flex-1 min-w-0 text-[13.5px]">{c.label}<span className="block text-[11.5px] text-muted-foreground">Paid by {nameOf(c.paid_by).replace(/^You$/, "you")}{Array.isArray(c.share) ? ` · split ${c.share.length} ways` : ""}</span></span>
                  <span className="text-[13.5px]">{money(c.amount)}</span>
                  {(host || c.by === meId || c.paid_by === meId) && <button type="button" onClick={() => run("delete", { list: "costs", item: c.id })} aria-label="Remove" className="p-0.5 text-muted-foreground"><X className="w-3.5 h-3.5" /></button>}
                </div>
              ))}
              {costForm ? (
                <CostForm people={inPeople} meId={meId} host={host} busy={busy} onCancel={() => setCostForm(null)}
                  onSave={async (c) => { await run("costAdd", c); setCostForm(null); }} />
              ) : (
                <button type="button" onClick={() => setCostForm({})} className="flex items-center gap-1 pt-2 text-[12.5px] text-[#8A5F27]"><Plus className="w-3.5 h-3.5" />Add a cost</button>
              )}
              {su.moves.length > 0 && (
                <div className="mt-3 pt-2.5 border-t border-border/60">
                  <p className={head}>Settle up{su.each ? ` · ${money(su.each)} each` : ""}</p>
                  {su.moves.map((m) => {
                    const mineM = host || m.from === meId || m.to === meId;
                    return (
                      <div key={`${m.from}>${m.to}`} className="flex items-center gap-2 py-2">
                        <Face p={byId[m.from]} size={22} />
                        <span className={`flex-1 min-w-0 text-[13px] ${m.settled ? "line-through text-muted-foreground" : ""}`}>{m.from === meId ? `You owe ${nameOf(m.to)}` : `${nameOf(m.from)} owes ${m.to === meId ? "you" : nameOf(m.to)}`}</span>
                        <span className="text-[13px]">{money(m.amount)}</span>
                        {m.settled ? <button type="button" disabled={!mineM} onClick={() => run("settle", { from: m.from, to: m.to, value: false })} className="text-[11.5px] text-[#566033]">✓ Settled</button>
                          : mineM && <button type="button" onClick={() => run("settle", { from: m.from, to: m.to, value: true })} className="h-7 px-2.5 rounded-full border border-border text-[11.5px]">Paid</button>}
                      </div>
                    );
                  })}
                  <p className="text-[11px] text-muted-foreground mt-1">Guía only keeps track. Pay each other through Venmo, Zelle or cash as usual.</p>
                </div>
              )}
              {host && (
                <button type="button" onClick={() => { if (!(x.costs || []).length || window.confirm("Stop sharing costs? Shared costs stay saved and come back if you turn it on again.")) run("split", { value: false }); }} className="mt-2 text-[11.5px] text-muted-foreground">Stop splitting</button>
              )}
            </>
          )}
        </div>
      )}

      {show("notes") && (
        <div className={card}>
          <div className="flex items-center justify-between"><p className={head}>Notes</p>{host && !note && <button type="button" onClick={() => run("off", { part: "notes" })} className="text-[11.5px] text-muted-foreground">Remove</button>}</div>
          {host ? (
            <textarea value={note} onChange={(e) => setNote(e.target.value)} onBlur={async () => { if (note !== (plan.note || "")) { await editPlan(plan.id, { note }).catch(() => {}); onEv?.({ notes: note }); } }} rows={3} maxLength={240} placeholder="Anything people should know" className="w-full mt-1.5 bg-card border border-border rounded-xl px-3 py-2 text-[13.5px] focus:outline-none focus:border-[#A7773F] resize-none" />
          ) : <p className="text-[13.5px] text-foreground mt-1 whitespace-pre-wrap">{plan.note}</p>}
        </div>
      )}

      {addable.length > 0 && (
        <div className="mt-3">
          <p className={`${head} mb-1.5`}>Add to this event</p>
          <div className="flex flex-wrap gap-1.5">
            {addable.map(([k, l]) => (
              <button key={k} type="button" disabled={busy} onClick={() => run("on", { part: k })} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-dashed border-[#D9D0C4] bg-card text-[12px] text-muted-foreground">
                {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}{l}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function CostLine({ onAdd }) {
  const [l, setL] = useState(""); const [a, setA] = useState("");
  return (
    <form onSubmit={(e) => { e.preventDefault(); const n = Number(a); if (l.trim() && n > 0) { onAdd(l.trim().slice(0, 60), Math.round(n * 100) / 100); setL(""); setA(""); } }} className="flex items-center gap-2 pt-2">
      <input value={l} onChange={(e) => setL(e.target.value)} placeholder="Add a cost" autoComplete="off" className={input} />
      <input value={a} onChange={(e) => setA(e.target.value)} type="number" inputMode="decimal" placeholder="$" className="w-20 bg-card border border-border rounded-xl px-2.5 py-2 text-[13.5px]" />
      <button type="submit" className={`px-3 py-2 rounded-xl text-[12.5px] font-medium ${l.trim() && Number(a) > 0 ? "bg-[#3A352F] text-white" : "bg-secondary text-muted-foreground"}`}>Add</button>
    </form>
  );
}

function CostForm({ people, meId, host, busy, onSave, onCancel }) {
  const [label, setLabel] = useState(""); const [amount, setAmount] = useState("");
  const [paid, setPaid] = useState(meId); const [mode, setMode] = useState("all"); const [pick, setPick] = useState([]);
  const ok = label.trim() && Number(amount) > 0 && (mode === "all" || pick.length);
  return (
    <div className="mt-2 p-3 rounded-xl bg-[#F7F3EE] space-y-2.5">
      <div className="flex gap-2">
        <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="What was it?" autoComplete="off" className={input} />
        <input value={amount} onChange={(e) => setAmount(e.target.value)} type="number" inputMode="decimal" placeholder="$" className="w-24 bg-card border border-border rounded-xl px-2.5 py-2 text-[13.5px]" />
      </div>
      {host && <><p className={head}>Who paid</p><Chips options={people.map((p) => [p.id, p.id === meId ? "You" : p.name])} value={paid} onChange={setPaid} /></>}
      <p className={head}>Split between</p>
      <Chips options={[["all", "Everyone who's in"], ["pick", "Pick people"]]} value={mode} onChange={setMode} />
      {mode === "pick" && <Chips multi options={people.map((p) => [p.id, p.id === meId ? "You" : p.name])} value={pick} onChange={setPick} />}
      <div className="flex gap-2 pt-1">
        <button type="button" disabled={!ok || busy} onClick={() => onSave({ label: label.trim(), amount: Number(amount), paid_by: paid, share: mode === "all" ? "all" : pick })} className="flex-1 h-9 rounded-full bg-[#3A352F] text-[#FAF9F6] text-[13px] disabled:opacity-50">Add cost</button>
        <button type="button" onClick={onCancel} className="h-9 px-4 rounded-full border border-border text-[13px]">Cancel</button>
      </div>
    </div>
  );
}

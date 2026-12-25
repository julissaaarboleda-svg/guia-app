import { useEffect, useState } from "react";
import { Plus, X, Check } from "lucide-react";
import { ent } from "@/lib/freshEntities";
import { iso } from "@/lib/events";
import DateInput from "@/components/DateInput";
import { toast } from "@/components/ui/use-toast";

// A business event's to-do list. Each to-do is a Plan task tied to the event
// (business_entry_id), so ones with a deadline also show in Plan → Tasks and on
// the Calendar. Costs add up and go into the event's expense.
//
// Before the event is saved (draft), the list lives here and is saved with it.
export const todoCost = (list) => (list || []).reduce((s, t) => s + (Number(t.cost) || 0), 0);
const money = (n) => `$${(Math.round(n * 100) / 100).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
const today = () => iso(new Date());
const shortDate = (d) => { try { return new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" }); } catch { return d; } };

export default function EventTodos({ entryId, eventName, draft, setDraft, onCost }) {
  const live = !!entryId;
  const [items, setItems] = useState(live ? null : draft || []);
  const [text, setText] = useState("");
  const [due, setDue] = useState("");
  const [cost, setCost] = useState("");

  useEffect(() => {
    if (!live) return;
    ent.Task.filter({ business_entry_id: entryId }).then((t) => setItems((t || []).sort((a, b) => (a.due_date || "9").localeCompare(b.due_date || "9")))).catch(() => setItems([]));
  }, [entryId, live]);
  useEffect(() => { if (!live) setItems(draft || []); }, [draft, live]);

  const changed = (next) => { setItems(next); if (live) onCost?.(todoCost(next)); else setDraft?.(next); };

  const add = async () => {
    const t = text.trim(); if (!t) return;
    const row = { title: t, due_date: due || "", cost: cost ? Number(cost) : null, completed: false };
    setText(""); setDue(""); setCost("");
    if (!live) { changed([...(items || []), { ...row, _id: Math.random().toString(36).slice(2) }]); return; }
    try {
      const created = await ent.Task.create({ ...row, business_entry_id: entryId, description: eventName ? `For ${eventName}` : "", priority: "normal" });
      changed([...(items || []), created]);
    } catch { toast({ title: "Couldn't add that to-do. Try again.", variant: "destructive" }); }
  };
  const toggle = async (it) => {
    const next = (items || []).map((x) => (x === it ? { ...x, completed: !x.completed } : x));
    changed(next);
    if (live && it.id) ent.Task.update(it.id, { completed: !it.completed }).catch(() => {});
  };
  const remove = async (it) => {
    changed((items || []).filter((x) => x !== it));
    if (live && it.id) ent.Task.delete(it.id).catch(() => {});
  };

  const list = items || [];
  const done = list.filter((x) => x.completed).length;
  const total = todoCost(list);
  const field = "bg-card border border-border rounded-xl px-2.5 py-2 text-foreground text-[13px] outline-none focus:border-[#A7773F] min-w-0";

  return (
    <div>
      <p className="text-[10.5px] font-semibold tracking-[0.14em] uppercase text-muted-foreground mb-1.5">
        To do{list.length ? ` · ${done} of ${list.length} done` : ""}
      </p>
      {items === null && <p className="text-[12.5px] text-muted-foreground py-1">Loading…</p>}
      {list.map((it) => {
        const late = !it.completed && it.due_date && it.due_date < today();
        return (
          <div key={it.id || it._id} className="flex items-center gap-2 py-1.5 border-b border-border/60">
            <button type="button" onClick={() => toggle(it)} aria-label={it.completed ? "Mark not done" : "Mark done"}
              className={`w-[18px] h-[18px] rounded-[5px] flex items-center justify-center flex-shrink-0 ${it.completed ? "bg-[#8F7E74] text-white" : "border-[1.5px] border-[#CFC6B8]"}`}>
              {it.completed && <Check className="w-3 h-3" strokeWidth={3} />}
            </button>
            <span className={`flex-1 min-w-0 text-[13.5px] truncate ${it.completed ? "line-through text-muted-foreground" : "text-foreground"}`}>{it.title}</span>
            {it.due_date && <span className={`text-[11.5px] flex-shrink-0 ${late ? "bg-[#FBEFE6] text-[#A3463D] rounded-full px-2 py-0.5" : "text-muted-foreground"}`}>{shortDate(it.due_date)}</span>}
            {Number(it.cost) > 0 && <span className="text-[11.5px] text-muted-foreground flex-shrink-0">{money(Number(it.cost))}</span>}
            <button type="button" onClick={() => remove(it)} aria-label="Remove" className="p-0.5 text-muted-foreground/70 hover:text-foreground flex-shrink-0"><X className="w-3.5 h-3.5" /></button>
          </div>
        );
      })}
      <div className="grid grid-cols-[minmax(0,1fr)_104px_70px_34px] gap-1.5 mt-2">
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a task" className={field}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} />
        <DateInput value={due} onChange={(e) => setDue(e.target.value)} placeholder="Deadline" className={field} />
        <input type="number" inputMode="decimal" step="0.01" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="$ cost" className={field} />
        <button type="button" onClick={add} aria-label="Add task" className="bg-[#3A352F] text-white rounded-xl flex items-center justify-center"><Plus className="w-4 h-4" /></button>
      </div>
      {total > 0 && <p className="text-[12px] text-muted-foreground mt-2">To-do costs: <span className="text-foreground font-medium">{money(total)}</span> · added to this event's expense</p>}
    </div>
  );
}

import { useState } from "react";
import { MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { ent } from "@/lib/freshEntities";

const BUREAUS = ["TransUnion", "Experian", "Equifax"];
const fmtDate = (s) => (s ? new Date(`${String(s).slice(0, 10)}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "");
const rating = (n) => (n >= 740 ? "Very good" : n >= 670 ? "Good" : n >= 580 ? "Fair" : "Poor");
const withHistory = (item, score) => {
  const hist = Array.isArray(item.score_history) ? item.score_history : (item.score ? [{ score: item.score, date: (item.score_updated || item.created_date || new Date().toISOString()).slice(0, 10) }] : []);
  const today = new Date().toISOString().slice(0, 10);
  return { score, score_updated: today, score_history: [...hist.filter((h) => h.date !== today), { score, date: today }].slice(-24) };
};
const pctOf = (n) => Math.min(100, Math.max(0, ((n - 300) / 550) * 100));
const bureauOf = (c) => BUREAUS.find((b) => String(c.bureau || c.name || "").toLowerCase().includes(b.toLowerCase())) || c.bureau || c.name;

// One small taupe card per credit bureau, three across. A bureau without a score shows a dashed "+ Add" card.
export default function CreditCard({ items, onChange, onEdit, onDelete, editingId }) {
  const [upd, setUpd] = useState(null); // id (or "new:Bureau") being updated
  const [val, setVal] = useState("");
  const [menu, setMenu] = useState(null);
  const list = items.filter((i) => i.id !== editingId);
  const target = Math.max(0, ...items.map((i) => Number(i.target_score) || 0)) || null;
  const scores = list.map((i) => Number(i.score) || 0).filter(Boolean);
  const low = scores.length ? Math.min(...scores) : 0;
  const latest = list.map((i) => i.score_updated).filter(Boolean).sort().pop();
  const have = new Set(items.map(bureauOf));
  const missing = BUREAUS.filter((b) => !have.has(b));
  const cards = [...list.sort((a, b) => BUREAUS.indexOf(bureauOf(a)) - BUREAUS.indexOf(bureauOf(b))).map((c) => ({ c })), ...missing.map((b) => ({ add: b }))].slice(0, Math.max(3, list.length));

  const save = async (item) => {
    const v = Number(val);
    if (v >= 300 && v <= 850) { await ent.FinanceItem.update(item.id, withHistory(item, v)); onChange && onChange(); }
    setUpd(null);
  };
  const add = async (bureau) => {
    const v = Number(val);
    if (v >= 300 && v <= 850) {
      const today = new Date().toISOString().slice(0, 10);
      await ent.FinanceItem.create({ type: "credit_score", bureau, name: bureau, score: v, target_score: target || 750, score_updated: today, score_history: [{ score: v, date: today }] });
      onChange && onChange();
    }
    setUpd(null);
  };
  const scoreInput = (onSave) => (
    <div className="flex items-center justify-center gap-1 mt-2">
      <input type="number" inputMode="numeric" autoFocus value={val} onChange={(e) => setVal(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") onSave(); }} placeholder="Score" aria-label="New score"
        className="w-[56px] min-w-0 bg-[#FAF9F6] text-[#3A352F] rounded-lg px-1.5 py-1 text-[13px] text-center outline-none" />
      <button onClick={onSave} className="text-[11px] text-[#5E514A] bg-[#FAF9F6] rounded-full px-2 py-1">Save</button>
    </div>
  );

  return (
    <div>
      <div className="flex items-baseline justify-between px-0.5">
        <h3 className="font-heading text-[23px] leading-none text-foreground">Credit</h3>
        <p className="text-[11.5px] text-muted-foreground">{[target && `Target ${target}`, latest && fmtDate(latest)].filter(Boolean).join(" · ")}</p>
      </div>
      <div className="grid grid-cols-3 gap-2 mt-2.5">
        {cards.map(({ c, add: b }) => {
          if (b) {
            const k = `new:${b}`;
            return (
              <div key={k} className="rounded-2xl border border-dashed border-[#C6B3A2] bg-card px-2 py-3 text-center flex flex-col justify-center">
                <p className="text-[11.5px] text-muted-foreground truncate">{b}</p>
                <p className="font-heading fin-serif text-[30px] leading-none text-[#C6B3A2] mt-1">—</p>
                {upd === k
                  ? <div className="[&_input]:bg-secondary [&_button]:bg-[#3A352F] [&_button]:text-[#FAF9F6]">{scoreInput(() => add(b))}</div>
                  : <button onClick={() => { setUpd(k); setVal(""); }} className="text-[12px] text-[#A7773F] mt-2.5">+ Add</button>}
              </div>
            );
          }
          const sc = Number(c.score) || 0;
          const hist = Array.isArray(c.score_history) ? c.score_history : [];
          const prev = [...hist].reverse().find((h) => h.score !== sc);
          const delta = prev && sc ? sc - prev.score : null;
          return (
            <div key={c.id} className="relative rounded-2xl px-2 py-3 text-center text-[#FAF9F6] min-w-0" style={{ background: "linear-gradient(160deg, #8F7E74 0%, #7E6E64 100%)" }}>
              <button onClick={() => setMenu(menu === c.id ? null : c.id)} aria-label={`${bureauOf(c)} options`} className="absolute top-1.5 right-1.5 p-0.5 text-[#EFE8DF]"><MoreHorizontal className="w-3.5 h-3.5" /></button>
              {menu === c.id && (
                <>
                  <div className="fixed inset-0 z-[89]" onClick={() => setMenu(null)} />
                  <div className="absolute right-1 top-7 z-[90] bg-card text-foreground border border-border rounded-lg shadow-lg py-1 min-w-[120px] text-left">
                    <button onClick={() => { setMenu(null); onEdit(c); }} className="w-full flex items-center gap-2 text-left px-3 py-2 text-xs hover:bg-secondary"><Pencil className="w-3.5 h-3.5" /> Edit</button>
                    <button onClick={() => { setMenu(null); onDelete(c); }} className="w-full flex items-center gap-2 text-left px-3 py-2 text-xs text-[#8F5F65] hover:bg-secondary"><Trash2 className="w-3.5 h-3.5" /> Delete</button>
                  </div>
                </>
              )}
              <p className="text-[11.5px] text-[#EFE8DF] truncate px-3">{bureauOf(c)}</p>
              <p className="font-heading fin-serif text-[32px] leading-none mt-1">{sc || "—"}</p>
              <p className="text-[10.5px] text-[#EFE8DF] mt-1">{sc ? rating(sc) : "No score"}{delta ? ` · ${delta > 0 ? "▲" : "▼"}${Math.abs(delta)}` : ""}</p>
              {sc > 0 && (
                <div className="relative h-[3px] rounded-full bg-[#FAF9F6]/25 mt-2.5 mx-1">
                  <div className="h-full rounded-full bg-[#FAF9F6]" style={{ width: `${pctOf(sc)}%` }} />
                  {c.target_score && <span className="absolute -top-[3px] w-[1.5px] h-[9px] bg-[#3A352F]/50" style={{ left: `${pctOf(c.target_score)}%` }} />}
                </div>
              )}
              {upd === c.id ? scoreInput(() => save(c)) : <button onClick={() => { setUpd(c.id); setVal(""); }} className="text-[11.5px] underline underline-offset-2 decoration-[#C6B3A2] mt-2.5">Update</button>}
            </div>
          );
        })}
      </div>
      {target && low > 0 && <p className="text-[11.5px] text-muted-foreground text-center mt-2.5">{target > low ? `${target - low} points to go on your lowest score` : `Target of ${target} reached`}</p>}
    </div>
  );
}

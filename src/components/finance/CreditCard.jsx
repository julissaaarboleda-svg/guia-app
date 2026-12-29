import { useState } from "react";
import { MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { ent } from "@/lib/freshEntities";

const fmtDate = (s) => (s ? new Date(`${String(s).slice(0, 10)}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "");
const rating = (n) => (n >= 740 ? ["Very good", "bg-[#E4E9D5] text-[#566033]"] : n >= 670 ? ["Good", "bg-[#F3E8D6] text-[#8A5F27]"] : n >= 580 ? ["Fair", "bg-[#F3E8D6] text-[#8A5F27]"] : ["Poor", "bg-[#F4E6E7] text-[#8F5F65]"]);
const withHistory = (item, score) => {
  const hist = Array.isArray(item.score_history) ? item.score_history : (item.score ? [{ score: item.score, date: (item.score_updated || item.created_date || new Date().toISOString()).slice(0, 10) }] : []);
  const today = new Date().toISOString().slice(0, 10);
  return { score, score_updated: today, score_history: [...hist.filter((h) => h.date !== today), { score, date: today }].slice(-24) };
};

// Every credit score in one card: one column per bureau, side by side.
export default function CreditCard({ items, onChange, onEdit, onDelete, editingId }) {
  const [upd, setUpd] = useState(null); // id being updated
  const [val, setVal] = useState("");
  const [menu, setMenu] = useState(null);
  const list = items.filter((i) => i.id !== editingId);
  if (!list.length) return null;
  const target = Math.max(...list.map((i) => Number(i.target_score) || 0)) || null;
  const scores = list.map((i) => Number(i.score) || 0).filter(Boolean);
  const low = scores.length ? Math.min(...scores) : 0;
  const latest = list.map((i) => i.score_updated).filter(Boolean).sort().pop();
  const save = async (item) => {
    const v = Number(val);
    if (v >= 300 && v <= 850) { await ent.FinanceItem.update(item.id, withHistory(item, v)); onChange && onChange(); }
    setUpd(null);
  };
  return (
    <div className="bg-card border border-border rounded-2xl p-4">
      <div className="flex items-center justify-between">
        <p className="text-[12px] font-medium text-[#A7773F]">Credit</p>
        {target && <p className="text-[12px] text-muted-foreground">Target {target}</p>}
      </div>
      <div className={`grid gap-3 mt-2.5 ${list.length === 1 ? "grid-cols-1" : "grid-cols-2"}`}>
        {list.map((c) => {
          const sc = Number(c.score) || 0;
          const hist = Array.isArray(c.score_history) ? c.score_history : [];
          const prev = [...hist].reverse().find((h) => h.score !== sc);
          const delta = prev && sc ? sc - prev.score : null;
          const [rl, rc] = sc ? rating(sc) : ["", ""];
          return (
            <div key={c.id} className="min-w-0">
              <div className="flex items-center justify-between gap-1">
                <p className="text-[12px] text-muted-foreground truncate">{c.bureau || c.name}</p>
                <div className="relative">
                  <button onClick={() => setMenu(menu === c.id ? null : c.id)} aria-label={`${c.bureau || c.name} options`} className="p-0.5 text-muted-foreground/60"><MoreHorizontal className="w-4 h-4" /></button>
                  {menu === c.id && (
                    <>
                      <div className="fixed inset-0 z-[89]" onClick={() => setMenu(null)} />
                      <div className="absolute right-0 top-6 z-[90] bg-card border border-border rounded-lg shadow-lg py-1 min-w-[130px]">
                        <button onClick={() => { setMenu(null); onEdit(c); }} className="w-full flex items-center gap-2 text-left px-3 py-2 text-xs hover:bg-secondary"><Pencil className="w-3.5 h-3.5" /> Edit</button>
                        <button onClick={() => { setMenu(null); onDelete(c); }} className="w-full flex items-center gap-2 text-left px-3 py-2 text-xs text-[#8F5F65] hover:bg-secondary"><Trash2 className="w-3.5 h-3.5" /> Delete</button>
                      </div>
                    </>
                  )}
                </div>
              </div>
              <div className="flex items-baseline gap-1.5 mt-0.5">
                <span className="font-heading text-[26px] leading-none text-foreground">{sc || "—"}</span>
                {delta != null && delta !== 0 && <span className={`text-[11.5px] ${delta > 0 ? "text-[#566033]" : "text-[#8F5F65]"}`}>{delta > 0 ? "▲" : "▼"} {Math.abs(delta)}</span>}
              </div>
              {rl && <span className={`inline-block mt-1 text-[10.5px] px-1.5 py-0.5 rounded-full ${rc}`}>{rl}</span>}
              {sc > 0 && (
                <div className="relative h-1 rounded-full bg-muted mt-2">
                  <div className="h-full rounded-full bg-[#A7773F]" style={{ width: `${Math.min(100, Math.max(0, ((sc - 300) / 550) * 100))}%` }} />
                  {c.target_score && <span className="absolute -top-0.5 w-0.5 h-2 bg-foreground/50" style={{ left: `${Math.min(100, Math.max(0, ((c.target_score - 300) / 550) * 100))}%` }} />}
                </div>
              )}
              {upd === c.id ? (
                <div className="flex items-center gap-1.5 mt-2">
                  <input type="number" inputMode="numeric" autoFocus value={val} onChange={(e) => setVal(e.target.value)} placeholder="Score" aria-label={`New ${c.bureau || ""} score`} className="w-[72px] min-w-0 bg-secondary border border-input rounded-lg px-2 py-1 text-sm outline-none focus:border-ring" />
                  <button onClick={() => save(c)} className="text-[11.5px] text-[#FAF9F6] bg-[#3A352F] rounded-full px-2.5 py-1">Save</button>
                </div>
              ) : (
                <button onClick={() => { setUpd(c.id); setVal(""); }} className="text-[12px] text-[#A7773F] mt-2">+ Update</button>
              )}
            </div>
          );
        })}
      </div>
      <p className="text-[11.5px] text-muted-foreground mt-3">
        {target && low ? (target > low ? `${target - low} points to go on your lowest score` : `Target of ${target} reached`) : "Add a target to track progress"}{latest ? ` · updated ${fmtDate(latest)}` : ""}
      </p>
    </div>
  );
}

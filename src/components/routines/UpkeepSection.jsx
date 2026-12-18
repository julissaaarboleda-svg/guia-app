import { useState } from "react";
import { Check, ChevronDown, ListChecks } from "lucide-react";
import { ent } from "@/lib/freshEntities";
import UpkeepSheet, { Sheet } from "@/components/routines/UpkeepSheet";
import { STARTER, everyLabel, dueLabel, daysUntil, dueSoon, byDue, markDone, firstDue, shortDate } from "@/lib/upkeep";

const GROUPS = [["home", "Home upkeep", "#7D8A53"], ["me", "Every so often", "#A77C81"]];

// Things that repeat every few weeks, months or a year. Only what's due within a week shows;
// the rest folds into "Later". None of it counts toward today's steps or streaks.
export default function UpkeepSection({ items, setItems, reload, bare = false }) {
  const [openId, setOpenId] = useState(null);
  const [later, setLater] = useState({});
  const [starter, setStarter] = useState(false);
  const [picked, setPicked] = useState([]);
  const [justDone, setJustDone] = useState(null); // { id, prev }

  const save = async (u, patch) => {
    setItems((l) => l.map((x) => (x.id === u.id ? { ...x, ...patch } : x)));
    try { await ent.Upkeep.update(u.id, patch); } catch { reload(); }
  };
  const remove = async (u) => {
    setItems((l) => l.filter((x) => x.id !== u.id));
    try { await ent.Upkeep.delete(u.id); } catch { reload(); }
  };
  const done = (u) => {
    const prev = { last_done: u.last_done || null, next_due: u.next_due, history: u.history || [] };
    save(u, markDone(u));
    setJustDone({ id: u.id, prev });
    setTimeout(() => setJustDone((j) => (j && j.id === u.id ? null : j)), 5000);
  };
  const undo = () => { const u = items.find((x) => x.id === justDone?.id); if (u) save(u, justDone.prev); setJustDone(null); };

  const have = new Set(items.map((x) => x.name.toLowerCase()));
  const addPicked = async (names) => {
    const list = STARTER.filter((s) => names.includes(s.name));
    for (const s of list) {
      try {
        const c = await ent.Upkeep.create({ name: s.name, area: s.area, every: s.every, unit: s.unit, next_due: firstDue(), last_done: null, notes: "", history: [] });
        if (c?.id) setItems((l) => [...l.filter((x) => x.id !== c.id), c]);
      } catch { /* the rest still try */ }
    }
  };

  const open = items.find((x) => x.id === openId);
  return (
    <>
      {GROUPS.map(([area, title, color]) => {
        const all = items.filter((x) => (x.area || "home") === area).sort(byDue);
        if (!all.length) return null;
        const soon = all.filter((x) => dueSoon(x) || x.id === justDone?.id);
        const rest = all.filter((x) => !soon.includes(x));
        return (
          <div key={area} className="mb-3">
            <div className={`flex items-baseline justify-between mb-1.5 px-0.5 ${bare && area === "home" ? "hidden" : ""}`}>
              <h3 className="font-heading text-[16px] text-foreground">{title}</h3>
              {soon.length > 0 && <span className="text-[11.5px] text-[#A7773F]">Due soon · {soon.length}</span>}
            </div>
            {soon.length === 0 && <p className="text-[12.5px] text-muted-foreground px-0.5 mb-1.5">Nothing due this week.</p>}
            {soon.map((u) => {
              const d = daysUntil(u.next_due);
              const fresh = justDone?.id === u.id;
              return (
                <div key={u.id} className="flex items-stretch bg-card border border-border/70 rounded-2xl mb-1.5 overflow-hidden hover:border-[#A7773F]/40 transition-colors" style={{ borderLeft: `3px solid ${color}` }}>
                  <button type="button" onClick={() => setOpenId(u.id)} className="flex-1 min-w-0 text-left pl-3.5 pr-2 py-2.5">
                    <span className={`block font-heading text-[15px] truncate ${fresh ? "text-muted-foreground line-through decoration-[1px]" : "text-foreground"}`}>{u.name}</span>
                    <span className={`block text-[11px] mt-0.5 ${!fresh && d < 0 ? "text-[#A0504A]" : "text-muted-foreground"}`}>
                      {fresh ? `Done · next ${shortDate(u.next_due)}` : `${everyLabel(u)} · ${dueLabel(u)}${u.last_done ? ` · last ${shortDate(u.last_done)}` : ""}`}
                    </span>
                  </button>
                  {fresh ? (
                    <button type="button" onClick={undo} className="px-4 text-[12.5px] text-[#A7773F]">Undo</button>
                  ) : (
                    <button type="button" onClick={() => done(u)} aria-label={`Mark ${u.name} done`} className="px-3.5 flex items-center justify-center">
                      <span className="w-8 h-8 rounded-full flex items-center justify-center" style={{ border: `1.5px solid ${color}` }}>
                        <Check className="w-4 h-4" strokeWidth={2.2} style={{ color }} />
                      </span>
                    </button>
                  )}
                </div>
              );
            })}
            {rest.length > 0 && (
              <>
                <button type="button" onClick={() => setLater((l) => ({ ...l, [area]: !l[area] }))} aria-expanded={!!later[area]}
                  className="w-full flex items-center gap-1.5 px-0.5 py-1 text-left text-[12.5px] text-muted-foreground">
                  <ChevronDown className={`w-4 h-4 flex-shrink-0 transition-transform ${later[area] ? "rotate-180" : ""}`} />
                  <span className="truncate">Later · {later[area] ? `${rest.length}` : rest.slice(0, 3).map((x) => `${x.name} (${shortDate(x.next_due)})`).join(", ")}{!later[area] && rest.length > 3 ? "…" : ""}</span>
                </button>
                {later[area] && rest.map((u) => (
                  <button key={u.id} type="button" onClick={() => setOpenId(u.id)}
                    className="w-full flex items-center gap-2 bg-[#FBF8F3] border border-dashed border-border rounded-xl px-3.5 py-2 mb-1.5 text-left">
                    <span className="flex-1 min-w-0 truncate text-[13.5px] text-foreground">{u.name}</span>
                    <span className="text-[11px] text-muted-foreground flex-shrink-0">{everyLabel(u)} · {shortDate(u.next_due)}</span>
                  </button>
                ))}
              </>
            )}
          </div>
        );
      })}

      <button type="button" onClick={() => setStarter(true)} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#A7773F]">
        <ListChecks className="w-4 h-4" strokeWidth={1.8} />Add home upkeep
      </button>

      {open && <UpkeepSheet key={open.id} item={open} onSave={save} onDelete={remove} onClose={() => setOpenId(null)} />}

      {starter && (
        <Sheet label="Starter list" onClose={() => { setStarter(false); setPicked([]); }}>
          {(close) => (
            <div className="pb-2">
              <h2 className="font-heading text-[21px] text-foreground mt-1">Starter list</h2>
              <p className="text-[12.5px] text-muted-foreground mt-0.5">Tap to add. You can change how often later. Each starts a week from today.</p>
              {GROUPS.map(([area, title]) => (
                <div key={area} className="mt-3">
                  <p className="text-[10.5px] font-semibold tracking-[0.14em] uppercase text-muted-foreground mb-2">{title}</p>
                  <div className="flex flex-wrap gap-2">
                    {STARTER.filter((s) => s.area === area).map((s) => {
                      const already = have.has(s.name.toLowerCase());
                      const on = picked.includes(s.name);
                      return (
                        <button key={s.name} type="button" disabled={already} aria-pressed={on}
                          onClick={() => setPicked((p) => (on ? p.filter((x) => x !== s.name) : [...p, s.name]))}
                          className={`px-3 py-1.5 rounded-full text-[12.5px] border text-left ${already ? "border-border text-muted-foreground/60" : on ? "bg-[#2E2A27] border-[#2E2A27] text-[#F7F3EC]" : "border-border text-foreground"}`}>
                          {already ? "✓ " : on ? "✓ " : ""}{s.name} <span className={on ? "opacity-80" : "text-muted-foreground"}>· {everyLabel(s).replace("Every ", "").toLowerCase()}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
              <button type="button" disabled={!picked.length} onClick={() => { const names = [...picked]; close(); setTimeout(() => addPicked(names), 280); }}
                className="w-full h-11 rounded-xl bg-[#2E2A27] text-[#F7F3EC] text-[14px] mt-5 disabled:opacity-40">
                {picked.length ? `Add ${picked.length}` : "Pick a few"}
              </button>
            </div>
          )}
        </Sheet>
      )}
    </>
  );
}

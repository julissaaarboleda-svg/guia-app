import { useEffect, useState } from "react";
import { X, Check } from "lucide-react";
import Avatar from "@/components/social/Avatar";
import { socialCache, addPlanGuests } from "@/lib/social";

// The host adding people to a plan after it's made: Guía friends (they get an
// alert) and people not on Guía (added to the list; text them the plan).
export default function AddPeopleSheet({ plan, onClose, toast }) {
  const [shown, setShown] = useState(false);
  const [picked, setPicked] = useState([]);
  const [names, setNames] = useState([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => { requestAnimationFrame(() => setShown(true)); }, []);
  const close = () => { setShown(false); setTimeout(onClose, 220); };

  const already = new Set([plan.owner.id, ...plan.guests.map((g) => g.id)]);
  const friends = (socialCache()?.friends || []).filter((f) => !already.has(f.id));
  const addName = () => {
    const n = draft.trim().slice(0, 40);
    if (!n) return;
    if (!names.some((x) => x.toLowerCase() === n.toLowerCase())) setNames((v) => [...v, n]);
    setDraft("");
  };
  const total = picked.length + names.length + (draft.trim() ? 1 : 0);
  const save = async () => {
    const all = draft.trim() ? [...names, draft.trim().slice(0, 40)] : names;
    if (!picked.length && !all.length) { setErr("Pick a friend or add a name."); return; }
    setBusy(true); setErr("");
    try {
      await addPlanGuests(plan.id, picked, all);
      toast?.({ title: all.length ? "Added. Text the plan to anyone not on Guía." : "Invited" });
      close();
    } catch { setErr("That didn't go through. Try again."); setBusy(false); }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center">
      <div className={`absolute inset-0 bg-black/40 transition-opacity duration-200 ${shown ? "opacity-100" : "opacity-0"}`} onClick={close} />
      <div role="dialog" aria-modal="true" aria-label="Add people"
        className={`relative w-full sm:max-w-md bg-background rounded-t-3xl sm:rounded-3xl border border-border shadow-2xl max-h-[85vh] overflow-y-auto px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] transition-transform duration-200 ${shown ? "translate-y-0" : "translate-y-full sm:translate-y-4"}`}>
        <div className="w-9 h-1 rounded-full bg-border mx-auto mb-3" />
        <div className="flex items-center mb-3">
          <h3 className="font-heading text-[24px] leading-tight flex-1">Add people</h3>
          <button onClick={close} aria-label="Close" className="w-8 h-8 flex items-center justify-center text-muted-foreground"><X className="w-4 h-4" /></button>
        </div>
        {friends.length > 0 && (
          <>
            <p className="text-[10.5px] tracking-[0.16em] uppercase text-muted-foreground mb-2">Friends on Guía</p>
            <div className="flex flex-wrap gap-1.5 mb-4">
              {friends.map((f) => {
                const on = picked.includes(f.id);
                return (
                  <button key={f.id} type="button" aria-pressed={on} onClick={() => setPicked((p) => (on ? p.filter((x) => x !== f.id) : [...p, f.id]))}
                    className={`h-9 pl-1 pr-3 rounded-full border text-[13px] flex items-center gap-1.5 ${on ? "bg-[#3A352F] text-[#FAF9F6] border-[#3A352F]" : "bg-card border-border"}`}>
                    <Avatar person={f} size={26} />{f.first || f.name}{on && <Check className="w-3.5 h-3.5" />}
                  </button>
                );
              })}
            </div>
          </>
        )}
        <p className="text-[10.5px] tracking-[0.16em] uppercase text-muted-foreground mb-2">Not on Guía</p>
        <div className="flex gap-2 mb-2">
          <label htmlFor="ap-name" className="sr-only">Name</label>
          <input id="ap-name" value={draft} onChange={(e) => { setDraft(e.target.value); setErr(""); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addName(); } }} placeholder="Name" maxLength={40} aria-describedby="ap-err"
            className="flex-1 bg-card border border-border rounded-xl px-3.5 py-2.5 text-[15px] outline-none focus:border-foreground/40" />
          <button type="button" onClick={addName} className="px-4 rounded-full border border-border text-[13px]">Add</button>
        </div>
        {names.length > 0 && <div className="flex flex-wrap gap-1.5 mb-2">{names.map((n) => (
          <span key={n} className="h-8 pl-3 pr-1.5 rounded-full bg-[#F3EDE6] text-[13px] flex items-center gap-1">{n}<button type="button" aria-label={`Remove ${n}`} onClick={() => setNames((v) => v.filter((x) => x !== n))} className="w-5 h-5 flex items-center justify-center text-muted-foreground"><X className="w-3 h-3" /></button></span>
        ))}</div>}
        <p id="ap-err" aria-live="polite" className="text-[13px] text-rose-600 min-h-[18px]">{err}</p>
        <button type="button" onClick={save} disabled={busy} className="w-full rounded-full bg-[#3A352F] text-[#FAF9F6] py-3 text-[15px] font-medium mt-1">{busy ? "Adding…" : total ? `Invite ${total} ${total === 1 ? "person" : "people"}` : "Invite"}</button>
        <p className="text-[11.5px] text-muted-foreground text-center mt-2">Friends on Guía get an alert. Text the plan to anyone not on Guía.</p>
      </div>
    </div>
  );
}

import { useEffect, useState } from "react";
import { X, Check } from "lucide-react";
import { COLLECTION_ACCENTS } from "./collectionAccents";

const EMOJIS = ["🛒", "🍝", "🏡", "🧺", "🎁", "✈️", "💄", "🧴", "📚", "💼", "🌿", "🐾", "🎄", "✨", "💡", "❤️"];

// Make a collection from the Checklists side: name it, pick an emoji and a
// color, then choose which lists go in it. It's the same collection Notes uses.
export default function ChecklistGroupSheet({ open, lists = [], folders = [], preselect = [], nameOf, onClose, onCreate }) {
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("🛒");
  const [accent, setAccent] = useState("sand");
  const [picked, setPicked] = useState([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setName(""); setEmoji("🛒"); setAccent("sand"); setPicked(preselect); setBusy(false);
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!open) return null;

  const folderName = (id) => folders.find((f) => f.id === id)?.name;
  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const create = async () => {
    if (!name.trim() || busy) return;
    setBusy(true);
    try { await onCreate({ name: name.trim(), icon_type: "emoji", emoji, accent_color: accent }, picked); }
    catch { setBusy(false); }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black/30 flex items-end md:items-center justify-center" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full md:max-w-md bg-background rounded-t-3xl md:rounded-3xl max-h-[90dvh] flex flex-col">
        <div className="flex items-center justify-between px-5 pt-4 pb-1">
          <h2 className="font-heading text-[20px] text-foreground">New collection</h2>
          <button onClick={onClose} aria-label="Close" className="w-8 h-8 rounded-full flex items-center justify-center text-muted-foreground hover:bg-secondary"><X className="w-4 h-4" /></button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-3">
          <div className="flex gap-2 items-center mt-2">
            <span className="w-11 h-11 rounded-xl flex items-center justify-center text-[22px] flex-shrink-0" style={{ background: `${COLLECTION_ACCENTS[accent]}22` }}>{emoji}</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Like Groceries or Home" autoFocus
              className="flex-1 min-w-0 bg-card border border-border rounded-xl px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-[#A7773F]" />
          </div>
          <p className="text-[12px] text-muted-foreground mt-4 mb-1.5">Emoji</p>
          <div className="grid grid-cols-8 gap-1.5">
            {EMOJIS.map((e) => (
              <button key={e} type="button" onClick={() => setEmoji(e)} aria-label={`Use ${e}`} aria-pressed={emoji === e}
                className={`aspect-square rounded-xl text-[20px] flex items-center justify-center ${emoji === e ? "bg-[#A7773F]/15 ring-1 ring-[#A7773F]/40" : "bg-card"}`}>{e}</button>
            ))}
          </div>
          <p className="text-[12px] text-muted-foreground mt-4 mb-1.5">Color</p>
          <div className="flex gap-2.5">
            {Object.entries(COLLECTION_ACCENTS).map(([k, hex]) => (
              <button key={k} type="button" onClick={() => setAccent(k)} aria-label={k} aria-pressed={accent === k}
                className="w-7 h-7 rounded-full flex items-center justify-center" style={{ background: hex, outline: accent === k ? "2px solid #2E2A27" : "none", outlineOffset: 2 }}>
                {accent === k && <Check className="w-3.5 h-3.5 text-white" strokeWidth={3} />}
              </button>
            ))}
          </div>
          {lists.length > 0 && (
            <>
              <p className="text-[12px] text-muted-foreground mt-4 mb-1.5">Add checklists to it</p>
              <div className="bg-card border border-border rounded-2xl overflow-hidden">
                {lists.map((n, i) => {
                  const on = picked.includes(n.id);
                  const inF = n.folder_id && folderName(n.folder_id);
                  return (
                    <button key={n.id} type="button" onClick={() => toggle(n.id)} className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-left text-[13.5px] ${i ? "border-t border-border/60" : ""}`}>
                      <span className={`w-[18px] h-[18px] rounded-[5px] border flex items-center justify-center flex-shrink-0 ${on ? "bg-[#7D8A53] border-[#7D8A53] text-white" : "border-[#C9BBA8]"}`}>{on && <Check className="w-3 h-3" strokeWidth={3} />}</span>
                      <span className="flex-1 min-w-0 truncate">{nameOf(n)}</span>
                      {inF && <span className="text-[11px] text-muted-foreground flex-shrink-0">in {inF}</span>}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1.5">A list is in one collection at a time, so checking one moves it here.</p>
            </>
          )}
        </div>
        <div className="px-5 pt-2 border-t border-border" style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 16px)" }}>
          <button onClick={create} disabled={!name.trim() || busy} className="w-full bg-[#A7773F] text-[#F7F3EC] py-3 rounded-full text-sm font-medium disabled:opacity-50">
            {busy ? "Creating…" : name.trim() ? `Create ${name.trim()}` : "Create"}
          </button>
        </div>
      </div>
    </div>
  );
}

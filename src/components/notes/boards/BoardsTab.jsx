import { useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import { ent } from "@/lib/freshEntities";
import { toast } from "@/components/ui/use-toast";
import BoardCanvas from "./BoardCanvas";
import BoardEditor from "./BoardEditor";

// Notes → Boards: a grid of vision boards and a tile to start a new one.
export default function BoardsTab({ query = "", newSignal = 0, onCount }) {
  const [boards, setBoards] = useState(null);
  const [open, setOpen] = useState(null);
  const [naming, setNaming] = useState(null); // the new board's name while it's being typed

  useEffect(() => {
    let live = true;
    ent.VisionBoard.list("-updated_date", 100).then((b) => { if (live) setBoards(b || []); }).catch(() => { if (live) setBoards([]); });
    return () => { live = false; };
  }, []);
  useEffect(() => { if (boards) onCount?.(boards.length); }, [boards, onCount]);

  // New board: ask for its name first, then open it.
  const create = () => setNaming("");
  const confirmCreate = async () => {
    const title = (naming || "").trim() || "Vision board";
    setNaming(null);
    try {
      const b = await ent.VisionBoard.create({ title, bg: "charcoal", format: "phone", items: [] });
      setBoards((xs) => [b, ...(xs || [])]);
      setOpen(b);
    } catch { toast({ title: "Couldn't start a board. Try again.", variant: "destructive" }); }
  };
  // The page's "New" button.
  useEffect(() => { if (newSignal) create(); }, [newSignal]); // eslint-disable-line react-hooks/exhaustive-deps

  const q = query.trim().toLowerCase();
  const shown = (boards || []).filter((b) => !q || (b.title || "").toLowerCase().includes(q));

  return (
    <>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 pt-1 items-start">
        {shown.map((b) => (
          <button key={b.id} type="button" onClick={() => setOpen(b)} className="text-left">
            <BoardCanvas board={b} className="w-full rounded-2xl pointer-events-none" />
            <span className="block text-[13px] text-foreground mt-1.5 truncate">{b.title || "Vision board"}</span>
          </button>
        ))}
        {!q && (
          <button type="button" onClick={create}
            className="rounded-2xl border-[1.5px] border-dashed border-[#D8CDBE] bg-card flex flex-col items-center justify-center gap-1 text-[#A7773F] self-start" style={{ aspectRatio: "9 / 16" }}>
            <Plus className="w-5 h-5" /><span className="text-[13px]">New board</span>
          </button>
        )}
      </div>
      {boards && !shown.length && q && <p className="text-[13px] text-muted-foreground pt-2">No boards match "{query}".</p>}
      {naming !== null && (
        <div className="fixed inset-0 z-[78] bg-black/30 flex items-end md:items-center justify-center" onClick={() => setNaming(null)}>
          <div className="bg-background w-full md:max-w-sm rounded-t-3xl md:rounded-3xl p-5" style={{ paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom))" }} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-heading text-[18px]">Name your board</h3>
              <button type="button" onClick={() => setNaming(null)} aria-label="Close" className="p-1 text-muted-foreground"><X className="w-5 h-5" /></button>
            </div>
            <input autoFocus value={naming} onChange={(e) => setNaming(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") confirmCreate(); }}
              placeholder="2027, Colombia trip, dream home…" maxLength={60}
              className="w-full bg-card border border-border rounded-xl px-3 py-2.5 text-[16px] outline-none focus:border-[#A7773F]" />
            <button type="button" onClick={confirmCreate} className="mt-4 w-full bg-[#3A352F] text-[#FAF9F6] rounded-full py-2.5 text-[14px] font-medium">Create board</button>
          </div>
        </div>
      )}
      {open && (
        <BoardEditor board={open} onClose={() => setOpen(null)}
          onSaved={(b) => setBoards((xs) => (xs || []).map((x) => (x.id === b.id ? { ...x, ...b } : x)))}
          onDeleted={(id) => setBoards((xs) => (xs || []).filter((x) => x.id !== id))} />
      )}
    </>
  );
}

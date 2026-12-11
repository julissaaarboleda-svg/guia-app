import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { ent } from "@/lib/freshEntities";
import { toast } from "@/components/ui/use-toast";
import BoardCanvas from "./BoardCanvas";
import BoardEditor from "./BoardEditor";

// Notes → Boards: a grid of vision boards and a tile to start a new one.
export default function BoardsTab({ query = "", newSignal = 0, onCount }) {
  const [boards, setBoards] = useState(null);
  const [open, setOpen] = useState(null);

  useEffect(() => {
    let live = true;
    ent.VisionBoard.list("-updated_date", 100).then((b) => { if (live) setBoards(b || []); }).catch(() => { if (live) setBoards([]); });
    return () => { live = false; };
  }, []);
  useEffect(() => { if (boards) onCount?.(boards.length); }, [boards, onCount]);

  const create = async () => {
    try {
      const b = await ent.VisionBoard.create({ title: "Vision board", bg: "charcoal", items: [] });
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
      {open && (
        <BoardEditor board={open} onClose={() => setOpen(null)}
          onSaved={(b) => setBoards((xs) => (xs || []).map((x) => (x.id === b.id ? { ...x, ...b } : x)))}
          onDeleted={(id) => setBoards((xs) => (xs || []).filter((x) => x.id !== id))} />
      )}
    </>
  );
}

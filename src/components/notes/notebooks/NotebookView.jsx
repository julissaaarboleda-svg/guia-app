import { useRef } from "react";
import { ChevronLeft, Plus } from "lucide-react";
import NotebookCover from "./NotebookCover";
import { HandwriteThumb, pageDate, pageDateLabel } from "@/components/notes/HandwriteEditor";

// Inside a notebook: its pages as thumbnails, newest first, and a New page tile.
export const notebookPages = (notes, id) => notes
  .filter((n) => n.note_type === "handwrite" && n.notebook_id === id)
  .sort((a, b) => new Date(pageDate(b) || 0) - new Date(pageDate(a) || 0));

export default function NotebookView({ notebook, pages, onBack, onOpenPage, onNewPage, onEditCover, onPageMenu }) {
  // Press and hold a page for its menu (iPhone doesn't send a right-click).
  const hold = useRef({ t: null, held: false });
  const startHold = (p) => { hold.current.held = false; clearTimeout(hold.current.t); hold.current.t = setTimeout(() => { hold.current.held = true; onPageMenu?.(p); }, 500); };
  const stopHold = () => clearTimeout(hold.current.t);
  return (
    <div className="fixed inset-0 z-[60] bg-background flex flex-col">
      <div className="flex items-center gap-3 px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-3 border-b border-border/60">
        <button type="button" onClick={onBack} aria-label="Back" className="p-1 -ml-1.5 text-foreground"><ChevronLeft className="w-5 h-5" /></button>
        <NotebookCover notebook={notebook} width={34} />
        <div className="flex-1 min-w-0">
          <p className="font-heading text-[19px] text-foreground truncate leading-tight">{notebook.name}</p>
          <p className="font-body text-[11.5px] text-muted-foreground">{pages.length} {pages.length === 1 ? "page" : "pages"} · {{ lined: "Lined", dots: "Dots", blank: "Blank" }[notebook.paper] || "Lined"}</p>
        </div>
        <button type="button" onClick={onEditCover} className="text-[12.5px] border border-border rounded-full px-3 py-1.5">Cover</button>
      </div>
      <div className="flex-1 overflow-y-auto px-4 py-4">
        <div className="grid grid-cols-3 gap-3 max-w-xl mx-auto">
          <button type="button" onClick={onNewPage}
            className="aspect-[4/5] rounded-lg border border-dashed border-[#CDBFA8] text-[#A7773F] flex flex-col items-center justify-center gap-1 text-[12px]">
            <Plus className="w-5 h-5" /> New page
          </button>
          {pages.map((p) => (
            <button key={p.id} type="button" onClick={() => { if (!hold.current.held) onOpenPage(p); }} onContextMenu={(e) => { e.preventDefault(); onPageMenu?.(p); }}
              onTouchStart={() => startHold(p)} onTouchEnd={stopHold} onTouchMove={stopHold} className="text-left select-none [-webkit-touch-callout:none]">
              <span className="block aspect-[4/5] w-full overflow-hidden rounded-lg"><HandwriteThumb note={p} fill /></span>
              <span className="block font-body text-[11px] text-foreground truncate mt-1">{p.title || pageDateLabel(p)}</span>
              {p.title && <span className="block font-body text-[10.5px] text-muted-foreground">{pageDateLabel(p)}</span>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

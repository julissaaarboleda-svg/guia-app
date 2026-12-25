import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Image as ImageIcon, Loader2, MoreHorizontal, Trash2, X } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { ent } from "@/lib/freshEntities";
import { toast } from "@/components/ui/use-toast";
import InkLayer from "@/components/pen/InkLayer";
import PenBar, { sizeOf } from "@/components/pen/PenBar";
import { lowestInk, strokePath, strokeOpacity } from "@/lib/ink";
import SpotlightTour from "@/components/tour/SpotlightTour";

const uid = () => Math.random().toString(36).slice(2, 10);
const ACCEPT = "image/*,image/heic,image/heif,.heic,.heif";
const START_H = 1.6; // page height, in page widths
const imgRatio = (src) => new Promise((r) => { const i = new Image(); i.onload = () => r(i.naturalHeight / (i.naturalWidth || 1) || 1); i.onerror = () => r(0.75); i.src = src; });

export const pageDate = (n) => n?.page_date || n?.created_date || n?.updated_date;
export const pageDateLabel = (n) => { const d = pageDate(n); return d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : ""; };

// The paper, drawn with CSS so it scales with the page.
export function paperStyle(paper, W) {
  if (paper === "lined") {
    const g = Math.max(18, W * 0.065);
    return { backgroundColor: "#FDFBF7", backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${g - 1}px, #E7DFD2 ${g - 1}px, #E7DFD2 ${g}px)`, backgroundPosition: `0 ${W * 0.1}px` };
  }
  if (paper === "dots") {
    const g = Math.max(14, W * 0.05);
    return { backgroundColor: "#FDFBF7", backgroundImage: "radial-gradient(circle, #D6CCBC 1.1px, transparent 1.3px)", backgroundSize: `${g}px ${g}px`, backgroundPosition: `${g / 2}px ${g / 2}px` };
  }
  return { backgroundColor: "#FDFBF7" };
}

// A small picture of the page's top, for lists.
export function HandwriteThumb({ note, size = 44, fill = false }) {
  const box = useRef(null);
  const [fw, setFw] = useState(0);
  useEffect(() => {
    if (!fill || !box.current) return undefined;
    const el = box.current; const ro = new ResizeObserver(() => setFw(el.clientWidth)); ro.observe(el); setFw(el.clientWidth);
    return () => ro.disconnect();
  }, [fill]);
  const W = fill ? fw : size; const H = fill ? "100%" : size * 1.25;
  return (
    <span ref={box} className="relative block rounded-lg overflow-hidden border border-border/70 flex-shrink-0" style={{ width: fill ? "100%" : W, height: H, ...paperStyle(note.paper, (W || 100) * (fill ? 1 : 4)) }}>
      {(note.photos || []).map((p) => (
        <img key={p.id} src={p.url} alt="" className="absolute object-cover" style={{ left: p.x * W, top: p.y * W, width: p.w * W, height: p.w * W * (p.ar || 1) }} />
      ))}
      <svg width={W} height={fill ? W * 1.25 : H} className="absolute inset-0">
        {(note.strokes || []).map((s) => <path key={s.id} d={strokePath({ ...s, size: Math.max(s.size, 0.012) }, W)} fill={s.color} opacity={strokeOpacity(s)} />)}
      </svg>
    </span>
  );
}

// A free-writing page: write with a finger or Apple Pencil on lined, dotted or
// blank paper, and drop in photos. The page grows as you write.
export default function HandwriteEditor({ note: initial, onClose, onSaved, onDelete, onNav, hasPrev = false, hasNext = false, notebookName = "" }) {
  const [page, setPage] = useState(() => ({ title: "", paper: "lined", strokes: [], photos: [], page_h: START_H, ...initial }));
  const [tool, setTool] = useState("pen");
  const [color, setColor] = useState("#3A352F");
  const [sizeIdx, setSizeIdx] = useState(1);
  const [undo, setUndo] = useState([]);
  const [redo, setRedo] = useState([]);
  const [sel, setSel] = useState(null);
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const [W, setW] = useState(0);
  const wrap = useRef(null);
  const scroller = useRef(null);
  const fileRef = useRef(null);
  const latest = useRef(page);
  latest.current = page;
  const saveT = useRef(null);

  useEffect(() => {
    const el = wrap.current; if (!el) return undefined;
    const fit = () => setW(Math.min(720, el.clientWidth - 24));
    const ro = new ResizeObserver(fit); ro.observe(el); fit();
    return () => ro.disconnect();
  }, []);

  const persist = async (p = latest.current) => {
    if (!p.id) return;
    try {
      await ent.Note.update(p.id, { title: p.title, paper: p.paper, strokes: p.strokes, photos: p.photos, page_h: p.page_h, note_type: "handwrite", page_date: p.page_date });
      onSaved?.(p);
    } catch { toast({ title: "Couldn't save the page. It'll try again on your next change.", variant: "destructive" }); }
  };
  const queueSave = () => { clearTimeout(saveT.current); saveT.current = setTimeout(() => persist(), 900); };
  useEffect(() => () => clearTimeout(saveT.current), []);
  const close = async () => { clearTimeout(saveT.current); await persist(); onClose(latest.current); };
  const nav = async (dir) => { clearTimeout(saveT.current); await persist(); onNav?.(dir, latest.current); };

  // Every change keeps the page before it, for undo.
  const change = (fn) => {
    setPage((p) => {
      const next = fn(p);
      setUndo((u) => [...u.slice(-60), { strokes: p.strokes, photos: p.photos }]);
      setRedo([]);
      return next;
    });
    queueSave();
  };
  const restore = (from, to, setFrom, setTo) => {
    if (!from.length) return;
    const snap = from[from.length - 1];
    setFrom(from.slice(0, -1));
    setTo((t) => [...t, { strokes: page.strokes, photos: page.photos }]);
    setPage((p) => ({ ...p, ...snap }));
    queueSave();
  };

  const grow = (p) => {
    const low = Math.max(lowestInk(p.strokes), ...p.photos.map((x) => x.y + x.w * (x.ar || 1)), 0);
    return low > p.page_h - 0.4 ? { ...p, page_h: low + 0.9 } : p;
  };
  const addStroke = (s) => change((p) => grow({ ...p, strokes: [...p.strokes, s] }));
  const erase = (ids) => change((p) => ({ ...p, strokes: p.strokes.filter((s) => !ids.includes(s.id)) }));

  const addPhotos = async (files) => {
    setBusy(true);
    try {
      const top = (scroller.current?.scrollTop || 0) / (W || 1);
      let i = 0;
      for (const file of files) {
        try {
          const { file_url } = await base44.integrations.Core.UploadFile({ file });
          if (!file_url) continue;
          const ar = await imgRatio(file_url);
          const ph = { id: uid(), url: file_url, x: 0.12 + i * 0.05, y: top + 0.15 + i * 0.05, w: 0.55, ar };
          change((p) => grow({ ...p, photos: [...p.photos, ph] }));
          i += 1;
        } catch { /* skip that one */ }
      }
      setTool("hand");
    } finally { setBusy(false); }
  };

  // Moving and resizing photos (hand tool).
  const drag = useRef(null);
  const startDrag = (e, ph, mode) => {
    if (tool !== "hand") return;
    e.stopPropagation();
    setSel(ph.id);
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* fine */ }
    drag.current = { id: ph.id, mode, x0: e.clientX, y0: e.clientY, ph: { ...ph }, before: { strokes: page.strokes, photos: page.photos }, moved: false };
  };
  const moveDrag = (e) => {
    const d = drag.current; if (!d || !W) return;
    const dx = (e.clientX - d.x0) / W; const dy = (e.clientY - d.y0) / W;
    if (Math.abs(dx) + Math.abs(dy) > 0.005) d.moved = true;
    setPage((p) => ({ ...p, photos: p.photos.map((x) => x.id !== d.id ? x : d.mode === "move" ? { ...x, x: d.ph.x + dx, y: Math.max(0, d.ph.y + dy) } : { ...x, w: Math.min(1, Math.max(0.12, d.ph.w + dx)) }) }));
  };
  const endDrag = () => {
    const d = drag.current; drag.current = null;
    if (d?.moved) { setUndo((u) => [...u.slice(-60), d.before]); setRedo([]); setPage((p) => grow(p)); queueSave(); }
  };

  const H = page.page_h * W;
  const dateLabel = pageDateLabel(page);
  return (
    <div className="fixed inset-0 z-[70] bg-[#F4EFE7] flex flex-col">
      <div className="flex items-center gap-2 px-3 pt-[calc(0.6rem+env(safe-area-inset-top))] pb-2 border-b border-border/60 bg-background">
        <button type="button" onClick={close} aria-label="Back" className="p-1.5 -ml-1 text-foreground"><ChevronLeft className="w-5 h-5" /></button>
        <input value={page.title} onChange={(e) => { const t = e.target.value; setPage((p) => ({ ...p, title: t })); queueSave(); }}
          placeholder={notebookName || "Untitled page"} className="flex-1 min-w-0 bg-transparent font-heading text-[18px] text-foreground outline-none placeholder:text-muted-foreground/60" />
        {dateLabel && <span className="font-body text-[11.5px] text-muted-foreground flex-shrink-0">{dateLabel}</span>}
        {onNav && (
          <span className="flex items-center flex-shrink-0">
            <button type="button" onClick={() => nav(-1)} disabled={!hasPrev} aria-label="Newer page" className="p-1 text-foreground disabled:opacity-25"><ChevronLeft className="w-5 h-5" /></button>
            <button type="button" onClick={() => nav(1)} disabled={!hasNext} aria-label="Older page" className="p-1 text-foreground disabled:opacity-25"><ChevronRight className="w-5 h-5" /></button>
          </span>
        )}
        <button type="button" onClick={() => setMenu(true)} aria-label="Page options" className="p-1.5 text-foreground"><MoreHorizontal className="w-5 h-5" /></button>
      </div>

      <div ref={scroller} data-tour="hw-page" className="flex-1 overflow-y-auto overscroll-contain" onPointerDown={() => tool === "hand" && setSel(null)}>
        <div ref={wrap} className="mx-auto w-full max-w-[720px] px-3 py-3">
          {W > 0 && (
            <div className="relative mx-auto rounded-xl shadow-sm border border-border/60 overflow-hidden" style={{ width: W, height: H, ...paperStyle(page.paper, W) }}
              onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag}>
              {page.photos.map((ph) => (
                <div key={ph.id} className="absolute" style={{ left: ph.x * W, top: ph.y * W, width: ph.w * W, height: ph.w * W * (ph.ar || 1), touchAction: tool === "hand" ? "none" : "auto" }}
                  onPointerDown={(e) => startDrag(e, ph, "move")}>
                  <img src={ph.url} alt="" draggable={false} className="w-full h-full object-cover rounded-[4px] shadow-sm pointer-events-none" />
                  {tool === "hand" && sel === ph.id && (
                    <>
                      <div className="absolute inset-0 rounded-[4px] pointer-events-none" style={{ outline: "1.5px dashed #A7773F" }} />
                      <button type="button" aria-label="Remove photo" onPointerDown={(e) => e.stopPropagation()}
                        onClick={() => { change((p) => ({ ...p, photos: p.photos.filter((x) => x.id !== ph.id) })); setSel(null); }}
                        className="absolute -top-2.5 -right-2.5 w-6 h-6 rounded-full bg-[#3A352F] text-white flex items-center justify-center"><X className="w-3.5 h-3.5" /></button>
                      <div aria-label="Resize" onPointerDown={(e) => startDrag(e, ph, "size")}
                        className="absolute -right-2.5 -bottom-2.5 w-6 h-6 rounded-full bg-[#FAF9F6] border border-[#A7773F] shadow" style={{ touchAction: "none" }} />
                    </>
                  )}
                </div>
              ))}
              <InkLayer strokes={page.strokes} W={W} H={H} tool={tool} color={color} size={sizeOf(tool, sizeIdx)}
                onAdd={addStroke} onErase={erase} onPan={(dy) => { if (scroller.current) scroller.current.scrollTop += dy; }} />
            </div>
          )}
          <p className="text-center font-body text-[11px] text-muted-foreground mt-3 mb-1">
            {tool === "hand" ? "Drag to scroll. Tap a photo to move or resize it." : "Two fingers to scroll. The page grows as you write."}
          </p>
        </div>
      </div>

      <div data-tour="hw-tools" className="bg-background border-t border-border/60 px-3 pt-2 pb-[calc(0.6rem+env(safe-area-inset-bottom))]">
        <input ref={fileRef} type="file" accept={ACCEPT} multiple className="hidden"
          onChange={(e) => { const f = [...(e.target.files || [])]; e.target.value = ""; if (f.length) addPhotos(f); }} />
        <PenBar tool={tool} setTool={(t) => { setTool(t); setSel(null); }} color={color} setColor={setColor} sizeIdx={sizeIdx} setSizeIdx={setSizeIdx}
          onUndo={() => restore(undo, redo, setUndo, setRedo)} onRedo={() => restore(redo, undo, setRedo, setUndo)} canUndo={undo.length > 0} canRedo={redo.length > 0} hand
          extra={(
            <button type="button" onClick={() => fileRef.current?.click()} disabled={busy} aria-label="Add a photo"
              className="w-9 h-9 rounded-[10px] border border-border flex items-center justify-center flex-shrink-0 ml-1.5">
              {busy ? <Loader2 className="w-[18px] h-[18px] animate-spin" /> : <ImageIcon className="w-[18px] h-[18px]" />}
            </button>
          )} />
      </div>

      {W > 0 && <SpotlightTour id="handwrite" ready />}
      {menu && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/30" onClick={() => setMenu(false)}>
          <div className="w-full max-w-md bg-background rounded-t-3xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] space-y-3" onClick={(e) => e.stopPropagation()}>
            <p className="font-heading text-[18px] text-foreground">Paper</p>
            <div className="grid grid-cols-3 gap-2">
              {[["lined", "Lined"], ["dots", "Dots"], ["blank", "Blank"]].map(([id, label]) => (
                <button key={id} type="button" onClick={() => { setPage((p) => ({ ...p, paper: id })); queueSave(); }}
                  className={`rounded-2xl border overflow-hidden text-[12.5px] ${page.paper === id ? "border-[#3A352F] ring-1 ring-[#3A352F]" : "border-border"}`}>
                  <span className="block h-16" style={paperStyle(id, 240)} />
                  <span className="block py-1.5">{label}</span>
                </button>
              ))}
            </div>
            <label className="flex items-center justify-between gap-3 text-[13.5px] text-foreground pt-1">
              Page date
              <input type="date" value={String(pageDate(page) || "").slice(0, 10)}
                onChange={(e) => { if (!e.target.value) return; const d = `${e.target.value}T12:00:00`; setPage((p) => ({ ...p, page_date: d })); queueSave(); }}
                className="bg-card border border-border rounded-lg px-2 py-1 text-[13px]" />
            </label>
            <p className="font-body text-[11.5px] text-muted-foreground -mt-1">Used to sort and find your pages. It isn't written on the page.</p>
            <button type="button" onClick={() => { setMenu(false); onDelete?.(page); }}
              className="w-full flex items-center justify-center gap-2 border border-border rounded-full py-2.5 text-[14px] text-[#9B4A4A]">
              <Trash2 className="w-4 h-4" /> Delete page
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

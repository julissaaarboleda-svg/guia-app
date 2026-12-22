import { useEffect, useRef, useState } from "react";
import { ChevronLeft, Download, Image as ImageIcon, Shapes, Type, Sparkles, Palette, Trash2, BringToFront, Loader2, MoreHorizontal, X, PenLine } from "lucide-react";
import PenBar, { sizeOf } from "@/components/pen/PenBar";
import { base44 } from "@/api/base44Client";
import { ent } from "@/lib/freshEntities";
import { saveFile } from "@/lib/saveFile";
import { toast } from "@/components/ui/use-toast";
import BoardCanvas from "./BoardCanvas";
import { SHAPES, BOARD_BGS, INK, STICKERS, FORMATS, bgOf, formatOf, exportBoard, scalePath } from "@/lib/boardShapes";

const uid = () => Math.random().toString(36).slice(2, 10);
const imgSize = (src) => new Promise((r) => { const i = new Image(); i.onload = () => r({ w: i.naturalWidth, h: i.naturalHeight }); i.onerror = () => r({ w: 1, h: 1 }); i.src = src; });

// A vision board, full screen: add photos (cut into shapes), words and stickers,
// move them around, pick a background, and save it as a wallpaper-size picture.
export default function BoardEditor({ board: initial, onClose, onSaved, onDeleted }) {
  const [board, setBoard] = useState(() => ({ title: "Vision board", bg: "charcoal", items: [], ...initial }));
  const [sel, setSel] = useState(null);
  const [panel, setPanel] = useState(null); // "shape" | "sticker" | "bg" | null
  const [textEdit, setTextEdit] = useState(null); // { id?, text, font, color, italic }
  const [busy, setBusy] = useState("");
  const [menu, setMenu] = useState(false);
  // Pen
  const [penTool, setPenTool] = useState("pen");
  const [penColor, setPenColor] = useState(null);
  const [penSize, setPenSize] = useState(1);
  const [inkUndo, setInkUndo] = useState([]);
  const [inkRedo, setInkRedo] = useState([]);
  const fileRef = useRef(null);
  const saveT = useRef(null);
  const latest = useRef(board);
  latest.current = board;

  // Saves a moment after the last change, and when the board closes.
  const persist = async (b = latest.current) => {
    if (!b.id) return;
    try {
      await ent.VisionBoard.update(b.id, { title: b.title, bg: b.bg, format: b.format || "phone", items: b.items, strokes: b.strokes || [] });
      onSaved?.(b);
    } catch { toast({ title: "Couldn't save the board. It'll try again on your next change.", variant: "destructive" }); }
  };
  const queueSave = () => { clearTimeout(saveT.current); saveT.current = setTimeout(() => persist(), 800); };
  useEffect(() => () => clearTimeout(saveT.current), []);
  const update = (patch, save = true) => { setBoard((b) => ({ ...b, ...patch })); if (save) queueSave(); };
  const setItems = (fn, save = true) => { setBoard((b) => ({ ...b, items: fn(b.items) })); if (save) queueSave(); };
  const close = async () => { clearTimeout(saveT.current); await persist(); onClose(); };

  const selected = board.items.find((x) => x.id === sel) || null;
  // A new format keeps each piece the same size relative to the board's short side,
  // so photos don't balloon when the board turns sideways.
  const changeFormat = (f) => {
    const old = formatOf(board); if (old.id === f.id) return;
    const k = (old.w / Math.min(old.w, old.h)) / (f.w / Math.min(f.w, f.h));
    setBoard((b) => ({ ...b, format: f.id, items: b.items.map((x) => ({ ...x, w: x.w * k })) }));
    queueSave();
  };
  // Fit the board in the space between the bars, whichever way it runs.
  const area = useRef(null);
  const [fit, setFit] = useState({ w: 0, h: 0 });
  const fmt = formatOf(board);
  useEffect(() => {
    const el = area.current; if (!el) return undefined;
    const size = () => {
      const r = el.getBoundingClientRect(); const ar = fmt.w / fmt.h;
      const w = Math.min(r.width, r.height * ar);
      setFit({ w, h: w / ar });
    };
    size();
    const ro = new ResizeObserver(size); ro.observe(el);
    return () => ro.disconnect();
  }, [fmt.w, fmt.h]);
  const center = () => ({ cx: 0.5 + (Math.random() - 0.5) * 0.12, cy: 0.42 + (Math.random() - 0.5) * 0.12 });

  // Several photos at once: uploaded two at a time, each placed as soon as it's in,
  // spread across the board so they don't all land on top of each other.
  const addPhotos = async (files) => {
    const list = [...files].slice(0, 12);
    if (!list.length) return;
    let done = 0; let failed = 0; let last = null;
    const many = list.length > 1;
    setBusy(many ? `Adding photos… 0 of ${list.length}` : "Adding photo…");
    const spot = (i) => (many
      ? { cx: 0.28 + (i % 2) * 0.44 + (Math.random() - 0.5) * 0.06, cy: 0.16 + Math.floor(i / 2) * 0.2 + (Math.random() - 0.5) * 0.04, rot: (Math.random() - 0.5) * 8 }
      : { ...center(), rot: 0 });
    const one = async (file, i) => {
      try {
        const { file_url } = await base44.integrations.Core.UploadFile({ file });
        const { w, h } = await imgSize(file_url);
        const it = { id: uid(), type: "photo", src: file_url, ar: Math.min(1.6, Math.max(0.6, h / (w || 1))), w: many ? 0.38 : 0.5, shape: "rounded", ...spot(i) };
        last = it.id;
        setItems((xs) => [...xs, it]);
      } catch { failed += 1; }
      done += 1;
      if (many) setBusy(`Adding photos… ${done} of ${list.length}`);
    };
    for (let i = 0; i < list.length; i += 2) await Promise.all(list.slice(i, i + 2).map((f, k) => one(f, i + k)));
    setBusy("");
    if (last) { setSel(last); if (!many) setPanel("shape"); }
    if (failed) toast({ title: failed === list.length ? "Couldn't add those photos" : `${failed} photo${failed > 1 ? "s" : ""} couldn't be added`, description: "Try again.", variant: "destructive" });
    if (files.length > 12) toast({ title: "Added the first 12 photos", description: "Add the rest in another go." });
  };
  const addSticker = (emoji) => { const it = { id: uid(), type: "sticker", emoji, w: 0.16, rot: 0, ...center() }; setItems((xs) => [...xs, it]); setSel(it.id); setPanel(null); };
  const openText = (it) => setTextEdit(it ? { ...it } : { text: "", font: "serif", italic: true, color: bgOf(board.bg).ink });
  const saveText = () => {
    const t = textEdit; const text = (t.text || "").trim();
    if (!text) { setTextEdit(null); return; }
    if (t.id) setItems((xs) => xs.map((x) => (x.id === t.id ? { ...x, text, font: t.font, italic: t.italic, color: t.color } : x)));
    else { const it = { id: uid(), type: "text", text, font: t.font, italic: t.italic, color: t.color, w: 0.5, rot: 0, ...center() }; setItems((xs) => [...xs, it]); setSel(it.id); }
    setTextEdit(null);
  };
  const editItem = (id) => { const it = board.items.find((x) => x.id === id); if (it?.type === "text") openText(it); else if (it?.type === "photo") setPanel("shape"); };
  const remove = () => { setItems((xs) => xs.filter((x) => x.id !== sel)); setSel(null); setPanel(null); };
  const toFront = () => setItems((xs) => { const it = xs.find((x) => x.id === sel); return it ? [...xs.filter((x) => x.id !== sel), it] : xs; });

  const setStrokes = (fn) => {
    setBoard((b) => { const cur = b.strokes || []; setInkUndo((u) => [...u.slice(-60), cur]); setInkRedo([]); return { ...b, strokes: fn(cur) }; });
    queueSave();
  };
  const inkBack = (from, setFrom, setTo) => {
    if (!from.length) return;
    const prev = from[from.length - 1];
    setFrom(from.slice(0, -1));
    setTo((t) => [...t, board.strokes || []]);
    update({ strokes: prev });
  };
  const penOn = panel === "pen";
  const inkColor = penColor || bgOf(board.bg).ink;
  const darkBoard = /^#f/i.test(bgOf(board.bg).ink || "");

  const download = async () => {
    setBusy("Making your picture…");
    try {
      const file = await exportBoard(latest.current, latest.current.title);
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: latest.current.title });
      else await saveFile(file, file.name, file.type);
    } catch (err) {
      if (err?.name !== "AbortError") toast({ title: "Couldn't make the picture", description: String(err?.message || "Try again.").slice(0, 120), variant: "destructive" });
    } finally { setBusy(""); }
  };
  const del = async () => {
    setMenu(false);
    if (!window.confirm("Delete this board? This can't be undone.")) return;
    clearTimeout(saveT.current);
    try { if (board.id) await ent.VisionBoard.delete(board.id); onDeleted?.(board.id); onClose(); }
    catch { toast({ title: "Couldn't delete the board. Try again.", variant: "destructive" }); }
  };

  const tool = (Icon, label, onClick, active) => (
    <button type="button" onClick={onClick} className={`flex flex-col items-center gap-0.5 text-[11px] w-14 ${active ? "text-[#A7773F]" : "text-muted-foreground"}`}>
      <Icon className="w-5 h-5 text-[#A7773F]" strokeWidth={1.6} />{label}
    </button>
  );

  return (
    <div className="fixed inset-0 z-[75] bg-background flex flex-col" style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}>
      {/* Top bar */}
      <div className="flex items-center gap-2 px-3 h-12 flex-shrink-0">
        <button type="button" onClick={close} className="flex items-center text-[13.5px] text-muted-foreground"><ChevronLeft className="w-5 h-5" /> Boards</button>
        <input value={board.title} onChange={(e) => update({ title: e.target.value })} aria-label="Board name"
          className="flex-1 min-w-0 text-center bg-transparent font-heading text-[17px] text-foreground outline-none" />
        <button type="button" onClick={() => setMenu((m) => !m)} aria-label="More" className="p-1.5 text-muted-foreground"><MoreHorizontal className="w-5 h-5" /></button>
        <button type="button" onClick={download} disabled={!!busy} className="inline-flex items-center gap-1 bg-[#2E2A27] text-[#F7F3EC] rounded-full px-3 py-1.5 text-[13px] disabled:opacity-60">
          <Download className="w-3.5 h-3.5" /> Save
        </button>
        {menu && (
          <>
            <div className="fixed inset-0 z-[76]" onClick={() => setMenu(false)} />
            <div className="absolute right-3 top-12 z-[77] bg-card border border-border rounded-xl shadow-lg py-1 w-44">
              <button type="button" onClick={del} className="w-full flex items-center gap-2 px-3 py-2 text-[13.5px] text-[#A3463D]"><Trash2 className="w-4 h-4" /> Delete board</button>
            </div>
          </>
        )}
      </div>

      {/* Board */}
      <div ref={area} className="flex-1 min-h-0 mx-4 flex items-center justify-center relative">
        <div style={{ width: fit.w, height: fit.h }} className="relative">
          <BoardCanvas board={board} selectedId={sel} onSelect={(id) => { setSel(id); if (!id) setPanel(null); }} className="w-full h-full rounded-xl shadow-sm"
            onChange={(id, patch) => setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...patch } : x)), false)}
            onCommit={queueSave} onEditItem={editItem}
            ink={penOn ? { tool: penTool, color: inkColor, size: sizeOf(penTool, penSize), onAdd: (s) => setStrokes((xs) => [...xs, s]), onErase: (ids) => setStrokes((xs) => xs.filter((x) => !ids.includes(x.id))) } : null} />
          {board.items.length === 0 && !busy && (
            <p className="absolute inset-x-6 top-1/2 -translate-y-1/2 text-center text-[13px] pointer-events-none" style={{ color: bgOf(board.bg).ink, opacity: 0.7 }}>
              Add photos, words and stickers below.<br />Drag to move · pinch or use the corner dot to resize and turn.
            </p>
          )}
          {busy && <div className="absolute inset-0 flex items-center justify-center pointer-events-none"><span className="bg-card/95 rounded-full px-3 py-1.5 text-[13px] inline-flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />{busy}</span></div>}
        </div>
      </div>

      {/* Selected item actions */}
      <div className="h-10 flex items-center justify-center gap-2 flex-shrink-0">
        {selected && (
          <>
            {selected.type === "text" && <button type="button" onClick={() => openText(selected)} className="text-[12.5px] border border-border rounded-full px-3 py-1">Edit words</button>}
            {selected.type === "photo" && <button type="button" onClick={() => setPanel("shape")} className="text-[12.5px] border border-border rounded-full px-3 py-1">Shape</button>}
            <button type="button" onClick={toFront} className="inline-flex items-center gap-1 text-[12.5px] border border-border rounded-full px-3 py-1"><BringToFront className="w-3.5 h-3.5" /> Front</button>
            <button type="button" onClick={remove} className="inline-flex items-center gap-1 text-[12.5px] border border-border rounded-full px-3 py-1 text-[#A3463D]"><Trash2 className="w-3.5 h-3.5" /> Remove</button>
          </>
        )}
      </div>

      {/* Panels */}
      {penOn && (
        <div className="px-4 pb-2 flex-shrink-0">
          <PenBar tool={penTool} setTool={setPenTool} color={inkColor} setColor={setPenColor} sizeIdx={penSize} setSizeIdx={setPenSize} dark={darkBoard}
            onUndo={() => inkBack(inkUndo, setInkUndo, setInkRedo)} onRedo={() => inkBack(inkRedo, setInkRedo, setInkUndo)} canUndo={inkUndo.length > 0} canRedo={inkRedo.length > 0} />
        </div>
      )}
      {panel === "shape" && (
        <div className="px-4 pb-2 flex gap-2 justify-center flex-shrink-0">
          {selected?.type === "photo" ? SHAPES.map((s) => (
            <button key={s.id} type="button" onClick={() => setItems((xs) => xs.map((x) => (x.id === sel ? { ...x, shape: s.id } : x)))} aria-label={s.label}
              className={`w-11 h-11 rounded-xl flex items-center justify-center border ${selected.shape === s.id ? "border-[#A7773F] bg-[#A7773F]/10" : "border-border bg-card"}`}>
              <svg width="24" height="24" viewBox="0 0 24 24"><path d={scalePath(s.d, 22, 22, 1, 1)} fill="#A7773F" /></svg>
            </button>
          )) : <p className="text-[12.5px] text-muted-foreground">Tap a photo first, then pick its shape.</p>}
        </div>
      )}
      {panel === "sticker" && (
        <div className="px-4 pb-2 flex flex-wrap gap-1 justify-center flex-shrink-0">
          {STICKERS.map((s) => <button key={s} type="button" onClick={() => addSticker(s)} className="w-10 h-10 text-[24px] rounded-lg hover:bg-muted">{s}</button>)}
        </div>
      )}
      {panel === "bg" && (
        <div className="px-4 pb-2 flex-shrink-0">
        <div className="flex gap-1.5 justify-center mb-2">
          {FORMATS.map((f) => (
            <button key={f.id} type="button" onClick={() => changeFormat(f)}
              className={`inline-flex items-center gap-1.5 text-[12.5px] rounded-full px-3 py-1 border ${fmt.id === f.id ? "bg-[#2E2A27] text-[#F7F3EC] border-[#2E2A27]" : "border-border"}`}>
              <span className="inline-block border-[1.5px] border-current rounded-[2px]" style={{ width: f.w > f.h ? 14 : f.w === f.h ? 10 : 8, height: f.w > f.h ? 8 : f.w === f.h ? 10 : 14 }} />{f.label}
            </button>
          ))}
        </div>
        <div className="flex gap-2 justify-center">
          {BOARD_BGS.map((b) => (
            <button key={b.id} type="button" onClick={() => update({ bg: b.id })} aria-label={b.id}
              className={`w-9 h-9 rounded-full border-2 ${board.bg === b.id ? "border-[#A7773F]" : "border-border"}`} style={{ background: b.color }} />
          ))}
        </div>
        </div>
      )}

      {/* Toolbar */}
      <div className="flex justify-around items-center px-2 pt-2 pb-3 border-t border-border flex-shrink-0">
        <label className={`flex flex-col items-center gap-0.5 text-[11px] w-14 text-muted-foreground ${busy ? "opacity-50 pointer-events-none" : "cursor-pointer"}`}>
          <ImageIcon className="w-5 h-5 text-[#A7773F]" strokeWidth={1.6} />Photo
          <input ref={fileRef} type="file" multiple accept="image/*,image/heic,image/heif,.heic,.heif" className="sr-only"
            onChange={(e) => { const fs = [...(e.target.files || [])]; e.target.value = ""; if (fs.length) addPhotos(fs); }} />
        </label>
        {tool(Shapes, "Shape", () => setPanel(panel === "shape" ? null : "shape"), panel === "shape")}
        {tool(Type, "Words", () => openText(null))}
        {tool(PenLine, "Pen", () => { setSel(null); setPanel(panel === "pen" ? null : "pen"); }, panel === "pen")}
        {tool(Sparkles, "Stickers", () => setPanel(panel === "sticker" ? null : "sticker"), panel === "sticker")}
        {tool(Palette, "Layout", () => setPanel(panel === "bg" ? null : "bg"), panel === "bg")}
      </div>

      {/* Words sheet */}
      {textEdit && (
        <div className="fixed inset-0 z-[78] bg-black/30 flex items-end" onClick={() => setTextEdit(null)}>
          <div className="bg-background w-full rounded-t-3xl p-5" style={{ paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom))" }} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-heading text-[18px]">{textEdit.id ? "Edit words" : "Add words"}</h3>
              <button type="button" onClick={() => setTextEdit(null)} aria-label="Close" className="p-1 text-muted-foreground"><X className="w-5 h-5" /></button>
            </div>
            <textarea autoFocus rows={2} value={textEdit.text} onChange={(e) => setTextEdit({ ...textEdit, text: e.target.value })} placeholder="2027, softly"
              className="w-full bg-card border border-border rounded-xl px-3 py-2 text-[16px] outline-none"
              style={{ fontFamily: textEdit.font === "sans" ? "Inter, system-ui, sans-serif" : "'Playfair Display', Georgia, serif", fontStyle: textEdit.italic ? "italic" : "normal" }} />
            <div className="flex items-center gap-2 mt-3 flex-wrap">
              {[["serif", "Playfair"], ["sans", "Inter"]].map(([f, l]) => (
                <button key={f} type="button" onClick={() => setTextEdit({ ...textEdit, font: f })}
                  className={`text-[13px] rounded-full px-3 py-1 border ${textEdit.font === f ? "bg-[#2E2A27] text-[#F7F3EC] border-[#2E2A27]" : "border-border"}`}>{l}</button>
              ))}
              <button type="button" onClick={() => setTextEdit({ ...textEdit, italic: !textEdit.italic })}
                className={`text-[13px] italic rounded-full px-3 py-1 border ${textEdit.italic ? "bg-[#2E2A27] text-[#F7F3EC] border-[#2E2A27]" : "border-border"}`}>Italic</button>
              <span className="flex gap-1.5 ml-auto">
                {INK.map((c) => <button key={c} type="button" onClick={() => setTextEdit({ ...textEdit, color: c })} aria-label={`Color ${c}`}
                  className={`w-7 h-7 rounded-full border-2 ${textEdit.color === c ? "border-[#A7773F]" : "border-border"}`} style={{ background: c }} />)}
              </span>
            </div>
            <button type="button" onClick={saveText} className="mt-4 w-full bg-[#2E2A27] text-[#F7F3EC] rounded-full py-2.5 text-[14px] font-medium">{textEdit.id ? "Save" : "Add"}</button>
          </div>
        </div>
      )}
    </div>
  );
}

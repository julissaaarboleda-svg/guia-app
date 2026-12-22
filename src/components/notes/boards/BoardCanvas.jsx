import { useEffect, useRef, useState } from "react";
import InkLayer from "@/components/pen/InkLayer";
import { shapeById, scalePath, bgOf, textPx, stickerPx, fontFamily, arOf, formatOf } from "@/lib/boardShapes";

// One vision board, drawn at whatever width it's given, in its format (phone, square or landscape). Positions are kept
// as fractions of the board, so the same board looks the same in the grid, the
// editor and the download.
//
// Editing (when onChange is given): drag to move; two fingers to resize and turn;
// the corner handle does the same with one finger; tap a selected item to edit it.
export default function BoardCanvas({ board, selectedId, onSelect, onChange, onCommit, onEditItem, ink, className = "" }) {
  const root = useRef(null);
  const [W, setW] = useState(0);
  const editable = !!onChange;
  useEffect(() => {
    const el = root.current; if (!el) return undefined;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el); setW(el.getBoundingClientRect().width);
    return () => ro.disconnect();
  }, []);
  const items = board?.items || [];
  const bg = bgOf(board?.bg);

  // ---- gestures ----
  const g = useRef({ pts: new Map(), id: null, mode: null, s: null, t0: 0, moved: false, wasSelected: false });
  const itemOf = (id) => items.find((x) => x.id === id);
  const snap = (mode) => {
    const st = g.current; const it = itemOf(st.id); if (!it) return;
    const pts = [...st.pts.values()];
    st.mode = mode; st.s = { it: { ...it }, pts: pts.map((p) => ({ ...p })), rect: root.current.getBoundingClientRect() };
  };
  const begin = (e, id, mode) => {
    if (!editable) return;
    e.stopPropagation();
    const st = g.current;
    try { root.current.setPointerCapture(e.pointerId); } catch { /* fine */ }
    st.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (st.pts.size === 1) { st.wasSelected = selectedId === id; st.id = id; st.t0 = Date.now(); st.moved = false; onSelect?.(id); snap(mode); }
    else if (st.pts.size === 2 && st.id) snap("pinch");
  };
  const onRootDown = (e) => {
    if (!editable) return;
    const st = g.current;
    if (st.id && st.pts.size === 1) { // second finger anywhere: pinch the item being held
      try { root.current.setPointerCapture(e.pointerId); } catch { /* fine */ }
      st.pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); snap("pinch"); return;
    }
    onSelect?.(null);
  };
  const onMove = (e) => {
    const st = g.current; if (!st.pts.has(e.pointerId) || !st.s) return;
    st.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const { it, pts, rect } = st.s; const cur = [...st.pts.values()];
    const w = rect.width; const h = rect.height;
    if (Math.hypot(cur[0].x - pts[0].x, cur[0].y - pts[0].y) > 4) st.moved = true;
    let next = null;
    if (st.mode === "move") {
      next = { cx: it.cx + (cur[0].x - pts[0].x) / w, cy: it.cy + (cur[0].y - pts[0].y) / h };
    } else if (st.mode === "pinch" && cur.length >= 2 && pts.length >= 2) {
      const d0 = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
      const d1 = Math.hypot(cur[1].x - cur[0].x, cur[1].y - cur[0].y);
      const a0 = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
      const a1 = Math.atan2(cur[1].y - cur[0].y, cur[1].x - cur[0].x);
      const m0 = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      const m1 = { x: (cur[0].x + cur[1].x) / 2, y: (cur[0].y + cur[1].y) / 2 };
      next = { w: clampW(it.w * (d1 / d0)), rot: it.rot + ((a1 - a0) * 180) / Math.PI, cx: it.cx + (m1.x - m0.x) / w, cy: it.cy + (m1.y - m0.y) / h };
      st.moved = true;
    } else if (st.mode === "handle") {
      const c = { x: rect.left + it.cx * w, y: rect.top + it.cy * h };
      const v0 = { x: pts[0].x - c.x, y: pts[0].y - c.y }; const v1 = { x: cur[0].x - c.x, y: cur[0].y - c.y };
      const r = Math.hypot(v1.x, v1.y) / (Math.hypot(v0.x, v0.y) || 1);
      next = { w: clampW(it.w * r), rot: it.rot + ((Math.atan2(v1.y, v1.x) - Math.atan2(v0.y, v0.x)) * 180) / Math.PI };
    }
    if (next) onChange?.(st.id, next);
  };
  const onUp = (e) => {
    const st = g.current; if (!st.pts.has(e.pointerId)) return;
    st.pts.delete(e.pointerId);
    if (st.pts.size === 1) { snap("move"); return; } // one finger left after a pinch: keep moving
    if (st.pts.size === 0) {
      const tap = !st.moved && Date.now() - st.t0 < 350;
      if (tap && st.wasSelected && st.mode === "move") onEditItem?.(st.id);
      else if (st.moved) onCommit?.();
      st.id = null; st.s = null; st.mode = null;
    }
  };

  return (
    <div ref={root} className={`relative overflow-hidden select-none ${className}`}
      style={{ aspectRatio: `${formatOf(board).w} / ${formatOf(board).h}`, background: bg.color, touchAction: editable ? "none" : "auto" }}
      onPointerDown={onRootDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
      {W > 0 && items.map((it) => {
        const sel = editable && it.id === selectedId;
        const base = { position: "absolute", left: `${it.cx * 100}%`, top: `${it.cy * 100}%`, transform: `translate(-50%, -50%) rotate(${it.rot || 0}deg)` };
        let body;
        if (it.type === "photo") {
          const pw = it.w * W; const ph = pw * arOf(it);
          body = (
            <div style={{ ...base, width: pw, height: ph }} onPointerDown={(e) => begin(e, it.id, "move")}>
              <div style={{ width: "100%", height: "100%", clipPath: `path("${scalePath(shapeById(it.shape).d, pw, ph)}")`, WebkitClipPath: `path("${scalePath(shapeById(it.shape).d, pw, ph)}")`, background: "#8C6F55" }}>
                <img src={it.src} alt="" draggable={false} crossOrigin="anonymous" style={{ width: "100%", height: "100%", objectFit: "cover", pointerEvents: "none" }} />
              </div>
              {sel && <Frame onHandle={(e) => begin(e, it.id, "handle")} />}
            </div>
          );
        } else {
          const sticker = it.type === "sticker";
          const px = sticker ? stickerPx(it, W) : textPx(it, W);
          body = (
            <div style={{ ...base, fontSize: px, lineHeight: 1.15, color: it.color, fontFamily: sticker ? "system-ui, sans-serif" : fontFamily(it.font), fontStyle: it.italic ? "italic" : "normal", fontWeight: sticker ? 400 : 500, whiteSpace: "pre", textAlign: "center", padding: "0.1em 0.15em" }}
              onPointerDown={(e) => begin(e, it.id, "move")}>
              {sticker ? it.emoji : it.text}
              {sel && <Frame onHandle={(e) => begin(e, it.id, "handle")} />}
            </div>
          );
        }
        return <div key={it.id}>{body}</div>;
      })}
      {W > 0 && (ink || board?.strokes?.length > 0) && (
        <InkLayer strokes={board?.strokes || []} W={W} H={(W * formatOf(board).h) / formatOf(board).w}
          tool={ink?.tool} color={ink?.color} size={ink?.size} onAdd={ink?.onAdd} onErase={ink?.onErase} />
      )}
    </div>
  );
}

const clampW = (w) => Math.min(2, Math.max(0.06, w));

function Frame({ onHandle }) {
  return (
    <>
      <div className="absolute inset-0 pointer-events-none rounded-[6px]" style={{ outline: "1.5px dashed rgba(247,243,236,.95)", boxShadow: "0 0 0 1px rgba(46,42,39,.35)" }} />
      <div onPointerDown={onHandle} aria-label="Resize and turn"
        className="absolute -right-3 -bottom-3 w-6 h-6 rounded-full bg-[#F7F3EC] border border-[#A7773F] shadow" style={{ touchAction: "none" }} />
    </>
  );
}

import { useRef, useState } from "react";
import { strokePath, strokeOpacity, strokesHit, roundPt } from "@/lib/ink";

const uid = () => Math.random().toString(36).slice(2, 10);

// The writing on top of a page or board. Draws what's saved, and when `tool` is
// pen, marker or eraser, takes the finger or Apple Pencil.
// Two fingers never draw: they call onPan so the page can still scroll.
export default function InkLayer({ strokes, W, H, tool, color, size, onAdd, onErase, onPan, className = "" }) {
  const drawing = tool === "pen" || tool === "marker" || tool === "eraser";
  const ref = useRef(null);
  const [live, setLive] = useState(null);
  const st = useRef({ pointers: new Map(), stroke: null, pan: null, erased: new Set() });

  const at = (e) => {
    const r = ref.current.getBoundingClientRect();
    return [(e.clientX - r.left) / W, (e.clientY - r.top) / W, e.pointerType === "pen" ? e.pressure || 0.5 : 0.5];
  };

  const down = (e) => {
    if (!drawing) return;
    e.stopPropagation();
    const s = st.current;
    // With an Apple Pencil, let fingers scroll and only the pencil write.
    if (e.pointerType === "touch" && s.pencil) { s.pan = { y: e.clientY, x: e.clientX }; s.pointers.set(e.pointerId, true); return; }
    if (e.pointerType === "pen") s.pencil = true;
    try { ref.current.setPointerCapture(e.pointerId); } catch { /* fine */ }
    s.pointers.set(e.pointerId, true);
    if (s.pointers.size >= 2) { s.stroke = null; setLive(null); s.pan = { y: e.clientY, x: e.clientX }; return; }
    if (tool === "eraser") { s.erased = new Set(); erase(at(e)); return; }
    s.stroke = { id: uid(), tool, color, size, pts: [roundPt(at(e))] };
    setLive(s.stroke);
  };
  const erase = (p) => {
    const ids = strokesHit(strokes, p[0], p[1], 0.02).filter((id) => !st.current.erased.has(id));
    if (ids.length) { ids.forEach((id) => st.current.erased.add(id)); onErase?.(ids); }
  };
  const move = (e) => {
    const s = st.current; if (!s.pointers.has(e.pointerId)) return;
    if (s.pan) { onPan?.(s.pan.y - e.clientY); s.pan = { y: e.clientY, x: e.clientX }; return; }
    if (tool === "eraser") { erase(at(e)); return; }
    if (!s.stroke) return;
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of evs.length ? evs : [e]) s.stroke.pts.push(roundPt(at(ev)));
    setLive({ ...s.stroke });
  };
  const up = (e) => {
    const s = st.current; if (!s.pointers.has(e.pointerId)) return;
    s.pointers.delete(e.pointerId);
    if (s.pointers.size === 0) {
      if (s.stroke && s.stroke.pts.length) onAdd?.(s.stroke);
      s.stroke = null; s.pan = null; setLive(null);
    }
  };

  const all = live ? [...(strokes || []), live] : strokes || [];
  return (
    <svg ref={ref} width={W} height={H} viewBox={`0 0 ${W} ${H}`}
      className={`absolute inset-0 ${drawing ? "" : "pointer-events-none"} ${className}`}
      style={{ touchAction: drawing ? "none" : "auto" }}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {W > 0 && all.map((s) => <path key={s.id} d={strokePath(s, W)} fill={s.color} opacity={strokeOpacity(s)} />)}
    </svg>
  );
}

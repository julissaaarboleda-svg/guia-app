import { Eraser, Highlighter, PenLine, Undo2, Redo2, Hand } from "lucide-react";
import { INK_COLORS, INK_SIZES } from "@/lib/ink";

// Pen, highlighter, eraser, colors and size, with undo. `hand` adds a tool that
// stops writing so you can scroll and move photos.
export default function PenBar({ tool, setTool, color, setColor, sizeIdx, setSizeIdx, onUndo, onRedo, canUndo, canRedo, hand = false, dark = false, extra = null }) {
  const Tool = ({ id, icon: Icon, label }) => (
    <button type="button" onClick={() => setTool(id)} aria-label={label} aria-pressed={tool === id}
      className={`w-9 h-9 rounded-[10px] flex items-center justify-center flex-shrink-0 ${tool === id ? "bg-[#2E2A27] text-[#F7F3EC]" : "border border-border text-foreground"}`}>
      <Icon className="w-[18px] h-[18px]" />
    </button>
  );
  const colors = dark ? INK_COLORS : INK_COLORS.slice(0, 5);
  const writing = tool === "pen" || tool === "marker";
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5">
        {hand && <Tool id="hand" icon={Hand} label="Scroll and move" />}
        <Tool id="pen" icon={PenLine} label="Pen" />
        <Tool id="marker" icon={Highlighter} label="Highlighter" />
        <Tool id="eraser" icon={Eraser} label="Eraser" />
        {extra}
        <span className="flex-1" />
        <button type="button" onClick={onUndo} disabled={!canUndo} aria-label="Undo" className="w-9 h-9 flex items-center justify-center text-foreground disabled:opacity-30 flex-shrink-0"><Undo2 className="w-[18px] h-[18px]" /></button>
        <button type="button" onClick={onRedo} disabled={!canRedo} aria-label="Redo" className="w-9 h-9 flex items-center justify-center text-foreground disabled:opacity-30 flex-shrink-0"><Redo2 className="w-[18px] h-[18px]" /></button>
      </div>
      {writing && (
        <div className="flex items-center gap-2">
          {colors.map((c) => (
            <button key={c} type="button" onClick={() => setColor(c)} aria-label="Ink color"
              className="w-6 h-6 rounded-full flex-shrink-0 border border-black/10"
              style={{ background: c, outline: color === c ? "2px solid #A7773F" : "none", outlineOffset: 2 }} />
          ))}
          <span className="flex-1" />
          {[0, 1, 2].map((i) => (
            <button key={i} type="button" onClick={() => setSizeIdx(i)} aria-label={["Thin", "Medium", "Thick"][i]} aria-pressed={sizeIdx === i}
              className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${sizeIdx === i ? "bg-[#2E2A27]/10" : ""}`}>
              <span className="rounded-full bg-foreground" style={{ width: [4, 7, 11][i], height: [4, 7, 11][i] }} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export const sizeOf = (tool, idx) => (INK_SIZES[tool === "marker" ? "marker" : "pen"] || INK_SIZES.pen)[idx] || INK_SIZES.pen[1];

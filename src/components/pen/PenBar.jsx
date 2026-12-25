import { useState } from "react";
import { Eraser, Highlighter, PenLine, Undo2, Redo2, Hand, Palette, ChevronUp } from "lucide-react";
import { INK_SIZES } from "@/lib/ink";

// Every pen color, plus the Guía colors, and any color through the rainbow button.
export const ALL_INKS = ["#111111", "#6B6B6B", "#FFFFFF", "#C0392B", "#E67E22", "#F1C40F", "#27AE60", "#16A085", "#2E6DB4", "#1F3A4D", "#8E44AD", "#E84393", "#F8A5C2", "#8B5A2B", "#A7773F", "#7D8A53", "#A77C81", "#3A352F"];
const RECENT_KEY = "guia-ink-recent";
const readRecent = () => { try { const r = JSON.parse(localStorage.getItem(RECENT_KEY) || "null"); if (Array.isArray(r) && r.length) return r.slice(0, 3); } catch { /* none */ } return ["#111111", "#C0392B", "#2E6DB4"]; };

// Pen, highlighter, eraser, colors and size, with undo. `hand` adds a tool that
// stops writing so you can scroll and move photos.
export default function PenBar({ tool, setTool, color, setColor, sizeIdx, setSizeIdx, onUndo, onRedo, canUndo, canRedo, hand = false, extra = null }) {
  const Tool = ({ id, icon: Icon, label }) => (
    <button type="button" onClick={() => setTool(id)} aria-label={label} aria-pressed={tool === id}
      className={`w-9 h-9 rounded-[10px] flex items-center justify-center flex-shrink-0 ${tool === id ? "bg-[#3A352F] text-[#FAF9F6]" : "border border-border text-foreground"}`}>
      <Icon className="w-[18px] h-[18px]" />
    </button>
  );
  const [recent, setRecent] = useState(readRecent);
  const [allOpen, setAllOpen] = useState(false);
  const pick = (c) => {
    setColor(c);
    const next = [c, ...recent.filter((x) => x.toLowerCase() !== c.toLowerCase())].slice(0, 3);
    setRecent(next);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)); } catch { /* fine */ }
  };
  const shown = recent.some((x) => x.toLowerCase() === String(color).toLowerCase()) ? recent : [color, ...recent].slice(0, 3);
  const Swatch = ({ c, big }) => (
    <button type="button" onClick={() => pick(c)} aria-label={`Ink ${c}`}
      className={`${big ? "w-7 h-7" : "w-6 h-6"} rounded-full flex-shrink-0 border border-black/15`}
      style={{ background: c, outline: String(color).toLowerCase() === c.toLowerCase() ? "2px solid #A7773F" : "none", outlineOffset: 2 }} />
  );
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
          {shown.map((c) => <Swatch key={c} c={c} />)}
          <button type="button" onClick={() => setAllOpen((v) => !v)} aria-label="All colors" aria-expanded={allOpen}
            className="h-7 px-2.5 rounded-full border border-border flex items-center gap-1 text-[11.5px] text-foreground flex-shrink-0">
            {allOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <Palette className="w-3.5 h-3.5" />} Colors
          </button>
          <span className="flex-1" />
          {[0, 1, 2].map((i) => (
            <button key={i} type="button" onClick={() => setSizeIdx(i)} aria-label={["Thin", "Medium", "Thick"][i]} aria-pressed={sizeIdx === i}
              className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${sizeIdx === i ? "bg-[#3A352F]/10" : ""}`}>
              <span className="rounded-full bg-foreground" style={{ width: [4, 7, 11][i], height: [4, 7, 11][i] }} />
            </button>
          ))}
        </div>
      )}
      {writing && allOpen && (
        <div className="grid grid-cols-8 gap-2.5 justify-items-center pt-1 pb-0.5">
          {ALL_INKS.map((c) => <Swatch key={c} c={c} big />)}
          <label aria-label="Any color" className="relative w-7 h-7 rounded-full flex items-center justify-center cursor-pointer overflow-hidden"
            style={{ background: "conic-gradient(red, yellow, lime, cyan, blue, magenta, red)" }}>
            <span className="text-white text-[15px] leading-none drop-shadow">+</span>
            <input type="color" value={/^#[0-9a-f]{6}$/i.test(color) ? color : "#111111"} onChange={(e) => pick(e.target.value)} className="absolute inset-0 opacity-0 cursor-pointer" />
          </label>
        </div>
      )}
    </div>
  );
}

export const sizeOf = (tool, idx) => (INK_SIZES[tool === "marker" ? "marker" : "pen"] || INK_SIZES.pen)[idx] || INK_SIZES.pen[1];

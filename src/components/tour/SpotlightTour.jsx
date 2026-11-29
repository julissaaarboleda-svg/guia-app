import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { TOURS, tourSeen, markTourSeen } from "@/lib/appTours";

// A first-visit walkthrough: the screen dims, a cognac ring circles one part
// at a time, and a short note explains it. Mount it on a page with the tour's
// id; targets are elements marked data-tour="<target>". Stops whose target
// isn't on screen are skipped. Only one tour runs at a time, and never on top
// of the welcome screen or the weekly review.
//
//   ready     — the page has loaded what the tour points at
//   onActive  — tells the page to show example cards while the tour runs
//   onStep    — lets the page switch views for a stop (step.view)
const PAD = 6;
const busy = () => !!document.querySelector("[data-guia-overlay]") || window.__guiaTour;

export default function SpotlightTour({ id, ready = true, onActive, onStep }) {
  const steps = TOURS[id] || [];
  const [i, setI] = useState(-1);      // -1 = not running
  const [rect, setRect] = useState(null);
  const [tipH, setTipH] = useState(170);
  const tipRef = useRef(null);
  const dir = useRef(1);
  const cb = useRef({ onActive, onStep });
  cb.current = { onActive, onStep };

  // Decide whether to run, then wait until nothing else is covering the screen.
  useEffect(() => {
    if (!ready || !steps.length) return;
    let alive = true; let timer;
    (async () => {
      if (await tourSeen(id)) return;
      const tryStart = () => {
        if (!alive) return;
        if (busy()) { timer = setTimeout(tryStart, 500); return; }
        window.__guiaTour = id;
        cb.current.onActive?.(true);
        dir.current = 1;
        setI(0);
      };
      timer = setTimeout(tryStart, 450);
    })();
    return () => { alive = false; clearTimeout(timer); };
  }, [ready, id]);

  // Leaving the page mid-tour: let go without marking it seen.
  useEffect(() => () => { if (window.__guiaTour === id) { window.__guiaTour = null; } }, [id]);

  const finish = () => {
    setI(-1); setRect(null);
    window.__guiaTour = null;
    cb.current.onStep?.(null);
    cb.current.onActive?.(false);
    markTourSeen(id);
  };

  // Move to a stop: switch view if needed, find the target, scroll it in.
  useEffect(() => {
    if (i < 0) return;
    if (i >= steps.length) { finish(); return; }
    const step = steps[i];
    cb.current.onStep?.(step);
    let alive = true;
    const t = setTimeout(() => {
      if (!alive) return;
      const el = document.querySelector(`[data-tour="${step.target}"]`);
      const r = el?.getBoundingClientRect();
      if (!el || !r || (!r.width && !r.height)) {
        const next = i + dir.current;
        if (next < 0) { dir.current = 1; setI(i + 1); } else setI(next);
        return;
      }
      el.scrollIntoView({ block: "center", behavior: "smooth" });
    }, 120);
    return () => { alive = false; clearTimeout(t); };
  }, [i]);

  // Follow the target while it scrolls into place or the screen changes.
  useEffect(() => {
    if (i < 0 || i >= steps.length) return;
    let raf; let last = "";
    const loop = () => {
      const el = document.querySelector(`[data-tour="${steps[i].target}"]`);
      if (el) {
        const r = el.getBoundingClientRect();
        const key = `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)}`;
        if (key !== last) { last = key; setRect({ left: r.left, top: r.top, width: r.width, height: r.height }); }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [i]);

  useLayoutEffect(() => { if (tipRef.current) setTipH(tipRef.current.offsetHeight); }, [i, rect?.width]);

  if (i < 0 || i >= steps.length || !rect) return null;
  const step = steps[i];
  const vh = window.innerHeight;
  const below = rect.top + rect.height + PAD + 14;
  const above = rect.top - PAD - 14 - tipH;
  const top = below + tipH < vh - 12 ? below : above > 12 ? above : Math.max(12, vh - tipH - 24);
  const last = i === steps.length - 1;

  return createPortal(
    <div className="fixed inset-0 z-[95]" role="dialog" aria-modal="true" aria-label="Tour">
      <div className="absolute inset-0" onClick={(e) => e.stopPropagation()} />
      <div className="absolute pointer-events-none transition-all duration-300 ease-out"
        style={{ left: rect.left - PAD, top: rect.top - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2,
          borderRadius: step.round ? 999 : 18, border: "2px solid #A7773F", boxShadow: "0 0 0 9999px rgba(46,42,39,0.58)" }} />
      <div ref={tipRef} className="absolute left-4 right-4 sm:left-1/2 sm:right-auto sm:w-[380px] sm:-translate-x-1/2 bg-[#F7F3EC] rounded-2xl px-4 py-3.5 shadow-xl transition-[top] duration-300"
        style={{ top }}>
        <p className="text-[10.5px] tracking-[0.14em] text-[#A7773F] font-semibold">{i + 1} OF {steps.length}</p>
        <p className="font-heading text-[18px] text-[#2E2A27] mt-0.5 leading-snug">{step.title}</p>
        <p className="text-[13.5px] leading-[1.5] text-[#6B625A] mt-1">{step.body}</p>
        <div className="flex items-center justify-between mt-3">
          <button type="button" onClick={finish} className="text-[13px] text-[#8A8076]">Skip tour</button>
          <div className="flex items-center gap-3">
            {i > 0 && <button type="button" onClick={() => { dir.current = -1; setI(i - 1); }} className="text-[13px] text-[#8A5F2F]">Back</button>}
            <button type="button" onClick={() => { dir.current = 1; setI(i + 1); }} className="h-9 px-5 rounded-full bg-[#2E2A27] text-[#F7F3EC] text-[13px]">{last ? "Got it" : "Next"}</button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

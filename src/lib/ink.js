import { getStroke } from "perfect-freehand";

// Handwriting, shared by Handwrite pages and Boards.
// A stroke keeps its points as fractions of the page WIDTH (x and y both), so the
// same writing looks the same at any screen size and in the saved picture.
// { id, tool: "pen" | "marker", color, size, pts: [[x, y, pressure], ...] }

export const INK_COLORS = ["#3A352F", "#A7773F", "#7D8A53", "#A77C81", "#5F7C8E", "#FAF9F6"];
export const INK_SIZES = { pen: [0.006, 0.009, 0.014], marker: [0.03, 0.045, 0.06] };

const round = (v) => Math.round(v * 10000) / 10000;
export const roundPt = (p) => [round(p[0]), round(p[1]), Math.round((p[2] ?? 0.5) * 100) / 100];

// The outline of one stroke as an SVG path, at a page drawn W pixels wide.
export function strokePath(s, W) {
  const pts = (s.pts || []).map(([x, y, p]) => [x * W, y * W, p ?? 0.5]);
  if (!pts.length) return "";
  const marker = s.tool === "marker";
  const realPressure = !marker && pts.some((p) => p[2] !== 0.5 && p[2] > 0);
  const outline = getStroke(pts, {
    size: Math.max(1, s.size * W),
    thinning: marker ? 0 : 0.55,
    smoothing: 0.55,
    streamline: 0.45,
    simulatePressure: !marker && !realPressure,
    start: { cap: true }, end: { cap: true },
    last: true,
  });
  if (!outline.length) return "";
  const d = outline.reduce((acc, [x0, y0], i, arr) => {
    const [x1, y1] = arr[(i + 1) % arr.length];
    acc.push(x0.toFixed(1), y0.toFixed(1), ((x0 + x1) / 2).toFixed(1), ((y0 + y1) / 2).toFixed(1));
    return acc;
  }, ["M", ...outline[0].map((v) => v.toFixed(1)), "Q"]);
  return d.join(" ") + " Z";
}

export const strokeOpacity = (s) => (s.tool === "marker" ? 0.35 : 1);

// Paint strokes onto a canvas (for saving a board or page as a picture).
export function drawStrokes(ctx, strokes, W, offsetY = 0) {
  for (const s of strokes || []) {
    const d = strokePath(s, W); if (!d) continue;
    ctx.save();
    ctx.translate(0, offsetY);
    ctx.globalAlpha = strokeOpacity(s);
    ctx.fillStyle = s.color || "#3A352F";
    ctx.fill(new Path2D(d));
    ctx.restore();
  }
}

// Strokes the eraser touches at (x, y), radius r (all in width fractions).
export function strokesHit(strokes, x, y, r) {
  const ids = [];
  for (const s of strokes || []) {
    const rr = r + (s.size || 0.01) / 2;
    if (s.pts.some(([px, py]) => (px - x) ** 2 + (py - y) ** 2 < rr * rr)) ids.push(s.id);
  }
  return ids;
}

export const lowestInk = (strokes) => (strokes || []).reduce((m, s) => Math.max(m, ...s.pts.map((p) => p[1])), 0);

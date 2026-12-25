// Vision board shapes and the picture export.
//
// Each shape is drawn in a 1×1 box using only M, L, C, H, V and Z, so the same
// outline can be scaled to any width and height: on screen it becomes a CSS
// clip-path, and in the download it becomes a canvas clip.

const K = 0.5523; // how far a bezier handle reaches to draw a quarter circle

const rounded = (r) => `M${r} 0H${1 - r}C${1 - r + r * K} 0 1 ${r - r * K} 1 ${r}V${1 - r}C1 ${1 - r + r * K} ${1 - r + r * K} 1 ${1 - r} 1H${r}C${r - r * K} 1 0 ${1 - r + r * K} 0 ${1 - r}V${r}C0 ${r - r * K} ${r - r * K} 0 ${r} 0Z`;

const circle = `M0.5 0C${0.5 + 0.5 * K} 0 1 ${0.5 - 0.5 * K} 1 0.5C1 ${0.5 + 0.5 * K} ${0.5 + 0.5 * K} 1 0.5 1C${0.5 - 0.5 * K} 1 0 ${0.5 + 0.5 * K} 0 0.5C0 ${0.5 - 0.5 * K} ${0.5 - 0.5 * K} 0 0.5 0Z`;

const arch = `M0 1V0.5C0 ${0.5 - 0.5 * K} ${0.5 - 0.5 * K} 0 0.5 0C${0.5 + 0.5 * K} 0 1 ${0.5 - 0.5 * K} 1 0.5V1Z`;

const heart = "M0.5 0.96C0.2 0.74 0 0.55 0 0.31C0 0.13 0.14 0.02 0.29 0.02C0.39 0.02 0.46 0.08 0.5 0.16C0.54 0.08 0.61 0.02 0.71 0.02C0.86 0.02 1 0.13 1 0.31C1 0.55 0.8 0.74 0.5 0.96Z";

const star = (() => {
  const pts = [];
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 ? 0.21 : 0.5;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push(`${(0.5 + r * Math.cos(a)).toFixed(4)} ${(0.53 + r * Math.sin(a)).toFixed(4)}`);
  }
  return `M${pts[0]}L${pts.slice(1).join("L")}Z`;
})();

export const SHAPES = [
  { id: "rect", label: "Square", d: "M0 0H1V1H0Z" },
  { id: "rounded", label: "Soft", d: rounded(0.1) },
  { id: "circle", label: "Circle", d: circle },
  { id: "arch", label: "Arch", d: arch },
  { id: "heart", label: "Heart", d: heart },
  { id: "star", label: "Star", d: star },
];

export const shapeById = (id) => SHAPES.find((s) => s.id === id) || SHAPES[1];

// Height ÷ width of a photo on the board: circles, hearts and stars stay round
// (the photo is cropped to fit), arches are a little tall, squares keep the photo's own shape.
export const arOf = (it) => (["circle", "heart", "star"].includes(it.shape) ? 1 : it.shape === "arch" ? 1.25 : it.ar || 1);

// The 1×1 outline scaled to w×h (and moved by ox, oy).
export function scalePath(d, w, h, ox = 0, oy = 0) {
  const tokens = d.match(/[MLCHVZ]|-?\d*\.?\d+(?:e-?\d+)?/gi) || [];
  let cmd = ""; let i = 0; const out = [];
  for (const t of tokens) {
    if (/[MLCHVZ]/i.test(t)) { cmd = t.toUpperCase(); i = 0; out.push(cmd); continue; }
    const n = parseFloat(t);
    let v;
    if (cmd === "H") v = n * w + ox;
    else if (cmd === "V") v = n * h + oy;
    else v = i % 2 === 0 ? n * w + ox : n * h + oy; // M, L, C: x then y
    i += 1;
    out.push(+v.toFixed(2));
  }
  return out.join(" ");
}

export const BOARD_BGS = [
  { id: "charcoal", color: "#3A352F", ink: "#FAF9F6" },
  { id: "ivory", color: "#FAF9F6", ink: "#3A352F" },
  { id: "cognac", color: "#A7773F", ink: "#FAF9F6" },
  { id: "olive", color: "#7D8A53", ink: "#FAF9F6" },
  { id: "mauve", color: "#A77C81", ink: "#FAF9F6" },
  { id: "blush", color: "#F3E3DF", ink: "#3A352F" },
];
export const bgOf = (id) => BOARD_BGS.find((b) => b.id === id) || BOARD_BGS[0];

export const INK = ["#FAF9F6", "#3A352F", "#A7773F", "#7D8A53", "#A77C81", "#C9A36B"];
export const STICKERS = ["✨", "☀️", "🌙", "⭐", "❤️", "🤍", "🌸", "🌿", "✈️", "🏡", "💰", "📚", "🧘🏽‍♀️", "🥂", "🌊", "🦋"];

// Which way the board runs. Positions are fractions of the board, so changing
// the format keeps everything roughly where it was.
export const FORMATS = [
  { id: "phone", label: "Phone", w: 1080, h: 1920 },
  { id: "square", label: "Square", w: 1080, h: 1080 },
  { id: "wide", label: "Landscape", w: 1920, h: 1080 },
];
export const formatOf = (b) => FORMATS.find((f) => f.id === b?.format) || FORMATS[0];

// Font size in px for a text or sticker item on a board this many px wide.
export const textPx = (it, W) => it.w * W * 0.2;
export const stickerPx = (it, W) => it.w * W * 0.8;
export const fontFamily = (f) => (f === "sans" ? "Inter, system-ui, sans-serif" : "'Cormorant Garamond', Georgia, serif");

const loadImage = (src) => new Promise((resolve) => {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = () => resolve(img);
  img.onerror = () => resolve(null);
  img.src = src;
});

// Draws the board as a 1080×1920 PNG file.
import { drawStrokes } from "@/lib/ink";

export async function exportBoard(board, name = "vision-board") {
  const { w: W, h: H } = formatOf(board);
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = bgOf(board.bg).color;
  ctx.fillRect(0, 0, W, H);
  try { await document.fonts?.ready; } catch { /* draw with what's loaded */ }
  for (const it of board.items || []) {
    ctx.save();
    ctx.translate(it.cx * W, it.cy * H);
    ctx.rotate(((it.rot || 0) * Math.PI) / 180);
    if (it.type === "photo") {
      const w = it.w * W; const h = w * arOf(it);
      const img = await loadImage(it.src);
      ctx.clip(new Path2D(scalePath(shapeById(it.shape).d, w, h, -w / 2, -h / 2)));
      if (img) {
        const s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
        const dw = img.naturalWidth * s; const dh = img.naturalHeight * s;
        ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
      } else { ctx.fillStyle = "#8C6F55"; ctx.fillRect(-w / 2, -h / 2, w, h); }
    } else {
      const sticker = it.type === "sticker";
      const px = sticker ? stickerPx(it, W) : textPx(it, W);
      ctx.font = `${it.italic ? "italic " : ""}${sticker ? "" : "500 "}${px}px ${sticker ? "system-ui, sans-serif" : fontFamily(it.font)}`;
      ctx.fillStyle = it.color || "#FAF9F6";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      const lines = String(sticker ? it.emoji : it.text || "").split("\n");
      const lh = px * 1.15;
      lines.forEach((ln, i) => ctx.fillText(ln, 0, (i - (lines.length - 1) / 2) * lh));
    }
    ctx.restore();
  }
  drawStrokes(ctx, board.strokes, W);
  const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
  const safe = (name || "vision-board").replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-") || "vision-board";
  return new File([blob], `${safe}.png`, { type: "image/png" });
}

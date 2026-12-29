// The five check-in faces, drawn in brand colors (mauve for Rough through
// cognac for Great). Used everywhere you say how you feel.
export const FACE_COLOR = { 1: "#8F5F65", 2: "#A77C81", 3: "#8F7E74", 4: "#7D8A53", 5: "#A7773F" };
const MOUTH = {
  1: "M10.5 22.5c3-3 8-3 11 0",
  2: "M11 21.5c3-1.6 7-1.6 10 0",
  3: "M11 20.5h10",
  4: "M11 19.5c3 2 7 2 10 0",
  5: "M10 18.5c3 4.5 9 4.5 12 0",
};

export default function FeelFace({ v, size = 30, color, className = "" }) {
  const c = color || FACE_COLOR[v] || "#8F7E74";
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className={className} style={{ color: c }}>
      <circle cx="16" cy="16" r="14" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="11.5" cy="13" r="1.35" fill="currentColor" />
      <circle cx="20.5" cy="13" r="1.35" fill="currentColor" />
      <path d={MOUTH[v] || MOUTH[3]} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

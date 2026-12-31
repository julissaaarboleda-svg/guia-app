import { AlertCircle, ChevronRight } from "lucide-react";

// The taupe card at the top of each Finance tab: one big number for the month, then a centered row of figures.
export function TopCard({ title, label, children, className = "" }) {
  return (
    <div className={`text-[#FAF9F6] rounded-[18px] p-4 ${className}`} style={{ background: "linear-gradient(160deg, #8F7E74 0%, #7E6E64 100%)", fontVariantNumeric: "lining-nums" }}>
      {(title || label) && (
        <div className="flex items-baseline justify-between gap-2">
          {title && <span className="font-heading fin-serif text-[22px] leading-none">{title}</span>}
          {label && <span className="text-[10.5px] tracking-[0.16em] uppercase text-[#EFE8DF]">{label}</span>}
        </div>
      )}
      {children}
    </div>
  );
}

// Figures side by side, each centered over its label, split by thin lines.
export function TopStats({ items, divider = true }) {
  const list = items.filter(Boolean);
  return (
    <div className={`grid mt-3.5 ${divider ? "pt-3 border-t border-[#FAF9F6]/25" : ""}`} style={{ gridTemplateColumns: `repeat(${list.length}, minmax(0, 1fr))` }}>
      {list.map((it, i) => {
        const body = (
          <>
            <span className="block font-heading fin-serif text-[25px] leading-none">{it.value}</span>
            <span className="block text-[11px] text-[#EFE8DF] mt-1">{it.label}</span>
          </>
        );
        const cls = `text-center px-1 min-w-0 ${i ? "border-l border-[#FAF9F6]/25" : ""}`;
        return it.onClick
          ? <button key={it.label} type="button" onClick={it.onClick} className={cls}>{body}</button>
          : <div key={it.label} className={cls}>{body}</div>;
      })}
    </div>
  );
}

// A light pill that reads on taupe.
export const TopPill = ({ children, onClick, alert }) => {
  const inner = <>{alert && <AlertCircle className="w-[15px] h-[15px] text-[#A7773F]" strokeWidth={1.8} />}{children}{onClick && <ChevronRight className="w-3.5 h-3.5 -mr-0.5" />}</>;
  const cls = `text-[12px] ${alert ? "pl-2.5" : "pl-3"} pr-3 py-1.5 rounded-full bg-[#FAF9F6] text-[#3A352F] flex-shrink-0 inline-flex items-center gap-1.5`;
  return onClick ? <button type="button" onClick={onClick} className={cls}>{inner}</button> : <span className={cls}>{inner}</span>;
};

// The soft square behind a row's icon.
export const IconTile = ({ icon: Icon, size = 36 }) => (
  <span className="rounded-[10px] bg-[#F3EFEA] text-[#6E6158] flex items-center justify-center flex-shrink-0" style={{ width: size, height: size }}>
    <Icon className="w-[18px] h-[18px]" strokeWidth={1.5} />
  </span>
);

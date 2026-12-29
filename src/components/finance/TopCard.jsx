// The taupe card at the top of each Finance tab: one big number for the month, then a centered row of figures.
export function TopCard({ title, label, children, className = "" }) {
  return (
    <div className={`bg-[#8F7E74] text-[#FAF9F6] rounded-2xl p-4 ${className}`}>
      {(title || label) && (
        <div className="flex items-baseline justify-between gap-2">
          {title && <span className="font-heading text-[20px] leading-none">{title}</span>}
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
    <div className={`grid mt-3.5 ${divider ? "pt-3 border-t border-[#A39489]" : ""}`} style={{ gridTemplateColumns: `repeat(${list.length}, minmax(0, 1fr))` }}>
      {list.map((it, i) => {
        const body = (
          <>
            <span className="block font-heading text-[22px] leading-none">{it.value}</span>
            <span className="block text-[11px] text-[#EFE8DF] mt-1">{it.label}</span>
          </>
        );
        const cls = `text-center px-1 min-w-0 ${i ? "border-l border-[#A39489]" : ""}`;
        return it.onClick
          ? <button key={it.label} type="button" onClick={it.onClick} className={cls}>{body}</button>
          : <div key={it.label} className={cls}>{body}</div>;
      })}
    </div>
  );
}

// A light pill that reads on taupe.
export const TopPill = ({ children, onClick }) => (
  onClick
    ? <button type="button" onClick={onClick} className="text-[12px] px-3 py-1 rounded-full bg-[#FAF9F6] text-[#5E514A] flex-shrink-0">{children}</button>
    : <span className="text-[12px] px-3 py-1 rounded-full bg-[#FAF9F6] text-[#5E514A] flex-shrink-0">{children}</span>
);

import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";

// One row in Settings: icon, title, a short status line, and (when tapped)
// the full settings underneath. Children keep their own controls; their card
// frame and repeated title are dropped so they sit inside the row.
export function SettingsGroup({ title, children, dark = false }) {
  return (
    <div className="mb-5">
      <p className="text-[10.5px] tracking-[0.14em] uppercase font-semibold text-[#A7773F] mx-1 mb-1.5">{title}</p>
      <div className={`bg-card border border-border rounded-2xl overflow-hidden divide-y divide-border/60 ${dark ? "[&_.srow-ic]:bg-[#2E2A27] [&_.srow-ic]:text-[#F7F3EC]" : ""}`}>{children}</div>
    </div>
  );
}

export default function SettingsRow({ id, Icon, title, status, badge, children, onClick, to, defaultOpen = false }) {
  const [open, setOpen] = useState(() => defaultOpen || (typeof window !== "undefined" && id && window.location.hash === `#${id}`));
  // Opened from a link like /settings#friends: bring it into view.
  useEffect(() => {
    if (id && window.location.hash === `#${id}`) setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }), 150);
  }, [id]);
  const head = (
    <>
      <span className="srow-ic w-[30px] h-[30px] rounded-[9px] bg-[#EFE8DC] text-[#A7773F] flex items-center justify-center flex-shrink-0"><Icon className="w-4 h-4" strokeWidth={1.7} /></span>
      <span className="flex-1 min-w-0">
        <span className="block text-[14px] text-foreground">{title}</span>
        {status && <span className="block text-[12px] text-muted-foreground truncate">{status}</span>}
      </span>
      {badge > 0 && <span className="text-[11px] bg-[#A77C81] text-white rounded-full px-2 py-px">{badge}</span>}
      <ChevronRight className={`w-4 h-4 text-[#BDB3A5] transition-transform ${open ? "rotate-90" : ""}`} />
    </>
  );
  const cls = "w-full flex items-center gap-3 px-4 py-3 text-left";
  // In-app link (no page reload, so the welcome screen doesn't show again).
  if (to) return <Link to={to} className={cls}>{head}</Link>;
  if (onClick) return <button type="button" onClick={onClick} className={cls}>{head}</button>;
  return (
    <div id={id}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className={cls}>{head}</button>
      {open && (
        <div className="px-4 pb-4 [&_section]:!border-0 [&_section]:!bg-transparent [&_section]:!p-0 [&_section]:!rounded-none [&_section]:!shadow-none [&_section>h2]:hidden [&_section_h2.font-heading]:hidden">
          {children}
        </div>
      )}
    </div>
  );
}

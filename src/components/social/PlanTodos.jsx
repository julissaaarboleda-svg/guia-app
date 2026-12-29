import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, Users } from "lucide-react";
import { useSocialState, planExtras } from "@/lib/social";

// Plan › Tasks: to-dos from plans that are assigned to you (by you or a
// friend). Checking one off here checks it off on the plan for everyone.
export default function PlanTodos({ query = "" }) {
  const s = useSocialState();
  const [busy, setBusy] = useState(null);
  const me = s?.me?.id;
  const q = query.trim().toLowerCase();
  const rows = (s?.plans || []).filter((p) => !p.closed).flatMap((p) => (p.extras?.todos || [])
    .filter((t) => t.assignee === me && !t.done && (!q || t.text.toLowerCase().includes(q)))
    .map((t) => ({ t, p })))
    .sort((a, b) => String(a.t.due || a.p.date || "9").localeCompare(String(b.t.due || b.p.date || "9")));
  if (!me || !rows.length) return null;
  const today = new Date().toISOString().slice(0, 10);
  const md = (d) => new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return (
    <div>
      <p className="text-[10.5px] font-semibold tracking-[0.14em] uppercase text-muted-foreground px-1 mb-1.5">From plans · {rows.length}</p>
      <div className="rounded-2xl bg-card border border-border/70 overflow-hidden">
        {rows.map(({ t, p }) => (
          <div key={t.id} className="flex items-center gap-3 px-3.5 py-2.5 border-t border-border/50 first:border-t-0">
            <button type="button" disabled={busy === t.id} aria-label={`Mark ${t.text} done`}
              onClick={async () => { setBusy(t.id); try { await planExtras(p.id, "todoDone", { item: t.id, value: true }); } catch { /* stays open */ } setBusy(null); }}
              className="w-[18px] h-[18px] rounded-[5px] border border-[#CFC5B8] flex items-center justify-center flex-shrink-0">{busy === t.id && <Check className="w-3 h-3 text-muted-foreground" />}</button>
            <Link to={p.date ? `/calendar?date=${p.date}` : "/calendar"} className="flex-1 min-w-0">
              <span className="block text-[14px] text-foreground truncate">{t.text}</span>
              <span className="flex items-center gap-1 text-[11.5px] text-muted-foreground truncate"><Users className="w-3 h-3 flex-shrink-0" />{p.title || p.place?.name}{p.mine ? "" : ` · ${p.owner?.first || "A friend"}'s plan`}</span>
            </Link>
            {t.due && <span className={`text-[11.5px] flex-shrink-0 ${t.due < today ? "text-[#8F5F65]" : "text-muted-foreground"}`}>{t.due < today ? "Overdue" : md(t.due)}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

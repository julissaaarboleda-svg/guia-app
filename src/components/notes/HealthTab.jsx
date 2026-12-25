import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FileText, ChevronRight, Trash2 } from "lucide-react";
import { ent } from "@/lib/freshEntities";
import { useAuth } from "@/lib/AuthContext";
import { colorOf } from "@/lib/routines";
import { typeOf, iconFor } from "@/lib/routineTypes";
import { weekCount, whenLabel, medLabel } from "@/lib/health";
import { feelName, tookText, feelDay } from "@/lib/feel";
import { dayKey } from "@/lib/routines";
import LogSheet from "@/components/routines/HealthParts";
import HealthExport from "@/components/routines/HealthExport";
import { FeelSheet, FeelRow, FeelHistory, useFeelLogs } from "@/components/routines/FeelLog";

const label = "text-[10.5px] tracking-[0.13em] uppercase text-muted-foreground";

// Notes › Health: how you feel, medicines you take when needed, history and the doctor export.
// Daily supplements stay in Plan › Routines, where they're checked off.
export default function HealthTab({ onCount }) {
  const { user } = useAuth() || {};
  const [routines, setRoutines] = useState([]);
  const [logs, setLogs, loadFeel] = useFeelLogs();
  const [feelOpen, setFeelOpen] = useState(null);
  const [hist, setHist] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [logFor, setLogFor] = useState(null);

  const loadR = () => ent.Routine.list().then((l) => setRoutines(l || [])).catch(() => {});
  useEffect(() => { loadR(); }, []);
  useEffect(() => { onCount?.(logs.length); }, [logs.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const health = routines.filter((r) => (r.entries || []).length || r.as_needed || r.med || r.checkin || typeOf(r) === "supplements");
  const asNeeded = routines.filter((r) => r.as_needed);
  const daily = health.filter((r) => !r.as_needed);
  const today = dayKey();

  const logAsNeeded = async (r, e) => {
    const entries = [e, ...(r.entries || [])].sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 500);
    setRoutines((l) => l.map((x) => (x.id === r.id ? { ...x, entries } : x)));
    try { await ent.Routine.update(r.id, { entries }); } catch { loadR(); }
  };
  const del = async (l) => {
    if (!confirm("Delete this check-in?")) return;
    setLogs((x) => x.filter((y) => y.id !== l.id));
    try { await ent.FeelLog.delete(l.id); } catch { loadFeel(); }
  };

  // Recent activity: check-ins and as-needed uses together.
  const recent = [
    ...logs.slice(0, 20).map((l) => ({ at: l.at, kind: "feel", l })),
    ...asNeeded.flatMap((r) => (r.entries || []).slice(0, 10).map((e) => ({ at: e.at, kind: "med", r, e }))),
  ].sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 12);

  return (
    <div className="space-y-4">
      <FeelRow logs={logs} onLog={() => setFeelOpen({})} onOpen={() => setHist(true)} onExport={() => setExportOpen(true)} />

      {asNeeded.length > 0 && (
        <section>
          <p className={`${label} mb-2`}>When needed</p>
          <div className="space-y-1.5">
            {asNeeded.map((r) => {
              const c = colorOf(r); const I = iconFor(r); const last = (r.entries || [])[0]; const wk = weekCount(r);
              return (
                <div key={r.id} className="flex items-center gap-3 rounded-[14px] border bg-card border-border/70 pl-2.5 pr-2 py-2">
                  <Link to={`/goals?view=routines&open=${r.id}`} className="flex-1 min-w-0 flex items-center gap-3">
                    <span className="w-9 h-9 rounded-[11px] flex items-center justify-center flex-shrink-0" style={{ background: `${c}1A`, color: c }}><I className="w-[18px] h-[18px]" strokeWidth={1.6} /></span>
                    <span className="flex-1 min-w-0">
                      <span className="block font-heading text-[15px] text-foreground truncate">{r.name}</span>
                      <span className="block text-[11px] text-muted-foreground mt-0.5 truncate">{[last ? `last ${whenLabel(last.at).replace(/^Today/, "today").replace(/^Yesterday/, "yesterday")}` : "not logged yet", wk ? `${wk} this week` : ""].filter(Boolean).join(" · ")}</span>
                    </span>
                  </Link>
                  <button type="button" onClick={() => setLogFor(r.id)} aria-label={`Log ${r.name}`} className="text-[12.5px] px-3 py-1.5 rounded-full border flex-shrink-0" style={{ color: c, borderColor: c }}>Log</button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {recent.length > 0 && (
        <section>
          <div className="flex items-center mb-2">
            <p className={`${label} flex-1`}>Recent</p>
            <button type="button" onClick={() => setHist(true)} className="text-[12px] text-[#A7773F]">See all</button>
          </div>
          <div className="rounded-2xl border border-border bg-card px-3.5">
            {recent.map((x, i) => (
              <div key={`${x.kind}-${x.at}-${i}`} className={`flex items-start gap-2 py-2.5 ${i ? "border-t border-border/70" : ""}`}>
                <div className="flex-1 min-w-0 text-[13px]">
                  <p className="text-foreground">
                    <span className="text-muted-foreground">{whenLabel(x.at)} · </span>
                    {x.kind === "feel" ? (x.l.level != null ? `Felt ${feelName(x.l.level).toLowerCase()}` : "Check-in") : `${x.r.name}${x.e.dose ? ` · ${x.e.dose} ${x.r.med?.dose_unit || ""}`.trimEnd() : ""}`}
                  </p>
                  {x.kind === "feel" && ((x.l.tags || []).length > 0 || (x.l.took || []).length > 0) && (
                    <p className="text-[12px] text-muted-foreground">{[(x.l.tags || []).join(", "), (x.l.took || []).map(tookText).join(" · ")].filter(Boolean).join(" · ")}</p>
                  )}
                  {x.kind === "med" && (x.e.symptoms || []).length > 0 && <p className="text-[12px] text-muted-foreground">{x.e.symptoms.join(", ")}</p>}
                </div>
                {x.kind === "feel" && <button type="button" onClick={() => del(x.l)} aria-label="Delete check-in" className="p-1 text-muted-foreground"><Trash2 className="w-4 h-4" strokeWidth={1.4} /></button>}
              </div>
            ))}
          </div>
        </section>
      )}

      {daily.length > 0 && (
        <Link to="/goals?view=routines" className="flex items-center gap-3 rounded-2xl border border-border bg-card px-3.5 py-3">
          <span className="flex-1 min-w-0">
            <span className="block text-[13.5px] text-foreground">Daily meds & supplements</span>
            <span className="block text-[11.5px] text-muted-foreground truncate">{daily.map((r) => r.name + (r.med ? ` (${medLabel(r.med)})` : "")).join(" · ")} · checked off in Plan › Routines</span>
          </span>
          <ChevronRight className="w-4 h-4 text-muted-foreground" />
        </Link>
      )}

      <button type="button" onClick={() => setExportOpen(true)} className="w-full h-11 rounded-full border border-border bg-card text-[14px] text-foreground inline-flex items-center justify-center gap-1.5">
        <FileText className="w-4 h-4" strokeWidth={1.6} />Export for your doctor
      </button>
      {!logs.some((l) => feelDay(l) === today) && logs.length === 0 && asNeeded.length === 0 && (
        <p className="text-[12.5px] text-muted-foreground text-center">Log how you feel, and what you took, whenever you like. It all comes together in the doctor export.</p>
      )}

      {feelOpen && <FeelSheet routines={routines} logs={logs} initialLevel={feelOpen.level ?? null} onClose={() => setFeelOpen(null)} onSaved={() => { loadFeel(); loadR(); }} />}
      {hist && <FeelHistory logs={logs} onClose={() => setHist(false)} onLog={() => setFeelOpen({})} onExport={() => setExportOpen(true)} onDelete={del} />}
      {exportOpen && <HealthExport who={user?.full_name || ""} logs={logs} routines={health} onClose={() => setExportOpen(false)} />}
      {logFor && (() => { const r = routines.find((x) => x.id === logFor); return r ? <LogSheet routine={r} onSave={(e) => logAsNeeded(r, e)} onClose={() => setLogFor(null)} /> : null; })()}
    </div>
  );
}

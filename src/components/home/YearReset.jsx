import { useEffect, useState } from "react";
import { X, Loader2, Plus, ChevronLeft } from "lucide-react";
import { ent } from "@/lib/freshEntities";
import { base44 } from "@/api/base44Client";
import { loadAll, computeYear } from "@/lib/recap";
import { MAX_FOCUS } from "@/lib/quarters";

// The new year reset: look back at the year, pick a phrase for the next one,
// and start it with at least three goals. Offered on Home from Dec 26 to
// Jan 15. Saved as a reflection in Notes so next December starts from it.

export function resetYear(now = new Date()) {
  const m = now.getMonth(), d = now.getDate();
  if (m === 11 && d >= 26) return now.getFullYear() + 1;
  if (m === 0 && d <= 15) return now.getFullYear();
  return null;
}
const draftKey = (y) => `guia-year-reset-${y}`;
const CATS = [["personal", "Personal"], ["health", "Health"], ["finance", "Finance"], ["career", "Career"], ["business", "Business"], ["travel", "Travel"]];
const area = "w-full bg-card border border-border rounded-xl px-3 py-2.5 text-[14px] focus:outline-none focus:border-[#A7773F] resize-none";
const lbl = "text-[10.5px] font-semibold tracking-[0.14em] uppercase text-muted-foreground mt-4 mb-1.5";
const esc = (s) => String(s || "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);

export function YearResetBanner({ year, started, onOpen, onHide }) {
  return (
    <div className="mb-3 flex items-center gap-3 bg-[#3A352F] text-[#FAF9F6] rounded-2xl px-4 py-3.5">
      <button type="button" onClick={onOpen} className="flex-1 min-w-0 text-left">
        <span className="block font-heading text-[19px] leading-tight">Your {year} reset</span>
        <span className="block text-[12px] opacity-75 mt-0.5">{started ? "Pick up where you left off" : "Look back, pick a phrase, set three goals · about 5 minutes"}</span>
      </button>
      <button type="button" onClick={onOpen} className="h-8 px-3.5 rounded-full bg-[#FAF9F6] text-[#3A352F] text-[12.5px] flex-shrink-0">{started ? "Continue" : "Start"}</button>
      <button type="button" onClick={onHide} aria-label="Not now" className="w-7 h-7 -mr-1.5 flex items-center justify-center opacity-60 flex-shrink-0"><X className="w-3.5 h-3.5" /></button>
    </div>
  );
}

export function YearResetSheet({ year, prefs, onClose, onDone }) {
  const prev = year - 1;
  const [f, setF] = useState(() => {
    try { return { step: 0, proud: "", leave: "", carry: "", phrase: "", goals: [{ title: "", category: "personal" }, { title: "", category: "personal" }, { title: "", category: "personal" }], ...JSON.parse(localStorage.getItem(draftKey(year)) || "{}") }; }
    catch { return { step: 0, proud: "", leave: "", carry: "", phrase: "", goals: [{ title: "", category: "personal" }, { title: "", category: "personal" }, { title: "", category: "personal" }] }; }
  });
  const [stats, setStats] = useState(null);
  const [ideas, setIdeas] = useState(null); // { phrases, goals } from the answers
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  useEffect(() => { try { localStorage.setItem(draftKey(year), JSON.stringify(f)); } catch { /* private mode */ } }, [f, year]);
  useEffect(() => { loadAll().then((all) => setStats(computeYear(all, prev))).catch(() => setStats({})); }, [prev]);
  const lastPhrase = prefs?.monthly_word && Number(prefs?.year_word_year || prev) !== year ? prefs.monthly_word : "";

  // One AI call after step 1, for both the phrase and goal ideas.
  const getIdeas = async () => {
    if (ideas || !(f.proud || f.leave || f.carry)) return;
    try {
      const d = await base44.integrations.Core.InvokeLLM({
        prompt: `Someone is starting ${year}. Looking back at ${prev}, they're proudest of: "${f.proud}". Leaving behind: "${f.leave}". Carrying forward: "${f.carry}".${lastPhrase ? ` Their phrase for ${prev} was "${lastPhrase}".` : ""} Suggest 3 short phrases for ${year} (1 to 4 words each, warm, not cheesy) and 3 specific goals that follow from what they wrote (under 8 words each, in their voice). Return JSON {"phrases": [...], "goals": [...]}.`,
        response_json_schema: { type: "object" },
      });
      setIdeas({ phrases: (d?.phrases || []).slice(0, 3).map(String), goals: (d?.goals || []).slice(0, 3).map(String) });
    } catch { setIdeas({ phrases: [], goals: [] }); }
  };

  // Picking up a saved draft past step 1: get the ideas then.
  useEffect(() => { if (f.step >= 1 && ideas === null) getIdeas(); }, [f.step]); // eslint-disable-line react-hooks/exhaustive-deps
  const goals = f.goals.filter((g) => g.title.trim());
  const addGoal = (title = "") => setF((x) => {
    const empty = x.goals.findIndex((g) => !g.title.trim());
    if (title && empty >= 0) return { ...x, goals: x.goals.map((g, i) => (i === empty ? { ...g, title } : g)) };
    return { ...x, goals: [...x.goals, { title, category: "personal" }] };
  });

  const finish = async () => {
    setBusy(true); setErr("");
    const q1 = `${year}-Q1`;
    try {
      for (const [i, g] of goals.entries()) {
        await ent.Goal.create({ title: g.title.trim(), category: g.category, status: "in_progress", sub_tasks: [], quarter: q1, ...(i < MAX_FOCUS ? { focus_quarter: q1 } : {}) });
      }
      const html = [
        `<p><em>${esc(`${prev}, looking back`)}</em></p>`,
        f.proud && `<h3>What I'm proudest of</h3><p>${esc(f.proud)}</p>`,
        f.leave && `<h3>What I'm leaving behind</h3><p>${esc(f.leave)}</p>`,
        f.carry && `<h3>What I'm carrying into ${year}</h3><p>${esc(f.carry)}</p>`,
        f.phrase && `<h3>My phrase for ${year}</h3><p><strong>${esc(f.phrase)}</strong></p>`,
        goals.length && `<h3>Goals to start ${year}</h3><ul>${goals.map((g) => `<li>${esc(g.title)}</li>`).join("")}</ul>`,
      ].filter(Boolean).join("");
      await ent.Note.create({ title: `${prev} reflection`, content: html, attachments: [] }).catch(() => {});
      const patch = { ...(f.phrase.trim() ? { monthly_word: f.phrase.trim(), year_word_year: year } : {}), year_reset: { ...(prefs?.year_reset || {}), [year]: { done: true, at: new Date().toISOString() } } };
      if (prefs?.id) await ent.UserPreferences.update(prefs.id, patch).catch(() => {});
      window.dispatchEvent(new CustomEvent("guia:prefs-patch", { detail: patch }));
      try { localStorage.removeItem(draftKey(year)); } catch { /* */ }
      onDone(goals.length);
    } catch { setErr("Couldn't save everything. Check your connection and try again."); setBusy(false); }
  };

  const Tile = ({ n, l }) => <div className="bg-card border border-border/70 rounded-xl py-2.5 text-center"><p className="text-[16px] text-foreground">{n ?? "–"}</p><p className="text-[10.5px] text-muted-foreground">{l}</p></div>;
  const next = () => set("step")(f.step + 1);

  return (
    <div className="fixed inset-0 z-[65] bg-background flex flex-col" style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}>
      <div className="flex items-center gap-2 px-4 pt-3 pb-2">
        {f.step > 0 ? <button type="button" onClick={() => set("step")(f.step - 1)} aria-label="Back" className="w-8 h-8 -ml-1 flex items-center justify-center text-muted-foreground"><ChevronLeft className="w-5 h-5" /></button> : <span className="w-8" />}
        <div className="flex-1 flex gap-1.5">{[0, 1, 2].map((i) => <span key={i} className={`flex-1 h-[3px] rounded-full ${i <= f.step ? "bg-[#3A352F]" : "bg-[#E8E2DA]"}`} />)}</div>
        <button type="button" onClick={onClose} aria-label="Close" className="w-8 h-8 -mr-1 flex items-center justify-center text-muted-foreground"><X className="w-5 h-5" strokeWidth={1.5} /></button>
      </div>
      <div className="flex-1 overflow-y-auto px-5 pb-6">
        {f.step === 0 && (
          <>
            <h2 className="font-heading text-[30px] text-foreground leading-tight mt-2">Your {prev}</h2>
            <p className="text-[13px] text-muted-foreground mt-1">A quick look back before you start {year}.</p>
            <div className="grid grid-cols-4 gap-1.5 mt-4">
              <Tile n={stats?.trips} l={stats?.trips === 1 ? "trip" : "trips"} />
              <Tile n={stats?.goals} l="goals done" />
              <Tile n={stats?.tasks} l="tasks done" />
              <Tile n={stats?.notes} l="notes" />
            </div>
            <p className={lbl}>What are you proudest of?</p>
            <textarea value={f.proud} onChange={(e) => set("proud")(e.target.value)} rows={3} maxLength={600} className={area} />
            <p className={lbl}>What are you leaving behind?</p>
            <textarea value={f.leave} onChange={(e) => set("leave")(e.target.value)} rows={2} maxLength={600} className={area} />
            <p className={lbl}>What are you carrying into {year}?</p>
            <textarea value={f.carry} onChange={(e) => set("carry")(e.target.value)} rows={2} maxLength={600} className={area} />
            <p className="text-[11.5px] text-muted-foreground mt-2">All optional. Tap the mic on your keyboard to talk instead.</p>
          </>
        )}
        {f.step === 1 && (
          <>
            <h2 className="font-heading text-[30px] text-foreground leading-tight mt-2">Your phrase for {year}</h2>
            <p className="text-[13px] text-muted-foreground mt-1">A word or a few. It stays on Home all year.</p>
            <input value={f.phrase} onChange={(e) => set("phrase")(e.target.value)} maxLength={40} placeholder="Rooted & open" autoComplete="off" className="w-full mt-4 bg-card border border-border rounded-2xl px-4 py-5 text-center font-heading italic text-[28px] focus:outline-none focus:border-[#A7773F]" />
            {lastPhrase && <p className="text-[12px] text-muted-foreground mt-3">{prev} was <em>“{lastPhrase}”</em>.</p>}
            {(f.proud || f.leave || f.carry) && (
              ideas === null ? <p className="text-[12px] text-muted-foreground mt-3 flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" />Finding ideas from your answers…</p>
                : ideas.phrases.length > 0 && (
                  <>
                    <p className="text-[12px] text-muted-foreground mt-3 mb-1.5">Ideas from your answers:</p>
                    <div className="flex flex-wrap gap-1.5">{ideas.phrases.map((p) => <button key={p} type="button" onClick={() => set("phrase")(p)} className="px-3 py-1.5 rounded-full border border-dashed border-[#D9D0C4] bg-card text-[12.5px] text-muted-foreground">{p}</button>)}</div>
                  </>
                )
            )}
          </>
        )}
        {f.step === 2 && (
          <>
            <h2 className="font-heading text-[30px] text-foreground leading-tight mt-2">Three goals for {year}</h2>
            <p className="text-[13px] text-muted-foreground mt-1">Start with three. You can add more anytime.</p>
            <div className="space-y-2 mt-4">
              {f.goals.map((g, i) => (
                <div key={i} className="bg-card border border-border/70 rounded-2xl px-3 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-[#F3EDE6] text-[#A7773F] text-[11.5px] flex items-center justify-center flex-shrink-0">{i + 1}</span>
                    <input value={g.title} onChange={(e) => setF((x) => ({ ...x, goals: x.goals.map((y, j) => (j === i ? { ...y, title: e.target.value } : y)) }))} placeholder="A goal for this year" maxLength={80} autoComplete="off" className="flex-1 min-w-0 bg-transparent text-[14px] focus:outline-none" />
                    {f.goals.length > 3 && <button type="button" onClick={() => setF((x) => ({ ...x, goals: x.goals.filter((_, j) => j !== i) }))} aria-label="Remove" className="p-1 text-muted-foreground"><X className="w-3.5 h-3.5" /></button>}
                  </div>
                  {g.title.trim() && (
                    <div className="flex flex-wrap gap-1 mt-2 pl-8">
                      {CATS.map(([v, l]) => <button key={v} type="button" onClick={() => setF((x) => ({ ...x, goals: x.goals.map((y, j) => (j === i ? { ...y, category: v } : y)) }))} className={`px-2 py-0.5 rounded-full text-[11px] border ${g.category === v ? "bg-[#3A352F] text-[#FAF9F6] border-[#3A352F]" : "border-border text-muted-foreground"}`}>{l}</button>)}
                    </div>
                  )}
                </div>
              ))}
              <button type="button" onClick={() => addGoal()} className="w-full flex items-center justify-center gap-1 rounded-2xl border border-dashed border-border py-2.5 text-[12.5px] text-[#A7773F]"><Plus className="w-3.5 h-3.5" />Another goal</button>
            </div>
            {ideas?.goals?.filter((g) => !f.goals.some((y) => y.title.trim() === g)).length > 0 && (
              <>
                <p className="text-[12px] text-muted-foreground mt-4 mb-1.5">Ideas from your answers:</p>
                <div className="flex flex-wrap gap-1.5">{ideas.goals.filter((g) => !f.goals.some((y) => y.title.trim() === g)).map((g) => <button key={g} type="button" onClick={() => addGoal(g)} className="px-3 py-1.5 rounded-full border border-dashed border-[#D9D0C4] bg-card text-[12.5px] text-muted-foreground">+ {g}</button>)}</div>
              </>
            )}
            {err && <p className="text-[12.5px] text-[#9A4A3A] mt-3">{err}</p>}
          </>
        )}
      </div>
      <div className="px-5 pt-3 border-t border-border bg-background" style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 14px)" }}>
        {f.step < 2
          ? <button type="button" onClick={next} className="w-full h-12 rounded-full bg-[#3A352F] text-[#FAF9F6] text-[14.5px] font-medium">{f.step === 1 && !f.phrase.trim() ? "Skip for now" : "Next"}</button>
          : <button type="button" onClick={finish} disabled={busy || goals.length < 3} className="w-full h-12 rounded-full bg-[#3A352F] text-[#FAF9F6] text-[14.5px] font-medium disabled:opacity-45 inline-flex items-center justify-center gap-2">{busy && <Loader2 className="w-4 h-4 animate-spin" />}{goals.length < 3 ? `Finish · add ${3 - goals.length} more` : "Finish"}</button>}
      </div>
    </div>
  );
}

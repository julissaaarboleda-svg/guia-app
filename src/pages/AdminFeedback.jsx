import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, MessageCircle, Loader2, StickyNote } from "lucide-react";
import { base44 } from "@/api/base44Client";

// Admin feedback inbox (Settings → Admin → Feedback inbox). Access is checked
// on the server (ADMIN_EMAILS in entities.js); this page shows what it returns.
// Each item gets a status (New, In progress, Done, Won't do) and a private note.
const STATUS = [
  ["new", "New", "bg-[#EFE8DC] text-[#8A5F2F]"],
  ["in_progress", "In progress", "bg-[#E9EDF5] text-[#44546E]"],
  ["done", "Done", "bg-[#E4E9D5] text-[#566033]"],
  ["wont_do", "Won't do", "bg-[#F3E3E5] text-[#8F5F65]"],
];
const label = (k) => STATUS.find((s) => s[0] === k) || STATUS[0];

export default function AdminFeedback() {
  const nav = useNavigate();
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState("open"); // open = New + In progress
  const [busy, setBusy] = useState(null);
  const [noteFor, setNoteFor] = useState(null);
  const [noteText, setNoteText] = useState("");

  useEffect(() => {
    base44.entities.Feedback.filter({})
      .then(setItems)
      .catch((err) => setError(err.message || "Failed to load feedback"));
  }, []);

  const update = async (f, patch) => {
    setBusy(f.id);
    setItems((list) => list.map((x) => (x.id === f.id ? { ...x, ...patch } : x)));
    try { await base44.entities.Feedback.update(f.id, patch); }
    catch { setItems((list) => list.map((x) => (x.id === f.id ? f : x))); window.alert("Couldn't save that. Try again."); }
    finally { setBusy(null); }
  };

  const st = (f) => f.admin_status || "new";
  const counts = Object.fromEntries(STATUS.map(([k]) => [k, (items || []).filter((f) => st(f) === k).length]));
  const shown = (items || []).filter((f) => (filter === "all" ? true : filter === "open" ? ["new", "in_progress"].includes(st(f)) : st(f) === filter));

  return (
    <div className="p-6 md:p-8 max-w-2xl mx-auto pb-32 md:pb-8">
      <button type="button" onClick={() => nav("/settings")} className="flex items-center gap-1.5 text-[13px] text-muted-foreground mb-3"><ArrowLeft className="w-4 h-4" />Settings</button>
      <h1 className="text-2xl font-heading font-bold text-foreground mb-1">Feedback inbox</h1>
      <p className="text-muted-foreground font-body text-sm mb-4">What testers sent, newest first. Only you see this.</p>

      {items && items.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar mb-4">
          {[["open", `Open · ${counts.new + counts.in_progress}`], ...STATUS.map(([k, l]) => [k, `${l} · ${counts[k]}`]), ["all", `All · ${items.length}`]].map(([k, l]) => (
            <button key={k} type="button" onClick={() => setFilter(k)}
              className={`px-3 py-1 rounded-full text-[12px] whitespace-nowrap border ${filter === k ? "bg-[#2E2A27] text-[#F7F3EC] border-[#2E2A27]" : "border-border bg-card text-muted-foreground"}`}>{l}</button>
          ))}
        </div>
      )}

      {error && (
        <div className="bg-card border border-border rounded-2xl p-6 text-sm text-muted-foreground">
          {error.includes("403") || error.includes("Forbidden") ? "You don't have access to this page." : `Couldn't load feedback: ${error}`}
        </div>
      )}
      {!items && !error && <p className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />Loading…</p>}
      {items && items.length === 0 && <p className="text-sm text-muted-foreground">No feedback yet.</p>}
      {items && items.length > 0 && shown.length === 0 && <p className="text-sm text-muted-foreground">Nothing here.</p>}

      <div className="space-y-3">
        {shown.map((f) => {
          const [, sl, scls] = label(st(f));
          return (
            <div key={f.id} className="bg-card border border-border rounded-2xl p-4">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center flex-shrink-0"><MessageCircle className="w-4 h-4 text-muted-foreground" /></div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`text-[11px] rounded-full px-2 py-0.5 ${scls}`}>{sl}</span>
                    <span className="text-[11.5px] text-muted-foreground truncate">{f.from_name || f.from_email || "A tester"}{f.page ? ` · ${f.page}` : ""}</span>
                  </div>
                  <p className="text-sm text-foreground whitespace-pre-wrap">{f.message}</p>
                  <p className="text-xs text-muted-foreground mt-1.5">{f.created_date ? new Date(f.created_date).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "Unknown date"}</p>
                  {f.admin_note && noteFor !== f.id && <p className="text-[12.5px] text-[#5A4630] bg-[#F3E8D6] rounded-lg px-2.5 py-1.5 mt-2 whitespace-pre-wrap">{f.admin_note}</p>}
                  {noteFor === f.id && (
                    <div className="mt-2">
                      <textarea value={noteText} onChange={(e) => setNoteText(e.target.value)} rows={3} placeholder="Private note, like what you changed"
                        className="w-full rounded-lg border border-border bg-background px-2.5 py-2 outline-none" style={{ fontSize: 16 }} />
                      <div className="flex gap-2 mt-1.5">
                        <button type="button" onClick={async () => { await update(f, { admin_note: noteText.trim() }); setNoteFor(null); }} className="h-8 px-4 rounded-full bg-[#2E2A27] text-[#F7F3EC] text-[12.5px]">Save note</button>
                        <button type="button" onClick={() => setNoteFor(null)} className="h-8 px-3 rounded-full text-[12.5px] text-muted-foreground">Cancel</button>
                      </div>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-1.5 mt-3">
                    {STATUS.map(([k, l]) => (
                      <button key={k} type="button" disabled={busy === f.id || st(f) === k} onClick={() => update(f, { admin_status: k })}
                        className={`h-7 px-2.5 rounded-full text-[11.5px] border ${st(f) === k ? "border-[#A7773F] bg-[#EFE8DC] text-[#8A5F2F]" : "border-border text-muted-foreground"}`}>{l}</button>
                    ))}
                    {noteFor !== f.id && (
                      <button type="button" onClick={() => { setNoteFor(f.id); setNoteText(f.admin_note || ""); }} className="h-7 px-2.5 rounded-full text-[11.5px] text-[#8A5F2F] flex items-center gap-1"><StickyNote className="w-3.5 h-3.5" />{f.admin_note ? "Edit note" : "Add note"}</button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

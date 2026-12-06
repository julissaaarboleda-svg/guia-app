import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, ChevronLeft, ChevronRight, Plus, Download, X, Lock, Sparkles, AlertCircle, Loader2, Camera, CalendarDays, Users, Trash2, Check } from "lucide-react";
import { ent } from "@/lib/freshEntities";
import { base44 } from "@/api/base44Client";
import { imagePayload } from "@/components/notes/LinkPlaceImport";
import Avatar from "@/components/social/Avatar";
import { loadSocial, socialCache, families as fetchFamilies, createFamily, updateFamily, joinFamily, leaveFamily, familyWeek } from "@/lib/social";
import { iso, fromIso, addDays, weekStart, weekDays, clock, occurrences, parseICS, familyNotes } from "@/lib/events";

const COGNAC = "#A7773F";
const KIND_COLOR = { event: COGNAC, task: "#C9BBA8", step: "#C9BBA8", bill: "#A77C81", plan: "#7D8A53", trip: "#6F7D8C" };
const VIS = [["family", "Family"], ["busy", "Family sees “Busy”"], ["private", "Just me"]];

function useLockScroll() {
  useEffect(() => {
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);
}
function Sheet({ title, onClose, children, footer }) {
  useLockScroll();
  return (
    <div className="fixed inset-0 z-[70] bg-black/30 flex items-end md:items-center justify-center" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full md:max-w-md bg-background rounded-t-3xl md:rounded-3xl max-h-[90dvh] flex flex-col">
        <div className="flex items-center justify-between px-5 pt-4 pb-1">
          <h2 className="font-heading text-[20px] text-foreground">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="w-8 h-8 rounded-full flex items-center justify-center text-muted-foreground hover:bg-secondary"><X className="w-4 h-4" /></button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-3">{children}</div>
        {footer && <div className="px-5 pt-2 border-t border-border" style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 16px)" }}>{footer}</div>}
      </div>
    </div>
  );
}
const field = "w-full bg-card border border-border rounded-xl px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-[#A7773F]";
const Label = ({ children }) => <p className="text-[10.5px] font-semibold tracking-[0.14em] uppercase text-muted-foreground mt-4 mb-1.5">{children}</p>;
function Chips({ options, value, onChange, multi }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map(([v, l]) => {
        const on = multi ? value.includes(v) : value === v;
        return (
          <button key={v} type="button" onClick={() => onChange(multi ? (on ? value.filter((x) => x !== v) : [...value, v]) : v)}
            className={`px-3 py-1.5 rounded-full text-[12.5px] border ${on ? "bg-[#2E2A27] text-[#F7F3EC] border-[#2E2A27]" : "bg-card border-border text-muted-foreground"}`}>{l}</button>
        );
      })}
    </div>
  );
}

// ---- Add or edit an event ----
function EventSheet({ initial, people, defaultVis, onClose, onSaved }) {
  const editing = !!initial?.id;
  const [f, setF] = useState(() => ({ title: "", date: iso(new Date()), time: "", end_time: "", location: "", repeat: "none", who: [], visibility: defaultVis, ...initial }));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const save = async () => {
    if (!f.title.trim() || !f.date) return;
    setBusy(true); setErr("");
    const rec = { title: f.title.trim(), date: f.date, time: f.time || "", end_time: f.end_time || "", location: f.location || "", repeat: f.repeat, who: f.who, visibility: f.visibility, until: f.until || "", skip: f.skip || [] };
    try {
      if (editing) await ent.CalEvent.update(initial.id, rec); else await ent.CalEvent.create(rec);
      onSaved();
    } catch { setErr("Couldn't save. Check your connection and try again."); setBusy(false); }
  };
  const remove = async () => {
    if (!window.confirm(f.repeat !== "none" ? "Delete this event and all its repeats?" : "Delete this event?")) return;
    setBusy(true);
    try { await ent.CalEvent.delete(initial.id); onSaved(); } catch { setErr("Couldn't delete. Try again."); setBusy(false); }
  };
  return (
    <Sheet title={editing ? "Edit event" : "New event"} onClose={onClose}
      footer={(
        <div className="flex gap-2">
          {editing && <button onClick={remove} disabled={busy} aria-label="Delete event" className="w-11 h-11 rounded-full border border-border flex items-center justify-center text-muted-foreground"><Trash2 className="w-4 h-4" /></button>}
          <button onClick={save} disabled={busy || !f.title.trim()} className="flex-1 bg-[#A7773F] text-[#F7F3EC] py-3 rounded-full text-sm font-medium disabled:opacity-50">{busy ? "Saving…" : "Save event"}</button>
        </div>
      )}>
      <input value={f.title} onChange={set("title")} placeholder="What's happening?" className={field} autoFocus={!editing} />
      <div className="grid grid-cols-2 gap-2 mt-2">
        <input type="date" value={f.date} onChange={set("date")} className={field} aria-label="Date" />
        <input type="time" value={f.time} onChange={set("time")} className={field} aria-label="Start time" />
      </div>
      {f.time && <div className="grid grid-cols-2 gap-2 mt-2"><span className="text-[12px] text-muted-foreground self-center pl-1">Ends (optional)</span><input type="time" value={f.end_time} onChange={set("end_time")} className={field} aria-label="End time" /></div>}
      <input value={f.location} onChange={set("location")} placeholder="Where (optional)" className={`${field} mt-2`} />
      <Label>Repeats</Label>
      <Chips options={[["none", "Never"], ["weekly", "Weekly"], ["monthly", "Monthly"], ["yearly", "Yearly"]]} value={f.repeat} onChange={(v) => setF((x) => ({ ...x, repeat: v }))} />
      {people.length > 1 && (
        <>
          <Label>Who's going</Label>
          <Chips multi options={people.map((p) => [p.id, p.isMe ? "You" : p.first])} value={f.who} onChange={(v) => setF((x) => ({ ...x, who: v }))} />
        </>
      )}
      <Label>Who can see it</Label>
      <Chips options={VIS} value={f.visibility} onChange={(v) => setF((x) => ({ ...x, visibility: v }))} />
      {err && <p className="text-[12.5px] text-[#8F5F65] mt-2">{err}</p>}
    </Sheet>
  );
}

// ---- One-time import: a calendar file, or a screenshot ----
function ImportSheet({ hasFamily, onClose, onDone }) {
  const [found, setFound] = useState(null);
  const [off, setOff] = useState(new Set());
  const [vis, setVis] = useState(hasFamily ? "busy" : "private");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [help, setHelp] = useState(false);
  const fileRef = useRef(null), shotRef = useRef(null);

  const fromFile = async (file) => {
    if (!file) return;
    setErr("");
    let text = "";
    try {
      if (/\.zip$/i.test(file.name)) { setErr("Unzip the download first, then pick the .ics file inside."); return; }
      text = await file.text();
    } catch { setErr("Couldn't open that file."); return; }
    const list = parseICS(text);
    if (!list.length) { setErr(text.includes("BEGIN:VCALENDAR") ? "No upcoming events in the next 3 months." : "That doesn't look like a calendar file (.ics)."); return; }
    setFound(list); setOff(new Set());
  };
  const fromShot = async (files) => {
    const list = [...(files || [])].slice(0, 4);
    if (!list.length) return;
    setBusy(true); setErr("");
    try {
      const all = [];
      for (const f of list) {
        const r = await base44.integrations.Core.EventsFromImage({ image: await imagePayload(f), today: iso(new Date()) });
        all.push(...(r.events || []));
      }
      const seen = new Set();
      const uniq = all.filter((e) => { const k = `${e.title}|${e.date}|${e.time}`; if (seen.has(k)) return false; seen.add(k); return true; })
        .map((e) => ({ ...e, repeat: "none" })).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
      if (!uniq.length) setErr("Couldn't find events in that picture. Try a clearer screenshot of a week or day view.");
      else { setFound(uniq); setOff(new Set()); }
    } catch (e) { setErr(e.message || "Couldn't read that picture."); }
    setBusy(false);
  };
  const add = async () => {
    const pick = found.filter((_, i) => !off.has(i));
    setBusy(true);
    try {
      for (const e of pick) await ent.CalEvent.create({ title: e.title, date: e.date, time: e.time || "", end_time: e.end_time || "", location: e.location || "", repeat: e.repeat || "none", until: e.until || "", who: [], visibility: vis, imported: true });
      onDone(pick.length);
    } catch { setErr("Some events couldn't be added. Try again."); setBusy(false); }
  };

  if (found) {
    const n = found.length - off.size;
    return (
      <Sheet title={`Found ${found.length} ${found.length === 1 ? "event" : "events"}`} onClose={onClose}
        footer={<button onClick={add} disabled={busy || !n} className="w-full bg-[#A7773F] text-[#F7F3EC] py-3 rounded-full text-sm font-medium disabled:opacity-50">{busy ? "Adding…" : `Add ${n} ${n === 1 ? "event" : "events"}`}</button>}>
        <p className="text-[12.5px] text-muted-foreground">Coming up in the next 3 months. Untick anything you don't need.</p>
        <ul className="mt-2">
          {found.map((e, i) => {
            const on = !off.has(i);
            return (
              <li key={i}>
                <button type="button" onClick={() => setOff((s) => { const x = new Set(s); if (x.has(i)) x.delete(i); else x.add(i); return x; })} className="w-full flex items-center gap-3 py-2 border-t border-border/60 text-left">
                  <span className={`w-5 h-5 rounded-md border flex items-center justify-center flex-shrink-0 ${on ? "bg-[#7D8A53] border-[#7D8A53] text-white" : "border-[#C9BBA8]"}`}>{on && <Check className="w-3 h-3" strokeWidth={3} />}</span>
                  <span className="flex-1 min-w-0">
                    <span className={`block text-[13.5px] truncate ${on ? "text-foreground" : "text-muted-foreground"}`}>{e.title}</span>
                    <span className="block text-[11.5px] text-muted-foreground">{fromIso(e.date).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}{e.time ? ` · ${clock(e.time)}` : ""}{e.repeat && e.repeat !== "none" ? ` · repeats ${e.repeat}` : ""}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <Label>New events are seen by</Label>
        <Chips options={VIS} value={vis} onChange={setVis} />
        {err && <p className="text-[12.5px] text-[#8F5F65] mt-2">{err}</p>}
      </Sheet>
    );
  }

  const opt = (Icon, title, sub, onClick) => (
    <button type="button" onClick={onClick} disabled={busy} className="w-full flex items-center gap-3 bg-card border border-border rounded-2xl px-3.5 py-3 text-left disabled:opacity-60 mt-2">
      <span className="w-9 h-9 rounded-xl bg-[#F3E7D8] text-[#A7773F] flex items-center justify-center flex-shrink-0"><Icon className="w-[18px] h-[18px]" strokeWidth={1.6} /></span>
      <span className="min-w-0"><span className="block text-[14px] text-foreground">{title}</span><span className="block text-[12px] text-muted-foreground">{sub}</span></span>
    </button>
  );
  return (
    <Sheet title="Bring in your schedule" onClose={onClose}>
      <p className="text-[12.5px] text-muted-foreground">Guía adds what's coming up, once. It doesn't stay connected, so after this you plan here.</p>
      {opt(CalendarDays, "Calendar file", "From Google, Apple or Outlook (.ics)", () => fileRef.current?.click())}
      <button type="button" onClick={() => setHelp((v) => !v)} className="text-[12px] text-[#A7773F] mt-1.5 ml-1">How do I get the file?</button>
      {help && (
        <div className="bg-card border border-border rounded-2xl p-3.5 mt-1.5 text-[12.5px] text-foreground space-y-2">
          <p><b className="font-medium">Google Calendar</b> (on a computer): open calendar.google.com → the gear → Settings → Import &amp; export → Export. Unzip the download and pick the .ics file here.</p>
          <p><b className="font-medium">Apple Calendar</b> (on a Mac): select the calendar → File → Export → Export.</p>
          <p><b className="font-medium">Outlook</b>: Calendar → Share → Publish, or save the calendar as an .ics file.</p>
          <p className="text-muted-foreground">On your phone? A screenshot is easier.</p>
        </div>
      )}
      {opt(Camera, "Screenshot of your calendar", "A week or day view works best · uses 1 AI use each", () => shotRef.current?.click())}
      {busy && <p className="text-[12.5px] text-muted-foreground mt-3 inline-flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" />Reading your calendar…</p>}
      {err && <p className="text-[12.5px] text-[#8F5F65] mt-3">{err}</p>}
      <input ref={fileRef} type="file" accept=".ics,text/calendar" className="hidden" onChange={(e) => { fromFile(e.target.files?.[0]); e.target.value = ""; }} />
      <input ref={shotRef} type="file" accept="image/*,image/heic,image/heif,.heic,.heif" multiple className="hidden" onChange={(e) => { fromShot(e.target.files); e.target.value = ""; }} />
    </Sheet>
  );
}

// ---- Create or manage a family group ----
function FamilySheet({ fam, onClose, onDone }) {
  const owner = !fam || fam.isOwner;
  const [name, setName] = useState(fam?.name || "");
  const [s, setS] = useState(socialCache());
  const [picked, setPicked] = useState([]);
  const [extra, setExtra] = useState([]);
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => { loadSocial(true).then(setS).catch(() => {}); }, []);
  const members = fam?.members || [];
  const friends = (s?.friends || []).filter((f) => !members.some((m) => m.id === f.id));
  const addName = () => { const n = newName.trim(); if (n) { setExtra((x) => [...x, n]); setNewName(""); } };
  const people = () => [...picked.map((id) => ({ id, account: true })), ...[...extra, ...(newName.trim() ? [newName.trim()] : [])].map((n) => ({ name: n, account: false }))];

  const save = async () => {
    setBusy(true); setErr("");
    try {
      const r = fam ? await updateFamily(fam.id, { name: name.trim() || fam.name, add: people() }) : await createFamily(name.trim() || "Family", people());
      onDone(r);
    } catch (e) { setErr(e.message || "Couldn't save. Try again."); setBusy(false); }
  };
  const remove = async (m) => {
    if (!window.confirm(`Remove ${m.first || m.name} from ${fam.name}?`)) return;
    setBusy(true);
    try { onDone(await updateFamily(fam.id, { remove: [m.id] }), true); } catch { setErr("Couldn't remove them."); }
    setBusy(false);
  };
  const leave = async () => {
    if (!window.confirm(fam.isOwner ? `Delete ${fam.name}? Everyone's events stay in their own calendars.` : `Leave ${fam.name}?`)) return;
    setBusy(true);
    try { await leaveFamily(fam.id); onDone(null); } catch { setErr("Couldn't do that. Try again."); setBusy(false); }
  };
  const canSave = !fam ? true : picked.length || extra.length || newName.trim() || (name.trim() && name.trim() !== fam.name);

  return (
    <Sheet title={fam ? fam.name : "Start a family group"} onClose={onClose}
      footer={owner && canSave ? <button onClick={save} disabled={busy} className="w-full bg-[#A7773F] text-[#F7F3EC] py-3 rounded-full text-sm font-medium disabled:opacity-50">{busy ? "Saving…" : fam ? "Save" : "Create family"}</button> : null}>
      {!fam && <p className="text-[12.5px] text-muted-foreground">See everyone's week in one place. Each person decides which of their events the family sees.</p>}
      {owner && <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Family name, like Arboleda family" className={`${field} mt-3`} />}
      {fam && (
        <>
          <Label>People</Label>
          {members.map((m) => (
            <div key={m.id} className="flex items-center gap-3 py-2 border-t border-border/60">
              <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: m.color }} />
              <span className="flex-1 text-[14px] text-foreground">{m.id === s?.me?.id ? "You" : m.name}</span>
              <span className="text-[11.5px] text-muted-foreground">{m.id === fam.owner ? "Admin" : !m.account ? "No account" : m.status === "invited" ? "Invited" : "Guía friend"}</span>
              {fam.isOwner && m.id !== fam.owner && <button onClick={() => remove(m)} disabled={busy} aria-label={`Remove ${m.first}`} className="w-7 h-7 rounded-full flex items-center justify-center text-muted-foreground hover:bg-secondary"><X className="w-3.5 h-3.5" /></button>}
            </div>
          ))}
        </>
      )}
      {owner && (
        <>
          <Label>{fam ? "Add Guía friends" : "Guía friends"}</Label>
          {!s && <p className="text-[13px] text-muted-foreground inline-flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" />Loading friends…</p>}
          {s && !friends.length && <p className="text-[12.5px] text-muted-foreground">{(s.friends || []).length ? "All your Guía friends are in this group." : <>No Guía friends yet. <Link to="/settings#friends" className="text-[#A7773F]">Find friends</Link></>}</p>}
          {friends.map((f) => {
            const on = picked.includes(f.id);
            return (
              <button key={f.id} type="button" onClick={() => setPicked((p) => (on ? p.filter((x) => x !== f.id) : [...p, f.id]))} className="w-full flex items-center gap-3 py-2 border-t border-border/60 text-left">
                <Avatar person={f} size={28} /><span className="flex-1 text-[14px] text-foreground">{f.name}</span>
                <span className={`w-5 h-5 rounded-full border flex items-center justify-center ${on ? "bg-[#7D8A53] border-[#7D8A53] text-white" : "border-[#C9BBA8]"}`}>{on && <Check className="w-3 h-3" strokeWidth={3} />}</span>
              </button>
            );
          })}
          <Label>Someone without Guía</Label>
          <p className="text-[12px] text-muted-foreground mb-2">Like a child. You add their events for them.</p>
          {extra.map((n, i) => <div key={i} className="flex items-center justify-between py-1.5 text-[14px] text-foreground">{n}<button onClick={() => setExtra((x) => x.filter((_, j) => j !== i))} aria-label={`Remove ${n}`} className="text-muted-foreground"><X className="w-3.5 h-3.5" /></button></div>)}
          <div className="flex gap-2">
            <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Their name" className={field} />
            <button type="button" onClick={addName} disabled={!newName.trim()} className="px-4 rounded-xl border border-border text-sm text-foreground disabled:opacity-40">Add</button>
          </div>
        </>
      )}
      {err && <p className="text-[12.5px] text-[#8F5F65] mt-2">{err}</p>}
      {fam && <button onClick={leave} disabled={busy} className="w-full mt-5 border border-border py-2.5 rounded-full text-[13.5px] text-[#8F5F65]">{fam.isOwner ? "Delete family group" : "Leave family group"}</button>}
    </Sheet>
  );
}

export default function CalendarPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [day, setDay] = useState(() => (params.get("date") ? fromIso(params.get("date")) : new Date()));
  const [view, setView] = useState(params.get("family") ? "family" : "mine");
  const [data, setData] = useState({ events: [], tasks: [], goals: [], fin: [], trips: [] });
  const [loading, setLoading] = useState(true);
  const [fams, setFams] = useState([]);
  const [famId, setFamId] = useState(null);
  const [famWeek, setFamWeek] = useState(null);
  const [famErr, setFamErr] = useState("");
  const [sheet, setSheet] = useState(null); // { kind: "event", initial } | { kind: "import" } | { kind: "family", fam }
  const [s, setS] = useState(socialCache());

  const load = async () => {
    const [events, tasks, goals, fin, trips] = await Promise.all([
      ent.CalEvent.list("date").catch(() => []), ent.Task.list("-due_date", 200).catch(() => []), ent.Goal.list().catch(() => []),
      ent.FinanceItem.list().catch(() => []), ent.Trip.list("-start_date").catch(() => []),
    ]);
    setData({ events, tasks, goals, fin, trips });
    setLoading(false);
  };
  const loadFams = () => fetchFamilies().then((r) => {
    const list = r.families || [];
    setFams(list);
    setFamId((cur) => (list.some((f) => f.id === cur) ? cur : (list.find((f) => f.myStatus === "joined") || {}).id || null));
  }).catch(() => {});
  useEffect(() => { load(); loadFams(); loadSocial(false).then(setS).catch(() => {}); }, []);
  useEffect(() => { if (params.get("date") || params.get("family")) setParams({}, { replace: true }); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const fam = fams.find((f) => f.id === famId) || null;
  const invites = fams.filter((f) => f.myStatus === "invited");
  const loadWeek = () => { if (!famId) { setFamWeek(null); return; } setFamErr(""); familyWeek(famId).then(setFamWeek).catch((e) => setFamErr(e.message || "Couldn't load the family week.")); };
  useEffect(() => { if (view === "family") loadWeek(); }, [view, famId]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = weekStart(day);
  const days = weekDays(start);
  const from = iso(days[0]), to = iso(days[6]);
  const dayIso = iso(day);
  const todayIso = iso(new Date());
  const meId = s?.me?.id;

  // Everything dated in my week.
  const mine = useMemo(() => {
    const out = [];
    for (const e of data.events) for (const d of occurrences(e, from, to)) out.push({ key: `ev-${e.id}-${d}`, kind: "event", date: d, time: e.time, end_time: e.end_time, title: e.title, sub: [e.time ? clock(e.time) : "All day", e.location, e.visibility === "private" ? "just you" : e.visibility === "busy" ? "family sees Busy" : ""].filter(Boolean).join(" · "), ev: e });
    for (const t of data.tasks) if (!t.completed && t.due_date) { const d = String(t.due_date).slice(0, 10); if (d >= from && d <= to) out.push({ key: `t-${t.id}`, kind: "task", date: d, title: t.title, sub: "Task", to: `/goals?task=${t.id}` }); }
    for (const g of data.goals) (g.sub_tasks || []).forEach((st, i) => { if (!st.completed && st.due_date) { const d = String(st.due_date).slice(0, 10); if (d >= from && d <= to) out.push({ key: `s-${g.id}-${i}`, kind: "step", date: d, title: st.text, sub: g.title, to: `/goals?goal=${g.id}` }); } });
    for (const b of data.fin) if (b.type === "bill" && !b.paid && b.due_date) { const d = String(b.due_date).slice(0, 10); if (d >= from && d <= to) out.push({ key: `b-${b.id}`, kind: "bill", date: d, title: b.name, sub: Number(b.amount) ? `Bill · $${Number(b.amount).toLocaleString()}` : "Bill", to: "/finance" }); }
    for (const t of data.trips) if (t.start_date) {
      const a = String(t.start_date).slice(0, 10), z = String(t.end_date || t.start_date).slice(0, 10);
      for (const d of days.map(iso)) if (d >= a && d <= z) out.push({ key: `tr-${t.id}-${d}`, kind: "trip", date: d, title: d === a ? `Trip: ${t.title}` : d === z ? `Back from ${t.title}` : t.title, sub: "Trip", to: `/travel?openTrip=${t.id}` });
    }
    for (const p of s?.plans || []) if (p.date && !p.closed && p.date >= from && p.date <= to) {
      const st = p.mine ? "in" : (p.guests || []).find((g) => g.id === meId)?.status;
      if (st !== "out") out.push({ key: `p-${p.id}`, kind: "plan", date: p.date, time: p.time || "", title: p.place?.name || "Plan", sub: [p.time ? clock(p.time) : "", p.mine ? "Your plan" : `${p.owner?.first || "A friend"}'s plan`].filter(Boolean).join(" · "), to: "/notes?places=plans" });
    }
    return out.sort((x, y) => (x.date + (x.time || "")).localeCompare(y.date + (y.time || "")));
  }, [data, s, from, to]); // eslint-disable-line react-hooks/exhaustive-deps

  // The family's week.
  const people = useMemo(() => (fam?.members || []).filter((m) => m.status === "joined").map((m) => ({ ...m, isMe: m.id === meId })), [fam, meId]);
  const family = useMemo(() => {
    if (!famWeek) return [];
    const out = [];
    for (const e of famWeek.events || []) for (const d of occurrences(e, from, to)) {
      const who = e.who.map((id) => people.find((p) => p.id === id)).filter(Boolean);
      out.push({ key: `f-${e.owner}-${e.id}-${d}`, kind: "family", date: d, time: e.time, end_time: e.end_time, title: e.title, busy: e.busy, person: who[0]?.id || e.owner, color: who[0]?.color || "#C9BBA8",
        sub: [e.time ? `${clock(e.time)}${e.end_time ? `–${clock(e.end_time)}` : ""}` : "All day", who.map((p) => (p.isMe ? "You" : p.first)).join(", "), e.location].filter(Boolean).join(" · "),
        ev: e.owner === meId ? data.events.find((x) => x.id === e.id) : null });
    }
    return out.sort((x, y) => (x.date + (x.time || "")).localeCompare(y.date + (y.time || "")));
  }, [famWeek, people, from, to, data.events, meId]);
  const notes = useMemo(() => (view === "family" && people.length > 1 ? familyNotes(family, days, people) : []), [view, family, people]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = view === "family" ? family : mine;
  const dotsFor = (d) => {
    const ds = iso(d);
    const items = list.filter((x) => x.date === ds);
    if (view === "family") return [...new Set(items.map((x) => x.color))].slice(0, 3);
    return [...new Set(items.map((x) => KIND_COLOR[x.kind]))].slice(0, 3);
  };
  const todays = list.filter((x) => x.date === dayIso);
  const dayNotes = notes.filter((n) => n.kind === "free" || n.date === dayIso);
  const defaultVis = fams.some((f) => f.myStatus === "joined") ? "family" : "private";

  const tap = (it) => {
    if (it.ev) setSheet({ kind: "event", initial: it.ev });
    else if (it.to) navigate(it.to);
  };

  return (
    <div className="max-w-[760px] mx-auto w-full px-5 md:px-8 pt-4 pb-28">
      <div className="flex items-center gap-2">
        <button onClick={() => navigate(-1)} aria-label="Back" className="w-9 h-9 -ml-2 flex items-center justify-center rounded-full text-muted-foreground hover:bg-secondary"><ArrowLeft className="w-5 h-5" /></button>
        <h1 className="font-heading text-[28px] text-foreground flex-1">{start.toLocaleDateString("en-US", { month: "long" })}{days[6].getMonth() !== start.getMonth() ? ` – ${days[6].toLocaleDateString("en-US", { month: "short" })}` : ""}</h1>
        <div className="inline-flex bg-secondary rounded-full p-0.5">
          {[["mine", "Mine"], ["family", "Family"]].map(([v, l]) => (
            <button key={v} onClick={() => setView(v)} className={`px-3.5 py-1.5 rounded-full text-[12.5px] ${view === v ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"}`}>{l}</button>
          ))}
        </div>
      </div>

      {invites.map((f) => (
        <div key={f.id} className="bg-card border border-border rounded-2xl p-3.5 mt-3">
          <p className="text-[13.5px] text-foreground"><b className="font-medium">{(f.members.find((m) => m.id === f.owner) || {}).first || "A friend"}</b> added you to <b className="font-medium">{f.name}</b></p>
          <p className="text-[12px] text-muted-foreground mt-0.5">You'll see the family week. Your events stay private unless you share them.</p>
          <div className="flex gap-2 mt-2.5">
            <button onClick={async () => { await joinFamily(f.id, true).catch(() => {}); await loadFams(); setFamId(f.id); setView("family"); }} className="flex-1 bg-[#A7773F] text-[#F7F3EC] py-2 rounded-full text-[13px]">Join</button>
            <button onClick={async () => { await joinFamily(f.id, false).catch(() => {}); loadFams(); }} className="flex-1 border border-border py-2 rounded-full text-[13px] text-muted-foreground">Not now</button>
          </div>
        </div>
      ))}

      {/* Week strip */}
      <div className="flex items-center gap-1 mt-4">
        <button onClick={() => setDay(addDays(day, -7))} aria-label="Previous week" className="w-7 h-7 flex items-center justify-center rounded-full text-muted-foreground hover:bg-secondary flex-shrink-0"><ChevronLeft className="w-4 h-4" /></button>
        <div className="flex-1 grid grid-cols-7 gap-1">
          {days.map((d) => {
            const ds = iso(d); const sel = ds === dayIso; const dots = dotsFor(d);
            return (
              <button key={ds} onClick={() => setDay(d)} className={`rounded-xl py-1.5 flex flex-col items-center ${sel ? "bg-[#2E2A27] text-[#F7F3EC]" : ds === todayIso ? "bg-[#F3E7D8] text-foreground" : "text-muted-foreground"}`}>
                <span className="text-[10.5px]">{d.toLocaleDateString("en-US", { weekday: "narrow" })}</span>
                <span className="text-[14px] font-medium">{d.getDate()}</span>
                <span className="flex gap-0.5 h-1.5 mt-0.5">{dots.map((c) => <span key={c} className="w-1.5 h-1.5 rounded-full" style={{ background: c }} />)}</span>
              </button>
            );
          })}
        </div>
        <button onClick={() => setDay(addDays(day, 7))} aria-label="Next week" className="w-7 h-7 flex items-center justify-center rounded-full text-muted-foreground hover:bg-secondary flex-shrink-0"><ChevronRight className="w-4 h-4" /></button>
      </div>
      {dayIso !== todayIso && <button onClick={() => setDay(new Date())} className="text-[12px] text-[#A7773F] mt-1.5">Back to today</button>}

      {view === "family" && !fam && (
        <div className="bg-card border border-border rounded-2xl p-4 mt-4 text-center">
          <Users className="w-6 h-6 text-[#A7773F] mx-auto" strokeWidth={1.5} />
          <p className="font-heading text-[18px] text-foreground mt-1">See your family's week</p>
          <p className="text-[12.5px] text-muted-foreground mt-1">Everyone in one view, with a color each. People choose what the family sees.</p>
          <button onClick={() => setSheet({ kind: "family", fam: null })} className="mt-3 bg-[#A7773F] text-[#F7F3EC] px-4 py-2 rounded-full text-[13px]">Start a family group</button>
        </div>
      )}

      {view === "family" && fam && (
        <div className="flex items-center gap-2 mt-3 flex-wrap">
          {fams.filter((f) => f.myStatus === "joined").length > 1 ? (
            <select value={famId} onChange={(e) => setFamId(e.target.value)} className="text-[12.5px] bg-card border border-border rounded-full px-3 py-1 text-foreground">
              {fams.filter((f) => f.myStatus === "joined").map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          ) : null}
          {people.map((p) => <span key={p.id} className="inline-flex items-center gap-1 text-[12px] text-muted-foreground"><span className="w-2 h-2 rounded-full" style={{ background: p.color }} />{p.isMe ? "You" : p.first}</span>)}
          <button onClick={() => setSheet({ kind: "family", fam })} className="ml-auto text-[12px] text-[#A7773F]">{fam.isOwner ? "Manage" : "Group"}</button>
        </div>
      )}

      {(view === "mine" || fam) && (
        <>
          {dayNotes.map((n) => (
            <div key={n.text} className={`flex items-center gap-2 rounded-xl px-3 py-2 mt-3 text-[12.5px] ${n.kind === "free" ? "bg-[#E8EBDD] text-[#566033]" : "bg-[#F8EDE9] text-[#8F4F45]"}`}>
              {n.kind === "free" ? <Sparkles className="w-3.5 h-3.5 flex-shrink-0" /> : <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />}{n.text}
            </div>
          ))}
          <p className="text-[10.5px] font-semibold tracking-[0.14em] uppercase text-muted-foreground mt-4 mb-1">{day.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}</p>
          {(loading || (view === "family" && !famWeek && !famErr)) ? (
            <p className="text-[13px] text-muted-foreground py-3 inline-flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" />Loading…</p>
          ) : famErr && view === "family" ? (
            <p className="text-[13px] text-[#8F5F65] py-3">{famErr}</p>
          ) : todays.length === 0 ? (
            <p className="text-[13px] text-muted-foreground py-3">Nothing planned.</p>
          ) : (
            <ul>
              {todays.map((it) => (
                <li key={it.key}>
                  <button type="button" onClick={() => tap(it)} disabled={!it.ev && !it.to} className="w-full flex items-stretch gap-3 py-2.5 border-t border-border/60 text-left">
                    <span className="w-[3px] rounded-full flex-shrink-0" style={{ background: it.color || KIND_COLOR[it.kind] }} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-[14px] text-foreground truncate">{it.title}</span>
                      <span className="block text-[12px] text-muted-foreground truncate">{it.sub}</span>
                    </span>
                    {it.busy && <Lock className="w-3.5 h-3.5 text-muted-foreground self-center" aria-label="Details are private" />}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <div className="flex gap-2 mt-5">
        <button onClick={() => setSheet({ kind: "event", initial: { date: dayIso, who: view === "family" && meId ? [meId] : [] } })} className="flex-1 inline-flex items-center justify-center gap-1.5 bg-[#A7773F] text-[#F7F3EC] py-2.5 rounded-full text-[13.5px] font-medium"><Plus className="w-4 h-4" /> Add event</button>
        <button onClick={() => setSheet({ kind: "import" })} className="flex-1 inline-flex items-center justify-center gap-1.5 border border-border text-[#A7773F] py-2.5 rounded-full text-[13.5px]"><Download className="w-4 h-4" /> Import</button>
      </div>

      {sheet?.kind === "event" && (
        <EventSheet initial={sheet.initial} people={people.length ? people : []} defaultVis={defaultVis} onClose={() => setSheet(null)}
          onSaved={() => { setSheet(null); load(); if (view === "family") setTimeout(loadWeek, 400); }} />
      )}
      {sheet?.kind === "import" && (
        <ImportSheet hasFamily={defaultVis === "family"} onClose={() => setSheet(null)} onDone={() => { setSheet(null); load(); if (view === "family") setTimeout(loadWeek, 400); }} />
      )}
      {sheet?.kind === "family" && (
        <FamilySheet fam={sheet.fam} onClose={() => setSheet(null)}
          onDone={(r, stay) => { if (!stay) setSheet(null); else setSheet({ kind: "family", fam: r }); loadFams().then(() => { if (r?.id) setFamId(r.id); }); if (view === "family") setTimeout(loadWeek, 300); }} />
      )}
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import DateField from "@/components/DateField";
import { X, Trash2, ImagePlus, Loader2, ChevronDown, ChevronRight, Check, Plus, Music, Camera, Link2, Copy, Hash, AtSign, Pencil } from "lucide-react";
import { ent } from "@/lib/freshEntities";
import { base44 } from "@/api/base44Client";
import PlaceFields from "@/components/calendar/PlaceFields";
import PlatformIcon from "@/components/posts/PlatformIcon";
import { PLATFORMS, STATUS, isUrl, cleanTag, cleanHandle, postText, usedTags } from "@/lib/posts";

export const field = "w-full bg-card border border-border rounded-xl px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-[#A7773F]";
const dt = `${field} min-w-0 max-w-full appearance-none [-webkit-appearance:none] text-center [&::-webkit-date-and-time-value]:text-center`;
const DEFAULT_TIME = "12:00";

export function PostSheetFrame({ title, onClose, children, footer, z = "z-[70]" }) {
  useEffect(() => {
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);
  return (
    <div className={`fixed inset-0 ${z} bg-black/30 flex items-end md:items-center justify-center`} onClick={onClose}>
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

const Label = ({ children }) => <p className="text-[10.5px] tracking-[0.14em] uppercase text-muted-foreground mt-5 mb-2">{children}</p>;

// One folded extra (Hashtags, Sound…): a row that shows what's inside and opens in place.
function Fold({ icon: Icon, title, summary, open, onToggle, children }) {
  return (
    <div className="border-t border-border/60 first:border-t-0">
      <button type="button" onClick={onToggle} aria-expanded={open} className="w-full flex items-center gap-3 px-3.5 py-2.5 text-left">
        <span className="w-8 h-8 rounded-[9px] bg-[#F3EFEA] text-[#6E6158] flex items-center justify-center flex-shrink-0"><Icon className="w-4 h-4" strokeWidth={1.6} /></span>
        <span className="flex-1 min-w-0">
          <span className="block text-[14px] text-foreground">{title}</span>
          {summary && !open && <span className="block text-[11.5px] text-muted-foreground truncate">{summary}</span>}
        </span>
        {open ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <span className="text-[12px] text-muted-foreground inline-flex items-center gap-0.5">{summary ? "" : "Add"}<ChevronRight className="w-4 h-4" /></span>}
      </button>
      {open && <div className="px-3.5 pb-3.5">{children}</div>}
    </div>
  );
}

// Type one, tap + (phones have no reliable Enter), and it becomes a chip.
function ChipInput({ value, onChange, prefix, placeholder, suggestions, clean }) {
  const [draft, setDraft] = useState("");
  const add = (raw) => {
    const t = clean(raw);
    if (t && !value.some((x) => x.toLowerCase() === t.toLowerCase())) onChange([...value, t]);
    setDraft("");
  };
  const sugg = (suggestions || []).filter((s) => !value.some((x) => x.toLowerCase() === s.toLowerCase()) && (!draft || s.toLowerCase().startsWith(clean(draft).toLowerCase()))).slice(0, 8);
  return (
    <div>
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-2">
          {value.map((t) => (
            <span key={t} className="inline-flex items-center gap-1 rounded-full border border-[#A7773F]/30 bg-[#A7773F]/12 pl-2.5 pr-1.5 py-1 text-[12.5px] text-foreground">
              {prefix}{t}
              <button type="button" onClick={() => onChange(value.filter((x) => x !== t))} aria-label={`Remove ${prefix}${t}`} className="text-muted-foreground"><X className="w-3 h-3" /></button>
            </span>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={placeholder} autoCapitalize="none" autoCorrect="off"
          onKeyDown={(e) => { if ((e.key === "Enter" || e.key === "," || e.key === " ") && draft.trim()) { e.preventDefault(); add(draft); } }}
          className={`${field} flex-1`} />
        <button type="button" onClick={() => add(draft)} disabled={!clean(draft)} aria-label="Add" className="w-11 flex-shrink-0 rounded-xl border border-[#A7773F]/40 text-[#A7773F] disabled:opacity-40 flex items-center justify-center"><Plus className="w-4 h-4" /></button>
      </div>
      {sugg.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-2">
          {sugg.map((s) => <button key={s} type="button" onClick={() => add(s)} className="rounded-full border border-dashed border-border px-2.5 py-1 text-[12px] text-muted-foreground">{prefix}{s}</button>)}
        </div>
      )}
    </div>
  );
}

function PlatformPicker({ value, onChange }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className={`${field} flex items-center gap-2 text-left`}>
        <span className="flex-1 min-w-0 truncate">
          {value.length ? (
            <span className="inline-flex items-center gap-2 flex-wrap">{value.map((id) => <span key={id} className="inline-flex items-center gap-1"><PlatformIcon id={id} /> {PLATFORMS.find(([p]) => p === id)?.[1]}</span>)}</span>
          ) : <span className="text-muted-foreground">Where will you post it?</span>}
        </span>
        <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="mt-1 bg-card border border-border rounded-xl overflow-hidden">
          {PLATFORMS.map(([id, label]) => {
            const on = value.includes(id);
            return (
              <button key={id} type="button" onClick={() => onChange(on ? value.filter((x) => x !== id) : [...value, id])} className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-[13.5px] text-left border-t border-border/50 first:border-t-0">
                <PlatformIcon id={id} className="w-4 h-4 text-muted-foreground" />
                <span className="flex-1">{label}</span>
                <span className={`w-5 h-5 rounded-md border flex items-center justify-center ${on ? "bg-[#8F7E74] border-[#8F7E74] text-white" : "border-[#C9BBA8]"}`}>{on && <Check className="w-3 h-3" strokeWidth={3} />}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function useCopied() {
  const [copied, setCopied] = useState(false);
  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* not allowed */ }
  };
  return [copied, copy];
}

// Add or edit a post (or an idea: a post with no date yet).
export default function PostSheet({ initial, allPosts = [], onClose, onSaved }) {
  const editing = !!initial?.id;
  const [f, setF] = useState(() => ({
    title: "", date: "", time: "", platforms: [], status: "idea", caption: "", hashtags: [], tagged: [], photo_url: "",
    ref_link: "", live_link: "", sound: "", sound_link: "", shoot_date: "", shoot_time: "", shoot_place_name: "", shoot_location: "", shoot_place_id: "",
    plan_notes: "", plan_steps: [],
    ...initial,
    ...(!initial?.id && initial?.date && !initial?.time ? { time: DEFAULT_TIME } : {}),
  }));
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState({});
  const toggle = (k) => setOpen((o) => ({ ...o, [k]: !o[k] }));
  const [step, setStep] = useState("");
  const [copied, copy] = useCopied();
  const photoRef = useRef(null);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  const pickPhoto = async (file) => {
    if (!file) return;
    setUploading(true); setErr("");
    try { const { file_url } = await base44.integrations.Core.UploadFile({ file }); setF((x) => ({ ...x, photo_url: file_url })); }
    catch { setErr("Couldn't add that photo. Try again."); }
    setUploading(false);
  };

  const save = async () => {
    if (!f.title.trim()) return;
    setBusy(true); setErr("");
    const rec = {
      title: f.title.trim(), date: f.date || "", time: f.date ? f.time || "" : "", platforms: f.platforms || [], status: f.status || "idea",
      caption: (f.caption || "").trim(), hashtags: f.hashtags || [], tagged: f.tagged || [], photo_url: f.photo_url || "",
      ref_link: isUrl(f.ref_link) ? f.ref_link.trim() : "", live_link: isUrl(f.live_link) ? f.live_link.trim() : "",
      sound: (f.sound || "").trim(), sound_link: isUrl(f.sound_link) ? f.sound_link.trim() : "",
      shoot_date: f.shoot_date || "", shoot_time: f.shoot_date ? f.shoot_time || "" : "",
      shoot_place_name: (f.shoot_place_name || "").trim(), shoot_location: f.shoot_location || "", shoot_place_id: f.shoot_place_id || "",
      plan_notes: (f.plan_notes || "").trim(), plan_steps: (f.plan_steps || []).filter((x) => String(x.text || "").trim()),
      ...(f.status === "posted" && !initial?.posted_at ? { posted_at: new Date().toISOString() } : {}),
    };
    try {
      const saved = editing ? await ent.Post.update(initial.id, rec) : await ent.Post.create(rec);
      onSaved?.({ ...initial, ...rec, ...(saved || {}) });
    } catch { setErr("Couldn't save. Check your connection and try again."); setBusy(false); }
  };
  const remove = async () => {
    if (!window.confirm("Delete this post?")) return;
    setBusy(true);
    try { await ent.Post.delete(initial.id); onSaved?.(null); } catch { setErr("Couldn't delete. Try again."); setBusy(false); }
  };

  const steps = f.plan_steps || [];
  const addStep = () => { const t = step.trim(); if (!t) return; setF((x) => ({ ...x, plan_steps: [...(x.plan_steps || []), { id: Math.random().toString(36).slice(2, 9), text: t, done: false }] })); setStep(""); };
  const setSteps = (fn) => setF((x) => ({ ...x, plan_steps: fn(x.plan_steps || []) }));
  const shootSummary = [f.shoot_date ? new Date(`${f.shoot_date}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) : "", f.shoot_place_name].filter(Boolean).join(" · ");

  return (
    <PostSheetFrame title={editing ? "Edit post" : f.date ? "New post" : "New idea"} onClose={onClose}
      footer={(
        <div className="flex gap-2">
          {editing && <button onClick={remove} disabled={busy} aria-label="Delete post" className="w-12 h-12 rounded-full border border-border flex items-center justify-center text-muted-foreground"><Trash2 className="w-4 h-4" /></button>}
          <button onClick={save} disabled={busy || uploading || !f.title.trim()} className="flex-1 bg-[#3A352F] text-[#FAF9F6] h-12 rounded-full text-[14.5px] font-medium disabled:opacity-50">{busy ? "Saving…" : editing ? "Save" : f.date ? "Schedule post" : "Save idea"}</button>
        </div>
      )}>
      {/* Essentials */}
      <div className="flex gap-3 items-stretch mt-1">
        <button type="button" onClick={() => photoRef.current?.click()} aria-label={f.photo_url ? "Change photo" : "Add photo"}
          className="relative w-[96px] min-h-[124px] rounded-2xl overflow-hidden flex-shrink-0 border border-dashed border-[#C6B3A2] bg-card flex flex-col items-center justify-center gap-1 text-[#A7773F] text-[12px]">
          {f.photo_url ? <img src={f.photo_url} alt="" className="absolute inset-0 w-full h-full object-cover" /> : uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <><ImagePlus className="w-6 h-6" strokeWidth={1.4} />Add photo</>}
          {f.photo_url && !uploading && <span className="absolute bottom-1.5 right-1.5 w-6 h-6 rounded-full bg-[#FAF9F6] text-[#3A352F] flex items-center justify-center"><Pencil className="w-3 h-3" /></span>}
          {f.photo_url && uploading && <span className="absolute inset-0 bg-black/30 flex items-center justify-center"><Loader2 className="w-4 h-4 animate-spin text-white" /></span>}
        </button>
        <div className="flex-1 min-w-0 flex flex-col gap-2">
          <input value={f.title} onChange={set("title")} placeholder="What's the post?" className={field} aria-label="Title" />
          <PlatformPicker value={f.platforms || []} onChange={(v) => setF((x) => ({ ...x, platforms: v }))} />
          <div className={f.date ? "grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-2" : ""}>
            <DateField value={f.date || ""} onChange={(e) => { const v = e.target.value; setF((x) => ({ ...x, date: v, time: v && !x.time ? DEFAULT_TIME : x.time })); }} className={dt} aria-label="Post date" />
            {f.date && <input type="time" value={f.time || ""} onChange={set("time")} className={dt} aria-label="Post time" />}
          </div>
        </div>
      </div>
      <input ref={photoRef} type="file" accept="image/*,image/heic,image/heif,.heic,.heif" className="hidden" onChange={(e) => { pickPhoto(e.target.files?.[0]); e.target.value = ""; }} />
      <div className="flex items-center justify-between mt-1.5 text-[11.5px] text-muted-foreground">
        <span>{f.date ? "" : "No date keeps it in Ideas."}</span>
        <span className="flex gap-3">
          {f.photo_url && <button type="button" onClick={() => setF((x) => ({ ...x, photo_url: "" }))}>Remove photo</button>}
          {f.date && <button type="button" onClick={() => setF((x) => ({ ...x, date: "", time: "" }))}>Clear date</button>}
        </span>
      </div>

      <Label>Status</Label>
      <div className="flex gap-1.5">
        {Object.entries(STATUS).map(([k, s]) => (
          <button key={k} type="button" onClick={() => setF((x) => ({ ...x, status: k }))} aria-pressed={f.status === k}
            className={`px-3.5 py-1.5 rounded-full text-[12.5px] border ${f.status === k ? "bg-[#3A352F] border-[#3A352F] text-[#FAF9F6]" : "border-border bg-card text-muted-foreground"}`}>{s.label}</button>
        ))}
      </div>
      {f.status === "posted" && (
        <input value={f.live_link || ""} onChange={set("live_link")} inputMode="url" placeholder="Link to the live post (optional)" className={`${field} mt-2`} aria-label="Live post link" />
      )}

      <Label>Caption</Label>
      <textarea value={f.caption || ""} onChange={set("caption")} rows={3} placeholder="Write the caption" className={`${field} resize-none leading-snug`} aria-label="Caption" />
      {(f.caption || (f.hashtags || []).length || (f.tagged || []).length) ? (
        <button type="button" onClick={() => copy(postText(f))} className="mt-2 inline-flex items-center gap-1.5 text-[12.5px] text-[#A7773F]">
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}{copied ? "Copied" : "Copy caption and hashtags"}
        </button>
      ) : null}

      <Label>Plan</Label>
      <div className="bg-card border border-border rounded-xl">
        <textarea value={f.plan_notes || ""} onChange={set("plan_notes")} rows={2} placeholder="How you'll shoot it, the idea behind it…" aria-label="Plan notes"
          className="w-full bg-transparent px-3.5 pt-2.5 pb-2 text-sm text-foreground outline-none resize-none leading-snug placeholder:text-muted-foreground" />
        <div className="border-t border-border/60 px-3.5 py-1.5">
          {steps.map((st) => (
            <div key={st.id} className="flex items-center gap-2.5 py-1.5">
              <button type="button" onClick={() => setSteps((xs) => xs.map((x) => (x.id === st.id ? { ...x, done: !x.done } : x)))} aria-label={st.done ? "Mark not done" : "Mark done"}
                className={`w-[18px] h-[18px] rounded-full border flex items-center justify-center flex-shrink-0 ${st.done ? "bg-[#566033] border-[#566033]" : "border-[#CFC7B8]"}`}>{st.done && <Check className="w-2.5 h-2.5 text-white" strokeWidth={3} />}</button>
              <span className={`flex-1 text-[13.5px] ${st.done ? "text-muted-foreground line-through" : "text-foreground"}`}>{st.text}</span>
              <button type="button" onClick={() => setSteps((xs) => xs.filter((x) => x.id !== st.id))} aria-label={`Remove ${st.text}`} className="text-muted-foreground/60"><X className="w-3.5 h-3.5" /></button>
            </div>
          ))}
          <div className="flex items-center gap-2 py-1">
            <Plus className="w-4 h-4 text-[#A7773F] flex-shrink-0" />
            <input value={step} onChange={(e) => setStep(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addStep(); } }} placeholder="Add a step, like outfit or a shot" aria-label="Add a step"
              className="flex-1 min-w-0 bg-transparent text-[13.5px] py-1 outline-none placeholder:text-[#A7773F]/80" />
            {step.trim() && <button type="button" onClick={addStep} className="text-[12px] text-[#FAF9F6] bg-[#3A352F] rounded-full px-2.5 py-1">Add</button>}
          </div>
        </div>
      </div>

      {/* Extras, folded */}
      <div className="bg-card border border-border rounded-2xl mt-5">
        <Fold icon={Hash} title="Hashtags" summary={(f.hashtags || []).map((t) => `#${t}`).join(" ")} open={!!open.tags} onToggle={() => toggle("tags")}>
          <ChipInput value={f.hashtags || []} onChange={(v) => setF((x) => ({ ...x, hashtags: v }))} prefix="#" placeholder="nailart" clean={cleanTag} suggestions={usedTags(allPosts, "hashtags")} />
        </Fold>
        <Fold icon={AtSign} title="Tag accounts" summary={(f.tagged || []).map((t) => `@${t}`).join(" ")} open={!!open.who} onToggle={() => toggle("who")}>
          <ChipInput value={f.tagged || []} onChange={(v) => setF((x) => ({ ...x, tagged: v }))} prefix="@" placeholder="a brand, salon or friend" clean={cleanHandle} suggestions={usedTags(allPosts, "tagged")} />
        </Fold>
        <Fold icon={Music} title="Sound" summary={f.sound || (f.sound_link ? "Sound link saved" : "")} open={!!open.sound} onToggle={() => toggle("sound")}>
          <input value={f.sound || ""} onChange={set("sound")} placeholder="Song and artist" className={field} aria-label="Sound" />
          <input value={f.sound_link || ""} onChange={set("sound_link")} inputMode="url" placeholder="Link to the sound (optional)" className={`${field} mt-2`} aria-label="Link to the sound" />
          <p className="text-[11px] text-muted-foreground mt-1.5">Guía saves the name and link. The music plays in TikTok, Instagram or Spotify.</p>
        </Fold>
        <Fold icon={Camera} title="Shoot" summary={shootSummary} open={!!open.shoot} onToggle={() => toggle("shoot")}>
          <div className="grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] gap-2">
            <DateField value={f.shoot_date || ""} onChange={(e) => { const v = e.target.value; setF((x) => ({ ...x, shoot_date: v, shoot_time: v && !x.shoot_time ? DEFAULT_TIME : x.shoot_time })); }} className={dt} aria-label="Shoot date" />
            <input type="time" value={f.shoot_time || ""} onChange={set("shoot_time")} disabled={!f.shoot_date} className={`${dt} disabled:opacity-50`} aria-label="Shoot time" />
          </div>
          <PlaceFields placeName={f.shoot_place_name || ""} address={f.shoot_location || ""}
            onChange={(p) => setF((x) => ({ ...x, ...(p.place_name !== undefined ? { shoot_place_name: p.place_name } : {}), ...(p.location !== undefined ? { shoot_location: p.location } : {}), ...(p.place_id !== undefined ? { shoot_place_id: p.place_id } : {}) }))} />
          <p className="text-[11px] text-muted-foreground mt-1.5">A shoot date shows on your calendar too.</p>
        </Fold>
        <Fold icon={Link2} title="Reference" summary={f.ref_link ? f.ref_link.replace(/^https?:\/\/(www\.)?/, "") : ""} open={!!open.ref} onToggle={() => toggle("ref")}>
          <input value={f.ref_link || ""} onChange={set("ref_link")} inputMode="url" placeholder="Link for inspiration" className={field} aria-label="Reference link" />
        </Fold>
      </div>

      {err && <p className="text-[12.5px] text-[#8F5F65] mt-2">{err}</p>}
    </PostSheetFrame>
  );
}

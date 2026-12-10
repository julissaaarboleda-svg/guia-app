import { useEffect, useRef, useState } from "react";
import DateField from "@/components/DateField";
import { X, Trash2, ImagePlus, Loader2, ChevronDown, Check, Plus, Music, Camera, Link2, Copy } from "lucide-react";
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

const Label = ({ children }) => <p className="text-[12px] text-muted-foreground mt-4 mb-1.5">{children}</p>;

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
                <span className={`w-5 h-5 rounded-md border flex items-center justify-center ${on ? "bg-[#7D8A53] border-[#7D8A53] text-white" : "border-[#C9BBA8]"}`}>{on && <Check className="w-3 h-3" strokeWidth={3} />}</span>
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
    ...initial,
    ...(!initial?.id && initial?.date && !initial?.time ? { time: DEFAULT_TIME } : {}),
  }));
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState("");
  const [shootOpen, setShootOpen] = useState(() => !!(initial?.shoot_date || initial?.shoot_place_name || initial?.shoot_location));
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

  return (
    <PostSheetFrame title={editing ? "Edit post" : f.date ? "New post" : "New post idea"} onClose={onClose}
      footer={(
        <div className="flex gap-2">
          {editing && <button onClick={remove} disabled={busy} aria-label="Delete post" className="w-11 h-11 rounded-full border border-border flex items-center justify-center text-muted-foreground"><Trash2 className="w-4 h-4" /></button>}
          <button onClick={save} disabled={busy || uploading || !f.title.trim()} className="flex-1 bg-[#A7773F] text-[#F7F3EC] py-3 rounded-full text-sm font-medium disabled:opacity-50">{busy ? "Saving…" : f.date ? "Save post" : "Save idea"}</button>
        </div>
      )}>
      <div className="flex gap-3 items-start">
        <button type="button" onClick={() => photoRef.current?.click()} aria-label={f.photo_url ? "Change photo" : "Add photo"}
          className="relative w-[84px] aspect-[4/5] rounded-xl overflow-hidden flex-shrink-0 border border-dashed border-[#CDBFA8] bg-card flex flex-col items-center justify-center gap-1 text-[#A7773F] text-[11px]">
          {f.photo_url ? <img src={f.photo_url} alt="" className="absolute inset-0 w-full h-full object-cover" /> : uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <><ImagePlus className="w-5 h-5" strokeWidth={1.5} />Add photo</>}
          {f.photo_url && uploading && <span className="absolute inset-0 bg-black/30 flex items-center justify-center"><Loader2 className="w-4 h-4 animate-spin text-white" /></span>}
        </button>
        <div className="flex-1 min-w-0">
          <input value={f.title} onChange={set("title")} placeholder="What's the post? Like new chrome nails" className={field} autoFocus={!editing} />
          {f.photo_url && <button type="button" onClick={() => setF((x) => ({ ...x, photo_url: "" }))} className="text-[12px] text-muted-foreground mt-1.5">Remove photo</button>}
        </div>
      </div>
      <input ref={photoRef} type="file" accept="image/*,image/heic,image/heif,.heic,.heif" className="hidden" onChange={(e) => { pickPhoto(e.target.files?.[0]); e.target.value = ""; }} />

      <Label>Post on</Label>
      <div className="grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] gap-2">
        <DateField value={f.date || ""} onChange={(e) => { const v = e.target.value; setF((x) => ({ ...x, date: v, time: v && !x.time ? DEFAULT_TIME : x.time })); }} className={dt} aria-label="Post date" />
        <input type="time" value={f.time || ""} onChange={set("time")} disabled={!f.date} className={`${dt} disabled:opacity-50`} aria-label="Post time" />
      </div>
      {!f.date && <p className="text-[11.5px] text-muted-foreground mt-1.5">No date yet? It stays in your ideas until you schedule it.</p>}
      {f.date && <button type="button" onClick={() => setF((x) => ({ ...x, date: "", time: "" }))} className="text-[12px] text-muted-foreground mt-1.5">Clear date</button>}

      <Label>Where</Label>
      <PlatformPicker value={f.platforms || []} onChange={(v) => setF((x) => ({ ...x, platforms: v }))} />

      <Label>Status</Label>
      <div className="flex gap-1.5">
        {Object.entries(STATUS).map(([k, s]) => (
          <button key={k} type="button" onClick={() => setF((x) => ({ ...x, status: k }))}
            className={`px-3.5 py-1.5 rounded-full text-[12.5px] border ${f.status === k ? "border-[#A7773F]/30 bg-[#A7773F]/12 text-foreground" : "border-border bg-card text-muted-foreground"}`}>{s.label}</button>
        ))}
      </div>
      {f.status === "posted" && (
        <input value={f.live_link || ""} onChange={set("live_link")} inputMode="url" placeholder="Link to the live post (optional)" className={`${field} mt-2`} aria-label="Live post link" />
      )}

      <Label>Caption</Label>
      <textarea value={f.caption || ""} onChange={set("caption")} rows={3} placeholder="Write the caption" className={`${field} resize-none leading-snug`} aria-label="Caption" />

      <Label>Hashtags</Label>
      <ChipInput value={f.hashtags || []} onChange={(v) => setF((x) => ({ ...x, hashtags: v }))} prefix="#" placeholder="nailart" clean={cleanTag} suggestions={usedTags(allPosts, "hashtags")} />

      <Label>Tag accounts</Label>
      <ChipInput value={f.tagged || []} onChange={(v) => setF((x) => ({ ...x, tagged: v }))} prefix="@" placeholder="a brand, salon or friend" clean={cleanHandle} suggestions={usedTags(allPosts, "tagged")} />

      {(f.caption || (f.hashtags || []).length || (f.tagged || []).length) ? (
        <button type="button" onClick={() => copy(postText(f))} className="mt-2.5 inline-flex items-center gap-1.5 text-[12.5px] text-[#A7773F]">
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}{copied ? "Copied" : "Copy caption and hashtags"}
        </button>
      ) : null}

      <Label><span className="inline-flex items-center gap-1"><Music className="w-3.5 h-3.5" /> Sound</span></Label>
      <input value={f.sound || ""} onChange={set("sound")} placeholder="Song and artist" className={field} aria-label="Sound" />
      <input value={f.sound_link || ""} onChange={set("sound_link")} inputMode="url" placeholder="Link to the sound (optional)" className={`${field} mt-2`} aria-label="Link to the sound" />
      <p className="text-[11px] text-muted-foreground mt-1.5">Guía saves the name and link. The music plays in TikTok, Instagram or Spotify.</p>

      <Label><span className="inline-flex items-center gap-1"><Camera className="w-3.5 h-3.5" /> Shoot</span></Label>
      {shootOpen ? (
        <>
          <div className="grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] gap-2">
            <DateField value={f.shoot_date || ""} onChange={(e) => { const v = e.target.value; setF((x) => ({ ...x, shoot_date: v, shoot_time: v && !x.shoot_time ? DEFAULT_TIME : x.shoot_time })); }} className={dt} aria-label="Shoot date" />
            <input type="time" value={f.shoot_time || ""} onChange={set("shoot_time")} disabled={!f.shoot_date} className={`${dt} disabled:opacity-50`} aria-label="Shoot time" />
          </div>
          <PlaceFields placeName={f.shoot_place_name || ""} address={f.shoot_location || ""}
            onChange={(p) => setF((x) => ({ ...x, ...(p.place_name !== undefined ? { shoot_place_name: p.place_name } : {}), ...(p.location !== undefined ? { shoot_location: p.location } : {}), ...(p.place_id !== undefined ? { shoot_place_id: p.place_id } : {}) }))} />
          <p className="text-[11px] text-muted-foreground mt-1.5">A shoot date shows on your calendar too.</p>
        </>
      ) : (
        <button type="button" onClick={() => setShootOpen(true)} className="inline-flex items-center gap-1.5 text-[12.5px] text-[#A7773F]"><Plus className="w-3.5 h-3.5" /> Plan the shoot: when and where</button>
      )}

      <Label><span className="inline-flex items-center gap-1"><Link2 className="w-3.5 h-3.5" /> Reference</span></Label>
      <input value={f.ref_link || ""} onChange={set("ref_link")} inputMode="url" placeholder="Link for inspiration (optional)" className={field} aria-label="Reference link" />

      {err && <p className="text-[12.5px] text-[#8F5F65] mt-2">{err}</p>}
    </PostSheetFrame>
  );
}

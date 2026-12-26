import { useState, useRef } from "react";
import { X, Camera, Lock, Users, EyeOff } from "lucide-react";
import { base44 } from "@/api/base44Client";

// "How was it?" — opens after "Did you go? → Yes" or "Mark as been there".
// Saves stars, a quick tag, a written review, a photo and who can see it.
// Skip still marks the place as been there.
const TAGS = ["Would go back", "Just okay", "Not for me"];
const WORDS = ["", "Not great", "It was okay", "Good", "Really good", "Loved it"];
export const SHARE = [
  { k: "private", label: "Just me", Icon: Lock },
  { k: "named", label: "Guía community · with my name", Icon: Users },
  { k: "anon", label: "Guía community · anonymous", Icon: EyeOff },
];

export default function ReviewSheet({ place, subtitle, onClose, onSave }) {
  const [rating, setRating] = useState(Number(place?.rating) || 0);
  const [tag, setTag] = useState(place?.review_tag || "");
  const [text, setText] = useState(place?.review || "");
  const [photo, setPhoto] = useState(place?.review_photo || "");
  const [share, setShare] = useState(place?.review_share || "private");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef(null);
  if (!place) return null;

  const today = new Date().toISOString().slice(0, 10);
  const base = { visited: true, visited_on: place.visited_on || today };
  const pickPhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try { const { file_url } = await base44.integrations.Core.UploadFile({ file }); setPhoto(file_url); } catch (err) { console.error(err); }
    setUploading(false);
  };
  const save = async (skip) => {
    setBusy(true);
    const patch = skip ? base : {
      ...base, rating, review_tag: tag || null, review: text.trim() || null, review_photo: photo || null,
      review_share: share, reviewed_at: new Date().toISOString(),
    };
    try { await onSave(patch); } finally { setBusy(false); }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative w-full sm:max-w-md bg-card rounded-t-3xl sm:rounded-3xl shadow-2xl border border-border max-h-[92vh] overflow-y-auto px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="w-9 h-1 rounded-full bg-border mx-auto mb-3" />
        <button onClick={onClose} aria-label="Close" className="absolute top-3 right-3 w-8 h-8 flex items-center justify-center text-muted-foreground"><X className="w-4 h-4" /></button>
        <div className="flex items-center gap-3 pr-8">
          {place.photo_url
            ? <img src={place.photo_url} alt="" className="w-[52px] h-[52px] rounded-xl object-cover flex-shrink-0" />
            : <div className="w-[52px] h-[52px] rounded-xl bg-[#E8E2DA] flex-shrink-0" />}
          <div className="min-w-0">
            <h3 className="font-heading text-[22px] leading-tight text-foreground">How was {place.name || "it"}?</h3>
            {subtitle && <p className="text-[12px] text-muted-foreground truncate">{subtitle}</p>}
          </div>
        </div>

        <div className="flex justify-center gap-1.5 mt-5" aria-label="Your rating">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" aria-label={`${n} star${n === 1 ? "" : "s"}`} aria-pressed={n <= rating}
              onClick={() => setRating(rating === n ? 0 : n)} className="text-[32px] leading-none px-0.5"
              style={{ color: n <= rating ? "#A7773F" : "#D9CBB3" }}>★</button>
          ))}
        </div>
        <p className="text-center text-[12px] text-muted-foreground mt-1 h-4">{WORDS[rating]}</p>

        <label htmlFor="review-text" className="block text-[12px] text-muted-foreground mt-4 mb-1">Your review</label>
        <textarea id="review-text" value={text} onChange={(e) => setText(e.target.value)} rows={3}
          placeholder="What did you have? How was it?"
          className="w-full bg-background border border-border rounded-xl px-3.5 py-2.5 text-[14px] text-foreground outline-none focus:border-[#A7773F] resize-none" />

        <div className="flex flex-wrap gap-2 mt-2.5">
          {TAGS.map((t) => (
            <button key={t} type="button" onClick={() => setTag(tag === t ? "" : t)} aria-pressed={tag === t}
              className={`px-3 py-1.5 rounded-full text-[12.5px] border ${tag === t ? "bg-[#F3EDE6] border-[#E2D3C0] text-[#8A5F27]" : "border-border text-muted-foreground"}`}>{t}</button>
          ))}
          <button type="button" onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12.5px] border border-border text-muted-foreground">
            <Camera className="w-3.5 h-3.5" strokeWidth={1.6} /> {uploading ? "Adding…" : photo ? "Change photo" : "Photo"}
          </button>
          <input ref={fileRef} type="file" accept="image/*,image/heic,image/heif,.heic,.heif" className="hidden" onChange={pickPhoto} />
        </div>
        {photo && (
          <div className="relative mt-2.5 w-24 h-24">
            <img src={photo} alt="" className="w-24 h-24 rounded-xl object-cover" />
            <button type="button" onClick={() => setPhoto("")} aria-label="Remove photo" className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-[#3A352F] text-[#FAF9F6] flex items-center justify-center"><X className="w-3 h-3" /></button>
          </div>
        )}

        <p className="text-[12px] text-muted-foreground mt-5 mb-1.5">Who can see this</p>
        <div className="rounded-2xl border border-border divide-y divide-border/60 overflow-hidden">
          {SHARE.map(({ k, label, Icon }) => (
            <button key={k} type="button" onClick={() => setShare(k)} aria-pressed={share === k}
              className="w-full flex items-center gap-3 px-3.5 py-2.5 text-left">
              <Icon className="w-4 h-4 text-[#8F7E74] flex-shrink-0" strokeWidth={1.6} />
              <span className="flex-1 text-[13.5px] text-foreground">{label}</span>
              <span className={`w-4 h-4 rounded-full border flex items-center justify-center ${share === k ? "border-[#3A352F]" : "border-border"}`}>
                {share === k && <span className="w-2 h-2 rounded-full bg-[#3A352F]" />}
              </span>
            </button>
          ))}
        </div>
        {share !== "private" && (
          <p className="text-[11.5px] text-muted-foreground mt-1.5">
            {share === "anon" ? "Shown as “A Guía member.” " : "Shown with your first name and photo. "}
            You can change or delete it any time.
          </p>
        )}

        <div className="flex gap-2.5 mt-5">
          <button type="button" disabled={busy} onClick={() => save(true)} className="flex-1 rounded-full border border-border py-2.5 text-[14px] text-foreground">Skip</button>
          <button type="button" disabled={busy || uploading} onClick={() => save(false)} className="flex-[2] rounded-full bg-[#3A352F] text-[#FAF9F6] py-2.5 text-[14px] font-medium">Save</button>
        </div>
      </div>
    </div>
  );
}

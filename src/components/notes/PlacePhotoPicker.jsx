import { useEffect, useRef, useState } from "react";
import { X, Camera, Loader2, Check } from "lucide-react";
import { base44 } from "@/api/base44Client";

// Choose a place's photo: one of its Google photos, or your own.
// Calls onPick({ photo_url, photo_credit }) with a photo already stored in Guía.
export default function PlacePhotoPicker({ place, onPick, onClose }) {
  const [photos, setPhotos] = useState(null);
  const [sel, setSel] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const fileRef = useRef(null);
  const city = (place.address || "").split(",").slice(-3, -2)[0]?.trim() || "";

  useEffect(() => {
    let alive = true;
    if (!place.place_id && !place.name) { setPhotos([]); return undefined; }
    base44.integrations.Core.ListPlacePhotos({ place_id: place.place_id || undefined, name: place.name, city })
      .then((d) => { if (alive) setPhotos(d.photos || []); })
      .catch(() => { if (alive) setPhotos([]); });
    return () => { alive = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const store = async (blob, credit) => {
    const { file_url } = await base44.integrations.Core.UploadFile({ file: new File([blob], "place.jpg", { type: blob.type || "image/jpeg" }) });
    onPick({ photo_url: file_url, photo_credit: credit });
  };
  const useGoogle = async () => {
    if (!sel) return;
    setBusy(true); setErr("");
    try {
      const d = await base44.integrations.Core.GetPlacePhoto({ name: place.name, photoName: sel.photoName, photoAuthor: sel.author, big: true });
      if (!d.url) throw new Error("no photo");
      await store(await (await fetch(d.url)).blob(), d.attribution || sel.author || "Google");
    } catch { setErr("Couldn't get that photo. Try another."); setBusy(false); }
  };
  const upload = async (e) => {
    const file = e.target.files?.[0]; e.target.value = "";
    if (!file) return;
    setBusy(true); setErr("");
    try { const { file_url } = await base44.integrations.Core.UploadFile({ file }); onPick({ photo_url: file_url, photo_credit: "" }); }
    catch { setErr("Couldn't add that photo. Try another."); setBusy(false); }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-full sm:max-w-md bg-card rounded-t-3xl sm:rounded-3xl border border-border px-5 pt-4 pb-6 max-h-[88vh] overflow-y-auto">
        <div className="flex items-start">
          <div className="flex-1 min-w-0">
            <h2 className="font-heading text-[22px] text-foreground leading-tight">Choose a photo</h2>
            <p className="text-[12px] text-muted-foreground mt-0.5 truncate">{place.name}{photos?.length ? " · photos from Google" : ""}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1 -mr-1 text-muted-foreground"><X className="w-5 h-5" strokeWidth={1.5} /></button>
        </div>
        {photos === null ? (
          <div className="grid grid-cols-3 gap-1 mt-3">{Array.from({ length: 6 }).map((_, i) => <span key={i} className="aspect-square rounded-lg bg-secondary animate-pulse" />)}</div>
        ) : photos.length ? (
          <div className="grid grid-cols-3 gap-1 mt-3">
            {photos.map((ph) => {
              const on = sel?.photoName === ph.photoName;
              return (
                <button key={ph.photoName} type="button" onClick={() => setSel(ph)} aria-pressed={on} aria-label={`Photo by ${ph.author}`}
                  className={`relative aspect-square rounded-lg overflow-hidden bg-secondary ${on ? "ring-2 ring-[#3A352F] ring-offset-1" : ""}`}>
                  <img src={ph.thumb} alt="" className="w-full h-full object-cover" loading="lazy" />
                  {on && <span className="absolute top-1 right-1 w-5 h-5 rounded-full bg-[#3A352F] text-white flex items-center justify-center"><Check className="w-3 h-3" /></span>}
                </button>
              );
            })}
          </div>
        ) : (
          <p className="text-[13px] text-muted-foreground mt-3">Google has no photos for this place. Upload your own.</p>
        )}
        {sel && <p className="text-[11px] text-muted-foreground mt-1.5">Photo: {sel.author}</p>}
        {err && <p className="text-[12px] text-[#9A4A3A] mt-2">{err}</p>}
        <div className="flex gap-2 mt-4">
          {photos?.length > 0 && (
            <button type="button" onClick={useGoogle} disabled={!sel || busy} className="flex-1 h-10 rounded-full bg-[#3A352F] text-[#FAF9F6] text-[13.5px] font-medium disabled:opacity-50 inline-flex items-center justify-center gap-1.5">
              {busy && sel ? <Loader2 className="w-4 h-4 animate-spin" /> : null}Use this photo
            </button>
          )}
          <button type="button" onClick={() => fileRef.current?.click()} disabled={busy} className={`${photos?.length ? "" : "flex-1 "}h-10 px-4 rounded-full border border-border text-[13.5px] inline-flex items-center justify-center gap-1.5 disabled:opacity-50`}>
            {busy && !sel ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}Upload my own
          </button>
          <input ref={fileRef} type="file" accept="image/*,image/heic,image/heif,.heic,.heif" className="hidden" onChange={upload} />
        </div>
      </div>
    </div>
  );
}

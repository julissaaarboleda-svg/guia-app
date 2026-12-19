import { useRef, useState } from "react";
import { Camera, Download, Image as ImageIcon, Loader2, Plus, Star, Trash2, X } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { saveFile } from "@/lib/saveFile";

const ACCEPT = "image/*,image/heic,image/heif,.heic,.heif";

// A list's photos: the album if there is one, else the single older cover.
export const listPhotos = (n) => (n?.cover_photos?.length ? n.cover_photos : n?.cover_url ? [n.cover_url] : []);

// Upload the picked photos (one or several) and hand back their URLs.
export function usePhotoPicker(onPicked) {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const pick = () => ref.current?.click();
  const input = (
    <input ref={ref} type="file" accept={ACCEPT} multiple className="hidden"
      onChange={async (e) => {
        const files = [...(e.target.files || [])];
        e.target.value = "";
        if (!files.length) return;
        setBusy(true);
        try {
          const urls = [];
          for (const file of files) {
            try {
              const { file_url } = await base44.integrations.Core.UploadFile({ file });
              if (file_url) urls.push(file_url);
            } catch { /* skip a photo that fails, keep the rest */ }
          }
          if (urls.length) await onPicked(urls);
        } finally { setBusy(false); }
      }} />
  );
  return { pick, input, busy };
}

const Sheet = ({ title, onClose, children }) => (
  <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/30" onClick={onClose}>
    <div className="w-full max-w-md bg-background rounded-t-3xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
      <div className="flex items-center gap-2 mb-3">
        <p className="font-heading text-[18px] text-foreground flex-1">{title}</p>
        <button type="button" onClick={onClose} aria-label="Close" className="p-1 text-muted-foreground"><X className="w-5 h-5" /></button>
      </div>
      {children}
    </div>
  </div>
);

// Grid of all photos; tap one to see it big and act on it.
function PhotosSheet({ photos, onChange, onClose }) {
  const [open, setOpen] = useState(null);
  const { pick, input, busy } = usePhotoPicker((urls) => onChange([...photos, ...urls]));
  const url = open !== null ? photos[open] : null;
  return (
    <Sheet title="Photos" onClose={onClose}>
      {input}
      <div className="grid grid-cols-3 gap-1.5">
        {photos.map((p, i) => (
          <button key={p + i} type="button" onClick={() => setOpen(i)} className="relative aspect-square rounded-xl overflow-hidden bg-[#EFE9DF]">
            <img src={p} alt="" className="w-full h-full object-cover" />
            {i === 0 && <span className="absolute left-1.5 bottom-1.5 bg-[#2E2A27] text-[#F7F3EC] text-[10px] rounded-full px-1.5 py-0.5">Cover</span>}
          </button>
        ))}
        <button type="button" onClick={pick} disabled={busy}
          className="aspect-square rounded-xl border border-dashed border-[#CDBFA8] text-[#A7773F] flex flex-col items-center justify-center gap-1 text-[12px]">
          {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <Plus className="w-5 h-5" />}{busy ? "Adding…" : "Add"}
        </button>
      </div>
      <p className="font-body text-[12px] text-muted-foreground mt-3">Tap a photo to see it big, make it the cover, save it or remove it.</p>
      {url && (
        <div className="fixed inset-0 z-[85] bg-black/90 flex flex-col" onClick={() => setOpen(null)}>
          <div className="flex justify-end p-3 pt-[calc(0.75rem+env(safe-area-inset-top))]">
            <button type="button" aria-label="Close" className="p-2 text-white"><X className="w-6 h-6" /></button>
          </div>
          <div className="flex-1 min-h-0 flex items-center justify-center px-3">
            <img src={url} alt="" className="max-w-full max-h-full object-contain rounded-lg" onClick={(e) => e.stopPropagation()} />
          </div>
          <div className="flex gap-2 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]" onClick={(e) => e.stopPropagation()}>
            {open > 0 && (
              <button type="button" onClick={() => { onChange([url, ...photos.filter((_, k) => k !== open)]); setOpen(0); }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 bg-white text-[#2E2A27] rounded-full py-2.5 text-[13px]"><Star className="w-4 h-4" /> Make cover</button>
            )}
            <button type="button" onClick={() => saveFile(url, `guia-photo-${open + 1}.jpg`).catch(() => {})}
              className="flex-1 inline-flex items-center justify-center gap-1.5 bg-white/15 text-white rounded-full py-2.5 text-[13px]"><Download className="w-4 h-4" /> Save</button>
            <button type="button" onClick={() => { onChange(photos.filter((_, k) => k !== open)); setOpen(null); }}
              className="flex-1 inline-flex items-center justify-center gap-1.5 bg-white/15 text-white rounded-full py-2.5 text-[13px]"><Trash2 className="w-4 h-4" /> Remove</button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

// The photos at the top of a list: swipe through them, name and count on top.
export function ListCover({ photos, title, count, onChange }) {
  const [at, setAt] = useState(0);
  const [sheet, setSheet] = useState(false);
  const long = String(title || "").length > 26;
  return (
    <div className="relative -mx-4 md:mx-0 md:rounded-2xl overflow-hidden h-44 bg-[#EFE9DF]">
      <div className="absolute inset-0 flex overflow-x-auto snap-x snap-mandatory no-scrollbar"
        onScroll={(e) => { const el = e.currentTarget; setAt(Math.round(el.scrollLeft / (el.clientWidth || 1))); }}>
        {photos.map((p, i) => <img key={p + i} src={p} alt="" className="w-full h-full flex-shrink-0 object-cover snap-center" />)}
      </div>
      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent pointer-events-none" />
      {photos.length > 1 && <span className="absolute top-2.5 left-3 bg-black/45 text-white rounded-full px-2 py-0.5 text-[11px] pointer-events-none">{Math.min(at, photos.length - 1) + 1} / {photos.length}</span>}
      <button type="button" onClick={() => setSheet(true)}
        className="absolute top-2.5 right-3 inline-flex items-center gap-1 bg-white/90 text-[#2E2A27] rounded-full px-2.5 py-1 text-[11.5px]">
        <ImageIcon className="w-3.5 h-3.5" /> Photos
      </button>
      <div className={`absolute left-4 right-4 text-white pointer-events-none ${photos.length > 1 ? "bottom-5" : "bottom-3"}`}>
        <h1 className={`font-heading leading-tight drop-shadow-sm line-clamp-2 ${long ? "text-[18px]" : "text-[22px]"}`}>{title || "Untitled"}</h1>
        <p className="font-body text-[12px] opacity-90">{count} {count === 1 ? "item" : "items"}</p>
      </div>
      {photos.length > 1 && (
        <div className="absolute bottom-2 left-0 right-0 flex justify-center gap-1.5 pointer-events-none">
          {photos.map((_, i) => <span key={i} className={`w-1.5 h-1.5 rounded-full ${i === at ? "bg-white" : "bg-white/50"}`} />)}
        </div>
      )}
      {sheet && <PhotosSheet photos={photos} onChange={onChange} onClose={() => setSheet(false)} />}
    </div>
  );
}

// Pill to add the first photos when a list has none.
export function AddCoverButton({ onChange }) {
  const { pick, input, busy } = usePhotoPicker(onChange);
  return (
    <>
      {input}
      <button type="button" onClick={pick} disabled={busy}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-border text-muted-foreground text-[12.5px]">
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />} Add photos
      </button>
    </>
  );
}

// Asked once, right after a recipe is imported.
export function CoverAsk({ title, onPicked, onClose }) {
  const { pick, input, busy } = usePhotoPicker(async (urls) => { await onPicked(urls); onClose(); });
  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/30" onClick={onClose}>
      {input}
      <div className="w-full max-w-md bg-background rounded-t-3xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]" onClick={(e) => e.stopPropagation()}>
        <p className="font-body text-[15px] font-medium text-foreground">Add a photo of the finished dish?</p>
        <p className="font-body text-[12.5px] text-muted-foreground mt-0.5">It becomes the cover of {title ? `“${title}”` : "this list"}.</p>
        <div className="flex gap-2 mt-3.5">
          <button type="button" onClick={pick} disabled={busy}
            className="flex-1 inline-flex items-center justify-center gap-1.5 bg-[#2E2A27] text-[#F7F3EC] rounded-full py-2.5 text-[13.5px] disabled:opacity-60">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImageIcon className="w-4 h-4" />} Choose photo
          </button>
          <button type="button" onClick={onClose} className="flex-1 border border-border rounded-full py-2.5 text-[13.5px] text-foreground">Not now</button>
        </div>
      </div>
    </div>
  );
}

import { useRef, useState } from "react";
import { Camera, Image as ImageIcon, Loader2, Trash2, X } from "lucide-react";
import { base44 } from "@/api/base44Client";

const ACCEPT = "image/*,image/heic,image/heif,.heic,.heif";

// Upload one picked photo and hand back its URL.
export function useCoverPicker(onPicked) {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const pick = () => ref.current?.click();
  const input = (
    <input ref={ref} type="file" accept={ACCEPT} className="hidden"
      onChange={async (e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        setBusy(true);
        try {
          const { file_url } = await base44.integrations.Core.UploadFile({ file });
          if (file_url) await onPicked(file_url);
        } finally { setBusy(false); }
      }} />
  );
  return { pick, input, busy };
}

// The photo at the top of a list, with its name and count on it.
export function ListCover({ url, title, count, onChange, onRemove }) {
  const [menu, setMenu] = useState(false);
  const { pick, input, busy } = useCoverPicker(async (u) => { setMenu(false); await onChange(u); });
  return (
    <div className="relative -mx-4 md:mx-0 md:rounded-2xl overflow-hidden h-44 bg-[#EFE9DF]">
      {input}
      <img src={url} alt="" className="absolute inset-0 w-full h-full object-cover" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />
      <button type="button" onClick={() => setMenu(true)}
        className="absolute top-2.5 right-3 inline-flex items-center gap-1 bg-white/90 text-[#2E2A27] rounded-full px-2.5 py-1 text-[11.5px]">
        {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />} Change
      </button>
      <div className="absolute left-4 right-4 bottom-3 text-white">
        <h1 className={`font-heading leading-tight drop-shadow-sm line-clamp-2 ${String(title || "").length > 26 ? "text-[18px]" : "text-[22px]"}`}>{title || "Untitled"}</h1>
        <p className="font-body text-[12px] opacity-90">{count} {count === 1 ? "item" : "items"}</p>
      </div>
      {menu && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/30" onClick={() => setMenu(false)}>
          <div className="w-full max-w-md bg-background rounded-t-3xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] space-y-2" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-1">
              <p className="font-heading text-[18px] text-foreground">Cover photo</p>
              <button type="button" onClick={() => setMenu(false)} aria-label="Close" className="p-1 text-muted-foreground"><X className="w-5 h-5" /></button>
            </div>
            <button type="button" onClick={pick} disabled={busy}
              className="w-full flex items-center gap-2 justify-center bg-[#2E2A27] text-[#F7F3EC] rounded-full py-2.5 text-[14px] disabled:opacity-60">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImageIcon className="w-4 h-4" />} Choose a new photo
            </button>
            <button type="button" onClick={() => { setMenu(false); onRemove(); }}
              className="w-full flex items-center gap-2 justify-center border border-border rounded-full py-2.5 text-[14px] text-muted-foreground">
              <Trash2 className="w-4 h-4" /> Remove cover
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// Small pill to add a cover when a list has none.
export function AddCoverButton({ onChange }) {
  const { pick, input, busy } = useCoverPicker(onChange);
  return (
    <>
      {input}
      <button type="button" onClick={pick} disabled={busy}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-border text-muted-foreground text-[12.5px]">
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />} Cover photo
      </button>
    </>
  );
}

// Asked once, right after a recipe is imported.
export function CoverAsk({ title, onPicked, onClose }) {
  const { pick, input, busy } = useCoverPicker(async (u) => { await onPicked(u); onClose(); });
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

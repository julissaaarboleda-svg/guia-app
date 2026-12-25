import { useRef, useState } from "react";
import { Loader2, X, Trash2, Image as ImageIcon, SlidersHorizontal, ChevronUp } from "lucide-react";
import { base44 } from "@/api/base44Client";
import NotebookCover, { LEATHERS, INKS, PRESETS, defaultCover, initialsOf } from "./NotebookCover";
import { paperStyle } from "@/components/notes/HandwriteEditor";

const STYLES = [["title", "Title"], ["monogram", "Monogram"], ["photo", "Photo"]];
const FRAME_LABELS = [["oval", "Oval"], ["circle", "Circle"], ["crest", "Crest"], ["none", "None"]];
const LETTER_LABELS = [["serif", "Serif"], ["italic", "Italic"], ["initials", "Initials"], ["classic", "Classic 3"]];
const INK_LABELS = [["gold", "Gold"], ["ivory", "Ivory"], ["charcoal", "Charcoal"], ["cognac", "Cognac"]];

const Chip = ({ on, onClick, children }) => (
  <button type="button" onClick={onClick}
    className={`px-3 py-1.5 rounded-full text-[12.5px] border whitespace-nowrap ${on ? "bg-[#3A352F] text-[#FAF9F6] border-[#3A352F]" : "border-border text-foreground"}`}>{children}</button>
);
const Label = ({ children }) => <p className="font-body text-[11.5px] text-muted-foreground mb-1.5">{children}</p>;

// New notebook / edit cover. Starts simple: a name, a look and a color.
// Monogram and photo options only appear once you pick them.
export default function NotebookSheet({ notebook, userName, onClose, onSave, onDelete }) {
  const editing = !!notebook?.id;
  const [name, setName] = useState(notebook?.name || "");
  const [paper, setPaper] = useState(notebook?.paper || "lined");
  const [cover, setCover] = useState(() => ({ ...defaultCover(), letters: initialsOf(userName) || "J", ...(notebook?.cover || {}) }));
  const [busy, setBusy] = useState(false);
  const [custom, setCustom] = useState(false);
  const initials = initialsOf(userName) || "J";
  const presetCover = ({ one, ...p }) => ({ ...defaultCover(), ...p, letters: one ? initials[0] : p.letter_style === "classic" ? (initials.length === 3 ? initials : `${initials[0]}${initials.slice(-1)}${initials[1] || initials[0]}`.slice(0, 3)) : initials.slice(0, 2), photo: cover.photo });
  const samePreset = (p) => cover.style === p.style && cover.leather === p.leather && (p.style !== "monogram" || (cover.frame === p.frame && cover.letter_style === p.letter_style));
  const fileRef = useRef(null);
  const set = (patch) => setCover((c) => ({ ...c, ...patch }));
  const pickLeather = (l) => set({ leather: l.id, ink: cover.style === "photo" ? cover.ink : l.ink });

  const upload = async (file) => {
    setBusy(true);
    try { const { file_url } = await base44.integrations.Core.UploadFile({ file }); if (file_url) set({ photo: file_url, style: "photo" }); }
    finally { setBusy(false); }
  };
  const save = () => onSave({ ...(notebook || {}), name: name.trim() || "Notebook", paper, cover: cover.style === "photo" && !cover.photo ? { ...cover, style: "title" } : cover });

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/30" onClick={onClose}>
      <div className="w-full max-w-md bg-background rounded-t-3xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <p className="font-heading text-[19px] text-foreground">{editing ? "Notebook cover" : "New notebook"}</p>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1 text-muted-foreground"><X className="w-5 h-5" /></button>
        </div>

        <div className="flex justify-center py-3"><NotebookCover notebook={{ name: name || "Notebook", cover }} width={84} /></div>

        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name (e.g. Journal)" autoFocus={!editing}
          className="w-full bg-card border border-border rounded-xl px-3 py-2.5 text-[16px] outline-none mb-4" />

        <Label>Pick a cover</Label>
        <div className="grid grid-cols-4 gap-3 mb-3">
          {PRESETS.map((p, i) => {
            const on = samePreset(p);
            return (
              <button key={i} type="button" onClick={() => setCover(presetCover(p))} className="flex justify-center" aria-label={`Cover ${i + 1}`}>
                <span className="rounded-[4px_9px_9px_4px]" style={{ outline: on ? "2px solid #A7773F" : "none", outlineOffset: 3 }}>
                  <NotebookCover notebook={{ name: name || "Notebook", cover: presetCover(p) }} width={62} />
                </span>
              </button>
            );
          })}
          <button type="button" onClick={() => fileRef.current?.click()} className="flex justify-center" aria-label="Your photo">
            {cover.photo ? (
              <span className="rounded-[4px_9px_9px_4px]" style={{ outline: cover.style === "photo" ? "2px solid #A7773F" : "none", outlineOffset: 3 }}>
                <NotebookCover notebook={{ name: name || "Notebook", cover: { ...cover, style: "photo" } }} width={62} />
              </span>
            ) : (
              <span className="w-[62px] h-[84px] rounded-[4px_9px_9px_4px] border border-dashed border-[#CDBFA8] bg-[#F4EFE7] flex flex-col items-center justify-center gap-1 text-[#A7773F] text-[10.5px]">
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImageIcon className="w-4 h-4" />} Your photo
              </span>
            )}
          </button>
        </div>
        <button type="button" onClick={() => setCustom((v) => !v)} className="inline-flex items-center gap-1.5 text-[12.5px] text-[#A7773F] mb-3">
          {custom ? <ChevronUp className="w-4 h-4" /> : <SlidersHorizontal className="w-4 h-4" />} {custom ? "Hide options" : "Customize color, letters and ink"}
        </button>
        {custom && (<>
        <Label>Cover style</Label>
        <div className="flex gap-1.5 mb-3">
          {STYLES.map(([id, label]) => <Chip key={id} on={cover.style === id} onClick={() => (id === "photo" && !cover.photo ? fileRef.current?.click() : set({ style: id }))}>{label}</Chip>)}
        </div>
        <input ref={fileRef} type="file" accept="image/*,image/heic,image/heif,.heic,.heif" className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) upload(f); }} />

        {cover.style !== "photo" && (
          <div className="flex gap-2.5 mb-4">
            {LEATHERS.map((l) => (
              <button key={l.id} type="button" onClick={() => pickLeather(l)} aria-label={l.id}
                className="w-9 h-12 rounded-[3px_8px_8px_3px] border border-black/10"
                style={{ background: l.color, outline: cover.leather === l.id ? "2px solid #A7773F" : "none", outlineOffset: 2 }} />
            ))}
          </div>
        )}

        {cover.style === "photo" && (
          <button type="button" onClick={() => fileRef.current?.click()} disabled={busy}
            className="mb-4 inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-border text-[12.5px]">
            {busy && <Loader2 className="w-4 h-4 animate-spin" />} {cover.photo ? "Change photo" : "Choose a photo"}
          </button>
        )}

        {cover.style === "monogram" && (
          <div className="space-y-3 mb-4 rounded-2xl bg-card border border-border p-3">
            <div className="flex items-center gap-3">
              <Label>Letters</Label>
              <input value={cover.letters} maxLength={3} onChange={(e) => set({ letters: e.target.value.toUpperCase() })}
                className="w-20 bg-background border border-border rounded-lg px-2 py-1 text-[16px] tracking-widest text-center outline-none -mt-1.5" />
            </div>
            <div><Label>Frame</Label><div className="flex gap-1.5 flex-wrap">{FRAME_LABELS.map(([id, l]) => <Chip key={id} on={cover.frame === id} onClick={() => set({ frame: id })}>{l}</Chip>)}</div></div>
            <div><Label>Lettering</Label><div className="flex gap-1.5 flex-wrap">{LETTER_LABELS.map(([id, l]) => <Chip key={id} on={cover.letter_style === id} onClick={() => set({ letter_style: id })}>{l}</Chip>)}</div></div>
            <div><Label>Ink</Label><div className="flex gap-2">{INK_LABELS.map(([id, l]) => (
              <button key={id} type="button" onClick={() => set({ ink: id })} aria-label={l}
                className="w-7 h-7 rounded-full border border-black/15" style={{ background: INKS[id], outline: cover.ink === id ? "2px solid #A7773F" : "none", outlineOffset: 2 }} />
            ))}</div></div>
          </div>
        )}

        </>)}

        {!editing && (
          <>
            <Label>Paper inside</Label>
            <div className="grid grid-cols-3 gap-2 mb-4">
              {[["lined", "Lined"], ["dots", "Dots"], ["blank", "Blank"]].map(([id, label]) => (
                <button key={id} type="button" onClick={() => setPaper(id)}
                  className={`rounded-xl border overflow-hidden text-[12px] ${paper === id ? "border-[#3A352F] ring-1 ring-[#3A352F]" : "border-border"}`}>
                  <span className="block h-10" style={paperStyle(id, 200)} /><span className="block py-1">{label}</span>
                </button>
              ))}
            </div>
          </>
        )}

        <button type="button" onClick={save} className="w-full bg-[#3A352F] text-[#FAF9F6] rounded-full py-2.5 text-[14px] font-medium">{editing ? "Save" : "Create notebook"}</button>
        {editing && onDelete && (
          <button type="button" onClick={() => onDelete(notebook)} className="w-full mt-2 inline-flex items-center justify-center gap-2 py-2 text-[13px] text-[#9B4A4A]">
            <Trash2 className="w-4 h-4" /> Delete notebook (pages stay in your notes)
          </button>
        )}
      </div>
    </div>
  );
}

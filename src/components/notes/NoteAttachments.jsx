import { FileText, X, Link2, Play, ExternalLink } from "lucide-react";

const KIND_LABEL = { tiktok: "TikTok", instagram: "Instagram", youtube: "YouTube" };

// A link with no preview picture is just a slim row, not a big empty card.
const isSlimLink = (att) => att.type === "link" && !att.thumb_url;
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
const linkTitle = (att) => {
  const t = String(att.title || "").trim();
  const junk = !t || /^view this post on/i.test(t) || t === att.url;
  if (!junk) return t;
  return KIND_LABEL[att.kind] ? `${KIND_LABEL[att.kind]} ${att.is_video ? "video" : "post"}` : att.site || host(att.url) || "Link";
};

export default function NoteAttachments({ attachments, onRemove, onPreview }) {
  if (!attachments || attachments.length === 0) return null;
  // Slim link rows first, then the cards; keep each one's real index for removing.
  const ordered = attachments.map((att, idx) => ({ att, idx })).sort((a, b) => (isSlimLink(b.att) ? 1 : 0) - (isSlimLink(a.att) ? 1 : 0));
  return (
    <div className="grid grid-cols-2 gap-2 py-2">
      {ordered.map(({ att, idx }) => (
        <div key={idx} className={`relative group ${att.type === "audio" || isSlimLink(att) ? "col-span-2" : ""}`}>
          {isSlimLink(att) ? (
            <div className="flex items-center gap-2.5 rounded-xl border border-border bg-card pl-2.5 pr-2 py-2">
              <a href={att.url} target="_blank" rel="noopener noreferrer" className="flex-1 min-w-0 flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-[10px] bg-[#A7773F]/10 text-[#A7773F] flex items-center justify-center flex-shrink-0">
                  {att.is_video ? <Play className="w-4 h-4 ml-0.5" fill="currentColor" /> : <Link2 className="w-[18px] h-[18px]" />}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[13.5px] text-foreground truncate">{linkTitle(att)}</span>
                  <span className="block text-[11.5px] text-muted-foreground truncate">{[att.author, host(att.url)].filter(Boolean).join(" · ")} · Tap to open</span>
                </span>
                <ExternalLink className="w-4 h-4 text-muted-foreground flex-shrink-0" />
              </a>
              {onRemove && (
                <button type="button" onClick={() => onRemove(idx)} aria-label="Remove link"
                  className="w-6 h-6 rounded-full bg-[#EFE9DF] text-muted-foreground flex items-center justify-center flex-shrink-0">
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ) : att.type === "audio" ? (
            <div className="rounded-xl border border-border bg-card px-3 py-2.5">
              <p className="text-[11.5px] text-muted-foreground mb-1.5">🎙️ Recording{att.seconds ? ` · ${Math.floor(att.seconds / 60)}:${String(att.seconds % 60).padStart(2, "0")}` : ""}</p>
              <audio controls preload="metadata" src={att.url} className="w-full h-9" />
            </div>
          ) : att.type === "link" ? (
            <a href={att.url} target="_blank" rel="noopener noreferrer" className="block w-full rounded-lg border border-border bg-card overflow-hidden">
              <div className="relative aspect-[4/5] bg-[#EFE8DC] flex items-center justify-center">
                {att.thumb_url ? <img src={att.thumb_url} alt="" className="absolute inset-0 w-full h-full object-cover" /> : <Link2 className="w-7 h-7 text-[#A7773F]" />}
                {att.is_video && (
                  <span className="relative w-10 h-10 rounded-full bg-white/85 flex items-center justify-center shadow-sm"><Play className="w-5 h-5 text-[#3A352F] ml-0.5" fill="currentColor" /></span>
                )}
                <span className="absolute top-1.5 left-1.5 text-[10px] text-white bg-black/45 px-1.5 py-0.5 rounded-full">{KIND_LABEL[att.kind] || att.site || "Link"}</span>
              </div>
              <div className="px-2 py-1.5">
                <p className="text-[11.5px] leading-snug text-foreground line-clamp-2">{att.title || att.site || att.name || att.url}</p>
                {att.author && <p className="text-[10px] text-muted-foreground truncate mt-0.5">{att.author}</p>}
              </div>
            </a>
          ) : att.type === "image" ? (
            <img
              src={att.url}
              alt={att.name}
              onClick={() => onPreview?.(att)}
              className="w-full aspect-square object-cover rounded-lg border border-border cursor-pointer"
            />
          ) : (
            <button
              onClick={() => window.open(att.url, "_blank", "noopener,noreferrer")}
              className="w-full aspect-square flex flex-col items-center justify-center bg-secondary rounded-lg border border-border p-3"
            >
              <FileText className="w-6 h-6 text-muted-foreground mb-1.5" />
              <span className="text-[10px] text-muted-foreground truncate w-full text-center">
                {att.name}
              </span>
            </button>
          )}
          {onRemove && !isSlimLink(att) && (
            <button
              onClick={() => onRemove(idx)}
              className="absolute top-1.5 right-1.5 w-5 h-5 bg-destructive text-destructive-foreground rounded-full flex items-center justify-center opacity-60 md:opacity-0 md:group-hover:opacity-100 transition-opacity z-10"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
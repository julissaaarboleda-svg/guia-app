import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, ChevronRight, Lightbulb, Check, ImagePlus, Loader2 } from "lucide-react";
import { ent } from "@/lib/freshEntities";
import { base44 } from "@/api/base44Client";
import PostSheet, { PostSheetFrame } from "@/components/posts/PostSheet";
import { PostThumb, PostViewSheet } from "@/components/posts/PostDaySheet";
import { TILE } from "@/components/notes/CollectionCard";
import { statusOf, fmtDate } from "@/lib/posts";

// Notes → Collections: a "Post ideas" tile, only once you've made a post.
// It opens your ideas and what's scheduled.
export default function PostIdeasTile() {
  const [posts, setPosts] = useState(null);
  const [list, setList] = useState(false);
  const [open, setOpen] = useState(null); // a post to edit, or {} for a new idea
  const [viewing, setViewing] = useState(null); // a post to look at first
  // Your chosen cover is kept in your preferences ("" means automatic: latest post photo).
  const [prefs, setPrefs] = useState(null);
  const [coverSheet, setCoverSheet] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef(null);
  const holdT = useRef(null);
  const held = useRef(false);
  useEffect(() => { ent.Post.list("-created_date").then((p) => setPosts(p || [])).catch(() => setPosts([])); }, []);
  useEffect(() => {
    (async () => {
      try { const u = await base44.auth.me(); const p = await ent.UserPreferences.filter({ user_email: u.email }); setPrefs({ ...(p[0] || {}), user_email: u.email }); }
      catch { setPrefs({}); }
    })();
  }, []);
  const setCover = async (url) => {
    const data = { post_ideas_cover: url || "" };
    setPrefs((p) => ({ ...(p || {}), ...data }));
    try {
      if (prefs?.id) await ent.UserPreferences.update(prefs.id, data);
      else if (prefs?.user_email) { const c = await ent.UserPreferences.create({ user_email: prefs.user_email, ...data }); setPrefs((p) => ({ ...p, id: c.id })); }
    } catch { /* keeps showing until reload */ }
  };
  const upload = async (file) => {
    if (!file) return;
    setUploading(true);
    try { const { file_url } = await base44.integrations.Core.UploadFile({ file }); if (file_url) await setCover(file_url); } catch { /* try again */ }
    setUploading(false);
  };
  if (!posts || !posts.length) return null;

  const recent = Date.now() - 14 * 864e5;
  const live = posts.filter((p) => statusOf(p) !== "posted");
  const done = posts.filter((p) => statusOf(p) === "posted" && new Date(p.posted_at || p.updated_date || 0).getTime() > recent).slice(0, 3);
  const shown = [
    ...live.filter((p) => !p.date),
    ...live.filter((p) => p.date).sort((a, b) => String(a.date).localeCompare(String(b.date))),
    ...done,
  ];
  const auto = shown.find((p) => p.photo_url) || posts.find((p) => p.photo_url);
  const chosen = prefs?.post_ideas_cover || "";
  const cover = chosen ? { photo_url: chosen } : auto;
  const photos = [...new Set(posts.map((p) => p.photo_url).filter(Boolean))].slice(0, 11);
  const press = {
    onTouchStart: () => { held.current = false; clearTimeout(holdT.current); holdT.current = setTimeout(() => { held.current = true; setCoverSheet(true); }, 550); },
    onTouchEnd: () => clearTimeout(holdT.current), onTouchMove: () => clearTimeout(holdT.current),
    onContextMenu: (e) => { e.preventDefault(); setCoverSheet(true); },
  };

  return (
    <>
      <button type="button" data-tour="notes-post-ideas" {...press} onClick={() => { if (!held.current) setList(true); }} aria-label={`Post ideas, ${live.length}`} className={`group ${TILE} flex flex-col text-center select-none [-webkit-touch-callout:none]`}>
        <span className="relative block w-full aspect-square rounded-2xl overflow-hidden border border-border/40" style={cover ? undefined : { background: "linear-gradient(160deg,#ECCCD0,#B98A92)" }}>
          {cover && <img src={cover.photo_url} alt="" className="absolute inset-0 w-full h-full object-cover" loading="lazy" />}
          {!cover && <Lightbulb className="absolute inset-0 m-auto w-6 h-6 text-white" strokeWidth={1.5} />}
        </span>
        <span className="block pt-1.5 min-w-0">
          <span className="block font-body text-[12.5px] text-foreground leading-tight truncate">Post ideas</span>
          <span className="block font-body text-[11px] text-muted-foreground mt-0.5">{live.length}</span>
        </span>
      </button>

      {list && !open && !viewing && (
        <PostSheetFrame title="Post ideas" onClose={() => setList(false)}>
          <div className="flex items-center justify-between mb-2">
            <button type="button" onClick={() => setCoverSheet(true)} className="text-[12.5px] text-muted-foreground underline decoration-dotted underline-offset-2">Change cover</button>
            <Link to="/calendar?posts=1" className="text-[12.5px] text-[#A7773F] inline-flex items-center flex-shrink-0">Posts calendar<ChevronRight className="w-3.5 h-3.5" /></Link>
          </div>
          {shown.length > 0 && (
            <div className="bg-card border border-border rounded-2xl overflow-hidden">
              {shown.map((p, i) => {
                const posted = statusOf(p) === "posted";
                return (
                  <button key={p.id} type="button" onClick={() => setViewing(p)} className={`w-full flex items-center gap-3 px-3 py-2.5 text-left ${i ? "border-t border-border/60" : ""} ${posted ? "opacity-60" : ""}`}>
                    <PostThumb post={p} className="w-10" />
                    <span className="flex-1 min-w-0">
                      <span className={`block text-[14px] truncate ${posted ? "line-through text-muted-foreground" : "text-foreground"}`}>{p.title}</span>
                      <span className="block text-[12px] text-muted-foreground">{posted ? "Posted" : p.date ? `Scheduled ${fmtDate(p.date, { month: "short", day: "numeric" })}` : "Idea"}</span>
                    </span>
                    <ChevronRight className="w-4 h-4 text-muted-foreground" />
                  </button>
                );
              })}
            </div>
          )}
          <button type="button" onClick={() => setOpen({})} className="w-full mt-3 inline-flex items-center justify-center gap-1.5 text-[13px] text-[#A7773F] py-2.5 rounded-full border border-dashed border-[#CDBFA8]"><Plus className="w-4 h-4" /> New idea</button>
        </PostSheetFrame>
      )}
      {coverSheet && (
        <PostSheetFrame title="Choose a cover" onClose={() => setCoverSheet(false)} z="z-[80]">
          <div className="grid grid-cols-3 gap-2 pt-1 pb-2">
            <button type="button" onClick={() => { setCover(""); setCoverSheet(false); }} aria-pressed={!chosen}
              className={`relative aspect-square rounded-xl overflow-hidden ${!chosen ? "ring-2 ring-[#A7773F] ring-offset-2 ring-offset-background" : ""}`}>
              {auto?.photo_url ? <img src={auto.photo_url} alt="" className="absolute inset-0 w-full h-full object-cover" /> : <span className="absolute inset-0" style={{ background: "linear-gradient(160deg,#ECCCD0,#B98A92)" }} />}
              <span className="absolute inset-x-0 bottom-0 bg-black/45 text-white text-[11px] py-1">Automatic</span>
              {!chosen && <Check className="absolute right-1.5 top-1.5 w-4 h-4 text-white" strokeWidth={3} />}
            </button>
            {photos.map((u) => (
              <button key={u} type="button" onClick={() => { setCover(u); setCoverSheet(false); }} aria-pressed={chosen === u} aria-label="Use this photo"
                className={`relative aspect-square rounded-xl overflow-hidden ${chosen === u ? "ring-2 ring-[#A7773F] ring-offset-2 ring-offset-background" : ""}`}>
                <img src={u} alt="" className="absolute inset-0 w-full h-full object-cover" />
                {chosen === u && <Check className="absolute right-1.5 top-1.5 w-4 h-4 text-white" strokeWidth={3} />}
              </button>
            ))}
            <button type="button" onClick={() => fileRef.current?.click()} className="aspect-square rounded-xl border-[1.5px] border-dashed border-[#CDBFA8] text-[#A7773F] text-[11.5px] flex flex-col items-center justify-center gap-1">
              {uploading ? <Loader2 className="w-5 h-5 animate-spin" /> : <><ImagePlus className="w-5 h-5" strokeWidth={1.5} />Upload</>}
            </button>
            {chosen && !photos.includes(chosen) && (
              <span className="relative aspect-square rounded-xl overflow-hidden ring-2 ring-[#A7773F] ring-offset-2 ring-offset-background">
                <img src={chosen} alt="" className="absolute inset-0 w-full h-full object-cover" />
                <Check className="absolute right-1.5 top-1.5 w-4 h-4 text-white" strokeWidth={3} />
              </span>
            )}
          </div>
          <p className="text-[11.5px] text-muted-foreground pb-2">Pick a photo from your posts or upload your own. Automatic uses your latest post.</p>
          <input ref={fileRef} type="file" accept="image/*,image/heic,image/heif,.heic,.heif" className="hidden" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} />
        </PostSheetFrame>
      )}
      {viewing && !open && (
        <PostViewSheet post={viewing} onClose={() => setViewing(null)}
          onEdit={(p) => setOpen(p)}
          onChange={(p) => { setViewing(p); setPosts((all) => all.map((x) => (x.id === p.id ? p : x))); }} />
      )}
      {open && (
        <PostSheet initial={open.id ? open : {}} allPosts={posts} onClose={() => setOpen(null)}
          onSaved={(p) => { setPosts((all) => (p ? [p, ...all.filter((x) => x.id !== p.id)] : all.filter((x) => x.id !== open.id))); setOpen(null); setViewing(p && open.id ? p : null); }} />
      )}
    </>
  );
}

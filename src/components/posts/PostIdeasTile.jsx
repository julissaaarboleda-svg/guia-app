import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, ChevronRight, Lightbulb } from "lucide-react";
import { ent } from "@/lib/freshEntities";
import PostSheet, { PostSheetFrame } from "@/components/posts/PostSheet";
import { PostThumb } from "@/components/posts/PostDaySheet";
import { TILE } from "@/components/notes/CollectionCard";
import { statusOf, fmtDate } from "@/lib/posts";

// Notes → Collections: a "Post ideas" tile, only once you've made a post.
// It opens your ideas and what's scheduled.
export default function PostIdeasTile() {
  const [posts, setPosts] = useState(null);
  const [list, setList] = useState(false);
  const [open, setOpen] = useState(null); // a post, or {} for a new idea
  useEffect(() => { ent.Post.list("-created_date").then((p) => setPosts(p || [])).catch(() => setPosts([])); }, []);
  if (!posts || !posts.length) return null;

  const recent = Date.now() - 14 * 864e5;
  const live = posts.filter((p) => statusOf(p) !== "posted");
  const done = posts.filter((p) => statusOf(p) === "posted" && new Date(p.posted_at || p.updated_date || 0).getTime() > recent).slice(0, 3);
  const shown = [
    ...live.filter((p) => !p.date),
    ...live.filter((p) => p.date).sort((a, b) => String(a.date).localeCompare(String(b.date))),
    ...done,
  ];
  const cover = shown.find((p) => p.photo_url) || posts.find((p) => p.photo_url);

  return (
    <>
      <button type="button" data-tour="notes-post-ideas" onClick={() => setList(true)} aria-label={`Post ideas, ${live.length}`} className={`group ${TILE} flex flex-col text-center`}>
        <span className="relative block w-full aspect-square rounded-2xl overflow-hidden border border-border/40" style={cover ? undefined : { background: "linear-gradient(160deg,#ECCCD0,#B98A92)" }}>
          {cover && <img src={cover.photo_url} alt="" className="absolute inset-0 w-full h-full object-cover" loading="lazy" />}
          {!cover && <Lightbulb className="absolute inset-0 m-auto w-6 h-6 text-white" strokeWidth={1.5} />}
        </span>
        <span className="block pt-1.5 min-w-0">
          <span className="block font-body text-[12.5px] text-foreground leading-tight truncate">Post ideas</span>
          <span className="block font-body text-[11px] text-muted-foreground mt-0.5">{live.length}</span>
        </span>
      </button>

      {list && !open && (
        <PostSheetFrame title="Post ideas" onClose={() => setList(false)}>
          <div className="flex items-center justify-between mb-2">
            <p className="text-[12.5px] text-muted-foreground">Ideas first, then what's scheduled.</p>
            <Link to="/calendar?posts=1" className="text-[12.5px] text-[#A7773F] inline-flex items-center flex-shrink-0">Posts calendar<ChevronRight className="w-3.5 h-3.5" /></Link>
          </div>
          {shown.length > 0 && (
            <div className="bg-card border border-border rounded-2xl overflow-hidden">
              {shown.map((p, i) => {
                const posted = statusOf(p) === "posted";
                return (
                  <button key={p.id} type="button" onClick={() => setOpen(p)} className={`w-full flex items-center gap-3 px-3 py-2.5 text-left ${i ? "border-t border-border/60" : ""} ${posted ? "opacity-60" : ""}`}>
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
      {open && (
        <PostSheet initial={open.id ? open : {}} allPosts={posts} onClose={() => setOpen(null)}
          onSaved={(p) => { setPosts((all) => (p ? [p, ...all.filter((x) => x.id !== p.id)] : all.filter((x) => x.id !== open.id))); setOpen(null); }} />
      )}
    </>
  );
}

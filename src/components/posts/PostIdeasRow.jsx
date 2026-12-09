import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, ChevronRight } from "lucide-react";
import { ent } from "@/lib/freshEntities";
import PostSheet from "@/components/posts/PostSheet";
import { statusOf, fmtDate } from "@/lib/posts";

// Notes → Post ideas: ideas and what's scheduled, with a way to plan the next one.
export default function PostIdeasRow() {
  const [posts, setPosts] = useState(null);
  const [open, setOpen] = useState(null); // a post, or {} for a new idea
  useEffect(() => { ent.Post.list("-created_date").then((p) => setPosts(p || [])).catch(() => setPosts([])); }, []);
  if (posts === null) return null;

  const weekAgo = Date.now() - 14 * 864e5;
  const live = posts.filter((p) => statusOf(p) !== "posted");
  const done = posts.filter((p) => statusOf(p) === "posted" && new Date(p.posted_at || p.updated_date || 0).getTime() > weekAgo).slice(0, 3);
  const shown = [
    ...live.filter((p) => !p.date),
    ...live.filter((p) => p.date).sort((a, b) => String(a.date).localeCompare(String(b.date))),
    ...done,
  ];

  const tile = "flex-shrink-0 w-[calc((100%-16px)/3)] min-w-[104px] max-w-[150px]";
  return (
    <section className="space-y-2.5 pt-2" data-tour="notes-post-ideas">
      <div className="flex items-end justify-between">
        <h2 className="font-heading text-[17px] text-foreground leading-tight">Post ideas</h2>
        <Link to="/calendar?posts=1" className="text-[12.5px] text-[#A7773F] inline-flex items-center">Posts calendar<ChevronRight className="w-3.5 h-3.5" /></Link>
      </div>
      <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-6 px-6 md:mx-0 md:px-0 pb-0.5">
        <button type="button" onClick={() => setOpen({})} className={`${tile} aspect-[4/5] rounded-2xl border border-dashed border-[#CDBFA8] bg-card/40 text-[12.5px] text-[#A7773F] flex flex-col items-center justify-center gap-1`}>
          <Plus className="w-4 h-4" /> New idea
        </button>
        {shown.map((p) => {
          const posted = statusOf(p) === "posted";
          return (
            <button key={p.id} type="button" onClick={() => setOpen(p)} className={`${tile} text-left ${posted ? "opacity-60" : ""}`}>
              <span className="block relative aspect-[4/5] rounded-2xl overflow-hidden" style={p.photo_url ? undefined : { background: "linear-gradient(160deg,#ECCCD0,#B98A92)" }}>
                {p.photo_url && <img src={p.photo_url} alt="" className="absolute inset-0 w-full h-full object-cover" loading="lazy" />}
                <span className="absolute left-1.5 bottom-1.5 rounded-full bg-white/90 text-[10.5px] px-2 py-0.5 text-foreground">
                  {posted ? "Posted" : p.date ? `Scheduled ${fmtDate(p.date, { month: "short", day: "numeric" })}` : "Idea"}
                </span>
              </span>
              <span className={`block text-[12.5px] mt-1 leading-tight line-clamp-2 ${posted ? "line-through text-muted-foreground" : "text-foreground"}`}>{p.title}</span>
            </button>
          );
        })}
      </div>
      {open && (
        <PostSheet initial={open.id ? open : {}} allPosts={posts} onClose={() => setOpen(null)}
          onSaved={(p) => { setPosts((list) => (p ? [p, ...list.filter((x) => x.id !== p.id)] : list.filter((x) => x.id !== open.id))); setOpen(null); }} />
      )}
    </section>
  );
}

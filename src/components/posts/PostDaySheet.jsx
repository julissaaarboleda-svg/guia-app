import { useState } from "react";
import { Music, Camera, Link2, ExternalLink, Copy, Check, Plus, Lightbulb, ChevronRight, CalendarDays } from "lucide-react";
import { DatePickerSheet } from "@/components/DateField";
import { ent } from "@/lib/freshEntities";
import PlatformIcon from "@/components/posts/PlatformIcon";
import { PostSheetFrame, useCopied, field } from "@/components/posts/PostSheet";
import { STATUS, statusOf, platformName, fmtDate, fmtTime, isUrl, postText, dayKey } from "@/lib/posts";

const mapsFor = (p) => {
  const q = [p.shoot_place_name, p.shoot_location].filter(Boolean).join(", ");
  return q ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : "";
};

export function StatusTag({ post }) {
  const s = STATUS[statusOf(post)];
  return <span className="inline-block text-[11px] rounded-full px-2 py-0.5 whitespace-nowrap" style={{ background: s.bg, color: s.fg }}>{s.label}</span>;
}

export function PostThumb({ post, className = "w-[88px]" }) {
  return post.photo_url
    ? <img src={post.photo_url} alt="" className={`${className} aspect-[4/5] rounded-xl object-cover flex-shrink-0`} />
    : <span className={`${className} aspect-[4/5] rounded-xl flex-shrink-0`} style={{ background: "linear-gradient(160deg,#ECCCD0,#B98A92)" }} />;
}

function PostCard({ post, onEdit, onChange, focusShoot, big }) {
  const [picking, setPicking] = useState(false);
  const [asking, setAsking] = useState(false);
  const [link, setLink] = useState("");
  const [copied, copy] = useCopied();
  const st = statusOf(post);
  const markPosted = async (withLink) => {
    const patch = { status: "posted", posted_at: new Date().toISOString(), ...(withLink && isUrl(link) ? { live_link: link.trim() } : {}) };
    onChange({ ...post, ...patch });
    setAsking(false);
    try { await ent.Post.update(post.id, patch); } catch { /* shows again on reload */ }
  };
  const schedule = async (d) => {
    if (!d) return;
    const patch = { date: d, ...(post.time ? {} : { time: "12:00" }) };
    onChange({ ...post, ...patch });
    try { await ent.Post.update(post.id, patch); } catch { /* shows again on reload */ }
  };
  const row = "flex items-center gap-2.5 py-2 border-t border-border/60 text-[13px]";
  const counts = [(post.hashtags || []).length ? `#${post.hashtags.length}` : "", (post.tagged || []).length ? `@${post.tagged.length}` : ""].filter(Boolean).join(" · ");
  return (
    <div className="py-1">
      {big && (
        post.photo_url
          ? <img src={post.photo_url} alt="" className="w-full aspect-[4/5] max-h-[46dvh] object-cover rounded-2xl mb-3" />
          : <span className="block w-full h-28 rounded-2xl mb-3" style={{ background: "linear-gradient(160deg,#ECCCD0,#B98A92)" }} />
      )}
      <div className="flex gap-3">
        {!big && <PostThumb post={post} />}
        <div className="min-w-0 flex-1">
          <p className={`font-heading leading-tight text-foreground ${big ? "text-[20px]" : "text-[17px]"}`}>{post.title}</p>
          {(focusShoot ? post.shoot_date : post.date) ? (
            <p className="text-[12.5px] text-muted-foreground mt-1">{focusShoot ? "Shoot" : "Post"} · {fmtDate(focusShoot ? post.shoot_date : post.date)}{(focusShoot ? post.shoot_time : post.time) ? ` · ${fmtTime(focusShoot ? post.shoot_time : post.time)}` : ""}</p>
          ) : <p className="text-[12.5px] text-muted-foreground mt-1">Not scheduled yet</p>}
          {(post.platforms || []).length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-2">
              {post.platforms.map((id) => <span key={id} className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2 py-0.5 text-[11.5px]"><PlatformIcon id={id} className="w-3 h-3" /> {platformName(id)}</span>)}
            </div>
          )}
          <div className="mt-2"><StatusTag post={post} /></div>
        </div>
      </div>
      <div className="mt-3">
        {post.sound && (
          <div className={row}>
            <Music className="w-4 h-4 text-[#A77C81] flex-shrink-0" />
            <span className="flex-1 min-w-0 truncate">{post.sound}</span>
            {isUrl(post.sound_link) && <a href={post.sound_link} target="_blank" rel="noopener noreferrer" className="text-[12px] text-[#A7773F]">Open ›</a>}
          </div>
        )}
        {(post.shoot_date || post.shoot_place_name || post.shoot_location) && (
          <div className={row}>
            <Camera className="w-4 h-4 text-[#7D8A53] flex-shrink-0" />
            <span className="flex-1 min-w-0">
              <span className="block">Shoot{post.shoot_date ? ` · ${fmtDate(post.shoot_date)}` : ""}{post.shoot_time ? ` · ${fmtTime(post.shoot_time)}` : ""}</span>
              {(post.shoot_place_name || post.shoot_location) && <span className="block text-[12px] text-muted-foreground truncate">{[post.shoot_place_name, post.shoot_location].filter(Boolean).join(", ")}</span>}
            </span>
            {mapsFor(post) && <a href={mapsFor(post)} target="_blank" rel="noopener noreferrer" className="text-[12px] text-[#A7773F] flex-shrink-0">Directions ›</a>}
          </div>
        )}
        {isUrl(post.ref_link) && (
          <div className={row}>
            <Link2 className="w-4 h-4 text-muted-foreground flex-shrink-0" />
            <span className="flex-1">Reference link</span>
            <a href={post.ref_link} target="_blank" rel="noopener noreferrer" className="text-[12px] text-[#A7773F]">Open ›</a>
          </div>
        )}
      </div>
      {post.caption && <p className="text-[13px] text-foreground/85 leading-snug mt-2 line-clamp-3 whitespace-pre-wrap">{post.caption}</p>}
      {(post.caption || counts) && (
        <div className="flex items-center gap-3 mt-1.5 text-[12px]">
          {counts && <span className="text-muted-foreground">{counts}</span>}
          <button type="button" onClick={() => copy(postText(post))} className="inline-flex items-center gap-1 text-[#A7773F]">{copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}{copied ? "Copied" : "Copy for posting"}</button>
        </div>
      )}
      {asking ? (
        <div className="mt-3">
          <input value={link} onChange={(e) => setLink(e.target.value)} inputMode="url" autoFocus placeholder="Paste the link to the live post" className={field} />
          <div className="flex gap-2 mt-2">
            <button type="button" onClick={() => markPosted(false)} className="flex-1 border border-border rounded-full py-2.5 text-[13.5px] bg-card">Skip</button>
            <button type="button" onClick={() => markPosted(true)} className="flex-1 bg-[#A7773F] text-white rounded-full py-2.5 text-[13.5px]">Save</button>
          </div>
        </div>
      ) : (
        <div className="flex gap-2 mt-3">
          <button type="button" onClick={() => onEdit(post)} className="flex-1 border border-border rounded-full py-2.5 text-[13.5px] bg-card">Edit</button>
          {st !== "posted" && !post.date ? (
            <button type="button" onClick={() => setPicking(true)} className="flex-1 bg-[#A7773F] text-white rounded-full py-2.5 text-[13.5px] inline-flex items-center justify-center gap-1.5"><CalendarDays className="w-4 h-4" /> Schedule</button>
          ) : st === "posted" ? (
            isUrl(post.live_link)
              ? <a href={post.live_link} target="_blank" rel="noopener noreferrer" className="flex-1 bg-[#A7773F] text-white rounded-full py-2.5 text-[13.5px] text-center inline-flex items-center justify-center gap-1">Open post <ExternalLink className="w-3.5 h-3.5" /></a>
              : <button type="button" onClick={() => setAsking(true)} className="flex-1 border border-[#A7773F]/40 text-[#A7773F] rounded-full py-2.5 text-[13.5px]">Add post link</button>
          ) : (
            <button type="button" onClick={() => setAsking(true)} className="flex-1 bg-[#A7773F] text-white rounded-full py-2.5 text-[13.5px]">Mark posted</button>
          )}
        </div>
      )}
      <DatePickerSheet open={picking} value="" min={new Date().toISOString().slice(0, 10)} title="Schedule this post" onPick={schedule} onClose={() => setPicking(false)} />
    </div>
  );
}

// One post or idea on its own: see it first, then edit, schedule or mark posted.
export function PostViewSheet({ post, onClose, onEdit, onChange }) {
  if (!post) return null;
  return (
    <PostSheetFrame title={statusOf(post) === "posted" ? "Posted" : post.date ? "Scheduled post" : "Post idea"} onClose={onClose}>
      <PostCard post={post} big onEdit={onEdit} onChange={onChange} />
    </PostSheetFrame>
  );
}

// The popup for one day in Posts: what goes out that day and what you're filming.
export default function PostDaySheet({ date, posts, onClose, onEdit, onNew, onChange }) {
  const going = posts.filter((p) => dayKey(p.date) === date);
  const shooting = posts.filter((p) => dayKey(p.shoot_date) === date && dayKey(p.date) !== date);
  const ideas = posts.filter((p) => !p.date && statusOf(p) !== "posted");
  const schedule = async (p) => {
    const patch = { date };
    onChange({ ...p, ...patch });
    try { await ent.Post.update(p.id, patch); } catch { /* ignore */ }
  };
  const empty = !going.length && !shooting.length;
  return (
    <PostSheetFrame title={fmtDate(date, { weekday: "long", month: "short", day: "numeric" })} onClose={onClose}>
      {[...going.map((p) => [p, false]), ...shooting.map((p) => [p, true])].map(([p, shoot], i) => (
        <div key={`${p.id}-${shoot}`} className={i ? "border-t border-border mt-3 pt-3" : ""}>
          <PostCard post={p} focusShoot={shoot} onEdit={onEdit} onChange={onChange} />
        </div>
      ))}
      <button type="button" onClick={() => onNew(date)} className={`w-full inline-flex items-center justify-center gap-1.5 text-[13px] text-[#A7773F] py-2.5 rounded-full border border-dashed border-[#CDBFA8] ${empty ? "mt-1" : "mt-4"}`}>
        <Plus className="w-4 h-4" /> Add a post for {fmtDate(date, { month: "short", day: "numeric" })}
      </button>
      {empty && ideas.length > 0 && (
        <>
          <p className="text-[12px] text-muted-foreground mt-4 mb-1.5 inline-flex items-center gap-1"><Lightbulb className="w-3.5 h-3.5" /> Or schedule an idea</p>
          <div className="bg-card border border-border rounded-2xl overflow-hidden">
            {ideas.slice(0, 6).map((p, i) => (
              <button key={p.id} type="button" onClick={() => schedule(p)} className={`w-full flex items-center gap-3 px-3 py-2.5 text-left ${i ? "border-t border-border/60" : ""}`}>
                <PostThumb post={p} className="w-9" />
                <span className="flex-1 min-w-0 text-[13.5px] truncate">{p.title}</span>
                <span className="text-[12px] text-[#A7773F] inline-flex items-center">Schedule<ChevronRight className="w-3.5 h-3.5" /></span>
              </button>
            ))}
          </div>
        </>
      )}
    </PostSheetFrame>
  );
}

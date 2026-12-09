import { Camera, Check, Lightbulb, Plus, ChevronRight } from "lucide-react";
import { iso, addDays, weekStart } from "@/lib/events";
import PlatformIcon from "@/components/posts/PlatformIcon";
import { StatusTag, PostThumb } from "@/components/posts/PostDaySheet";
import { PostSheetFrame } from "@/components/posts/PostSheet";
import { STATUS, statusOf, fmtDate, fmtTime, dayKey } from "@/lib/posts";

const SOFT = ["linear-gradient(135deg,#E8C9CC,#B98A92)", "linear-gradient(135deg,#D8B9A0,#A77C5F)", "linear-gradient(135deg,#CFD3BF,#8D9670)", "linear-gradient(135deg,#E6DCCD,#B9A88C)"];
const softFor = (id) => SOFT[[...String(id || "")].reduce((n, c) => n + c.charCodeAt(0), 0) % SOFT.length];

// Calendar → Posts: a month where posting days show the post's photo.
export default function PostsView({ days, day, dayIso, todayIso, posts, onPickDay, onOpenPost, onOpenIdeas }) {
  const month = day.getMonth();
  const onDay = (ds) => posts.filter((p) => dayKey(p.date) === ds);
  const shootOn = (ds) => posts.some((p) => dayKey(p.shoot_date) === ds);
  const inMonth = posts.filter((p) => p.date && new Date(`${dayKey(p.date)}T12:00:00`).getMonth() === month && new Date(`${dayKey(p.date)}T12:00:00`).getFullYear() === day.getFullYear());
  const count = (k) => inMonth.filter((p) => statusOf(p) === k).length;
  const waiting = posts.filter((p) => !p.date && statusOf(p) !== "posted").length;
  const summary = [
    count("posted") ? <span key="p" style={{ color: STATUS.posted.fg }}>{count("posted")} posted</span> : null,
    count("drafted") ? `${count("drafted")} drafted` : null,
    count("idea") ? `${count("idea")} ${count("idea") === 1 ? "idea" : "ideas"} this month` : null,
  ].filter(Boolean);

  const ws = weekStart(new Date());
  const weekOf = (k) => {
    const a = iso(addDays(ws, 7 * k)), z = iso(addDays(ws, 7 * k + 6));
    return posts.filter((p) => p.date && dayKey(p.date) >= (k === 0 ? todayIso : a) && dayKey(p.date) <= z)
      .sort((x, y) => (dayKey(x.date) + (x.time || "")).localeCompare(dayKey(y.date) + (y.time || "")));
  };
  const weeks = [["This week", weekOf(0)], ["Next week", weekOf(1)]];

  return (
    <div className="mt-3">
      <div className="grid grid-cols-7 text-center text-[10.5px] text-muted-foreground mb-1">{["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <span key={i}>{d}</span>)}</div>
      <div className="grid grid-cols-7 gap-1" data-tour="cal-posts-month">
        {days.map((d) => {
          const ds = iso(d); const other = d.getMonth() !== month; const list = onDay(ds);
          const top = list.find((p) => p.photo_url) || list[0];
          const allPosted = list.length > 0 && list.every((p) => statusOf(p) === "posted");
          const idea = top && !top.photo_url && statusOf(top) === "idea";
          const sel = ds === dayIso;
          return (
            <button key={ds} type="button" onClick={() => onPickDay(ds)} aria-label={`${d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}${list.length ? `, ${list.length} ${list.length === 1 ? "post" : "posts"}` : ""}`}
              className={`relative aspect-square rounded-lg overflow-hidden text-left text-[11px] px-1 py-0.5 ${other ? "opacity-40" : ""} ${top && !idea ? "text-white" : "text-foreground"} ${idea ? "border border-dashed border-[#D9C3C6] bg-[#F6EEEE] text-[#A77C81]" : top ? "" : "bg-card border border-border/60"} ${sel ? "ring-2 ring-[#2E2A27] ring-offset-1 ring-offset-background" : ds === todayIso ? "ring-1 ring-[#A7773F]" : ""}`}
              style={top && !idea ? (top.photo_url ? undefined : { background: softFor(top.id) }) : undefined}>
              {top?.photo_url && <img src={top.photo_url} alt="" className="absolute inset-0 w-full h-full object-cover" loading="lazy" />}
              {top && !idea && <span className="absolute inset-0 bg-gradient-to-b from-black/30 via-transparent to-black/25" />}
              <span className="relative" style={top && !idea ? { textShadow: "0 1px 2px rgba(0,0,0,.4)" } : undefined}>{d.getDate()}</span>
              <span className="absolute right-1 bottom-0.5 flex items-center gap-0.5">
                {shootOn(ds) && <Camera className={`w-2.5 h-2.5 ${top && !idea ? "text-white" : "text-[#7D8A53]"}`} strokeWidth={2} aria-label="Shoot" />}
                {allPosted ? <Check className="w-3 h-3 text-white" strokeWidth={3} aria-label="Posted" />
                  : idea ? <Lightbulb className="w-2.5 h-2.5" strokeWidth={2} />
                  : list.length > 1 ? <span className="text-[9px] text-white font-medium">+{list.length - 1}</span> : null}
              </span>
            </button>
          );
        })}
      </div>
      <p className="text-[12.5px] text-muted-foreground mt-2.5">
        {summary.length ? summary.map((x, i) => <span key={i}>{i ? " · " : ""}{x}</span>) : "Nothing scheduled this month yet."}
        {waiting > 0 && <> · <button type="button" onClick={onOpenIdeas} className="text-[#A7773F]">{waiting} {waiting === 1 ? "idea" : "ideas"} waiting</button></>}
      </p>

      {weeks.map(([label, list]) => list.length > 0 && (
        <div key={label}>
          <p className="text-[12px] text-muted-foreground mt-4 mb-1.5">{label}</p>
          <div className="bg-card border border-border rounded-2xl overflow-hidden">
            {list.map((p, i) => (
              <button key={p.id} type="button" onClick={() => onOpenPost(p)} className={`w-full flex items-center gap-3 px-3 py-2.5 text-left ${i ? "border-t border-border/60" : ""}`}>
                <span className="w-[3px] self-stretch rounded-full flex-shrink-0" style={{ background: STATUS[statusOf(p)].dot }} />
                <span className="flex-1 min-w-0">
                  <span className={`block text-[14px] truncate ${statusOf(p) === "posted" ? "text-muted-foreground" : "text-foreground"}`}>{p.title}</span>
                  <span className="flex items-center gap-1 text-[12px] text-muted-foreground">
                    {fmtDate(p.date)}{p.time ? ` · ${fmtTime(p.time)}` : ""}
                    {(p.platforms || []).length > 0 && <span className="inline-flex items-center gap-1 ml-1">{p.platforms.slice(0, 4).map((id) => <PlatformIcon key={id} id={id} className="w-3 h-3" />)}</span>}
                  </span>
                </span>
                <StatusTag post={p} />
              </button>
            ))}
          </div>
        </div>
      ))}

      <button type="button" onClick={onOpenIdeas} className="mt-4 inline-flex items-center gap-1 text-[12.5px] text-[#A7773F]">
        <Lightbulb className="w-3.5 h-3.5" /> {waiting ? `${waiting} ${waiting === 1 ? "idea" : "ideas"} not scheduled yet` : "Post ideas"} <ChevronRight className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

// Ideas that don't have a date yet.
export function IdeasSheet({ posts, onClose, onOpen, onNew }) {
  const ideas = posts.filter((p) => !p.date && statusOf(p) !== "posted");
  return (
    <PostSheetFrame title="Post ideas" onClose={onClose}>
      <p className="text-[12.5px] text-muted-foreground mb-2">Ideas without a date. Open one to give it a day, or tap a day in Posts.</p>
      {ideas.length === 0 && <p className="text-[13px] text-muted-foreground py-2">No unscheduled ideas.</p>}
      {ideas.length > 0 && (
        <div className="bg-card border border-border rounded-2xl overflow-hidden">
          {ideas.map((p, i) => (
            <button key={p.id} type="button" onClick={() => onOpen(p)} className={`w-full flex items-center gap-3 px-3 py-2.5 text-left ${i ? "border-t border-border/60" : ""}`}>
              <PostThumb post={p} className="w-10" />
              <span className="flex-1 min-w-0">
                <span className="block text-[14px] truncate">{p.title}</span>
                {p.caption && <span className="block text-[12px] text-muted-foreground truncate">{p.caption}</span>}
              </span>
              <ChevronRight className="w-4 h-4 text-muted-foreground" />
            </button>
          ))}
        </div>
      )}
      <button type="button" onClick={onNew} className="w-full mt-3 inline-flex items-center justify-center gap-1.5 text-[13px] text-[#A7773F] py-2.5 rounded-full border border-dashed border-[#CDBFA8]"><Plus className="w-4 h-4" /> New idea</button>
    </PostSheetFrame>
  );
}

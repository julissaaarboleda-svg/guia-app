import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, ChevronDown, ChevronUp, Lightbulb, ImagePlus, Camera, Check } from "lucide-react";
import { ent } from "@/lib/freshEntities";
import { iso, addDays, weekStart } from "@/lib/events";
import { DatePickerSheet } from "@/components/DateField";
import PlatformIcon from "@/components/posts/PlatformIcon";
import PostSheet from "@/components/posts/PostSheet";
import PostDaySheet from "@/components/posts/PostDaySheet";
import { TopCard, TopStats, IconTile } from "@/components/finance/TopCard";
import { STATUS, statusOf, fmtDate, fmtTime, dayKey, platformName } from "@/lib/posts";

const SOFT = ["linear-gradient(160deg,#C6B3A2,#A77C81)", "linear-gradient(160deg,#8F7E74,#3A352F)", "linear-gradient(160deg,#7D8A53,#C6B3A2)", "linear-gradient(160deg,#A7773F,#8F7E74)"];
const softFor = (id) => SOFT[[...String(id || "")].reduce((n, c) => n + c.charCodeAt(0), 0) % SOFT.length];
const COLLAPSE_KEY = "guia-posts-cal-collapsed";
const steps = (p) => (Array.isArray(p.plan_steps) ? p.plan_steps : []);
const planLabel = (p) => { const s = steps(p); return s.length ? `Plan ${s.filter((x) => x.done).length} of ${s.length}` : ""; };

// Plan › Posts: the month of posts (with photos), what's coming up, and ideas without a date.
export default function PostsTab({ addSignal }) {
  const [posts, setPosts] = useState(null);
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [collapsed, setCollapsed] = useState(() => { try { return localStorage.getItem(COLLAPSE_KEY) === "1"; } catch { return false; } });
  const [sheet, setSheet] = useState(null); // {kind: "post", initial, back?} | {kind: "day", date}
  const [allIdeas, setAllIdeas] = useState(false);
  const [scheduling, setScheduling] = useState(null);
  const todayIso = iso(new Date());

  const load = () => ent.Post.list("-created_date").then((l) => setPosts(l || [])).catch(() => setPosts([]));
  useEffect(() => { load(); }, []);
  useEffect(() => { if (addSignal) setSheet({ kind: "post", initial: {} }); }, [addSignal]);
  const put = (p) => setPosts((xs) => (xs.some((x) => x.id === p.id) ? xs.map((x) => (x.id === p.id ? p : x)) : [p, ...xs]));
  const toggleCal = () => setCollapsed((c) => { try { localStorage.setItem(COLLAPSE_KEY, c ? "0" : "1"); } catch { /* private mode */ } return !c; });

  const list = posts || [];
  const ws = weekStart(new Date());
  const we = iso(addDays(ws, 6));
  const thisWeek = list.filter((p) => p.date && dayKey(p.date) >= iso(ws) && dayKey(p.date) <= we);
  const ideas = list.filter((p) => !p.date && statusOf(p) !== "posted");
  const upcoming = list.filter((p) => p.date && dayKey(p.date) >= todayIso && statusOf(p) !== "posted")
    .sort((a, b) => (dayKey(a.date) + (a.time || "")).localeCompare(dayKey(b.date) + (b.time || ""))).slice(0, 6);

  // Calendar days: the whole month (Monday first), or just this week when collapsed.
  const days = (() => {
    if (collapsed) return Array.from({ length: 7 }, (_, i) => addDays(ws, i));
    const start = weekStart(month);
    const last = new Date(month.getFullYear(), month.getMonth() + 1, 0);
    const out = [];
    for (let d = start; d <= last || out.length % 7; d = addDays(d, 1)) out.push(d);
    return out;
  })();
  const onDay = (ds) => list.filter((p) => dayKey(p.date) === ds);
  const shootOn = (ds) => list.some((p) => dayKey(p.shoot_date) === ds);

  const schedule = async (p, d) => {
    if (!d) return;
    const patch = { date: d, ...(p.time ? {} : { time: "12:00" }) };
    put({ ...p, ...patch });
    setScheduling(null);
    try { await ent.Post.update(p.id, patch); } catch { load(); }
  };

  const row = (p, extra) => (
    <button key={p.id} type="button" onClick={() => setSheet({ kind: "post", initial: p })} className="w-full flex items-center gap-3 px-3.5 py-2.5 text-left border-t border-border/60 first:border-t-0">
      {p.photo_url
        ? <img src={p.photo_url} alt="" className="w-11 h-11 rounded-[10px] object-cover flex-shrink-0" loading="lazy" />
        : <span className="w-11 h-11 rounded-[10px] bg-[#F3EFEA] text-[#8F7E74] flex items-center justify-center flex-shrink-0"><ImagePlus className="w-[18px] h-[18px]" strokeWidth={1.5} /></span>}
      <span className="flex-1 min-w-0">
        <span className="block text-[14px] text-foreground truncate">{p.title}</span>
        <span className="flex items-center gap-1 text-[11.5px] text-muted-foreground truncate">
          {(p.platforms || []).slice(0, 3).map((id) => <PlatformIcon key={id} id={id} className="w-3 h-3 flex-shrink-0" />)}
          <span className="truncate">{[(p.platforms || []).length === 1 ? platformName(p.platforms[0]) : "", fmtDate(p.date), p.time ? fmtTime(p.time) : "", planLabel(p)].filter(Boolean).join(" · ")}</span>
        </span>
      </span>
      {extra}
    </button>
  );
  const chip = (p) => {
    if (!p.photo_url && statusOf(p) !== "posted") return <span className="text-[10.5px] px-2 py-0.5 rounded-full bg-[#F3ECE2] text-[#8A5F27] flex-shrink-0">Needs photo</span>;
    const s = STATUS[statusOf(p)];
    return <span className="text-[10.5px] px-2 py-0.5 rounded-full flex-shrink-0" style={{ background: s.bg, color: s.fg }}>{s.label}</span>;
  };

  return (
    <div className="px-4 md:px-0 pt-3 pb-10 space-y-3 max-w-[720px]">
      <TopCard title="This week" label={`${fmtDate(iso(ws), { month: "short", day: "numeric" })} – ${fmtDate(we, { month: "short", day: "numeric" })}`}>
        <TopStats items={[
          { value: thisWeek.filter((p) => statusOf(p) === "posted").length, label: "Posted" },
          { value: thisWeek.filter((p) => statusOf(p) === "drafted").length, label: "Ready" },
          { value: ideas.length, label: "Ideas", onClick: () => document.getElementById("posts-ideas")?.scrollIntoView({ behavior: "smooth", block: "start" }) },
        ]} />
      </TopCard>

      {/* Calendar */}
      <div className="bg-card border border-border rounded-2xl" data-tour="posts-calendar">
        <div className="flex items-center justify-between px-3.5 pt-3 pb-2">
          <button type="button" onClick={toggleCal} aria-expanded={!collapsed} className="flex items-baseline gap-1.5 text-left">
            <span className="font-heading text-[23px] leading-none text-foreground">{collapsed ? "This week" : month.toLocaleDateString("en-US", { month: "long" })}</span>
            {!collapsed && <span className="font-heading text-[15px] text-muted-foreground">{month.getFullYear()}</span>}
          </button>
          <div className="flex items-center gap-1 text-muted-foreground">
            {!collapsed && <>
              <button type="button" onClick={() => setMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1))} aria-label="Previous month" className="p-1.5"><ChevronLeft className="w-4 h-4" /></button>
              <button type="button" onClick={() => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1))} aria-label="Next month" className="p-1.5"><ChevronRight className="w-4 h-4" /></button>
            </>}
            <button type="button" onClick={toggleCal} className="ml-1 text-[12px] inline-flex items-center gap-0.5 px-2 py-1 rounded-full border border-border">
              {collapsed ? <>Month <ChevronDown className="w-3.5 h-3.5" /></> : <>Collapse <ChevronUp className="w-3.5 h-3.5" /></>}
            </button>
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1 px-3 text-center text-[9.5px] tracking-wider text-muted-foreground">{["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <span key={i}>{d}</span>)}</div>
        <div className="grid grid-cols-7 gap-1 px-3 pt-1.5 pb-3">
          {days.map((d) => {
            const ds = iso(d);
            const other = !collapsed && d.getMonth() !== month.getMonth();
            const here = onDay(ds);
            const top = here.find((p) => p.photo_url) || here[0];
            const planned = top && !top.photo_url && statusOf(top) !== "posted";
            const allPosted = here.length > 0 && here.every((p) => statusOf(p) === "posted");
            return (
              <button key={ds} type="button" onClick={() => setSheet({ kind: "day", date: ds })}
                aria-label={`${d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}${here.length ? `, ${here.length} ${here.length === 1 ? "post" : "posts"}` : ""}`}
                className={`relative aspect-square rounded-[9px] overflow-hidden text-left text-[10.5px] px-1 py-0.5 ${other ? "opacity-35" : ""} ${top && !planned ? "text-white" : "text-muted-foreground"} ${planned ? "border border-dashed border-[#C6B3A2] bg-card" : top ? "" : "bg-[#F6F2ED]"} ${ds === todayIso ? "ring-[1.5px] ring-[#3A352F] ring-inset" : ""}`}
                style={top && !planned ? (top.photo_url ? undefined : { background: softFor(top.id) }) : undefined}>
                {top?.photo_url && <img src={top.photo_url} alt="" className="absolute inset-0 w-full h-full object-cover" loading="lazy" />}
                {top && !planned && <span className="absolute inset-0 bg-gradient-to-b from-black/30 via-transparent to-black/20" />}
                <span className="relative font-medium" style={top && !planned ? { textShadow: "0 1px 2px rgba(0,0,0,.4)" } : undefined}>{d.getDate()}</span>
                <span className="absolute right-1 bottom-0.5 flex items-center gap-0.5">
                  {shootOn(ds) && <Camera className={`w-2.5 h-2.5 ${top && !planned ? "text-white" : "text-[#8F7E74]"}`} strokeWidth={2} aria-label="Shoot" />}
                  {allPosted && <Check className="w-3 h-3 text-white" strokeWidth={3} aria-label="Posted" />}
                  {!allPosted && here.length > 1 && <span className={`text-[9px] font-medium ${top && !planned ? "text-white" : ""}`}>+{here.length - 1}</span>}
                </span>
              </button>
            );
          })}
        </div>
        {!collapsed && <p className="text-[11px] text-muted-foreground text-center -mt-1 pb-3">Tap a day to see or add its post</p>}
      </div>

      {/* Coming up */}
      <div className="bg-card border border-border rounded-2xl">
        <div className="flex items-center justify-between px-3.5 pt-3 pb-1.5">
          <h3 className="font-heading text-[21px] leading-none text-foreground">Coming up</h3>
          <button type="button" onClick={() => setSheet({ kind: "post", initial: { date: todayIso } })} className="text-[13px] text-[#A7773F]">+ New post</button>
        </div>
        {posts === null ? <p className="px-3.5 pb-3 text-[13px] text-muted-foreground">Loading…</p>
          : upcoming.length ? <div>{upcoming.map((p) => row(p, chip(p)))}</div>
          : <p className="px-3.5 pb-3 text-[13px] text-muted-foreground">Nothing scheduled yet. Tap a day on the calendar or + New post.</p>}
      </div>

      {/* Ideas */}
      <div id="posts-ideas" data-tour="posts-ideas" className="bg-card border border-border rounded-2xl scroll-mt-32">
        <div className="flex items-center justify-between px-3.5 pt-3 pb-1.5">
          <h3 className="font-heading text-[21px] leading-none text-foreground">Ideas{ideas.length ? <span className="font-body text-[12px] text-muted-foreground ml-1.5">{ideas.length}</span> : null}</h3>
          <button type="button" onClick={() => setSheet({ kind: "post", initial: {} })} className="text-[13px] text-[#A7773F]">+ New idea</button>
        </div>
        {ideas.length === 0 && posts !== null && <p className="px-3.5 pb-3 text-[13px] text-muted-foreground">Save ideas here before they have a date.</p>}
        {(allIdeas ? ideas : ideas.slice(0, 3)).map((p) => (
          <div key={p.id} className="flex items-center gap-3 px-3.5 py-2.5 border-t border-border/60 first:border-t-0">
            <button type="button" onClick={() => setSheet({ kind: "post", initial: p })} className="flex-1 min-w-0 flex items-center gap-3 text-left">
              {p.photo_url ? <img src={p.photo_url} alt="" className="w-9 h-9 rounded-[10px] object-cover flex-shrink-0" /> : <IconTile icon={Lightbulb} />}
              <span className="min-w-0">
                <span className="block text-[14px] text-foreground truncate">{p.title}</span>
                <span className="block text-[11.5px] text-muted-foreground truncate">{[(p.platforms || []).map(platformName).join(", "), planLabel(p), p.caption].filter(Boolean)[0] || "No date yet"}</span>
              </span>
            </button>
            <button type="button" onClick={() => setScheduling(p)} className="text-[12px] px-3 py-1.5 rounded-full border border-border text-foreground flex-shrink-0">Schedule</button>
          </div>
        ))}
        {ideas.length > 3 && <button type="button" onClick={() => setAllIdeas((v) => !v)} className="w-full py-2.5 border-t border-border/60 text-[12.5px] text-muted-foreground">{allIdeas ? "Show fewer" : `See all ${ideas.length} ›`}</button>}
      </div>

      <DatePickerSheet open={!!scheduling} value="" min={todayIso} title="Schedule this post" onPick={(d) => schedule(scheduling, d)} onClose={() => setScheduling(null)} />
      {sheet?.kind === "day" && (
        <PostDaySheet date={sheet.date} posts={list} onClose={() => setSheet(null)}
          onEdit={(p) => setSheet({ kind: "post", initial: p, back: sheet.date })}
          onNew={(d) => setSheet({ kind: "post", initial: { date: d }, back: d })}
          onChange={put} />
      )}
      {sheet?.kind === "post" && (
        <PostSheet initial={sheet.initial} allPosts={list} onClose={() => setSheet(sheet.back ? { kind: "day", date: sheet.back } : null)}
          onSaved={(p) => {
            if (p) put(p); else setPosts((xs) => xs.filter((q) => q.id !== sheet.initial?.id));
            setSheet(null);
            if (p?.date) { const d = new Date(`${dayKey(p.date)}T12:00:00`); setMonth(new Date(d.getFullYear(), d.getMonth(), 1)); }
          }} />
      )}
    </div>
  );
}

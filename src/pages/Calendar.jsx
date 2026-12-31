import { useEffect, useMemo, useRef, useState } from "react";
import DateField from "@/components/DateField";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, ChevronLeft, ChevronRight, Plus, Download, X, Lock, Sparkles, AlertCircle, Loader2, Camera, CalendarDays, Trash2, Check, Image as ImageIcon, ExternalLink, Link2, MapPin, Pencil, Repeat, Home as HomeIcon, MessageSquare, Navigation } from "lucide-react";
import { ent } from "@/lib/freshEntities";
import { base44 } from "@/api/base44Client";
import { imagePayload } from "@/components/notes/LinkPlaceImport";
import Avatar from "@/components/social/Avatar";
import PlaceFields from "@/components/calendar/PlaceFields";
import SharePlanSheet from "@/components/social/SharePlanSheet";
import { loadSocial, socialCache, families as fetchFamilies, createFamily, updateFamily, joinFamily, leaveFamily, familyWeek, makePlan, editPlan, cancelPlan, addPlanGuests, removePlanGuest, planText, guestList, searchPeople, planExtras } from "@/lib/social";
import PlanDetails from "@/components/social/PlanDetails";
import { cycleDays } from "@/lib/cycles";
import { useToast } from "@/components/ui/use-toast";
import { iso, fromIso, addDays, weekStart, weekDays, clock, occurrences, parseICS, familyNotes, turning, possessive, birthdayName, looksLikeBirthday } from "@/lib/events";
import { buildDayItems, KIND_COLOR } from "@/lib/calendarItems";
import PostSheet from "@/components/posts/PostSheet";
import PostDaySheet, { PostViewSheet } from "@/components/posts/PostDaySheet";
import PostsView, { IdeasSheet } from "@/components/posts/PostsView";
import SpotlightTour from "@/components/tour/SpotlightTour";

// The place guests see for an event: a saved place carried over, or what's typed.
const eventPlace = (e) => (e.plan_place && (e.plan_place.name === e.place_name || !e.place_name)
  ? e.plan_place
  : { name: e.place_name || e.title, address: e.location || "", place_id: e.place_id || "", ...(e.photo_url ? { photo_url: e.photo_url } : {}), ...(e.place_id && !e.place_is_address ? {} : { custom: true }) });
// Share a text: the iPhone share sheet, or copy it.
async function shareText(text) {
  try { if (navigator.share) { await navigator.share({ text }); return true; } } catch (e) { if (e?.name === "AbortError") return false; }
  try { await navigator.clipboard.writeText(text); window.alert("Copied. Paste it in a text."); return true; } catch { return false; }
}
const visOptions = (groupLabel) => [["family", groupLabel || "My groups"], ["busy", "They see “Busy”"], ["private", "Just me"]];
const toMin = (t) => { const [h, m] = String(t).split(":").map(Number); return h * 60 + (m || 0); };

// Who else is busy when this event would happen (from the groups' calendars).
function conflictsFor(f, groupItems, names, editingId) {
  if (!f.date || !f.time) return [];
  const s = toMin(f.time), e = f.end_time && f.end_time > f.time ? toMin(f.end_time) : s + 60;
  const seen = new Set(); const out = [];
  for (const g of groupItems) {
    if (g.id === editingId || !g.time || !occurrences(g, f.date, f.date).length) continue;
    const gs = toMin(g.time), ge = g.end_time && g.end_time > g.time ? toMin(g.end_time) : gs + 60;
    if (!(gs < e && s < ge)) continue;
    const who = (g.who || [g.owner]).map((id) => names[id]).filter(Boolean);
    const k = `${who.join()}|${g.time}|${g.title}`; if (seen.has(k)) continue; seen.add(k);
    const name = who.length ? who.join(" and ") : "Someone";
    out.push(g.busy ? `${name} ${who.length > 1 ? "are" : "is"} busy ${clock(g.time)}${g.end_time ? `–${clock(g.end_time)}` : ""}` : `${name} ${name === "You" || who.length > 1 ? "have" : "has"} ${g.title} at ${clock(g.time)}`);
  }
  return out;
}
const joinList = (a) => (a.length <= 1 ? a.join("") : `${a.slice(0, -1).join(", ")}, and ${a[a.length - 1]}`);

function useLockScroll() {
  useEffect(() => {
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);
}
function Sheet({ title, onClose, children, footer }) {
  useLockScroll();
  return (
    <div className="fixed inset-0 z-[70] bg-black/30 flex items-end md:items-center justify-center" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full md:max-w-md bg-background rounded-t-3xl md:rounded-3xl max-h-[90dvh] flex flex-col">
        <div className="flex items-center justify-between px-5 pt-4 pb-1">
          <h2 className="font-heading text-[20px] text-foreground">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="w-8 h-8 rounded-full flex items-center justify-center text-muted-foreground hover:bg-secondary"><X className="w-4 h-4" /></button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-3">{children}</div>
        {footer && <div className="px-5 pt-2 border-t border-border" style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 16px)" }}>{footer}</div>}
      </div>
    </div>
  );
}
const field = "w-full bg-card border border-border rounded-xl px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-[#A7773F]";
// iPhone gives date and time boxes a fixed minimum width, which pushed the time
// box off the screen. These let them shrink to fit their column.
const dt = `${field} min-w-0 max-w-full appearance-none [-webkit-appearance:none] text-left [&::-webkit-date-and-time-value]:text-left`;
const fmtDay = (d) => fromIso(d).toLocaleDateString("en-US", { month: "short", day: "numeric" });

// ---- "From a post": paste a link or pick a screenshot, and fill in the event ----
function FromPostBox({ onFilled }) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null); // { text, shot }
  const shotRef = useRef(null);
  const fill = async (r, link) => {
    const e = r.event;
    let address = e.address, placeId = "", placeName = e.place_name;
    const search = async (input) => { try { return (await base44.integrations.Core.SearchPlacesAutocomplete({ input, kind: "place" })).predictions || []; } catch { return []; } };
    // Search suggestions often drop the house number, so the full address comes from the place itself.
    const fullAddress = async (id) => { try { return (await base44.integrations.Core.GetPlaceDetails({ place_id: id })).address || ""; } catch { return ""; } };
    const BIZ = (h) => (h.types || []).some((t) => ["establishment", "point_of_interest", "store", "restaurant", "cafe", "bar"].includes(t));
    const num = (s) => (String(s || "").match(/^\s*(\d+)/) || [])[1];
    // Never trade an address with a house number for one without.
    const better = (cand) => cand && (!num(address) || num(cand) === num(address));
    if (!address && placeName) {
      // The post names the venue but not its address: look it up near home.
      const hit = (await search([placeName, e.city].filter(Boolean).join(" ")))[0];
      if (hit) { placeId = hit.placeId || ""; address = (placeId && await fullAddress(placeId)) || hit.description; }
    } else if (address) {
      // A street address alone ("3518 White Oak Dr"): find the business there,
      // and the full address with the city.
      const hits = await search([placeName, address, e.city].filter(Boolean).join(" "));
      for (const h of hits.filter(BIZ).slice(0, 3)) {
        const full = h.placeId ? await fullAddress(h.placeId) : "";
        if (full && num(full) === num(address)) { if (!placeName) placeName = h.name; address = full; placeId = h.placeId; break; }
      }
      if (!placeId) {
        const hit = (await search([address, e.city].filter(Boolean).join(" ")))[0];
        const full = hit?.placeId ? await fullAddress(hit.placeId) : "";
        const cand = full || hit?.description;
        if (better(cand)) { address = cand; placeId = hit.placeId || ""; }
      }
    }
    onFilled({ title: e.title, date: e.date, time: e.time, end_time: e.end_time, place_name: placeName, location: address || "", place_id: placeId, repeat: e.repeat || "none", link: link || "" }, e.dates || []);
  };
  const go = async (images) => {
    const image = images && images.length ? images : null;
    const link = url.trim();
    if (!image && !/^https?:\/\/\S+\.\S+/i.test(link)) { setMsg({ text: "Paste the full link to the post, starting with https://" }); return; }
    setBusy(true); setMsg(null);
    try {
      const r = await base44.integrations.Core.EventFromPost(image ? { images: image, today: iso(new Date()) } : { url: link, today: iso(new Date()) });
      // A link that couldn't be read is still kept, so you can go back to the post.
      if (r.event) { await fill(r, image ? (/^https?:\/\/\S+\.\S+/i.test(link) ? link : "") : (r.source?.url || link)); setUrl(""); }
      else if (r.reason === "social_blocked") setMsg({ text: "Instagram didn't let Guía read this post. Take screenshots of the video and the caption, and pick those instead.", shot: true });
      else if (r.reason === "no_event") setMsg({ text: image ? `Couldn't find an event with a date in ${image.length > 1 ? "those screenshots" : "that picture"}. Try adding one of the caption.` : "Couldn't find an event with a date in that post. A screenshot of it might work better.", shot: !image });
      else setMsg({ text: "Couldn't read that link. Try a screenshot of the post instead.", shot: true });
    } catch (e) { setMsg({ text: e?.message || "Something went wrong. Try again." }); }
    setBusy(false);
  };
  const pickShots = async (files) => {
    const list = [...(files || [])].slice(0, 4);
    if (!list.length) return;
    setBusy(true);
    try { go(await Promise.all(list.map((x) => imagePayload(x)))); } catch { setBusy(false); setMsg({ text: "Couldn't open those pictures. Try again." }); }
  };
  return (
    <div className="rounded-2xl border border-dashed border-[#CDBFA8] bg-card/60 p-3 mb-3">
      <p className="text-[13.5px] text-foreground flex items-center gap-1.5"><Sparkles className="w-3.5 h-3.5 text-[#A7773F]" /> From a post</p>
      <p className="text-[11.5px] text-muted-foreground mt-0.5 mb-2">Paste a link or pick a screenshot, and Guía fills in the details.</p>
      <div className="flex gap-1.5">
        <input value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === "Enter" && go()} inputMode="url" placeholder="Paste a link" aria-label="Link to the post"
          className="flex-1 min-w-0 bg-card border border-border rounded-full px-3.5 py-2 text-[13px] outline-none focus:border-[#A7773F]" />
        <button type="button" onClick={() => go()} disabled={busy || !url.trim()} className="rounded-full bg-[#3A352F] text-white px-3.5 text-[13px] font-medium disabled:opacity-50 inline-flex items-center gap-1">
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}{busy ? "Reading" : "Read"}
        </button>
      </div>
      <button type="button" onClick={() => shotRef.current?.click()} disabled={busy} className="mt-2 text-[12.5px] text-[#A7773F] inline-flex items-center gap-1"><ImageIcon className="w-3.5 h-3.5" /> Use screenshots instead</button>
      <p className="text-[11px] text-muted-foreground mt-0.5">Pick up to 4, like the video and the caption.</p>
      <input ref={shotRef} type="file" multiple accept="image/*,image/heic,image/heif,.heic,.heif" className="hidden" onChange={(e) => { pickShots(e.target.files); e.target.value = ""; }} />
      {msg && (
        <div className="mt-2 bg-[#FAF1F1] text-[#8F5F65] rounded-xl px-3 py-2 text-[12.5px] leading-snug">
          {msg.text}
          {msg.shot && <button type="button" onClick={() => shotRef.current?.click()} className="block underline mt-1">Choose screenshot</button>}
        </div>
      )}
    </div>
  );
}
const Label = ({ children }) => <p className="text-[10.5px] font-semibold tracking-[0.14em] uppercase text-muted-foreground mt-4 mb-1.5">{children}</p>;
function Chips({ options, value, onChange, multi }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map(([v, l]) => {
        const on = multi ? value.includes(v) : value === v;
        return (
          <button key={v} type="button" onClick={() => onChange(multi ? (on ? value.filter((x) => x !== v) : [...value, v]) : v)}
            className={`px-3 py-1.5 rounded-full text-[12.5px] border ${on ? "bg-[#3A352F] text-[#FAF9F6] border-[#3A352F]" : "bg-card border-border text-muted-foreground"}`}>{l}</button>
        );
      })}
    </div>
  );
}

// ---- Add or edit an event ----
function EventSheet({ initial, people, defaultVis, groupLabel, groupItems = [], names = {}, onClose, onSaved, onType, friends = [], plan = null, sentPeople = [] }) {
  const editing = !!initial?.id;
  // Who's coming: friends on Guía (by id) and people not on Guía (by name).
  // Anyone added turns the event into a plan they can answer.
  const wasGuests = useMemo(() => (plan?.guests || []).map((g) => g.id), [plan]);
  const [guests, setGuests] = useState(wasGuests);
  const [outNames, setOutNames] = useState([]);
  const [outDraft, setOutDraft] = useState("");
  const [toText, setToText] = useState(null); // a saved plan waiting to be texted (needs its own tap on iPhone)
  // People on Guía found by name who aren't friends yet: they get the invite too.
  const [invitees, setInvitees] = useState([]);
  const [found, setFound] = useState([]);
  useEffect(() => {
    const term = outDraft.trim();
    if (term.length < 2) { setFound([]); return; }
    const t = setTimeout(() => searchPeople(term).then((r) => setFound((r.results || []).filter((p) => !wasGuests.includes(p.id)))).catch(() => setFound([])), 300);
    return () => clearTimeout(t);
  }, [outDraft]); // eslint-disable-line react-hooks/exhaustive-deps
  const pickFound = (p) => {
    if (friends.some((fr) => fr.id === p.id)) setGuests((x) => (x.includes(p.id) ? x : [...x, p.id]));
    else setInvitees((x) => (x.some((y) => y.id === p.id) ? x : [...x, p]));
    setOutDraft(""); setFound([]);
  };
  const addOut = () => { const n = outDraft.trim().replace(/\s+/g, " ").slice(0, 40); if (n && !outNames.some((x) => x.toLowerCase() === n.toLowerCase()) && !(plan?.outside || []).some((o) => String(o.name || o).toLowerCase() === n.toLowerCase())) setOutNames((x) => [...x, n]); setOutDraft(""); };
  const newGuests = guests.filter((id) => !wasGuests.includes(id));
  const pending = sentPeople.filter((pp) => !wasGuests.includes(pp.id) && !friends.some((fr) => fr.id === pp.id));
  const invites = newGuests.length + invitees.length + outNames.length + (outDraft.trim() && found.length <= 1 ? 1 : 0);
  const withGuests = !!plan || guests.length > 0 || outNames.length > 0 || invitees.length > 0 || (!!outDraft.trim() && found.length === 1);
  const [f, setF] = useState(() => ({ title: "", date: iso(new Date()), time: "", end_time: "", location: "", place_name: "", place_id: "", repeat: "none", who: [], visibility: defaultVis, ...initial }));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [filled, setFilled] = useState(null); // { before, dates } after "From a post"
  const [linkOpen, setLinkOpen] = useState(false);
  // The event's photo, shown on its card (and to guests): your own, or the place's.
  const photoRef = useRef(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const upPhoto = async (ev) => {
    const file = ev.target.files?.[0]; ev.target.value = "";
    if (!file) return;
    setPhotoBusy(true); setErr("");
    try { const { file_url } = await base44.integrations.Core.UploadFile({ file }); setF((x) => ({ ...x, photo_url: file_url, photo_own: true, photo_off: false })); }
    catch { setErr("Couldn't add that photo. Try another."); }
    finally { setPhotoBusy(false); }
  };
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const isBday = f.kind === "birthday";
  const onFilled = (p, dates) => { setFilled({ before: f, dates }); setF((x) => ({ ...x, ...p })); };
  // A post listing several dates a week apart is probably a weekly thing.
  const moreDates = (filled?.dates || []).filter((d) => d !== f.date);
  const weeklyHint = f.repeat === "none" && moreDates.length > 0 && (filled?.dates || []).every((d, i, a) => i === 0 || Math.round((fromIso(d) - fromIso(a[i - 1])) / 864e5) === 7);
  const clashes = isBday ? [] : conflictsFor(f, groupItems, names, initial?.id);
  const save = async () => {
    if (!f.title.trim() || !f.date) return;
    setBusy(true); setErr("");
    if (isBday) {
      const by = Number(f.born_year);
      const rec = { kind: "birthday", title: birthdayName(f.title.trim()), date: f.date, time: "", end_time: "", repeat: "yearly", every: 1, born_year: by > 1900 && by <= new Date().getFullYear() ? by : null, remind: f.remind || "day", remind_set: !!f.remind_set, visibility: f.visibility, who: f.who || [], location: "", place_name: "" };
      try { if (editing) await ent.CalEvent.update(initial.id, rec); else await ent.CalEvent.create(rec); onSaved(); }
      catch { setErr("Couldn't save. Check your connection and try again."); setBusy(false); }
      return;
    }
    const rec = { kind: "", title: f.title.trim(), date: f.date, time: f.time || "", end_time: f.end_time || "", location: f.location || "", place_name: (f.place_name || "").trim(), place_id: f.place_id || "", repeat: withGuests ? "none" : f.repeat, who: f.who, visibility: f.visibility, until: f.until || "", skip: f.skip || [], notes: (f.notes || "").trim(), link: f.link || (/^https?:\/\/\S+\.\S+/i.test((f.linkDraft || "").trim()) ? f.linkDraft.trim() : ""), plan_id: f.plan_id || "", photo_url: f.photo_url || "", photo_own: !!f.photo_own, photo_off: !!f.photo_off, place_is_address: !!f.place_is_address };
    try {
      // A place picked from search gets its photo, for the card on the calendar.
      if (rec.place_id && !rec.place_is_address && !rec.photo_url && !rec.photo_off) {
        try { const ph = await base44.integrations.Core.GetPlacePhoto({ name: rec.place_name, city: (rec.location || "").split(",").slice(-3, -2)[0]?.trim() || "" }); if (ph?.url) rec.photo_url = ph.url; } catch { /* a photo is a nice-to-have */ }
      }
      let saved = null;
      const outs = [...outNames, ...(outDraft.trim() && !found.length && !outNames.includes(outDraft.trim()) ? [outDraft.trim().slice(0, 40)] : [])];
      // A name typed with exactly one person found on Guía: invite them.
      const solo = outDraft.trim() && found.length === 1 ? found[0] : null;
      const inv = [...invitees.map((p) => p.id), ...(solo && !friends.some((fr) => fr.id === solo.id) ? [solo.id] : [])];
      if (solo && friends.some((fr) => fr.id === solo.id) && !guests.includes(solo.id)) { guests.push(solo.id); newGuests.push(solo.id); }
      if (withGuests) {
        // The place guests see: a saved place carried over, or what's typed here.
        const place = eventPlace({ ...rec, plan_place: f.plan_place });
        const pf = { title: rec.title, date: rec.date, time: rec.time || null, note: rec.notes };
        if (plan) {
          await editPlan(plan.id, { ...pf, place });
          if (newGuests.length || outs.length || inv.length) saved = (await addPlanGuests(plan.id, newGuests, outs, inv)).plan;
          for (const id of wasGuests.filter((x) => !guests.includes(x))) await removePlanGuest(plan.id, id);
        } else if (guests.length || outs.length || inv.length) {
          saved = (await makePlan({ ...pf, place, guests, invite: inv, outside: outs })).plan;
          rec.plan_id = saved?.id || "";
        }
      }
      if (editing) await ent.CalEvent.update(initial.id, rec); else await ent.CalEvent.create(rec);
      if (outs.length && saved) { setToText(saved); setBusy(false); return; }
      onSaved();
    } catch { setErr("Couldn't save. Check your connection and try again."); setBusy(false); }
  };
  const remove = async () => {
    if (!window.confirm(plan?.mine ? "Delete this event and cancel the plan for everyone?" : f.repeat !== "none" ? "Delete this event and all its repeats?" : "Delete this event?")) return;
    setBusy(true);
    try { if (plan?.mine) await cancelPlan(plan.id).catch(() => {}); await ent.CalEvent.delete(initial.id); onSaved(); } catch { setErr("Couldn't delete. Try again."); setBusy(false); }
  };
  return (
    <Sheet title={editing ? "Edit event" : "New event"} onClose={onClose}
      footer={(
        <div className="flex gap-2">
          {editing && <button onClick={remove} disabled={busy} aria-label="Delete event" className="w-11 h-11 rounded-full border border-border flex items-center justify-center text-muted-foreground"><Trash2 className="w-4 h-4" /></button>}
          {toText ? (
            <button onClick={async () => { const text = planText(toText); try { if (navigator.share) { await navigator.share({ text }); onSaved(); return; } } catch (e) { if (e?.name === "AbortError") return; } try { await navigator.clipboard.writeText(text); window.alert("Copied. Paste it in a text."); onSaved(); } catch { setErr("Couldn't open sharing on this device."); } }}
              className="flex-1 bg-[#3A352F] text-[#FAF9F6] py-3 rounded-full text-sm font-medium inline-flex items-center justify-center gap-2"><MessageSquare className="w-4 h-4" />Text the plan</button>
          ) : (
          <button onClick={save} disabled={busy || !f.title.trim()} className="flex-1 bg-[#3A352F] text-[#FAF9F6] py-3 rounded-full text-sm font-medium disabled:opacity-50">{busy ? "Saving…" : isBday ? "Save birthday" : invites ? `Save and invite ${invites}` : clashes.length ? "Save anyway" : "Save event"}</button>
          )}
        </div>
      )}>
      {toText && <div className="flex items-center gap-2 bg-[#EEF0E4] text-[#566033] rounded-xl px-3 py-2 mb-3 text-[12.5px]"><Check className="w-3.5 h-3.5 flex-shrink-0" /><span className="flex-1">Saved. Now text it to {outNames.length ? (outNames.length <= 2 ? outNames.join(" and ") : "everyone not on Guía") : "them"} so they can answer.</span><button type="button" onClick={onSaved} className="underline">Done</button></div>}
      <div className="grid grid-cols-5 gap-1.5 mb-3">
        {[["", "Event", "📅"], ["birthday", "Birthday", "🎂"], ...(editing ? [] : [["trip", "Trip", "✈️"], ["dinner", "Dinner", "🍽️"], ["party", "Party", "🎉"]])].map(([k, l, e]) => {
          const on = (f.kind || "") === k;
          return (
            <button key={l} type="button" onClick={() => (["trip", "dinner", "party"].includes(k) ? onType?.(k, f.date) : setF((x) => ({ ...x, kind: k, ...(k === "birthday" ? { title: birthdayName(x.title), remind: x.remind || "day" } : {}) })))}
              className={`rounded-xl py-2 flex flex-col items-center gap-0.5 text-[11px] border ${on ? "bg-[#3A352F] text-[#FAF9F6] border-[#3A352F]" : "bg-card border-border text-muted-foreground"}`}>
              <span className="text-[17px] leading-none" aria-hidden="true">{e}</span>{l}
            </button>
          );
        })}
      </div>
      {isBday ? (
        <>
          <input value={f.title} onChange={set("title")} placeholder="Whose birthday? Their name" className={field} autoFocus={!editing} />
          <div className="grid grid-cols-2 gap-2 mt-2">
            <DateField value={f.date} onChange={set("date")} className={dt} aria-label="Birthday" />
            <input value={f.born_year || ""} onChange={(e) => setF((x) => ({ ...x, born_year: e.target.value.replace(/\D/g, "").slice(0, 4) }))} inputMode="numeric" placeholder="Year born (optional)" className={field} aria-label="Year born" />
          </div>
          <p className="text-[11.5px] text-muted-foreground mt-1.5">Add the year to see how old they're turning.</p>
          <Label>Remind me</Label>
          <Chips options={[["day", "Day of"], ["week", "1 week before"], ["both", "Both"]]} value={f.remind_set ? (f.remind || "day") : "day"} onChange={(v) => setF((x) => ({ ...x, remind: v, remind_set: true }))} />
          <Label>Who can see it</Label>
          <Chips options={visOptions(groupLabel).filter(([v]) => v !== "busy")} value={f.visibility === "busy" ? "family" : f.visibility} onChange={(v) => setF((x) => ({ ...x, visibility: v }))} />
          {err && <p className="text-[12.5px] text-[#8F5F65] mt-2">{err}</p>}
        </>
      ) : (<>
      {!editing && !filled && <FromPostBox onFilled={onFilled} />}
      {filled && (
        <div className="flex items-center gap-2 bg-[#EEF0E4] text-[#566033] rounded-xl px-3 py-2 mb-3 text-[12.5px]">
          <Check className="w-3.5 h-3.5 flex-shrink-0" /><span className="flex-1">Filled from the post. Check it over.</span>
          <button type="button" onClick={() => { setF(filled.before); setFilled(null); }} className="underline">Undo</button>
        </div>
      )}
      <input value={f.title} onChange={set("title")} placeholder="What's happening?" className={field} autoFocus={!editing && !!filled} />
      <div className="grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] gap-2 mt-2">
        <DateField value={f.date} onChange={set("date")} className={dt} aria-label="Date" />
        <input type="time" value={f.time} onChange={set("time")} className={dt} aria-label="Start time" />
      </div>
      {moreDates.length > 0 && (
        <p className="text-[11.5px] text-muted-foreground mt-1.5">
          The post also lists {moreDates.slice(0, 3).map(fmtDay).join(", ")}{moreDates.length > 3 ? " and more" : ""}.
          {weeklyHint && <> <button type="button" onClick={() => setF((x) => ({ ...x, repeat: "weekly" }))} className="text-[#A7773F] font-medium">Repeat weekly</button></>}
        </p>
      )}
      {clashes.length > 0 && (
        <div className="flex gap-2 bg-[#F8EDE9] text-[#8F4F45] rounded-xl px-3 py-2.5 mt-2 text-[12.5px] leading-snug">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-px" /><span><b className="font-medium">Heads up:</b> {joinList(clashes)}.</span>
        </div>
      )}
      {f.time && <div className="grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] gap-2 mt-2"><span className="text-[12px] text-muted-foreground self-center pl-1">Ends (optional)</span><input type="time" value={f.end_time} onChange={set("end_time")} className={dt} aria-label="End time" /></div>}
      <PlaceFields placeName={f.place_name || ""} address={f.location || ""} onChange={(p) => setF((x) => ({ ...x, ...p, ...(p.place_id !== undefined && p.place_id !== x.place_id && !x.photo_own ? { photo_url: "", photo_off: false } : {}) }))} />
      {(f.place_name || f.location) && (
        <div className="flex items-center gap-2 mt-2">
          {f.photo_url && <img src={f.photo_url} alt="" className="w-11 h-11 rounded-lg object-cover flex-shrink-0" />}
          <button type="button" disabled={photoBusy} onClick={() => photoRef.current?.click()} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-[12px] text-foreground disabled:opacity-60">
            {photoBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}{f.photo_url ? "Change photo" : "Add photo"}
          </button>
          {f.photo_url && <button type="button" onClick={() => setF((x) => ({ ...x, photo_url: "", photo_own: false, photo_off: true }))} className="text-[12px] text-muted-foreground px-1">Remove</button>}
          <input ref={photoRef} type="file" accept="image/*,image/heic,image/heif,.heic,.heif" className="hidden" onChange={upPhoto} />
        </div>
      )}
      {!f.link && (filled || linkOpen) && (linkOpen ? (
        <div className="flex items-center gap-2 mt-2">
          <input value={f.linkDraft || ""} onChange={(e) => setF((x) => ({ ...x, linkDraft: e.target.value }))} inputMode="url" autoFocus placeholder="Paste a link to the post or page" aria-label="Link"
            onKeyDown={(e) => { if (e.key === "Enter") { const v = (f.linkDraft || "").trim(); if (/^https?:\/\/\S+\.\S+/i.test(v)) { setF((x) => ({ ...x, link: v, linkDraft: "" })); setLinkOpen(false); } } }}
            className={`${field} flex-1`} />
          <button type="button" onClick={() => { const v = (f.linkDraft || "").trim(); if (/^https?:\/\/\S+\.\S+/i.test(v)) { setF((x) => ({ ...x, link: v, linkDraft: "" })); setLinkOpen(false); } else setLinkOpen(false); }}
            className="px-3.5 py-2.5 rounded-xl bg-[#3A352F] text-white text-[13px] font-medium">Add</button>
        </div>
      ) : (
        <button type="button" onClick={() => setLinkOpen(true)} className="mt-2 inline-flex items-center gap-1.5 text-[12.5px] text-[#A7773F]"><Link2 className="w-3.5 h-3.5" /> Add a link to the post</button>
      ))}
      {f.link && (
        <div className="flex items-center gap-2 bg-card border border-border rounded-xl px-3 py-2 mt-2 text-[12.5px]">
          <Link2 className="w-3.5 h-3.5 text-[#A8907F] flex-shrink-0" />
          <a href={f.link} target="_blank" rel="noopener noreferrer" className="flex-1 min-w-0 truncate text-muted-foreground">{/instagram\.com/i.test(f.link) ? "Saved Instagram post" : /tiktok\.com/i.test(f.link) ? "Saved TikTok" : "Saved link"}</a>
          <ExternalLink className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
          <button type="button" onClick={() => setF((x) => ({ ...x, link: "" }))} aria-label="Remove link" className="text-muted-foreground"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}
      <textarea value={f.notes || ""} onChange={set("notes")} rows={2} placeholder="Notes (optional), like what to bring or who's going"
        className={`${field} mt-2 resize-none leading-snug`} aria-label="Notes" />
      <Label>Who's coming</Label>
      {(friends.length > 0 || pending.length > 0) && (
        <div className="flex flex-wrap gap-1.5">
          {friends.map((fr) => {
            const on = guests.includes(fr.id);
            return (
              <button key={fr.id} type="button" onClick={() => setGuests((x) => (on ? x.filter((y) => y !== fr.id) : [...x, fr.id]))}
                className={`inline-flex items-center gap-1.5 pl-1 pr-3 py-1 rounded-full text-[12.5px] border ${on ? "bg-[#3A352F] text-[#FAF9F6] border-[#3A352F]" : "bg-card border-border text-foreground"}`}>
                <Avatar person={fr} size={22} />{fr.first || fr.name}{on && <Check className="w-3 h-3" />}
              </button>
            );
          })}
          {/* People you've sent a friend request to: invite them too; "I'm in" makes you friends. */}
          {pending.filter((pp) => !invitees.some((y) => y.id === pp.id)).map((pp) => (
            <button key={pp.id} type="button" onClick={() => setInvitees((x) => [...x, pp])}
              className="inline-flex items-center gap-1.5 pl-1 pr-3 py-1 rounded-full text-[12.5px] border border-dashed border-border bg-card text-foreground">
              <Avatar person={pp} size={22} />{pp.first || pp.name}<span className="text-[11px] text-muted-foreground">· request sent</span>
            </button>
          ))}
        </div>
      )}
      {(plan?.outside || []).filter((o) => typeof o !== "string").length > 0 && <p className="text-[12px] text-muted-foreground mt-1.5">Also invited: {(plan.outside || []).filter((o) => typeof o !== "string").map((o) => o.name).join(", ")}</p>}
      {outNames.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-1.5">
          {outNames.map((n) => <span key={n} className="inline-flex items-center gap-1 pl-3 pr-1.5 py-1 rounded-full text-[12.5px] bg-[#EFE8DC] text-[#5A4630]">{n}<button type="button" onClick={() => setOutNames((x) => x.filter((y) => y !== n))} aria-label={`Remove ${n}`} className="p-0.5"><X className="w-3 h-3" /></button></span>)}
        </div>
      )}
      {invitees.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-1.5">
          {invitees.map((p) => <span key={p.id} className="inline-flex items-center gap-1.5 pl-1 pr-1.5 py-1 rounded-full text-[12.5px] bg-[#3A352F] text-[#FAF9F6]"><Avatar person={p} size={22} />{p.first || p.name}<button type="button" onClick={() => setInvitees((x) => x.filter((y) => y.id !== p.id))} aria-label={`Remove ${p.first || p.name}`} className="p-0.5"><X className="w-3 h-3" /></button></span>)}
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); addOut(); }} className="flex items-center gap-2 mt-1.5">
        <input value={outDraft} onChange={(e) => setOutDraft(e.target.value)} maxLength={40} placeholder="Find someone, or a name not on Guía" aria-label="Find someone on Guía, or add a name" className={`${field} flex-1`} />
        <button type="submit" className={`px-3.5 py-2.5 rounded-xl text-[13px] font-medium ${outDraft.trim() ? "bg-[#3A352F] text-white" : "bg-secondary text-muted-foreground"}`}>Add</button>
      </form>
      {found.length > 0 && (
        <div className="bg-card border border-border rounded-xl mt-1.5 divide-y divide-border/60">
          {found.slice(0, 5).map((p) => {
            const isFriend = friends.some((fr) => fr.id === p.id);
            const picked = guests.includes(p.id) || invitees.some((y) => y.id === p.id);
            return (
              <button key={p.id} type="button" onClick={() => pickFound(p)} disabled={picked} className="w-full flex items-center gap-2.5 px-3 py-2 text-left">
                <Avatar person={p} size={26} />
                <span className="flex-1 min-w-0"><span className="block text-[13px] truncate">{p.name}</span><span className="block text-[11.5px] text-muted-foreground">{isFriend ? "Friend" : p.status === "sent" ? "On Guía · request pending" : "On Guía"}</span></span>
                <span className="text-[12.5px] text-[#8A5F27]">{picked ? "Added" : "Invite"}</span>
              </button>
            );
          })}
          <p className="px-3 py-2 text-[11.5px] text-muted-foreground">Not them? Tap Add to invite “{outDraft.trim()}” by name.</p>
        </div>
      )}
      {invitees.length > 0 && <p className="text-[11.5px] text-muted-foreground mt-1.5">Saying "I'm in" also makes you friends.</p>}
      <p className="text-[11.5px] text-muted-foreground mt-1.5">{withGuests ? "They'll get an invite to answer. People not on Guía get a text with a link." : "Add people and they can answer I'm in or Can't make it."}</p>
      {!withGuests && <>
      <Label>Repeats</Label>
      <Chips options={[["none", "Never"], ["weekly", "Weekly"], ["monthly", "Monthly"], ["yearly", "Yearly"]]} value={f.repeat} onChange={(v) => setF((x) => ({ ...x, repeat: v }))} />
      </>}
      {people.length > 1 && (
        <>
          <Label>Who's going</Label>
          <Chips multi options={people.map((p) => [p.id, p.isMe ? "You" : p.first])} value={f.who} onChange={(v) => setF((x) => ({ ...x, who: v }))} />
        </>
      )}
      {!withGuests && <>
      <Label>Who can see it</Label>
      <Chips options={visOptions(groupLabel)} value={f.visibility} onChange={(v) => setF((x) => ({ ...x, visibility: v }))} />
      {f.visibility === "family" && !groupLabel && <p className="text-[11.5px] text-muted-foreground mt-1.5">Everyone in your groups sees it.</p>}
      </>}
      {err && <p className="text-[12.5px] text-[#8F5F65] mt-2">{err}</p>}
      </>)}
    </Sheet>
  );
}

// ---- One-time import: a calendar file, or a screenshot ----
function ImportSheet({ hasFamily, groupLabel, onClose, onDone }) {
  const [found, setFound] = useState(null);
  const [off, setOff] = useState(new Set());
  const [vis, setVis] = useState(hasFamily ? "busy" : "private");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [help, setHelp] = useState(false);
  const fileRef = useRef(null), shotRef = useRef(null);

  const fromFile = async (file) => {
    if (!file) return;
    setErr("");
    let text = "";
    try {
      if (/\.zip$/i.test(file.name)) { setErr("Unzip the download first, then pick the .ics file inside."); return; }
      text = await file.text();
    } catch { setErr("Couldn't open that file."); return; }
    if (!text.includes("BEGIN:VCALENDAR")) { setErr("That doesn't look like a calendar file (.ics)."); return; }
    const r = parseICS(text);
    if (!r.events.length) {
      const fmt = (d) => fromIso(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
      setErr(!r.seen ? "That calendar file is empty. In Calendar on your Mac, select the calendar that has your events before exporting." : `The file has ${r.seen} ${r.seen === 1 ? "event" : "events"}, but none in the next 3 months${r.latest ? ` (the latest is ${fmt(r.latest)})` : ""}. If you have more than one calendar, export the one with your upcoming events.`);
      return;
    }
    setFound(r.events); setOff(new Set());
  };
  const fromShot = async (files) => {
    const list = [...(files || [])].slice(0, 4);
    if (!list.length) return;
    setBusy(true); setErr("");
    try {
      const all = [];
      for (const f of list) {
        const r = await base44.integrations.Core.EventsFromImage({ image: await imagePayload(f), today: iso(new Date()) });
        all.push(...(r.events || []));
      }
      const seen = new Set();
      const uniq = all.filter((e) => { const k = `${e.title}|${e.date}|${e.time}`; if (seen.has(k)) return false; seen.add(k); return true; })
        .map((e) => ({ ...e, repeat: "none" })).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
      if (!uniq.length) setErr("Couldn't find events in that picture. Try a clearer screenshot of a week or day view.");
      else { setFound(uniq); setOff(new Set()); }
    } catch (e) { setErr(e.message || "Couldn't read that picture."); }
    setBusy(false);
  };
  const add = async () => {
    const pick = found.filter((_, i) => !off.has(i));
    setBusy(true);
    try {
      for (const e of pick) await ent.CalEvent.create({ ...(e.kind === "birthday" ? { kind: "birthday", born_year: e.born_year || null, remind: "day" } : {}), title: e.title, date: e.date, time: e.time || "", end_time: e.end_time || "", location: e.location || "", repeat: e.repeat || "none", every: e.every || 1, until: e.until || "", skip: e.skip || [], who: [], visibility: vis, imported: true });
      onDone(pick.length);
    } catch { setErr("Some events couldn't be added. Try again."); setBusy(false); }
  };

  if (found) {
    const n = found.length - off.size;
    return (
      <Sheet title={`Found ${found.length} ${found.length === 1 ? "event" : "events"}`} onClose={onClose}
        footer={<button onClick={add} disabled={busy || !n} className="w-full bg-[#3A352F] text-[#FAF9F6] py-3 rounded-full text-sm font-medium disabled:opacity-50">{busy ? "Adding…" : `Add ${n} ${n === 1 ? "event" : "events"}`}</button>}>
        <p className="text-[12.5px] text-muted-foreground">Coming up in the next 3 months. Untick anything you don't need.</p>
        <ul className="mt-2">
          {found.map((e, i) => {
            const on = !off.has(i);
            return (
              <li key={i}>
                <button type="button" onClick={() => setOff((s) => { const x = new Set(s); if (x.has(i)) x.delete(i); else x.add(i); return x; })} className="w-full flex items-center gap-3 py-2 border-t border-border/60 text-left">
                  <span className={`w-5 h-5 rounded-md border flex items-center justify-center flex-shrink-0 ${on ? "bg-[#8F7E74] border-[#8F7E74] text-white" : "border-[#C9BBA8]"}`}>{on && <Check className="w-3 h-3" strokeWidth={3} />}</span>
                  <span className="flex-1 min-w-0">
                    <span className={`block text-[13.5px] truncate ${on ? "text-foreground" : "text-muted-foreground"}`}>{e.kind === "birthday" ? `🎂 ${possessive(e.title)} birthday` : e.title}</span>
                    <span className="block text-[11.5px] text-muted-foreground">{fromIso(e.date).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}{e.time ? ` · ${clock(e.time)}` : ""}{e.repeat && e.repeat !== "none" ? ` · repeats ${e.every > 1 ? `every ${e.every} ${({ daily: "days", weekly: "weeks", monthly: "months", yearly: "years" })[e.repeat]}` : e.repeat}` : ""}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <Label>New events are seen by</Label>
        <Chips options={visOptions(groupLabel)} value={vis} onChange={setVis} />
        {err && <p className="text-[12.5px] text-[#8F5F65] mt-2">{err}</p>}
      </Sheet>
    );
  }

  const opt = (Icon, title, sub, onClick) => (
    <button type="button" onClick={onClick} disabled={busy} className="w-full flex items-center gap-3 bg-card border border-border rounded-2xl px-3.5 py-3 text-left disabled:opacity-60 mt-2">
      <span className="w-9 h-9 rounded-xl bg-[#F3E7D8] text-[#A7773F] flex items-center justify-center flex-shrink-0"><Icon className="w-[18px] h-[18px]" strokeWidth={1.6} /></span>
      <span className="min-w-0"><span className="block text-[14px] text-foreground">{title}</span><span className="block text-[12px] text-muted-foreground">{sub}</span></span>
    </button>
  );
  return (
    <Sheet title="Bring in your schedule" onClose={onClose}>
      <p className="text-[12.5px] text-muted-foreground">Guía adds what's coming up, once. It doesn't stay connected, so after this you plan here.</p>
      {opt(CalendarDays, "Calendar file", "From Google, Apple or Outlook (.ics)", () => fileRef.current?.click())}
      <button type="button" onClick={() => setHelp((v) => !v)} className="text-[12px] text-[#A7773F] mt-1.5 ml-1">How do I get the file?</button>
      {help && (
        <div className="bg-card border border-border rounded-2xl p-3.5 mt-1.5 text-[12.5px] text-foreground space-y-2">
          <p><b className="font-medium">Google Calendar</b> (on a computer): open calendar.google.com → the gear → Settings → Import &amp; export → Export. Unzip the download and pick the .ics file here.</p>
          <p><b className="font-medium">Apple Calendar</b> (on a Mac): select the calendar → File → Export → Export.</p>
          <p><b className="font-medium">Outlook</b>: Calendar → Share → Publish, or save the calendar as an .ics file.</p>
          <p className="text-muted-foreground">On your phone? A screenshot is easier.</p>
        </div>
      )}
      {opt(Camera, "Screenshot of your calendar", "A week or day view works best · uses 1 AI use each", () => shotRef.current?.click())}
      {busy && <p className="text-[12.5px] text-muted-foreground mt-3 inline-flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" />Reading your calendar…</p>}
      {err && <p className="text-[12.5px] text-[#8F5F65] mt-3">{err}</p>}
      <input ref={fileRef} type="file" accept=".ics,text/calendar" className="hidden" onChange={(e) => { fromFile(e.target.files?.[0]); e.target.value = ""; }} />
      <input ref={shotRef} type="file" accept="image/*,image/heic,image/heif,.heic,.heif" multiple className="hidden" onChange={(e) => { fromShot(e.target.files); e.target.value = ""; }} />
    </Sheet>
  );
}

// ---- Create or manage a family group ----
function FamilySheet({ fam, onClose, onDone }) {
  const owner = !fam || fam.isOwner;
  const [name, setName] = useState(fam?.name || "");
  const [s, setS] = useState(socialCache());
  const [picked, setPicked] = useState([]);
  const [extra, setExtra] = useState([]);
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => { loadSocial(true).then(setS).catch(() => {}); }, []);
  const members = fam?.members || [];
  const friends = (s?.friends || []).filter((f) => !members.some((m) => m.id === f.id));
  const addName = () => { const n = newName.trim(); if (n) { setExtra((x) => [...x, n]); setNewName(""); } };
  const people = () => [...picked.map((id) => ({ id, account: true })), ...[...extra, ...(newName.trim() ? [newName.trim()] : [])].map((n) => ({ name: n, account: false }))];

  const save = async () => {
    setBusy(true); setErr("");
    try {
      const r = fam ? await updateFamily(fam.id, { name: name.trim() || fam.name, add: people() }) : await createFamily(name.trim() || "My group", people());
      onDone(r);
    } catch (e) { setErr(e.message || "Couldn't save. Try again."); setBusy(false); }
  };
  const remove = async (m) => {
    if (!window.confirm(`Remove ${m.first || m.name} from ${fam.name}?`)) return;
    setBusy(true);
    try { onDone(await updateFamily(fam.id, { remove: [m.id] }), true); } catch { setErr("Couldn't remove them."); }
    setBusy(false);
  };
  const leave = async () => {
    if (!window.confirm(fam.isOwner ? `Delete ${fam.name}? Everyone's events stay in their own calendars.` : `Leave ${fam.name}?`)) return;
    setBusy(true);
    try { await leaveFamily(fam.id); onDone(null); } catch { setErr("Couldn't do that. Try again."); setBusy(false); }
  };
  const canSave = !fam ? true : picked.length || extra.length || newName.trim() || (name.trim() && name.trim() !== fam.name);

  return (
    <Sheet title={fam ? fam.name : "Start a group"} onClose={onClose}
      footer={owner && canSave ? <button onClick={save} disabled={busy} className="w-full bg-[#3A352F] text-[#FAF9F6] py-3 rounded-full text-sm font-medium disabled:opacity-50">{busy ? "Saving…" : fam ? "Save" : "Create group"}</button> : null}>
      {!fam && <p className="text-[12.5px] text-muted-foreground">See everyone's week in one place: family, roommates, a book club. Each person decides which of their events the group sees.</p>}
      {owner && <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name it: family, roommates, book club…" className={`${field} mt-3`} />}
      {fam && (
        <>
          <Label>People</Label>
          {members.map((m) => (
            <div key={m.id} className="flex items-center gap-3 py-2 border-t border-border/60">
              <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: m.color }} />
              <span className="flex-1 text-[14px] text-foreground">{m.id === s?.me?.id ? "You" : m.name}</span>
              <span className="text-[11.5px] text-muted-foreground">{m.id === fam.owner ? "Admin" : !m.account ? "No account" : m.status === "invited" ? "Invited" : "Guía friend"}</span>
              {fam.isOwner && m.id !== fam.owner && <button onClick={() => remove(m)} disabled={busy} aria-label={`Remove ${m.first}`} className="w-7 h-7 rounded-full flex items-center justify-center text-muted-foreground hover:bg-secondary"><X className="w-3.5 h-3.5" /></button>}
            </div>
          ))}
        </>
      )}
      {owner && (
        <>
          <Label>{fam ? "Add Guía friends" : "Guía friends"}</Label>
          {!s && <p className="text-[13px] text-muted-foreground inline-flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" />Loading friends…</p>}
          {s && !friends.length && <p className="text-[12.5px] text-muted-foreground">{(s.friends || []).length ? "All your Guía friends are in this group." : <>No Guía friends yet. <Link to="/settings#friends" className="text-[#A7773F]">Find friends</Link></>}</p>}
          {friends.map((f) => {
            const on = picked.includes(f.id);
            return (
              <button key={f.id} type="button" onClick={() => setPicked((p) => (on ? p.filter((x) => x !== f.id) : [...p, f.id]))} className="w-full flex items-center gap-3 py-2 border-t border-border/60 text-left">
                <Avatar person={f} size={28} /><span className="flex-1 text-[14px] text-foreground">{f.name}</span>
                <span className={`w-5 h-5 rounded-full border flex items-center justify-center ${on ? "bg-[#8F7E74] border-[#8F7E74] text-white" : "border-[#C9BBA8]"}`}>{on && <Check className="w-3 h-3" strokeWidth={3} />}</span>
              </button>
            );
          })}
          <Label>Someone without Guía</Label>
          <p className="text-[12px] text-muted-foreground mb-2">Like a child. You add their events for them.</p>
          {extra.map((n, i) => <div key={i} className="flex items-center justify-between py-1.5 text-[14px] text-foreground">{n}<button onClick={() => setExtra((x) => x.filter((_, j) => j !== i))} aria-label={`Remove ${n}`} className="text-muted-foreground"><X className="w-3.5 h-3.5" /></button></div>)}
          <div className="flex gap-2">
            <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Their name" className={field} />
            <button type="button" onClick={addName} disabled={!newName.trim()} className="px-4 rounded-xl border border-border text-sm text-foreground disabled:opacity-40">Add</button>
          </div>
        </>
      )}
      {err && <p className="text-[12.5px] text-[#8F5F65] mt-2">{err}</p>}
      {fam && <button onClick={leave} disabled={busy} className="w-full mt-5 border border-border py-2.5 rounded-full text-[13.5px] text-[#8F5F65]">{fam.isOwner ? "Delete group" : "Leave group"}</button>}
    </Sheet>
  );
}

// ---- Dinner: pick a place (saved or searched), then plan it with friends ----
function DinnerPickSheet({ onClose, onPick }) {
  const [q, setQ] = useState("");
  const [saved, setSaved] = useState([]);
  const [hits, setHits] = useState([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => { ent.SavedPlace.list("-updated_date").then((p) => setSaved(p || [])).catch(() => {}); }, []);
  useEffect(() => {
    if (q.trim().length < 2) { setHits([]); return undefined; }
    const t = setTimeout(async () => {
      setBusy(true);
      try { const { predictions } = await base44.integrations.Core.SearchPlacesAutocomplete({ input: q, kind: "place" }); setHits((predictions || []).slice(0, 5)); } catch { setHits([]); }
      setBusy(false);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);
  const mine = saved.filter((p) => !q.trim() || `${p.name} ${p.address || ""}`.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 8);
  const pickHit = async (h) => {
    const base = { name: h.name || String(h.description || "").split(",")[0], address: h.secondary || h.description || "", place_id: h.placeId || "" };
    setBusy(true);
    try { const d = await base44.integrations.Core.LookupPlace({ place_id: h.placeId }); onPick({ ...base, name: d.name || base.name, address: d.address || base.address, maps_url: d.mapsUrl || "", website_url: d.website || "" }); }
    catch { onPick(base); }
  };
  return (
    <Sheet title="Where's dinner?" onClose={onClose}>
      <div className="relative">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a restaurant or your saved places" className={field} autoFocus />
        {busy && <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground absolute right-3 top-3.5" />}
      </div>
      {mine.length > 0 && <Label>Your saved places</Label>}
      {mine.map((p) => (
        <button key={p.id} type="button" onClick={() => onPick(p)} className="w-full flex items-center gap-3 py-2 border-t border-border/60 text-left">
          {p.photo_url ? <img src={p.photo_url} alt="" className="w-9 h-9 rounded-lg object-cover flex-shrink-0" /> : <span className="w-9 h-9 rounded-lg bg-[#F3E7D8] flex items-center justify-center flex-shrink-0">🍽️</span>}
          <span className="min-w-0"><span className="block text-[14px] text-foreground truncate">{p.name}</span><span className="block text-[11.5px] text-muted-foreground truncate">{[p.type, p.address].filter(Boolean).join(" · ")}</span></span>
        </button>
      ))}
      {hits.length > 0 && <Label>Search results</Label>}
      {hits.map((h) => (
        <button key={h.placeId || h.description} type="button" onClick={() => pickHit(h)} className="w-full flex items-start gap-2 py-2 border-t border-border/60 text-left">
          <span className="text-[#A7773F] mt-0.5">📍</span>
          <span className="min-w-0"><span className="block text-[14px] text-foreground truncate">{h.name || String(h.description || "").split(",")[0]}</span><span className="block text-[11.5px] text-muted-foreground truncate">{h.secondary || h.description}</span></span>
        </button>
      ))}
    </Sheet>
  );
}

// ---- Party: name it and where, then invite people ----
function PartyStartSheet({ onClose, onNext }) {
  const [name, setName] = useState("");
  const [where, setWhere] = useState({ place_name: "", location: "" });
  return (
    <Sheet title="🎉 Plan a party" onClose={onClose}
      footer={<button onClick={() => onNext({ name: name.trim(), address: [where.place_name, where.location].filter(Boolean).join(", "), place_id: where.place_id || "" })} disabled={!name.trim()} className="w-full bg-[#3A352F] text-[#FAF9F6] py-3 rounded-full text-sm font-medium disabled:opacity-50">Next: date and guests</button>}>
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Mateo's 8th birthday party" className={field} autoFocus />
      <PlaceFields placeName={where.place_name || ""} address={where.location || ""} onChange={(p) => setWhere((x) => ({ ...x, ...p }))} />
      <p className="text-[12px] text-muted-foreground mt-2">Next you'll pick the date, invite people and start a party list they can help with.</p>
    </Sheet>
  );
}

export default function CalendarPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [day, setDay] = useState(() => (params.get("date") ? fromIso(params.get("date")) : new Date()));
  const [mode, setModeState] = useState(() => { try { return localStorage.getItem("guia-cal-mode") || "month"; } catch { return "month"; } });
  const setMode = (m) => { setModeState(m); try { localStorage.setItem("guia-cal-mode", m); } catch { /* ignore */ } };
  const [view, setView] = useState(() => (params.get("posts") ? "posts" : "mine")); // "mine", "posts" or a group id
  const [data, setData] = useState({ events: [], tasks: [], goals: [], fin: [], trips: [], posts: [] });
  const postsMode = view === "posts";
  const [loading, setLoading] = useState(true);
  const [fams, setFams] = useState([]);
  const [weeks, setWeeks] = useState({}); // group id -> { family, events } | { error }
  const [sheet, setSheet] = useState(null);
  const [s, setS] = useState(socialCache());
  const [contacts, setContacts] = useState([]);
  const wantGroup = useRef(!!(params.get("family") || params.get("group")));
  // From Home's "Add to this day": open a new event on that date.
  const { toast } = useToast();
  useEffect(() => {
    if (!params.get("add")) return;
    // "Plan a visit" from Saved places: the event form, with the place filled in.
    let pl = null;
    if (params.get("plan")) { try { pl = JSON.parse(sessionStorage.getItem("guia-plan-place") || "null"); sessionStorage.removeItem("guia-plan-place"); } catch { /* ignore */ } }
    setSheet({ kind: "event", back: !!pl, initial: { date: params.get("date") || iso(new Date()), who: [], ...(pl ? { title: pl.custom ? "" : `${pl.name}`, place_name: pl.name || "", location: pl.address || "", place_id: pl.place_id || "", plan_place: pl, photo_url: pl.photo_url || "" } : {}) } });
    const p = new URLSearchParams(params); p.delete("add"); setParams(p, { replace: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Cycles from Health: expected days as a soft shade, only on your own calendar.
  const [cycles, setCycles] = useState([]);
  const load = async () => {
    const [events, tasks, goals, fin, trips, posts] = await Promise.all([
      ent.CalEvent.list("date").catch(() => []), ent.Task.list("-due_date", 200).catch(() => []), ent.Goal.list().catch(() => []),
      ent.FinanceItem.list().catch(() => []), ent.Trip.list("-start_date").catch(() => []), ent.Post.list("-created_date").catch(() => []),
    ]);
    // One time: birthdays imported before Guía knew about them.
    if (!localStorage.getItem("guia-bday-fix-v1")) {
      for (const e of events) {
        if (e.kind || e.time) continue;
        if (looksLikeBirthday(e.title) || (e.imported && e.repeat === "yearly")) {
          const patch = { kind: "birthday", title: birthdayName(e.title), repeat: "yearly", every: 1, remind: "day" };
          Object.assign(e, patch);
          ent.CalEvent.update(e.id, patch).catch(() => {});
        }
      }
      try { localStorage.setItem("guia-bday-fix-v1", "1"); } catch { /* ignore */ }
    }
    setData({ events, tasks, goals, fin, trips, posts: posts || [] });
    setLoading(false);
    ent.BusinessContact.list().then((c) => setContacts(c || [])).catch(() => {});
    ent.Cycle.list().then((c) => setCycles(c || [])).catch(() => {});
  };
  const loadGroups = async () => {
    try {
      const list = (await fetchFamilies()).families || [];
      setFams(list);
      const joined = list.filter((f) => f.myStatus === "joined");
      const next = {};
      await Promise.all(joined.map((f) => familyWeek(f.id).then((w) => { next[f.id] = w; }).catch((e) => { next[f.id] = { error: e.message || "Couldn't load this group." }; })));
      setWeeks(next);
      if (wantGroup.current && joined[0]) { wantGroup.current = false; setView(joined[0].id); }
      setView((v) => (v === "mine" || v === "posts" || joined.some((f) => f.id === v) ? v : "mine"));
    } catch { /* offline */ }
  };
  useEffect(() => { load(); loadGroups(); loadSocial(false).then(setS).catch(() => {}); }, []);
  // Plans change from other screens and from answers: keep them fresh here.
  useEffect(() => { const on = (e) => setS(e.detail); window.addEventListener("guia:social", on); return () => window.removeEventListener("guia:social", on); }, []);
  useEffect(() => { if ([...params.keys()].length) setParams({}, { replace: true }); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const joined = fams.filter((f) => f.myStatus === "joined");
  const invites = fams.filter((f) => f.myStatus === "invited");
  const fam = joined.find((f) => f.id === view) || null;
  const meId = s?.me?.id;
  const todayIso = iso(new Date());
  const dayIso = iso(day);

  // The days on screen: a month grid (Monday first) or one week.
  const days = useMemo(() => {
    if (mode === "week" && !postsMode) return weekDays(weekStart(day));
    const first = new Date(day.getFullYear(), day.getMonth(), 1);
    const last = new Date(day.getFullYear(), day.getMonth() + 1, 0);
    const start = weekStart(first);
    const n = Math.ceil(((last - start) / 864e5 + 1) / 7) * 7;
    return Array.from({ length: n }, (_, i) => addDays(start, i));
  }, [mode, dayIso, postsMode]); // eslint-disable-line react-hooks/exhaustive-deps
  const from = iso(days[0]), to = iso(days[days.length - 1]);

  // My things.
  const mine = useMemo(() => buildDayItems({ ...data, plans: s?.plans || [], meId }, days), [data, s, from, to]); // eslint-disable-line react-hooks/exhaustive-deps

  // Everyone in every group: names, and events for the conflict check.
  const names = useMemo(() => {
    const n = {};
    for (const f of joined) for (const m of f.members) n[m.id] = m.id === meId ? "You" : m.first || m.name;
    return n;
  }, [fams, meId]); // eslint-disable-line react-hooks/exhaustive-deps
  const allGroupEvents = useMemo(() => {
    const seen = new Set(); const out = [];
    for (const w of Object.values(weeks)) for (const e of w.events || []) { const k = `${e.owner}/${e.id}`; if (!seen.has(k)) { seen.add(k); out.push(e); } }
    // My own private events matter for clashes too.
    for (const e of data.events) if (e.visibility === "private") out.push({ ...e, owner: meId, who: e.who?.length ? e.who : [meId] });
    return out;
  }, [weeks, data.events, meId]);

  // The group's calendar.
  const people = useMemo(() => (fam?.members || []).filter((m) => m.status === "joined").map((m) => ({ ...m, isMe: m.id === meId })), [fam, meId]);
  const week = fam ? weeks[fam.id] : null;
  const group = useMemo(() => {
    if (!week?.events) return [];
    const out = [];
    for (const e of week.events) for (const d of occurrences(e, from, to)) {
      const who = e.who.map((id) => people.find((p) => p.id === id)).filter(Boolean);
      if (e.kind === "birthday" && !e.busy) { const age = turning(e, d); out.push({ key: `g-${e.owner}-${e.id}-${d}`, kind: "birthday", date: d, title: `${possessive(e.title)} birthday`, name: e.title, sub: age && age > 0 ? `Turns ${age}` : "Birthday", ev: e.owner === meId ? data.events.find((x) => x.id === e.id) : null }); continue; }
      out.push({ key: `g-${e.owner}-${e.id}-${d}`, kind: "family", date: d, time: e.time, end_time: e.end_time, title: e.title, busy: e.busy, person: who[0]?.id || e.owner, color: who[0]?.color || "#C9BBA8",
        sub: [e.time ? `${clock(e.time)}${e.end_time ? `–${clock(e.end_time)}` : ""}` : "All day", who.map((p) => (p.isMe ? "You" : p.first)).join(", "), e.place_name || e.location].filter(Boolean).join(" · "),
        ev: e.owner === meId ? data.events.find((x) => x.id === e.id) : null });
    }
    return out.sort((x, y) => (x.date + (x.time || "")).localeCompare(y.date + (y.time || "")));
  }, [week, people, from, to, data.events, meId]);
  const notes = useMemo(() => (fam && people.length > 1 ? familyNotes(group, mode === "week" ? days : weekDays(weekStart(day)), people) : []), [fam, group, people, mode, dayIso]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = fam ? group : mine;
  const colorOf = (it) => it.color || KIND_COLOR[it.kind];
  const dotsFor = (ds) => [...new Set(list.filter((x) => x.date === ds).map(colorOf))].slice(0, 3);
  const todays = list.filter((x) => x.date === dayIso);
  const cyc = useMemo(() => (fam ? {} : cycleDays(cycles, from, to)), [cycles, from, to, fam]);
  const CYC_TEXT = { logged: (n, x) => (x.first ? `${n} started` : n), expected: (n) => `${n} may start (estimate)`, fertile: () => "Fertile window (estimate)", ovulation: () => "Ovulation (estimate)" };
  const cycNotes = (cyc[dayIso] || []).filter((x, i, a) => a.findIndex((y) => y.kind === x.kind && y.name === x.name) === i && !(x.kind === "expected" && a.some((y) => y.kind === "logged" && y.name === x.name)))
    .map((x) => ({ kind: "cycle", text: CYC_TEXT[x.kind](x.name, x) }));
  const dayNotes = [...notes.filter((n) => n.kind === "free" || n.date === dayIso), ...cycNotes];
  const groupLabel = joined.length === 1 ? joined[0].name : "";
  const defaultVis = joined.length ? "family" : "private";

  const step = (dir) => {
    if (mode === "week" && !postsMode) setDay(addDays(day, 7 * dir));
    else setDay(new Date(day.getFullYear(), day.getMonth() + dir, 1));
  };
  const title = mode === "week" && !postsMode
    ? `${days[0].toLocaleDateString("en-US", { month: "short", day: "numeric" })} – ${days[6].toLocaleDateString("en-US", days[0].getMonth() === days[6].getMonth() ? { day: "numeric" } : { month: "short", day: "numeric" })}`
    : day.toLocaleDateString("en-US", { month: "long", ...(day.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}) });
  // Your own events open in place to show everything; Edit is one more tap.
  const [openKey, setOpenKey] = useState(null);
  const own = (it) => it.ev && !it.busy;
  const tap = (it) => {
    if (it.post) { setSheet({ kind: "postday", date: it.date }); return; }
    if (it.plan) { setSheet({ kind: "planview", planId: it.plan.id, ev: it.ev || null }); return; }
    if (own(it)) { if (mode === "week") { setDay(fromIso(it.date)); setMode("month"); setOpenKey(it.key); } else setOpenKey((k) => (k === it.key ? null : it.key)); return; }
    if (it.ev) setSheet({ kind: "event", initial: it.ev }); else if (it.to) navigate(it.to);
  };
  const refresh = () => { load(); setTimeout(loadGroups, 400); };
  // "Text it" on any event: repeating ones go as a plain text; one-time ones
  // get an Answer in Guía link (made on the first tap; iPhone needs a second
  // tap to open sharing).
  const [textBusy, setTextBusy] = useState(null);
  const [textReady, setTextReady] = useState(null); // { key, plan }
  // "Add to this event": the event gets a plan behind it (no one invited yet),
  // so to-dos, the bring list and shared costs have somewhere to live.
  const addOn = async (it, part) => {
    const e = it.ev;
    setTextBusy(it.key);
    try {
      let pid = e.plan_id;
      if (!pid || !(s?.plans || []).some((p) => p.id === pid)) {
        const r = await makePlan({ title: e.title, place: eventPlace(e), date: it.date, time: e.time || null, note: (e.notes || "").trim(), guests: [], outside: [] });
        pid = r.plan.id;
        await ent.CalEvent.update(e.id, { plan_id: pid });
        setData((x) => ({ ...x, events: x.events.map((y) => (y.id === e.id ? { ...y, plan_id: pid } : y)) }));
      }
      await planExtras(pid, "on", { part });
      setSheet({ kind: "planview", planId: pid, ev: { ...e, plan_id: pid } });
    } catch { toast({ title: "Couldn't add that. Try again." }); }
    finally { setTextBusy(null); }
  };
  const textEvent = async (it) => {
    const e = it.ev;
    if (e.repeat && e.repeat !== "none") {
      const when = [fromIso(it.date).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }), e.time ? clock(e.time) : ""].filter(Boolean).join(" at ");
      const where = [e.place_name, e.location].filter(Boolean).join(", ");
      await shareText([`${e.title}. ${when}.`, e.notes, where, where ? `https://maps.google.com/?q=${encodeURIComponent(where)}` : ""].filter(Boolean).join("\n"));
      return;
    }
    setTextBusy(it.key);
    try {
      const r = await makePlan({ title: e.title, place: eventPlace(e), date: it.date, time: e.time || null, note: (e.notes || "").trim(), guests: [], outside: [] });
      if (r?.plan?.id) await ent.CalEvent.update(e.id, { plan_id: r.plan.id });
      setTextReady({ key: it.key, plan: r.plan });
      setData((x) => ({ ...x, events: x.events.map((y) => (y.id === e.id ? { ...y, plan_id: r.plan.id } : y)) }));
    } catch { toast({ title: "Couldn't make the link. Try again." }); }
    finally { setTextBusy(null); }
  };
  const putPost = (p) => setData((x) => ({ ...x, posts: [p, ...x.posts.filter((q) => q.id !== p.id)] }));

  const smsTo = (name) => {
    const first = String(name || "").split(" ")[0].toLowerCase();
    const c = contacts.find((x) => String(x.name || "").toLowerCase() === String(name || "").toLowerCase()) || contacts.find((x) => String(x.name || "").split(" ")[0].toLowerCase() === first);
    const tel = (c?.phone || "").replace(/[^\d+]/g, "");
    return `sms:${tel}${/iPhone|iPad|Mac/.test(navigator.userAgent) ? "&" : "?"}body=${encodeURIComponent(`Happy birthday, ${String(name).split(" ")[0]}! 🎉`)}`;
  };
  const bdayCard = (it) => (
    <li key={it.key} className="mt-2">
      <div className="relative overflow-hidden rounded-2xl bg-[#F1E4E5] p-3.5">
        <span className="absolute right-3 top-2 text-[10px] tracking-[3px] text-[#A8907F]/70" aria-hidden="true">✦ · ✧ · ✦</span>
        <button type="button" onClick={() => tap(it)} className="flex items-center gap-3 text-left w-full">
          <span className="w-10 h-10 rounded-full bg-white flex items-center justify-center text-[20px] flex-shrink-0" aria-hidden="true">🎂</span>
          <span className="min-w-0">
            <span className="block font-heading text-[17px] text-foreground truncate">{it.title}</span>
            <span className="block text-[12px] text-[#7E5358]">{it.sub} · every {fromIso(it.date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>
          </span>
        </button>
        <div className="flex gap-2 mt-3">
          <a href={smsTo(it.name)} className="flex-1 text-center bg-[#A8907F] text-white rounded-full py-2 text-[12.5px]">Text happy birthday</a>
          <button type="button" onClick={() => navigate(`/notes?gift=${encodeURIComponent(it.name)}`)} className="bg-white text-[#7E5358] rounded-full px-3.5 py-2 text-[12.5px]">Gift ideas</button>
        </div>
      </div>
    </li>
  );
  const REPEAT = { weekly: "Every week", monthly: "Every month", yearly: "Every year" };
  const details = (it, compact = false) => {
    const e = it.ev;
    const ready = textReady?.key === it.key ? textReady.plan : null;
    const when = e.time ? `${clock(e.time)}${e.end_time ? ` – ${clock(e.end_time)}` : ""}` : "All day";
    const where = [e.place_name, e.location].filter(Boolean);
    const maps = where.length ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(where.join(", "))}` : "";
    return (
      <div className="pl-[15px] pb-3 -mt-1 space-y-1.5 text-[12.5px]">
        {!compact && <p className="text-foreground">{when}{e.repeat && REPEAT[e.repeat] ? <span className="text-muted-foreground"> · <Repeat className="inline w-3 h-3 -mt-px" /> {REPEAT[e.repeat]}</span> : null}</p>}
        {compact && e.repeat && REPEAT[e.repeat] && <p className="text-muted-foreground"><Repeat className="inline w-3 h-3 -mt-px" /> {REPEAT[e.repeat]}</p>}
        {!compact && where.length > 0 && (
          <a href={maps} target="_blank" rel="noopener noreferrer" className="flex items-start gap-1.5 text-foreground">
            <MapPin className="w-3.5 h-3.5 text-[#A7773F] flex-shrink-0 mt-px" />
            <span className="min-w-0">{e.place_name && <span className="block">{e.place_name}</span>}{e.location && <span className="block text-muted-foreground">{e.location}</span>}<span className="block text-[#A7773F] text-[11.5px] mt-0.5">Directions</span></span>
          </a>
        )}
        {e.notes && <p className="text-foreground whitespace-pre-wrap bg-secondary/60 rounded-lg px-2.5 py-2 leading-snug">{e.notes}</p>}
        <div className="flex flex-wrap gap-1.5 pt-1">
          {/^https?:\/\//.test(e.link || "") && (
            <a href={e.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 text-[12px] text-foreground">
              <Link2 className="w-3.5 h-3.5 text-[#A8907F]" />{/instagram\.com/i.test(e.link) ? "Open Instagram post" : /tiktok\.com/i.test(e.link) ? "Open TikTok" : "Open link"}<ExternalLink className="w-3 h-3 text-muted-foreground" />
            </a>
          )}
          <button type="button" onClick={() => setSheet({ kind: "event", initial: e })} className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 text-[12px] text-muted-foreground"><Pencil className="w-3 h-3" /> Edit</button>
          {!compact && <button type="button" disabled={textBusy === it.key} onClick={() => (ready ? shareText(planText(ready)).then((ok) => { if (ok) setTextReady(null); }) : textEvent(it))}
            className="inline-flex items-center gap-1 rounded-full bg-[#3A352F] text-[#FAF9F6] px-3 py-1 text-[12px] disabled:opacity-60">
            {textBusy === it.key ? <Loader2 className="w-3 h-3 animate-spin" /> : <MessageSquare className="w-3 h-3" />} {ready ? "Send the text" : "Text it"}
          </button>}
        </div>
        {!compact && ready && <p className="text-[11.5px] text-muted-foreground">Ready. Tap Send. Whoever answers shows up on the guest list.</p>}
        {!it.plan && (!e.repeat || e.repeat === "none") && (
          <div className="pt-1">
            <p className="text-[10.5px] font-semibold tracking-[0.14em] uppercase text-muted-foreground mb-1.5">Add to this event</p>
            <div className="flex flex-wrap gap-1.5">
              {[["todos", "To-dos"], ["bring", "Bring list"], ["budget", "Budget"], ["notes", "Notes"]].filter(([k]) => k !== "notes" || !e.notes).map(([k, l]) => (
                <button key={k} type="button" disabled={textBusy === it.key} onClick={() => addOn(it, k)} className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-dashed border-[#D9D0C4] bg-card text-[12px] text-muted-foreground"><Plus className="w-3 h-3" />{l}</button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };
  // An event or plan at a place: a card like Coming up in Saved Places.
  const placeOf = (it) => {
    if (it.ev && (it.ev.place_name || it.ev.location)) return { name: it.ev.place_name || "", address: it.ev.location || "", place_id: it.ev.place_is_address ? "" : it.ev.place_id, photo_url: it.ev.photo_url || "" };
    if (it.plan?.place && it.plan.place.name !== "A place") return it.plan.place;
    return null;
  };
  const eventCard = (it, pl) => {
    const d = fromIso(it.date);
    const gl = it.plan ? guestList(it.plan) : [];
    const inN = gl.filter((g) => g.status === "in").length, wait = gl.filter((g) => g.status === "invited").length;
    const where = [pl.name, pl.address].filter(Boolean);
    const maps = pl.maps_url || (pl.place_id ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(pl.name)}&query_place_id=${pl.place_id}` : where.length ? `https://maps.google.com/?q=${encodeURIComponent(where.join(", "))}` : "");
    const street = (pl.address || "").split(",")[0];
    const ready = textReady?.key === it.key ? textReady.plan : null;
    const mineEv = own(it);
    const text = () => {
      if (ready) return shareText(planText(ready)).then((ok) => { if (ok) setTextReady(null); });
      if (it.plan?.token) return shareText(planText(it.plan));
      if (mineEv) return textEvent(it);
      return null;
    };
    const canText = ready || (it.plan ? it.plan.mine && it.plan.token : mineEv);
    return (
      <li key={it.key} className="mt-2.5 mb-1">
        <div className="bg-card border border-border/70 rounded-2xl overflow-hidden">
          <button type="button" onClick={() => (it.plan ? tap(it) : setOpenKey((k) => (k === it.key ? null : it.key)))} className="relative block w-full h-[96px] text-left" aria-label={`Open ${it.title}`}>
            {pl.photo_url ? <img src={pl.photo_url} alt="" className="absolute inset-0 w-full h-full object-cover" /> : <span className="absolute inset-0 bg-[#F3EDE6] flex items-center justify-center">{pl.place_id ? <MapPin className="w-6 h-6 text-[#A7773F]" strokeWidth={1.5} /> : <HomeIcon className="w-6 h-6 text-[#A7773F]" strokeWidth={1.5} />}</span>}
            <span className="absolute left-2.5 top-2.5 bg-[#FAF9F6] rounded-xl px-2.5 py-1 text-center leading-none">
              <span className="block text-[9px] tracking-[0.14em] text-muted-foreground uppercase">{d.toLocaleDateString("en-US", { weekday: "short" })}</span>
              <span className="block font-heading text-[19px] mt-0.5">{d.getDate()}</span>
            </span>
          </button>
          <div className="px-3.5 pt-2.5 pb-3">
            <div className="flex items-start gap-2">
              <p className="flex-1 min-w-0 font-heading text-[20px] leading-tight text-foreground truncate">{it.title}</p>
              {it.plan && !it.plan.mine && <span className="text-[11px] rounded-full bg-secondary px-2 py-0.5 text-muted-foreground flex-shrink-0 mt-1">{it.plan.owner?.first || "A friend"}'s plan</span>}
            </div>
            <p className="text-[12.5px] text-muted-foreground truncate mt-0.5">{[it.time ? clock(it.time) : "All day", pl.name && pl.name !== it.title ? pl.name : "", street && street !== pl.name ? street : ""].filter(Boolean).join(" · ")}</p>
            {(() => {
              const lk = "inline-flex items-center gap-1 text-[12.5px] text-foreground disabled:opacity-60";
              return (
                <div className="flex items-center justify-between gap-3 mt-2.5 pt-2.5 border-t border-border/60">
                  {it.plan ? (
                    <span className="flex items-center pl-1.5 min-w-0">
                      {gl.filter((g) => g.status !== "out").slice(0, 4).map((g) => <span key={g.id} className="-ml-1.5 rounded-full ring-2 ring-card">{g.outside ? <span className="w-[22px] h-[22px] rounded-full bg-[#E4DCCF] text-[#5A4630] text-[9px] flex items-center justify-center">{String(g.name || "?")[0].toUpperCase()}</span> : <Avatar person={g} size={22} />}</span>)}
                      <span className="text-[11.5px] text-muted-foreground ml-1.5 truncate">{inN} in{wait ? ` · ${wait} waiting` : ""}</span>
                    </span>
                  ) : <span />}
                  <span className="flex items-center gap-3.5 flex-shrink-0">
                    {maps && <a href={maps} target="_blank" rel="noopener noreferrer" className={lk}><Navigation className="w-3.5 h-3.5" />Go</a>}
                    {canText && <button type="button" disabled={textBusy === it.key} onClick={text} className={lk}>{textBusy === it.key ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MessageSquare className="w-3.5 h-3.5" />}{ready ? "Send" : "Text"}</button>}
                    <button type="button" onClick={() => (it.plan ? tap(it) : setOpenKey((k) => (k === it.key ? null : it.key)))} className={lk}>Details ›</button>
                  </span>
                </div>
              );
            })()}
            {ready && <p className="text-[11.5px] text-muted-foreground mt-1.5">Ready. Tap Send the text. Whoever answers shows up on the guest list.</p>}
            {!it.plan && mineEv && openKey === it.key && <div className="mt-2 -ml-[15px]">{details(it, true)}</div>}
          </div>
        </div>
      </li>
    );
  };
  const itemRow = (it) => it.kind === "birthday" ? bdayCard(it) : ((it.kind === "event" || it.kind === "plan") && !it.busy && placeOf(it)) ? eventCard(it, placeOf(it)) : (
    <li key={it.key} className="border-t border-border/60">
      <button type="button" onClick={() => tap(it)} disabled={!it.ev && !it.to && !it.post && !it.plan} aria-expanded={own(it) ? openKey === it.key : undefined} className="w-full flex items-stretch gap-3 py-2.5 text-left">
        <span className="w-[3px] rounded-full flex-shrink-0" style={{ background: colorOf(it) }} />
        <span className="flex-1 min-w-0">
          <span className="block text-[14px] text-foreground truncate">{it.title}</span>
          <span className="block text-[12px] text-muted-foreground truncate">{it.sub}</span>
          {it.plan && (() => {
            const gl = guestList(it.plan);
            const inN = gl.filter((g) => g.status === "in").length, wait = gl.filter((g) => g.status === "invited").length;
            return (
              <span className="flex items-center mt-1 pl-1.5">
                {gl.filter((g) => g.status !== "out").slice(0, 4).map((g) => <span key={g.id} className="-ml-1.5 rounded-full ring-2 ring-background">{g.outside ? <span className="w-[20px] h-[20px] rounded-full bg-[#E4DCCF] text-[#5A4630] text-[9px] flex items-center justify-center">{String(g.name || "?")[0].toUpperCase()}</span> : <Avatar person={g} size={20} />}</span>)}
                <span className="text-[11.5px] text-muted-foreground ml-1.5">{inN} in{wait ? ` · ${wait} waiting` : ""}</span>
              </span>
            );
          })()}
        </span>
        {it.busy && <Lock className="w-3.5 h-3.5 text-muted-foreground self-center" aria-label="Details are private" />}
        {own(it) && <span className="self-center flex items-center gap-1.5 text-muted-foreground">{/^https?:\/\//.test(it.ev.link || "") && <Link2 className="w-3.5 h-3.5" aria-label="Has a link" />}<ChevronRight className={`w-4 h-4 transition-transform ${openKey === it.key ? "rotate-90" : ""}`} /></span>}
      </button>
      {own(it) && openKey === it.key && details(it)}
    </li>
  );
  const tint = (c) => `${c}22`;
  const pill = (it) => (
    <button key={it.key} type="button" onClick={() => tap(it)} disabled={!it.ev && !it.to && !it.post && !it.plan}
      className="inline-flex items-center gap-1 max-w-full text-[11.5px] px-2 py-[3px] rounded-md mr-1 mb-1 truncate" style={{ background: tint(colorOf(it)), color: "#3A352F" }}>
      {it.busy && <Lock className="w-3 h-3 flex-shrink-0" />}
      <span className="truncate">{it.time ? `${clock(it.time).replace(":00", "").replace(" ", "").toLowerCase()} ` : ""}{it.title}</span>
    </button>
  );

  return (
    <div className="max-w-[760px] mx-auto w-full px-5 md:px-8 pt-4 pb-28">
      <div className="flex items-center gap-1.5">
        <button onClick={() => navigate(-1)} aria-label="Back" className="w-9 h-9 -ml-2 flex items-center justify-center rounded-full text-muted-foreground hover:bg-secondary"><ArrowLeft className="w-5 h-5" /></button>
        <button onClick={() => step(-1)} aria-label={mode === "week" ? "Previous week" : "Previous month"} className="w-7 h-7 flex items-center justify-center rounded-full text-muted-foreground hover:bg-secondary"><ChevronLeft className="w-4 h-4" /></button>
        <h1 className="font-heading text-[24px] text-foreground truncate">{title}</h1>
        <button onClick={() => step(1)} aria-label={mode === "week" ? "Next week" : "Next month"} className="w-7 h-7 flex items-center justify-center rounded-full text-muted-foreground hover:bg-secondary"><ChevronRight className="w-4 h-4" /></button>
        {!postsMode && <div className="ml-auto inline-flex bg-secondary rounded-full p-0.5 flex-shrink-0">
          {[["month", "Month"], ["week", "Week"]].map(([v, l]) => (
            <button key={v} onClick={() => setMode(v)} className={`px-3 py-1.5 rounded-full text-[12px] ${mode === v ? "bg-[#3A352F] text-[#FAF9F6]" : "text-muted-foreground"}`}>{l}</button>
          ))}
        </div>}
      </div>

      <div className="flex gap-1.5 mt-3 overflow-x-auto no-scrollbar">
        {[{ id: "mine", name: "Mine" }, { id: "posts", name: "Posts" }, ...joined].map((g) => (
          <button key={g.id} data-tour={g.id === "posts" ? "cal-posts-chip" : undefined} onClick={() => (g.id === "posts" ? navigate("/goals?view=posts") : setView(g.id))} className={`px-3 py-1 rounded-full text-[12px] whitespace-nowrap border inline-flex items-center gap-1 ${view === g.id ? "bg-[#3A352F] text-[#FAF9F6] border-[#3A352F]" : "border-border text-muted-foreground"}`}>{g.id === "posts" && <Camera className="w-3 h-3" />}{g.name}</button>
        ))}
        <button onClick={() => setSheet({ kind: "family", fam: null })} className="px-3 py-1 rounded-full text-[12px] whitespace-nowrap border border-dashed border-[#C9BBA8] text-[#A7773F]">{joined.length ? "+ Group" : "+ Start a group"}</button>
        {fam && <button onClick={() => setSheet({ kind: "family", fam })} className="ml-auto px-2 text-[12px] whitespace-nowrap text-[#A7773F]">{fam.isOwner ? "Manage" : "Group"}</button>}
      </div>

      {invites.map((f) => (
        <div key={f.id} className="bg-card border border-border rounded-2xl p-3.5 mt-3">
          <p className="text-[13.5px] text-foreground"><b className="font-medium">{(f.members.find((m) => m.id === f.owner) || {}).first || "A friend"}</b> added you to <b className="font-medium">{f.name}</b></p>
          <p className="text-[12px] text-muted-foreground mt-0.5">You'll see the group's calendar. Your events stay private unless you share them.</p>
          <div className="flex gap-2 mt-2.5">
            <button onClick={async () => { await joinFamily(f.id, true).catch(() => {}); wantGroup.current = false; await loadGroups(); setView(f.id); }} className="flex-1 bg-[#3A352F] text-[#FAF9F6] py-2 rounded-full text-[13px]">Join</button>
            <button onClick={async () => { await joinFamily(f.id, false).catch(() => {}); loadGroups(); }} className="flex-1 border border-border py-2 rounded-full text-[13px] text-muted-foreground">Not now</button>
          </div>
        </div>
      ))}

      {fam && people.length > 0 && (
        <div className="flex items-center gap-3 mt-2.5 flex-wrap">
          {people.map((p) => <span key={p.id} className="inline-flex items-center gap-1 text-[12px] text-muted-foreground"><span className="w-2 h-2 rounded-full" style={{ background: p.color }} />{p.isMe ? "You" : p.first}</span>)}
        </div>
      )}

      {postsMode ? (
        loading ? <p className="text-[13px] text-muted-foreground py-3 inline-flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" />Loading…</p>
          : <PostsView days={days} day={day} dayIso={dayIso} todayIso={todayIso} posts={data.posts}
              onPickDay={(ds) => { setDay(fromIso(ds)); setSheet({ kind: "postday", date: ds }); }}
              onOpenPost={(p) => setSheet({ kind: "postday", date: String(p.date).slice(0, 10) })}
              onOpenIdeas={() => setSheet({ kind: "ideas" })} />
      ) : mode === "month" ? (
        <div className="mt-3">
          <div className="grid grid-cols-7 text-center text-[10.5px] text-muted-foreground mb-1">{["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <span key={i}>{d}</span>)}</div>
          <div className="grid grid-cols-7 gap-1">
            {days.map((d) => {
              const ds = iso(d); const sel = ds === dayIso; const other = d.getMonth() !== day.getMonth();
              return (
                <button key={ds} onClick={() => setDay(d)} className={`rounded-xl h-11 flex flex-col items-center pt-1 ${sel ? "bg-[#3A352F] text-[#FAF9F6]" : ds === todayIso ? "bg-[#F3E7D8] text-foreground" : other ? "text-muted-foreground/40" : "text-foreground"}`}>
                  <span className="text-[13.5px] relative">{d.getDate()}{cyc[ds] && !sel && <span aria-hidden="true" className="absolute left-1/2 -translate-x-1/2 -bottom-[3px] h-[2.5px] w-4 rounded-full" style={{ background: cyc[ds].some((x) => x.kind === "logged") ? "#A77C81" : cyc[ds].some((x) => x.kind === "expected") ? "#C9A3A7" : "#DCC6C8" }} />}</span>
                  {list.some((x) => x.date === ds && x.kind === "birthday")
                    ? <span className="text-[9px] leading-none mt-0.5" aria-label="Birthday">🎂</span>
                    : <span className="flex gap-0.5 h-1.5 mt-0.5">{dotsFor(ds).map((c) => <span key={c} className="w-1.5 h-1.5 rounded-full" style={{ background: c }} />)}</span>}
                </button>
              );
            })}
          </div>
          {(dayIso !== todayIso) && <button onClick={() => setDay(new Date())} className="text-[12px] text-[#A7773F] mt-2">Back to today</button>}
          {dayNotes.map((n) => (
            <div key={n.text} className={`flex items-center gap-2 rounded-xl px-3 py-2 mt-3 text-[12.5px] ${n.kind === "free" ? "bg-[#E8EBDD] text-[#566033]" : n.kind === "cycle" ? "bg-[#F4ECED] text-[#7E5A5E]" : "bg-[#F8EDE9] text-[#8F4F45]"}`}>
              {n.kind === "free" ? <Sparkles className="w-3.5 h-3.5 flex-shrink-0" /> : n.kind === "cycle" ? <Repeat className="w-3.5 h-3.5 flex-shrink-0" /> : <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />}{n.text}
            </div>
          ))}
          <p className="text-[10.5px] font-semibold tracking-[0.14em] uppercase text-muted-foreground mt-4 mb-1">{day.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}</p>
          {loading || (fam && !week) ? (
            <p className="text-[13px] text-muted-foreground py-3 inline-flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" />Loading…</p>
          ) : week?.error ? (
            <p className="text-[13px] text-[#8F5F65] py-3">{week.error}</p>
          ) : todays.length === 0 ? (
            <p className="text-[13px] text-muted-foreground py-3">Nothing planned.</p>
          ) : <ul>{todays.map(itemRow)}</ul>}
        </div>
      ) : (
        <div className="mt-3">
          {notes.map((n) => (
            <div key={n.text} className={`flex items-center gap-2 rounded-xl px-3 py-2 mb-2 text-[12.5px] ${n.kind === "free" ? "bg-[#E8EBDD] text-[#566033]" : "bg-[#F8EDE9] text-[#8F4F45]"}`}>
              {n.kind === "free" ? <Sparkles className="w-3.5 h-3.5 flex-shrink-0" /> : <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />}{n.text}
            </div>
          ))}
          {loading || (fam && !week) ? (
            <p className="text-[13px] text-muted-foreground py-3 inline-flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" />Loading…</p>
          ) : week?.error ? (
            <p className="text-[13px] text-[#8F5F65] py-3">{week.error}</p>
          ) : days.map((d) => {
            const ds = iso(d); const items = list.filter((x) => x.date === ds);
            return (
              <div key={ds} className="flex gap-3 py-2 border-t border-border/60">
                <button onClick={() => { setDay(d); setMode("month"); }} className={`w-10 flex-shrink-0 text-center rounded-lg py-0.5 ${ds === todayIso ? "bg-[#F3E7D8]" : ""}`} aria-label={`Open ${d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}`}>
                  <span className="block text-[10px] text-muted-foreground uppercase">{d.toLocaleDateString("en-US", { weekday: "short" })}</span>
                  <span className="block text-[16px] font-medium text-foreground">{d.getDate()}</span>
                </button>
                <div className="flex-1 min-w-0 pt-0.5">{items.length ? items.map(pill) : <span className="text-[12.5px] text-muted-foreground">Nothing planned</span>}</div>
              </div>
            );
          })}
          {weekStart(new Date()).getTime() !== weekStart(day).getTime() && <button onClick={() => setDay(new Date())} className="text-[12px] text-[#A7773F] mt-2">Back to this week</button>}
        </div>
      )}

      {view !== "mine" && !postsMode && !fam && !loading && <p className="text-[13px] text-muted-foreground mt-4">This group isn't available anymore.</p>}

      {postsMode ? (
      <div className="flex gap-2 mt-4" data-tour="cal-posts-add">
        <button onClick={() => setSheet({ kind: "post", initial: { date: dayIso >= todayIso ? dayIso : "" } })} className="inline-flex items-center gap-1 bg-[#3A352F] text-[#FAF9F6] pl-3 pr-3.5 py-1.5 rounded-full text-[12.5px] font-medium"><Plus className="w-3.5 h-3.5" /> Add post</button>
      </div>
      ) : (
      <div className="flex gap-2 mt-4">
        <button onClick={() => setSheet({ kind: "event", initial: { date: dayIso, who: fam && meId ? [meId] : [] } })} className="inline-flex items-center gap-1 bg-[#3A352F] text-[#FAF9F6] pl-3 pr-3.5 py-1.5 rounded-full text-[12.5px] font-medium"><Plus className="w-3.5 h-3.5" /> Add event</button>
        <button onClick={() => setSheet({ kind: "import" })} className="inline-flex items-center gap-1 border border-border text-[#A7773F] pl-3 pr-3.5 py-1.5 rounded-full text-[12.5px]"><Download className="w-3.5 h-3.5" /> Import</button>
      </div>
      )}

      {postsMode && <SpotlightTour id="posts" ready={!loading && !sheet} />}
      {sheet?.kind === "postday" && (
        <PostDaySheet date={sheet.date} posts={data.posts} onClose={() => setSheet(null)}
          onEdit={(p) => setSheet({ kind: "post", initial: p, back: sheet.date })}
          onNew={(d) => setSheet({ kind: "post", initial: { date: d }, back: d })}
          onChange={putPost} />
      )}
      {sheet?.kind === "postview" && (
        <PostViewSheet post={sheet.post} onClose={() => setSheet({ kind: "ideas" })}
          onEdit={(p) => setSheet({ kind: "post", initial: p })}
          onChange={(p) => { putPost(p); setSheet({ kind: "postview", post: p }); }} />
      )}
      {sheet?.kind === "ideas" && (
        <IdeasSheet posts={data.posts} onClose={() => setSheet(null)} onOpen={(p) => setSheet({ kind: "postview", post: p })} onNew={() => setSheet({ kind: "post", initial: {} })} />
      )}
      {sheet?.kind === "post" && (
        <PostSheet initial={sheet.initial} allPosts={data.posts} onClose={() => setSheet(sheet.back ? { kind: "postday", date: sheet.back } : null)}
          onSaved={(p) => {
            if (p) putPost(p); else setData((x) => ({ ...x, posts: x.posts.filter((q) => q.id !== sheet.initial?.id) }));
            const d = p?.date ? String(p.date).slice(0, 10) : "";
            setSheet(d ? { kind: "postday", date: d } : null);
            if (d) setDay(fromIso(d));
          }} />
      )}
      {sheet?.kind === "dinner" && <DinnerPickSheet onClose={() => setSheet(null)} onPick={(place) => setSheet({ kind: "plan", place, date: sheet.date })} />}
      {sheet?.kind === "party" && <PartyStartSheet onClose={() => setSheet(null)} onNext={(place) => setSheet({ kind: "plan", place, date: sheet.date, party: true })} />}
      {sheet?.kind === "plan" && (
        <SharePlanSheet place={sheet.place} mode="plan" kind={sheet.party ? "party" : ""} initialDate={sheet.date && sheet.date >= todayIso ? sheet.date : ""}
          onClose={() => { setSheet(null); loadSocial(true).then(setS).catch(() => {}); }} onDone={() => loadSocial(true).then(setS).catch(() => {})} />
      )}
      {sheet?.kind === "event" && (
        <EventSheet onType={(t, d) => { if (t === "trip") navigate(`/travel?new=1${d ? `&start=${d}` : ""}`); else setSheet({ kind: t, date: d }); }} initial={sheet.initial} people={fam ? people : (joined[0]?.members || []).filter((m) => m.status === "joined").map((m) => ({ ...m, isMe: m.id === meId }))}
          defaultVis={defaultVis} groupLabel={groupLabel} groupItems={allGroupEvents} names={names}
          friends={s?.friends || []} sentPeople={s?.sentPeople || []} plan={sheet.initial?.plan_id ? (s?.plans || []).find((p) => p.id === sheet.initial.plan_id) || null : null}
          onClose={() => { const back = sheet.back; setSheet(null); if (back) navigate(-1); }} onSaved={() => { const back = sheet.back; setSheet(null); refresh(); loadSocial(true).then(setS).catch(() => {}); if (back) { toast({ title: "Plan saved. It's on your calendar." }); navigate(-1); } }} />
      )}
      {sheet?.kind === "planview" && (() => {
        const p = (s?.plans || []).find((x) => x.id === sheet.planId);
        if (!p) return null;
        const pl = p.place || {};
        const when = [p.date ? fromIso(p.date).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) : "", p.time ? clock(p.time) : ""].filter(Boolean).join(" at ");
        const maps = pl.maps_url || (pl.place_id ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(pl.name)}&query_place_id=${pl.place_id}` : pl.address ? `https://maps.google.com/?q=${encodeURIComponent(pl.address)}` : "");
        return (
          <Sheet title={p.title || pl.name || "Plan"} onClose={() => setSheet(null)}>
            {pl.photo_url ? <img src={pl.photo_url} alt="" className="w-full h-28 object-cover rounded-2xl" /> : <div className="w-full h-20 rounded-2xl bg-[#F3EDE6] flex items-center justify-center"><HomeIcon className="w-6 h-6 text-[#A7773F]" /></div>}
            <p className="text-[12.5px] text-muted-foreground mt-2.5">{[when, pl.name && pl.name !== p.title && pl.name !== "A place" ? pl.name : "", pl.address].filter(Boolean).join(" · ")}</p>
            {!p.mine && <p className="text-[12px] text-muted-foreground mt-0.5">{p.owner?.first || "A friend"}'s plan</p>}
            {(maps || (sheet.ev && p.mine)) && (
              <div className="flex gap-2 mt-3">
                {maps && <a href={maps} target="_blank" rel="noopener noreferrer" className="h-8 px-3 rounded-full bg-[#3A352F] text-[#FAF9F6] text-[12.5px] inline-flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5" />Directions</a>}
                {sheet.ev && p.mine && <button type="button" onClick={() => setSheet({ kind: "event", initial: sheet.ev })} className="h-8 px-3 rounded-full border border-border text-[12.5px] inline-flex items-center gap-1.5"><Pencil className="w-3.5 h-3.5" />Edit</button>}
              </div>
            )}
            <PlanDetails plan={p} meId={meId} toast={toast}
              ev={sheet.ev ? (data.events || []).find((e) => e.id === sheet.ev.id) || sheet.ev : null}
              onEv={async (patch) => { if (!sheet.ev) return; setData((x) => ({ ...x, events: x.events.map((e) => (e.id === sheet.ev.id ? { ...e, ...patch } : e)) })); await ent.CalEvent.update(sheet.ev.id, patch).catch(() => toast({ title: "Couldn't save. Try again." })); }}
              onCancelled={async () => { if (sheet.ev) await ent.CalEvent.delete(sheet.ev.id).catch(() => {}); setSheet(null); refresh(); }} />
          </Sheet>
        );
      })()}
      {sheet?.kind === "import" && (
        <ImportSheet hasFamily={!!joined.length} groupLabel={groupLabel} onClose={() => setSheet(null)} onDone={() => { setSheet(null); refresh(); }} />
      )}
      {sheet?.kind === "family" && (
        <FamilySheet fam={sheet.fam} onClose={() => setSheet(null)}
          onDone={(r, stay) => { if (!stay) setSheet(null); else setSheet({ kind: "family", fam: r }); loadGroups().then(() => { if (r?.id) setView(r.id); else setView("mine"); }); }} />
      )}
    </div>
  );
}

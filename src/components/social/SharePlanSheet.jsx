import { useEffect, useState } from "react";
import DateField from "@/components/DateField";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { X, UserPlus, Check, Loader2, Calendar, Clock, Search } from "lucide-react";
import Avatar from "@/components/social/Avatar";
import { loadSocial, socialCache, sharePlace, makePlan, planText, todayKey, searchPeople, shareList } from "@/lib/social";
import { ent } from "@/lib/freshEntities";

// Dates for the quick picks, in local time.
const keyOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return keyOf(d); };
const nextSat = () => { const d = new Date(); const n = (6 - d.getDay() + 7) % 7 || 7; return addDays(d.getDay() === 6 ? 0 : n); };
const niceDate = (k) => new Date(`${k}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
const niceTime = (t) => { const [h, m] = t.split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };

// A field that looks like a button and opens the phone's own date or time
// picker (the real input sits on top, invisible), so it's never a blank box.
function PickerField({ type, value, onChange, min, Icon, label, placeholder, shown }) {
  return (
    <label className={`relative flex items-center gap-3 h-12 px-3.5 rounded-xl border bg-white ${value ? "border-[#A7773F]" : "border-[#E4DCCF]"}`}>
      <Icon className="w-[18px] h-[18px] text-[#A7773F] flex-shrink-0" strokeWidth={1.7} />
      <span className="flex-1 min-w-0">
        <span className="block text-[11px] text-[#8A8076] leading-none mb-0.5">{label}</span>
        <span className={`block text-[14.5px] truncate ${value ? "text-[#2E2A27]" : "text-[#B0A698]"}`}>{value ? shown : placeholder}</span>
      </span>
      {value && <button type="button" onClick={(e) => { e.preventDefault(); onChange(""); }} aria-label={`Clear ${label.toLowerCase()}`} className="relative z-10 p-1 text-[#8A8076]"><X className="w-4 h-4" /></button>}
      {type === "date"
        ? <DateField value={value} min={min} onChange={(e) => onChange(e.target.value)} aria-label={label} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer">{" "}</DateField>
        : <input type={type} value={value} min={min} onChange={(e) => onChange(e.target.value)} aria-label={label}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" style={{ fontSize: 16 }} />}
    </label>
  );
}

// Share a saved place with friends, or plan a visit together.
// mode: "share" | "plan". Only the place itself is shared: never your notes,
// stars or "been there".
export default function SharePlanSheet({ place, mode, onClose, onDone, initialDate = "", kind = "" }) {
  const party = kind === "party";
  const [partyItems, setPartyItems] = useState([]);
  const [partyDraft, setPartyDraft] = useState("");
  const nav = useNavigate();
  const [s, setS] = useState(socialCache());
  const [picked, setPicked] = useState([]);
  const [outsideNames, setOutsideNames] = useState([]); // people not on Guía, by name
  const [outsideDraft, setOutsideDraft] = useState("");
  const outside = outsideNames.length > 0;
  const addOutside = () => {
    const n = outsideDraft.trim().replace(/\s+/g, " ").slice(0, 40);
    if (n && !outsideNames.some((x) => x.toLowerCase() === n.toLowerCase())) setOutsideNames((x) => [...x, n]);
    setOutsideDraft("");
  };
  const [date, setDate] = useState(initialDate || "");
  const [time, setTime] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const [shown, setShown] = useState(false);
  const [toText, setToText] = useState(null);
  // Find someone by name (not a friend yet): they get the invite with the plan.
  const [q, setQ] = useState("");
  const [found, setFound] = useState([]);
  const [looking, setLooking] = useState(false);
  const [invitees, setInvitees] = useState([]);
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setFound([]); return; }
    setLooking(true);
    const t = setTimeout(() => searchPeople(term).then((r) => setFound(r.results || [])).catch(() => setFound([])).finally(() => setLooking(false)), 300);
    return () => clearTimeout(t);
  }, [q]);
  const pickFound = (p) => {
    if (p.status === "friend") { setPicked((x) => (x.includes(p.id) ? x : [...x, p.id])); }
    else setInvitees((x) => (x.some((y) => y.id === p.id) ? x : [...x, p]));
    setQ(""); setFound([]);
  }; // a saved plan waiting to be texted (needs its own tap on iPhone)

  useEffect(() => {
    requestAnimationFrame(() => setShown(true));
    loadSocial(!socialCache()).then(setS).catch(() => setErr("Couldn't load your friends. Check your connection."));
  }, []);

  const friends = s?.friends || [];
  const plan = mode === "plan";
  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const close = () => { setShown(false); setTimeout(onClose, 220); };

  const textOutside = async (pl) => {
    const text = planText(pl);
    try { if (navigator.share) { await navigator.share({ text }); close(); return; } } catch (e) { if (e?.name === "AbortError") return; }
    try { await navigator.clipboard.writeText(text); window.alert("Copied. Paste it in a text to your friend."); close(); } catch { setErr("Couldn't open sharing on this device."); }
  };

  const send = async () => {
    if (!plan && !picked.length) { setErr("Pick at least one friend."); return; }
    const extra = outsideDraft.trim() && !outsideNames.some((x) => x.toLowerCase() === outsideDraft.trim().toLowerCase()) ? [outsideDraft.trim().slice(0, 40)] : [];
    const allOutside = [...outsideNames, ...extra];
    if (extra.length) { setOutsideNames(allOutside); setOutsideDraft(""); }
    setSaving(true); setErr("");
    try {
      if (plan) {
        // A party gets a shared list for what to bring; friends on it can check things off and add.
        let listKey = "";
        if (party) {
          const items = [...partyItems, ...(partyDraft.trim() ? [partyDraft.trim()] : [])].map((t) => ({ text: t, checked: false }));
          const listNote = await ent.Note.create({ title: `Party list · ${place.name}`, note_type: "list", list_items: items, content: "" });
          if (listNote?.id && picked.length) { try { listKey = (await shareList(listNote.id, picked)).key || ""; } catch { /* the party still goes out */ } }
        }
        const r = await makePlan({ place, date: date || null, time: time || null, note, guests: picked, invite: invitees.map((p) => p.id), outside: allOutside, ...(party ? { kind: "party", list_key: listKey } : {}) });
        const names = [...picked.map((id) => friends.find((f) => f.id === id)?.first), ...invitees.map((p) => p.first)].filter(Boolean);
        onDone?.(names.length ? `Plan sent to ${names.length <= 2 ? names.join(" and ") : `${names.length} people`}` : "Plan saved");
        if (allOutside.length) { setToText(r?.plan || { place, date, time, note }); return; }
      } else {
        await sharePlace(picked, place, note);
        onDone?.(`Shared with ${picked.length === 1 ? friends.find((f) => f.id === picked[0])?.first || "your friend" : `${picked.length} friends`}`);
      }
      close();
    } catch { setErr("That didn't go through. Try again."); }
    finally { setSaving(false); }
  };

  return createPortal(
    <div className={`fixed inset-0 z-[70] flex items-end sm:items-center justify-center transition-opacity duration-200 ${shown ? "opacity-100" : "opacity-0"}`}>
      <div className="absolute inset-0 bg-black/40" onClick={close} />
      <div className={`relative w-full sm:max-w-md bg-[#F7F3EC] rounded-t-3xl sm:rounded-3xl px-5 pt-4 pb-6 max-h-[88vh] overflow-y-auto transition-transform duration-200 ${shown ? "translate-y-0" : "translate-y-6"}`} style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 24px)" }}>
        <div className="w-10 h-1 rounded-full bg-[#D9D0C3] mx-auto mb-3" />
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10.5px] tracking-[0.14em] uppercase font-semibold text-[#A7773F]">{party ? "🎉 Plan a party" : plan ? "Plan a visit" : "Share this place"}</p>
            <p className="font-heading text-[21px] text-[#2E2A27] leading-snug truncate">{place.name}</p>
          </div>
          <button type="button" onClick={close} aria-label="Close" className="p-1 text-[#8A8076]"><X className="w-5 h-5" /></button>
        </div>

        {plan && (
          <div className="mt-4">
            <p className="text-[12.5px] text-[#6B625A] mb-1.5">When</p>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {[["Today", addDays(0)], ["Tomorrow", addDays(1)], ["Saturday", nextSat()]].map(([l, k]) => (
                <button key={l} type="button" onClick={() => setDate(k)}
                  className={`h-8 px-3.5 rounded-full border text-[12.5px] ${date === k ? "border-[#A7773F] bg-[#EFE8DC] text-[#8A5F2F]" : "border-[#E4DCCF] bg-white text-[#6B625A]"}`}>{l}</button>
              ))}
              <button type="button" onClick={() => { setDate(""); setTime(""); }}
                className={`h-8 px-3.5 rounded-full border text-[12.5px] ${!date ? "border-[#A7773F] bg-[#EFE8DC] text-[#8A5F2F]" : "border-[#E4DCCF] bg-white text-[#6B625A]"}`}>Sometime</button>
            </div>
            <div className="space-y-2">
              <PickerField type="date" value={date} onChange={(v) => { setDate(v); if (!v) setTime(""); }} min={todayKey()} Icon={Calendar} label="Date" placeholder="Pick a date" shown={date ? niceDate(date) : ""} />
              {date && <PickerField type="time" value={time} onChange={setTime} Icon={Clock} label="Time (optional)" placeholder="Add a time" shown={time ? niceTime(time) : ""} />}
            </div>
            {!date && <p className="text-[11.5px] text-[#8A8076] mt-1.5">No set date. Friends will see "Sometime".</p>}
          </div>
        )}

        <p className="text-[12.5px] text-[#6B625A] mt-4 mb-1.5">{plan ? "Who's going" : "Send to"}</p>
        {!s && !err ? (
          <div className="py-4 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-[#A7773F]" /></div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {friends.map((f) => {
              const on = picked.includes(f.id);
              return (
                <button key={f.id} type="button" onClick={() => toggle(f.id)}
                  className={`h-10 pl-1.5 pr-3 rounded-full border flex items-center gap-2 text-[13.5px] ${on ? "border-[#A7773F] bg-[#EFE8DC]" : "border-[#E4DCCF] bg-white"}`}>
                  <Avatar person={f} size={28} />{f.name}{on && <Check className="w-3.5 h-3.5 text-[#A7773F]" />}
                </button>
              );
            })}
            {plan && outsideNames.map((n) => (
              <button key={n} type="button" onClick={() => setOutsideNames((x) => x.filter((y) => y !== n))} aria-label={`Remove ${n}`}
                className="h-10 px-3 rounded-full border border-dashed border-[#CDBFA8] bg-white flex items-center gap-1.5 text-[13.5px]">
                {n}<span className="text-[10.5px] text-[#8A8076]">not on Guía</span><X className="w-3.5 h-3.5 text-[#8A8076]" />
              </button>
            ))}
          </div>
        )}
        {plan && (
          <form onSubmit={(e) => { e.preventDefault(); addOutside(); }} className="flex gap-2 mt-2.5">
            <div className="flex-1 flex items-center gap-2 bg-white border border-[#E4DCCF] rounded-xl px-3 h-11">
              <UserPlus className="w-4 h-4 text-[#8A8076] flex-shrink-0" />
              <input value={outsideDraft} onChange={(e) => setOutsideDraft(e.target.value)} placeholder="Name of someone not on Guía" maxLength={40}
                className="flex-1 min-w-0 bg-transparent outline-none placeholder:text-[#B0A698]" style={{ fontSize: 16 }} />
            </div>
            <button type="submit" className={`h-11 px-4 rounded-xl text-[13px] ${outsideDraft.trim() ? "bg-[#2E2A27] text-[#F7F3EC]" : "bg-[#E4DCCF] text-[#8A8076]"}`}>Add</button>
          </form>
        )}
        {plan && invitees.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-2">
            {invitees.map((p) => (
              <button key={p.id} type="button" onClick={() => setInvitees((x) => x.filter((y) => y.id !== p.id))}
                className="h-10 pl-1.5 pr-3 rounded-full border border-[#A7773F] bg-[#EFE8DC] flex items-center gap-2 text-[13.5px]">
                <Avatar person={p} size={28} />{p.name}<X className="w-3.5 h-3.5 text-[#8A8076]" />
              </button>
            ))}
          </div>
        )}
        {plan && (
          <div className="mt-2.5">
            <div className="flex items-center gap-2 bg-white border border-[#E4DCCF] rounded-xl px-3 h-11">
              <Search className="w-4 h-4 text-[#8A8076]" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Add someone on Guía by name" className="flex-1 min-w-0 bg-transparent text-[14px] outline-none placeholder:text-[#B0A698]" style={{ fontSize: 16 }} />
              {looking && <Loader2 className="w-4 h-4 animate-spin text-[#A7773F]" />}
            </div>
            {found.length > 0 && (
              <div className="mt-1.5 bg-white border border-[#E4DCCF] rounded-xl divide-y divide-[#EFE8DC]">
                {found.map((p) => (
                  <button key={p.id} type="button" onClick={() => pickFound(p)} className="w-full flex items-center gap-2.5 px-3 py-2 text-left">
                    <Avatar person={p} size={28} />
                    <span className="flex-1 text-[14px]">{p.name}</span>
                    <span className="text-[12px] text-[#8A5F2F]">{p.status === "friend" ? "Friend" : "Invite"}</span>
                  </button>
                ))}
              </div>
            )}
            {q.trim().length >= 2 && !looking && !found.length && <p className="text-[12px] text-[#8A8076] mt-1.5">No one on Guía by that name.</p>}
            {invitees.length > 0 && <p className="text-[11.5px] text-[#8A8076] mt-1.5">They'll get the invite. Saying "I'm in" also makes you friends.</p>}
          </div>
        )}
        {s && !friends.length && !plan && (
          <p className="text-[12.5px] text-[#6B625A] mt-2">
            No friends on Guía yet. <button type="button" onClick={() => { close(); nav("/settings#friends"); }} className="text-[#8A5F2F] underline underline-offset-2">Find friends</button>
            {plan ? " or text the plan to someone." : "."}
          </p>
        )}

        {party && (
          <div className="mt-4">
            <p className="text-[12.5px] text-[#6B625A] mb-1.5">Party list <span className="text-[#8A8076]">· shared with Guía guests, who can check things off and add</span></p>
            {partyItems.map((t, i) => (
              <div key={i} className="flex items-center justify-between py-1.5 text-[14px] text-[#2E2A27] border-b border-[#EFE8DC]">{t}
                <button type="button" onClick={() => setPartyItems((x) => x.filter((_, j) => j !== i))} aria-label={`Remove ${t}`} className="p-1 text-[#8A8076]"><X className="w-3.5 h-3.5" /></button>
              </div>
            ))}
            <form onSubmit={(e) => { e.preventDefault(); if (partyDraft.trim()) { setPartyItems((x) => [...x, partyDraft.trim()]); setPartyDraft(""); } }} className="flex gap-2 mt-2">
              <input value={partyDraft} onChange={(e) => setPartyDraft(e.target.value)} placeholder="Cake, juice boxes, piñata…" maxLength={80}
                className="flex-1 min-w-0 bg-white border border-[#E4DCCF] rounded-xl px-3 h-11 outline-none" style={{ fontSize: 16 }} />
              <button type="submit" className={`h-11 px-4 rounded-xl text-[13px] ${partyDraft.trim() ? "bg-[#2E2A27] text-[#F7F3EC]" : "bg-[#E4DCCF] text-[#8A8076]"}`}>Add</button>
            </form>
          </div>
        )}
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={240} placeholder={party ? "Bring swimsuits!" : plan ? "Brunch after church" : "Add a note (optional)"}
          className="mt-4 w-full h-11 px-3.5 rounded-xl border border-[#E4DCCF] bg-white text-[14px] outline-none placeholder:text-[#B0A698]" />

        {err && <p className="text-[12.5px] text-destructive mt-2">{err}</p>}
        {toText ? (
          <button type="button" onClick={() => textOutside(toText)} className="mt-4 w-full h-12 rounded-full bg-[#A7773F] text-white text-[14px]">Text the plan</button>
        ) : <button type="button" disabled={saving} onClick={send} className="mt-4 w-full h-12 rounded-full bg-[#2E2A27] text-[#F7F3EC] text-[14px] flex items-center justify-center gap-2">
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}{plan ? (!picked.length && !invitees.length ? "Save plan" : "Send plan") : "Share"}
        </button>}
        <p className="text-[11.5px] text-[#8A8076] mt-2 text-center">
          {toText ? `Saved. Now text it to ${outsideNames.length <= 2 ? outsideNames.join(" and ") : "everyone not on Guía"}.` : plan ? (outside ? `Next you'll text the plan to ${outsideNames.length <= 2 ? outsideNames.join(" and ") : "them"}.` : "Friends see it in Saved places and on Home, and can tap I'm in.") : "They get the place, photo and links. Your notes and stars stay private."}
        </p>
      </div>
    </div>,
    document.body
  );
}

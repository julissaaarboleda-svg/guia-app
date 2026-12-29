import { useCallback, useEffect, useState } from "react";
import netlifyIdentity from "netlify-identity-widget";
import { MapPin, CalendarPlus, Loader2, Check, X, Home } from "lucide-react";
import Wordmark from "@/components/brand/Wordmark";
import { planByToken, answerPlanToken } from "@/lib/social";

// The page a texted plan's "Answer in Guía" link opens (/p/<token>). No app
// chrome. Signed in to Guía: answer with your account (the plan then shows up in
// your app). Not signed in: answer with your name, no account needed.
const t12 = (t) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(t || "");
  if (!m) return t || "";
  const h = Number(m[1]);
  return `${h % 12 || 12}${m[2] !== "00" ? `:${m[2]}` : ""} ${h < 12 ? "AM" : "PM"}`;
};
const dayText = (d) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) : "Date to be set");
const first = (g) => g.first || String(g.name || "").split(" ")[0];

// Members' plans come back in the app's shape; turn them into the page's shape.
function fromMember(plan) {
  const outside = (plan.outside || []).map((o) => (typeof o === "string" ? { name: o, status: "invited" } : o));
  return {
    host: first(plan.owner), title: plan.title || "", place: plan.place || {}, date: plan.date, time: plan.time, note: plan.note,
    people: [{ name: first(plan.owner), status: "in", host: true }, ...(plan.guests || []).map((g) => ({ name: first(g), status: g.status || "invited" })), ...outside.map((o) => ({ name: first(o), status: o.status || "invited" }))],
  };
}

function mapsUrl(pl) {
  if (pl.maps_url) return pl.maps_url;
  if (pl.place_id) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(pl.name || "")}&query_place_id=${pl.place_id}`;
  return `https://maps.google.com/?q=${encodeURIComponent(`${pl.name || ""} ${pl.address || ""}`)}`;
}

function addToCalendar(v) {
  if (!v.date) return;
  const d = v.date.replace(/-/g, "");
  const m = /^(\d{1,2}):(\d{2})/.exec(v.time || "");
  const esc = (s) => String(s || "").replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, "\\n");
  let when;
  if (m) {
    const start = `${d}T${m[1].padStart(2, "0")}${m[2]}00`;
    const endH = String((Number(m[1]) + 2) % 24).padStart(2, "0");
    when = [`DTSTART:${start}`, `DTEND:${d}T${endH}${m[2]}00`];
  } else {
    const next = new Date(`${v.date}T12:00:00`); next.setDate(next.getDate() + 1);
    when = [`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${next.toISOString().slice(0, 10).replace(/-/g, "")}`];
  }
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Guia//Plan//EN", "BEGIN:VEVENT", `UID:${Date.now()}@myguia.app`, ...when,
    `SUMMARY:${esc(v.title || v.place.name)}`, `LOCATION:${esc(v.place.address)}`, `DESCRIPTION:${esc(`Plan with ${v.host}${v.note ? `. ${v.note}` : ""}`)}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  const a = document.createElement("a");
  a.href = url; a.download = `${(v.place.name || "plan").replace(/[^\w ]+/g, "")}.ics`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export default function PlanInvite({ token }) {
  const [v, setV] = useState(null);
  const [err, setErr] = useState("");
  const [member, setMember] = useState(() => !!netlifyIdentity.currentUser());
  const [mine, setMine] = useState(null); // my answer: "in" | "out" | null
  const [isHost, setIsHost] = useState(false);
  const [name, setName] = useState(() => { try { return localStorage.getItem("guia-plan-name") || ""; } catch { return ""; } });
  const [busy, setBusy] = useState(null);
  const [formErr, setFormErr] = useState("");
  const [merged, setMerged] = useState(false);

  const load = useCallback(async () => {
    setErr("");
    try {
      if (netlifyIdentity.currentUser()) {
        let r = await planByToken(token);
        // Answered by name on this phone, then signed in or joined: carry the answer over.
        let saved = null;
        try { saved = localStorage.getItem(`guia-plan-ans-${token}`); } catch { /* private mode */ }
        if (saved && !r.plan.mine) {
          const [aid, st] = saved.split("|");
          try {
            r = await answerPlanToken(token, st === "out" ? "out" : "in", aid);
            setMerged(true);
            localStorage.removeItem(`guia-plan-ans-${token}`);
          } catch { /* they can still tap an answer */ }
        }
        setV(fromMember(r.plan)); setMine(r.myStatus); setIsHost(!!r.plan.mine); setMember(true);
      } else {
        const res = await fetch(`/.netlify/functions/plan-public?t=${encodeURIComponent(token)}`);
        const j = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(j.error || "Couldn't open this plan.");
        setV(j); setMember(false);
      }
    } catch (e) { setErr(e.message || "Couldn't open this plan."); }
  }, [token]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const on = () => { netlifyIdentity.close(); load(); };
    netlifyIdentity.on("login", on);
    return () => netlifyIdentity.off("login", on);
  }, [load]);

  const answer = async (status) => {
    setFormErr("");
    if (!member && !name.trim()) { setFormErr("Add your name so they know who's coming."); return; }
    setBusy(status);
    try {
      if (member) {
        let merge = null;
        try { merge = (localStorage.getItem(`guia-plan-ans-${token}`) || "").split("|")[0] || null; } catch { /* private mode */ }
        const r = await answerPlanToken(token, status, merge || undefined);
        setV(fromMember(r.plan)); setMine(r.myStatus);
        if (merge) { setMerged(true); try { localStorage.removeItem(`guia-plan-ans-${token}`); } catch { /* */ } }
      } else {
        const res = await fetch("/.netlify/functions/plan-public", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ t: token, name: name.trim(), status }) });
        const j = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(j.error || "Couldn't save your answer.");
        setV(j); setMine(status);
        try { localStorage.setItem("guia-plan-name", name.trim()); if (j.you?.id) localStorage.setItem(`guia-plan-ans-${token}`, `${j.you.id}|${status}`); } catch { /* private mode */ }
      }
    } catch (e) { setFormErr(e.message || "Couldn't save your answer."); }
    setBusy(null);
  };

  const going = v ? v.people.filter((p) => p.status === "in") : [];
  const invited = v ? v.people.filter((p) => p.status === "invited") : [];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="max-w-md mx-auto px-5 pt-6 pb-2 flex items-center justify-between">
        <a href="https://myguia.app"><Wordmark className="h-7 w-auto" /></a>
        {member && <a href="/" className="text-[13px] text-muted-foreground hover:text-foreground">Open Guía</a>}
      </header>
      <main className="max-w-md mx-auto px-5 pb-12">
        {err ? (
          <div className="mt-16 text-center">
            <p className="font-heading text-2xl mb-2">This plan isn't available</p>
            <p className="text-sm text-muted-foreground">{err}</p>
          </div>
        ) : !v ? (
          <div className="mt-24 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
        ) : (
          <>
            <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground mt-4 mb-3">{isHost ? "Your plan" : `Plan from ${v.host}`}</p>
            {v.place.photo_url
              ? <img src={v.place.photo_url} alt="" className="w-full h-40 object-cover rounded-2xl mb-4 bg-secondary" />
              : v.place.custom && <div className="w-full h-28 rounded-2xl mb-4 bg-[#F3EDE6] flex items-center justify-center"><Home className="w-8 h-8 text-[#A7773F]" strokeWidth={1.5} /></div>}
            <h1 className="font-heading text-[34px] leading-[1.05]">{v.title || v.place.name}</h1>
            <p className="text-[14px] text-muted-foreground mt-1.5">{dayText(v.date)}{v.time ? ` · ${t12(v.time)}` : ""}</p>
            {v.title && v.place.name && v.place.name !== v.title && v.place.name !== "A place" && <p className="text-[14px] text-foreground">{v.place.name}</p>}
            {v.place.address && <p className="text-[14px] text-muted-foreground">{v.place.address}</p>}
            {v.note && <p className="text-[14px] mt-3 italic font-heading text-[17px]">“{v.note}”</p>}

            <div className="mt-5 flex items-center gap-1.5 flex-wrap">
              {v.people.map((p, i) => (
                <span key={`${p.name}-${i}`} title={p.name} className={`w-8 h-8 rounded-full inline-flex items-center justify-center text-[12px] font-medium ${p.status === "in" ? "bg-[#3A352F] text-[#FAF9F6]" : p.status === "out" ? "bg-secondary text-muted-foreground line-through" : "bg-[#E8E2DA] text-[#3A352F]"}`}>{p.name[0]}</span>
              ))}
            </div>
            <p className="text-[13px] text-muted-foreground mt-2">
              {going.length ? `Going: ${going.map((p) => p.name).join(", ")}` : "No one's confirmed yet"}
              {invited.length ? ` · Invited: ${invited.map((p) => p.name).join(", ")}` : ""}
            </p>

            {!isHost && member && (
              <div className="mt-6">
                <p id="pn-err" aria-live="polite" className="text-[13px] text-rose-600 mb-2">{formErr}</p>
                {mine && <p aria-live="polite" className="text-[14px] mb-3 flex items-center gap-1.5">{mine === "in" ? <><Check className="w-4 h-4 text-[#7D8A53]" /> You're in{merged ? ". We matched your earlier answer to your account" : ""}. {v.host} will see it.</> : <><X className="w-4 h-4 text-muted-foreground" /> You can't make it. {v.host} will see it.</>}</p>}
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={() => answer("in")} disabled={!!busy} className="rounded-full py-3 text-[15px] font-medium flex items-center justify-center gap-1.5 bg-[#3A352F] text-[#FAF9F6]">
                    {busy === "in" && <Loader2 className="w-4 h-4 animate-spin" />}{mine === "in" ? "You're in" : "I'm in"}
                  </button>
                  <button onClick={() => answer("out")} disabled={!!busy} className={`rounded-full py-3 text-[15px] border flex items-center justify-center gap-1.5 ${mine === "out" ? "border-foreground" : "border-border"}`}>
                    {busy === "out" && <Loader2 className="w-4 h-4 animate-spin" />}Can't make it
                  </button>
                </div>
              </div>
            )}

            {!isHost && !member && (
              <div className="mt-6">
                <div className="bg-card border border-border/70 rounded-2xl p-4 text-center">
                  <p className="font-heading text-[20px] leading-tight">On Guía?</p>
                  <p className="text-[12.5px] text-muted-foreground mt-0.5 mb-3">Sign in so your answer shows up in your app.</p>
                  <button onClick={() => netlifyIdentity.open("login")} className="w-full rounded-full py-3 text-[15px] font-medium bg-[#3A352F] text-[#FAF9F6]">Sign in to answer</button>
                </div>
                <div className="flex items-center gap-3 my-4 text-[12px] text-muted-foreground"><span className="flex-1 h-px bg-border" />or answer with your name<span className="flex-1 h-px bg-border" /></div>
                <label htmlFor="pn" className="sr-only">Your first name</label>
                <input id="pn" value={name} onChange={(e) => { setName(e.target.value); setFormErr(""); }} maxLength={40} placeholder="First name" aria-describedby="pn-err"
                  className="w-full bg-card border border-border rounded-xl px-3.5 py-3 text-[15px] outline-none focus:border-foreground/40 mb-2" />
                <p id="pn-err" aria-live="polite" className="text-[13px] text-rose-600 mb-2">{formErr}</p>
                {mine && <p aria-live="polite" className="text-[14px] mb-3 flex items-center gap-1.5">{mine === "in" ? <><Check className="w-4 h-4 text-[#7D8A53]" /> You're in. {v.host} will see it.</> : <><X className="w-4 h-4 text-muted-foreground" /> You can't make it. {v.host} will see it.</>}</p>}
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={() => answer("in")} disabled={!!busy} className={`rounded-full py-3 text-[15px] border flex items-center justify-center gap-1.5 ${mine === "in" ? "border-foreground bg-[#3A352F] text-[#FAF9F6]" : "border-border"}`}>
                    {busy === "in" && <Loader2 className="w-4 h-4 animate-spin" />}I'm in
                  </button>
                  <button onClick={() => answer("out")} disabled={!!busy} className={`rounded-full py-3 text-[15px] border flex items-center justify-center gap-1.5 ${mine === "out" ? "border-foreground" : "border-border"}`}>
                    {busy === "out" && <Loader2 className="w-4 h-4 animate-spin" />}Can't make it
                  </button>
                </div>
              </div>
            )}

            <div className="mt-5 flex items-center justify-center gap-5 text-[13px] text-muted-foreground">
              {(!v.place.custom || v.place.address) && <a href={mapsUrl(v.place)} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 hover:text-foreground"><MapPin className="w-4 h-4" />Directions</a>}
              {v.date && <button onClick={() => addToCalendar(v)} className="flex items-center gap-1.5 hover:text-foreground"><CalendarPlus className="w-4 h-4" />Add to calendar</button>}
            </div>

            {!member && v.bring?.length > 0 && (() => {
              // The bring list: once they've answered by name, they can claim something.
              let me = null;
              try { me = (localStorage.getItem(`guia-plan-ans-${token}`) || "").split("|")[0] || null; } catch { /* private mode */ }
              const claim = async (id, value) => {
                try {
                  const res = await fetch("/.netlify/functions/plan-public", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ t: token, claim: id, as: me, value }) });
                  const j = await res.json();
                  if (!res.ok) { window.alert(j.error || "Couldn't save that."); return; }
                  setV((x) => ({ ...x, bring: j.bring }));
                } catch { window.alert("Couldn't save that. Check your connection."); }
              };
              return (
                <div className="mt-6 rounded-2xl border border-border bg-card px-4 py-3 text-left">
                  <p className="text-[10.5px] tracking-[0.16em] uppercase text-muted-foreground">Bring list</p>
                  {v.bring.map((b) => (
                    <div key={b.id} className="flex items-center gap-2 py-2 border-t border-border/50 first:border-t-0 text-[14px]">
                      <span className="flex-1">{b.text}</span>
                      {b.claimed
                        ? (b.claimedId && b.claimedId === me
                          ? <button type="button" onClick={() => claim(b.id, false)} className="text-[12.5px] text-muted-foreground">You're bringing it · undo</button>
                          : <span className="text-[12.5px] text-muted-foreground">{b.claimed}</span>)
                        : me ? <button type="button" onClick={() => claim(b.id, true)} className="text-[12.5px] text-[#8A5F27]">I'll bring it</button>
                          : <span className="text-[12px] text-muted-foreground">Answer first</span>}
                    </div>
                  ))}
                </div>
              );
            })()}

            {!member && (
              <div className="mt-10 border-t border-border pt-6 text-center">
                <p className="text-[10.5px] tracking-[0.16em] uppercase text-muted-foreground mb-1.5">Made with Guía</p>
                <p className="font-heading text-[22px] leading-tight">Everything that matters, <em>in one place.</em></p>
                <p className="text-[13px] text-muted-foreground mt-1.5">Plans with friends, places to try, trips and more.</p>
                <button onClick={() => netlifyIdentity.open("signup")} className="w-full mt-4 rounded-full py-3 text-[15px] font-medium bg-[#3A352F] text-[#FAF9F6]">Try Guía free</button>
                {mine && <p className="text-[12px] text-muted-foreground mt-2">Your answer comes with you.</p>}
                <a href="https://myguia.app" className="inline-block text-[12px] text-muted-foreground underline underline-offset-2 mt-3">Learn more</a>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}

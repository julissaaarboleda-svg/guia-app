import Wordmark from "@/components/brand/Wordmark";
import { useEffect, useRef, useState } from "react";
import { format, parseISO, formatDistanceToNow, differenceInCalendarDays } from "date-fns";
import { MapPin, PlaneLanding, CheckCircle2, Mail, Send, Loader2, Plane, Building2, Utensils, Camera, ArrowLeft, Sun } from "lucide-react";
import { loadLeaflet } from "@/components/travel/memories/TripRouteMap";
import { fetchFollow, followPhoto, subscribeFollow, confirmFollow, unsubscribeFollow, unfollowTrip } from "@/lib/follow";
import { ent } from "@/lib/freshEntities";
import { TILE_URL, TILE_ATTRIBUTION, TILE_MAX_ZOOM, MAP_TILE_FILTER } from "@/lib/mapTiles";

// The page family opens from a shared link — no account, no app needed.
// It shows only what the traveler chose to share: the plan and check-ins.

const t12 = (t) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(t || "");
  if (!m) return "";
  const h = Number(m[1]);
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
};
const KIND_ICON = { flight: Plane, hotel: Building2, restaurant: Utensils };
const labelIcon = (l) => (/landed/i.test(l) ? PlaneLanding : /good/i.test(l) ? CheckCircle2 : MapPin);

function RouteMap({ checkins }) {
  const box = useRef(null);
  const pts = checkins.filter((c) => Number.isFinite(c.lat) && Number.isFinite(c.lng));
  useEffect(() => {
    if (!pts.length) return;
    let map;
    let alive = true;
    loadLeaflet().then((L) => {
      if (!alive || !box.current) return;
      map = L.map(box.current, { zoomControl: false, attributionControl: true, scrollWheelZoom: false });
      L.tileLayer(TILE_URL, { attribution: TILE_ATTRIBUTION, maxZoom: TILE_MAX_ZOOM }).addTo(map);
      map.getPanes().tilePane.style.filter = MAP_TILE_FILTER;
      const ll = pts.map((c) => [c.lat, c.lng]);
      if (ll.length > 1) L.polyline(ll, { color: "#A7773F", weight: 3, opacity: 0.85, dashArray: "6 6" }).addTo(map);
      pts.forEach((c, i) => {
        const latest = i === pts.length - 1;
        L.circleMarker([c.lat, c.lng], { radius: latest ? 8 : 6, color: "#FFFFFF", weight: 2, fillColor: latest ? "#3A352F" : "#A7773F", fillOpacity: 1 })
          .bindTooltip(c.place || c.label, { direction: "top", offset: [0, -6] })
          .addTo(map);
      });
      if (ll.length > 1) map.fitBounds(ll, { padding: [28, 28], maxZoom: 13 });
      else map.setView(ll[0], 13);
      setTimeout(() => map?.invalidateSize(), 50);
    }).catch(() => {});
    return () => { alive = false; map?.remove(); };
  }, [pts.map((c) => `${c.lat},${c.lng}`).join("|")]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!pts.length) return null;
  return <div ref={box} className="w-full h-[190px] bg-[#DCD5C8]" role="img" aria-label="Map of check-ins" />;
}

function StopPhoto({ token, index }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let alive = true;
    followPhoto(token, index).then((r) => { if (alive && r?.url) setUrl(r.url); });
    return () => { alive = false; };
  }, [token, index]);
  return url
    ? <img src={url} alt="" className="w-11 h-11 rounded-[10px] object-cover flex-shrink-0" />
    : <div className="w-11 h-11 rounded-[10px] bg-[#E9E1D4] flex-shrink-0" />;
}

// Signing up only sends a confirm link; updates start once they tap it in their inbox.
function Subscribe({ token, name }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState("idle"); // idle | busy | sent
  const [err, setErr] = useState("");
  const who = name || "they";
  const checks = name ? "checks" : "check";
  if (state === "sent") {
    return (
      <div role="status" className="mt-4 rounded-2xl bg-[#3A352F] text-[#FAF9F6] px-4 py-4">
        <p className="text-[13px] flex items-center gap-1.5 font-medium"><Send className="w-4 h-4" strokeWidth={1.8} /> Check your inbox</p>
        <p className="text-[13px] leading-relaxed text-[#E3DCD3] mt-1.5">
          We sent a link to <span className="text-[#FAF9F6] font-medium break-all">{email.trim()}</span>. Tap <span className="text-[#FAF9F6]">Yes, send me updates</span> in that email and you're all set.
        </p>
        <p className="text-[12px] text-[#CFC6BB] mt-1.5">Nothing is sent to this address until then.</p>
        <button type="button" onClick={() => setState("idle")} className="mt-1 h-10 text-[13px] underline underline-offset-[3px]">Use a different email</button>
      </div>
    );
  }
  const submit = async () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setErr("Enter a valid email."); return; }
    setState("busy"); setErr("");
    try { await subscribeFollow(token, email.trim()); setState("sent"); }
    catch (x) { setErr(x.message); setState("idle"); }
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="mt-4 rounded-2xl bg-[#3A352F] text-[#FAF9F6] px-4 py-4">
      <p className="text-[13px] flex items-center gap-1.5 font-medium"><Mail className="w-4 h-4" strokeWidth={1.8} /> Get an email when {who} {checks} in</p>
      <label htmlFor="follow-email" className="block text-[12px] text-[#E3DCD3] mt-2.5">Your email</label>
      <input id="follow-email" value={email} onChange={(e) => { setEmail(e.target.value); setErr(""); }} type="email" inputMode="email" autoComplete="email" placeholder="you@example.com"
        className="mt-1 w-full rounded-xl bg-[#FAF9F6] text-[#3A352F] px-3 h-11 text-[16px] outline-none" />
      <button type="button" onClick={submit} disabled={state === "busy"} className="mt-2 w-full h-11 rounded-full bg-[#FAF9F6] text-[#3A352F] text-[14px] font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-70">
        {state === "busy" && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Send me a confirm link
      </button>
      {err && <p className="text-[12px] text-[#F2C9B8] mt-1.5">{err}</p>}
      <p className="text-[12px] leading-snug text-[#E3DCD3] mt-2">We'll email you a link first. Updates start only after you tap it.</p>
    </form>
  );
}

// Arriving from the confirm email ("Yes, send me updates") or "Stop these emails".
function LinkAction({ token, name }) {
  const [msg, setMsg] = useState(null); // { ok, text }
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const confirm = q.get("confirm");
    const unsub = q.get("unsub");
    const code = q.get("c") || "";
    if (!confirm && !unsub) return;
    const clear = () => { try { window.history.replaceState(null, "", window.location.pathname); } catch { /* ignore */ } };
    const run = confirm
      ? confirmFollow(token, confirm, q.get("ts"), code).then(() => ({ ok: true, text: `You're all set. You'll get an email when ${name || "they"} ${name ? "checks" : "check"} in.` }))
      : unsubscribeFollow(token, unsub, code).then(() => ({ ok: true, text: "Done. You won't get any more emails about this trip." }));
    run.then((m) => { setMsg(m); clear(); }).catch((e) => setMsg({ ok: false, text: e.message }));
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!msg) return null;
  return (
    <div role="status" className={`mt-4 rounded-2xl px-4 py-3 text-[13px] flex items-start gap-2 ${msg.ok ? "bg-[#E8EDDD] text-[#3F4A24]" : "bg-[#F6E6DF] text-[#7A3B22]"}`}>
      {msg.ok && <CheckCircle2 className="w-4 h-4 mt-0.5 flex-shrink-0" strokeWidth={1.8} />}
      <span>{msg.text}</span>
    </div>
  );
}

export default function FamilyFollow({ token, inApp = false, onBack }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    const load = () => fetchFollow(token).then((d) => alive && setData(d)).catch((e) => alive && setError(e.message));
    load();
    const t = setInterval(load, 120000); // fresh check-ins every couple of minutes
    return () => { alive = false; clearInterval(t); };
  }, [token]);

  useEffect(() => { if (data?.title) document.title = `${data.name ? `${data.name} · ` : ""}${data.title}`; }, [data]);

  if (error) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center px-6 text-center">
        <div>
          <Wordmark className="h-7 w-auto mx-auto" />
          <p className="font-heading text-[22px] text-foreground mt-2">This trip isn't being shared</p>
          <p className="text-[13px] text-muted-foreground mt-1">The link may have been turned off.</p>
        </div>
      </div>
    );
  }
  if (!data) return <div className="min-h-screen bg-background flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>;

  const today = format(new Date(), "yyyy-MM-dd");
  const checkins = (data.checkins || []).slice().sort((a, b) => a.at.localeCompare(b.at));
  const latest = checkins[checkins.length - 1];
  const earlier = checkins.slice(0, -1).reverse().slice(0, 10);
  let idx = 0;
  const days = (data.days || []).map((d) => ({ ...d, items: (d.items || []).map((it) => ({ ...it, i: idx++ })) }));
  const todayDay = days.find((d) => d.date === today);
  const coming = days.filter((d) => d.date > today).slice(0, 6);
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
  const done = (t) => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ""); return m ? Number(m[1]) * 60 + Number(m[2]) < nowMin - 60 : false; };

  let when = "";
  if (data.start) {
    const s = parseISO(data.start);
    const e = data.end ? parseISO(data.end) : s;
    const n = differenceInCalendarDays(new Date(), s);
    const total = differenceInCalendarDays(e, s) + 1;
    when = n < 0 ? `Leaves in ${-n} day${n === -1 ? "" : "s"}` : n < total ? `Day ${n + 1} of ${total}` : "Back home";
  }
  const range = data.start ? `${format(parseISO(data.start), "MMM d")}${data.end && data.end !== data.start ? ` – ${format(parseISO(data.end), parseISO(data.end).getMonth() === parseISO(data.start).getMonth() ? "d" : "MMM d")}` : ""}` : "";

  return (
    <div className="min-h-screen bg-background">
      <div className={`max-w-md mx-auto px-4 ${inApp ? "pt-4" : "pt-8"} pb-12 text-foreground`}>
        {inApp
          ? <button onClick={onBack} className="inline-flex items-center gap-1 font-body text-[13px] text-muted-foreground"><ArrowLeft className="w-4 h-4" /> Journeys</button>
          : <Wordmark className="h-7 w-auto mx-auto" />}
        <h1 className="font-heading text-[28px] leading-tight mt-3">{data.name ? `${data.name} in ${data.country || data.title}` : data.title}</h1>
        <p className="text-[12.5px] text-muted-foreground">{[range, (data.cities || []).slice(0, 3).join(" · "), when].filter(Boolean).join(" · ")}</p>
        {!inApp && <LinkAction token={token} name={data.name} />}

        {latest ? (
          <div className="bg-card border border-border rounded-2xl mt-4 overflow-hidden">
            {latest.photo_url && <img src={latest.photo_url} alt="" className="w-full max-h-80 object-cover" />}
            <div className="px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[15px] font-medium flex items-center gap-1.5">
                  {(() => { const I = labelIcon(latest.label); return <I className="w-4 h-4 text-[#8F7E74]" strokeWidth={1.8} />; })()}
                  {latest.label}
                </span>
                <span className="text-[11.5px] text-muted-foreground">{formatDistanceToNow(new Date(latest.at), { addSuffix: true })}</span>
              </div>
              {latest.place && <p className="text-[12.5px] text-muted-foreground">{latest.place}</p>}
              {latest.note && <p className="font-heading italic text-[15px] mt-1">"{latest.note}"</p>}
            </div>
          </div>
        ) : (
          <div className="bg-card border border-border rounded-2xl mt-4 px-4 py-4 text-[13px] text-muted-foreground">
            No check-ins yet. They'll show up here.
          </div>
        )}

        {checkins.some((c) => Number.isFinite(c.lat)) && (
          <>
            <p className="text-[10.5px] tracking-[0.12em] uppercase text-muted-foreground mt-5 mb-1.5 px-1">{data.name ? `${data.name}'s` : "The"} trip so far</p>
            <div className="bg-card border border-border rounded-2xl overflow-hidden"><RouteMap checkins={checkins} /></div>
          </>
        )}

        {todayDay?.items?.length > 0 && (
          <>
            <p className="text-[10.5px] tracking-[0.12em] uppercase text-muted-foreground mt-5 mb-1.5 px-1">Today's plan</p>
            <div className="bg-card border border-border rounded-2xl divide-y divide-border/60">
              {todayDay.items.map((it) => {
                const Icon = KIND_ICON[it.kind] || Camera;
                const past = done(it.time);
                return (
                  <div key={it.i} className="flex items-center gap-3 px-3 py-2.5">
                    {it.hidden ? <div className="w-11 h-11 rounded-[10px] bg-[#F2EAE0] flex items-center justify-center flex-shrink-0"><Icon className="w-4 h-4 text-[#A7773F]" strokeWidth={1.7} /></div> : <StopPhoto token={token} index={it.i} />}
                    <div className="flex-1 min-w-0">
                      <p className={`text-[13.5px] truncate ${past ? "line-through text-muted-foreground" : ""}`}>{it.label}</p>
                      <p className="text-[11.5px] text-muted-foreground truncate">{[t12(it.time), it.sub].filter(Boolean).join(" · ")}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {earlier.length > 0 && (
          <>
            <p className="text-[10.5px] tracking-[0.12em] uppercase text-muted-foreground mt-5 mb-1.5 px-1">Earlier check-ins</p>
            <div className="bg-card border border-border rounded-2xl divide-y divide-border/60">
              {earlier.map((c) => {
                const I = labelIcon(c.label);
                return (
                  <div key={c.id} className="flex items-start gap-3 px-3.5 py-2.5">
                    <I className="w-4 h-4 mt-0.5 text-[#A7773F] flex-shrink-0" strokeWidth={1.8} />
                    <div className="flex-1 min-w-0">
                      <p className="text-[13.5px]">{c.label}</p>
                      <p className="text-[11.5px] text-muted-foreground truncate">{[c.place, c.note ? `"${c.note}"` : ""].filter(Boolean).join(" · ")}</p>
                    </div>
                    <span className="text-[11px] text-muted-foreground flex-shrink-0">{format(new Date(c.at), "EEE h:mm a")}</span>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {coming.length > 0 && (
          <>
            <p className="text-[10.5px] tracking-[0.12em] uppercase text-muted-foreground mt-5 mb-1.5 px-1">Coming up</p>
            <div className="bg-card border border-border rounded-2xl divide-y divide-border/60">
              {coming.map((d) => (
                <div key={d.date} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-[13px]">
                  <span className="flex-shrink-0">{format(parseISO(d.date), "EEE, MMM d")}</span>
                  <span className="text-muted-foreground truncate text-right">{(d.items || []).map((x) => x.label).slice(0, 2).join(" · ") || "Free day"}</span>
                </div>
              ))}
            </div>
          </>
        )}

        {inApp ? (
          <button
            onClick={async () => {
              await unfollowTrip(token).catch(() => {});
              const list = await ent.FollowedTrip.list().catch(() => []);
              for (const r of (list || []).filter((x) => x.token === token)) await ent.FollowedTrip.delete(r.id).catch(() => {});
              onBack?.();
            }}
            className="w-full mt-5 font-body text-[13px] text-[#8F6368]"
          >
            Stop following
          </button>
        ) : (
          <>
            <a href={`/travel?follow=${token}`} className="mt-4 flex items-center gap-2 rounded-2xl border border-border bg-card px-4 py-3 text-[13px] text-foreground">
              <Sun className="w-4 h-4 text-[#A7773F]" strokeWidth={1.8} />
              <span className="flex-1">Have Guía? <span className="font-medium">Follow in the app</span></span>
              <span className="text-muted-foreground">›</span>
            </a>
            <Subscribe token={token} name={data.name} />
          </>
        )}
        <p className="text-center text-[11px] text-muted-foreground mt-4">Only shows what {data.name || "the traveler"} shares. No live tracking.</p>
      </div>
    </div>
  );
}

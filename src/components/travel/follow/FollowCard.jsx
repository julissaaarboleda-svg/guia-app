import { useState, useRef, useEffect } from "react";
import { toast } from "sonner";
import { Users, PlaneLanding, MapPin, ChevronRight, X, Share2, Copy, Camera, Loader2, Trash2, MessageCircle, Mail, Sun } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { ent } from "@/lib/freshEntities";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import {
  CHECKIN_LABELS, newFollowToken, followLink, publishFollow, checkInFollow, stopFollow, currentPosition, placeName,
  followOwnerInfo, removeFollowSignup, isPhone, cleanPhone, prettyPhone, openTextMessage, checkinText,
} from "@/lib/follow";

const Toggle = ({ on, onChange, label, sub }) => (
  <button type="button" onClick={() => onChange(!on)} className="w-full flex items-center justify-between gap-3 px-3.5 py-3 text-left">
    <span>
      <span className="block font-body text-[13.5px] text-foreground">{label}</span>
      {sub && <span className="block font-body text-[11.5px] text-muted-foreground">{sub}</span>}
    </span>
    <span className={`relative w-10 h-6 rounded-full flex-shrink-0 transition-colors ${on ? "bg-[#3A352F]" : "bg-[#E7D9C6]"}`}>
      <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all ${on ? "left-[18px]" : "left-0.5"}`} />
    </span>
  </button>
);

function Sheet({ title, sub, onClose, children }) {
  return (
    <div className="fixed inset-0 z-[70] bg-black/40 flex items-end md:items-center justify-center" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full md:max-w-md bg-background rounded-t-3xl md:rounded-3xl max-h-[88vh] overflow-y-auto px-5 pt-4" style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 20px)" }}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-heading text-[20px] text-foreground leading-tight">{title}</h2>
            {sub && <p className="font-body text-[12.5px] text-muted-foreground mt-0.5">{sub}</p>}
          </div>
          <button onClick={onClose} aria-label="Close" className="p-1 text-muted-foreground"><X className="w-5 h-5" /></button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

// "Following from home": a private, view-only link with your plan and check-ins.
// embedded: drawn inside the trip's People card (no card of its own).
export default function FollowCard({ trip, onUpdate, embedded = false }) {
  const { user } = useAuth();
  const ownerName = user?.full_name || "";
  const f = trip.follow || {};
  const on = !!f.enabled && !!f.token;
  const [settings, setSettings] = useState(false);
  const [checkin, setCheckin] = useState(null); // { label }
  const [busy, setBusy] = useState(false);

  const saveFollow = async (next, publish = true) => {
    const follow = { ...f, ...next };
    const updated = await ent.Trip.update(trip.id, { follow });
    const t = { ...trip, ...(updated || {}), follow };
    onUpdate(t);
    if (publish && follow.enabled && follow.token) await publishFollow(t, ownerName).catch((e) => toast.error(e.message));
    return t;
  };

  const turnOn = async () => {
    setBusy(true);
    try {
      await saveFollow({ enabled: true, token: f.token || newFollowToken(), show_hotels: f.show_hotels ?? true, show_full_plan: f.show_full_plan ?? true, followers: f.followers || [], checkins: f.checkins || [] });
      setSettings(true);
    } catch (e) { toast.error(e.message || "Couldn't turn it on"); }
    finally { setBusy(false); }
  };

  // Keep the family page in step with the plan as you edit it.
  const planKey = JSON.stringify(trip.itinerary || []).length + ":" + (trip.updated_date || "");
  useEffect(() => {
    if (!on) return;
    const t = setTimeout(() => { publishFollow(trip, ownerName).catch(() => {}); }, 1500);
    return () => clearTimeout(t);
  }, [on, planKey, ownerName]); // eslint-disable-line react-hooks/exhaustive-deps

  const last = (f.checkins || [])[(f.checkins || []).length - 1];
  const people = f.followers || [];
  const texters = people.filter((x) => x.phone);
  const [appFollowers, setAppFollowers] = useState([]);
  const [signups, setSignups] = useState([]); // people who signed up by email from the link
  useEffect(() => {
    if (!on) return;
    let alive = true;
    followOwnerInfo(f.token).then((r) => { if (alive) { setAppFollowers(r?.app_followers || []); setSignups(r?.signups || []); } }).catch(() => {});
    return () => { alive = false; };
  }, [on, f.token, settings]);
  const confirmedSignups = signups.filter((s) => s.confirmed);
  const followers = [...people.map((x) => x.name || x.email || prettyPhone(x.phone)), ...appFollowers.map((x) => x.name || "Someone"), ...confirmedSignups.map((s) => s.email.split("@")[0])];

  if (!on) {
    return (
      <button onClick={turnOn} disabled={busy} className={`w-full flex items-center gap-2.5 text-left disabled:opacity-60 ${embedded ? "py-0.5" : "bg-card border border-border rounded-2xl px-3.5 py-3"}`}>
        <Users className="w-4 h-4 text-[#A7773F] flex-shrink-0" strokeWidth={1.8} />
        <span className="flex-1 min-w-0">
          <span className="block font-body text-[13.5px] text-foreground">Let family follow from home</span>
          <span className="block font-body text-[11.5px] text-muted-foreground">They see your plan and check-ins · view only. No live tracking.</span>
        </span>
        {busy ? <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" /> : <ChevronRight className="w-4 h-4 text-muted-foreground/60" />}
      </button>
    );
  }

  return (
    <>
      <div className={embedded ? "" : "bg-card border border-border rounded-2xl px-3.5 py-3"}>
        <div className="flex items-center justify-between gap-2">
          {embedded
            ? <span className="text-[10.5px] font-semibold tracking-[0.14em] uppercase text-muted-foreground">Following from home</span>
            : <span className="font-body text-[13.5px] font-medium text-foreground flex items-center gap-1.5"><Users className="w-4 h-4 text-[#A7773F]" strokeWidth={1.8} /> Family can follow</span>}
          <button onClick={() => setSettings(true)} className="font-body text-[12px] text-[#A7773F]">Share link</button>
        </div>
        <p className="font-body text-[11.5px] text-muted-foreground mt-0.5">
          {followers.length ? `${followers.slice(0, 3).join(", ")}${followers.length > 3 ? ` +${followers.length - 3}` : ""} ${followers.length === 1 ? "is" : "are"} following` : (embedded ? "Family sees your plan and check-ins · view only" : "Anyone with the link can see your plan and check-ins")}
        </p>
        <div className="flex gap-1.5 mt-2.5">
          <button onClick={() => setCheckin({ label: "Landed safe" })} className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 rounded-full bg-[#3A352F] text-[#FAF9F6] font-body text-[12.5px]">
            <PlaneLanding className="w-3.5 h-3.5" strokeWidth={1.8} /> Landed safe
          </button>
          <button onClick={() => setCheckin({ label: "I'm here" })} className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 rounded-full border border-border text-foreground font-body text-[12.5px]">
            <MapPin className="w-3.5 h-3.5" strokeWidth={1.8} /> I'm here
          </button>
        </div>
        {last && (
          <p className="font-body text-[11.5px] text-muted-foreground mt-2 truncate">
            Last check-in: {last.label}{last.place ? ` · ${last.place}` : ""} · {formatDistanceToNow(new Date(last.at), { addSuffix: true })}
          </p>
        )}
      </div>

      {settings && <FollowSettings trip={trip} f={f} appFollowers={appFollowers} signups={signups} setSignups={setSignups} onClose={() => setSettings(false)} saveFollow={saveFollow} />}
      {checkin && (
        <CheckInSheet
          initialLabel={checkin.label}
          texters={texters}
          inGuia={appFollowers.length}
          onClose={() => setCheckin(null)}
          onDone={async (c) => {
            const follow = { ...f, checkins: [...(f.checkins || []), c].slice(-60) };
            const updated = await ent.Trip.update(trip.id, { follow });
            const t = { ...trip, ...(updated || {}), follow };
            onUpdate(t);
            const res = await checkInFollow(t, ownerName, c);
            setCheckin(null);
            const told = [res?.mail?.pushed ? `${res.mail.pushed} alerted in Guía` : "", res?.mail?.sent ? `emailed ${res.mail.sent}` : ""].filter(Boolean).join(" · ");
            toast.success(told ? `Checked in · ${told}` : "Checked in");
            if (texters.length) openTextMessage(texters.map((x) => x.phone), checkinText(c, followLink(f.token)));
          }}
        />
      )}
    </>
  );
}

function FollowSettings({ trip, f, appFollowers = [], signups = [], setSignups, onClose, saveFollow }) {
  const link = followLink(f.token);
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [adding, setAdding] = useState(false);

  const share = async () => {
    // Family with Guía open the link and tap Follow; everyone else just views it.
    const text = `Follow my trip${trip.title ? `, ${trip.title},` : ""} on Guía`;
    try {
      if (navigator.share) { await navigator.share({ title: trip.title || "My trip", text, url: link }); return; }
    } catch { return; }
    try { await navigator.clipboard.writeText(link); toast.success("Link copied"); } catch { toast.error("Couldn't copy the link"); }
  };

  const add = async () => {
    const v = contact.trim();
    let person;
    if (isPhone(v)) person = { name: name.trim(), phone: cleanPhone(v) };
    else if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) person = { name: name.trim(), email: v.toLowerCase() };
    else { toast.error("Enter a phone number or an email"); return; }
    const same = (x) => (person.phone && x.phone === person.phone) || (person.email && x.email === person.email);
    await saveFollow({ followers: [...(f.followers || []).filter((x) => !same(x)), person] });
    setName(""); setContact(""); setAdding(false);
  };
  const keyOf = (p) => p.phone || p.email;

  return (
    <Sheet title="Following from home" sub="Family sees your plan and check-ins, view only. Never live tracking." onClose={onClose}>
      <div className="flex gap-2">
        <div className="flex-1 min-w-0 bg-[#F4EFE7] rounded-xl px-3 h-10 flex items-center font-body text-[12.5px] text-muted-foreground truncate">{link.replace(/^https?:\/\//, "")}</div>
        <button onClick={share} className="h-10 px-3.5 rounded-xl bg-[#3A352F] text-[#FAF9F6] font-body text-[13px] inline-flex items-center gap-1.5">
          {navigator.share ? <Share2 className="w-4 h-4" /> : <Copy className="w-4 h-4" />} {navigator.share ? "Share" : "Copy"}
        </button>
      </div>

      <p className="text-[10.5px] tracking-[0.12em] uppercase text-muted-foreground mt-5 mb-1.5 px-1">Tell them when I check in</p>
      <div className="bg-card border border-border rounded-2xl divide-y divide-border/60">
        {(f.followers || []).map((p) => (
          <div key={keyOf(p)} className="flex items-center gap-2 px-3.5 py-2.5">
            <span className="flex-1 min-w-0">
              <span className="block font-body text-[13.5px] text-foreground truncate">{p.name || (p.phone ? prettyPhone(p.phone) : p.email)}</span>
              {p.name && <span className="block font-body text-[11.5px] text-muted-foreground truncate">{p.phone ? prettyPhone(p.phone) : p.email}</span>}
            </span>
            {p.phone
              ? <span className="inline-flex items-center gap-1 font-body text-[11px] px-2 py-0.5 rounded-full bg-[#F2EAE0] text-[#8A5E2C]"><MessageCircle className="w-3 h-3" /> Text</span>
              : <span className="inline-flex items-center gap-1 font-body text-[11px] px-2 py-0.5 rounded-full bg-[#ECE7E0] text-foreground"><Mail className="w-3 h-3" /> Email</span>}
            <button onClick={() => saveFollow({ followers: (f.followers || []).filter((x) => keyOf(x) !== keyOf(p)) })} aria-label={`Remove ${p.name || keyOf(p)}`} className="p-1 text-muted-foreground/70"><X className="w-4 h-4" /></button>
          </div>
        ))}
        {appFollowers.map((p, i) => (
          <div key={`app-${i}`} className="flex items-center gap-2 px-3.5 py-2.5">
            <span className="flex-1 min-w-0">
              <span className="block font-body text-[13.5px] text-foreground truncate">{p.name || "Someone"}</span>
              <span className="block font-body text-[11.5px] text-muted-foreground">Follows in Guía</span>
            </span>
            <span className="inline-flex items-center gap-1 font-body text-[11px] px-2 py-0.5 rounded-full bg-[#E8EDDD] text-[#4E5A2E]"><Sun className="w-3 h-3" /> In Guía</span>
          </div>
        ))}
        {adding ? (
          <div className="px-3.5 py-3 space-y-2">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name, e.g. Mom" className="w-full bg-secondary border border-border rounded-xl px-3 h-10 text-[14px] outline-none" />
            <input value={contact} onChange={(e) => setContact(e.target.value)} type="text" inputMode="email" autoComplete="off" placeholder="Phone number or email" className="w-full bg-secondary border border-border rounded-xl px-3 h-10 text-[14px] outline-none" />
            <p className="font-body text-[11px] text-muted-foreground">A phone number gets a text from your Messages app when you check in.</p>
            <div className="flex gap-2">
              <button onClick={add} className="flex-1 h-9 rounded-full bg-[#3A352F] text-[#FAF9F6] text-[13px]">Add</button>
              <button onClick={() => setAdding(false)} className="px-3 text-[13px] text-muted-foreground">Cancel</button>
            </div>
          </div>
        ) : (
          <button onClick={() => setAdding(true)} className="w-full text-left px-3.5 py-2.5 font-body text-[13px] text-[#A7773F]">+ Add someone</button>
        )}
      </div>

      {signups.length > 0 && (
        <>
          <p className="text-[10.5px] tracking-[0.12em] uppercase text-muted-foreground mt-5 mb-1.5 px-1">Signed up from your link</p>
          <div className="bg-card border border-border rounded-2xl divide-y divide-border/60">
            {signups.map((s) => (
              <div key={s.email} className="flex items-center gap-2 pl-3.5 pr-1 py-1.5">
                <span className="flex-1 min-w-0 py-1">
                  <span className="block font-body text-[13.5px] text-foreground truncate">{s.email}</span>
                  {!s.confirmed && s.at && <span className="block font-body text-[11.5px] text-muted-foreground">Asked {formatDistanceToNow(new Date(s.at), { addSuffix: true })}</span>}
                </span>
                {s.confirmed
                  ? <span className="font-body text-[11px] px-2 py-0.5 rounded-full bg-[#E8EDDD] text-[#4E5A2E] whitespace-nowrap">Confirmed</span>
                  : <span className="font-body text-[11px] px-2 py-0.5 rounded-full bg-[#ECE7E0] text-[#5C524B] whitespace-nowrap">Not confirmed</span>}
                <button
                  onClick={async () => {
                    const before = signups;
                    setSignups?.(signups.filter((x) => x.email !== s.email));
                    try { await removeFollowSignup(f.token, s.email); }
                    catch { setSignups?.(before); toast.error("Couldn't remove. Try again."); }
                  }}
                  aria-label={`Remove ${s.email}`}
                  className="w-11 h-11 flex items-center justify-center text-muted-foreground/70"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
          <p className="font-body text-[11.5px] text-muted-foreground mt-1.5 px-1">Only confirmed emails get your check-ins. Unconfirmed ones drop off after 7 days.</p>
        </>
      )}

      <div className="bg-card border border-border rounded-2xl divide-y divide-border/60 mt-3">
        <Toggle on={!!f.show_hotels} onChange={(v) => saveFollow({ show_hotels: v })} label="Show hotel names" sub={"Off: shows just \u201cHotel\u201d"} />
        <Toggle on={!!f.show_full_plan} onChange={(v) => saveFollow({ show_full_plan: v })} label="Show the full plan" sub="Off: only today and check-ins" />
      </div>

      <button
        onClick={async () => { await stopFollow(f.token).catch(() => {}); await saveFollow({ enabled: false, token: "" }, false); onClose(); toast("Sharing stopped. The old link no longer works."); }}
        className="w-full mt-5 inline-flex items-center justify-center gap-1.5 font-body text-[13px] text-[#8F6368]"
      >
        <Trash2 className="w-3.5 h-3.5" /> Stop sharing
      </button>
    </Sheet>
  );
}

function CheckInSheet({ initialLabel, texters = [], inGuia = 0, onClose, onDone }) {
  const [label, setLabel] = useState(initialLabel);
  const [note, setNote] = useState("");
  const [pos, setPos] = useState(null);
  const [place, setPlace] = useState("");
  const [locErr, setLocErr] = useState("");
  const [photo, setPhoto] = useState(null); // { file, preview }
  const [saving, setSaving] = useState(false);
  const fileRef = useRef(null);
  const started = useRef(false);

  if (!started.current) {
    started.current = true;
    currentPosition()
      .then(async (p) => { setPos(p); setPlace(await placeName(p)); })
      .catch((e) => setLocErr(e.message));
  }

  const submit = async () => {
    setSaving(true);
    try {
      let photo_url = "";
      if (photo?.file) {
        const r = await base44.integrations.Core.UploadFile({ file: photo.file });
        photo_url = r?.file_url || "";
      }
      await onDone({
        id: Math.random().toString(36).slice(2, 10),
        at: new Date().toISOString(),
        label, note: note.trim(), place,
        ...(pos ? { lat: Math.round(pos.lat * 10000) / 10000, lng: Math.round(pos.lng * 10000) / 10000 } : {}),
        ...(photo_url ? { photo_url } : {}),
      });
    } catch (e) {
      toast.error(e.message || "Couldn't check in");
      setSaving(false);
    }
  };

  return (
    <Sheet title="Check in" onClose={onClose}>
      <div className="rounded-2xl bg-[#F4EFE7] px-3.5 py-3">
        <p className="font-body text-[13.5px] font-medium text-foreground flex items-center gap-1.5">
          <MapPin className="w-4 h-4 text-[#A7773F]" strokeWidth={1.8} />
          {place || (pos ? "Found you" : locErr ? "No location" : "Finding your location…")}
        </p>
        <p className="font-body text-[11.5px] text-muted-foreground mt-0.5">
          {locErr ? `${locErr} You can still check in without a pin.` : "Your location right now, shared once."}
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5 mt-3">
        {CHECKIN_LABELS.map((l) => (
          <button key={l} onClick={() => setLabel(l)}
            className={`px-3 py-1.5 rounded-full text-[12.5px] border ${label === l ? "bg-[#3A352F] text-[#FAF9F6] border-[#3A352F]" : "border-border text-foreground"}`}>
            {l}
          </button>
        ))}
      </div>

      <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Add a note (optional)"
        className="w-full mt-3 bg-secondary border border-border rounded-xl px-3.5 py-2.5 text-[14px] outline-none resize-none" />

      {photo ? (
        <div className="relative mt-3">
          <img src={photo.preview} alt="" className="w-full max-h-56 object-cover rounded-2xl" />
          <button onClick={() => setPhoto(null)} aria-label="Remove photo" className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/55 text-white flex items-center justify-center"><X className="w-4 h-4" /></button>
        </div>
      ) : (
        <button onClick={() => fileRef.current?.click()} className="mt-3 inline-flex items-center gap-1.5 font-body text-[13px] text-[#A7773F]">
          <Camera className="w-4 h-4" strokeWidth={1.8} /> Add a photo
        </button>
      )}
      <input ref={fileRef} type="file" accept="image/*,image/heic,image/heif,.heic,.heif" className="hidden"
        onChange={(e) => { const file = e.target.files?.[0]; if (file) setPhoto({ file, preview: URL.createObjectURL(file) }); e.target.value = ""; }} />

      <button onClick={submit} disabled={saving || (!pos && !locErr)}
        className="w-full mt-4 h-11 rounded-2xl bg-[#3A352F] text-[#FAF9F6] font-body text-[14px] font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-60">
        {saving && <Loader2 className="w-4 h-4 animate-spin" />}
        {texters.length ? `Check in & text ${texters.length === 1 ? (texters[0].name || "1 person") : `${texters.length} people`}` : "Check in"}
      </button>
      {(texters.length > 0 || inGuia > 0) && (
        <p className="font-body text-[11.5px] text-muted-foreground text-center mt-1.5">
          {[texters.length ? "Your Messages app opens next. Tap Send." : "", inGuia ? `${inGuia} ${inGuia === 1 ? "person sees" : "people see"} it in Guía.` : ""].filter(Boolean).join(" ")}
        </p>
      )}
    </Sheet>
  );
}

import { openUpgrade } from "@/lib/upgrade";
import { useEffect, useRef, useState } from "react";
import { X, Mic, Square, Loader2, Play, Pause, Check, RotateCcw, Plus, Keyboard } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { ent } from "@/lib/freshEntities";
import DateField from "@/components/DateField";
import PlaceFields from "@/components/calendar/PlaceFields";
import { loadSocial, socialCache, makePlan, initials, colorFor } from "@/lib/social";
import { canRecord, pickMime, audioForAI } from "@/lib/voiceAudio";
import { saveCapture } from "@/lib/captureSave";
import { isNative, startNativeSpeech } from "@/lib/nativeSpeech";

const MAX_SECONDS = 120;
// The phone's own speech-to-text, run alongside the recording.
const Speech = typeof window !== "undefined" ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
const TYPES = [["task", "Task"], ["event", "Calendar"], ["note", "Note"], ["post", "Post idea"], ["grocery", "Grocery"]];
const TAG = {
  task: "bg-[#EEF0E6] text-[#566033]", event: "bg-[#F3E9DC] text-[#8A5F27]", note: "bg-[#EFE9DF] text-[#6F6760]",
  post: "bg-[#EFE6E7] text-[#8F5F65]", grocery: "bg-[#E9EEF0] text-[#4F6470]",
};
const field = "w-full bg-card border border-border rounded-xl px-3 py-2 text-[13.5px] text-foreground outline-none focus:border-[#A7773F]";
const pad = (n) => String(n).padStart(2, "0");
const clockOf = (s) => `${Math.floor(s / 60)}:${pad(s % 60)}`;
const localIso = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fmtDay = (v) => (v ? new Date(`${v}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) : "");
const fmtTime = (t) => { if (!t) return ""; const [h, m] = t.split(":").map(Number); return `${((h + 11) % 12) + 1}:${pad(m || 0)} ${h < 12 ? "AM" : "PM"}`; };
const norm = (s) => String(s || "").trim().toLowerCase();
// Which language(s) they talk in. "both": the recording goes to the AI, which
// understands English and Spanish mixed together (the phone's speech-to-text can't).
const LANG_KEY = "guia-voice-lang";
const LANGS = [["en", "English"], ["es", "Español"], ["both", "Both"]];
const speechLang = (l) => (l === "es" ? "es-US" : "en-US");
const readLang = () => { try { return localStorage.getItem(LANG_KEY) || "en"; } catch { return "en"; } };

// Collections and notes, so "add to my Zoe notebook" can land there.
async function loadPlaces() {
  const [folders, notes] = await Promise.all([ent.Folder.list().catch(() => []), ent.Note.list("-updated_date").catch(() => [])]);
  const live = (folders || []).filter((f) => !f.archived && norm(f.name) !== "voice notes");
  const byId = Object.fromEntries(live.map((f) => [f.id, f.name]));
  const textNotes = (notes || []).filter((n) => (!n.note_type || n.note_type === "text") && n.title && byId[n.folder_id]);
  return [
    ...live.map((f) => ({ id: f.id, kind: "collection", name: f.name })),
    ...textNotes.slice(0, 90).map((n) => ({ id: n.id, kind: "note", name: n.title, in: byId[n.folder_id] })),
  ].slice(0, 120);
}
const targetLabel = (t) => (!t ? "" : t.kind === "note" ? `Adds a bullet to ${t.name}${t.in ? ` · ${t.in}` : ""}` : `New note in ${t.name}`);

// Match spoken names to Guía friends ("Nolberto" → your friend Nolberto).
function matchFriends(names, friends) {
  const out = [];
  for (const n of names || []) {
    const hits = friends.filter((f) => norm(f.first) === norm(n) || norm(f.name) === norm(n) || norm(f.name).startsWith(`${norm(n)} `));
    out.push(hits.length === 1 ? { name: hits[0].first || hits[0].name, friend: hits[0], invite: true } : hits.length > 1 ? { name: n, choices: hits } : { name: n });
  }
  return out;
}

function AudioChip({ url, seconds }) {
  const ref = useRef(null);
  const [on, setOn] = useState(false);
  return (
    <span className="flex items-center gap-2 flex-shrink-0">
      <button type="button" onClick={() => { const a = ref.current; if (!a) return; if (a.paused) { a.play(); setOn(true); } else { a.pause(); setOn(false); } }}
        aria-label={on ? "Pause recording" : "Play recording"} className="w-8 h-8 rounded-full bg-[#EFE9DF] text-[#A7773F] flex items-center justify-center">
        {on ? <Pause className="w-3.5 h-3.5" fill="currentColor" /> : <Play className="w-3.5 h-3.5 ml-0.5" fill="currentColor" />}
      </button>
      <audio ref={ref} src={url} onEnded={() => setOn(false)} preload="metadata" />
      {seconds ? <span className="text-[11px] text-muted-foreground">{clockOf(seconds)}</span> : null}
    </span>
  );
}

// Quick capture from Home: talk (or type), Guía sorts it, you check it, then it's saved.
export default function QuickCapture({ mode = "voice", onClose, onSaved }) {
  const [phase, setPhase] = useState(mode === "type" ? "type" : "record"); // record | type | thinking | review | saving
  const [err, setErr] = useState("");
  const [secs, setSecs] = useState(0);
  const [levels, setLevels] = useState(Array(9).fill(0.15));
  const [typed, setTyped] = useState("");
  const [rec, setRec] = useState(null); // { blob, url, seconds }
  const [transcript, setTranscript] = useState("");
  const [live, setLive] = useState(""); // words heard so far while recording
  const [items, setItems] = useState([]);
  const [editing, setEditing] = useState(-1);
  const [friends, setFriends] = useState(socialCache()?.friends || []);
  const [lang, setLangState] = useState(readLang);
  const setLang = (l) => { setLangState(l); try { localStorage.setItem(LANG_KEY, l); } catch { /* fine */ } };
  const [places, setPlaces] = useState([]);
  const [retry, setRetry] = useState(null); // what to send again after a failure
  const media = useRef({});

  useEffect(() => {
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    loadSocial().then((s) => setFriends(s?.friends || [])).catch(() => {});
    loadPlaces().then(setPlaces).catch(() => {});
    return () => { document.body.style.overflow = prev; stopAll(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const stopAll = () => {
    const m = media.current;
    clearInterval(m.timer); cancelAnimationFrame(m.raf);
    try { m.sr?.stop(); } catch { /* already stopped */ }
    try { m.native?.stop(); } catch { /* already stopped */ }
    try { m.stream?.getTracks().forEach((t) => t.stop()); } catch { /* already stopped */ }
    try { m.ctx?.close(); } catch { /* already closed */ }
  };

  const start = async () => {
    setErr("");
    // In the installed app the phone's own speech-to-text does the listening.
    if (isNative() && lang !== "both") {
      const words = (w) => { media.current.words = w; setLive(w); setLevels(Array.from({ length: 9 }, () => 0.25 + Math.random() * 0.6)); };
      const native = await startNativeSpeech(words, speechLang(lang));
      if (native) {
        media.current = { native, words: "", t0: Date.now() };
        // The phone's speech-to-text needs the microphone to itself, so the app doesn't also record.
        media.current.timer = setInterval(() => {
          const s = Math.round((Date.now() - media.current.t0) / 1000); setSecs(s);
          setLevels((l) => l.map((x) => Math.max(0.12, x * 0.82)));
          if (s >= MAX_SECONDS) stop();
        }, 250);
        setLive(""); setSecs(0); setPhase("recording");
        return;
      }
    }
    if (!canRecord()) { setErr("This device can't record here. Type it instead."); setPhase("type"); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = pickMime();
      const mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      const chunks = [];
      mr.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
      mr.onstop = () => {
        const seconds = Math.round((Date.now() - media.current.t0) / 1000);
        stopAll();
        const blob = new Blob(chunks, { type: (mr.mimeType || mime || "audio/mp4").split(";")[0] });
        if (blob.size < 1000 || seconds < 1) { setErr("That was too short. Try again."); setPhase("record"); media.current = {}; return; }
        const r = { blob, url: URL.createObjectURL(blob), seconds };
        setRec(r);
        // Give speech-to-text a moment to hand over its last words.
        setTimeout(() => {
          const spoken = (media.current.words || "").trim();
          think(spoken ? { text: spoken, spoken: true } : { blob: r.blob });
        }, 400);
      };
      // Live level bars.
      const AC = window.AudioContext || window.webkitAudioContext;
      const ctx = new AC(); const an = ctx.createAnalyser(); an.fftSize = 64;
      ctx.createMediaStreamSource(stream).connect(an);
      const data = new Uint8Array(an.frequencyBinCount);
      const tick = () => { an.getByteFrequencyData(data); setLevels(Array.from({ length: 9 }, (_, i) => Math.max(0.12, data[i * 2 + 1] / 255))); media.current.raf = requestAnimationFrame(tick); };
      media.current = { stream, mr, ctx, t0: Date.now(), raf: requestAnimationFrame(tick),
        timer: setInterval(() => { const s = Math.round((Date.now() - media.current.t0) / 1000); setSecs(s); if (s >= MAX_SECONDS) mr.state === "recording" && mr.stop(); }, 250) };
      // Words, as the phone hears them.
      if (Speech && lang !== "both") {
        try {
          const sr = new Speech();
          sr.continuous = true; sr.interimResults = true; sr.lang = speechLang(lang);
          sr.onresult = (ev) => {
            let done = "", now = "";
            for (let i = 0; i < ev.results.length; i += 1) { const t = ev.results[i][0]?.transcript || ""; if (ev.results[i].isFinal) done += `${t} `; else now += t; }
            media.current.words = `${done}${now}`.replace(/\s+/g, " ").trim();
            setLive(media.current.words);
          };
          sr.onerror = () => {};
          sr.onend = () => { if (media.current.mr?.state === "recording") { try { sr.start(); } catch { /* ended for good */ } } };
          media.current.sr = sr;
          sr.start();
        } catch { /* recording still works without it */ }
      }
      setLive("");
      setSecs(0);
      mr.start();
      setPhase("recording");
    } catch {
      setErr("Guía needs microphone access to record. You can allow it in your phone's settings, or type it instead.");
    }
  };
  const stop = () => {
    const m = media.current;
    if (m.native) {
      setPhase("thinking");
      clearInterval(m.timer);
      // Stop listening and let the last words land, then sort.
      (async () => {
        await m.native.stop();
        const spoken = (m.words || "").trim();
        media.current = {};
        if (!spoken) { setErr("I didn't catch any words. Try again a little closer, or type it."); setPhase("record"); return; }
        think({ text: spoken, spoken: true });
      })();
      return;
    }
    const mr = m.mr; if (mr && mr.state === "recording") mr.stop(); setPhase("thinking");
  };

  const think = async ({ blob, text, spoken }) => {
    setPhase("thinking"); setErr(""); setRetry(null);
    try {
      const d = new Date();
      const known = places.length ? places : await loadPlaces().catch(() => []);
      if (!places.length && known.length) setPlaces(known);
      const payload = { today: localIso(d), weekday: d.toLocaleDateString("en-US", { weekday: "long" }), friends: friends.map((f) => f.name).slice(0, 80), places: known };
      if (blob) payload.audio = await audioForAI(blob); else { payload.text = text; if (spoken) payload.spoken = true; }
      const out = await base44.integrations.Core.VoiceCapture(payload);
      setTranscript(out.transcript || text || "");
      setItems((out.items || []).map((it, i) => ({ ...it, key: i, on: true, people: matchFriends(it.people, friends), location: "", place_name: it.place || "", place_id: "" })));
      setEditing(-1);
      setPhase("review");
    } catch (e) {
      if (blob || spoken) setRetry({ blob, text, spoken });
      if (e?.status === 503) { setErr("The AI is busy right now. Your recording is kept, so just tap Try again in a moment."); setPhase("record"); return; }
      const over = e?.status === 402 || /402/.test(String(e?.message));
      if (over) openUpgrade({ reason: "ai" });
      const why = over ? "You've used this month's AI uses."
        : e?.status === 502 || e?.status === 504 ? "That took too long to sort out. Try a shorter note or type it."
        : blob || spoken ? "Couldn't hear that clearly. Try again or type it." : "Couldn't read that. Try again.";
      // Short reason for troubleshooting (status and the server's note).
      setErr(`${why}${e?.status && e.status !== 402 ? ` (${e.status}${e.detail ? `: ${e.detail.slice(0, 80)}` : ""})` : ""}`);
      setPhase(blob || spoken ? "record" : "type");
    }
  };

  const patch = (i, p) => setItems((all) => all.map((x, k) => (k === i ? { ...x, ...p } : x)));
  const chosen = items.filter((x) => x.on && x.title.trim());
  const invites = chosen.filter((x) => x.type === "event").flatMap((x) => x.people.filter((p) => p.friend && p.invite).map((p) => p.name));

  const save = async () => {
    if (!chosen.length) return;
    setPhase("saving"); setErr("");
    try {
      const summary = await saveCapture({ items: chosen, transcript, recording: rec, ent, base44, makePlan });
      onSaved?.(summary);
      onClose();
    } catch {
      setErr("Some things didn't save. Check your connection and try again.");
      setPhase("review");
    }
  };

  const again = () => { if (rec?.url) URL.revokeObjectURL(rec.url); setRec(null); setItems([]); setTranscript(""); setPhase(mode === "type" && !rec ? "type" : "record"); };

  return (
    <div className="fixed inset-0 z-[80] bg-black/35 flex items-end md:items-center justify-center" onClick={() => phase !== "saving" && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Quick capture" onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-md bg-[#FBF9F5] rounded-t-3xl md:rounded-3xl max-h-[92dvh] flex flex-col">
        <div className="flex items-center justify-between px-5 pt-4 pb-1">
          <h2 className="font-heading text-[20px] text-foreground">
            {phase === "review" || phase === "saving" ? "Here's what I heard" : phase === "type" ? "Quick add" : phase === "thinking" ? "Sorting it out" : "I'm listening"}
          </h2>
          <button onClick={onClose} disabled={phase === "saving"} aria-label="Close" className="w-8 h-8 rounded-full flex items-center justify-center text-muted-foreground hover:bg-secondary"><X className="w-4 h-4" /></button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-3">
          {(phase === "record" || phase === "recording") && (
            <div className="text-center pt-2 pb-2">
              <p className="text-[12.5px] text-muted-foreground">Say tasks, plans, ideas, groceries, anything. Up to 2 minutes.</p>
              {phase === "record" && (
                <div className="inline-flex mt-3 rounded-full border border-border bg-card p-0.5" role="radiogroup" aria-label="Language you'll speak">
                  {LANGS.map(([id, label]) => (
                    <button key={id} type="button" role="radio" aria-checked={lang === id} onClick={() => setLang(id)}
                      className={`px-3 py-1 rounded-full text-[12px] ${lang === id ? "bg-[#3A352F] text-[#FAF9F6]" : "text-muted-foreground"}`}>{label}</button>
                  ))}
                </div>
              )}
              {lang === "both" && <p className="text-[11.5px] text-muted-foreground mt-1.5">Mix English and Spanish freely. Your words appear when you stop.</p>}
              <div className="flex items-center justify-center gap-[3px] h-14 my-4" aria-hidden="true">
                {levels.map((l, i) => <span key={i} className="rounded-full transition-[height] duration-75" style={{ width: 4, height: `${phase === "recording" ? Math.round(10 + l * 44) : 10}px`, background: i % 2 ? "#C9A47A" : "#A7773F" }} />)}
              </div>
              <p className="text-[13px] text-muted-foreground mb-3 tabular-nums">{phase === "recording" ? `${clockOf(secs)} / 2:00` : "Tap to start"}</p>
              {phase === "recording" && lang === "both" && <p className="text-[12.5px] text-foreground/60 italic mb-3">Listening in English and Spanish…</p>}
              {phase === "recording" && live && <p className="text-[12.5px] text-foreground/75 italic leading-snug mb-3 line-clamp-3 px-2">“{live}”</p>}
              <div className="flex items-center justify-center gap-6">
                <button type="button" onClick={() => setPhase("type")} className="text-[12.5px] text-muted-foreground inline-flex items-center gap-1"><Keyboard className="w-4 h-4" /> Type</button>
                {phase === "recording"
                  ? <button type="button" onClick={stop} aria-label="Stop and sort" className="w-16 h-16 rounded-full bg-[#3A352F] text-white flex items-center justify-center"><Square className="w-5 h-5" fill="currentColor" /></button>
                  : <button type="button" onClick={start} aria-label="Start recording" className="w-16 h-16 rounded-full bg-[#3A352F] text-white flex items-center justify-center"><Mic className="w-6 h-6" /></button>}
                <span className="w-[42px]" />
              </div>
            </div>
          )}

          {phase === "type" && (
            <div className="pt-2">
              <textarea value={typed} onChange={(e) => setTyped(e.target.value)} rows={4} autoFocus
                placeholder="Like: pay the school Friday, lunch with Ana Saturday at noon, oat milk and eggs"
                className={`${field} resize-none leading-snug py-2.5`} aria-label="What to add" />
              <div className="flex items-center justify-between mt-3">
                {canRecord() ? <button type="button" onClick={() => setPhase("record")} className="text-[12.5px] text-muted-foreground inline-flex items-center gap-1"><Mic className="w-4 h-4" /> Talk instead</button> : <span />}
                <button type="button" disabled={!typed.trim()} onClick={() => think({ text: typed.trim() })} className="bg-[#3A352F] text-white rounded-full px-5 py-2.5 text-[13.5px] disabled:opacity-40">Sort it</button>
              </div>
            </div>
          )}

          {phase === "thinking" && (
            <div className="py-10 flex flex-col items-center gap-2 text-muted-foreground">
              <Loader2 className="w-6 h-6 animate-spin text-[#A7773F]" />
              <p className="text-[13px]">Writing it out and sorting it…</p>
            </div>
          )}

          {(phase === "review" || phase === "saving") && (
            <div className="pt-1">
              <div className="flex items-start gap-2.5 bg-card border border-border rounded-xl px-3 py-2.5 mb-2">
                {rec && <AudioChip url={rec.url} seconds={rec.seconds} />}
                <p className="flex-1 text-[12.5px] text-muted-foreground leading-snug">“{transcript}”</p>
              </div>
              <button type="button" onClick={again} className="text-[12px] text-[#A7773F] inline-flex items-center gap-1 mb-2"><RotateCcw className="w-3.5 h-3.5" /> {rec ? "Record again" : "Start over"}</button>

              {items.map((it, i) => (
                <div key={it.key} className="border-t border-border/70">
                  {editing === i ? (
                    <div className="my-2 bg-card border border-[#A7773F]/35 rounded-2xl p-3">
                      <div className="flex gap-1.5 flex-wrap mb-2.5">
                        {TYPES.map(([t, l]) => (
                          <button key={t} type="button" onClick={() => patch(i, { type: t })}
                            className={`px-2.5 py-1 rounded-full text-[11.5px] border ${it.type === t ? "border-[#A7773F]/30 bg-[#A7773F]/12 text-foreground" : "border-border bg-card text-muted-foreground"}`}>{l}</button>
                        ))}
                      </div>
                      <input value={it.title} onChange={(e) => patch(i, { title: e.target.value })} className={field} aria-label="Title" />
                      {it.type === "note" && (
                        <>
                          <p className="text-[11px] text-muted-foreground mt-2.5 mb-1">Goes to</p>
                          <select value={it.target ? `${it.target.kind}:${it.target.id}` : ""} aria-label="Where this note goes"
                            onChange={(e) => { const v = e.target.value; const p = places.find((x) => `${x.kind}:${x.id}` === v); patch(i, { target: p ? { kind: p.kind, id: p.id, name: p.name, in: p.in || "" } : null }); }}
                            className={`${field} appearance-none`}>
                            <option value="">A new note</option>
                            {places.some((p) => p.kind === "collection") && <optgroup label="New note in a collection">{places.filter((p) => p.kind === "collection").map((p) => <option key={p.id} value={`collection:${p.id}`}>{p.name}</option>)}</optgroup>}
                            {places.some((p) => p.kind === "note") && <optgroup label="Add to a note">{places.filter((p) => p.kind === "note").map((p) => <option key={p.id} value={`note:${p.id}`}>{p.name} · {p.in}</option>)}</optgroup>}
                          </select>
                          {it.target?.kind === "note" && (
                            <>
                              <p className="text-[11px] text-muted-foreground mt-2.5 mb-1">What gets added</p>
                              <textarea value={it.notes || ""} onChange={(e) => patch(i, { notes: e.target.value })} rows={3} className={`${field} resize-none leading-snug`} aria-label="Text to add" />
                            </>
                          )}
                        </>
                      )}
                      {it.type !== "grocery" && it.type !== "note" && (
                        <>
                          <p className="text-[11px] text-muted-foreground mt-2.5 mb-1">{it.type === "task" ? "Due" : "When"}</p>
                          <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-2">
                            <DateField value={it.date} onChange={(e) => patch(i, { date: e.target.value })} className={field} placeholder="No date" aria-label="Date" />
                            <input type="time" value={it.time || ""} onChange={(e) => patch(i, { time: e.target.value })} className={`${field} appearance-none text-center`} aria-label="Time" />
                          </div>
                        </>
                      )}
                      {it.type === "event" && (
                        <>
                          <p className="text-[11px] text-muted-foreground mt-2.5 mb-1">Where</p>
                          <PlaceFields placeName={it.place_name || ""} address={it.location || ""}
                            onChange={(p) => patch(i, { ...(p.place_name !== undefined ? { place_name: p.place_name } : {}), ...(p.location !== undefined ? { location: p.location } : {}), ...(p.place_id !== undefined ? { place_id: p.place_id } : {}) })} />
                          <p className="text-[11px] text-muted-foreground mt-2.5 mb-1">With</p>
                          <div className="space-y-1.5">
                            {it.people.map((p, j) => (
                              <div key={j} className="flex items-center gap-2.5 bg-[#F6F1E8] rounded-xl px-2.5 py-2">
                                <span className="w-7 h-7 rounded-full text-white text-[11px] flex items-center justify-center flex-shrink-0" style={{ background: p.friend ? colorFor(p.friend.id) : "#B9AE9F" }}>{initials(p.name)}</span>
                                <span className="flex-1 min-w-0">
                                  <span className="block text-[13px] truncate">{p.name}</span>
                                  {p.choices ? (
                                    <span className="flex gap-1 flex-wrap mt-0.5">
                                      <span className="text-[11px] text-muted-foreground">Which one?</span>
                                      {p.choices.map((c) => <button key={c.id} type="button" onClick={() => patch(i, { people: it.people.map((x, k) => (k === j ? { name: c.first || c.name, friend: c, invite: true } : x)) })} className="text-[11px] text-[#A7773F] underline">{c.name}</button>)}
                                    </span>
                                  ) : <span className="block text-[11px] text-muted-foreground">{p.friend ? (p.invite ? "On Guía · gets an invite" : "On Guía · no invite") : "Not on Guía · added by name"}</span>}
                                </span>
                                {p.friend && (
                                  <button type="button" role="switch" aria-checked={!!p.invite} aria-label={`Invite ${p.name}`} onClick={() => patch(i, { people: it.people.map((x, k) => (k === j ? { ...x, invite: !x.invite } : x)) })}
                                    className={`w-9 h-[22px] rounded-full relative flex-shrink-0 transition-colors ${p.invite ? "bg-[#8F7E74]" : "bg-[#D9D0C3]"}`}>
                                    <span className={`absolute top-[2px] w-[18px] h-[18px] rounded-full bg-white transition-all ${p.invite ? "right-[2px]" : "left-[2px]"}`} />
                                  </button>
                                )}
                                <button type="button" onClick={() => patch(i, { people: it.people.filter((_, k) => k !== j) })} aria-label={`Remove ${p.name}`} className="text-muted-foreground"><X className="w-3.5 h-3.5" /></button>
                              </div>
                            ))}
                            {friends.filter((f) => !it.people.some((p) => p.friend?.id === f.id)).length > 0 && (
                              <div className="flex gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
                                {friends.filter((f) => !it.people.some((p) => p.friend?.id === f.id)).slice(0, 12).map((f) => (
                                  <button key={f.id} type="button" onClick={() => patch(i, { people: [...it.people, { name: f.first || f.name, friend: f, invite: true }] })}
                                    className="px-2.5 py-1 rounded-full border border-dashed border-[#CDBFA8] text-[11.5px] text-[#A7773F] whitespace-nowrap flex-shrink-0">+ {f.first || f.name}</button>
                                ))}
                              </div>
                            )}
                          </div>
                        </>
                      )}
                      <div className="flex justify-end mt-2.5"><button type="button" onClick={() => setEditing(-1)} className="text-[13px] text-[#A7773F] font-medium px-1">Done</button></div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2.5 py-2.5">
                      <button type="button" role="checkbox" aria-checked={it.on} aria-label={it.on ? `Skip ${it.title}` : `Keep ${it.title}`} onClick={() => patch(i, { on: !it.on })}
                        className={`w-5 h-5 rounded-[6px] flex items-center justify-center flex-shrink-0 border ${it.on ? "bg-[#8F7E74] border-[#8F7E74] text-white" : "border-[#C9BBA8]"}`}>{it.on && <Check className="w-3 h-3" strokeWidth={3} />}</button>
                      <button type="button" onClick={() => setEditing(i)} className={`flex-1 min-w-0 text-left ${it.on ? "" : "opacity-45"}`}>
                        <span className="block text-[14px] text-foreground truncate">{it.title}</span>
                        <span className="block text-[11.5px] text-muted-foreground truncate">
                          {[it.date ? fmtDay(it.date) : it.type === "grocery" ? "Groceries list" : it.type === "note" ? targetLabel(it.target) : "No date", it.type === "event" && it.time ? fmtTime(it.time) : "", it.type === "event" && it.place_name, it.type === "event" && it.people.length ? `with ${it.people.map((p) => p.name).join(", ")}` : ""].filter(Boolean).join(" · ") || "Tap to change"}
                        </span>
                      </button>
                      <span className={`text-[11px] rounded-full px-2 py-0.5 whitespace-nowrap ${TAG[it.type]}`}>{TYPES.find(([t]) => t === it.type)?.[1]}</span>
                    </div>
                  )}
                </div>
              ))}
              <button type="button" onClick={() => { setItems((all) => [...all, { key: Date.now(), type: "task", title: "", date: "", time: "", people: [], on: true, place_name: "", location: "", place_id: "" }]); setEditing(items.length); }}
                className="mt-1 text-[12.5px] text-[#A7773F] inline-flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Add another</button>
              <p className="text-[11.5px] text-muted-foreground mt-2">Tap an item to change it, or uncheck to skip.{rec ? " The recording is kept in Notes → Voice notes." : ""}</p>
            </div>
          )}
          {err && <p className="text-[12.5px] text-[#8F5F65] mt-2 text-center">{err}</p>}
          {err && retry && phase === "record" && (
            <div className="flex justify-center mt-2">
              <button type="button" onClick={() => think(retry)} className="inline-flex items-center gap-1.5 bg-[#3A352F] text-[#FAF9F6] rounded-full px-4 py-2 text-[13px]"><RotateCcw className="w-3.5 h-3.5" /> Try again</button>
            </div>
          )}
        </div>

        {(phase === "review" || phase === "saving") && (
          <div className="px-5 pt-2 border-t border-border" style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 16px)" }}>
            <button type="button" onClick={save} disabled={!chosen.length || phase === "saving"} className="w-full bg-[#3A352F] text-white py-3 rounded-full text-sm font-medium disabled:opacity-50">
              {phase === "saving" ? "Saving…" : `Save ${chosen.length} ${chosen.length === 1 ? "item" : "items"}${invites.length ? ` · invite ${invites.length <= 2 ? invites.join(" and ") : `${invites.length} people`}` : ""}`}
            </button>
          </div>
        )}
        {phase !== "review" && phase !== "saving" && <div style={{ height: "calc(env(safe-area-inset-bottom) + 12px)" }} />}
      </div>
    </div>
  );
}

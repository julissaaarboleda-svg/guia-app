import { useEffect, useMemo, useRef, useState } from "react";
import { X, Loader2, Plus, ChevronLeft, Camera, Share, Download, Check } from "lucide-react";
import { ent } from "@/lib/freshEntities";
import { base44 } from "@/api/base44Client";
import { loadAll, computeYear } from "@/lib/recap";
import { MAX_FOCUS, goalDone } from "@/lib/quarters";

// The new year reset: a look back at the real year (photos and highlights),
// three questions one at a time, a phrase (with a picture) for the next year,
// goals picked by area, and a "My 2027" card to keep or share. Offered on Home
// from Dec 26 to Jan 15. Saved as a reflection in Notes.

export function resetYear(now = new Date()) {
  const m = now.getMonth(), d = now.getDate();
  if (m === 11 && d >= 26) return now.getFullYear() + 1;
  if (m === 0 && d <= 15) return now.getFullYear();
  return null;
}
const draftKey = (y) => `guia-year-reset-${y}`;
const AREAS = [
  { k: "travel", l: "Travel", e: "✈", cat: "travel", seeds: ["One new country", "A trip with family", "A solo weekend away"] },
  { k: "business", l: "Business", e: "💼", cat: "business", seeds: ["Hit a sales goal", "Launch something new", "Post every week"] },
  { k: "money", l: "Money", e: "💰", cat: "finance", seeds: ["Build an emergency fund", "Pay off a card", "Save for something big"] },
  { k: "health", l: "Health", e: "💛", cat: "health", seeds: ["Move 3 times a week", "Sleep by 11", "A yearly checkup"] },
  { k: "home", l: "Home", e: "🏡", cat: "personal", seeds: ["Finish one room", "Declutter the closet", "Start a garden"] },
  { k: "people", l: "People", e: "👯", cat: "personal", seeds: ["A monthly friends dinner", "Call family every week", "Plan a reunion"] },
];
const QUESTIONS = [
  { k: "proud", q: "What are you proudest of?", hint: "Big or small. It all counts." },
  { k: "leave", q: "What are you leaving behind?", hint: "A habit, a worry, a yes you didn't mean." },
  { k: "carry", q: (y) => `What are you carrying into ${y}?`, hint: "What worked, and who you want to keep becoming." },
];
const lbl = "text-[10.5px] font-semibold tracking-[0.14em] uppercase text-muted-foreground mb-1.5";
const esc = (s) => String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const inYear = (d, y) => String(d || "").slice(0, 4) === String(y);
const MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function YearResetBanner({ year, started, onOpen, onHide }) {
  return (
    <div className="mb-3 flex items-center gap-3 bg-[#3A352F] text-[#FAF9F6] rounded-2xl px-4 py-3.5">
      <button type="button" onClick={onOpen} className="flex-1 min-w-0 text-left">
        <span className="block font-heading text-[19px] leading-tight">Your {year} reset</span>
        <span className="block text-[12px] opacity-75 mt-0.5">{started ? "Pick up where you left off" : "Look back, pick a phrase, set your goals · about 5 minutes"}</span>
      </button>
      <button type="button" onClick={onOpen} className="h-8 px-3.5 rounded-full bg-[#FAF9F6] text-[#3A352F] text-[12.5px] flex-shrink-0">{started ? "Continue" : "Start"}</button>
      <button type="button" onClick={onHide} aria-label="Not now" className="w-7 h-7 -mr-1.5 flex items-center justify-center opacity-60 flex-shrink-0"><X className="w-3.5 h-3.5" /></button>
    </div>
  );
}

// The year, for the look back: photos and a few real highlights.
async function yearOf(prev) {
  const safe = (p) => p.catch(() => []);
  const [all, places, posts] = await Promise.all([loadAll().catch(() => null), safe(ent.SavedPlace.list()), safe(ent.Post.list())]);
  const trips = (all?.trips || []).filter((t) => inYear(t.start_date, prev));
  const goals = (all?.goals || []).filter((g) => goalDone(g) && inYear(g.updated_date, prev));
  const newPlaces = (places || []).filter((p) => inYear(p.created_date, prev));
  const went = (places || []).filter((p) => p.visited && inYear(p.visited_on || p.updated_date, prev));
  const fav = [...went].sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0))[0];
  const photos = [
    ...trips.map((t) => t.hero_image_url),
    ...went.map((p) => p.photo_url),
    ...(posts || []).filter((p) => inYear(p.date || p.created_date, prev)).map((p) => p.photo_url),
    ...newPlaces.map((p) => p.photo_url),
  ].filter(Boolean);
  const y = all ? computeYear(all, prev) : {};
  return {
    photos: [...new Set(photos)].slice(0, 9),
    trips: trips.map((t) => t.title).filter(Boolean),
    goals: goals.map((g) => g.title).filter(Boolean),
    newPlaces: newPlaces.length, fav: fav?.name || null,
    busiest: y.busiest ? (MON.find((m) => m.startsWith(y.busiest.label)) || y.busiest.label) : null,
    tasks: y.tasks || 0,
  };
}

// "My 2027" card, sized for Instagram Stories.
async function makeCard({ year, phrase, goals, photo }) {
  const W = 1080, H = 1920;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d");
  try { await Promise.all([document.fonts.load('italic 500 120px "Cormorant Garamond"'), document.fonts.load('400 40px "Inter"')]); } catch { /* fallback fonts */ }
  const g = x.createLinearGradient(0, 0, W * 0.4, H); g.addColorStop(0, "#C6B3A2"); g.addColorStop(1, "#3A352F");
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  if (photo) {
    await new Promise((res) => {
      const img = new Image(); img.crossOrigin = "anonymous";
      img.onload = () => { try { const s = Math.max(W / img.width, H / img.height); x.drawImage(img, (W - img.width * s) / 2, (H - img.height * s) / 2, img.width * s, img.height * s); } catch { /* keep the gradient */ } res(); };
      img.onerror = res; img.src = photo;
    });
    const sh = x.createLinearGradient(0, H * 0.25, 0, H); sh.addColorStop(0, "rgba(58,53,47,0.05)"); sh.addColorStop(1, "rgba(58,53,47,0.88)");
    x.fillStyle = sh; x.fillRect(0, 0, W, H);
  }
  x.fillStyle = "#FAF9F6"; x.textBaseline = "alphabetic";
  x.font = '500 34px "Inter", sans-serif';
  if ("letterSpacing" in x) x.letterSpacing = "8px";
  x.fillText(`MY ${year}`, 90, 150);
  if ("letterSpacing" in x) x.letterSpacing = "0px";
  x.font = 'italic 500 128px "Cormorant Garamond", Georgia, serif';
  const words = String(phrase || `${year}`).split(/\s+/); const lines = []; let cur = "";
  for (const w of words) { const t = cur ? `${cur} ${w}` : w; if (x.measureText(t).width > W - 180 && cur) { lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur);
  let y = H - 560 - (lines.length - 1) * 130 - Math.max(0, Math.min(goals.length, 6) - 3) * 70;
  for (const l of lines) { x.fillText(l, 90, y); y += 130; }
  y += 30;
  x.font = '400 44px "Inter", sans-serif';
  for (const gl of goals.slice(0, 6)) { x.fillText(`${gl.e || "·"}  ${gl.title}`.slice(0, 40), 90, y); y += 70; }
  x.globalAlpha = 0.8;
  x.font = 'italic 500 60px "Cormorant Garamond", Georgia, serif'; x.fillText("guía", 90, H - 110);
  x.font = '400 30px "Inter", sans-serif'; x.fillText("@my.guia.app", W - 90 - x.measureText("@my.guia.app").width, H - 116);
  x.globalAlpha = 1;
  try { return await new Promise((res) => c.toBlob(res, "image/png")); } catch { return null; }
}

function Confetti() {
  const bits = useMemo(() => Array.from({ length: 36 }, (_, i) => ({ l: Math.random() * 100, d: Math.random() * 0.8, t: 1.6 + Math.random() * 1.2, c: ["#A7773F", "#C6B3A2", "#A77C81", "#7D8A53", "#E8E2DA"][i % 5], r: Math.random() * 360 })), []);
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden z-[66]" aria-hidden="true">
      <style>{"@keyframes guiafall{0%{transform:translateY(-10vh) rotate(0)}100%{transform:translateY(105vh) rotate(540deg)}}"}</style>
      {bits.map((b, i) => <span key={i} style={{ position: "absolute", left: `${b.l}%`, top: 0, width: 8, height: 12, borderRadius: 2, background: b.c, transform: `rotate(${b.r}deg)`, animation: `guiafall ${b.t}s ${b.d}s ease-in forwards` }} />)}
    </div>
  );
}

export function YearResetSheet({ year, prefs, onClose, onDone }) {
  const prev = year - 1;
  const blank = { step: 0, proud: "", leave: "", carry: "", phrase: "", photo: "", areas: [], goals: [] };
  const [f, setF] = useState(() => {
    try {
      const d = { ...blank, ...JSON.parse(localStorage.getItem(draftKey(year)) || "{}") };
      // Drafts from the first version: steps and goals had another shape.
      if (d.goals.some((g) => !g || typeof g.title !== "string")) d.goals = [];
      d.goals = d.goals.filter((g) => g.title.trim());
      if (d.step > 6 || !("areas" in JSON.parse(localStorage.getItem(draftKey(year)) || "{}"))) d.step = 0;
      return d;
    } catch { return blank; }
  });
  const [yr, setYr] = useState(null);
  const [ideas, setIdeas] = useState(null); // { phrases, goals: { area: [..] } }
  const [own, setOwn] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [card, setCard] = useState(null); // { blob, url }
  const fileRef = useRef(null);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  useEffect(() => { if (f.step < 6) { try { localStorage.setItem(draftKey(year), JSON.stringify(f)); } catch { /* private mode */ } } }, [f, year]);
  useEffect(() => { yearOf(prev).then(setYr).catch(() => setYr({ photos: [], trips: [], goals: [] })); }, [prev]);
  const lastPhrase = String(prefs?.monthly_word || "").trim() && Number(prefs?.year_word_year || prev) !== year ? String(prefs.monthly_word).trim() : "";

  // One AI call once the questions are answered: phrase ideas and goal ideas by area.
  const getIdeas = async () => {
    if (ideas) return;
    if (!(f.proud || f.leave || f.carry)) { setIdeas({ phrases: [], goals: {} }); return; }
    try {
      const d = await base44.integrations.Core.InvokeLLM({
        prompt: `Someone is starting ${year}. Looking back at ${prev}, they're proudest of: "${f.proud}". Leaving behind: "${f.leave}". Carrying forward: "${f.carry}".${lastPhrase ? ` Their phrase for ${prev} was "${lastPhrase}".` : ""}${yr?.trips?.length ? ` Trips in ${prev}: ${yr.trips.join(", ")}.` : ""} Suggest 3 short phrases for ${year} (1 to 4 words, warm, not cheesy), and for each life area (travel, business, money, health, home, people) 2 specific goals that follow from what they wrote (under 7 words, in their voice). Return JSON {"phrases": [...], "goals": {"travel": [...], "business": [...], "money": [...], "health": [...], "home": [...], "people": [...]}}.`,
        response_json_schema: { type: "object" },
      });
      setIdeas({ phrases: (d?.phrases || []).slice(0, 3).map(String), goals: d?.goals && typeof d.goals === "object" ? d.goals : {} });
    } catch { setIdeas({ phrases: [], goals: {} }); }
  };
  useEffect(() => { if (f.step >= 4 && f.step < 6 && ideas === null) getIdeas(); }, [f.step]); // eslint-disable-line react-hooks/exhaustive-deps

  const goals = f.goals.filter((g) => g.title.trim());
  const has = (t) => goals.some((g) => g.title.trim().toLowerCase() === t.trim().toLowerCase());
  const addGoal = (title, area) => { if (!title.trim() || has(title)) return; setF((x) => ({ ...x, goals: [...x.goals, { title: title.trim(), area }] })); };
  const areaOf = (k) => AREAS.find((a) => a.k === k);

  const upload = async (e) => {
    const file = e.target.files?.[0]; e.target.value = "";
    if (!file) return;
    setBusy(true);
    try { const { file_url } = await base44.integrations.Core.UploadFile({ file }); set("photo")(file_url); } catch { setErr("Couldn't add that photo."); }
    setBusy(false);
  };

  const finish = async () => {
    setBusy(true); setErr("");
    const q1 = `${year}-Q1`;
    try {
      for (const [i, g] of goals.entries()) {
        await ent.Goal.create({ title: g.title.trim(), category: areaOf(g.area)?.cat || "personal", status: "in_progress", sub_tasks: [], quarter: q1, ...(i < MAX_FOCUS ? { focus_quarter: q1 } : {}) });
      }
      const html = [
        f.photo && `<p><img src="${esc(f.photo)}" alt=""></p>`,
        f.proud && `<h3>What I'm proudest of</h3><p>${esc(f.proud)}</p>`,
        f.leave && `<h3>What I'm leaving behind</h3><p>${esc(f.leave)}</p>`,
        f.carry && `<h3>What I'm carrying into ${year}</h3><p>${esc(f.carry)}</p>`,
        f.phrase && `<h3>My phrase for ${year}</h3><p><strong>${esc(f.phrase)}</strong></p>`,
        goals.length && `<h3>${year} goals</h3><ul>${goals.map((g) => `<li>${esc(g.title)}</li>`).join("")}</ul>`,
      ].filter(Boolean).join("");
      await ent.Note.create({ title: `${prev} reflection`, content: html, attachments: [] }).catch(() => {});
      const patch = { ...(f.phrase.trim() ? { monthly_word: f.phrase.trim(), year_word_year: year, year_photo_url: f.photo || null } : {}), year_reset: { ...(prefs?.year_reset || {}), [year]: { done: true, at: new Date().toISOString() } } };
      if (prefs?.id) await ent.UserPreferences.update(prefs.id, patch).catch(() => {});
      window.dispatchEvent(new CustomEvent("guia:prefs-patch", { detail: patch }));
      try { localStorage.removeItem(draftKey(year)); } catch { /* */ }
      setF((x) => ({ ...x, step: 6 }));
      setBusy(false);
      const blob = await makeCard({ year, phrase: f.phrase.trim(), goals: goals.map((g) => ({ title: g.title, e: areaOf(g.area)?.e })), photo: f.photo });
      if (blob) setCard({ blob, url: URL.createObjectURL(blob) });
    } catch { setErr("Couldn't save everything. Check your connection and try again."); setBusy(false); }
  };
  const shareCard = async () => {
    if (!card) return;
    const file = new File([card.blob], `my-${year}.png`, { type: "image/png" });
    try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text: `My ${year} · made with guía` }); return; } } catch (e) { if (e?.name === "AbortError") return; }
    const a = document.createElement("a"); a.href = card.url; a.download = file.name; a.click();
  };

  const seg = f.step <= 3 ? 0 : f.step === 4 ? 1 : 2;
  const q = QUESTIONS[f.step - 1];
  const next = () => set("step")(f.step + 1);
  const dark = "w-full h-12 rounded-full bg-[#3A352F] text-[#FAF9F6] text-[14.5px] font-medium";
  const footer = f.step <= 3
    ? <button type="button" onClick={next} className={dark}>{f.step === 0 ? "Next" : q && !f[q.k].trim() ? "Skip" : "Next"}</button>
    : f.step === 4
      ? <button type="button" onClick={next} className={dark}>{f.phrase.trim() ? "Next" : "Skip for now"}</button>
      : f.step === 5
        ? <button type="button" onClick={finish} disabled={busy || goals.length < 3} className={`${dark} disabled:opacity-45 inline-flex items-center justify-center gap-2`}>{busy && <Loader2 className="w-4 h-4 animate-spin" />}{goals.length < 3 ? `Your goals · ${goals.length} of 3` : "Finish"}</button>
        : <button type="button" onClick={() => onDone(goals.length)} className="w-full h-12 rounded-full border border-border text-[14.5px] font-medium">Done</button>;

  return (
    <div className="fixed inset-0 z-[65] bg-background flex flex-col" style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}>
      {f.step === 6 && <Confetti />}
      <div className="flex items-center gap-2 px-4 pt-3 pb-2">
        {f.step > 0 && f.step < 6 ? <button type="button" onClick={() => set("step")(f.step - 1)} aria-label="Back" className="w-8 h-8 -ml-1 flex items-center justify-center text-muted-foreground"><ChevronLeft className="w-5 h-5" /></button> : <span className="w-8" />}
        <div className="flex-1 flex gap-1.5">{f.step < 6 && [0, 1, 2].map((i) => <span key={i} className={`flex-1 h-[3px] rounded-full ${i <= seg ? "bg-[#3A352F]" : "bg-[#E8E2DA]"}`} />)}</div>
        <button type="button" onClick={f.step === 6 ? () => onDone(goals.length) : onClose} aria-label="Close" className="w-8 h-8 -mr-1 flex items-center justify-center text-muted-foreground"><X className="w-5 h-5" strokeWidth={1.5} /></button>
      </div>

      <div className="flex-1 overflow-y-auto pb-6">
        {f.step === 0 && (
          <>
            {yr?.photos?.length > 0 ? (
              (() => {
                // Each photo sits in its own clipped tile, so big photos can't push the layout around.
                const ph = yr.photos.slice(0, 5);
                const n = ph.length;
                const cols = n === 1 ? "grid-cols-1" : n === 2 ? "grid-cols-2" : "grid-cols-3";
                const rows = n >= 3 ? "grid-rows-2" : "grid-rows-1";
                const span = (i) => (n >= 3 && i === 0 ? "col-span-2 row-span-2" : "");
                return (
                  <div className={`grid ${cols} ${rows} gap-0.5 h-[210px] mt-1 overflow-hidden`}>
                    {ph.slice(0, n >= 3 ? 3 : n).map((p, i) => (
                      <div key={p} className={`relative overflow-hidden min-h-0 min-w-0 bg-secondary ${span(i)}`}>
                        <img src={p} alt="" className="absolute inset-0 w-full h-full object-cover" />
                      </div>
                    ))}
                  </div>
                );
              })()
            ) : <div className="h-[120px] mx-5 rounded-2xl bg-gradient-to-br from-[#C6B3A2] to-[#8F7E74]" />}
            <div className="px-5">
              <h2 className="font-heading text-[34px] text-foreground leading-none mt-4">Your {prev}</h2>
              {!yr ? <p className="text-[13px] text-muted-foreground mt-3 flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" />Gathering your year…</p> : (
                <ul className="mt-4 space-y-2.5 text-[14px] text-foreground">
                  {yr.trips.length > 0 && <li>✈ <span className="font-medium">{yr.trips.slice(0, 3).join(", ")}</span>{yr.trips.length > 3 ? ` and ${yr.trips.length - 3} more` : ""} · {yr.trips.length === 1 ? "your one trip" : `${yr.trips.length} trips`}</li>}
                  {yr.goals.length > 0 && <li>★ Finished <span className="font-medium">{yr.goals[0]}</span>{yr.goals.length > 1 ? ` and ${yr.goals.length - 1} more goal${yr.goals.length > 2 ? "s" : ""}` : ""}</li>}
                  {yr.newPlaces > 0 && <li>☕ {yr.newPlaces} new place{yr.newPlaces === 1 ? "" : "s"} saved{yr.fav ? <>, favorite <span className="font-medium">{yr.fav}</span></> : ""}</li>}
                  {yr.tasks > 0 && <li>✓ {yr.tasks} task{yr.tasks === 1 ? "" : "s"} done{yr.busiest ? <>, busiest in <span className="font-medium">{yr.busiest}</span></> : ""}</li>}
                  {!yr.trips.length && !yr.goals.length && !yr.newPlaces && !yr.tasks && <li className="text-muted-foreground">A quiet year in Guía. Let's make the next one count.</li>}
                </ul>
              )}
            </div>
          </>
        )}

        {f.step >= 1 && f.step <= 3 && q && (
          <div className="px-5 pt-8">
            <p className={lbl}>{f.step} of 3</p>
            <h2 className="font-heading text-[32px] text-foreground leading-tight">{typeof q.q === "function" ? q.q(year) : q.q}</h2>
            <p className="text-[13px] text-muted-foreground mt-1.5">{q.hint}</p>
            <textarea key={q.k} value={f[q.k]} onChange={(e) => set(q.k)(e.target.value)} rows={5} maxLength={600} className="w-full mt-5 bg-card border border-border rounded-2xl px-4 py-3 text-[15px] focus:outline-none focus:border-[#A7773F] resize-none" />
            <p className="text-[11.5px] text-muted-foreground mt-2">Optional. Tap the mic on your keyboard to talk instead.</p>
          </div>
        )}

        {f.step === 4 && (
          <div className="px-5 pt-2">
            <h2 className="font-heading text-[30px] text-foreground leading-tight mt-2">Your phrase for {year}</h2>
            <p className="text-[13px] text-muted-foreground mt-1">A word or a few. It stays on Home all year.</p>
            <div className="relative mt-4 h-[170px] rounded-2xl overflow-hidden bg-gradient-to-br from-[#C6B3A2] to-[#8F7E74]">
              {f.photo && <img src={f.photo} alt="" className="absolute inset-0 w-full h-full object-cover" />}
              <span className="absolute inset-0 bg-gradient-to-t from-[#3A352F]/75 via-transparent to-transparent" />
              <input value={f.phrase} onChange={(e) => set("phrase")(e.target.value)} maxLength={40} placeholder="Type your phrase" autoComplete="off" aria-label="Your phrase"
                className="absolute left-0 right-0 bottom-0 px-4 pb-4 bg-transparent text-[#FAF9F6] placeholder:text-[#FAF9F6]/60 font-heading italic text-[30px] focus:outline-none" />
            </div>
            {lastPhrase && <p className="text-[12px] text-muted-foreground mt-2.5">{prev} was <em>{lastPhrase}</em>.</p>}
            {ideas === null ? <p className="text-[12px] text-muted-foreground mt-3 flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" />Finding ideas from your answers…</p>
              : ideas.phrases.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-3">{ideas.phrases.map((p) => <button key={p} type="button" onClick={() => set("phrase")(p)} className="px-3 py-1.5 rounded-full border border-dashed border-[#D9D0C4] bg-card text-[12.5px] text-muted-foreground">{p}</button>)}</div>
              )}
            <p className={`${lbl} mt-5`}>A picture for {year}</p>
            <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-5 px-5 py-1">
              <button type="button" onClick={() => set("photo")("")} className={`w-16 h-16 rounded-xl flex-shrink-0 bg-gradient-to-br from-[#C6B3A2] to-[#8F7E74] text-[10.5px] text-[#FAF9F6] ${!f.photo ? "ring-2 ring-[#3A352F] ring-offset-2 ring-offset-background" : ""}`}>Plain</button>
              <button type="button" onClick={() => fileRef.current?.click()} className="w-16 h-16 rounded-xl flex-shrink-0 border border-dashed border-border flex flex-col items-center justify-center text-[10.5px] text-muted-foreground gap-0.5">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}Upload</button>
              {f.photo && !(yr?.photos || []).includes(f.photo) && <span className="w-16 h-16 rounded-xl flex-shrink-0 overflow-hidden ring-2 ring-[#3A352F] ring-offset-2 ring-offset-background"><img src={f.photo} alt="" className="w-full h-full object-cover" /></span>}
              {(yr?.photos || []).map((p) => <button key={p} type="button" onClick={() => set("photo")(p)} className={`w-16 h-16 rounded-xl flex-shrink-0 overflow-hidden ${f.photo === p ? "ring-2 ring-[#3A352F] ring-offset-2 ring-offset-background" : ""}`}><img src={p} alt="" className="w-full h-full object-cover" /></button>)}
            </div>
            <input ref={fileRef} type="file" accept="image/*,image/heic,image/heif,.heic,.heif" className="hidden" onChange={upload} />
          </div>
        )}

        {f.step === 5 && (
          <div className="px-5 pt-2">
            <h2 className="font-heading text-[30px] text-foreground leading-tight mt-2">{year} Goals</h2>
            <p className="text-[13px] text-muted-foreground mt-1">Pick a few areas. We'll suggest goals for each, or you can write your own.</p>
            <div className="grid grid-cols-3 gap-1.5 mt-4">
              {AREAS.map((a) => {
                const on = f.areas.includes(a.k);
                return <button key={a.k} type="button" onClick={() => set("areas")(on ? f.areas.filter((x) => x !== a.k) : [...f.areas, a.k])} aria-pressed={on} className={`rounded-xl py-2.5 text-[13px] border ${on ? "bg-[#3A352F] text-[#FAF9F6] border-[#3A352F]" : "bg-card border-border/70 text-foreground"}`}>{a.e} {a.l}</button>;
              })}
            </div>
            {f.areas.map((k) => {
              const a = areaOf(k);
              const list = [...new Set([...(Array.isArray(ideas?.goals?.[k]) ? ideas.goals[k].map(String) : []), ...a.seeds])].filter((t) => !has(t)).slice(0, 4);
              return (
                <div key={k} className="bg-card border border-border/70 rounded-2xl px-3.5 py-3 mt-2.5">
                  <p className={lbl}>Ideas for {a.l}</p>
                  <div className="flex flex-wrap gap-1.5">{list.map((t) => <button key={t} type="button" onClick={() => addGoal(t, k)} className="px-3 py-1.5 rounded-full border border-dashed border-[#D9D0C4] bg-background text-[12.5px] text-muted-foreground">+ {t}</button>)}</div>
                </div>
              );
            })}
            <p className={`${lbl} mt-5`}>Your goals · {goals.length} of 3</p>
            <div className="space-y-1.5">
              {goals.map((g, i) => (
                <div key={g.title} className="flex items-center gap-2.5 bg-card border border-border/70 rounded-xl px-3 py-2.5">
                  <span className="w-6 h-6 rounded-full bg-[#F3EDE6] text-[#A7773F] text-[11.5px] flex items-center justify-center flex-shrink-0">{i + 1}</span>
                  <span className="flex-1 min-w-0 text-[14px]">{g.title}</span>
                  {g.area && <span className="text-[11px] text-muted-foreground">{areaOf(g.area)?.l}</span>}
                  <button type="button" onClick={() => setF((x) => ({ ...x, goals: x.goals.filter((y) => y.title !== g.title) }))} aria-label={`Remove ${g.title}`} className="p-0.5 text-muted-foreground"><X className="w-3.5 h-3.5" /></button>
                </div>
              ))}
              <form onSubmit={(e) => { e.preventDefault(); addGoal(own, f.areas[0] || null); setOwn(""); }} className="flex gap-2">
                <input value={own} onChange={(e) => setOwn(e.target.value)} placeholder="Write your own" maxLength={80} autoComplete="off" className="flex-1 min-w-0 bg-card border border-border rounded-xl px-3 py-2.5 text-[14px] focus:outline-none focus:border-[#A7773F]" />
                <button type="submit" aria-label="Add goal" className={`px-3.5 rounded-xl text-[13px] font-medium ${own.trim() ? "bg-[#3A352F] text-white" : "bg-secondary text-muted-foreground"}`}><Plus className="w-4 h-4" /></button>
              </form>
            </div>
            {err && <p className="text-[12.5px] text-[#9A4A3A] mt-3">{err}</p>}
          </div>
        )}

        {f.step === 6 && (
          <div className="px-5 pt-4 text-center">
            <h2 className="font-heading text-[32px] text-foreground leading-tight">Here's to {year}</h2>
            <p className="text-[13px] text-muted-foreground mt-1">Your goals are in Plan, and your reflection is in Notes.</p>
            <div className="mx-auto mt-5 w-[220px] aspect-[9/16] rounded-2xl overflow-hidden bg-secondary shadow-sm">
              {card ? <img src={card.url} alt={`My ${year} card`} className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>}
            </div>
            <div className="flex justify-center gap-2 mt-4">
              <button type="button" disabled={!card} onClick={shareCard} className="h-10 px-4 rounded-full bg-[#3A352F] text-[#FAF9F6] text-[13px] inline-flex items-center gap-1.5 disabled:opacity-50"><Share className="w-4 h-4" />Share</button>
              {card && <a href={card.url} download={`my-${year}.png`} className="h-10 px-4 rounded-full border border-border text-[13px] inline-flex items-center gap-1.5"><Download className="w-4 h-4" />Save</a>}
            </div>
            <p className="text-[11.5px] text-muted-foreground mt-3 inline-flex items-center gap-1"><Check className="w-3 h-3" />Sized for Instagram Stories</p>
          </div>
        )}
      </div>

      <div className="px-5 pt-3 border-t border-border bg-background" style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 14px)" }}>{footer}</div>
    </div>
  );
}

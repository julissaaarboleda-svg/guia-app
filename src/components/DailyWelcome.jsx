import { useEffect, useRef, useState } from "react";
import { MapPin, Search, LocateFixed, Loader2, Sun, CloudSun, Cloud, CloudFog, CloudDrizzle, CloudRain, Snowflake, CloudLightning, Moon, Target, Flame, Receipt, Plane, Wind } from "lucide-react";
import { ent } from "@/lib/freshEntities";
import { weeklyDue } from "@/lib/weekly";
import { findPlaces, locatePlace, refreshAutoPlace, partOfDay, getWeather, describeWx, dayLines, thoughtFor, nightThoughtFor, weatherTip, weatherPhrase, weatherMood, clockLabel } from "@/lib/welcome";
import WeatherSky from "@/components/WeatherSky";
import NightSky, { NIGHT, moonPhase } from "@/components/NightSky";
import SunArc from "@/components/SunArc";
import WeatherFX from "@/components/WeatherFX";
import AfternoonSky, { CHAMPAGNE } from "@/components/AfternoonSky";
import WelcomeVideo, { pickClip } from "@/components/WelcomeVideo";
import { useNavigate } from "react-router-dom";
import { dayKey } from "@/lib/routines";
import WhatsNewSheet from "@/components/WhatsNewSheet";
import FeelFace from "@/components/routines/FeelFace";
import { FEEL_LEVELS, feelName, feelDay } from "@/lib/feel";
import { whatsNewUnseen, markWhatsNewSeen, headline } from "@/lib/whatsNew";
import { Sparkles, ChevronRight, MoonStar, CircleCheck, Cake, PlaneTakeoff } from "lucide-react";

const WX_ICON = { sun: Sun, sunCloud: CloudSun, cloud: Cloud, fog: CloudFog, drizzle: CloudDrizzle, rain: CloudRain, snow: Snowflake, storm: CloudLightning };
const LINE_ICON = { target: Target, flame: Flame, bill: Receipt, trip: Plane };
const TONE = { cognac: ["#A7773F14", "#A7773F"], mauve: ["#A77C8118", "#8F5F65"], olive: ["#7D8A5318", "#566033"] };
const safe = async (p) => { try { return (await p) || []; } catch { return []; } };

// Breathing: in 4, hold 4, out 6, five rounds.
const PHASES = [["Breathe in", 4, 1, 528], ["Hold", 4, 1, 0], ["Breathe out", 6, 0, 396]];
// Ripple rings in the brand colors: base radius 14, each ring spreads further on the breath in.
const RINGS = [["#A7773F", 0.75], ["#7D8A53", 0.6], ["#A77C81", 0.45], ["#A7773F", 0.3]];
const ROUNDS = 5;

// One welcome per app start (module state resets only when the app restarts).
const BOOT = { shown: false };
const isReload = () => {
  try { return performance.getEntriesByType("navigation")[0]?.type === "reload"; } catch { return false; }
};

function Sky({ part }) {
  if (part === "evening") {
    return (
      <svg viewBox="0 0 320 90" width="100%" height="90" aria-hidden="true">
        <g className="dw-rise">
          <circle cx="160" cy="48" r="26" fill="#A7773F" opacity="0.9" />
          <circle cx="172" cy="40" r="24" fill="#FAF9F6" />
          {[[96, 30], [226, 24], [250, 56], [72, 60], [200, 70]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.8" fill="#A7773F" opacity="0.6" />)}
        </g>
        <line x1="20" y1="89" x2="300" y2="89" stroke="#D9CFBF" />
      </svg>
    );
  }
  const high = part === "afternoon";
  const cy = high ? 52 : 90, r = high ? 26 : 36;
  const rays = high
    ? [[160, 14, 160, 4], [128, 26, 120, 18], [192, 26, 200, 18], [118, 52, 106, 52], [202, 52, 214, 52], [128, 78, 120, 86], [192, 78, 200, 86]]
    : [[160, 44, 160, 30], [126, 57, 116, 47], [194, 57, 204, 47], [106, 82, 92, 78], [214, 82, 228, 78]];
  return (
    <svg viewBox="0 0 320 90" width="100%" height="90" aria-hidden="true">
      <g className="dw-rise">
        <circle cx="160" cy={cy} r={r} fill="#A7773F" opacity="0.9" />
        <g stroke="#A7773F" strokeWidth="2.5" strokeLinecap="round" opacity="0.7">
          {rays.map(([a, b, c, d], i) => <line key={i} x1={a} y1={b} x2={c} y2={d} />)}
        </g>
      </g>
      <line x1="20" y1="89" x2="300" y2="89" stroke="#D9CFBF" />
    </svg>
  );
}

export default function DailyWelcome({ user, prefs }) {
  const [show, setShow] = useState(false);
  // While deciding whether the welcome shows on this start, cover Home with a
  // plain ivory screen so Home doesn't flash first and then get covered.
  const [deciding, setDeciding] = useState(() => {
    if (BOOT.shown || isReload()) return false;
    try { const raw = JSON.parse(localStorage.getItem("guia:nav-prefs") || "null"); if (raw?.welcome_off) return false; } catch { /* ignore */ }
    return true;
  });
  useEffect(() => { if (!deciding) return; const t = setTimeout(() => setDeciding(false), 4000); return () => clearTimeout(t); }, [deciding]);
  const [leaving, setLeaving] = useState(false);
  const [mode, setMode] = useState("welcome"); // welcome | breathe
  const [wx, setWx] = useState(null);
  const [lines, setLines] = useState(null);
  const [doneToday, setDoneToday] = useState(null);
  // The check-in: "ask" (faces), then a saved log with an optional note.
  const [feelState, setFeelState] = useState(null); // null | "ask" | "saved" | "noted" | "done"
  const [feelRec, setFeelRec] = useState(null);
  const [feelNote, setFeelNote] = useState("");
  const pickFeel = async (v) => {
    const at = new Date().toISOString();
    setFeelRec({ level: v, id: feelRec?.id || null }); setFeelState("saved");
    try {
      if (feelRec?.id) await ent.FeelLog.update(feelRec.id, { level: v });
      else { const rec = await ent.FeelLog.create({ at, day: dayKey(), level: v, tags: [], took: [], note: "", source: "welcome" }); setFeelRec({ level: v, id: rec?.id || null }); }
      window.dispatchEvent(new CustomEvent("guia:feel-saved"));
    } catch { setFeelState("ask"); }
  };
  const saveFeelNote = async () => {
    const n = feelNote.trim();
    setFeelState("noted");
    if (n && feelRec?.id) { try { await ent.FeelLog.update(feelRec.id, { note: n }); window.dispatchEvent(new CustomEvent("guia:feel-saved")); } catch { /* kept on screen */ } }
  };
  const [tripToday, setTripToday] = useState(null); // { id, title, to, flight: "7:40 AM", leave: "5:40 AM" }
  const nav = useNavigate();
  // Chimes and weather sounds are always on; people use their phone's volume.
  const chimes = true;
  const [cue, setCue] = useState({ text: "Breathe in", count: 4, round: 1, scale: 0, dur: 0 });
  const ctxRef = useRef(null);
  const timerRef = useRef(null);
  const chimesRef = useRef(chimes);
  chimesRef.current = chimes;

  const part = partOfDay();
  // Night look from 5 PM until 5 AM: night-blue sky, gold accents.
  const night = part === "evening" || new Date().getHours() < 5;
  const [freshPlace, setFreshPlace] = useState(null);
  const place = freshPlace || prefs?.weather_place;
  const [cityOpen, setCityOpen] = useState(false);
  const [cityQ, setCityQ] = useState("");
  const [cityRes, setCityRes] = useState(null);
  const [cityMsg, setCityMsg] = useState("");

  const searchCity = async () => {
    if (!cityQ.trim()) return;
    setCityMsg("Searching…"); setCityRes(null);
    try {
      const r = await findPlaces(cityQ.trim());
      setCityRes(r); setCityMsg(r.length ? "" : "No places found. Try just the city name.");
    } catch { setCityMsg("Couldn't search right now."); }
  };
  const savePrefs = async (data) => {
    try {
      if (prefs?.id) await ent.UserPreferences.update(prefs.id, data);
      else if (user?.email) {
        const found = await ent.UserPreferences.filter({ user_email: user.email });
        if (found[0]) await ent.UserPreferences.update(found[0].id, data);
        else await ent.UserPreferences.create({ user_email: user.email, ...data });
      }
      const raw = JSON.parse(localStorage.getItem("guia:nav-prefs") || "null");
      if (raw) localStorage.setItem("guia:nav-prefs", JSON.stringify({ ...raw, ...data }));
    } catch { /* weather still shows for now */ }
  };
  const applyPlace = (r, extra = {}) => {
    setFreshPlace(r); setCityOpen(false); setCityRes(null); setCityMsg("");
    window.dispatchEvent(new CustomEvent("guia:weather-place", { detail: r }));
    savePrefs({ weather_place: r, ...extra });
  };
  const pickCity = (r) => applyPlace(r, { weather_auto: false });
  const [locating, setLocating] = useState(false);
  const locateMe = async () => {
    setLocating(true); setCityMsg("");
    try { applyPlace(await locatePlace(), { weather_auto: true }); }
    catch { setCityMsg("Location is off for Guía. You can type a city instead."); setCityOpen(true); }
    setLocating(false);
  };

  // "Use my location" on: quietly follow the person when they've moved.
  // Runs once per app start, and never shows a permission prompt by itself.
  const autoRan = useRef(false);
  useEffect(() => {
    if (!user || !prefs?.weather_auto || autoRan.current) return;
    autoRan.current = true;
    refreshAutoPlace(prefs.weather_place).then((p) => { if (p) applyPlace(p, { weather_auto: true }); }).catch(() => {});
  }, [user, prefs?.weather_auto]);

  // Decide whether to show on this app start.
  useEffect(() => {
    if (!user) return;
    const open = (force) => {
      // Shows each time the app starts fresh (fully closed, then opened).
      // A fresh start = this JavaScript just loaded and it wasn't a reload.
      // (iPhone home-screen apps can keep sessionStorage after being closed,
      // so we don't rely on it.) BOOT guards against showing twice per start.
      if (!force && (BOOT.shown || isReload() || prefs?.welcome_off)) { setDeciding(false); return; }
      // The weekly review pop-up takes this start's turn instead. The prefs we
      // start with can be an old cached copy, so confirm with the saved ones.
      if (!force && weeklyDue(prefs)) {
        BOOT.shown = true;
        (async () => {
          let fresh = null;
          try { const list = await ent.UserPreferences.filter({ user_email: user.email }); fresh = list?.find((x) => x.id === prefs?.id) || list?.[0] || null; } catch { /* keep cached */ }
          if (fresh && !weeklyDue({ ...prefs, ...fresh })) { setMode("welcome"); setLeaving(false); setShow(true); }
          setDeciding(false);
        })();
        return;
      }
      BOOT.shown = true;
      // Settings may have just changed the city; read the latest saved copy.
      try { const raw = JSON.parse(localStorage.getItem("guia:nav-prefs") || "null"); if (raw?.weather_place) setFreshPlace(raw.weather_place); } catch { /* ignore */ }
      setMode("welcome"); setLeaving(false); setShow(true); setDeciding(false);
    };
    open(false);
    const onForce = () => open(true);
    window.addEventListener("guia:welcome-show", onForce);
    return () => window.removeEventListener("guia:welcome-show", onForce);
  }, [user, prefs?.welcome_off]);

  // Load the day once it's showing. The content waits until the day and the
  // weather are both in (or 2.5s pass), then everything comes in together,
  // top to bottom, so nothing pops in or jumps around afterwards.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!show) return;
    let alive = true;
    const day = (async () => {
      const [tasks, routines, finItems, trips, goals] = await Promise.all([safe(ent.Task.list()), safe(ent.Routine.list()), safe(ent.FinanceItem.list()), safe(ent.Trip.list()), safe(ent.Goal.list())]);
      if (alive) setLines(dayLines({ tasks, routines, finItems, trips, goals }));
      // Evenings: what got done today.
      const today = dayKey();
      const tasksDone = tasks.filter((t) => t.completed && t.completed_at && dayKey(new Date(t.completed_at)) === today).length;
      const routinesDone = routines.filter((r) => { const got = ((r.log || {})[today] || []).length; return got > 0 && got >= Math.max(1, (r.steps || []).length); }).length;
      if (alive) setDoneToday({ tasks: tasksDone, routines: routinesDone });
      // Checked in today already? Then the check-in card stays away.
      const feel = await safe(ent.FeelLog.list());
      if (alive) setFeelState(feel.some((l) => feelDay(l) === today) ? "done" : "ask");
      // Travel day: a trip that starts today, with its first flight if there is one.
      const trip = trips.find((t) => t.start_date && String(t.start_date).slice(0, 10) === today);
      if (alive) {
        if (!trip) setTripToday(null);
        else {
          const day0 = (trip.itinerary || []).find((d) => d.date === today) || (trip.itinerary || [])[0];
          const fl = (day0?.activities || []).find((a) => /flight/i.test(a.activity || a.type || "") && a.time);
          const [h, m] = fl ? String(fl.time).split(":").map(Number) : [];
          const to = fl?.arrival_city || (trip.cities || [])[(trip.cities || []).length - 1] || (trip.countries || [])[0] || "";
          setTripToday({
            id: trip.id, title: trip.title || trip.name || "Your trip", to,
            flight: fl && !Number.isNaN(h) ? clockLabel(h + (m || 0) / 60) : null,
            leave: fl && !Number.isNaN(h) ? clockLabel(Math.max(0, h + (m || 0) / 60 - 2)) : null,
          });
        }
      }
    })();
    const weather = place ? getWeather(place).then((w) => { if (alive) setWx(w); }).catch(() => {}) : Promise.resolve();
    const cap = new Promise((r) => setTimeout(r, 2500));
    Promise.race([Promise.all([day, weather]), cap]).then(() => { if (alive) setReady(true); });
    return () => { alive = false; };
  }, [show, place]);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  // At night, paint the page behind the welcome and the status bar night blue
  // too, so iPhone doesn't blend the ivory page into the top of the screen.
  useEffect(() => {
    const isNight = partOfDay() === "evening" || new Date().getHours() < 5;
    const champ = false; // afternoons now open on a video over ivory
    if (!(show || deciding) || !(isNight || champ)) return;
    const tone = isNight ? NIGHT.sky : CHAMPAGNE.top;
    const html = document.documentElement, body = document.body;
    const meta = document.querySelector('meta[name="theme-color"]');
    const prev = { h: html.style.backgroundColor, b: body.style.backgroundColor, m: meta?.getAttribute("content") };
    html.style.backgroundColor = tone; body.style.backgroundColor = tone; meta?.setAttribute("content", tone);
    return () => { html.style.backgroundColor = prev.h; body.style.backgroundColor = prev.b; if (meta && prev.m) meta.setAttribute("content", prev.m); };
  }, [show, deciding]);


  // Fit the whole welcome on one screen: the video shrinks (never the content)
  // until everything from the date to "Start my day" shows without scrolling.
  const colRef = useRef(null);
  const spacerRef = useRef(null);
  const [heroH, setHeroH] = useState(null);
  useEffect(() => {
    if (!(show && mode === "welcome")) return;
    const fit = () => {
      const col = colRef.current, sp = spacerRef.current;
      if (!col || !sp) return;
      const last = col.lastElementChild, prev = last?.previousElementSibling;
      // offsetTop ignores the rise-in animation, so this is right even mid-animation.
      const gap = last && prev ? Math.max(0, last.offsetTop - (prev.offsetTop + prev.offsetHeight)) : 0;
      const rest = col.scrollHeight - sp.offsetHeight - gap; // everything but the video space
      const vh = window.innerHeight;
      const max = Math.min(Math.max(vh * 0.56, 300), 620);
      const want = Math.max(150, Math.min(max, vh - rest + 120 - 8));
      setHeroH((h) => (h && Math.abs(h - want) < 2 ? h : Math.round(want)));
    };
    const ro = new ResizeObserver(() => requestAnimationFrame(fit));
    if (colRef.current) ro.observe(colRef.current);
    window.addEventListener("resize", fit);
    const t = setTimeout(fit, 50);
    return () => { ro.disconnect(); window.removeEventListener("resize", fit); clearTimeout(t); };
  }, [show, mode, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  const chime = (f) => {
    const ctx = ctxRef.current;
    if (!chimesRef.current || !ctx || !f) return;
    try {
      const t = ctx.currentTime;
      [f, f * 1.5].forEach((fr, i) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = "sine"; o.frequency.value = fr;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(i ? 0.03 : 0.08, t + 0.04);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
        o.connect(g).connect(ctx.destination);
        o.start(t); o.stop(t + 2.3);
      });
    } catch { /* sound is optional */ }
  };
  const wakeAudio = () => {
    try {
      if (!ctxRef.current) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) ctxRef.current = new AC(); }
      ctxRef.current?.resume?.();
    } catch { /* ignore */ }
  };

  // "New in Guía": a card above Start my day, once per release.
  const newRelease = whatsNewUnseen(prefs);
  const [wnOpen, setWnOpen] = useState(null); // the release being read (kept even after it's marked seen)

  const close = () => {
    // A note typed but not saved still goes with the check-in.
    if (feelState === "saved" && feelNote.trim() && feelRec?.id) ent.FeelLog.update(feelRec.id, { note: feelNote.trim() }).catch(() => {});
    clearTimeout(timerRef.current);
    setLeaving(true);
    setTimeout(() => { setShow(false); setReady(false); }, 500);
  };

  const breathe = () => {
    if (chimesRef.current) wakeAudio();
    setMode("breathe");
    let round = 1, ph = 0, left = PHASES[0][1];
    const step = () => {
      const [text, dur, scale, f] = PHASES[ph];
      if (left === dur) { setCue({ text, count: left, round, scale, dur }); chime(f); }
      else setCue((c) => ({ ...c, count: left }));
      left -= 1;
      if (left < 1) {
        ph += 1;
        if (ph >= PHASES.length) {
          ph = 0; round += 1;
          if (round > ROUNDS) {
            timerRef.current = setTimeout(() => { setCue({ text: "Well done", count: "", round: 0, scale: 0.35, dur: 1.5 }); chime(660); timerRef.current = setTimeout(close, 1800); }, 1000);
            return;
          }
        }
        left = PHASES[ph][1];
      }
      timerRef.current = setTimeout(step, 1000);
    };
    setCue({ text: "Get comfortable", count: "", round: 1, scale: 0, dur: 0 });
    timerRef.current = setTimeout(step, 1200);
  };

  if (!show) return deciding ? <div data-guia-overlay className="fixed inset-0 z-[79]" style={{ background: night ? NIGHT.sky : "#FAF9F6" }} aria-hidden="true" /> : null;
  const T = night
    ? { root: "text-[#FAF9F6]", muted: "text-[#A9A2B8]", faint: "text-[#8F89A3]", body: "text-[#E9E2D6]", accent: "text-[#E6C79A]", card: "bg-[#FAF9F6]/[0.07] border border-[#FAF9F6]/[0.12]", rule: "border-[#FAF9F6]/[0.08]", chip: "bg-[#E6C79A]/[0.12]" }
    : { root: "text-[#3A352F]", muted: "text-[#7A716A]", faint: "text-[#9A9088]", body: "text-[#3A352F]", accent: "text-[#A7773F]", card: "bg-white border border-[#E8E0D2]", rule: "border-[#EFE8DC]", chip: "bg-[#EFE8DC]" };
  const moon = night ? moonPhase() : null;

  const first = (prefs?.display_name || user?.full_name || "").trim().split(/\s+/)[0];
  const greet = part === "morning" ? "Good morning" : part === "afternoon" ? "Good afternoon" : "Good evening";
  const dateStr = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }).toUpperCase();
  const w = wx ? describeWx(wx.code) : null;
  const WxIcon = w ? (!wx.isDay && w.icon === "sun" ? Moon : WX_ICON[w.icon] || Cloud) : null;
  const mood = wx && w ? weatherMood(wx, w.icon) : null;
  const md = new Date();
  const birthday = !!prefs?.birthday && String(prefs.birthday).slice(-5) === `${String(md.getMonth() + 1).padStart(2, "0")}-${String(md.getDate()).padStart(2, "0")}`;
  const nowH = md.getHours() + md.getMinutes() / 60;
  const afternoon = !night && part === "afternoon";
  const daylight = afternoon && wx?.sunset != null && wx.sunset > nowH ? (() => { const left = wx.sunset - nowH, hh = Math.floor(left), mm = Math.round((left - hh) * 60); return `Sunset at ${clockLabel(wx.sunset)} · ${hh ? `${hh} h ` : ""}${mm} min of daylight left`; })() : null;
  const clearSky = w && (w.icon === "sun" || w.icon === "sunCloud");
  // Julissa's own videos across the top; birthdays and snow keep their drawn scenes.
  const clip = pickClip({ night, part, mood, birthday, nowH, sunset: wx?.sunset });
  const champagne = !clip && afternoon && !birthday && !["storm", "rain", "snow"].includes(mood);
  if (champagne) { T.card = "bg-[#FFFCF8]/[0.85] border border-[#E8DCCD]"; T.rule = "border-[#EDE3D6]"; T.chip = "bg-[#F3E7D8]"; }
  const goBtn = tripToday ? "Open my trip" : birthday ? "Start my birthday" : night ? "Settle in" : afternoon ? "Back to my day" : "Start my day";
  const onGo = () => { if (tripToday) { close(); setTimeout(() => nav(`/travel?openTrip=${tripToday.id}`), 450); } else close(); };

  return (
    <div data-guia-overlay style={clip && !night ? { backgroundColor: "#3A352F", backgroundImage: "linear-gradient(#FAF9F6, #FAF9F6)" } : { background: night ? NIGHT.sky : champagne ? CHAMPAGNE.bg : mood === "heat" ? "#F8EFE2" : mood === "storm" ? "#ECE7DE" : mood === "rain" ? "#F2EFE9" : "#FAF9F6" }} className={`fixed inset-0 z-[100] ${T.root} overflow-y-auto transition-all duration-500 ${leaving ? "opacity-0 -translate-y-6" : "opacity-100"}`}
      role="dialog" aria-label="Daily welcome">
      <style>{`
        @keyframes dwRise{from{transform:translateY(36px);opacity:0}to{transform:none;opacity:1}}
        @keyframes dwUp{from{transform:translateY(12px);opacity:0}to{transform:none;opacity:1}}
        .dw-rise{animation:dwRise 1.2s cubic-bezier(.16,1,.3,1) both}
        .dw-a1{animation:dwUp .55s ease both .15s}.dw-a2{animation:dwUp .55s ease both .27s}.dw-a3{animation:dwUp .55s ease both .39s}.dw-a4{animation:dwUp .55s ease both .51s}.dw-a5{animation:dwUp .55s ease both .63s}.dw-a6{animation:dwUp .55s ease both .75s}
        @keyframes dwFade{from{opacity:0}to{opacity:1}}.dw-late{animation:dwFade .6s ease both}
        @keyframes dwHold{0%,100%{filter:none}50%{filter:brightness(1.15)}}
        .dw-hold{animation:dwHold 1.4s ease-in-out infinite}
        @media (prefers-reduced-motion: reduce){.dw-rise,.dw-a1,.dw-a2,.dw-a3,.dw-a4,.dw-a5,.dw-a6,.dw-late{animation:none}}
      `}</style>
      {wnOpen && <WhatsNewSheet releases={[wnOpen]} onClose={() => setWnOpen(null)} onLeave={close} />}
      {mode === "welcome" && ready && clip && <WelcomeVideo clip={clip} bg={night ? NIGHT.sky : "#FAF9F6"} height={heroH} />}
      {mode === "welcome" && ready && champagne && <AfternoonSky />}
      {mode === "welcome" && ready && !clip && <WeatherFX mood={birthday ? "confetti" : mood} night={night} plane={!!tripToday} />}
      <div ref={colRef} className="relative z-10 max-w-md mx-auto px-5 min-h-full flex flex-col" style={{ paddingTop: "calc(env(safe-area-inset-top) + 20px)", paddingBottom: "calc(env(safe-area-inset-bottom) + 20px)" }}>
        {mode === "welcome" && !ready ? null : mode === "welcome" ? (
          <>
            {clip ? <div ref={spacerRef} aria-hidden="true" style={{ height: heroH ? heroH - 120 : "calc(min(max(56vh, 300px), 620px) - 120px)" }} /> : night ? <div className="-mx-5"><NightSky kind={w?.icon || "sun"} /></div> : afternoon && clearSky && mood !== "wind" && wx?.sunrise != null && wx?.sunset != null && nowH < wx.sunset ? <SunArc rise={wx.sunrise} set={wx.sunset} /> : wx && w ? <WeatherSky kind={w.icon} night={!wx.isDay} part={part} /> : <Sky part={part} />}
            {(birthday || tripToday) && (
              <div className="dw-a1 flex justify-center mt-1">
                <span className={`inline-flex items-center gap-1.5 text-[12px] rounded-full px-3 py-1 ${night ? "bg-[#E6C79A]/[0.14] text-[#E6C79A]" : "bg-[#EFE8DC] text-[#8A5F2F]"}`}>
                  {tripToday ? <PlaneTakeoff className="w-3.5 h-3.5" /> : <Cake className="w-3.5 h-3.5" />}{tripToday ? "Travel day" : "Happy birthday"}
                </span>
              </div>
            )}
            <p className={`dw-a1 text-center text-[11px] tracking-[0.2em] ${T.muted} mt-2`}>{dateStr}</p>
            <h1 className="dw-a1 font-heading text-center text-[28px] leading-[1.12] mt-1">{birthday ? "Happy birthday" : greet}{first ? "," : ""}<br /><span className={night ? "text-[#E6C79A]" : ""}>{first}</span></h1>
            {wx && w ? (
              <div className="dw-a2 text-center mt-1.5 mb-4">
                <p className={`text-[14px] ${T.body} flex items-center justify-center gap-1.5`}>
                  <WxIcon className={`w-[17px] h-[17px] ${T.accent}`} strokeWidth={1.75} />
                  {weatherPhrase(wx, w, night || !wx.isDay)} · {night ? `low ${wx.lo}°` : `high ${wx.hi}°`}
                </p>
                {tripToday ? <p className={`text-[12.5px] ${T.muted} mt-1`}>{tripToday.to ? `Today you head to ${tripToday.to}. Buen viaje.` : `${tripToday.title} starts today. Buen viaje.`}</p>
                  : birthday ? <p className={`text-[12.5px] ${T.muted} mt-1`}>Today is yours. Nothing on your list has to happen.</p>
                  : weatherTip(wx, w.icon) && <p className={`text-[12.5px] ${T.muted} mt-1`}>{weatherTip(wx, w.icon)}</p>}
                {daylight && <p className={`text-[12.5px] ${T.muted} mt-0.5`}>{daylight}</p>}
                {place?.name && <p className={`text-[11px] ${T.faint} mt-1 flex items-center justify-center gap-1`}><MapPin className="w-3 h-3" strokeWidth={1.6} />{place.name}{moon ? ` · ${moon.name}` : ""}</p>}
              </div>
            ) : (
              <p className={`dw-a2 text-center text-[13px] italic ${T.muted} mt-1 mb-4`}>{moon ? `Tonight's moon: ${moon.name}` : "Everything that matters, in one place."}</p>
            )}

            {newRelease && (
              <button type="button" onClick={() => { setWnOpen(newRelease); markWhatsNewSeen(); }}
                className={`dw-a2 w-full mb-2.5 text-left ${night ? T.card : "bg-white border border-[#E6D3B0]"} rounded-2xl px-3.5 py-3 flex items-center gap-3`}>
                <span className={`w-9 h-9 rounded-full ${T.chip} flex items-center justify-center flex-shrink-0`}><Sparkles className={`w-[18px] h-[18px] ${T.accent}`} strokeWidth={1.7} /></span>
                <span className="flex-1 min-w-0">
                  <span className={`block text-[10.5px] tracking-[0.14em] font-semibold ${T.accent}`}>NEW IN GUÍA</span>
                  <span className={`block text-[14px] ${T.body} truncate`}>{headline(newRelease)}</span>
                </span>
                <ChevronRight className={`w-4 h-4 ${T.accent}`} />
              </button>
            )}

            {((lines && lines.length > 0) || tripToday?.flight || (night && doneToday && (doneToday.tasks || doneToday.routines))) && (
              <div className={`dw-a3 ${T.card} rounded-2xl px-4 py-2.5 mb-2.5`}>
                <p className={`text-[12px] ${T.accent} mb-0.5`}>{tripToday ? "Trip day" : night ? "Tonight" : afternoon ? "Your afternoon" : "Your day"}</p>
                {tripToday?.flight && (
                  <div className={`flex items-center gap-2.5 py-1.5 text-[13px] ${night ? T.body : ""}`}>
                    <span className="w-[30px] h-[30px] rounded-[9px] flex items-center justify-center flex-shrink-0" style={night ? { background: "#E6C79A1F", color: "#E6C79A" } : { background: "#7D8A5318", color: "#566033" }}><PlaneTakeoff className="w-4 h-4" strokeWidth={1.75} /></span>
                    <span className="flex-1 min-w-0">Flight <span className="font-medium">{tripToday.flight}</span> · leave by {tripToday.leave}</span>
                  </div>
                )}
                {(lines || []).filter((l) => !(tripToday && l.icon === "trip")).map((l, i) => {
                  const Icon = LINE_ICON[l.icon] || Target;
                  const [bg, fg] = night ? ["#E6C79A1F", "#E6C79A"] : TONE[l.tone] || TONE.cognac;
                  return (
                    <div key={i} className={`flex items-center gap-2.5 py-1.5 text-[13px] ${night ? T.body : ""} ${i ? `border-t ${T.rule}` : ""}`}>
                      <span className="w-[30px] h-[30px] rounded-[9px] flex items-center justify-center flex-shrink-0" style={{ background: bg, color: fg }}><Icon className="w-4 h-4" strokeWidth={1.75} /></span>
                      <span className="flex-1 min-w-0">{l.parts.map((p, j) => (typeof p === "string" ? <span key={j}>{p}</span> : <span key={j} className="font-medium">{p.b}</span>))}</span>
                    </div>
                  );
                })}
                {night && doneToday && (doneToday.tasks > 0 || doneToday.routines > 0) && (
                  <div className={`flex items-center gap-2.5 py-1.5 text-[13px] ${T.body} ${(lines || []).length ? `border-t ${T.rule}` : ""}`}>
                    <span className="w-[30px] h-[30px] rounded-[9px] flex items-center justify-center flex-shrink-0" style={{ background: "#7D8A5333", color: "#C5CFA3" }}><CircleCheck className="w-4 h-4" strokeWidth={1.75} /></span>
                    <span className="flex-1 min-w-0">Done today: {[doneToday.tasks && `${doneToday.tasks} task${doneToday.tasks === 1 ? "" : "s"}`, doneToday.routines && `${doneToday.routines} routine${doneToday.routines === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}</span>
                  </div>
                )}
              </div>
            )}

            {(feelState === "ask" || feelState === "saved" || feelState === "noted") && (
              <div className={`dw-a4 ${T.card} rounded-2xl px-4 py-3 mb-2.5`}>
                {feelState === "ask" ? (
                  <>
                    <p className="text-[14px] mb-2">{night ? "How was today?" : "How are you feeling?"}</p>
                    <div className="flex gap-1" role="radiogroup" aria-label={night ? "How was today" : "How you feel"}>
                      {FEEL_LEVELS.map((l) => (
                        <button key={l.v} type="button" role="radio" aria-checked={false} aria-label={l.name} onClick={() => pickFeel(l.v)} className="flex-1 rounded-xl py-1.5 text-center">
                          <FeelFace v={l.v} size={30} color={night ? "#E9E2D6" : undefined} className="mx-auto" />
                          <span className={`block text-[9.5px] mt-0.5 ${T.muted}`}>{l.name}</span>
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-center gap-2.5">
                      <FeelFace v={feelRec?.level} size={26} color={night ? "#E6C79A" : undefined} />
                      <p className="flex-1 text-[14px]">{night ? `A ${feelName(feelRec?.level).toLowerCase()} day.` : `Feeling ${feelName(feelRec?.level).toLowerCase()}.`} Saved.</p>
                      {feelState === "saved" && <button type="button" onClick={() => setFeelState("ask")} className={`text-[12px] ${T.muted}`}>Change</button>}
                    </div>
                    {feelState === "saved" && (
                      <>
                        <textarea value={feelNote} onChange={(e) => setFeelNote(e.target.value)} rows={2} maxLength={500} placeholder="Anything on your mind? (optional)"
                          className={`w-full mt-2.5 rounded-xl px-3 py-2 text-[13.5px] resize-none outline-none ${night ? "bg-[#FAF9F6]/[0.06] border border-[#FAF9F6]/[0.15] placeholder:text-[#8F89A3] text-[#FAF9F6]" : "bg-[#FAF9F6] border border-[#E8E2DA] placeholder:text-[#A99E94] focus:border-[#A7773F]"}`} />
                        <div className="flex justify-end gap-2 mt-2">
                          <button type="button" onClick={() => setFeelState("noted")} className={`text-[12.5px] px-2.5 py-1.5 ${T.muted}`}>Skip</button>
                          <button type="button" onClick={saveFeelNote} disabled={!feelNote.trim()} className={`text-[12.5px] rounded-full px-3.5 py-1.5 disabled:opacity-40 ${night ? "bg-[#E6C79A] text-[#1E2235]" : "bg-[#3A352F] text-[#FAF9F6]"}`}>Save note</button>
                        </div>
                      </>
                    )}
                    {feelState === "noted" && feelNote.trim() && <p className={`text-[12px] ${T.muted} mt-1.5`}>Your note is in Health.</p>}
                  </>
                )}
              </div>
            )}

            <div className={`dw-a4 ${night ? T.card : "bg-white border border-[#8F7E74]/40"} rounded-2xl px-4 py-3 mb-2.5`}>
              <div className="flex items-center gap-2.5">
                <span className={`w-[34px] h-[34px] rounded-full flex items-center justify-center flex-shrink-0 ${night ? "bg-[#A8907F]/[0.2] text-[#D8B3B7]" : "bg-[#8F7E74]/10 text-[#566033]"}`}>{night ? <MoonStar className="w-[18px] h-[18px]" strokeWidth={1.75} /> : <Wind className="w-[18px] h-[18px]" strokeWidth={1.75} />}</span>
                <div className="flex-1 min-w-0"><p className="text-[14px]">{night ? "Wind down" : "Take a breath"}</p><p className={`text-[12px] ${T.muted}`}>{night ? "1 minute · slow breathing" : "1 minute · calm start"}</p></div>
                <button type="button" onClick={breathe} className={`text-[13px] rounded-full px-3.5 py-1.5 border ${night ? "border-[#D8B3B7] text-[#D8B3B7]" : "border-[#8F7E74] text-[#566033]"}`}>Begin</button>
              </div>
            </div>

            <div className="dw-a5 text-center px-2 pt-1.5 pb-3">
              <p className={`text-[10.5px] tracking-[0.14em] ${T.muted} mb-1`}>{night ? "A THOUGHT FOR TONIGHT" : "A THOUGHT FOR TODAY"}</p>
              <p className="font-heading italic text-[15px] leading-relaxed">{night ? nightThoughtFor() : thoughtFor()}</p>
            </div>

            <div className="mt-auto dw-a6">
              <button type="button" onClick={onGo} className={`w-full h-12 rounded-2xl text-[15px] ${night ? "bg-[#E6C79A] text-[#1E2235] font-medium" : champagne ? "bg-[#3A352F] text-white" : "bg-[#3A352F] text-[#FAF9F6]"}`}>{goBtn}</button>
              {!place && !cityOpen && (
                <div className="mt-3 rounded-2xl border border-[#E4DCCF] bg-white p-3">
                  <p className="text-[13px] text-[#3A352F] text-center mb-2.5">See today's weather here</p>
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" onClick={locateMe} disabled={locating} className="h-10 rounded-xl border border-[#A7773F] text-[#8A5F2F] text-[13px] flex items-center justify-center gap-1.5 disabled:opacity-60">
                      {locating ? <Loader2 className="w-4 h-4 animate-spin" /> : <LocateFixed className="w-4 h-4" strokeWidth={1.6} />}Use my location
                    </button>
                    <button type="button" onClick={() => setCityOpen(true)} className="h-10 rounded-xl border border-[#E4DCCF] text-[#6B635C] text-[13px] flex items-center justify-center gap-1.5">
                      <Search className="w-4 h-4" strokeWidth={1.6} />Type a city
                    </button>
                  </div>
                  <p className="text-[11px] text-[#9A9088] text-center mt-2">Only your city is kept, never your exact spot.</p>
                </div>
              )}
              {!place && cityOpen && (
                <div className="mt-3">
                  <div className="flex gap-2">
                    <input value={cityQ} onChange={(e) => setCityQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && searchCity()} placeholder="City, e.g. Houston" autoFocus
                      className="flex-1 h-10 rounded-xl border border-[#E4DCCF] bg-white px-3 text-[14px] outline-none focus:border-[#A7773F]" />
                    <button type="button" onClick={searchCity} className="h-10 px-4 rounded-xl border border-[#A7773F] text-[#A7773F] text-[14px]">Search</button>
                  </div>
                  {cityMsg && <p className="text-[12px] text-[#7A716A] mt-2 text-center">{cityMsg}</p>}
                  {cityRes?.length > 0 && (
                    <div className="mt-2 rounded-xl border border-[#E4DCCF] bg-white divide-y divide-[#EFE8DC] max-h-44 overflow-y-auto">
                      {cityRes.map((r, i) => (
                        <button key={i} type="button" onClick={() => pickCity(r)} className="w-full text-left px-3 py-2.5 text-[14px] text-[#3A352F]">
                          {r.name}<span className="text-[#7A716A]">{r.region ? `, ${r.region}` : ""}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-center">
            <p className={`text-[11px] tracking-[0.2em] ${T.muted} mb-4`}>{night ? "WIND DOWN" : "TAKE A BREATH"}</p>
            <div className="relative w-[230px] h-[230px]" aria-hidden="true">
              {RINGS.map(([color, op], i) => {
                const full = 28 + i * 13; // radius at the top of the breath
                const r = 14 + cue.scale * (14 + i * 13);
                return (
                  <span key={i} className={`absolute rounded-full ${cue.text === "Hold" ? "dw-hold" : ""}`}
                    style={{
                      width: full * 3.4, height: full * 3.4, left: "50%", top: "50%", marginLeft: -full * 1.7, marginTop: -full * 1.7,
                      border: `${(1.5 * full) / r}px solid ${color}`,
                      transform: `scale(${r / full})`, opacity: op * (0.3 + cue.scale * 0.7),
                      transition: `transform ${cue.dur}s ease-in-out, opacity ${cue.dur}s ease-in-out, border-width ${cue.dur}s ease-in-out`,
                    }} />
                );
              })}
              <span className={`absolute rounded-full ${night ? "bg-[#E6C79A]" : "bg-[#3A352F]"}`}
                style={{ width: 50, height: 50, left: "50%", top: "50%", marginLeft: -25, marginTop: -25, transform: `scale(${(10 + cue.scale * 5) / 15})`, transition: `transform ${cue.dur}s ease-in-out` }} />
            </div>
            <p className="font-heading text-[26px] mt-6 mb-1" aria-live="polite">{cue.text}</p>
            <p className={`text-[14px] ${T.muted} h-5`}>{cue.count}</p>
            <p className={`text-[12px] ${T.muted} h-5 mb-8`}>{cue.round ? `Round ${cue.round} of ${ROUNDS}` : ""}</p>
            <button type="button" onClick={close} className={`text-[13px] rounded-full px-5 py-2 border ${night ? "border-[#FAF9F6]/30" : "border-[#D9CFBF]"}`}>Skip</button>
          </div>
        )}
      </div>
    </div>
  );
}

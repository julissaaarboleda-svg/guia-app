import { useState, useEffect, useMemo } from "react";
import { Sparkles, X } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { ent } from "@/lib/freshEntities";
import { toast } from "@/components/ui/use-toast";
import WelcomeModal from "@/components/WelcomeModal";
import EditorialHero from "@/components/home/EditorialHero";
import Greeting from "@/components/home/Greeting";
import QuickCapture from "@/components/capture/QuickCapture";
import SpotlightTour from "@/components/tour/SpotlightTour";
import WeekWins from "@/components/home/WeekWins";
import LogSheet from "@/components/routines/HealthParts";
import { FeelSheet, FeelHomeCard, useFeelLogs } from "@/components/routines/FeelLog";
import { markDone as upkeepDone, daysUntil as upDays } from "@/lib/upkeep";
import TodaysFocus from "@/components/home/TodaysFocus";
import UpNext from "@/components/home/UpNext";
import LifeProgress from "@/components/home/LifeProgress";
import Reveal from "@/components/home/Reveal";
import WeekFocus from "@/components/home/WeekFocus";
import { activeFocus, pickIsDone, goalStepOf } from "@/lib/weekly";
import { loadSocial, socialCache } from "@/lib/social";
import WhatsNewSheet from "@/components/WhatsNewSheet";
import FriendAlerts from "@/components/home/FriendAlerts";
import { YearResetBanner, YearResetSheet, resetYear } from "@/components/home/YearReset";
import WeekStrip from "@/components/home/WeekStrip";
import { whatsNewUnseen, markWhatsNewSeen, headline } from "@/lib/whatsNew";
import RingsCustomizer from "@/components/home/RingsCustomizer";
import { getAiUsage } from "@/api/base44Client";
import { openUpgrade } from "@/lib/upgrade";
import { isScheduled, completeOn, dayKey, setAllToday, stepsFor, toggleStep } from "@/lib/routines";
import { monthView } from "@/lib/spending";
import { monthKeyOf } from "@/lib/financeHelpers";
import { buildFocusItems, buildUpNext, buildComingUp, mergeUpNext, countUndated, buildProgress, buildDailyStatus } from "@/lib/homeData";
import { creditProgress, staleReports } from "@/lib/credit";
const CREDIT_ASSISTANT_ON = false;

const HERO_IMAGES = [
  "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1441974231531-c6227db76b6e?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1463320726281-696a485928c7?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1426604966848-d7adac402bff?auto=format&fit=crop&w=1200&q=80",
];

const QUOTES = [
  { text: "Tension is who you think you should be. Relaxation is who you are.", author: "Lao Tzu" },
  { text: "The journey of a thousand miles begins with a single step.", author: "Lao Tzu" },
  { text: "Little by little, one travels far.", author: "Tolkien" },
  { text: "We are what we repeatedly do. Excellence, then, is not an act, but a habit.", author: "Aristotle" },
  { text: "What we think, we become.", author: "Buddha" },
  { text: "Slow is smooth, and smooth is fast.", author: "Navy SEAL proverb" },
  { text: "Fall seven times, stand up eight.", author: "Japanese Proverb" },
  { text: "Consistency compounds.", author: "James Clear" },
  { text: "Progress, not perfection.", author: "Unknown" },
  { text: "Clarity comes from engagement, not thought.", author: "Marie Forleo" },
  { text: "Do the hard jobs first. The easy jobs will take care of themselves.", author: "Dale Carnegie" },
  { text: "An investment in knowledge pays the best interest.", author: "Benjamin Franklin" },
];

export default function Dashboard() {
  const [prefs, setPrefs] = useState(null);
  // Quick capture (voice or typed) and a short note after saving.
  const [capture, setCapture] = useState(null); // "voice" | "type" | null
  const [captureMsg, setCaptureMsg] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  // New year reset (Dec 26 – Jan 15). "Not now" hides it until tomorrow.
  const resetY = resetYear();
  const [resetOpen, setResetOpen] = useState(false);
  const [resetHidden, setResetHidden] = useState(() => { try { return !!resetY && localStorage.getItem(`guia-year-reset-hide-${resetY}`) === new Date().toDateString(); } catch { return false; } });
  const resetStarted = (() => { try { const d = JSON.parse(localStorage.getItem(`guia-year-reset-${resetY}`) || "null"); return !!d && (d.step > 0 || d.proud || d.leave || d.carry); } catch { return false; } })();
  // The weekly pop-up saves new picks; show them right away.
  useEffect(() => {
    const on = (e) => setPrefs((p) => ({ ...(p || {}), ...(e.detail || {}) }));
    window.addEventListener("guia:prefs-patch", on);
    return () => window.removeEventListener("guia:prefs-patch", on);
  }, []);
  // City for the weather pill; the welcome screen can set it, so listen for that too.
  const [pickedPlace, setPickedPlace] = useState(null);
  useEffect(() => {
    const on = (e) => setPickedPlace(e.detail || null);
    window.addEventListener("guia:weather-place", on);
    return () => window.removeEventListener("guia:weather-place", on);
  }, []);
  const [user, setUser] = useState(null);
  const [goals, setGoals] = useState([]);
  const [trips, setTrips] = useState([]);
  const [bizEntries, setBizEntries] = useState([]);
  const [finItems, setFinItems] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [calEvents, setCalEvents] = useState([]);
  const [projects, setProjects] = useState([]);
  const [businessGoals, setBusinessGoals] = useState([]);
  const [careerEntries, setCareerEntries] = useState([]);
  const [allFin, setAllFin] = useState([]);
  const [spendingProgress, setSpendingProgress] = useState(null);
  const [creditProg, setCreditProg] = useState(null);
  // Rings wait until every number behind them is in, then fill once (no jump from a placeholder value).
  const [ringsReady, setRingsReady] = useState(false);
  const [routinesIn, setRoutinesIn] = useState(false);
  const [ringsOpen, setRingsOpen] = useState(false);
  const [routines, setRoutines] = useState([]);
  const [aiPlan, setAiPlan] = useState(null);
  useEffect(() => { getAiUsage().then(setAiPlan).catch(() => {}); }, []);
  const [bizProgress, setBizProgress] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);

  const [heroMode, setHeroMode] = useState(() => { try { return localStorage.getItem("guia-hero-mode2") || "photo_rings"; } catch { return "photo_rings"; } });
  const [userHeroImages, setUserHeroImages] = useState(() => {
    try { return JSON.parse(localStorage.getItem("guia-hero-images") || "[]"); } catch { return []; }
  });

  const dayOfYear = useMemo(() => Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0)) / 86400000), []);
  const [heroPositions, setHeroPositions] = useState(() => { try { return JSON.parse(localStorage.getItem("guia-hero-positions") || "{}"); } catch { return {}; } });
  const dailyQuote = QUOTES[dayOfYear % QUOTES.length];
  // Until your saved photos are known, show nothing rather than flashing a stock photo first.
  const [heroKnown, setHeroKnown] = useState(() => userHeroImages.length > 0);
  const dailyImage = userHeroImages[0] || (heroKnown ? HERO_IMAGES[dayOfYear % HERO_IMAGES.length] : null);

  useEffect(() => {
    const load = async () => {
      const u = await base44.auth.me();
      setUser(u);
      // Everything loads at once: preferences, the main cards and the progress rings.
      const extras = Promise.all([
        ent.Business.list().catch(() => []),
        ent.SpendingStatement.list().catch(() => []),
        ent.BudgetBucket.list().catch(() => []),
        ent.CreditDoc.list().catch(() => []),
        ent.CreditCase.list().catch(() => []),
      ]);
      ent.Routine.list().then(setRoutines).catch(() => {}).finally(() => setRoutinesIn(true));
      ent.Upkeep.list().then((l) => setUpkeep(l || [])).catch(() => {});
      ent.Task.list("-created_date", 500).then((l) => setAllTasks(l || [])).catch(() => {});
      const [p, g, tr, bizAll, finAll, tsk, proj, bg, career] = await Promise.all([
        ent.UserPreferences.filter({ user_email: u.email }),
        ent.Goal.list("-created_date", 20),
        ent.Trip.list("-start_date", 8),
        ent.BusinessEntry.list("-date"),
        ent.FinanceItem.list("-created_date", 300),
        ent.Task.list("-due_date", 40),
        ent.Project.list("-updated_date", 20),
        ent.BusinessGoal.list("-created_date", 10),
        ent.CareerEntry.list("-updated_date", 10),
      ]);
      if (p.length > 0 && !p[0].welcome_shown) {
        setShowWelcome(true);
        ent.UserPreferences.update(p[0].id, { welcome_shown: true }).catch(() => {});
      }
      if (p.length > 0) {
        setPrefs(p[0]);
        // Keep this device's copy in step with the account, so the next visit opens on
        // the same photo crop and banner style instead of jumping from an old one.
        if (p[0].hero_mode2) { setHeroMode(p[0].hero_mode2); try { localStorage.setItem("guia-hero-mode2", p[0].hero_mode2); } catch { /* optional */ } }
        if (p[0].hero_positions && typeof p[0].hero_positions === "object") { setHeroPositions(p[0].hero_positions); try { localStorage.setItem("guia-hero-positions", JSON.stringify(p[0].hero_positions)); } catch { /* optional */ } }
        if (Array.isArray(p[0].hero_images) && p[0].hero_images.length > 0) {
          setUserHeroImages(p[0].hero_images);
          // Remember them on this device so the next visit shows your photo straight away.
          try { localStorage.setItem("guia-hero-images", JSON.stringify(p[0].hero_images)); } catch { /* optional */ }
        }
      }
      setGoals(g); setTrips(tr); setBizEntries(bizAll.slice(0, 30));
      setFinItems(finAll.slice(0, 30)); setTasks(tsk); setProjects(proj);
      setBusinessGoals(bg); setCareerEntries(career);
      setAllFin(finAll);
      setLoaded(true);
      setHeroKnown(true);

      // Ring numbers that need a few more lists fill in a moment later, without holding up the page.
      const [bizList, stmts, buckets, creditDocs, creditCases] = await extras;
      try { setCreditProg(creditProgress(creditDocs, (creditCases && creditCases[0]) || {})); } catch { /* ignore */ }
      // A gentle to-do when a credit report is about 45 days old, once per report.
      try {
        const cc = (creditCases && creditCases[0]) || null;
        // The credit assistant is hidden for now (credit lives as a money goal), so no report nudges.
        const due = CREDIT_ASSISTANT_ON ? staleReports(creditDocs || []).filter((x) => !((cc && cc.staleNudged) || {})[`${x.bureau}|${x.date}`]) : [];
        if (due.length) {
          await ent.Task.create({ title: `Upload a new ${due.map((x) => x.bureau).join(" and ")} credit report`, notes: "From the credit assistant. Free every week at AnnualCreditReport.com. Guía will show what changed since your last one.", priority: "medium", due_date: new Date().toISOString().slice(0, 10), completed: false, source: "credit" });
          const staleNudged = { ...((cc && cc.staleNudged) || {}) };
          due.forEach((x) => { staleNudged[`${x.bureau}|${x.date}`] = true; });
          if (cc) await ent.CreditCase.update(cc.id, { staleNudged }); else await ent.CreditCase.create({ decisions: {}, scores: [], staleNudged });
        }
      } catch { /* ignore */ }
      const mkNow = monthKeyOf();
      setSpendingProgress({
        spent: monthView(stmts, mkNow)?.total || 0,
        planned: buckets.filter((b) => b.month === mkNow).reduce((t, b) => t + (Number(b.allocated_amount) || 0), 0),
      });
      const defBiz = bizList.find((b) => b.is_default) || bizList[0];
      const defId = defBiz?.id;
      setBizProgress({
        revenueGoal: defBiz?.revenue_goal || 0,
        revenue: bizAll.filter((e) => !defId || (e.business_id || defId) === defId).reduce((t, e) => t + (e.revenue || 0), 0),
      });
      setRingsReady(true);
    };
    load().catch((e) => { console.error("Home failed to load:", e); setLoaded(true); setRingsReady(true); setHeroKnown(true); });
    // Never leave the rings waiting forever.
    const giveUp = setTimeout(() => setRingsReady(true), 8000);
    return () => clearTimeout(giveUp);
  }, [refreshKey]);

  // Items added with quick capture show up right away.
  useEffect(() => {
    const add = (e) => {
      const { type, record } = e.detail || {};
      if (type === "task") setTasks((t) => [record, ...t]);
      if (type === "goal") setGoals((g) => [record, ...g]);
      if (type === "bill") { setFinItems((f) => [record, ...f]); setAllFin((f) => [record, ...f]); }
    };
    const drop = (e) => {
      const { id } = e.detail || {};
      setTasks((t) => t.filter((x) => x.id !== id));
      setGoals((g) => g.filter((x) => x.id !== id));
      setFinItems((f) => f.filter((x) => x.id !== id));
      setAllFin((f) => f.filter((x) => x.id !== id));
    };
    window.addEventListener("guia:captured", add);
    window.addEventListener("guia:capture-undone", drop);
    return () => { window.removeEventListener("guia:captured", add); window.removeEventListener("guia:capture-undone", drop); };
  }, []);

  const focus = useMemo(
    () => buildFocusItems({ tasks, goals, projects, finItems, trips, businessGoals, careerEntries }),
    [tasks, goals, projects, finItems, trips, businessGoals, careerEntries]
  );
  const [upkeep, setUpkeep] = useState([]);
  const [logId, setLogId] = useState(null);
  const [feelLogs, , loadFeel] = useFeelLogs();
  const [feelPick, setFeelPick] = useState(null); // level picked on the Home check-in card
  const asNeeded = useMemo(() => routines.filter((r) => r.as_needed && !r.hide_home), [routines]);
  const logAsNeeded = (r, e) => {
    const entries = [e, ...(r.entries || [])].sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 500);
    setRoutines((l) => l.map((x) => (x.id === r.id ? { ...x, entries } : x)));
    ent.Routine.update(r.id, { entries }).catch(() => {});
  };
  const [allTasks, setAllTasks] = useState([]);
  const bizTodos = useMemo(() => {
    const m = {};
    allTasks.forEach((t) => { if (t.business_entry_id) (m[t.business_entry_id] = m[t.business_entry_id] || []).push(t); });
    return m;
  }, [allTasks]);
  const upNext = useMemo(() => buildUpNext({ trips, projects, bizEntries, bizTodos }), [trips, projects, bizEntries, bizTodos]);
  const upkeepDueCount = useMemo(() => upkeep.filter((u) => upDays(u.next_due) <= 0).length, [upkeep]);
  const finishUpkeep = (u) => {
    const patch = upkeepDone(u);
    setUpkeep((l) => l.map((x) => (x.id === u.id ? { ...x, ...patch } : x)));
    ent.Upkeep.update(u.id, patch).catch(() => {});
  };
  const moveTask = async (t, to) => {
    setTasks((l) => l.map((x) => (x.id === t.id ? { ...x, due_date: to } : x)));
    setAllTasks((l) => l.map((x) => (x.id === t.id ? { ...x, due_date: to } : x)));
    try { await ent.Task.update(t.id, { due_date: to }); } catch { /* shows again next visit */ }
  };
  const undated = useMemo(() => countUndated({ tasks, finItems }), [tasks, finItems]);
  // "New in Guía" on Home, for when the welcome screen didn't show it.
  const newRelease = whatsNewUnseen(prefs);
  const [wnHidden, setWnHidden] = useState(false);
  const [wnOpen, setWnOpen] = useState(null); // the release being read

  // Plans with friends, for Coming up.
  const [social, setSocial] = useState(socialCache());
  useEffect(() => {
    const on = (e) => setSocial(e.detail);
    window.addEventListener("guia:social", on);
    loadSocial(true).catch(() => {});
    return () => window.removeEventListener("guia:social", on);
  }, []);
  useEffect(() => { ent.CalEvent.list("date").then((e) => setCalEvents(e || [])).catch(() => {}); }, [refreshKey]);
  const comingUp = useMemo(() => buildComingUp({ events: calEvents, plans: social?.plans || [], meId: social?.me?.id }), [calEvents, social]);
  const progress = useMemo(() => {
    const list = buildProgress({ routines, selection: prefs?.life_rings, trips, projects, goals, finItems: allFin, business: bizProgress, spending: spendingProgress, credit: creditProg });
    // Until everything is in, show quiet empty rings with their labels.
    return ringsReady && routinesIn ? list : list.map((c) => ({ ...c, value: 0, display: "", sub: "\u00a0", empty: false }));
  }, [routines, prefs, trips, projects, goals, allFin, bizProgress, spendingProgress, creditProg, ringsReady, routinesIn]);

  // Routines switched off "Show on Home" stay in the Routines tab only.
  const homeRoutines = useMemo(() => routines.filter((r) => !r.hide_home && !r.as_needed), [routines]);
  const routinesLeft = useMemo(() => homeRoutines.filter((r) => isScheduled(r) && stepsFor(r).length && !completeOn(r, dayKey())).length, [homeRoutines]);
  const dailyStatus = useMemo(() => {
    const base = buildDailyStatus({ tasks, trips, finItems, goals });
    return routinesLeft ? `${base} · ${routinesLeft} routine${routinesLeft === 1 ? "" : "s"} left` : base;
  }, [tasks, trips, finItems, goals, routinesLeft]);
  const toggleRoutineStep = async (r, stepId) => {
    const log = toggleStep(r, stepId);
    setRoutines((list) => list.map((x) => (x.id === r.id ? { ...x, log } : x)));
    try { await ent.Routine.update(r.id, { log }); } catch { /* will reload next visit */ }
  };
  const toggleRoutine = async (r, done) => {
    const log = setAllToday(r, done);
    setRoutines((list) => list.map((x) => (x.id === r.id ? { ...x, log } : x)));
    try { await ent.Routine.update(r.id, { log }); } catch { /* will reload next visit */ }
  };
  // This week's 3: a pick counts as done when ticked, or when its to-do is completed anywhere.
  const weekFocusNow = activeFocus(prefs);
  const weatherPlace = pickedPlace || prefs?.weather_place || (() => { try { return JSON.parse(localStorage.getItem("guia:nav-prefs") || "null")?.weather_place || null; } catch { return null; } })();
  const isPickDone = (it) => pickIsDone(it, { tasks, goals, finItems }, weekFocusNow?.done);
  const starIds = useMemo(() => new Set((weekFocusNow?.items || []).filter((x) => x.kind === "task" && x.refId).map((x) => x.refId)), [weekFocusNow]);
  const markPickDone = async (id, done) => {
    const f = prefs?.week_focus;
    if (!f) return;
    const week_focus = { ...f, done: { ...(f.done || {}), [id]: done } };
    setPrefs((p) => ({ ...(p || {}), week_focus }));
    try { if (prefs?.id) await ent.UserPreferences.update(prefs.id, { week_focus }); } catch { /* kept for this visit */ }
  };
  // Check off one of this week's 3 picks (and the to-do behind it, if there is one).
  const toggleWeekPick = async (item, done) => {
    if (!prefs?.week_focus) return;
    markPickDone(item.id, done);
    if (item.kind === "task" && item.refId) {
      const completed_at = done ? new Date().toISOString() : null;
      setTasks((prev) => prev.map((t) => (t.id === item.refId ? { ...t, completed: done, completed_at } : t)));
      try { await ent.Task.update(item.refId, { completed: done, completed_at }); } catch { /* ignore */ }
    }
    // A goal step: check it off on the goal too.
    const gs = goalStepOf(item, goals);
    if (gs && gs.idx >= 0) {
      const sub_tasks = gs.goal.sub_tasks.map((st, k) => (k === gs.idx ? { ...st, completed: done, completed_at: done ? new Date().toISOString() : null } : st));
      setGoals((prev) => prev.map((g) => (g.id === gs.goal.id ? { ...g, sub_tasks } : g)));
      try { await ent.Goal.update(gs.goal.id, { sub_tasks }); } catch { /* ignore */ }
    }
  };
  const ringsInHero = heroMode === "photo_rings" && progress.length > 0;

  const now = new Date();
  const dateStr = now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  const greeting = now.getHours() < 12 ? "Good morning" : now.getHours() < 17 ? "Good afternoon" : "Good evening";
  const firstName = prefs?.display_name?.split(" ")[0] || user?.full_name?.split(" ")[0] || "there";

  const persistMode = async (m) => {
    setHeroMode(m);
    try { localStorage.setItem("guia-hero-mode2", m); } catch { /* optional */ }
    if (m === "hide") toast({ title: "Banner hidden", description: "Bring it back in Settings → Home banner." });
    if (prefs?.id) await ent.UserPreferences.update(prefs.id, { hero_mode2: m });
  };

  const adjustHero = async (pos) => {
    const next = { ...heroPositions, [dailyImage]: pos };
    setHeroPositions(next);
    try { localStorage.setItem("guia-hero-positions", JSON.stringify(next)); } catch { /* optional */ }
    if (prefs?.id) await ent.UserPreferences.update(prefs.id, { hero_positions: next });
  };

  // The banner shows the first photo in the list, so a new upload goes first
  // (it used to go last, which is why a new photo never appeared).
  const onHeroUpload = async (file) => {
    toast({ title: "Uploading your photo…" });
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      const next = [file_url, ...userHeroImages.filter((u) => u !== file_url)].slice(0, 12);
      setUserHeroImages(next);
      setHeroKnown(true);
      try { localStorage.setItem("guia-hero-images", JSON.stringify(next)); } catch { /* optional */ }
      if (prefs?.id) await ent.UserPreferences.update(prefs.id, { hero_images: next });
      if (heroMode === "quote" || heroMode === "hide") persistMode("photo_rings");
      toast({ title: "Banner photo updated" });
    } catch (err) {
      toast({ title: "Couldn't upload that photo", description: String(err?.message || "Try again.").slice(0, 120), variant: "destructive" });
    }
  };

  const completeFocus = async (item) => {
    if (item.kind === "task") {
      // If this to-do is one of this week's 3, tick it there too.
      const pick = weekFocusNow?.items.find((x) => x.kind === "task" && x.refId === item.refId);
      if (pick) markPickDone(pick.id, true);
      setTasks((prev) => prev.filter((t) => t.id !== item.refId));
      await ent.Task.update(item.refId, { completed: true, completed_at: new Date().toISOString() });
    } else if (item.kind === "goal") {
      const g = goals.find((x) => x.id === item.refId);
      if (!g) return;
      const subs = [...(g.sub_tasks || [])];
      subs[item.subIndex] = { ...subs[item.subIndex], completed: true };
      setGoals((prev) => prev.map((x) => (x.id === item.refId ? { ...x, sub_tasks: subs } : x)));
      await ent.Goal.update(item.refId, { sub_tasks: subs });
    } else if (item.kind === "project") {
      const p = projects.find((x) => x.id === item.refId);
      if (!p) return;
      const tks = [...(p.tasks || [])];
      tks[item.subIndex] = { ...tks[item.subIndex], completed: true };
      setProjects((prev) => prev.map((x) => (x.id === item.refId ? { ...x, tasks: tks } : x)));
      await ent.Project.update(item.refId, { tasks: tks });
    } else if (item.kind === "bill") {
      setFinItems((prev) => prev.map((f) => (f.id === item.refId ? { ...f, paid: true } : f)));
      setAllFin((prev) => prev.map((f) => (f.id === item.refId ? { ...f, paid: true } : f)));
      await ent.FinanceItem.update(item.refId, { paid: true });
    } else if (item.kind === "pack") {
      const t = trips.find((x) => x.id === item.refId);
      if (!t) return;
      const pk = [...(t.packing_items || [])];
      pk[item.subIndex] = { ...pk[item.subIndex], packed: true };
      setTrips((prev) => prev.map((x) => (x.id === item.refId ? { ...x, packing_items: pk } : x)));
      await ent.Trip.update(item.refId, { packing_items: pk });
    }
  };

  return (
    <div className="px-6 md:px-10 lg:px-12 pb-5 md:pb-7 max-w-[1180px] 2xl:max-w-[1400px] mx-auto w-full space-y-4" style={{ paddingTop: "1.25rem" }}>

      <Greeting dateStr={dateStr} greeting={greeting} firstName={firstName} status={dailyStatus} place={weatherPlace} onCapture={setCapture} />
      {String(prefs?.monthly_word || "").trim() && (
        <p className="-mt-3 mb-4 flex items-baseline gap-2">
          <span className="text-[10.5px] tracking-[0.16em] uppercase text-muted-foreground">{prefs.year_word_year || now.getFullYear()}</span>
          <span className="w-4 h-px bg-[#C6B3A2] self-center" aria-hidden="true" />
          <span className="font-heading italic text-[17px] text-[#8F7E74]">{String(prefs.monthly_word).trim()}</span>
        </p>
      )}
      {loaded && !capture && <SpotlightTour id="capture-2" ready />}
      {capture && <QuickCapture mode={capture} onClose={() => setCapture(null)} onSaved={(msg) => { setCaptureMsg(msg); setRefreshKey((k) => k + 1); setTimeout(() => setCaptureMsg(""), 4500); }} />}
      {captureMsg && (
        <div role="status" className="fixed left-1/2 -translate-x-1/2 z-[85] bg-[#3A352F] text-[#FAF9F6] text-[13px] rounded-full px-4 py-2 shadow-lg max-w-[90vw] text-center" style={{ bottom: "calc(env(safe-area-inset-bottom) + 84px)" }}>{captureMsg}</div>
      )}
      {newRelease && !wnHidden && (
        <div className="-mt-2 mb-3 flex items-center gap-2 bg-card border border-[#E6D3B0] rounded-full pl-3 pr-1.5 py-1.5">
          <Sparkles className="w-4 h-4 text-[#A7773F] flex-shrink-0" strokeWidth={1.7} />
          <button type="button" onClick={() => { setWnOpen(newRelease); markWhatsNewSeen(); }} className="flex-1 min-w-0 text-left text-[12.5px] truncate">
            <span className="text-[#A7773F] font-semibold">New in Guía:</span> {headline(newRelease)} ›
          </button>
          <button type="button" onClick={() => { setWnHidden(true); markWhatsNewSeen(); }} aria-label="Dismiss" className="w-7 h-7 flex items-center justify-center text-muted-foreground"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}
      {wnOpen && <WhatsNewSheet releases={[wnOpen]} onClose={() => setWnOpen(null)} />}
      {resetY && prefs && !prefs.year_reset?.[resetY]?.done && !resetHidden && (
        <YearResetBanner year={resetY} started={resetStarted} onOpen={() => setResetOpen(true)}
          onHide={() => { setResetHidden(true); try { localStorage.setItem(`guia-year-reset-hide-${resetY}`, new Date().toDateString()); } catch { /* */ } }} />
      )}
      {resetOpen && <YearResetSheet year={resetY} prefs={prefs} onClose={() => setResetOpen(false)} onDone={(n) => { setResetOpen(false); setCaptureMsg(`Your ${resetY} is set: ${n} goals in Plan, and your reflection is in Notes.`); }} />}
      <FriendAlerts social={social} />
      {aiPlan?.plan === "trial" && aiPlan.trialDaysLeft != null && (!aiPlan.beta || aiPlan.trialDaysLeft <= 7) && (
        <button onClick={() => openUpgrade()} className={`inline-flex items-center gap-1.5 -mt-2 mb-3 text-[12px] rounded-full px-3 py-1 ${aiPlan.trialDaysLeft <= 3 ? "bg-[#3A352F] text-[#FAF9F6]" : "bg-card border border-border/60 text-muted-foreground"}`}>
          {aiPlan.trialDaysLeft <= 3
            ? `Your Plus trial ends in ${aiPlan.trialDaysLeft} day${aiPlan.trialDaysLeft === 1 ? "" : "s"} · Keep Plus`
            : `Plus trial · ${aiPlan.trialDaysLeft} days left`}
        </button>
      )}

      <EditorialHero
        image={dailyImage}
        imagePos={heroPositions[dailyImage]}
        quote={dailyQuote}
        mode={heroMode}
        rings={progress}
        onCustomize={() => setRingsOpen(true)}
      />
      {loaded && <WeekFocus prefs={prefs} isDone={isPickDone} onToggle={toggleWeekPick} />}
      {loaded && <WeekStrip events={calEvents} tasks={tasks} goals={goals} fin={allFin} trips={trips} plans={social?.plans || []} meId={social?.me?.id} focusAll={focus.all} onComplete={completeFocus} starIds={starIds} upkeep={upkeep} onUpkeepDone={finishUpkeep} />}


      <div className="space-y-4 lg:space-y-0 lg:grid lg:grid-cols-[minmax(0,1fr)_400px] 2xl:grid-cols-[minmax(0,1fr)_460px] lg:gap-x-8 lg:gap-y-6 lg:items-start">
      <Reveal delay={0.06} className="lg:col-start-1 lg:row-start-1 min-w-0">
        {loaded ? (
          <>
          <TodaysFocus routines={homeRoutines} onRoutineToggle={toggleRoutine} onRoutineStep={toggleRoutineStep} undated={undated} upkeepDue={upkeepDueCount} asNeeded={asNeeded} onLog={(r) => setLogId(r.id)} />
          <div className="mt-3"><FeelHomeCard logs={feelLogs} onPick={(v) => setFeelPick(v)} /></div>
          {feelPick != null && <FeelSheet routines={routines} logs={feelLogs} initialLevel={feelPick} onClose={() => setFeelPick(null)} onSaved={() => { loadFeel(); ent.Routine.list().then(setRoutines).catch(() => {}); }} />}
          {logId && (() => { const r = routines.find((x) => x.id === logId); return r ? <LogSheet routine={r} onSave={(e) => logAsNeeded(r, e)} onClose={() => setLogId(null)} /> : null; })()}
          </>
        ) : (
          <section>
            <div className="flex items-end justify-between mb-2.5">
              <h2 className="font-heading text-lg text-foreground font-semibold">Today</h2>
            </div>
            <div className="rounded-2xl bg-card overflow-hidden">
              {[0, 1, 2].map((i) => (
                <div key={i} className={`flex items-center gap-3 px-3.5 py-2 ${i !== 0 ? "border-t border-border/40" : ""}`}>
                  <div className="w-4 h-4 rounded-full bg-muted animate-pulse" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-3 w-3/4 rounded bg-muted/70 animate-pulse" />
                    <div className="h-2 w-1/3 rounded bg-muted/50 animate-pulse" />
                  </div>
                  <div className="h-3 w-10 rounded-full bg-muted animate-pulse" />
                </div>
              ))}
            </div>
          </section>
        )}
      </Reveal>

      <Reveal delay={0.08} className="lg:col-start-2 lg:row-start-1 min-w-0">
        <UpNext items={mergeUpNext(upNext, comingUp)} />
      </Reveal>

      {progress.length > 0 && !ringsInHero && (
        <Reveal delay={0.1} className="lg:col-start-2 lg:row-start-2 min-w-0">
          <LifeProgress circles={progress} onCustomize={() => setRingsOpen(true)} />
        </Reveal>
      )}

      {loaded && (
        <Reveal delay={0.12} className="lg:col-start-1 lg:row-start-2 min-w-0">
          <WeekWins tasks={allTasks} routines={routines} upkeep={upkeep} onMove={moveTask} />
        </Reveal>
      )}

      </div>

      {ringsOpen && (
        <RingsCustomizer
          open
          onClose={() => setRingsOpen(false)}
          selection={prefs?.life_rings}
          goals={goals}
          projects={projects}
          banner={{ image: dailyImage, imagePos: heroPositions[dailyImage], mode: heroMode, setMode: persistMode, onUpload: onHeroUpload, onAdjust: adjustHero }}
          onSave={async (life_rings) => {
            setPrefs((p) => ({ ...(p || {}), life_rings }));
            try {
              if (prefs?.id) await ent.UserPreferences.update(prefs.id, { life_rings });
              else if (user?.email) { const c = await ent.UserPreferences.create({ user_email: user.email, life_rings }); setPrefs(c); }
            } catch { /* keeps the choice for this session */ }
          }}
        />
      )}

      {showWelcome && <WelcomeModal onClose={() => setShowWelcome(false)} />}
    </div>
  );
}

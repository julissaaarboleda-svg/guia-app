import { useState, useEffect, useRef, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { ent } from "@/lib/freshEntities";
import AdjustableImage from "@/components/ui/AdjustableImage";
import ImageAdjuster from "@/components/ui/ImageAdjuster";
import { ShieldCheck, Move, Camera, ChevronDown, Target, FileText, Briefcase, CreditCard, Plane, FolderOpen, CheckCircle, X, LogOut, MessageSquare, Users, Bell, Sun, CalendarDays, LayoutGrid, CalendarPlus, Image as ImageIcon, Sparkles, MousePointerClick, Database, Zap, Inbox } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import SectionOrderEditor from "@/components/settings/SectionOrderEditor";
import FeedbackModal from "@/components/feedback/FeedbackModal";
import PlanUsage from "@/components/settings/PlanUsage";
import { dataVersion, dataV2Wanted, dataV2Problem } from "@/api/base44Client";
import WelcomeSettings from "@/components/WelcomeSettings";
import WeeklySettings from "@/components/WeeklySettings";
import SettingsRow, { SettingsGroup } from "@/components/settings/SettingsRow";
import WhatsNewSheet from "@/components/WhatsNewSheet";
import { RELEASES } from "@/lib/whatsNew";
import { resetTours } from "@/lib/appTours";
import { weeklySettings, WEEKLY_DAYS } from "@/lib/weekly";
import { pushState } from "@/lib/push";
import { loadSocial, socialCache } from "@/lib/social";
import FriendsSettings from "@/components/social/FriendsSettings";
import NotificationSettings from "@/components/social/NotificationSettings";
import { syncProfile } from "@/lib/social";
import SampleDataSettings from "@/components/SampleDataSettings";
import CalendarSync from "@/components/settings/CalendarSync";
import { DEFAULT_SECTION_ORDER, normalizeSections, normalizeOrder } from "@/lib/navSections";

const ALL_SECTIONS = [
  { id: "tasks",    label: "Tasks",    icon: CheckCircle, description: "Daily to-dos and reminders" },
  { id: "goals",    label: "Plan",     icon: Target, description: "Tasks, goals, routines and saved places" },
  { id: "work",     label: "Work",     icon: Briefcase, description: "Career and business, together" },
  { id: "finance",  label: "Finance",  icon: CreditCard, description: "Bills, budget, loans, money goals" },
  { id: "travel",   label: "Journeys", icon: Plane, description: "Trips and itineraries" },
  { id: "projects", label: "Projects", icon: FolderOpen, description: "Personal projects and phases" },
  { id: "notes",    label: "Notes",    icon: FileText, description: "Free-form writing and logs" },
  { id: "calendar", label: "Calendar", icon: CalendarDays, description: "Your week, events and family" },
];

// Brand palette: Charcoal, Clay, Olive, Dusty Mauve, Warm Grey
const AVATAR_COLORS = [
  { hex: "#1F1F1F", label: "Charcoal" },
  { hex: "#A7773F", label: "Clay" },
  { hex: "#5A6F45", label: "Olive" },
  { hex: "#A77C81", label: "Dusty mauve" },
  { hex: "#6B655D", label: "Warm grey" },
];
const DEFAULT_ORDER = DEFAULT_SECTION_ORDER;
const FIELD = "w-full bg-card border border-border rounded-xl px-4 py-2.5 text-foreground text-sm outline-none focus:border-[#A7773F] transition-colors font-body";

function Switch({ on }) {
  return (
    <span className="relative w-10 h-6 rounded-full flex-shrink-0 transition-colors" style={{ backgroundColor: on ? "#A7773F" : "#E7D9C6" }}>
      <span className="absolute top-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-all" style={{ left: on ? "18px" : "2px" }} />
    </span>
  );
}

export default function Settings() {
  // Admin-only tools (sample data, Instant sync, feedback inbox) show for the
  // owner's account only.
  const [prefs, setPrefs] = useState(null);
  const [email, setEmail] = useState("");
  const isAdmin = String(email || "").toLowerCase() === "contact@julissaa.com";
  const [userId, setUserId] = useState("");
  const [name, setName] = useState("");
  const [tagline, setTagline] = useState("");
  const [word, setWord] = useState("");
  const [intention, setIntention] = useState("");
  const [avatarColor, setAvatarColor] = useState("#1F1F1F");
  const [selected, setSelected] = useState(new Set());
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [avatarPhoto, setAvatarPhoto] = useState(null);
  const [adjustingAvatar, setAdjustingAvatar] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [sectionOrder, setSectionOrder] = useState(DEFAULT_ORDER);
  const [showOrderEditor, setShowOrderEditor] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  const [toursReset, setToursReset] = useState(false);
  const [pushStatus, setPushStatus] = useState("");
  const [incomingCount, setIncomingCount] = useState(() => (socialCache()?.incoming || []).length);
  useEffect(() => {
    pushState().then((st) => setPushStatus({ on: "On", off: "Off", blocked: "Blocked in phone settings", "not-ready": "Coming soon", "home-screen": "Add Guía to your Home Screen first", unsupported: "Not available in this browser" }[st.state] || "")).catch(() => {});
    const onSocial = (e) => setIncomingCount((e.detail?.incoming || []).length);
    window.addEventListener("guia:social", onSocial);
    loadSocial().catch(() => {});
    // Keep the status lines current when a setting inside a row changes.
    const onPatch = (e) => setPrefs((p) => (p ? { ...p, ...(e.detail || {}) } : p));
    window.addEventListener("guia:prefs-patch", onPatch);
    return () => { window.removeEventListener("guia:social", onSocial); window.removeEventListener("guia:prefs-patch", onPatch); };
  }, []);
  const [initial, setInitial] = useState(null);
  const fileRef = useRef(null);
  const { toast } = useToast();

  const snapshot = (n, t, w, i, sel, ord) => JSON.stringify([n, t, w, i, [...sel].sort(), ord]);

  const handlePhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // so picking the same photo again still counts
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setAvatarPhoto(file_url);
      if (prefs?.id) await ent.UserPreferences.update(prefs.id, { avatar_url: file_url, avatar_pos: null });
      else {
        const own = (await ent.UserPreferences.list().catch(() => []))[0];
        if (own?.id) { await ent.UserPreferences.update(own.id, { avatar_url: file_url, avatar_pos: null }); setPrefs(own); }
        else if (email) setPrefs(await ent.UserPreferences.create({ user_email: email, avatar_url: file_url }));
      }
      setPrefs(prev => ({ ...prev, avatar_url: file_url, avatar_pos: null }));
      syncProfile({ avatar_url: file_url }).catch(() => {});
      toast({ title: "Photo updated" });
    } catch (err) {
      console.error(err);
      toast({ title: "Couldn't upload that photo", description: String(err?.message || "Try again.").slice(0, 120), variant: "destructive" });
    }
    setUploadingPhoto(false);
  };

  const removePhoto = async () => {
    if (!prefs?.id) return;
    try {
      await ent.UserPreferences.update(prefs.id, { avatar_url: null });
      setAvatarPhoto(null);
      setPrefs(prev => ({ ...prev, avatar_url: null }));
      syncProfile({ avatar_url: null }).catch(() => {});
      toast({ title: "Photo removed — using your color" });
    } catch (err) {
      toast({ title: "Couldn't remove photo — try again", variant: "destructive" });
    }
  };

  const pickColor = async (hex) => {
    setAvatarColor(hex);
    if (!prefs?.id) {
      toast({ title: "Still loading your profile — try again in a moment", variant: "destructive" });
      return;
    }
    try {
      await ent.UserPreferences.update(prefs.id, { avatar_color: hex });
      setPrefs(prev => ({ ...prev, avatar_color: hex }));
      toast({ title: "Avatar color updated" });
    } catch (err) {
      console.error("Avatar color save failed", err);
      toast({ title: "Couldn't save color — please try again", variant: "destructive" });
    }
  };

  useEffect(() => {
    const load = async () => {
      const u = await base44.auth.me();
      setEmail(u.email || "");
      setUserId(u.id || "");
      let p = await ent.UserPreferences.filter({ user_email: u.email });
      // Some accounts' settings were saved without the email on them; fall back to
      // the account's own settings record so Settings never acts as if there were none.
      if (!p.length) p = await ent.UserPreferences.list().catch(() => []);
      const pref = p[0] || null;
      const n = pref?.display_name || (u.full_name && u.full_name !== u.email ? u.full_name : "") || "";
      const t = pref?.tagline || "";
      const w = pref?.monthly_word || "";
      const i = pref?.monthly_intention || "";
      const sel = new Set(normalizeSections(pref?.enabled_sections || []));
      const ord = normalizeOrder(pref?.section_order);
      setPrefs(pref);
      setName(n); setTagline(t); setWord(w); setIntention(i);
      setAvatarColor(pref?.avatar_color || "#1F1F1F");
      setSelected(sel);
      setAvatarPhoto(pref?.avatar_url || null);
      setSectionOrder(ord);
      setInitial(snapshot(n, t, w, i, sel, ord));
    };
    load();
  }, []);

  const toggle = (id) => {
    setSelected(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const dirty = useMemo(
    () => initial !== null && snapshot(name, tagline, word, intention, selected, sectionOrder) !== initial,
    [initial, name, tagline, word, intention, selected, sectionOrder]
  );

  // Keep the name people see on shared projects in step with this one.
  const syncNameToProjects = async (newName) => {
    const key = (email || "").toLowerCase();
    if (!key || !newName) return;
    try {
      const projects = await ent.Project.list("-created_date");
      await Promise.all(
        projects
          .filter((pr) => pr.created_by_id === userId || (pr.collaborators || []).some((c) => String(c).toLowerCase() === key))
          .filter((pr) => (pr.collaborator_names || {})[key] !== newName)
          .map((pr) => ent.Project.update(pr.id, { collaborator_names: { ...(pr.collaborator_names || {}), [key]: newName } }))
      );
    } catch (err) {
      console.error("Name sync skipped:", err);
    }
  };

  // Birthday saves on its own ("MM-DD", no year).
  const saveBirthday = async (m, d) => {
    const v = m && d ? `${m}-${d}` : null;
    setPrefs((p) => (p ? { ...p, birthday: v } : p));
    window.dispatchEvent(new CustomEvent("guia:prefs-patch", { detail: { birthday: v } }));
    try { if (prefs?.id) await ent.UserPreferences.update(prefs.id, { birthday: v }); } catch { toast({ title: "Couldn't save your birthday. Try again." }); }
  };

  const save = async () => {
    setSaving(true);
    const data = {
      display_name: name.trim(),
      tagline,
      monthly_word: word.trim(),
      monthly_intention: intention,
      avatar_color: avatarColor,
      enabled_sections: Array.from(selected),
      section_order: sectionOrder,
    };
    try {
      const navChanged = initial !== null && JSON.stringify([[...selected].sort(), sectionOrder]) !== JSON.stringify([JSON.parse(initial)[4], JSON.parse(initial)[5]]);
      if (prefs?.id) {
        await ent.UserPreferences.update(prefs.id, data);
      } else {
        const created = await ent.UserPreferences.create({ user_email: email, ...data });
        setPrefs(created);
      }
      await syncNameToProjects(name.trim());
      syncProfile({ name: name.trim() }).catch(() => {});
      setInitial(snapshot(name, tagline, word, intention, selected, sectionOrder));
      if (navChanged) {
        // The menu is built at load time, so changing sections needs a refresh.
        toast({ title: "Saved — refreshing your menu…" });
        setTimeout(() => window.location.reload(), 600);
        return;
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 2200);
    } catch (err) {
      console.error(err);
      toast({ title: "Couldn't save — please try again", variant: "destructive" });
    }
    setSaving(false);
  };

  const initials = (name || email || "G").trim().slice(0, 2).toUpperCase();

  const BANNER = [["photo_rings", "Photo + Progress"], ["photo_quote", "Photo + Quote"], ["photo", "Photo only"], ["quote", "Quote only"], ["hide", "Hidden"]];
  const bannerMode = prefs?.hero_mode2 || (() => { try { return localStorage.getItem("guia-hero-mode2"); } catch { return null; } })() || "photo_rings";
  const setBanner = async (m) => {
    setPrefs((prev) => (prev ? { ...prev, hero_mode2: m } : prev));
    try { localStorage.setItem("guia-hero-mode2", m); } catch { /* optional */ }
    try { if (prefs?.id) await ent.UserPreferences.update(prefs.id, { hero_mode2: m }); } catch { toast({ title: "Couldn't save that. Try again.", variant: "destructive" }); }
  };
  const welcomeStatus = prefs ? (prefs.welcome_off ? "Off" : `On${prefs.weather_place?.name ? ` · ${prefs.weather_place.name}` : ""}`) : "";
  const wk = weeklySettings(prefs);
  const weeklyStatus = prefs ? (wk.off ? "Off" : `${WEEKLY_DAYS.find(([d]) => d === wk.day)?.[1] || "Sunday"}s from ${(() => { const [h, m] = wk.time.split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; })()}`) : "";

  return (
    <div className="p-6 md:p-8 max-w-2xl mx-auto pb-40 md:pb-28">
      <h1 className="font-heading text-[1.5rem] sm:text-[1.75rem] leading-tight text-foreground font-semibold mb-0.5">Settings</h1>
      <p className="font-heading italic text-[15px] text-muted-foreground mb-6">Make Guía yours.</p>

      {/* Profile, with your words */}
      <section className="bg-card border border-border rounded-2xl p-5 mb-6">
        <div className="flex items-center gap-4">
          <div className="relative flex-shrink-0">
            <div className="w-16 h-16 rounded-full flex items-center justify-center text-white text-lg font-semibold overflow-hidden"
              style={{ backgroundColor: avatarColor }}>
              {avatarPhoto ? <AdjustableImage src={avatarPhoto} pos={prefs?.avatar_pos} alt="avatar" /> : initials}
            </div>
            {/* A label opens the photo picker directly when tapped, which the installed
                app handles more reliably than a script clicking a hidden input. The whole
                circle is the tap target, not just the small camera badge. */}
            <label aria-label="Change photo" className={`absolute inset-0 rounded-full ${uploadingPhoto ? "pointer-events-none" : "cursor-pointer"}`}>
              <input ref={fileRef} type="file" accept="image/*,image/heic,image/heif,.heic,.heif" className="sr-only" onChange={handlePhoto} disabled={uploadingPhoto} />
            </label>
            <span aria-hidden="true"
              className={`pointer-events-none absolute -bottom-1 -right-1 w-6 h-6 bg-[#3A352F] text-white rounded-full flex items-center justify-center ${uploadingPhoto ? "opacity-50" : ""}`}>
              {uploadingPhoto ? <span className="w-3 h-3 rounded-full border-2 border-white/40 border-t-white animate-spin" /> : <Camera className="w-3.5 h-3.5" strokeWidth={1.5} />}
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-heading text-[17px] text-foreground truncate">{name || "Your name"}</p>
            <p className="text-[13px] text-muted-foreground break-all">{email || "…"}</p>
            {(word || intention) && !editingProfile && <p className="text-[12.5px] text-[#8A5F2F] mt-1 truncate">{[word && `${new Date().getFullYear()}: ${word}`, intention && `This month: ${intention}`].filter(Boolean).join(" · ")}</p>}
            {!word && !intention && !editingProfile && <button type="button" onClick={() => setEditingProfile(true)} className="text-[12.5px] text-[#8A5F2F] mt-1">Add your word for {new Date().getFullYear()} ›</button>}
          </div>
          <button type="button" onClick={() => setEditingProfile((e) => !e)} className="self-start text-[13px] text-[#8A5F2F] flex-shrink-0">{editingProfile ? "Done" : "Edit"}</button>
        </div>

        {editingProfile && (
          <div className="mt-4">
        {!avatarPhoto ? (
          <div className="flex items-center gap-2.5 mt-4">
            <span className="text-xs text-muted-foreground mr-1">Color</span>
            {AVATAR_COLORS.map(c => (
              <button key={c.hex} onClick={() => pickColor(c.hex)} aria-label={c.label}
                className={`w-7 h-7 rounded-full transition-all ${avatarColor === c.hex ? "ring-2 ring-offset-2 ring-[#A7773F]" : "hover:scale-105"}`}
                style={{ backgroundColor: c.hex }} />
            ))}
          </div>
        ) : (
          <>
          <div className="mt-4 flex items-center gap-4">
            <button onClick={() => setAdjustingAvatar(true)} className="flex items-center gap-1.5 text-xs font-medium text-[#A7773F] font-body w-fit">
              <Move className="w-3 h-3" strokeWidth={1.5} /> Adjust photo
            </button>
            <button onClick={removePhoto} className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors font-body w-fit">
              <X className="w-3 h-3" strokeWidth={1.5} /> Remove photo
            </button>
          </div>
          <ImageAdjuster open={adjustingAvatar} src={avatarPhoto} pos={prefs?.avatar_pos} aspect={1} round title="Adjust profile photo" onClose={() => setAdjustingAvatar(false)}
            onSave={async (p) => { setPrefs(prev => ({ ...prev, avatar_pos: p })); try { await ent.UserPreferences.update(prefs.id, { avatar_pos: p }); } catch (e) { console.error(e); } }} />
          </>
        )}

        <div className="space-y-3 mt-5">
          <div>
            <label className="text-xs text-muted-foreground font-body mb-1 block">Name <span className="opacity-70">· shown to friends and people you share projects with</span></label>
            <input value={name} onChange={e => setName(e.target.value)} className={FIELD} />
          </div>
          <div>
            <label className="text-xs text-muted-foreground font-body mb-1 block">Role / note (optional)</label>
            <input value={tagline} onChange={e => setTagline(e.target.value)} placeholder="e.g. Designer, Founder, Student" className={FIELD} />
          </div>
        </div>

            <div className="mt-3">
              <label className="text-xs text-muted-foreground font-body mb-1 block">Birthday (optional) <span className="opacity-70">· for a little surprise on the day. Only you see it.</span></label>
              <div className="flex gap-2">
                <select value={(prefs?.birthday || "").slice(0, 2)} onChange={(e) => saveBirthday(e.target.value, (prefs?.birthday || "").slice(3, 5) || "01")} className={`${FIELD} flex-1`} aria-label="Birthday month">
                  <option value="">Month</option>
                  {["January","February","March","April","May","June","July","August","September","October","November","December"].map((m, i) => <option key={m} value={String(i + 1).padStart(2, "0")}>{m}</option>)}
                </select>
                <select value={(prefs?.birthday || "").slice(3, 5)} onChange={(e) => saveBirthday((prefs?.birthday || "").slice(0, 2) || "01", e.target.value)} className={`${FIELD} w-24`} aria-label="Birthday day">
                  <option value="">Day</option>
                  {Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, "0")).map((d) => <option key={d} value={d}>{Number(d)}</option>)}
                </select>
              </div>
            </div>
            <p className="text-[10.5px] tracking-[0.14em] uppercase font-semibold text-[#A7773F] mt-5 mb-1">Your words</p>
            <p className="text-xs text-muted-foreground font-body mb-3">Update this each month. It takes 10 seconds.</p>
        <div className="space-y-3">
          <div>
            <label className="text-xs text-muted-foreground font-body mb-1 block">{new Date().getFullYear()} word or phrase</label>
            <input value={word} onChange={e => setWord(e.target.value)} placeholder="e.g. Consistency" className={FIELD} />
          </div>
          <div>
            <label className="text-xs text-muted-foreground font-body mb-1 block">This month's intention</label>
            <input value={intention} onChange={e => setIntention(e.target.value)} placeholder="e.g. Show up every day" className={FIELD} />
          </div>
        </div>
          </div>
        )}
      </section>

      <SettingsGroup title="Friends">
        <SettingsRow id="friends" Icon={Users} title="Friends" status="Find people, requests, who can find you" badge={incomingCount}><FriendsSettings /></SettingsRow>
        <SettingsRow id="notifications" Icon={Bell} title="Notifications" status={pushStatus}><NotificationSettings /></SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="Your day">
        <SettingsRow id="welcome" Icon={Sun} title="Daily welcome and weather" status={welcomeStatus}><WelcomeSettings /></SettingsRow>
        <SettingsRow id="weekly" Icon={CalendarDays} title="Weekly review" status={weeklyStatus}><WeeklySettings /></SettingsRow>
        <SettingsRow id="banner" Icon={ImageIcon} title="Home banner" status={(BANNER.find(([id]) => id === bannerMode) || BANNER[0])[1]}>
          <p className="text-xs text-muted-foreground font-body mb-2">What the top of Home shows.</p>
          <div className="flex flex-wrap gap-2">
            {BANNER.map(([id, label]) => (
              <button key={id} type="button" onClick={() => setBanner(id)}
                className={`text-[13px] rounded-full px-3 py-1.5 border ${bannerMode === id ? "bg-[#3A352F] text-[#FAF9F6] border-[#3A352F]" : "border-border text-foreground"}`}>{label}</button>
            ))}
          </div>
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="Your app">
        <SettingsRow id="tabs" Icon={LayoutGrid} title="Tabs" status={`${selected.size} on · choose and reorder`}>
          <p className="text-xs text-muted-foreground font-body mb-1">Turn off what you don't use.</p>
        <div>
          {ALL_SECTIONS.map((sec, i) => {
            const on = selected.has(sec.id);
            const Icon = sec.icon;
            return (
              <button key={sec.id} onClick={() => toggle(sec.id)} role="switch" aria-checked={on}
                className={`w-full flex items-center gap-3 py-3 text-left ${i ? "border-t border-border/60" : ""}`}>
                <Icon className="w-[18px] h-[18px] flex-shrink-0" style={{ color: on ? "#A7773F" : "#9B948A" }} strokeWidth={1.5} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-body font-medium text-foreground">{sec.label}</p>
                  <p className="text-xs text-muted-foreground truncate">{sec.description}</p>
                </div>
                <Switch on={on} />
              </button>
            );
          })}
        </div>

        <div className="border-t border-border/60 mt-1 pt-3">
          <button onClick={() => setShowOrderEditor(!showOrderEditor)} className="w-full flex items-center justify-between text-left">
            <span className="text-sm font-body text-foreground">Menu order <span className="text-xs text-muted-foreground">(desktop sidebar)</span></span>
            <span className="flex items-center gap-1 text-xs font-medium" style={{ color: "#A7773F" }}>
              {showOrderEditor ? "Hide" : "Customize"}
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showOrderEditor ? "rotate-180" : ""}`} strokeWidth={1.5} />
            </span>
          </button>
          {showOrderEditor && (
            <div className="mt-3">
              <SectionOrderEditor enabledSections={Array.from(selected)} sectionOrder={sectionOrder} onReorder={setSectionOrder} />
            </div>
          )}
        </div>
        </SettingsRow>
        <SettingsRow id="calendar" Icon={CalendarPlus} title="Calendar sync" status="Show your dates in Apple or Google Calendar"><CalendarSync /></SettingsRow>
        <SettingsRow id="plan" Icon={Sparkles} title="Plan and AI uses" status="Your plan and this month's AI uses"><PlanUsage /></SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="Help">
        <SettingsRow Icon={Sparkles} title="What's new" onClick={() => setWhatsNewOpen(true)} />
        <SettingsRow Icon={MousePointerClick} title="Show tab tours again" status={toursReset ? "Done. Each tab shows its tour next time you open it." : ""} onClick={async () => { try { await resetTours(); setToursReset(true); toast({ title: "Tours will show again" }); } catch { toast({ title: "Couldn't reset tours. Try again." }); } }} />
        <SettingsRow Icon={ShieldCheck} title="Backup and export" to="/backup" />
        <SettingsRow Icon={MessageSquare} title="Send feedback" onClick={() => setShowFeedback(true)} />
      </SettingsGroup>

      {isAdmin && (
        <SettingsGroup title="Admin · only you see this" dark>
          <SettingsRow id="sample" Icon={Database} title="Sample data" status="Load or remove demo data"><SampleDataSettings /></SettingsRow>
          <SettingsRow id="instant" Icon={Zap} title="Instant sync (testing)" status={dataVersion() === 2 ? "Instant" : "Standard"}>
      <div className="flex items-center gap-3">
        <div className="flex-1 min-w-0">
          <p className="text-sm text-foreground">Instant sync <span className="text-[11px] text-muted-foreground">(testing)</span></p>
          <p className="text-[11px] text-muted-foreground">Changes show up on every page right away. Now: {dataVersion() === 2 ? "Instant" : "Standard"}</p>
          {dataV2Wanted() && dataVersion() !== 2 && <p className="text-[11px] text-[#8F5F65] mt-0.5">Switched on, but it fell back to Standard: {dataV2Problem() || "unknown reason"}</p>}
        </div>
        <button
          onClick={() => { try { if (localStorage.getItem("guia-data-v2") === "1") localStorage.removeItem("guia-data-v2"); else localStorage.setItem("guia-data-v2", "1"); sessionStorage.removeItem("guia-data-v2-off"); sessionStorage.removeItem("guia-data-v2-why"); } catch { /* ignore */ } window.location.reload(); }}
          role="switch" aria-checked={dataV2Wanted()}
          className={`w-11 h-6 rounded-full relative transition-colors ${dataV2Wanted() ? "bg-[#8F7E74]" : "bg-border"}`}>
          <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${dataV2Wanted() ? "left-[22px]" : "left-0.5"}`} />
        </button>
      </div>
          </SettingsRow>
          <SettingsRow Icon={Inbox} title="Feedback inbox" status="What testers sent" to="/admin/feedback" />
        </SettingsGroup>
      )}

      <div className="text-center mt-8 mb-6">
        <button onClick={() => base44.auth.logout()}
          className="inline-flex items-center gap-2 text-sm font-medium px-5 py-2 rounded-full border" style={{ color: "#8F6368", borderColor: "#A77C81" }}>
          <LogOut className="w-4 h-4" strokeWidth={1.5} /> Sign out
        </button>
        <p className="text-[11px] text-muted-foreground mt-3">Guía · Everything that matters, in one place.</p>
        {/* global __GUIA_BUILD__ */}
        <p className="text-[10px] text-muted-foreground/70 mt-1">Version {typeof __GUIA_BUILD__ !== "undefined" ? __GUIA_BUILD__ : "local"}</p>
      </div>
      {whatsNewOpen && <WhatsNewSheet releases={RELEASES.slice(0, 3)} onClose={() => setWhatsNewOpen(false)} />}

      {showFeedback && <FeedbackModal onClose={() => setShowFeedback(false)} />}

      {/* Pinned save bar — only appears once something has changed */}
      {(dirty || saved) && (
        <div className="fixed left-4 right-4 bottom-24 md:bottom-6 md:left-auto md:right-8 md:w-72 z-40">
          <button onClick={save} disabled={saving || saved}
            className="w-full py-3 rounded-2xl font-body text-sm font-medium text-[#FAF9F6] shadow-lg disabled:opacity-90"
            style={{ backgroundColor: saved ? "#5A6F45" : "#A7773F", boxShadow: "0 8px 22px rgba(167,119,63,0.33)" }}>
            {saving ? "Saving…" : saved ? "Saved ✓" : "Save changes"}
          </button>
        </div>
      )}
    </div>
  );
}

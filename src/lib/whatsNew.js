import { base44 } from "@/api/base44Client";
import { ent } from "@/lib/freshEntities";

// "New in Guía". Add a release at the TOP when something people would want to
// notice ships (not for small fixes). Shown once per release: as a card on the
// welcome screen, or on Home if the welcome didn't show. Settings keeps them.
// icon: a lucide icon name from ICONS in WhatsNewSheet.
export const RELEASES = [
  {
    id: "2026-12-02.5",
    date: "Dec 2",
    items: [
      { icon: "home", title: "Weather you can feel", body: "Rain slides down the screen, snow falls, hot days shimmer, windy days blow leaves past, and storms flash. Turn on weather sounds right on the welcome." },
      { icon: "home", title: "Afternoon sun and daylight left", body: "In the afternoon the sun sits where it really is, with your sunset time and how much daylight is left." },
      { icon: "trip", title: "Birthdays and travel days", body: "Add your birthday in Settings for a little surprise. On the day a trip starts, the welcome shows your flight and when to leave.", link: { label: "Add your birthday", to: "/settings" } },
    ],
  },
  {
    id: "2026-12-02.4",
    date: "Dec 2",
    items: [
      { icon: "home", title: "A night sky for your evenings", body: "After 5 PM the welcome turns night blue, with tonight's real moon phase, twinkling stars, a wind-down breath, and what you got done today." },
    ],
  },
  {
    id: "2026-12-02.3",
    date: "Dec 2",
    items: [
      { icon: "bell", title: "Notifications from friends", body: "Get a heads-up on your phone when a friend sends a request, shares a place, or invites you to a plan. On iPhone, add Guía to your Home Screen first.", link: { label: "Turn them on", to: "/settings#notifications" } },
      { icon: "users", title: "See what friends sent you", body: "Invites and shared places now show on Home, with a dot on Notes until you answer." },
    ],
  },
  {
    id: "2026-12-02.2",
    date: "Dec 2",
    items: [
      { icon: "users", title: "Plan visits with friends", body: "Find friends by name, share a saved place, and plan a visit together. Your notes and stars stay private.", link: { label: "Find friends", to: "/settings#friends" } },
      { icon: "pointer", title: "Tab tours", body: "A short walkthrough the first time you open a tab. Replay them anytime in Settings.", link: { label: "Show me in Notes", to: "/notes" } },
      { icon: "list", title: "Recipe steps you can cross off", body: "Open the paper icon on a list and tap each step as you go. Importing a list again updates it instead of doubling it." },
    ],
  },
];

export const latestRelease = () => RELEASES[0] || null;
export const headline = (r) => (r.items.length > 1 ? `${r.items[0].title}, and ${r.items.length - 1} more` : r.items[0].title);

const LOCAL = "guia-whats-new-seen";
const LOCAL_DAY = "guia-whats-new-seen-day";
const cached = () => { try { return JSON.parse(localStorage.getItem("guia:nav-prefs") || "null") || {}; } catch { return {}; } };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

// The latest release stays visible until the end of the day it was first
// opened, so people can go back to it. After that it's gone until the next one.
export function whatsNewUnseen(prefs) {
  const r = latestRelease();
  if (!r) return null;
  let local = "", localDay = "";
  try { local = localStorage.getItem(LOCAL) || ""; localDay = localStorage.getItem(LOCAL_DAY) || ""; } catch { /* fine */ }
  const c = cached();
  const marks = [[local, localDay], [prefs?.whats_new_seen || "", prefs?.whats_new_seen_day || ""], [c.whats_new_seen || "", c.whats_new_seen_day || ""]];
  const seen = marks.filter(([id]) => id && id >= r.id);
  if (!seen.length) return r;
  return seen.some(([, day]) => day === today()) ? r : null;
}

export async function markWhatsNewSeen() {
  const r = latestRelease();
  if (!r) return;
  let prev = "", prevDay = "";
  try { prev = localStorage.getItem(LOCAL) || ""; prevDay = localStorage.getItem(LOCAL_DAY) || ""; } catch { /* fine */ }
  if (prev === r.id && prevDay) return; // already counted; keep the first day
  const day = today();
  try { localStorage.setItem(LOCAL, r.id); localStorage.setItem(LOCAL_DAY, day); } catch { /* fine */ }
  window.dispatchEvent(new CustomEvent("guia:prefs-patch", { detail: { whats_new_seen: r.id, whats_new_seen_day: day } }));
  try {
    const email = (await base44.auth.me())?.email;
    const p = (await ent.UserPreferences.filter({ user_email: email }))[0];
    if (p?.id && !(p.whats_new_seen === r.id && p.whats_new_seen_day)) await ent.UserPreferences.update(p.id, { whats_new_seen: r.id, whats_new_seen_day: day });
  } catch { /* seen on this device anyway */ }
}

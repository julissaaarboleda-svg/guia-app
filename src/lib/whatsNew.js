import { base44 } from "@/api/base44Client";
import { ent } from "@/lib/freshEntities";

// "New in Guía". Add a release at the TOP when something people would want to
// notice ships (not for small fixes). Shown once per release: as a card on the
// welcome screen, or on Home if the welcome didn't show. Settings keeps them.
// icon: a lucide icon name from ICONS in WhatsNewSheet.
export const RELEASES = [
  {
    id: "2026-12-02",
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
const cached = () => { try { return JSON.parse(localStorage.getItem("guia:nav-prefs") || "null")?.whats_new_seen || ""; } catch { return ""; } };

// Unseen if neither this device nor the account has seen the latest release.
export function whatsNewUnseen(prefs) {
  const r = latestRelease();
  if (!r) return null;
  let local = "";
  try { local = localStorage.getItem(LOCAL) || ""; } catch { /* fine */ }
  const seen = [local, prefs?.whats_new_seen || "", cached()].some((x) => x >= r.id);
  return seen ? null : r;
}

export async function markWhatsNewSeen() {
  const r = latestRelease();
  if (!r) return;
  try { localStorage.setItem(LOCAL, r.id); } catch { /* fine */ }
  window.dispatchEvent(new CustomEvent("guia:prefs-patch", { detail: { whats_new_seen: r.id } }));
  try {
    const email = (await base44.auth.me())?.email;
    const p = (await ent.UserPreferences.filter({ user_email: email }))[0];
    if (p?.id) await ent.UserPreferences.update(p.id, { whats_new_seen: r.id });
  } catch { /* seen on this device anyway */ }
}

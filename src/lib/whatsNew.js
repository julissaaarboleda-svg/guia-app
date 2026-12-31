import { base44 } from "@/api/base44Client";
import { ent } from "@/lib/freshEntities";

// "New in Guía". Add a release at the TOP only for new things people can use
// (a feature, a setting to turn on). Not for look-and-feel changes or fixes. Shown once per release: as a card on the
// welcome screen, or on Home if the welcome didn't show. Settings keeps them.
// icon: a lucide icon name from ICONS in WhatsNewSheet.
export const RELEASES = [
  {
    id: "2026-12-31.1",
    date: "Dec 31",
    items: [
      { icon: "camera", title: "Posts has its own tab in Plan", body: "Your post calendar, what's coming up and your ideas, all in Plan › Posts. Each post now has a Plan section with notes and steps, and the extras fold away until you need them.", link: { label: "Open Posts", to: "/goals?view=posts" } },
    ],
  },
  {
    id: "2026-12-29.3",
    date: "Dec 29",
    items: [
      { icon: "money", title: "Pay later plans and one Payments tab", body: "Add your Four, Klarna or Afterpay plans, or read them from a screenshot. Bills, loans, cards and plans now live together in Payments, with the next 30 days in one list.", link: { label: "Open Payments", to: "/finance?tab=payments" } },
    ],
  },
  {
    id: "2026-12-29.2",
    date: "Dec 29",
    items: [
      { icon: "sparkles", title: "Your new year reset", body: "Look back at your year, pick a phrase for the next one, and start it with three goals. It's on Home until Jan 15, and your reflection is saved in Notes." },
    ],
  },
  {
    id: "2026-12-29.1",
    date: "Dec 29",
    items: [
      { icon: "users", title: "Plan an event together", body: "Open an event on your calendar and add To-dos (with who's doing what), a Bring list guests can claim, a Budget, or Notes. Turn on Split costs and Guía works out who owes whom.", link: { label: "Open Calendar", to: "/calendar" } },
    ],
  },
  {
    id: "2026-12-28.1",
    date: "Dec 28",
    items: [
      { icon: "heart", title: "Cycles in Health", body: "Track anything that comes back on a rhythm, like a period or migraines. Guía learns your average, shows when it's next expected, and can remind you a day or two before. For a period you can also see an estimated ovulation day.", link: { label: "Open Health", to: "/notes?view=health" } },
      { icon: "camera", title: "Better photos for saved places", body: "Tap a place's photo to choose from its Google photos or upload your own. Under Links, Find their Instagram and TikTok searches for accounts the website doesn't list." },
    ],
  },
  {
    id: "2026-12-27.2",
    date: "Dec 27",
    items: [
      { icon: "calendar", title: "Invite people to calendar events", body: "Add friends, anyone on Guía, or people not on Guía under Who's coming when you make an event. They can answer I'm in or Can't make it, and your calendar shows who's coming. Open any event and tap Text it to send it with an Answer in Guía link.", link: { label: "Open Calendar", to: "/calendar" } },
    ],
  },
  {
    id: "2026-12-27.1",
    date: "Dec 27",
    items: [
      { icon: "calendar", title: "Plan anything, anywhere", body: "Your plans now sit at the top of Saved Places under Coming up. Tap New plan to plan at one of your places, a place you search for, or somewhere else like someone's home. The address only goes to the people you invite.", link: { label: "Open Saved Places", to: "/places" } },
      { icon: "users", title: "Friends can answer from a text", body: "When you text a plan, it now ends with an Answer in Guía link. Friends tap I'm in or Can't make it, no account needed, and you get an alert. The text also shows who's going and who's still invited.", link: { label: "Open plans", to: "/places?places=plans" } },
      { icon: "camera", title: "Cover photos for projects", body: "Tap Add photo on a project's cover, or Add cover photo in the ⋯ menu.", link: { label: "Open Projects", to: "/projects" } },
    ],
  },
  {
    id: "2026-12-26.1",
    date: "Dec 26",
    items: [
      { icon: "star", title: "Review the places you go", body: "When you mark a place as been there, or answer Yes to Did you go?, rate it, write a review and add a photo. Keep it to yourself or share it with the Guía community, with your name or anonymously, and see what other members thought.", link: { label: "Open Saved Places", to: "/places" } },
      { icon: "place", title: "A clearer places map", body: "The Saved Places map opens on the city where you have the most places. Switch cities with the chips above it, and tap a number to zoom into places that are close together.", link: { label: "Open Saved Places", to: "/places" } },
      { icon: "heart", title: "Health in Notes", body: "Notes has a Health tab. Log how you feel and anything you took, keep your supplements and medicines, and export a PDF to share with your doctor.", link: { label: "Open Health", to: "/notes?view=health" } },
    ],
  },
  {
    id: "2026-12-25.1",
    date: "Dec 25",
    items: [
      { icon: "money", title: "Business details", body: "Keep your legal name, D-U-N-S, EIN, tax numbers and address on each business's Overview. Tap to copy any of them, and private numbers stay hidden until you tap Show.", link: { label: "Open Business", to: "/business" } },
    ],
  },
  {
    id: "2026-12-24.1",
    date: "Dec 24",
    items: [
      { icon: "trip", title: "Let family follow your trip", body: "Turn on family follow in a trip and share the link. Tap Landed safe or I'm here to check in, and family sees the map, your check-ins and today's plan. Family on Guía can follow from Journeys.", link: { label: "Open Journeys", to: "/travel" } },
      { icon: "place", title: "Save places faster", body: "Search in Saved Places shows the places you've saved first, then new ones to add in the city you pick. Paste link finds the place from a TikTok, Instagram or Maps link.", link: { label: "Open Saved Places", to: "/places" } },
      { icon: "camera", title: "Photos for your lists", body: "Give any checklist an album, like the finished dish on a recipe. The first photo becomes the cover, and you can swipe through the rest or save them to your phone.", link: { label: "Open Checklists", to: "/notes" } },
      { icon: "pen", title: "Write by hand", body: "Start a note and tap Handwrite to write with your finger or Apple Pencil on lined, dotted or blank paper, and add photos. Boards have a pen too.", link: { label: "Open Notes", to: "/notes" } },
      { icon: "book", title: "Notebooks", body: "Keep handwritten pages together in a notebook with a leather, monogram or photo cover. Find them on the new Notebooks shelf in Notes.", link: { label: "Open Notes", to: "/notes" } },
      { icon: "sparkles", title: "English, Spanish or both", body: "On the voice screen, pick English, Español or Both, and mix the two freely. Say where it goes, like \"add to my Zoe quotes\", and Guía adds it to that note as a bullet.", link: { label: "Open Home", to: "/" } },
    ],
  },
  {
    id: "2026-12-13.1",
    date: "Dec 13",
    items: [
      { icon: "home", title: "Home upkeep", body: "Plan › Routines has a Home upkeep group for things that repeat every few weeks, months or a year, like the AC filter or bed sheets. Pick from a starter list, keep notes like a filter size, and mark done, snooze or skip. What's due shows on Home. New routines can also repeat \"Every…\", like a haircut every 6 weeks." },
      { icon: "list", title: "To-dos for business events", body: "Add a to-do list to any Business event, with deadlines and costs. Costs add to the event's expense, and Up Next on Home shows how ready you are and what's next." },
    ],
  },
  {
    id: "2026-12-11.1",
    date: "Dec 11",
    items: [
      { icon: "camera", title: "Vision boards", body: "Notes has a new Boards tab. Add your photos and cut them into circles, arches, hearts or stars, add words and stickers, move and turn everything with your fingers, then save it as a phone wallpaper.", link: { label: "Open Boards", to: "/notes" } },
    ],
  },
  {
    id: "2026-12-10.2",
    date: "Dec 10",
    items: [
      { icon: "calendar", title: "Tasks can have a time", body: "Add a time next to a task's due date, or just say it (\"call the bank tomorrow at 10\"). Timed tasks sit at their time on your Calendar; ones without a time show after the rest of the day.", link: { label: "Open Calendar", to: "/calendar" } },
    ],
  },
  {
    id: "2026-12-10.1",
    date: "Dec 10",
    items: [
      { icon: "sparkles", title: "Just say it", body: "Tap the mic on Home and talk. Guía writes it out and sorts it into tasks, calendar plans, post ideas, groceries and notes, and can invite Guía friends you mention. You check everything before it saves, and the recording stays in Notes → Voice notes.", link: { label: "Open Home", to: "/" } },
      { icon: "calendar", title: "A calmer date picker", body: "Every date in Guía now opens Guía's own calendar, with quick picks like Tomorrow and Next week." },
    ],
  },
  {
    id: "2026-12-09.2",
    date: "Dec 9",
    items: [
      { icon: "list", title: "Checklists, tidied up", body: "Each list is a compact card with its next items. Group lists into collections like 🛒 Groceries with their own emoji, and finished lists move to Done. Press and hold a list for more.", link: { label: "Open Checklists", to: "/notes" } },
    ],
  },
  {
    id: "2026-12-09.1",
    date: "Dec 9",
    items: [
      { icon: "camera", title: "Plan your social posts", body: "Calendar has a new Posts view: your month with each post's photo, platforms, caption, hashtags, sound and where you'll shoot it. Save ideas without a date in Notes and schedule them when you're ready.", link: { label: "Open Posts", to: "/goals?view=posts" } },
      { icon: "goal", title: "Business milestones have steps", body: "Milestone goals in Business now have steps with dates, and they show in Plan too. Check off a step in either place.", link: { label: "Open Business", to: "/business?tab=goals" } },
    ],
  },
  {
    id: "2026-12-08.1",
    date: "Dec 8",
    items: [
      { icon: "goal", title: "Goals is now Plan", body: "Tasks, goals, routines and your saved places now live together under Plan. Notes keeps your notes and checklists.", link: { label: "Open Plan", to: "/goals" } },
      { icon: "place", title: "A map of your saved places", body: "Saved Places now opens with a small map. Tap a pin to open the place.", link: { label: "See the map", to: "/places" } },
    ],
  },
  {
    id: "2026-12-07.1",
    date: "Dec 7",
    items: [
      { icon: "calendar", title: "Add an event from a post", body: "Saw an event on Instagram or a website? In New event, paste the link or pick a screenshot, and Guía fills in the name, date, time and place.", link: { label: "Open Calendar", to: "/calendar" } },
    ],
  },
  {
    id: "2026-12-06.4",
    date: "Dec 6",
    items: [
      { icon: "calendar", title: "Trips, dinners and parties from the calendar", body: "Tap Add event and pick Trip, Dinner or Party. Dinners invite friends to a place, and parties come with a guest list and a shared party list.", link: { label: "Open Calendar", to: "/calendar" } },
    ],
  },
  {
    id: "2026-12-06.3",
    date: "Dec 6",
    items: [
      { icon: "calendar", title: "Birthdays", body: "Add birthdays in Calendar (tap Add event → Birthday), or import them. Guía reminds you, shows how old they're turning, and gives you a quick way to text them.", link: { label: "Open Calendar", to: "/calendar" } },
    ],
  },
  {
    id: "2026-12-06.2",
    date: "Dec 6",
    items: [
      { icon: "list", title: "Restock your usuals", body: "Lists now remember what you buy. When you clear a list, Guía offers to add your usual items back, and they show first in the grocery starter.", link: { label: "Open Checklists", to: "/notes" } },
    ],
  },
  {
    id: "2026-12-06.1",
    date: "Dec 6",
    items: [
      { icon: "calendar", title: "Your calendar, and your groups'", body: "Tap the week strip on Home, or add Calendar to your bottom bar in Settings → Tabs. Add events, bring in your Google, Apple or Outlook calendar once, and start a group (family, roommates, a book club) to see everyone's week.", link: { label: "Open Calendar", to: "/calendar" } },
    ],
  },
  {
    id: "2026-12-05.4",
    date: "Dec 5",
    items: [
      { icon: "trip", title: "Plan trips with friends", body: "Add Guía friends to a trip from the ⋯ menu. You plan the itinerary and saved places together, and everyone keeps their own packing list, budget and memories.", link: { label: "Open Journeys", to: "/travel" } },
    ],
  },
  {
    id: "2026-12-05.3",
    date: "Dec 5",
    items: [
      { icon: "list", title: "Grocery lists by aisle", body: "Start a grocery list from common items, then see it sorted into produce, dairy, meat, pantry and more. Tap By aisle on any checklist.", link: { label: "Open Checklists", to: "/notes" } },
    ],
  },
  {
    id: "2026-12-05.2",
    date: "Dec 5",
    items: [
      { icon: "users", title: "Share a checklist with friends", body: "Tap share on any checklist to add Guía friends. You can both check things off and add to it, and you'll see who did what.", link: { label: "Open Checklists", to: "/notes" } },
    ],
  },
  {
    id: "2026-12-05.1",
    date: "Dec 5",
    items: [
      { icon: "users", title: "Contacts for your business", body: "Keep clients, suppliers and venues in Business, with notes and everything you've done together. Add one from a business card photo, a link or your phone's contacts.", link: { label: "Open Contacts", to: "/business?tab=contacts" } },
    ],
  },
  {
    id: "2026-12-02.5",
    date: "Dec 2",
    items: [
      { icon: "trip", title: "Birthdays and travel days", body: "Add your birthday in Settings for a little surprise. On the day a trip starts, the welcome shows your flight and when to leave.", link: { label: "Add your birthday", to: "/settings" } },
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
// Every release that's new to you, or that you first opened today, shown
// together as one list. A release disappears the day after you first see it.
// Only releases from the last two weeks count, so new members aren't flooded.
const DAYS = "guia-whats-new-days"; // { [releaseId]: "2026-12-02" } on this device
const readDays = () => { try { return JSON.parse(localStorage.getItem(DAYS) || "{}") || {}; } catch { return {}; } };
const recent = (r) => { const d = new Date(`${String(r.id).slice(0, 10)}T12:00:00`); return !Number.isNaN(d) && Date.now() - d.getTime() < 14 * 86400000; };

function firstSeen(r, prefs) {
  const local = readDays()[r.id];
  if (local) return local;
  // Seen on another device (or before per-release tracking): the account keeps
  // the newest release seen and the day it was first opened.
  const c = cached();
  for (const src of [prefs || {}, c]) {
    // Older releases count as first seen the same day as the newest one, so a
    // new update doesn't push today's earlier ones off the list.
    if (src.whats_new_seen && src.whats_new_seen >= r.id) return src.whats_new_seen_day || "old";
  }
  let legacy = "";
  try { legacy = localStorage.getItem(LOCAL) || ""; } catch { /* fine */ }
  if (legacy && legacy >= r.id) { let d = ""; try { d = localStorage.getItem(LOCAL_DAY) || ""; } catch { /* fine */ } return d || "old"; }
  return null;
}

export function whatsNewUnseen(prefs) {
  const t = today();
  const show = RELEASES.filter(recent).filter((r) => { const d = firstSeen(r, prefs); return !d || d === t; });
  if (!show.length) return null;
  return { id: show[0].id, date: show[0].date, items: show.flatMap((r) => r.items) };
}

export async function markWhatsNewSeen() {
  const r = latestRelease();
  if (!r) return;
  const day = today();
  const days = readDays();
  let changed = false;
  RELEASES.filter(recent).forEach((x) => { if (!days[x.id] && !firstSeen(x)) { days[x.id] = day; changed = true; } });
  if (changed) { try { localStorage.setItem(DAYS, JSON.stringify(days)); } catch { /* fine */ } }
  const latestDay = days[r.id] || day;
  window.dispatchEvent(new CustomEvent("guia:prefs-patch", { detail: { whats_new_seen: r.id, whats_new_seen_day: latestDay } }));
  try {
    const email = (await base44.auth.me())?.email;
    const p = (await ent.UserPreferences.filter({ user_email: email }))[0];
    if (p?.id && !(p.whats_new_seen === r.id && p.whats_new_seen_day)) await ent.UserPreferences.update(p.id, { whats_new_seen: r.id, whats_new_seen_day: latestDay });
  } catch { /* seen on this device anyway */ }
}

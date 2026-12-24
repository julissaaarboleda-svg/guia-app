import { base44 } from "@/api/base44Client";
import { ent } from "@/lib/freshEntities";

// First-visit spotlight tours. Seen/skipped is kept per account (prefs
// "tour_<id>" = when) and on this device, so a tour shows once everywhere.
// "Show tours again" in Settings sets "tours_reset"; anything seen before
// that counts as unseen.
const LOCAL = (email, id) => `guia-tour:${email || "me"}:${id}`;
let me = null;
const who = async () => { if (me) return me; try { me = (await base44.auth.me())?.email || ""; } catch { me = ""; } return me; };

const cachedReset = () => { try { return Number(JSON.parse(localStorage.getItem("guia:nav-prefs") || "null")?.tours_reset) || 0; } catch { return 0; } };

export async function tourSeen(id) {
  const email = await who();
  const local = Number(localStorage.getItem(LOCAL(email, id))) || 0;
  if (local && local > cachedReset()) return true;
  try {
    const p = (await ent.UserPreferences.filter({ user_email: email }))[0] || {};
    const seen = Number(p[`tour_${id}`]) || 0;
    if (seen && seen > (Number(p.tours_reset) || 0)) { try { localStorage.setItem(LOCAL(email, id), String(seen)); } catch { /* fine */ } return true; }
  } catch { /* offline: show it */ }
  return false;
}

export async function markTourSeen(id) {
  const email = await who();
  const now = Date.now();
  try { localStorage.setItem(LOCAL(email, id), String(now)); } catch { /* fine */ }
  const patch = { [`tour_${id}`]: now };
  try {
    const p = (await ent.UserPreferences.filter({ user_email: email }))[0];
    if (p?.id) await ent.UserPreferences.update(p.id, patch);
    else if (email) await ent.UserPreferences.create({ user_email: email, ...patch });
  } catch { /* seen on this device anyway */ }
}

// Settings → Show tab tours again.
export async function resetTours() {
  const email = await who();
  const now = Date.now();
  try { Object.keys(localStorage).filter((k) => k.startsWith("guia-tour:")).forEach((k) => localStorage.removeItem(k)); } catch { /* fine */ }
  const patch = { tours_reset: now };
  const p = (await ent.UserPreferences.filter({ user_email: email }))[0];
  if (p?.id) await ent.UserPreferences.update(p.id, patch);
  else if (email) await ent.UserPreferences.create({ user_email: email, ...patch });
  window.dispatchEvent(new CustomEvent("guia:prefs-patch", { detail: patch }));
}

// ---- The stops, per tab ----------------------------------------------------
export const TOURS = {
  "notes-2": [
    { target: "notes-toggle", title: "Three kinds of things", body: "Notes for writing, Checklists for lists, and Boards for photo collages. Saved places live in Plan.", view: "notes" },
    { target: "notes-notebooks", title: "Notebooks", body: "Handwritten pages live here, under a cover you pick. Tap New notebook to start one, or press and hold one to change its cover.", view: "notes" },
    { target: "notes-post-ideas", title: "Post ideas", body: "Your social post ideas, kept with your collections. Give one a date and it shows in Calendar → Posts.", view: "notes" },
    { target: "notes-recent", title: "Notes", body: "Free writing with photos, files and links. Start a new note and tap Handwrite to write by hand instead.", view: "notes" },
    { target: "notes-checklists", title: "Checklists", body: "Shopping and to-do lists. Import one from a link or photo, and keep the steps on the paper icon.", view: "checklists" },
    { target: "notes-new", title: "Add something new", body: "This adds to whichever one you're looking at.", view: "notes", round: true },
    { target: "notes-search", title: "Find it later", body: "Search looks through what's on screen: notes or checklists.", view: "notes", round: true },
  ],
  plan: [
    { target: "plan-tabs", title: "Everything in one place", body: "Tasks for to-dos, Goals for bigger things, Routines for daily habits, and Saved Places for spots you want to try." },
    { target: "plan-new", title: "Add something", body: "Adds a task, goal or routine, depending on the tab you're on.", round: true },
    { target: "plan-tasks", title: "Your tasks", body: "Soonest due at the top, overdue dates in mauve. Tap the circle to check one off, or press and hold to edit or delete." },
  ],
  "capture-2": [
    { target: "home-capture", title: "Just say it", body: "Tap the mic and talk: tasks, plans, post ideas, groceries. Pick English, Español or Both, and say where a note goes, like \"add to my Zoe quotes\". Guía shows you before saving. The + is the same thing, typed." },
  ],
  handwrite: [
    { target: "hw-page", title: "Write anywhere", body: "Write with your finger or Apple Pencil. Use two fingers to scroll. The page grows as you write." },
    { target: "hw-tools", title: "Your tools", body: "Pen, highlighter and eraser, with colors and sizes. The hand lets you scroll and move photos, and the photo button adds pictures." },
  ],
  lists: [
    { target: "notes-list-groups", title: "Group your lists", body: "Make a collection like 🛒 Groceries or 🍝 Recipes, then tap it to see just those lists." },
    { target: "notes-checklists", title: "Press and hold", body: "Hold a checklist to edit, share, move or delete it. Finished lists move down to Done." },
  ],
  posts: [
    { target: "cal-posts-chip", title: "Your posts", body: "Posts turns the calendar into your content plan. Tap Mine to go back to your regular calendar." },
    { target: "cal-posts-month", title: "Tap a day", body: "Days with a post show its photo. Tap one to see the caption, sound and shoot spot, copy it for posting, or mark it posted. A small camera marks shoot days." },
    { target: "cal-posts-add", title: "Plan the next one", body: "Add post puts it on a day. Clear the date to keep it as an idea in Notes until you're ready." },
  ],
  "places-2": [
    { target: "places-map", title: "Your map", body: "Every saved place gets a pin. Olive pins are places you've been. Tap a pin to open the place." },
    { target: "notes-search", title: "Find or add a place", body: "Search shows your saved places first, then new ones you can add with +. The city chip keeps results in one city.", round: true },
    { target: "notes-new", title: "Two ways to save a place", body: "Have a TikTok or Instagram post? Tap Paste link and Guía finds the place.", round: true },
  ],
  "notes-checklist": [
    { target: "list-add", title: "Add items", body: "Type an item and tap +. Tap an item to check it off." },
    { target: "list-import", title: "Import a list", body: "Give it a recipe, instructions or a pattern as a link, photo or file. Guía finds the items for you. Attach photo and Add link just keep things on the list." },
    { target: "list-paper", title: "Steps and notes", body: "The paper icon holds the how-to steps. Open it while you work and tap each step to cross it off.", round: true },
  ],
  "notes-place": [
    { target: "place-been", title: "Been there?", body: "Mark it once you've gone, then give it stars.", round: true },
    { target: "place-links", title: "Its links", body: "The website, Instagram and TikTok, plus the post you saved it from." },
    { target: "place-actions", title: "Get there", body: "Directions opens your maps app. Edit changes the details or adds notes." },
    { target: "place-friends", title: "Go with friends", body: "Share the place with a friend on Guía, or plan a visit together. Your notes and stars stay private." },
  ],
  "notes-note": [
    { target: "note-attach", title: "Attach things", body: "Add photos and files to a note.", round: true },
    { target: "note-makelist", title: "Make a list from this", body: "Paste a recipe or instructions in the note, then tap this to turn it into a checklist.", round: true },
  ],
};

// Phone alerts in the iPhone/Android app, scheduled on the phone itself (no server, no
// internet needed when they fire). Each time Guía opens, the next two weeks are rescheduled.
import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { ent } from "@/lib/freshEntities";
import { buildDayItems } from "@/lib/calendarItems";
import { iso, addDays, clock } from "@/lib/events";
import { isScheduled } from "@/lib/routines";
import { doseText } from "@/lib/health";

export const isNativeApp = () => { try { return Capacitor.isNativePlatform(); } catch { return false; } };

const KEY = "guia-notify";
export const DEFAULTS = { summary: true, summary_time: "08:00", events: true, tasks: true, routines: true, bills: true, upkeep: true, social: true, quiet: true, quiet_from: "22:00", quiet_to: "07:00" };
export function getPrefs() { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { return { ...DEFAULTS }; } }
export function setPrefs(p) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* ignore */ } }

export async function permission() {
  if (!isNativeApp()) return "unsupported";
  try { return (await LocalNotifications.checkPermissions()).display; } catch { return "unsupported"; }
}
export async function askPermission() {
  try { return (await LocalNotifications.requestPermissions()).display; } catch { return "denied"; }
}

const at = (day, hhmm) => { const [h, m] = String(hhmm || "09:00").split(":").map(Number); const d = new Date(`${day}T00:00:00`); d.setHours(h || 0, m || 0, 0, 0); return d; };
const mins = (hhmm) => { const [h, m] = String(hhmm).split(":").map(Number); return (h || 0) * 60 + (m || 0); };
// Move anything that lands in quiet hours to the end of them.
function outOfQuiet(d, p) {
  if (!p.quiet) return d;
  const t = d.getHours() * 60 + d.getMinutes(), a = mins(p.quiet_from), b = mins(p.quiet_to);
  const inQuiet = a > b ? t >= a || t < b : t >= a && t < b;
  if (!inQuiet) return d;
  const x = new Date(d); x.setHours(Math.floor(b / 60), b % 60, 0, 0);
  if (a > b && t >= a) x.setDate(x.getDate() + 1);
  return x;
}
const idOf = (s) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h) % 2000000000 || 1; };

let running = null;
// Work out the alerts for the next 14 days and hand them to the phone.
export function rescheduleAll() {
  if (!isNativeApp()) return Promise.resolve(0);
  if (running) return running;
  running = (async () => {
    try {
      if ((await permission()) !== "granted") return 0;
      const p = getPrefs();
      const [events, tasks, goals, fin, trips, posts, routines, upkeep] = await Promise.all([
        ent.CalEvent.list("date").catch(() => []), ent.Task.list("-due_date", 300).catch(() => []), ent.Goal.list().catch(() => []),
        ent.FinanceItem.list().catch(() => []), ent.Trip.list("-start_date").catch(() => []), ent.Post.list("-created_date").catch(() => []),
        ent.Routine.list().catch(() => []), ent.Upkeep.list().catch(() => []),
      ]);
      const now = new Date();
      const days = Array.from({ length: 14 }, (_, i) => addDays(new Date(now.getFullYear(), now.getMonth(), now.getDate()), i));
      const items = buildDayItems({ events, tasks, goals, fin, trips, posts }, days);
      const out = [];
      const add = (key, when, title, body, url) => {
        const w = outOfQuiet(when, p);
        if (w > now) out.push({ id: idOf(key), title, body, schedule: { at: w, allowWhileIdle: true }, extra: { url } });
      };
      for (const d of days) {
        const k = iso(d);
        const today = items.filter((x) => x.date === k);
        const ups = upkeep.filter((u) => u.next_due === k || (k === iso(now) && u.next_due < k));
        // One alert in the morning with what's on.
        if (p.summary) {
          const parts = [];
          const t = today.filter((x) => x.kind === "task" || x.kind === "step").length;
          if (t) parts.push(`${t} ${t === 1 ? "task" : "tasks"}`);
          today.filter((x) => x.kind === "bill").forEach((b) => parts.push(`${b.title} due`));
          const ev = today.filter((x) => x.kind === "event" && x.time).sort((a, b) => String(a.time).localeCompare(String(b.time)))[0];
          if (ups.length) parts.push(ups.length === 1 ? `${ups[0].name} due` : `${ups.length} upkeep due`);
          today.filter((x) => x.kind === "birthday").forEach((b) => parts.push(b.title));
          if (parts.length || ev) add(`sum-${k}`, at(k, p.summary_time), "Your day", `${parts.join(" · ")}${ev ? `${parts.length ? ". " : ""}First up: ${ev.title} at ${clock(ev.time)}.` : ""}`, "/");
        }
        for (const x of today) {
          if (x.kind === "event" && p.events) {
            if (x.time) add(`ev-${x.key}`, new Date(at(k, x.time) - 30 * 60000), x.title, `In 30 minutes${x.ev?.location ? ` · ${x.ev.location}` : ""}`, "/calendar");
          } else if ((x.kind === "task" || x.kind === "step") && p.tasks) {
            if (x.time) add(`t-${x.key}`, new Date(at(k, x.time) - 15 * 60000), x.title, `Due at ${clock(x.time)}`, "/goals?view=tasks");
            else if (!p.summary) add(`t-${x.key}`, at(k, "09:00"), "Due today", x.title, "/goals?view=tasks");
          } else if (x.kind === "bill" && p.bills) {
            if (!p.summary) add(`b-${x.key}`, at(k, "09:00"), "Bill due today", `${x.title}${x.sub ? ` · ${String(x.sub).replace(/^Bill · /, "")}` : ""}`, "/finance");
            add(`b1-${x.key}`, at(iso(addDays(d, -1)), "18:00"), "Bill due tomorrow", `${x.title}${x.sub ? ` · ${String(x.sub).replace(/^Bill · /, "")}` : ""}`, "/finance");
          } else if (["birthday", "plan", "post", "shoot"].includes(x.kind) && p.social && x.time) {
            add(`s-${x.key}`, new Date(at(k, x.time) - 30 * 60000), x.title, `In 30 minutes`, "/calendar");
          }
        }
        if (p.upkeep && !p.summary) ups.forEach((u) => add(`up-${u.id}-${k}`, at(k, "09:00"), "Home upkeep", `${u.name} is due`, "/goals?view=routines"));
        // Routines at their reminder time (as-needed ones never remind).
        if (p.routines) for (const r of routines) {
          if (!r.remind_at || r.as_needed || !isScheduled(r, d)) continue;
          const dose = r.med?.dose ? ` · ${doseText(r.med.dose, r.med.dose_unit)}` : "";
          add(`r-${r.id}-${k}`, at(k, r.remind_at), r.name, `${clock(r.remind_at)}${dose}`, "/goals?view=routines");
        }
      }
      out.sort((a, b) => a.schedule.at - b.schedule.at);
      const pending = await LocalNotifications.getPending().catch(() => ({ notifications: [] }));
      if (pending.notifications?.length) await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) }).catch(() => {});
      const list = out.slice(0, 60); // iPhone keeps at most 64 waiting
      if (list.length) await LocalNotifications.schedule({ notifications: list });
      return list.length;
    } catch { return 0; } finally { setTimeout(() => { running = null; }, 0); }
  })();
  return running;
}

// Tapping an alert opens the right screen.
let wired = false;
export function wireNotificationTaps() {
  if (!isNativeApp() || wired) return;
  wired = true;
  LocalNotifications.addListener("localNotificationActionPerformed", (a) => {
    const url = a?.notification?.extra?.url;
    if (url && url !== window.location.pathname + window.location.search) window.location.assign(url);
  }).catch(() => {});
  rescheduleAll();
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") rescheduleAll(); });
}

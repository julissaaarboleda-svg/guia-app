// Every morning: a phone notification for plans happening tomorrow, to the
// person who made the plan and everyone who hasn't said they can't make it.
// Runs at 8 AM Central (14:00 UTC; 7 AM during daylight time).
import { getStore } from "@netlify/blobs";
import push from "../lib/push.cjs";
import { remindersFor } from "../../src/lib/cycles.js";

const chicagoDay = (offsetDays = 0) => {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
};

export default async () => {
  const store = getStore("guia-social");
  const tomorrow = chicagoDay(1);
  const { blobs } = await store.list({ prefix: "plans/" });
  let sent = 0;
  for (const b of blobs) {
    const plan = await store.get(b.key, { type: "json" });
    if (!plan || plan.date !== tomorrow || plan.reminded === tomorrow) continue;
    const going = plan.guests.filter((g) => g.status !== "out");
    const names = (list) => list.map((g) => g.first || g.name).join(" and ");
    const people = [{ id: plan.owner.id, others: going }, ...going.map((g) => ({ id: g.id, others: [plan.owner, ...going.filter((x) => x.id !== g.id)] }))];
    for (const p of people) {
      const idx = await store.get(`planidx/${p.id}/${plan.id}`, { type: "json" });
      if (!idx || idx.closed) continue;
      sent += await push.sendPush(store, p.id, "reminders", {
        title: "Tomorrow",
        body: `${plan.title || plan.place.name}${plan.time ? ` at ${plan.time}` : ""}${p.others.length ? ` with ${names(p.others)}` : ""}.`,
        url: "/places?places=plans", tag: `plan-${plan.id}`,
      });
    }
    await store.setJSON(b.key, { ...plan, reminded: tomorrow });
  }
  console.log(`plan reminders for ${tomorrow}: ${sent} sent`);

  // To-dos on plans that are due today: to whoever it's assigned to
  // (or the host, when it's for anyone).
  const todayKey = chicagoDay(0);
  let tsent = 0;
  for (const b of blobs) {
    const plan = await store.get(b.key, { type: "json" });
    const todos = plan?.extras?.todos || [];
    let changed = false;
    for (const t of todos) {
      if (t.done || t.due !== todayKey || t.reminded === todayKey) continue;
      const to = t.assignee && !String(t.assignee).startsWith("o:") ? t.assignee : plan.owner.id;
      tsent += await push.sendPush(store, to, "reminders", { title: `Due today: ${t.text}`, body: `For ${plan.title || plan.place.name}.`, url: "/goals", tag: `todo-${t.id}` });
      t.reminded = todayKey; changed = true;
    }
    if (changed) await store.setJSON(b.key, plan);
  }
  console.log(`plan to-do reminders: ${tsent} sent`);

  // Birthdays in people's calendars: the day of, and a week before.
  const today = chicagoDay(0), weekOut = chicagoDay(7);
  const data = getStore("guia-data");
  const { blobs: all } = await data.list({ prefix: "" });
  let bsent = 0;
  for (const b of all.filter((x) => x.key.includes("/CalEvent/"))) {
    const e = await data.get(b.key, { type: "json" });
    if (!e || e.kind !== "birthday" || !e.date) continue;
    const md = String(e.date).slice(5);
    const uid = b.key.split("/")[0];
    const remind = e.remind_set ? (e.remind || "day") : "day"; // day of, unless they chose otherwise
    const name = String(e.title || "Someone");
    const pos = /s$/i.test(name) ? `${name}’` : `${name}’s`;
    if (md === today.slice(5) && remind !== "week") {
      const age = e.born_year ? Number(today.slice(0, 4)) - Number(e.born_year) : 0;
      bsent += await push.sendPush(store, uid, "reminders", { title: `🎉 ${pos} birthday`, body: age > 0 ? `${name.split(" ")[0]} turns ${age} today.` : "Send them some love today.", url: `/calendar?date=${today}`, tag: `bday-${e.id}-${today}` });
    } else if (md === weekOut.slice(5) && remind !== "day") {
      bsent += await push.sendPush(store, uid, "reminders", { title: "🎂 Birthday next week", body: `${pos} birthday is a week from today.`, url: `/calendar?date=${weekOut}`, tag: `bday-${e.id}-${weekOut}` });
    }
  }
  console.log(`birthday reminders: ${bsent} sent`);

  // Social posts: a morning heads-up on the day you post, and on shoot days.
  const clock = (t) => { if (!t) return ""; const [h, m] = String(t).split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m || 0).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
  let psent = 0;
  for (const b of all.filter((x) => x.key.includes("/Post/"))) {
    const p = await data.get(b.key, { type: "json" });
    if (!p) continue;
    const uid = b.key.split("/")[0];
    const title = String(p.title || "Your post");
    if (String(p.date || "").slice(0, 10) === today && p.status !== "posted") {
      psent += await push.sendPush(store, uid, "reminders", { title: "📸 Posting today", body: `${title}${p.time ? ` at ${clock(p.time)}` : ""}.`, url: "/calendar?posts=1", tag: `post-${p.id}-${today}` });
    }
    if (String(p.shoot_date || "").slice(0, 10) === today) {
      const where = p.shoot_place_name || String(p.shoot_location || "").split(",")[0];
      psent += await push.sendPush(store, uid, "reminders", { title: "🎬 Shoot today", body: `${title}${p.shoot_time ? ` at ${clock(p.shoot_time)}` : ""}${where ? `, ${where}` : ""}.`, url: "/calendar?posts=1", tag: `shoot-${p.id}-${today}` });
    }
  }
  console.log(`post reminders: ${psent} sent`);

  // Cycles in Health: a heads-up before the next expected start (and the
  // fertile window, if they turned that on). The text stays general on purpose:
  // it shows on a lock screen.
  let csent = 0;
  for (const b of all.filter((x) => x.key.includes("/Cycle/"))) {
    const c = await data.get(b.key, { type: "json" });
    if (!c) continue;
    const uid = b.key.split("/")[0];
    for (const r of remindersFor(c, today)) {
      csent += await push.sendPush(store, uid, "reminders", { title: r.title, body: r.body, url: "/notes?view=health", tag: r.tag });
    }
  }
  console.log(`cycle reminders: ${csent} sent`);
};

export const config = { schedule: "0 14 * * *" };

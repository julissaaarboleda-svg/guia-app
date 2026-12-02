// Every morning: a phone notification for plans happening tomorrow, to the
// person who made the plan and everyone who hasn't said they can't make it.
// Runs at 8 AM Central (14:00 UTC; 7 AM during daylight time).
import { getStore } from "@netlify/blobs";
import push from "../lib/push.cjs";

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
        body: `${plan.place.name}${plan.time ? ` at ${plan.time}` : ""}${p.others.length ? ` with ${names(p.others)}` : ""}.`,
        url: "/notes?places=plans", tag: `plan-${plan.id}`,
      });
    }
    await store.setJSON(b.key, { ...plan, reminded: tomorrow });
  }
  console.log(`plan reminders for ${tomorrow}: ${sent} sent`);
};

export const config = { schedule: "0 14 * * *" };

import { iso, clock, occurrences, turning, possessive } from "@/lib/events";

export const KIND_COLOR = { birthday: "#A77C81", event: "#A7773F", task: "#C9BBA8", step: "#C9BBA8", bill: "#A77C81", plan: "#7D8A53", trip: "#6F7D8C", post: "#B98A92", shoot: "#8D9670" };

// Everything dated in a run of days: events (with repeats), tasks, goal steps,
// bills, trips and plans with friends. Sorted by date and time.
export function buildDayItems({ events = [], tasks = [], goals = [], fin = [], trips = [], plans = [], posts = [], meId }, days) {
  const from = iso(days[0]), to = iso(days[days.length - 1]);
  const out = [];
  for (const e of events) if (e.kind === "birthday") for (const d of occurrences(e, from, to)) {
    const age = turning(e, d);
    out.push({ key: `bd-${e.id}-${d}`, kind: "birthday", date: d, title: `${possessive(e.title)} birthday`, name: e.title, sub: age && age > 0 ? `Turns ${age}` : "Birthday", ev: e });
  }
  // An event with guests is also a plan: one item, with the plan's guest list.
  const planOf = (e) => (e.plan_id ? plans.find((p) => p.id === e.plan_id) : null);
  const linked = new Set(events.map((e) => e.plan_id).filter(Boolean));
  for (const e of events) if (e.kind !== "birthday") for (const d of occurrences(e, from, to)) {
    const plan = planOf(e);
    out.push({ key: `ev-${e.id}-${d}`, kind: plan ? "plan" : "event", date: d, time: e.time, end_time: e.end_time, title: e.title, sub: [e.time ? clock(e.time) : "All day", e.place_name || e.location, plan ? "" : e.visibility === "private" ? "just you" : e.visibility === "busy" ? "family sees Busy" : ""].filter(Boolean).join(" · "), ev: e, plan });
  }
  for (const t of tasks) if (!t.completed && t.due_date) { const d = String(t.due_date).slice(0, 10); if (d >= from && d <= to) out.push({ key: `t-${t.id}`, kind: "task", date: d, time: t.due_time || "", title: t.title, sub: t.due_time ? `${clock(t.due_time)} · Task` : "Task", to: `/goals?task=${t.id}`, ref: { kind: "task", refId: t.id } }); }
  for (const g of goals) (g.sub_tasks || []).forEach((st, i) => { if (!st.completed && st.due_date) { const d = String(st.due_date).slice(0, 10); if (d >= from && d <= to) out.push({ key: `s-${g.id}-${i}`, kind: "step", date: d, title: st.text, sub: g.title, to: `/goals?goal=${g.id}`, ref: { kind: "goal", refId: g.id, subIndex: i } }); } });
  for (const b of fin) if (b.type === "bill" && !b.paid && b.due_date) { const d = String(b.due_date).slice(0, 10); if (d >= from && d <= to) out.push({ key: `b-${b.id}`, kind: "bill", date: d, title: b.name, sub: Number(b.amount) ? `Bill · $${Number(b.amount).toLocaleString()}` : "Bill", to: "/finance", ref: { kind: "bill", refId: b.id } }); }
  // Pay later payments (Four, Klarna and the like), one per payment date.
  for (const l of fin) if (l.type === "loan" && l.subtype === "pay_later" && Array.isArray(l.schedule)) {
    const n = l.schedule.length;
    [...l.schedule].sort((x, y) => String(x.date).localeCompare(String(y.date))).forEach((p, i) => {
      const d = String(p.date || "").slice(0, 10);
      if (!p.paid && d >= from && d <= to) out.push({ key: `pl-${l.id}-${p.id}`, kind: "bill", date: d, title: l.name, sub: `${l.provider || "Pay later"} ${i + 1} of ${n} · $${Number(p.amount || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`, to: "/finance?tab=payments" });
    });
  }
  for (const t of trips) if (t.start_date) {
    const a = String(t.start_date).slice(0, 10), z = String(t.end_date || t.start_date).slice(0, 10);
    for (const d of days.map(iso)) if (d >= a && d <= z) out.push({ key: `tr-${t.id}-${d}`, kind: "trip", date: d, title: d === a ? `Trip: ${t.title}` : d === z ? `Back from ${t.title}` : t.title, sub: "Trip", to: `/travel?openTrip=${t.id}` });
  }
  for (const p of plans) if (p.date && !p.closed && !linked.has(p.id) && p.date >= from && p.date <= to) {
    const st = p.mine ? "in" : (p.guests || []).find((g) => g.id === meId)?.status;
    if (st !== "out") out.push({ key: `p-${p.id}`, kind: "plan", date: p.date, time: p.time || "", title: `${p.kind === "party" ? "🎉 " : ""}${p.title || p.place?.name || "Plan"}`, sub: [p.time ? clock(p.time) : "", p.kind === "party" ? (p.mine ? "Your party" : `${p.owner?.first || "A friend"}'s party`) : p.mine ? "Your plan" : `${p.owner?.first || "A friend"}'s plan`].filter(Boolean).join(" · "), to: "/places?places=plans", plan: p });
  }
  // Social posts and the days you film them.
  for (const p of posts) {
    const d = String(p.date || "").slice(0, 10), sd = String(p.shoot_date || "").slice(0, 10);
    if (d && d >= from && d <= to) out.push({ key: `po-${p.id}`, kind: "post", date: d, time: p.time || "", title: p.title, sub: ["Post", p.time ? clock(p.time) : "", p.status === "posted" ? "posted" : p.status === "drafted" ? "drafted" : "idea"].filter(Boolean).join(" · "), post: p });
    if (sd && sd >= from && sd <= to) out.push({ key: `sh-${p.id}`, kind: "shoot", date: sd, time: p.shoot_time || "", title: `Shoot: ${p.title}`, sub: [p.shoot_time ? clock(p.shoot_time) : "", p.shoot_place_name || p.shoot_location].filter(Boolean).join(" · ") || "Shoot", post: p });
  }
  // All-day events first, then by time; to-dos with no time ("anytime") go last.
  const key = (x) => x.date + (x.time || (["task", "step", "bill"].includes(x.kind) ? "~" : ""));
  return out.sort((x, y) => (key(x) < key(y) ? -1 : key(x) > key(y) ? 1 : 0));
}

// Shared costs on a plan: each person's share and the fewest payments to even out.
// People are user ids, or "o:<id>" for someone not on Guía.

export function planPeople(plan, inOnly = false) {
  if (!plan) return [];
  const out = [{ id: plan.owner?.id, name: plan.owner?.first || plan.owner?.name || "Host", person: plan.owner }];
  const ok = (st) => (inOnly ? st === "in" : st !== "out");
  for (const g of plan.guests || []) if (ok(g.status)) out.push({ id: g.id, name: g.first || g.name, person: g });
  for (const o of plan.outside || []) if (typeof o !== "string" && ok(o.status)) out.push({ id: `o:${o.id}`, name: o.name, outside: true });
  return out.filter((p) => p.id);
}

const r2 = (n) => Math.round(n * 100) / 100;

export function settleUp(plan) {
  const x = plan?.extras || {};
  // Split between the people who are in (the host always is).
  const ids = planPeople(plan, true).map((p) => p.id);
  const bal = Object.fromEntries(ids.map((id) => [id, 0]));
  let total = 0;
  for (const c of x.costs || []) {
    const among = (c.share === "all" || !Array.isArray(c.share) ? ids : c.share.filter((y) => ids.includes(y)));
    if (!among.length) continue;
    total += c.amount;
    const each = c.amount / among.length;
    for (const id of among) bal[id] = (bal[id] || 0) - each;
    bal[c.paid_by] = (bal[c.paid_by] || 0) + c.amount;
  }
  // Greedy: biggest debtor pays biggest creditor, until everyone's even.
  const debt = Object.entries(bal).filter(([, v]) => v < -0.005).map(([id, v]) => ({ id, v: -v })).sort((a, b) => b.v - a.v);
  const cred = Object.entries(bal).filter(([, v]) => v > 0.005).map(([id, v]) => ({ id, v })).sort((a, b) => b.v - a.v);
  const moves = [];
  let i = 0, j = 0;
  while (i < debt.length && j < cred.length) {
    const amt = Math.min(debt[i].v, cred[j].v);
    if (amt > 0.005) moves.push({ from: debt[i].id, to: cred[j].id, amount: r2(amt), settled: !!(x.settled || {})[`${debt[i].id}>${cred[j].id}`] });
    debt[i].v -= amt; cred[j].v -= amt;
    if (debt[i].v < 0.005) i++;
    if (cred[j].v < 0.005) j++;
  }
  const n = ids.length || 1;
  const allEven = (x.costs || []).every((c) => c.share === "all");
  return { total: r2(total), each: allEven ? r2(total / n) : null, moves };
}

export const money = (n) => `$${Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

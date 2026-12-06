import { aisleOf } from "@/lib/aisles";

// "Usuals": what a list's owner keeps buying. Counted each time checked items are cleared.
// Stored on the list as list_usuals: { key: { text, n, last, aisle? } }.
export const usualKey = (t) => String(t || "").split(",")[0].replace(/\(.*?\)/g, "").trim().toLowerCase();
const shortText = (t) => { const s = String(t || "").split(",")[0].replace(/\(.*?\)/g, "").trim(); return s.charAt(0).toUpperCase() + s.slice(1); };

export function recordUsuals(usuals, cleared) {
  const out = { ...(usuals || {}) };
  const today = new Date().toISOString().slice(0, 10);
  for (const it of cleared) {
    const k = usualKey(it.text); if (!k || k.length > 60) continue;
    const prev = out[k];
    out[k] = { text: prev?.text || shortText(it.text), n: (prev?.n || 0) + 1, last: today, aisle: it.aisle || prev?.aisle || undefined };
  }
  // Keep it small: the 80 most frequent.
  const keys = Object.keys(out);
  if (keys.length > 80) keys.sort((a, b) => out[a].n - out[b].n || String(out[a].last).localeCompare(String(out[b].last))).slice(0, keys.length - 80).forEach((k) => delete out[k]);
  return out;
}

// Bought at least twice and not already on the list, most frequent first.
export function topUsuals(usuals, currentItems = [], min = 2) {
  const have = new Set(currentItems.filter((i) => !i.checked).map((i) => usualKey(i.text)));
  return Object.entries(usuals || {})
    .filter(([k, u]) => u.n >= min && !have.has(k))
    .sort(([, a], [, b]) => b.n - a.n || String(b.last).localeCompare(String(a.last)))
    .map(([, u]) => ({ text: u.text, n: u.n, aisle: u.aisle || aisleOf(u.text) }));
}

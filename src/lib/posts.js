// Social media posts: one Post record is both an idea (no date yet) and a
// scheduled post (has a date). Shown in Calendar → Posts and Notes → Post ideas.

export const PLATFORMS = [
  ["instagram", "Instagram"], ["tiktok", "TikTok"], ["youtube", "YouTube"], ["pinterest", "Pinterest"],
  ["facebook", "Facebook"], ["threads", "Threads"], ["x", "X"], ["linkedin", "LinkedIn"], ["other", "Other"],
];
export const platformName = (id) => (PLATFORMS.find(([p]) => p === id) || [id, id])[1];

export const STATUS = {
  idea: { label: "Idea", bg: "#EFE9DF", fg: "#6F6760", dot: "#D9C3C6" },
  drafted: { label: "Drafted", bg: "#F3E9DC", fg: "#8A5F27", dot: "#A77C81" },
  posted: { label: "Posted", bg: "#E8EBDD", fg: "#566033", dot: "#7D8A53" },
};
export const statusOf = (p) => (STATUS[p?.status] ? p.status : "idea");

export const isUrl = (s) => /^https?:\/\/\S+\.\S+/i.test(String(s || "").trim());
export const dayKey = (d) => String(d || "").slice(0, 10);

// "#chrome nails" → "chromenails"; "@Salon.Name" → "salon.name"
export const cleanTag = (s) => String(s || "").trim().replace(/^#+/, "").replace(/\s+/g, "");
export const cleanHandle = (s) => String(s || "").trim().replace(/^@+/, "").replace(/\s+/g, "");

// Caption with hashtags and tagged accounts at the end, ready to paste.
export function postText(p) {
  const tags = (p.hashtags || []).map((t) => `#${t}`).join(" ");
  const who = (p.tagged || []).map((t) => `@${t}`).join(" ");
  return [String(p.caption || "").trim(), [tags, who].filter(Boolean).join(" ")].filter(Boolean).join("\n\n");
}

export const fmtDate = (d, opts = { weekday: "short", month: "short", day: "numeric" }) =>
  d ? new Date(`${dayKey(d)}T12:00:00`).toLocaleDateString("en-US", opts) : "";
export const fmtTime = (t) => {
  if (!t) return "";
  const [h, m] = String(t).split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m || 0).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};

// The hashtags you've used before, most used first.
export function usedTags(posts, key = "hashtags") {
  const n = {};
  for (const p of posts || []) for (const t of p[key] || []) n[t] = (n[t] || 0) + 1;
  return Object.keys(n).sort((a, b) => n[b] - n[a]);
}

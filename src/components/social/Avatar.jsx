import { initials, colorFor } from "@/lib/social";

export default function Avatar({ person, size = 36, ring = "" }) {
  const s = { width: size, height: size, fontSize: Math.round(size * 0.36) };
  if (person?.avatar_url) return <img src={person.avatar_url} alt="" style={s} className={`rounded-full object-cover flex-shrink-0 ${ring}`} />;
  return <span style={{ ...s, background: colorFor(person?.id) }} className={`rounded-full flex-shrink-0 flex items-center justify-center text-white font-medium ${ring}`}>{initials(person?.name)}</span>;
}

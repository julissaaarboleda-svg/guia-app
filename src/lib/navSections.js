import { Target, FileText, Briefcase, CreditCard, Plane, FolderOpen, CalendarDays } from "lucide-react";

// Menu sections. Career and Business now live together under "Work".
export const SECTION_META = {
  goals:    { label: "Plan",     Icon: Target,     path: "/goals", also: ["/places"] },
  notes:    { label: "Notes",    Icon: FileText,   path: "/notes" },
  work:     { label: "Work",     Icon: Briefcase,  path: "/work", also: ["/career", "/business"] },
  finance:  { label: "Finance",  Icon: CreditCard, path: "/finance" },
  travel:   { label: "Journeys", Icon: Plane,      path: "/travel" },
  projects: { label: "Projects", Icon: FolderOpen, path: "/projects" },
  calendar: { label: "Calendar", Icon: CalendarDays, path: "/calendar" },
};
export const DEFAULT_SECTION_ORDER = ["goals", "notes", "work", "finance", "travel", "projects"];

// Older saved settings list "career" and "business" separately: fold them into "work" where the first one sat.
export function normalizeSections(list) {
  if (!Array.isArray(list)) return list;
  const out = [];
  list.forEach((id) => {
    const v = id === "career" || id === "business" ? "work" : id;
    if (!out.includes(v)) out.push(v);
  });
  return out;
}
export function normalizeOrder(list) {
  const out = normalizeSections(list && list.length ? list : DEFAULT_SECTION_ORDER);
  DEFAULT_SECTION_ORDER.forEach((id) => { if (!out.includes(id)) out.push(id); });
  // Calendar is optional (off unless turned on). Put it first so turning it on
  // brings it into the bottom bar.
  if (!out.includes("calendar")) out.unshift("calendar");
  return out;
}
export const isSectionActive = (meta, pathname) => pathname === meta.path || (meta.also || []).includes(pathname);

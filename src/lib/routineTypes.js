// Routines are grouped by what they're for. A routine can set r.type; otherwise it's guessed.
import { Pill, Tablets, SprayCan, Syringe, Droplet, Droplets, Candy, Dumbbell, GlassWater, Sparkles, Sun, BookOpen, Languages, UtensilsCrossed, Moon, Flower2, Leaf, Sprout, Circle, Footprints, Bath, Bed, Coffee, PenLine, Brain, Bike } from "lucide-react";

export const TYPES = [
  { key: "supplements", label: "Supplements & meds", icon: Pill, bg: "#F3E8D6", fg: "#8A5F27" },
  { key: "wellness", label: "Wellness", icon: Leaf, bg: "#EEF0E4", fg: "#566033" },
  { key: "growth", label: "Growth", icon: Sprout, bg: "#E7EBF0", fg: "#41627A" },
  { key: "other", label: "Other", icon: Circle, bg: "#EFE8DC", fg: "#6B625B" },
];
export const typeMeta = (k) => TYPES.find((t) => t.key === k) || TYPES[1];

const SUPP = /vitamin|supplement|synbiotic|probiotic|prebiotic|medic|meds\b|pill|capsule|tablet|inhaler|collagen|magnesium|omega|fish oil|iron\b|zinc|creatine|melatonin|hyacera|perimenopause|menopause|biotin|multivit|dose/i;
const GROW = /read|book|study|studies|learn|language|spanish|english|french|italian|portuguese|course|class|practice|piano|guitar|journal|writ|duolingo|podcast|lesson/i;

export function typeOf(r) {
  if (r?.type && TYPES.some((t) => t.key === r.type)) return r.type;
  if (r?.med) return "supplements";
  const n = String(r?.name || "");
  if (SUPP.test(n)) return "supplements";
  if (GROW.test(n)) return "growth";
  return "wellness";
}

// An icon for each routine: from its medication form, then its name, then its type.
const FORM_ICONS = { pill: Tablets, capsule: Pill, inhaler: SprayCan, injection: Syringe, liquid: Droplet, drops: Droplets, spray: SprayCan, gummy: Candy, powder: Coffee };
const NAME_ICONS = [
  [/workout|gym|exercise|train|lift|strength|pilates|stretch/i, Dumbbell], [/yoga|meditat|breath|pray|gratitude/i, Flower2],
  [/walk|run|steps|hike/i, Footprints], [/bike|cycl|spin/i, Bike], [/water|drink|hydrat/i, GlassWater],
  [/meal|eat|breakfast|lunch|dinner|food|fast/i, UtensilsCrossed], [/language|spanish|english|french|italian|portuguese|duolingo/i, Languages],
  [/read|book/i, BookOpen], [/journal|writ/i, PenLine], [/study|learn|course|class/i, Brain],
  [/skin|face|serum|exfoliat|hair|beauty|self.?care|mask/i, Sparkles], [/bath|shower/i, Bath], [/sleep|bed|wind.?down/i, Bed],
  [/inhaler/i, SprayCan], [/vitamin|supplement|synbiotic|probiotic|capsule|pill|meds?/i, Pill],
  [/^morning\b/i, Sun], [/^evening\b|night/i, Moon],
];
export function iconFor(r) {
  if (r?.med?.form && FORM_ICONS[r.med.form]) return FORM_ICONS[r.med.form];
  const hit = NAME_ICONS.find(([re]) => re.test(r?.name || ""));
  return hit ? hit[1] : typeMeta(typeOf(r)).icon;
}

// Within a type: what's left first, in the order of the day; finished ones sink to the bottom.
const SLOT_ORDER = { morning: 0, anytime: 1, evening: 2 };
export const byDayOrder = (a, b) => (SLOT_ORDER[a.slot] ?? 1) - (SLOT_ORDER[b.slot] ?? 1)
  || String(a.remind_at || "99").localeCompare(String(b.remind_at || "99")) || String(a.name).localeCompare(String(b.name));

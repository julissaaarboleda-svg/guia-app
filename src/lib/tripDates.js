import { parseISO, differenceInCalendarDays, format } from "date-fns";

// The trip really starts on its first planned day — e.g. a flight out the
// day before the trip's own start date — so the countdown and dates match
// what's in the itinerary.
export function tripRange(trip) {
  const days = (trip.itinerary || [])
    .filter((d) => d.date && ((d.activities || []).length || d.title))
    .map((d) => d.date)
    .sort();
  let start = trip.start_date || days[0] || "";
  let end = trip.end_date || days[days.length - 1] || "";
  if (days[0] && (!start || days[0] < start)) start = days[0];
  if (days.length && (!end || days[days.length - 1] > end)) end = days[days.length - 1];
  return { start, end };
}

export function tripCountdown(trip, now = new Date()) {
  const { start, end } = tripRange(trip);
  if (!start) return null;
  const s = parseISO(start);
  const toGo = differenceInCalendarDays(s, now);
  if (toGo > 1) return { big: String(toGo), small: "days to go" };
  if (toGo === 1) return { big: "1", small: "day to go" };
  if (toGo === 0) return { big: "Today", small: "you leave" };
  if (end) {
    const e = parseISO(end);
    const total = differenceInCalendarDays(e, s) + 1;
    const day = differenceInCalendarDays(now, s) + 1;
    if (day <= total) return { big: `Day ${day}`, small: `of ${total}` };
  }
  return null;
}

export function tripRangeLabel(trip) {
  const { start, end } = tripRange(trip);
  if (!start) return "";
  const s = parseISO(start);
  if (!end || end === start) return format(s, "MMM d");
  const e = parseISO(end);
  return s.getMonth() === e.getMonth() ? `${format(s, "MMM d")} – ${format(e, "d")}` : `${format(s, "MMM d")} – ${format(e, "MMM d")}`;
}

export function tripLength(trip) {
  const { start, end } = tripRange(trip);
  if (!start || !end) return (trip.itinerary || []).length || null;
  return differenceInCalendarDays(parseISO(end), parseISO(start)) + 1;
}

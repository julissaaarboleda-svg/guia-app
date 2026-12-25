import { useState, useEffect, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { ent } from "@/lib/freshEntities";
import { Edit2, Check, X, Plus, Trash, Calendar, MapPin, MoreVertical, Sun, FileUp, ChevronRight } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import ReactQuill from "react-quill";
import "react-quill/dist/quill.snow.css";
import { parseISO, format, addDays } from "date-fns";
import { flightInfo } from "./itinerary/flightInfo";
import { getActivityType } from "./itinerary/activityTypes";
import ActivityModal from "./ActivityModal";
import DateStrip from "./itinerary/DateStrip";
import TimelineCard from "./itinerary/TimelineCard";
import { layoverBetween } from "./itinerary/flightInfo";
import { getActivityType as typeOfAct } from "./itinerary/activityTypes";
import AddItemSheet from "./itinerary/AddItemSheet";
import { ADD_TYPES, ADD_TYPE_BY_KEY, formatTime } from "./itinerary/activityTypes";
import { toast } from "sonner";
import { savePlaceToMemories, categoryFromActivity } from "@/lib/memoryUtils";
import DateInput from "@/components/DateInput";

function deriveAlerts(day) {
  const acts = day?.activities || [];
  if (acts.length === 0) return [];
  const pills = [];
  const noTime = acts.filter((a) => !a.time).length;
  if (noTime > 0) pills.push({ label: `${noTime} unscheduled`, tone: "amber" });
  const timed = acts
    .filter((a) => a.time)
    .map((a) => ({ ...a, mins: parseInt(a.time.split(":")[0], 10) * 60 + parseInt(a.time.split(":")[1], 10) }))
    .sort((a, b) => a.mins - b.mins);
  for (let i = 1; i < timed.length; i++) {
    const gapMins = timed[i].mins - timed[i - 1].mins;
    if (gapMins >= 180) {
      const gapH = Math.round((gapMins / 60) * 2) / 2;
      pills.push({ label: `${gapH}h gap`, tone: "amber" });
      break;
    }
  }
  if (acts.some((a) => /flight|airport|airline/i.test(`${a.activity} ${a.location}`))) {
    pills.push({ label: "Travel day", tone: "neutral" });
  }
  pills.push({ label: `${acts.length} planned`, tone: "neutral" });
  return pills.slice(0, 3);
}

function dayCity(day, trip, cityOrder) {
  if (day?.city) return day.city;

  const cities = ((cityOrder && cityOrder.length ? cityOrder : trip.cities) || []).filter(Boolean);
  if (cities.length === 0) return trip.country || "";
  if (cities.length === 1) return cities[0];

  const hay = `${day?.title || ""} ${day?.description || ""} ${(day?.activities || [])
    .map((a) => `${a.activity || ""} ${a.location || ""} ${a.notes || ""}`)
    .join(" ")}`.toLowerCase();
  const matched = cities
    .map((c) => ({ c, idx: hay.indexOf(c.toLowerCase()) }))
    .filter((x) => x.idx >= 0)
    .sort((a, b) => a.idx - b.idx)[0];
  if (matched) return matched.c;

  return "";
}

// Finds today's date within the itinerary so the tab opens there instead of
// always defaulting to day 1 — coming back to check a trip already in
// progress means you almost always want "where am I now", not the start.
function todayIndex(itinerary, preferredDate) {
  // Local date (toISOString is UTC and flips to "tomorrow" in the evening).
  if (preferredDate) {
    const p = itinerary.findIndex((d) => d.date === preferredDate);
    if (p >= 0) return p;
  }
  const t = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const todayStr = `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
  const idx = itinerary.findIndex((d) => d.date === todayStr);
  return idx >= 0 ? idx : 0;
}

const PLAN_HINTS = { flight: "Getting there", hotel: "Where you'll sleep", restaurant: "A table booked", activity: "Tours, events, plans" };

export default function ItineraryTab({ trip, onUpdate, cityOrder, initialDate, initialAdd, onGoToTab }) {
  const [itinerary, setItinerary] = useState(trip.itinerary || []);
  const [activeIdx, setActiveIdx] = useState(() => todayIndex(trip.itinerary || [], initialDate));
  const [dayView, setDayView] = useState("schedule"); // "schedule" | "notes"
  const [privateNotes, setPrivateNotes] = useState("");
  const [activityModal, setActivityModal] = useState({ open: false, dayIndex: null, actIndex: null, activity: null });
  const [addItemOpen, setAddItemOpen] = useState(false);
  const [dayEdit, setDayEdit] = useState({ open: false, index: null, title: "", description: "", date: "", city: "" });
  const [importing, setImporting] = useState(false);
  const [confirmCities, setConfirmCities] = useState(null);

  const tripLocations = [...(trip.cities || []), trip.country].filter(Boolean);

  useEffect(() => { setItinerary(trip.itinerary || []); }, [trip.itinerary]);
  useEffect(() => { if (activeIdx > itinerary.length - 1) setActiveIdx(Math.max(0, itinerary.length - 1)); }, [itinerary.length, activeIdx]);

  // Personal per-day notes ("restaurant ideas, spending notes, personal
  // observations") are deliberately a separate field from day.description —
  // description is the always-visible day summary shown under the header
  // and edited through the day-edit form; this is a private scratchpad
  // tied to Schedule/My Notes toggle instead.
  useEffect(() => {
    setPrivateNotes(itinerary[activeIdx]?.private_notes || "");
  }, [activeIdx, itinerary]);

  const dayOptions = useMemo(
    () => itinerary.map((d) => ({ date: d.date || "", label: d.date ? format(parseISO(d.date), "EEE, MMM d") : `Day ${d.day}` })),
    [itinerary]
  );

  const persist = async (next) => {
    const saved = await ent.Trip.update(trip.id, { itinerary: next });
    onUpdate(saved);
    return saved;
  };

  useEffect(() => {
    if (itinerary.length > 0 || !trip.start_date || !trip.end_date) return;
    const start = parseISO(trip.start_date);
    const end = parseISO(trip.end_date);
    if (end < start) return;
    const days = [];
    let cursor = start;
    let dayNum = 1;
    while (cursor <= end && dayNum <= 60) {
      days.push({ day: dayNum, date: format(cursor, "yyyy-MM-dd"), title: "", description: "", activities: [] });
      cursor = addDays(cursor, 1);
      dayNum++;
    }
    if (days.length > 0) {
      setItinerary(days);
      persist(days);
    }
  }, [trip.id, trip.start_date, trip.end_date]);

  const addDay = () => {
    let defaultDate = "";
    const dated = (itinerary || []).map((d) => d.date).filter(Boolean).sort();
    if (dated.length > 0) {
      defaultDate = format(addDays(parseISO(dated[dated.length - 1]), 1), "yyyy-MM-dd");
    } else if (trip.start_date) {
      defaultDate = trip.start_date;
    }
    setDayEdit({ open: true, index: null, title: "", description: "", date: defaultDate, city: "" });
  };

  const deleteDay = async (index) => {
    if (!confirm("Delete this day?")) return;
    const next = itinerary.filter((_, i) => i !== index);
    setItinerary(next);
    setActiveIdx(Math.max(0, index - 1));
    persist(next);
  };

  const saveDayEdit = async () => {
    if (dayEdit.index === null) {
      const nextDay = (itinerary.length > 0 ? Math.max(...itinerary.map((d) => d.day)) : 0) + 1;
      const newDay = { day: nextDay, date: dayEdit.date || "", title: dayEdit.title, description: dayEdit.description, city: dayEdit.city || "", activities: [] };
      const next = [...itinerary, newDay].sort((a, b) => {
        if (a.date && b.date) return a.date.localeCompare(b.date);
        if (a.date) return -1;
        if (b.date) return 1;
        return (a.day || 0) - (b.day || 0);
      });
      next.forEach((d, i) => { d.day = i + 1; });
      const newIdx = next.indexOf(newDay);
      setItinerary(next);
      setActiveIdx(newIdx >= 0 ? newIdx : next.length - 1);
      setDayEdit({ open: false, index: null, title: "", description: "", date: "", city: "" });
      persist(next);
      return;
    }
    const next = [...itinerary];
    const editedDay = { ...next[dayEdit.index], title: dayEdit.title, description: dayEdit.description, date: dayEdit.date || next[dayEdit.index].date, city: dayEdit.city || "" };
    next[dayEdit.index] = editedDay;
    next.sort((a, b) => {
      if (a.date && b.date) return a.date.localeCompare(b.date);
      if (a.date) return -1;
      if (b.date) return 1;
      return (a.day || 0) - (b.day || 0);
    });
    next.forEach((d, i) => { d.day = i + 1; });
    setItinerary(next);
    setActiveIdx(next.indexOf(editedDay));
    setDayEdit({ open: false, index: null, title: "", description: "", date: "", city: "" });
    persist(next);
  };

  const saveActivity = async (activity) => {
    const { dayIndex, actIndex } = activityModal;
    const { _newStopCity, dayDate, _secondLeg, _removeLayover, ...cleanActivity } = activity;
    let next = [...itinerary];

    let targetDayIndex = dayIndex;
    const movingDay = dayDate && itinerary[dayIndex]?.date !== dayDate;
    if (movingDay) {
      const foundIdx = next.findIndex((d) => d.date === dayDate);
      if (foundIdx !== -1) {
        if (actIndex !== null) {
          next[dayIndex] = { ...next[dayIndex], activities: next[dayIndex].activities.filter((_, i) => i !== actIndex) };
        }
        targetDayIndex = foundIdx;
      }
    }

    const spilloverDate = cleanActivity.category === "flight"
      ? cleanActivity.arrival?.date
      : cleanActivity.category === "hotel"
        ? cleanActivity.checkOut?.date
        : null;
    const entryKey = cleanActivity.category === "flight"
      ? `flight-${cleanActivity.flightNumber || ""}-${cleanActivity.departure?.time || ""}-${targetDayIndex}`
      : cleanActivity.category === "hotel"
        ? `hotel-${cleanActivity.name || ""}-${cleanActivity.checkIn?.time || ""}-${targetDayIndex}`
        : null;

    if (entryKey) {
      next = next.map((d) => ({
        ...d,
        activities: (d.activities || []).filter((a) => a._companionKey !== entryKey),
      }));
    }

    if (!movingDay && actIndex !== null) {
      next[targetDayIndex].activities[actIndex] = cleanActivity;
    } else {
      next[targetDayIndex].activities = [...(next[targetDayIndex].activities || []), cleanActivity];
    }
    if (_secondLeg) {
      next[targetDayIndex].activities = [...next[targetDayIndex].activities, _secondLeg];
      // The separate "Layover in …" card isn't needed once the legs are split.
      if (_removeLayover) next[targetDayIndex].activities = next[targetDayIndex].activities.filter((a) => !(/^layover$/i.test(a.activity || "") && (a.name || "") === _removeLayover));
    }
    next[targetDayIndex].activities = [...next[targetDayIndex].activities].sort((a, b) => (a.time || "99").localeCompare(b.time || "99"));

    if (spilloverDate && entryKey) {
      const otherDayIdx = next.findIndex((d) => d.date === spilloverDate);
      if (otherDayIdx !== -1) {
        const isFlight = cleanActivity.category === "flight";
        const companion = {
          ...cleanActivity,
          time: isFlight ? cleanActivity.arrival.time : cleanActivity.checkOut.time,
          location: isFlight ? cleanActivity.arrival.city : cleanActivity.location,
          activity: isFlight ? `${cleanActivity.activity || "Flight"} (arrival)` : `${cleanActivity.activity || "Hotel stay"} (check-out)`,
          _companionKey: entryKey,
        };
        next[otherDayIdx].activities = [...(next[otherDayIdx].activities || []), companion]
          .sort((a, b) => (a.time || "99").localeCompare(b.time || "99"));
      }
    }

    setItinerary(next);
    if (movingDay) setActiveIdx(targetDayIndex);
    setActivityModal({ open: false, dayIndex: null, actIndex: null, activity: null });
    persist(next);
    if (movingDay) toast.success(`Moved to ${format(parseISO(dayDate), "EEE, MMM d")}`);
  };

  const removeActivity = async (dayIndex, actIndex) => {
    const deleted = itinerary[dayIndex]?.activities?.[actIndex];
    let next = [...itinerary];
    next[dayIndex].activities = next[dayIndex].activities.filter((_, i) => i !== actIndex);

    const key = deleted?._companionKey || (
      deleted?.category === "flight"
        ? `flight-${deleted.flightNumber || ""}-${deleted.departure?.time || ""}-${dayIndex}`
        : deleted?.category === "hotel"
          ? `hotel-${deleted.name || ""}-${deleted.checkIn?.time || ""}-${dayIndex}`
          : null
    );
    if (key) {
      next = next.map((d, i) => (
        i === dayIndex ? d : { ...d, activities: (d.activities || []).filter((a) => a._companionKey !== key) }
      ));
    }

    setItinerary(next);
    persist(next);
  };

  const saveActivityToMemories = async (dayIndex, actIndex) => {
    const a = itinerary[dayIndex]?.activities?.[actIndex];
    if (!a) return;
    const isFlight = /flight/i.test(a.activity || "");
    const routeCities = (a.location || "").split("→").map((s) => s.trim()).filter(Boolean);
    const destCity = routeCities[routeCities.length - 1] || a.location || "";
    const res = await savePlaceToMemories(trip, {
      name: isFlight ? (destCity || a.activity || "") : (a.name || a.activity || ""),
      category: categoryFromActivity(a),
      source: "itinerary",
      source_ref: a.link || "",
      city: isFlight ? (destCity || a.location || dayCity(itinerary[dayIndex], trip, cityOrder)) : (a.location || dayCity(itinerary[dayIndex], trip, cityOrder)),
      notes: a.notes || "",
    });
    if (res.added) { onUpdate(res.trip); toast.success("Saved to memories"); }
    else toast("Already in memories");
  };

  const pickAddType = (typeKey) => {
    setAddItemOpen(false);
    const t = ADD_TYPE_BY_KEY[typeKey];
    const preset = { activity: t.label, location: "", notes: "", time: "" };
    if (typeKey === "note") preset.activity = "";
    setActivityModal({ open: true, dayIndex: activeIdx, actIndex: null, activity: preset });
  };

  useEffect(() => {
    if (initialAdd && ADD_TYPE_BY_KEY[initialAdd] && (itinerary || []).length > 0) pickAddType(initialAdd);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleImport = async (file) => {
    setImporting(true);
    try {
      const res = await base44.integrations.Core.InvokeLLM({
        prompt: `Extract travel itinerary items from this document or booking email.

For FLIGHTS: return ONE activity PER FLIGHT LEG (segment). A trip with a connection (e.g. Miami → Panama City → Cartagena) is TWO activities, one for each plane you board; never a separate item for the layover itself. For each leg set activity to "Flight", name to the airline plus that leg's flight number (e.g. "Copa CM227"), location to "Departure city → Arrival city" using CITY names (never airport codes), time to that leg's departure time (HH:MM 24h local), date to that leg's departure date (yyyy-MM-dd), arrival_date (yyyy-MM-dd of that leg's arrival), arrival_time (HH:MM 24h local of that leg's arrival), arrival_city (CITY of that leg's arrival), departure_code and arrival_code (3-letter airport codes of that leg), departure_city, airline (e.g. "Copa"), flight_number (that leg, e.g. "CM227"), confirmation (the booking code, same on every leg), seat (that leg's seat if listed, e.g. "14C"), duration (that leg's flying time, e.g. "3h 05m", if stated), stops ("Nonstop" unless that single plane itself stops), and notes (anything else useful, e.g. baggage). Leave layover_* fields empty.

For other items (hotels, restaurants, tours, events, weddings, invitations, save-the-dates): return one item per booking or event. This includes decorative/graphic invitations (e.g. a wedding invite with the date, time, and venue laid out in stylized text over a graphic background) — extract the same fields from those as you would from a plain-text confirmation; the visual style doesn't change what counts as a real event. Set date (yyyy-MM-dd — for a hotel stay output separate check-in and check-out items using their respective dates; for an invitation use the event date; empty string if none), time (HH:MM 24h or empty — convert any stated local time, e.g. "16:00h" or "4pm", to 24h), activity (short label e.g. "Hotel check-in", "Hotel check-out", "Dinner reservation", "Wedding ceremony"), name (the venue, hotel, restaurant, or event name if stated — e.g. a venue name printed on an invitation — otherwise empty string), location (the CITY name e.g. "Rio de Janeiro" — never the hotel or venue name, never an airport code), address (full street address if listed, otherwise empty string), link (the venue/hotel/restaurant website URL if stated, otherwise empty string), notes (confirmation number and key booking details, or for an invitation, the couple's/host's names and any other printed details).

Only include real travel/booking/event items. Return as { activities: [...] }.`,
        files: [file],
        response_json_schema: { type: "object", properties: { activities: { type: "array", items: { type: "object", properties: { date: { type: "string" }, time: { type: "string" }, activity: { type: "string" }, name: { type: "string" }, location: { type: "string" }, address: { type: "string" }, link: { type: "string" },           notes: { type: "string" }, arrival_date: { type: "string" }, arrival_time: { type: "string" }, arrival_city: { type: "string" }, layover_city: { type: "string" }, layover_date: { type: "string" }, layover_duration: { type: "string" }, layover_arrival_time: { type: "string" }, layover_departure_time: { type: "string" }, departure_code: { type: "string" }, arrival_code: { type: "string" }, departure_city: { type: "string" }, airline: { type: "string" }, flight_number: { type: "string" }, confirmation: { type: "string" }, seat: { type: "string" }, duration: { type: "string" }, stops: { type: "string" } } } } } },
      });
      const acts = (res?.activities || [])
        .filter((a) => a && (a.activity || a.location || a.notes || a.name))
        .map((a) => ({ date: a.date || "", time: a.time || "", activity: a.activity || "", name: a.name || "", location: a.location || "", address: a.address || "", link: a.link || "", notes: a.notes || "", arrival_date: a.arrival_date || "", arrival_time: a.arrival_time || "", arrival_city: a.arrival_city || "", layover_city: a.layover_city || "", layover_date: a.layover_date || "", layover_duration: a.layover_duration || "", layover_arrival_time: a.layover_arrival_time || "", layover_departure_time: a.layover_departure_time || "",
          ...(/flight/i.test(a.activity || "") ? {
            departure: { city: a.departure_city || (a.location || "").split("→")[0]?.trim() || "", airportCode: (a.departure_code || "").toUpperCase(), time: a.time || "" },
            arrival: { city: a.arrival_city || "", airportCode: (a.arrival_code || "").toUpperCase(), time: a.arrival_time || "", date: a.arrival_date && a.arrival_date !== a.date ? a.arrival_date : null },
            airline: a.airline || "", flightNumber: a.flight_number || "", confirmation: a.confirmation || "", seat: (a.seat || "").toUpperCase(), duration: a.duration || "", stops: a.stops || "",
          } : {}) }));
      if (acts.length === 0) { toast.error("No itinerary items found in that file"); return; }
      const existingCities = (trip.cities || []).map((c) => (c || "").toLowerCase());
      const newCities = [];
      for (const a of acts) {
        if (/flight/i.test(a.activity || "")) {
          const city = (a.arrival_city || a.location?.split("→").pop() || "").trim();
          if (city && !existingCities.includes(city.toLowerCase()) && !newCities.map((c) => c.toLowerCase()).includes(city.toLowerCase())) {
            newCities.push(city);
          }
        }
      }
      if (newCities.length > 0) {
        setConfirmCities({ cities: newCities, checked: new Set(newCities) });
      }
      const expanded = [];
      for (const a of acts) {
        expanded.push(a);
        if (/flight/i.test(a.activity || "") && a.arrival_date && a.arrival_date !== a.date) {
          expanded.push({
            date: a.arrival_date,
            time: a.arrival_time || "",
            activity: "Airport arrival",
            name: a.name,
            location: a.arrival_city || "",
            address: "",
            link: "",
            notes: `Arrival leg of ${a.name || "the flight"}.`,
          });
        }
        if (/flight/i.test(a.activity || "") && a.layover_city) {
          const from = a.layover_arrival_time ? formatTime(a.layover_arrival_time) : "";
          const to = a.layover_departure_time ? formatTime(a.layover_departure_time) : "";
          const window = from && to ? `${from} – ${to}` : (from ? `From ${from}` : "");
          expanded.push({
            date: a.layover_date || a.date,
            time: a.layover_arrival_time || "",
            activity: "Layover",
            name: `Layover in ${a.layover_city}`,
            location: a.layover_city,
            address: "",
            link: "",
            notes: [window, a.layover_duration ? `${a.layover_duration} layover` : ""].filter(Boolean).join(" · "),
          });
        }
      }
      const next = itinerary.map((d) => ({ ...d, activities: [...(d.activities || [])] }));
      const dateIndex = new Map();
      const mdIndex = new Map();
      next.forEach((d, i) => {
        if (d.date) {
          dateIndex.set(d.date, i);
          mdIndex.set(d.date.slice(5), i);
        }
      });
      for (const a of expanded) {
        let targetIdx = a.date && dateIndex.has(a.date) ? dateIndex.get(a.date) : null;
        if (targetIdx === null && a.date) {
          const md = a.date.slice(5);
          if (mdIndex.has(md)) {
            targetIdx = mdIndex.get(md);
            a.date = next[targetIdx].date;
          }
        }
        if (targetIdx === null && a.date) {
          const newDay = { day: next.length + 1, date: a.date, title: "", description: "", activities: [] };
          next.push(newDay);
          dateIndex.set(a.date, next.length - 1);
          targetIdx = next.length - 1;
        }
        if (targetIdx === null && next.length === 0) {
          next.push({ day: 1, date: "", title: "", description: "", activities: [] });
          targetIdx = 0;
        }
        if (targetIdx === null) targetIdx = Math.min(activeIdx, next.length - 1);
        next[targetIdx].activities.push(a);
      }
      next.sort((a, b) => {
        if (a.date && b.date) return a.date.localeCompare(b.date);
        if (a.date) return -1;
        if (b.date) return 1;
        return (a.day || 0) - (b.day || 0);
      });
      next.forEach((d, i) => { d.day = i + 1; });
      next.forEach((d) => { d.activities = [...d.activities].sort((x, y) => (x.time || "99").localeCompare(y.time || "99")); });
      setItinerary(next);
      setAddItemOpen(false);
      persist(next);
      toast.success(`Imported ${acts.length} item${acts.length > 1 ? "s" : ""}`);
    } catch (e) {
      toast.error("Import failed — try a different file");
    } finally {
      setImporting(false);
    }
  };

  const day = itinerary[activeIdx];
  // On a travel day, show where you're going from and to.
  const flightToday = (day?.activities || []).map((a) => (getActivityType(a).key === "flight" ? flightInfo(a) : null)).find((x) => x && x.depCity && x.arrCity);
  const city = flightToday ? `${flightToday.depCity} → ${flightToday.arrCity}` : dayCity(day, trip, cityOrder);

  const savePrivateNotes = async (value) => {
    setPrivateNotes(value);
    const next = [...itinerary];
    next[activeIdx] = { ...next[activeIdx], private_notes: value };
    setItinerary(next);
    persist(next);
  };

  if (!itinerary || itinerary.length === 0) {
    return (
      <div className="space-y-4">
        <h3 className="font-heading text-[17px] text-foreground">Itinerary</h3>
        <div className="bg-card border border-border rounded-2xl p-10 text-center">
          <Calendar className="w-8 h-8 text-muted-foreground/30 mx-auto mb-3" />
          <p className="font-body text-sm text-foreground">No itinerary yet</p>
          <p className="font-body text-xs text-muted-foreground mt-1 mb-4">Add your day-by-day plans or set trip dates to build a timeline.</p>
          <button onClick={addDay} className="inline-flex items-center gap-1.5 bg-[#3A352F] text-[#FAF9F6] px-4 py-2.5 rounded-full text-sm font-medium hover:opacity-90 transition-opacity">
            <Plus className="w-4 h-4" /> Add a day
          </button>
        </div>
        {dayEdit.open && (
          <div
            className="fixed inset-0 z-[70] flex items-end md:items-center justify-center bg-black/40 backdrop-blur-sm"
            onClick={() => setDayEdit({ open: false, index: null, title: "", description: "", date: "", city: "" })}
          >
            <div
              className="bg-card border border-border rounded-t-3xl md:rounded-2xl w-full max-w-md shadow-editorial flex flex-col max-h-[80vh]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between p-5 pb-3">
                <h2 className="font-heading text-[17px] text-foreground">{dayEdit.index === null ? "Add day" : "Edit day"}</h2>
                <button onClick={() => setDayEdit({ open: false, index: null, title: "", description: "", date: "", city: "" })} className="text-muted-foreground hover:text-foreground transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto px-5 pb-5 space-y-4">
                <div>
                  <label className="text-xs text-muted-foreground mb-1.5 block">Date</label>
                  <DateInput
                    value={dayEdit.date}
                    onChange={(e) => setDayEdit((s) => ({ ...s, date: e.target.value }))}
                    className="w-full bg-muted border border-input rounded-lg px-3 py-2 text-sm outline-none focus:border-ring transition-colors"
                  />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1.5 block">City</label>
                  <select
                    value={dayEdit.city}
                    onChange={(e) => setDayEdit((s) => ({ ...s, city: e.target.value }))}
                    className="w-full bg-muted border border-input rounded-lg px-3 py-2 text-sm outline-none focus:border-ring transition-colors"
                  >
                    <option value="">No specific city</option>
                    {(trip.cities || []).map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1.5 block">Day title</label>
                  <input
                    value={dayEdit.title}
                    onChange={(e) => setDayEdit((s) => ({ ...s, title: e.target.value }))}
                    placeholder="e.g. Explore old town"
                    className="w-full bg-muted border border-input rounded-lg px-3 py-2 text-sm outline-none focus:border-ring transition-colors font-heading"
                  />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1.5 block">Description</label>
                  <ReactQuill
                    value={dayEdit.description}
                    onChange={(v) => setDayEdit((s) => ({ ...s, description: v }))}
                    placeholder="Notes about this day…"
                    className="bg-muted rounded-lg quill-notes"
                    theme="snow"
                    modules={{ clipboard: { matchVisual: false } }}
                  />
                </div>
              </div>
              <div className="flex gap-2 p-5 pt-3 border-t border-border">
                <button onClick={saveDayEdit} className="flex-1 flex items-center justify-center gap-1.5 bg-[#3A352F] text-accent-foreground px-4 py-2.5 rounded-lg text-sm font-medium hover:opacity-90 transition-colors">
                  <Check className="w-4 h-4" /> Save
                </button>
                <button onClick={() => setDayEdit({ open: false, index: null, title: "", description: "", date: "", city: "" })} className="px-4 py-2.5 text-muted-foreground text-sm hover:text-foreground transition-colors">
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <DateStrip days={itinerary} activeIndex={activeIdx} onSelect={setActiveIdx} onAddDay={addDay} />

      <div className="pt-1">
        <div className="flex items-center justify-between">
          <div className="min-w-0">
            <h4 className="font-heading text-[17px] text-foreground leading-tight">
              {day?.date ? format(parseISO(day.date), "EEEE, MMMM d") : `Day ${day?.day}`}
            </h4>
            {city && (
              <p className="font-body text-[13px] text-muted-foreground mt-0.5 flex items-center gap-1">
                <MapPin className="w-3 h-3" strokeWidth={1.8} /> {city}
              </p>
            )}
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="p-2 text-muted-foreground hover:text-foreground hover:bg-secondary rounded-full transition-colors flex-shrink-0" aria-label="Day actions">
                <MoreVertical className="w-5 h-5" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44 rounded-lg">
              <DropdownMenuItem onClick={() => setDayEdit({ open: true, index: activeIdx, title: day?.title || "", description: day?.description || "", date: day?.date || "", city: day?.city || "" })} className="gap-2 cursor-pointer">
                <Edit2 className="w-4 h-4" /> Edit day
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => deleteDay(activeIdx)} className="gap-2 cursor-pointer text-destructive focus:text-destructive">
                <Trash className="w-4 h-4" /> Delete day
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {day?.title && (
          <span className="inline-block font-body text-[11px] font-semibold tracking-wide uppercase px-2.5 py-1 rounded-full bg-accent/15 text-accent mt-1.5">
            {day.title}
          </span>
        )}
        {day?.description && (
          <div className="text-sm text-muted-foreground mt-1 quill-render" dangerouslySetInnerHTML={{ __html: day.description }} />
        )}
      </div>

      {/* Schedule / My Notes toggle — My Notes is a private per-day
          scratchpad, separate from the day.description summary above. */}
      <div className="flex bg-muted rounded-xl p-[3px]">
        <button
          onClick={() => setDayView("schedule")}
          className={`flex-1 text-center py-2 rounded-[9px] font-body text-[13px] font-semibold transition-colors ${
            dayView === "schedule" ? "bg-card text-foreground" : "text-muted-foreground"
          }`}
        >
          Schedule
        </button>
        <button
          onClick={() => setDayView("notes")}
          className={`flex-1 text-center py-2 rounded-[9px] font-body text-[13px] font-semibold transition-colors ${
            dayView === "notes" ? "bg-card text-foreground" : "text-muted-foreground"
          }`}
        >
          My Notes
        </button>
      </div>

      {dayView === "notes" ? (
        <textarea
          value={privateNotes}
          onChange={(e) => setPrivateNotes(e.target.value)}
          onBlur={(e) => savePrivateNotes(e.target.value)}
          placeholder="Jot down restaurant ideas, spending notes, or personal observations for this day... (Autosaves)"
          className="w-full min-h-[260px] bg-card border border-border rounded-2xl p-4 font-body text-sm text-foreground outline-none focus:border-ring transition-colors resize-none"
        />
      ) : (
        <div className="pt-1">
          {day?.activities && day.activities.length > 0 ? (
            <div>
              {day.activities.map((activity, actIndex) => {
                const nextAct = day.activities[actIndex + 1];
                const lay = typeOfAct(activity).key === "flight" && nextAct && typeOfAct(nextAct).key === "flight" ? layoverBetween(activity, nextAct) : null;
                return (
                  <div key={actIndex}>
                    <TimelineCard
                      activity={activity}
                      dayDate={day?.date}
                      isLast={actIndex === day.activities.length - 1}
                      onEdit={() => setActivityModal({ open: true, dayIndex: activeIdx, actIndex, activity })}
                      onDelete={() => removeActivity(activeIdx, actIndex)}
                      onAddToMemories={() => saveActivityToMemories(activeIdx, actIndex)}
                    />
                    {lay && (
                      <div className="flex items-center gap-2.5 -mt-0.5 mb-1.5">
                        <div className="w-11 flex justify-center flex-shrink-0"><span className="h-6 border-l border-dotted border-accent/50" /></div>
                        <div className="flex-1 flex items-center gap-2 min-w-0">
                          <span className="flex-1 border-t border-dashed border-border" />
                          <span className="font-body text-[11.5px] text-[#8B6B3E] bg-[#EFE6DA] rounded-full px-3 py-1 whitespace-nowrap truncate">
                            {lay.text}{lay.city ? ` · ${lay.city}` : ""}
                          </span>
                          <span className="flex-1 border-t border-dashed border-border" />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-card border border-border rounded-2xl px-4 py-5">
              <div className="text-center mb-4">
                <span className="inline-flex w-10 h-10 rounded-full bg-[#F2EAE0] text-[#A7773F] items-center justify-center">
                  <Sun className="w-5 h-5" strokeWidth={1.7} />
                </span>
                <p className="font-heading text-[20px] text-foreground mt-1.5 leading-tight">Plan this day</p>
                <p className="font-body text-[12.5px] text-muted-foreground mt-0.5">
                  {day?.date ? format(parseISO(day.date), "EEEE") : "This day"}{city ? ` in ${city.split("→").pop().trim()}` : ""}. What's happening?
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {ADD_TYPES.filter((t) => t.key !== "note").map(({ key, label, Icon }) => (
                  <button key={key} onClick={() => pickAddType(key)} className="text-left bg-background rounded-2xl px-3 py-3 hover:bg-secondary/60 transition-colors">
                    <Icon className="w-5 h-5 text-[#A7773F]" strokeWidth={1.7} />
                    <span className="block font-body text-[14px] font-medium text-foreground mt-1.5">{label}</span>
                    <span className="block font-body text-[11.5px] text-muted-foreground">{PLAN_HINTS[key]}</span>
                  </button>
                ))}
              </div>
              <label className={`mt-3 flex items-center gap-2.5 px-3 py-2.5 border border-dashed border-border rounded-2xl ${importing ? "opacity-60" : "cursor-pointer hover:bg-secondary/40"}`}>
                <FileUp className="w-[18px] h-[18px] text-[#A7773F] flex-shrink-0" strokeWidth={1.7} />
                <span className="flex-1 min-w-0">
                  <span className="block font-body text-[13px] text-foreground">{importing ? "Reading your file…" : "Import a confirmation"}</span>
                  <span className="block font-body text-[11px] text-muted-foreground">Email, PDF or screenshot</span>
                </span>
                <ChevronRight className="w-4 h-4 text-muted-foreground/60" />
                <input type="file" className="hidden" disabled={importing} accept=".pdf,.txt,.doc,.docx,.html,.htm,.csv,.json,image/*,image/heic,image/heif,.heic,.heif"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) handleImport(f); e.target.value = ""; }} />
              </label>
              {onGoToTab && (
                <button onClick={() => onGoToTab("About")} className="block mx-auto mt-3 font-body text-[12px] text-[#A7773F] hover:opacity-80">
                  Need ideas? See Explore{city ? ` for ${city.split("→").pop().trim()}` : ""} →
                </button>
              )}
            </div>
          )}

          {day?.activities && day.activities.length > 0 && (
            <button
              onClick={() => setAddItemOpen(true)}
              className="mt-3 w-full flex items-center justify-center gap-1.5 py-3 rounded-xl border border-border text-foreground text-sm font-medium hover:bg-secondary/60 transition-colors"
            >
              <Plus className="w-4 h-4" /> Add item
            </button>
          )}
        </div>
      )}

      <AddItemSheet open={addItemOpen} onClose={() => setAddItemOpen(false)} onPick={pickAddType} onImport={handleImport} importing={importing} />

      {confirmCities && (
        <div className="fixed inset-0 z-[80] flex items-end md:items-center justify-center bg-black/40 backdrop-blur-sm" onClick={() => setConfirmCities(null)}>
          <div className="bg-card border border-border rounded-t-3xl md:rounded-2xl w-full max-w-sm p-5" onClick={(e) => e.stopPropagation()}>
            <h2 className="font-heading text-[17px] text-foreground mb-1">Add to your trip?</h2>
            <p className="font-body text-[13px] text-muted-foreground mb-4">
              The import found {confirmCities.cities.length === 1 ? "a new city" : "new cities"} not yet on your trip. Uncheck any that were just a layover, not a real stop.
            </p>
            <div className="space-y-2 mb-4">
              {confirmCities.cities.map((city) => (
                <label key={city} className="flex items-center gap-2.5 py-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmCities.checked.has(city)}
                    onChange={(e) => {
                      const next = new Set(confirmCities.checked);
                      if (e.target.checked) next.add(city); else next.delete(city);
                      setConfirmCities({ ...confirmCities, checked: next });
                    }}
                    className="w-4 h-4 accent-foreground"
                  />
                  <span className="font-body text-sm text-foreground">{city}</span>
                </label>
              ))}
            </div>
            <div className="flex gap-2">
              <button
                onClick={async () => {
                  const toAdd = confirmCities.cities.filter((c) => confirmCities.checked.has(c));
                  if (toAdd.length > 0) {
                    try {
                      const updatedTrip = await ent.Trip.update(trip.id, { cities: [...(trip.cities || []), ...toAdd] });
                      onUpdate(updatedTrip);
                    } catch {}
                  }
                  setConfirmCities(null);
                }}
                className="flex-1 bg-[#3A352F] text-[#FAF9F6] px-4 py-2.5 rounded-full text-sm font-medium hover:opacity-90 transition-colors"
              >
                Confirm
              </button>
              <button onClick={() => setConfirmCities(null)} className="px-4 py-2.5 text-muted-foreground text-sm hover:text-foreground transition-colors">
                Skip
              </button>
            </div>
          </div>
        </div>
      )}

      <ActivityModal
        open={activityModal.open}
        initialActivity={activityModal.activity}
        tripLocations={tripLocations}
        trip={trip}
        dayLabel={activityModal.dayIndex !== null ? (day?.date ? format(parseISO(day.date), "EEE, MMM d") : `Day ${day?.day}`) : null}
        dayOptions={dayOptions}
        initialDayDate={activityModal.dayIndex !== null ? itinerary[activityModal.dayIndex]?.date : undefined}
        itinerary={itinerary}
        onSave={saveActivity}
        onClose={() => setActivityModal({ open: false, dayIndex: null, actIndex: null, activity: null })}
      />

      {dayEdit.open && (
        <div
          className="fixed inset-0 z-[70] flex items-end md:items-center justify-center bg-black/40 backdrop-blur-sm"
          onClick={() => setDayEdit({ open: false, index: null, title: "", description: "", date: "", city: "" })}
        >
          <div
            className="bg-card border border-border rounded-t-3xl md:rounded-2xl w-full max-w-md shadow-editorial flex flex-col max-h-[80vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-5 pb-3">
              <h2 className="font-heading text-[17px] text-foreground">{dayEdit.index === null ? "Add day" : "Edit day"}</h2>
              <button onClick={() => setDayEdit({ open: false, index: null, title: "", description: "", date: "", city: "" })} className="text-muted-foreground hover:text-foreground transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 pb-5 space-y-4">
              <div>
                <label className="text-xs text-muted-foreground mb-1.5 block">Date</label>
                <DateInput
                  value={dayEdit.date}
                  onChange={(e) => setDayEdit((s) => ({ ...s, date: e.target.value }))}
                  className="w-full bg-muted border border-input rounded-lg px-3 py-2 text-sm outline-none focus:border-ring transition-colors"
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1.5 block">City</label>
                <select
                  value={dayEdit.city}
                  onChange={(e) => setDayEdit((s) => ({ ...s, city: e.target.value }))}
                  className="w-full bg-muted border border-input rounded-lg px-3 py-2 text-sm outline-none focus:border-ring transition-colors"
                >
                  <option value="">No specific city</option>
                  {(trip.cities || []).map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1.5 block">Day title</label>
                <input
                  value={dayEdit.title}
                  onChange={(e) => setDayEdit((s) => ({ ...s, title: e.target.value }))}
                  placeholder="e.g. Explore old town"
                  className="w-full bg-muted border border-input rounded-lg px-3 py-2 text-sm outline-none focus:border-ring transition-colors font-heading"
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1.5 block">Description</label>
                <ReactQuill
                  value={dayEdit.description}
                  onChange={(v) => setDayEdit((s) => ({ ...s, description: v }))}
                  placeholder="Notes about this day…"
                  className="bg-muted rounded-lg quill-notes"
                  theme="snow"
                  modules={{ clipboard: { matchVisual: false } }}
                />
              </div>
            </div>
            <div className="flex gap-2 p-5 pt-3 border-t border-border">
              <button onClick={saveDayEdit} className="flex-1 flex items-center justify-center gap-1.5 bg-[#3A352F] text-accent-foreground px-4 py-2.5 rounded-lg text-sm font-medium hover:opacity-90 transition-colors">
                <Check className="w-4 h-4" /> Save
              </button>
              <button onClick={() => setDayEdit({ open: false, index: null, title: "", description: "", date: "", city: "" })} className="px-4 py-2.5 text-muted-foreground text-sm hover:text-foreground transition-colors">
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

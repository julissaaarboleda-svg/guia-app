import { useState, useEffect, useMemo, useRef } from "react";
import { flightInfo } from "./itinerary/flightInfo";
import { Check, X, Clock, MapPin, Link2, ExternalLink, Plane, Building2 } from "lucide-react";
import DropdownInput from "./DropdownInput";
import AddressInput from "./AddressInput";
import DateInput from "@/components/DateInput";
import CitySearchInput from "./CitySearchInput";

function minToHHMM(m) { const h = Math.floor(m / 60), mm = m % 60; return `${String(h).padStart(2, "0")}:${String(mm).padStart(2, "0")}`; }
function fmt12(t) { if (!t) return ""; let [h, m] = t.split(":").map(Number); const ap = h < 12 ? "AM" : "PM"; let hp = h % 12; if (hp === 0) hp = 12; return `${hp}:${String(m || 0).padStart(2, "0")} ${ap}`; }
function suggestWindow(activities) {
  const busy = activities.map(a => a.time).filter(Boolean).map(t => { const [h, m] = t.split(":").map(Number); return h * 60 + (m || 0); }).sort((a, b) => a - b);
  const dayStart = 9 * 60, dayEnd = 21 * 60, dur = 120;
  if (busy.length === 0) return { start: minToHHMM(dayStart), end: minToHHMM(dayStart + dur) };
  let prev = dayStart;
  for (const t of busy) {
    if (t - prev >= dur) return { start: minToHHMM(prev), end: minToHHMM(Math.min(prev + dur, t)) };
    prev = Math.max(prev, t + 90);
  }
  if (dayEnd - prev >= dur) return { start: minToHHMM(prev), end: minToHHMM(prev + dur) };
  return null;
}

// Restaurant and Activity get their own trimmed preset lists instead of one
// long shared list — picking "Restaurant" shouldn't show Museum/Hiking/etc.
export const RESTAURANT_PRESETS = ["Breakfast", "Lunch", "Dinner", "Coffee"];
export const ACTIVITY_PRESETS = ["Sightseeing", "Museum", "Beach", "Hiking", "Shopping", "Spa", "Tour", "Event", "Nightlife", "Free time", "Rest"];

const CATEGORY_TABS = [
  { key: "flight", label: "Flight", Icon: Plane },
  { key: "hotel", label: "Stay", Icon: Building2 },
  { key: "restaurant", label: "Restaurant", Icon: null },
  { key: "activity", label: "Activity", Icon: MapPin },
];

// A simple on/off switch for "does this spill into the next day" — this is
// what actually drives the multi-day population feature now, replacing the
// old approach of always asking for two full dates up front.
function DaySpilloverToggle({ label, checked, onChange }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="w-full flex items-center justify-between gap-3 py-2"
    >
      <span className="text-[12.5px] text-foreground">{label}</span>
      <span className={`relative w-9 h-5 rounded-full flex-shrink-0 transition-colors ${checked ? "bg-[#2E2A27]" : "bg-border"}`}>
        <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${checked ? "translate-x-[18px]" : "translate-x-0.5"}`} />
      </span>
    </button>
  );
}

function TimeField({ label, value, onChange }) {
  return (
    <div>
      <label className="text-xs text-muted-foreground mb-2 block">{label}</label>
      <div className="relative flex items-center bg-muted border border-border rounded-lg h-10">
        <Clock className="absolute left-3 w-3.5 h-3.5 text-muted-foreground/50 pointer-events-none" />
        <input
          type="time"
          value={value}
          onChange={e => onChange(e.target.value)}
          className="w-full min-w-0 bg-transparent border-none pl-9 pr-3 text-sm outline-none focus:border-ring h-10"
          style={{ minWidth: 0, width: "100%", maxWidth: "100%", boxSizing: "border-box", WebkitAppearance: "none", appearance: "none" }}
        />
      </div>
    </div>
  );
}

const detailInput = "flex-1 min-w-0 bg-transparent outline-none text-right text-[14px] text-foreground placeholder:text-[#A7773F]/60";

function DetailRow({ label, children }) {
  return (
    <label className="flex items-center gap-3 px-3 py-2.5 border-b border-border">
      <span className="text-muted-foreground text-[12.5px] flex-shrink-0">{label}</span>
      {children}
    </label>
  );
}

// One leg of the route: big airport code, city, and time — read like the flight card.
function RouteRow({ label, code, setCode, city, setCity, time, setTime, codePh, cityPh }) {
  return (
    <div className="grid grid-cols-[54px_minmax(0,1fr)_104px] gap-2 items-center">
      <input value={code} onChange={e => setCode(e.target.value.toUpperCase())} placeholder={codePh} maxLength={4} aria-label={`${label} airport code`}
        className="w-full bg-transparent outline-none font-heading text-[22px] leading-none text-foreground uppercase placeholder:text-muted-foreground/30" />
      <div className="min-w-0">
        <CitySearchInput value={city} onChange={setCity} placeholder={cityPh} />
        <span className="block text-[10.5px] text-muted-foreground mt-0.5 pl-1">{label}</span>
      </div>
      <input type="time" value={time} onChange={e => setTime(e.target.value)} aria-label={`${label} time`}
        className="w-full bg-muted border border-border rounded-lg h-10 px-1 text-[12.5px] text-center outline-none focus:border-ring"
        style={{ WebkitAppearance: "none", appearance: "none" }} />
    </div>
  );
}

export default function ActivityModal({ open, initialActivity, tripLocations, dayLabel, dayOptions, initialDayDate, itinerary, trip, onSave, onClose }) {
  const [category, setCategory] = useState("activity");

  // Shared/simple fields (Restaurant + Activity)
  const [time, setTime] = useState("");
  const [activity, setActivity] = useState("");
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [notes, setNotes] = useState("");
  const [address, setAddress] = useState("");
  const [link, setLink] = useState("");
  const [dayDate, setDayDate] = useState("");
  const [addrLoading, setAddrLoading] = useState(false);

  // Flight-specific fields — no departure date at all (you're already on
  // that day); arrival date only appears if "arrives next day" is on.
  const [depTime, setDepTime] = useState("");
  const [depCity, setDepCity] = useState("");
  const [depAirportCode, setDepAirportCode] = useState("");
  const [arrTime, setArrTime] = useState("");
  const [arrCity, setArrCity] = useState("");
  const [arrAirportCode, setArrAirportCode] = useState("");
  const [arrivesNextDay, setArrivesNextDay] = useState(false);
  const [arrDate, setArrDate] = useState("");
  const [airline, setAirline] = useState("");
  const [flightNum, setFlightNum] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [seat, setSeat] = useState("");
  const [terminal, setTerminal] = useState("");
  const [gate, setGate] = useState("");
  const [duration, setDuration] = useState("");
  const [stops, setStops] = useState("");
  // Splitting a one-stop flight into its two legs.
  const [split, setSplit] = useState(false);
  const [viaCode, setViaCode] = useState("");
  const [viaCity, setViaCity] = useState("");
  const [viaLands, setViaLands] = useState("");
  const [viaLeaves, setViaLeaves] = useState("");
  const [leg2Num, setLeg2Num] = useState("");
  const [layoverCard, setLayoverCard] = useState("");

  // Stay-specific fields — same idea for check-in/check-out.
  const [checkInTime, setCheckInTime] = useState("");
  const [checkOutDifferentDay, setCheckOutDifferentDay] = useState(false);
  const [checkOutDate, setCheckOutDate] = useState("");
  const [checkOutTime, setCheckOutTime] = useState("");
  const [hotelName, setHotelName] = useState("");

  const initRef = useRef(null);
  initRef.current = initialActivity;

  const dayActivities = useMemo(() => {
    if (!itinerary || !dayDate) return [];
    const d = itinerary.find(x => x.date === dayDate);
    return (d?.activities || []).filter(a => a.time).sort((a, b) => (a.time || "").localeCompare(b.time || ""));
  }, [itinerary, dayDate]);
  const suggested = useMemo(() => suggestWindow(dayActivities), [dayActivities]);

  useEffect(() => {
    if (!open) return;
    const init = initialActivity;
    const detectedCategory = init?.category || (init ? guessCategoryFromLegacy(init) : "activity");
    setCategory(detectedCategory);

    if (init) {
      setTime(init.time || ""); setActivity(init.activity || ""); setName(init.name || "");
      setLocation(init.location || ""); setAddress(init.address || ""); setLink(init.link || ""); setNotes(init.notes || "");
      // Flights saved from an upload may only have the details in their notes; read them back out.
      const fi = flightInfo(init);
      setDepTime(fi.depTime || ""); setDepCity(fi.depCity || "");
      setDepAirportCode(fi.depCode || "");
      setArrTime(fi.arrTime || ""); setArrCity(fi.arrCity || "");
      setArrAirportCode(fi.arrCode || "");
      setArrivesNextDay(!!fi.arrDate); setArrDate(fi.arrDate || "");
      setAirline(fi.airline || ""); setFlightNum(fi.flightNumber || "");
      setConfirmation(fi.confirmation || ""); setSeat(fi.seat || ""); setTerminal(fi.terminal || ""); setGate(fi.gate || "");
      setDuration(fi.duration || ""); setStops(fi.stops || "");
      setSplit(false); setViaCode(""); setViaCity(""); setViaLands(""); setViaLeaves(""); setLeg2Num(""); setLayoverCard("");
      setCheckInTime(init.checkIn?.time || init.time || "");
      setCheckOutDifferentDay(!!init.checkOut?.date); setCheckOutDate(init.checkOut?.date || "");
      setCheckOutTime(init.checkOut?.time || "");
      setHotelName(init.name || "");
    } else {
      setTime(""); setActivity(""); setName(""); setLocation(""); setAddress(""); setLink(""); setNotes("");
      setDepTime(""); setDepCity(""); setDepAirportCode(""); setArrTime(""); setArrCity(""); setArrAirportCode("");
      setArrivesNextDay(false); setArrDate("");
      setAirline(""); setFlightNum("");
      setConfirmation(""); setSeat(""); setTerminal(""); setGate(""); setDuration(""); setStops("");
      setSplit(false); setViaCode(""); setViaCity(""); setViaLands(""); setViaLeaves(""); setLeg2Num(""); setLayoverCard("");
      setCheckInTime(""); setCheckOutDifferentDay(false); setCheckOutDate(""); setCheckOutTime(""); setHotelName("");
    }
    if (dayOptions && dayOptions.length) {
      setDayDate(initialDayDate || init?.dayDate || dayOptions[0].date || "");
    }
  }, [open, initialActivity, dayOptions, initialDayDate]);

  // Auto-populate address for saved items via the same geocoder used elsewhere
  useEffect(() => {
    if (!open || !dayOptions || address || category === "flight") return;
    const init = initRef.current;
    if (!init || !init.name) return;
    let alive = true;
    setAddrLoading(true);
    const q = `${init.name}, ${init.location || ""}`.trim();
    fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&addressdetails=1&limit=1`, { headers: { "Accept-Language": "en-US,en" } })
      .then(r => r.json())
      .then(data => { if (alive && data && data[0]) setAddress(data[0].display_name); })
      .catch(() => {})
      .finally(() => { if (alive) setAddrLoading(false); });
    return () => { alive = false; };
  }, [open, dayOptions, address, category]);

  const startSplit = () => {
    setSplit(true);
    const day = (itinerary || []).find((d) => d.date === dayDate);
    const lay = (day?.activities || []).find((a) => /^layover$/i.test(a.activity || "") || /^layover in /i.test(a.name || ""));
    if (lay) {
      setLayoverCard(lay.name || "");
      setViaCity(lay.location || (lay.name || "").replace(/^layover in /i, ""));
      const t = String(lay.notes || "").match(/(\d{1,2}:\d{2}\s*[AP]M)\s*[–-]\s*(\d{1,2}:\d{2}\s*[AP]M)/i);
      const to24 = (x) => { const m = /(\d{1,2}):(\d{2})\s*([AP])M/i.exec(x || ""); if (!m) return ""; let h = Number(m[1]) % 12; if (/p/i.test(m[3])) h += 12; return `${String(h).padStart(2, "0")}:${m[2]}`; };
      setViaLands(to24(t?.[1]) || lay.time || "");
      setViaLeaves(to24(t?.[2]) || "");
    }
  };

  if (!open) return null;
  const isEdit = !!initialActivity;
  const presets = category === "restaurant" ? RESTAURANT_PRESETS : ACTIVITY_PRESETS;

  const handleSave = () => {
    let payload;
    if (category === "flight") {
      payload = {
        category: "flight",
        activity: activity || "Flight",
        time: depTime,
        departure: { time: depTime, city: depCity, airportCode: depAirportCode },
        arrival: { time: arrTime, city: arrCity, airportCode: arrAirportCode, date: arrivesNextDay ? arrDate : null },
        airline, flightNumber: flightNum,
        confirmation: confirmation.trim().toUpperCase(), seat: seat.trim().toUpperCase(),
        terminal: terminal.trim().toUpperCase(), gate: gate.trim().toUpperCase(),
        duration, stops,
        location: arrCity, name: [airline, flightNum].filter(Boolean).join(" · "), notes,
        ...(dayOptions ? { dayDate } : {}),
      };
    } else if (category === "hotel") {
      payload = {
        category: "hotel",
        activity: activity || "Hotel stay",
        time: checkInTime,
        checkIn: { time: checkInTime },
        checkOut: { time: checkOutTime, date: checkOutDifferentDay ? checkOutDate : null },
        name: hotelName, address, link, location, notes,
        ...(dayOptions ? { dayDate } : {}),
      };
    } else {
      payload = {
        category, time, activity, name, location, address, link, notes,
        ...(dayOptions ? { dayDate } : {}),
      };
    }
    if (category === "flight" && split && viaLeaves) {
      const code = viaCode.trim().toUpperCase();
      const leg2 = {
        ...payload,
        time: viaLeaves,
        departure: { time: viaLeaves, city: viaCity, airportCode: code },
        arrival: payload.arrival,
        flightNumber: leg2Num.trim().toUpperCase(),
        name: [airline, leg2Num.trim().toUpperCase()].filter(Boolean).join(" · "),
        seat: "", gate: "", terminal: "", duration: "", stops: "", notes: "",
      };
      payload = {
        ...payload,
        arrival: { time: viaLands, city: viaCity, airportCode: code, date: null },
        location: viaCity, duration: "", stops: "",
        _secondLeg: leg2, _removeLayover: layoverCard,
      };
    }
    onSave(payload);
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end md:items-center justify-center bg-black/40 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-card border border-border rounded-t-3xl md:rounded-2xl w-full max-w-sm shadow-editorial flex flex-col max-h-[85vh]"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-5 pb-3">
          <h2 className="font-heading text-base text-foreground">
            {category === "flight" ? (isEdit ? "Edit flight" : "Add flight") : isEdit ? "Edit activity" : "Add activity"}
            {dayLabel && <span className="text-muted-foreground font-body text-xs ml-1.5">· {dayLabel}</span>}
          </h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Category tabs */}
        <div className="flex gap-1 px-5 pb-3">
          {CATEGORY_TABS.map(t => (
            <button
              key={t.key}
              type="button"
              onClick={() => setCategory(t.key)}
              className={`flex-1 py-1.5 rounded-lg text-[12px] font-medium transition-colors ${
                category === t.key ? "bg-[#2E2A27] text-[#F7F3EC]" : "bg-muted text-muted-foreground hover:text-foreground"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto px-5 pb-5 space-y-5">
          {dayOptions && dayOptions.length > 0 && (
            <div>
              <label className="text-xs text-muted-foreground mb-2 block">Date</label>
              <select
                value={dayDate}
                onChange={e => setDayDate(e.target.value)}
                className="w-full bg-muted border border-border rounded-lg px-3 py-2 text-sm outline-none focus:border-ring transition-colors"
              >
                {dayOptions.map(o => (
                  <option key={o.date} value={o.date}>{o.label}</option>
                ))}
              </select>
            </div>
          )}

          {/* ---------------- FLIGHT ---------------- */}
          {category === "flight" && (
            <>
              <div>
                <p className="text-[10.5px] font-medium text-[#A7773F] uppercase tracking-[0.12em] mb-2">Route</p>
                <div className="bg-background border border-border rounded-2xl p-3">
                  <RouteRow label="Departs" code={depAirportCode} setCode={setDepAirportCode} city={depCity} setCity={setDepCity} time={depTime} setTime={setDepTime} codePh="IAH" cityPh="From…" />
                  <div className="flex items-center gap-2 my-2 pl-6 text-[11px] text-muted-foreground">
                    <span className="h-5 border-l border-dashed border-border" />
                    <Plane className="w-3 h-3 text-[#A7773F]" strokeWidth={1.8} />
                    <input value={duration} onChange={e => setDuration(e.target.value)} placeholder="Duration" className="w-[68px] bg-transparent outline-none placeholder:text-muted-foreground/50" />
                    <span>·</span>
                    <input value={stops} onChange={e => setStops(e.target.value)} placeholder="Nonstop" className="flex-1 min-w-0 bg-transparent outline-none placeholder:text-muted-foreground/50" />
                  </div>
                  <RouteRow label="Arrives" code={arrAirportCode} setCode={setArrAirportCode} city={arrCity} setCity={setArrCity} time={arrTime} setTime={setArrTime} codePh="MIA" cityPh="To…" />
                  {split && (
                    <div className="mt-3 pt-3 border-t border-dashed border-border space-y-2">
                      <p className="text-[11.5px] text-foreground">Connects in</p>
                      <div className="grid grid-cols-[54px_minmax(0,1fr)] gap-2 items-center">
                        <input value={viaCode} onChange={e => setViaCode(e.target.value.toUpperCase())} placeholder="PTY" maxLength={4} aria-label="Connection airport code"
                          className="w-full bg-transparent outline-none font-heading text-[20px] uppercase placeholder:text-muted-foreground/30" />
                        <CitySearchInput value={viaCity} onChange={setViaCity} placeholder="Connection city…" />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="text-[10.5px] text-muted-foreground">Lands there
                          <input type="time" value={viaLands} onChange={e => setViaLands(e.target.value)} className="mt-1 w-full bg-muted border border-border rounded-lg h-10 px-1 text-[12.5px] text-foreground text-center outline-none" style={{ WebkitAppearance: "none", appearance: "none" }} />
                        </label>
                        <label className="text-[10.5px] text-muted-foreground">Next flight leaves
                          <input type="time" value={viaLeaves} onChange={e => setViaLeaves(e.target.value)} className="mt-1 w-full bg-muted border border-border rounded-lg h-10 px-1 text-[12.5px] text-foreground text-center outline-none" style={{ WebkitAppearance: "none", appearance: "none" }} />
                        </label>
                      </div>
                      <label className="flex items-center gap-2 text-[12px] text-muted-foreground">Next flight #
                        <input value={leg2Num} onChange={e => setLeg2Num(e.target.value.toUpperCase())} placeholder="CM 125" className="flex-1 min-w-0 bg-muted border border-border rounded-lg h-9 px-2 text-[13px] text-foreground outline-none" />
                      </label>
                      <p className="text-[11px] text-muted-foreground">Saves as two flights{layoverCard ? ` and removes the "${layoverCard}" card` : ""}.</p>
                    </div>
                  )}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button type="button" onClick={() => setArrivesNextDay(v => !v)}
                      className={`text-[11.5px] px-3 py-1 rounded-full border transition-colors ${arrivesNextDay ? "bg-[#2E2A27] border-[#2E2A27] text-[#F7F3EC]" : "border-border text-muted-foreground"}`}>
                      {arrivesNextDay ? "Arrives next day ✓" : "+ Arrives next day"}
                    </button>
                    {isEdit && (
                      <button type="button" onClick={() => (split ? setSplit(false) : startSplit())}
                        className={`text-[11.5px] px-3 py-1 rounded-full border transition-colors ${split ? "bg-[#2E2A27] border-[#2E2A27] text-[#F7F3EC]" : "border-border text-muted-foreground"}`}>
                        {split ? "Split into 2 flights ✓" : "Split into 2 flights"}
                      </button>
                    )}
                    {arrivesNextDay && <div className="flex-1 min-w-[140px]"><DateInput value={arrDate} onChange={e => setArrDate(e.target.value)} /></div>}
                  </div>
                </div>
              </div>
              <div>
                <p className="text-[10.5px] font-medium text-[#A7773F] uppercase tracking-[0.12em] mb-2">Flight details</p>
                <div className="bg-background border border-border rounded-2xl text-[13px] overflow-hidden">
                  <DetailRow label="Airline"><input value={airline} onChange={e => setAirline(e.target.value)} placeholder="Frontier" className={detailInput} /></DetailRow>
                  <DetailRow label="Flight #"><input value={flightNum} onChange={e => setFlightNum(e.target.value.toUpperCase())} placeholder="F9 1462" className={detailInput} /></DetailRow>
                  <DetailRow label="Confirmation"><input value={confirmation} onChange={e => setConfirmation(e.target.value.toUpperCase())} placeholder="Add" className={`${detailInput} tracking-[0.06em]`} /></DetailRow>
                  <div className="grid grid-cols-3">
                    {[["Seat", seat, setSeat, "14C"], ["Terminal", terminal, setTerminal, "E"], ["Gate", gate, setGate, "E12"]].map(([l, v, set, ph], i) => (
                      <label key={l} className={`px-3 py-2.5 ${i < 2 ? "border-r border-border" : ""}`}>
                        <span className="block text-[10.5px] text-muted-foreground">{l}</span>
                        <input value={v} onChange={e => set(e.target.value.toUpperCase())} placeholder={ph} maxLength={6}
                          className="w-full bg-transparent outline-none text-[14px] text-foreground placeholder:text-[#A7773F]/50" />
                      </label>
                    ))}
                  </div>
                </div>
              </div>
              <div>
                <p className="text-[10.5px] font-medium text-[#A7773F] uppercase tracking-[0.12em] mb-2">Notes</p>
                <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} placeholder="Bag allowance, who's picking you up…"
                  className="w-full min-h-[40px] bg-background border border-border rounded-2xl px-3 py-2.5 text-sm outline-none focus:border-ring resize-none" />
              </div>
            </>
          )}

          {/* ---------------- STAY ---------------- */}
          {category === "hotel" && (
            <>
              <TimeField label="Check-in time" value={checkInTime} onChange={setCheckInTime} />
              <DaySpilloverToggle label="Check-out on a different day?" checked={checkOutDifferentDay} onChange={setCheckOutDifferentDay} />
              {checkOutDifferentDay && (
                <div>
                  <label className="text-xs text-muted-foreground mb-2 block">Check-out date</label>
                  <DateInput value={checkOutDate} onChange={e => setCheckOutDate(e.target.value)} />
                </div>
              )}
              <TimeField label="Check-out time" value={checkOutTime} onChange={setCheckOutTime} />
              <div>
                <label className="text-xs text-muted-foreground mb-2 block">Hotel name</label>
                <input value={hotelName} onChange={e => setHotelName(e.target.value)} placeholder="Hotel name…"
                  className="w-full bg-muted border border-border rounded-lg px-3 h-10 text-sm outline-none focus:border-ring transition-colors" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-2 block">City</label>
                <CitySearchInput value={location} onChange={setLocation} placeholder="Search any city…" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-2 block">Address {addrLoading && <span className="text-muted-foreground/60">· auto-filling…</span>}</label>
                <AddressInput value={address} onChange={setAddress} placeholder="Search or type address…" />
              </div>
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs text-muted-foreground block">Website</label>
                  {link && (
                    <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[11px] text-accent hover:underline">
                      <ExternalLink className="w-3 h-3" /> Visit website
                    </a>
                  )}
                </div>
                <div className="relative flex items-center bg-muted border border-border rounded-lg h-10">
                  <Link2 className="absolute left-3 w-3.5 h-3.5 text-muted-foreground/50 pointer-events-none" />
                  <input value={link} onChange={e => setLink(e.target.value)} placeholder="https://…"
                    className="w-full bg-transparent border-none pl-9 pr-3 text-sm outline-none focus:border-ring h-10" />
                </div>
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-2 block">Notes</label>
                <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} placeholder="Confirmation number, room preferences, etc."
                  className="w-full min-h-[40px] bg-muted border border-border rounded-lg px-3 py-2 text-sm outline-none focus:border-ring resize-none" />
              </div>
            </>
          )}

          {/* ---------------- RESTAURANT / ACTIVITY (shared shape, single-day only) ---------------- */}
          {(category === "restaurant" || category === "activity") && (
            <>
              <TimeField label="Time" value={time} onChange={setTime} />
              {dayOptions && suggested && (
                <div className="flex items-center gap-2 -mt-3">
                  <span className="font-body text-[11px] text-muted-foreground">Suggested window: <span className="text-foreground">{fmt12(suggested.start)} – {fmt12(suggested.end)}</span></span>
                  <button type="button" onClick={() => setTime(suggested.start)} className="ml-auto text-[11px] text-accent hover:underline">Use start</button>
                </div>
              )}
              <div>
                <label className="text-xs text-muted-foreground mb-2 block">{category === "restaurant" ? "Meal" : "Activity"}</label>
                <DropdownInput value={activity} onChange={setActivity} options={presets} placeholder={category === "restaurant" ? "Select or type meal…" : "Select or type activity…"} />
              </div>
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs text-muted-foreground block">Name</label>
                  {link && (
                    <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[11px] text-accent hover:underline">
                      <ExternalLink className="w-3 h-3" /> Visit website
                    </a>
                  )}
                </div>
                <input value={name} onChange={e => setName(e.target.value)} placeholder={category === "restaurant" ? "Restaurant name…" : "Venue name…"}
                  className="w-full bg-muted border border-border rounded-lg px-3 h-10 text-sm outline-none focus:border-ring transition-colors" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-2 block">Location</label>
                <CitySearchInput value={location} onChange={setLocation} placeholder="Search any city…" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-2 block">Address {addrLoading && <span className="text-muted-foreground/60">· auto-filling…</span>}</label>
                <AddressInput value={address} onChange={setAddress} placeholder="Search or type address…" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-2 block">Website</label>
                <div className="relative flex items-center bg-muted border border-border rounded-lg h-10">
                  <Link2 className="absolute left-3 w-3.5 h-3.5 text-muted-foreground/50 pointer-events-none" />
                  <input value={link} onChange={e => setLink(e.target.value)} placeholder="https://…"
                    className="w-full bg-transparent border-none pl-9 pr-3 text-sm outline-none focus:border-ring h-10" />
                </div>
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-2 block">Notes</label>
                <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} placeholder="Add notes…"
                  className="w-full min-h-[40px] bg-muted border border-border rounded-lg px-3 py-2 text-sm outline-none focus:border-ring resize-none" />
              </div>
            </>
          )}
        </div>

        <div className="flex gap-2 p-5 pt-3 border-t border-border">
          <button
            onClick={handleSave}
            className="flex-1 flex items-center justify-center gap-1.5 bg-[#2E2A27] text-accent-foreground px-4 py-2.5 rounded-lg text-sm font-medium hover:opacity-90 transition-colors"
          >
            <Check className="w-4 h-4" /> {isEdit ? "Save" : "Add activity"}
          </button>
          <button onClick={onClose} className="px-4 py-2.5 text-muted-foreground text-sm hover:text-foreground transition-colors">
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

// Old items created before category tabs existed don't have a `category`
// field — guess a reasonable one from their content so editing an old item
// opens on a sensible tab, without needing to migrate any stored data.
function guessCategoryFromLegacy(item) {
  const text = `${item.activity || ""} ${item.name || ""}`.toLowerCase();
  if (/flight|airline|airport/.test(text)) return "flight";
  if (/hotel|check-in|check-out|stay/.test(text)) return "hotel";
  if (/dinner|lunch|breakfast|restaurant|reservation|coffee/.test(text)) return "restaurant";
  return "activity";
}

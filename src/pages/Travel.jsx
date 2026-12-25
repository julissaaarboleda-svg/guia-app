import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { ent } from "@/lib/freshEntities";
import { withSharedTrips, refreshShared } from "@/lib/sharedTrips";
import { toast } from "sonner";
import TripDetail from "@/components/travel/TripDetail";
import JourneyHero from "@/components/journeys/JourneyHero";
import JourneyCard from "@/components/journeys/JourneyCard";
import JourneyProgress from "@/components/journeys/JourneyProgress";
import UpcomingEvent from "@/components/journeys/UpcomingEvent";
import PastJourneyCard from "@/components/journeys/PastJourneyCard";
import NewJourneySheet from "@/components/journeys/NewJourneySheet";
import CoverCustomizer from "@/components/journeys/CoverCustomizer";
import KnowBeforeYouGo from "@/components/travel/KnowBeforeYouGo";
import FollowingSection from "@/components/journeys/FollowingSection";
import { Plus, Search, Plane } from "lucide-react";
import { parseISO } from "date-fns";
import { computePlanningProgress } from "@/lib/journeyAi";
import { getCachedExplore, setCachedExplore } from "@/lib/exploreAi";
import { lookupKnowBeforeYouGo, KNOW_VERSION } from "@/lib/countryInfo";

export default function Travel() {
  const [trips, setTrips] = useState([]);
  const [selected, setSelected] = useState(null);
  const [selectedTab, setSelectedTab] = useState("Overview");
  const [selectedDate, setSelectedDate] = useState(null);
  const [selectedAdd, setSelectedAdd] = useState(null);
  const [autoEditTrip, setAutoEditTrip] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [newStart, setNewStart] = useState("");
  const [showCover, setShowCover] = useState(null);
  const [showSearch, setShowSearch] = useState(false);
  const [query, setQuery] = useState("");
  const [moreTab, setMoreTab] = useState("upcoming");
  const [searchParams, setSearchParams] = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [knowData, setKnowData] = useState(null);
  const [knowLoading, setKnowLoading] = useState(false);
  const [knowError, setKnowError] = useState(false);

  const load = async () => {
    const data = await withSharedTrips(await ent.Trip.list("-start_date"));
    setTrips(data);
    setLoading(false);
    const now = new Date();
    const toComplete = data.filter((t) => t.status !== "completed" && t.end_date && new Date(t.end_date + "T23:59:59") < now);
    if (toComplete.length > 0) {
      Promise.all(toComplete.map((t) => ent.Trip.update(t.id, { status: "completed" })))
        .then(() => load())
        .catch(() => {});
    }
  };

  useEffect(() => {
    load();
    // From the calendar's Add → Trip.
    if (searchParams.get("new")) {
      setNewStart(searchParams.get("start") || "");
      setShowAdd(true);
      searchParams.delete("new"); searchParams.delete("start");
      setSearchParams(searchParams, { replace: true });
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Deep-link: open a specific trip + tab via query params (from Travel Assistant)
  useEffect(() => {
    if (!trips.length) return;
    const sharedKey = searchParams.get("sharedTrip");
    if (sharedKey) {
      const t = trips.find((tr) => tr.shared_from_key === sharedKey || tr.share_key === sharedKey);
      if (t) { openTrip(t, "Itinerary"); searchParams.delete("sharedTrip"); setSearchParams(searchParams, { replace: true }); }
    }
    const openTripId = searchParams.get("openTrip");
    const openTab = searchParams.get("tab");
    if (openTripId) {
      const t = trips.find((tr) => tr.id === openTripId);
      if (t) {
        setSelected(t);
        if (openTab) setSelectedTab(openTab);
        searchParams.delete("openTrip");
        searchParams.delete("tab");
        setSearchParams(searchParams, { replace: true });
      }
    }
  }, [trips, searchParams]);

  const createJourney = async (formData) => {
    // Throws on failure so the sheet stays open (with the user's input
    // intact) and can tell them, instead of silently doing nothing.
    const created = await ent.Trip.create({
      ...formData,
      description: "",
      flag_emoji: "",
    });
    setShowAdd(false);
    await load();
    // Jump straight into the new journey — otherwise it can land on the
    // "Upcoming" tab (or nowhere, with no dates) and look like nothing happened.
    if (created && created.id) openTrip(created, "Itinerary");
  };

  // Shared trips: show the group's latest plan when one is opened.
  useEffect(() => {
    if (!selected?.share_key) return;
    let alive = true;
    refreshShared(selected).then((t) => { if (alive && t !== selected) setSelected(t); });
    return () => { alive = false; };
  }, [selected?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const show = (e) => toast(e.detail);
    window.addEventListener("guia:trip-note", show);
    return () => window.removeEventListener("guia:trip-note", show);
  }, []);

  const openTrip = (trip, tab = "Itinerary", date = null, add = null) => {
    setSelected(trip);
    setSelectedAdd(add);
    setSelectedTab(tab);
    setSelectedDate(date);
  };

  const editTrip = (trip) => {
    setSelected(trip);
    setSelectedTab("Itinerary");
    setAutoEditTrip(true);
  };

  // Fetch "Know Before You Go" for the current journey's first city.
  useEffect(() => {
    if (!trips.length) { setKnowData(null); return; }
    const now = new Date();
    const active = trips.filter((t) => t.status !== "completed");
    const inProgress = active.find((t) => {
      const s = t.start_date && parseISO(t.start_date);
      const e = t.end_date && parseISO(t.end_date);
      return s && e && now >= s && now <= e;
    });
    const upcomingSorted = active
      .filter((t) => t.start_date && parseISO(t.start_date) >= now)
      .sort((a, b) => parseISO(a.start_date) - parseISO(b.start_date));
    const cur = inProgress || upcomingSorted[0] || active[0] || null;
    if (!cur) { setKnowData(null); return; }
    let alive = true;
    const city = (cur.cities || [])[0] || cur.country || "";
    if (!city) { setKnowData(null); return; }
    const cached = getCachedExplore(cur.id, city);
    if (cached?.know?.v === KNOW_VERSION) { setKnowData(cached.know); setKnowLoading(false); setKnowError(false); return; }
    // Second-level cache: saved on the trip itself, so once any device
    // successfully generates this, every device (and every future reload)
    // loads it instantly with no re-fetch.
    // Saved on the trip itself, so every device loads it instantly. Looked up
    // again after two weeks, since entry rules and advisories change.
    const saved = cur.explore_know;
    if (saved && saved.city === city && saved.know?.v === KNOW_VERSION && Date.now() - (saved.know.at || 0) < 14 * 86400000) {
      setKnowData(saved.know);
      setKnowLoading(false);
      setKnowError(false);
      setCachedExplore(cur.id, city, { know: saved.know });
      return;
    }
    setKnowLoading(true); setKnowData(null); setKnowError(false);
    lookupKnowBeforeYouGo({ country: cur.country, city: city.split(",")[0].trim() })
      .then((know) => {
        if (!alive) return;
        setKnowData(know);
        setKnowLoading(false);
        setCachedExplore(cur.id, city, { know });
        ent.Trip.update(cur.id, { explore_know: { city, know, generatedAt: Date.now() } })
          .then((updated) => {
            setTrips((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
          })
          .catch((err) => console.error("Failed to save explore_know to trip:", err));
      })
      .catch((err) => { console.error("Know before you go lookup failed:", err); if (alive) { setKnowLoading(false); setKnowError(true); } });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trips]);

  if (loading) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-border border-t-[#A7773F] rounded-full animate-spin" />
      </div>
    );
  }

  if (selected) {
    return (
      <TripDetail
        trip={selected}
        initialTab={selectedTab}
        initialDate={selectedDate}
        initialAdd={selectedAdd}
        initialEditOpen={autoEditTrip}
        onBack={() => {
          setSelected(null);
          setSelectedDate(null);
          setSelectedAdd(null);
          setAutoEditTrip(false);
          load();
        }}
        onUpdate={(updated) => setSelected(updated)}
      />
    );
  }

  const now = new Date();
  const active = trips.filter((t) => t.status !== "completed");
  const inProgress = active.find((t) => {
    const s = t.start_date && parseISO(t.start_date);
    const e = t.end_date && parseISO(t.end_date);
    return s && e && now >= s && now <= e;
  });
  const upcomingSorted = active
    .filter((t) => t.start_date && parseISO(t.start_date) >= now)
    .sort((a, b) => parseISO(a.start_date) - parseISO(b.start_date));
  const current = inProgress || upcomingSorted[0] || active[0] || null;
  const undated = active.filter((t) => !t.start_date && t.id !== current?.id);
  const upcoming = [...upcomingSorted.filter((t) => t.id !== current?.id), ...undated].slice(0, 6);
  const pastAll = trips.filter((t) => t.status === "completed");

  const q = query.trim().toLowerCase();
  const matches = (t) =>
    !q ||
    t.title?.toLowerCase().includes(q) ||
    t.country?.toLowerCase().includes(q) ||
    (t.cities || []).some((c) => c.toLowerCase().includes(q));
  const searchResults = q ? trips.filter(matches) : [];

  return (
    <div className="max-w-[1200px] 2xl:max-w-[1400px] mx-auto w-full">
      {/* Page header — sticky, sized to match every other page's header */}
      <div className="sticky top-0 z-30 bg-background/95 backdrop-blur-sm" style={{ paddingTop: "1rem" }}>
       <div className="px-4 md:px-8 pb-3">
        <div className="flex items-center justify-between">
          <div className="min-w-0">
            <h1 className="font-heading text-[1.5rem] sm:text-[1.75rem] leading-tight text-foreground font-semibold truncate">Journeys</h1>
            <p className="font-heading italic text-[15px] text-muted-foreground mt-0.5">Where to next.</p>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setShowSearch((s) => !s)}
              className={`w-9 h-9 flex items-center justify-center rounded-full transition-colors ${showSearch ? "bg-secondary text-foreground" : "text-foreground hover:bg-secondary"}`}
            >
              <Search className="w-[18px] h-[18px]" strokeWidth={1.6} />
            </button>
            <button
              onClick={() => setShowAdd(true)}
              className="w-9 h-9 flex items-center justify-center rounded-full bg-[#3A352F] text-[#FAF9F6] hover:opacity-90 transition-opacity"
            >
              <Plus className="w-[18px] h-[18px]" strokeWidth={1.8} />
            </button>
          </div>
        </div>
        {showSearch && (
          <div className="mt-3">
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search journeys…"
              className="w-full bg-card border border-border rounded-xl px-4 py-2 text-[14px] text-foreground outline-none focus:border-ring transition-colors"
            />
          </div>
        )}
       </div>
       <div className="px-4 md:px-8"><div className="h-px bg-border" /></div>
      </div>

      <div className="px-4 md:px-8 pt-4 pb-10 space-y-6">
        {!q && <FollowingSection />}
        {trips.length === 0 ? (
          <div className="text-center py-20">
            <div className="w-16 h-16 rounded-full bg-secondary flex items-center justify-center mx-auto mb-4">
              <Plane className="w-7 h-7 text-muted-foreground" strokeWidth={1.4} />
            </div>
            <h3 className="font-heading text-[17px] text-foreground mb-1">Your next adventure awaits</h3>
            <p className="font-body text-[14px] text-muted-foreground max-w-xs mx-auto">
              Create your first journey and we'll compose a cover worthy of it.
            </p>
            <button onClick={() => setShowAdd(true)} className="mt-5 inline-flex items-center gap-1.5 bg-[#3A352F] text-[#FAF9F6] px-5 py-2.5 rounded-full text-[14px] font-medium hover:opacity-90 transition-opacity">
              <Plus className="w-4 h-4" /> New Journey
            </button>
          </div>
        ) : q ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {searchResults.map((trip) => (
              <JourneyCard
                key={trip.id}
                trip={trip}
                progress={computePlanningProgress(trip)}
                onOpen={() => openTrip(trip, "Itinerary")}
              />
            ))}
          </div>
        ) : (
          <>
            {(
              <>
                {current ? (
                  <>
                    <JourneyHero
                      trip={current}
                      onOpen={() => openTrip(current, "Itinerary")}
                      onCustomize={() => setShowCover(current)}
                      onEditTrip={() => editTrip(current)}
                    />
                    <div className="space-y-6 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-4 lg:items-start">
                      <UpcomingEvent trip={current} onNavigate={(tab, date, add) => openTrip(current, tab, date, add)} />
                      <JourneyProgress trip={current} onNavigate={(tab) => openTrip(current, tab)} />
                    </div>
                    <KnowBeforeYouGo trip={current} know={knowData} loading={knowLoading} error={knowError} />
                  </>
                ) : (
                  <div className="text-center py-16">
                    <p className="font-body text-[14px] text-muted-foreground">No current journey. Create one to begin planning.</p>
                  </div>
                )}
                {(upcoming.length > 0 || pastAll.length > 0) && (
                  <section>
                    <div className="flex items-center justify-between gap-3 mb-3">
                      <h2 className="font-heading text-[18px] text-foreground leading-tight">More journeys</h2>
                      <div className="flex bg-[#ECE6DC] rounded-full p-[3px]" role="tablist">
                        {[["upcoming", "Upcoming", upcoming.length], ["past", "Past", pastAll.length]].map(([k, label, n]) => (
                          <button key={k} role="tab" aria-selected={moreTab === k} onClick={() => setMoreTab(k)}
                            className={`px-3 py-1.5 rounded-full font-body text-[12.5px] transition-colors ${moreTab === k ? "bg-[#3A352F] text-[#FAF9F6]" : "text-muted-foreground"}`}>
                            {label} · {n}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                      {moreTab === "upcoming"
                        ? upcoming.map((trip) => (
                          <JourneyCard key={trip.id} trip={trip} progress={computePlanningProgress(trip)} onOpen={() => openTrip(trip, "Itinerary")} />
                        ))
                        : pastAll.map((trip) => (
                          <PastJourneyCard key={trip.id} trip={trip} onOpen={() => openTrip(trip, "Itinerary")} />
                        ))}
                      {moreTab === "upcoming" && upcoming.length % 2 === 0 && upcoming.length > 0 ? null : moreTab === "upcoming" && (
                        <button onClick={() => setShowAdd(true)} className="aspect-[3/4] rounded-[18px] border border-dashed border-[#CFC5B8] flex flex-col items-center justify-center gap-1 text-muted-foreground font-body text-[12.5px] hover:bg-secondary/40">
                          <Plus className="w-5 h-5" strokeWidth={1.6} /> Plan a trip
                        </button>
                      )}
                    </div>
                    {moreTab === "past" && pastAll.length === 0 && (
                      <p className="font-body text-[13px] text-muted-foreground">Finished trips will show up here.</p>
                    )}
                  </section>
                )}
              </>
            )}
          </>
        )}
      </div>

      <NewJourneySheet open={showAdd} startDate={newStart} onClose={() => { setShowAdd(false); setNewStart(""); }} onCreate={createJourney} />
      <CoverCustomizer
        trip={showCover}
        onClose={() => setShowCover(null)}
        onUpdate={(updated) => {
          setTrips((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
          setShowCover(updated);
        }}
      />
    </div>
  );
}

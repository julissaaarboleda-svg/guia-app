import { useState, useMemo, useEffect, useRef } from "react";
import { HandwriteThumb, pageDate } from "@/components/notes/HandwriteEditor";
import BoardsTab from "@/components/notes/boards/BoardsTab";
import HealthTab from "@/components/notes/HealthTab";
import { cityOf, shortAddress, cleanNote } from "@/lib/places";
import { firstLine } from "@/lib/listInstructions";
import SpotlightTour from "@/components/tour/SpotlightTour";
import { Search, SlidersHorizontal, MoreHorizontal, MapPin, Pin, ChevronDown, ChevronRight, X, Plus, Link2 } from "lucide-react";
import { isToday, isYesterday, format } from "date-fns";
import PostIdeasTile from "@/components/posts/PostIdeasTile";
import CollectionCard, { collectionColor, TILE } from "./CollectionCard";
import PlanTabs from "@/components/PlanTabs";
import PageHeader from "@/components/PageHeader";
import SavedPlacesMap from "./SavedPlacesMap";
import { loadSummaries, placeKey } from "@/lib/community";
import { base44 } from "@/api/base44Client";
import { ent } from "@/lib/freshEntities";
import { COLLECTION_ACCENTS } from "./collectionAccents";
import { iso } from "@/lib/events";

const noteDateLabel = (d) => {
  const date = new Date(d);
  if (isToday(date)) return "Today";
  if (isYesterday(date)) return "Yesterday";
  return format(date, "MMM d");
};

const stripHtml = (html) => {
  const tmp = document.createElement("div");
  tmp.innerHTML = html || "";
  return tmp.textContent || "";
};

// Shown only while the tour runs, in sections that are still empty. Not saved.
function ExampleTag() {
  return <span className="absolute top-2.5 right-3 text-[10.5px] px-2 py-0.5 rounded-full bg-[#EFE8DC] text-[#8A5F2F]">Example</span>;
}
function ExampleCard({ children, tour }) {
  return <div data-tour={tour} className="relative bg-card/80 border border-dashed border-[#CDBFA8] rounded-2xl p-3.5 opacity-80">{children}<ExampleTag /></div>;
}

// Press and hold opens the menu; a normal tap opens the note.
function useHold(onHold) {
  const t = useRef(null);
  const held = useRef(false);
  return (item) => ({
    onTouchStart: () => { held.current = false; t.current = setTimeout(() => { held.current = true; if (navigator.vibrate) navigator.vibrate(10); onHold(item); }, 450); },
    onTouchEnd: () => clearTimeout(t.current),
    onTouchMove: () => clearTimeout(t.current),
    onContextMenu: (e) => { e.preventDefault(); onHold(item); },
    wasHeld: () => { const h = held.current; held.current = false; return h; },
  });
}
const HINT_KEY = "guia-notes-hold-hint";

// Universal Google Maps search link — opens whatever maps app is installed,
// or falls back to the browser. Same approach used for itinerary addresses.
function mapsUrl(address) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}

// Any other city, typed in.
function CityTyper({ onPick }) {
  const [v, setV] = useState("");
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (v.trim()) onPick(v.trim()); }} className="mt-4 flex gap-2">
      <input value={v} onChange={(e) => setV(e.target.value)} placeholder="Another city, e.g. Austin"
        className="flex-1 min-w-0 bg-card border border-border rounded-full px-4 h-10 text-[14px] outline-none" />
      <button type="submit" className="px-4 h-10 rounded-full bg-[#3A352F] text-[#FAF9F6] text-[13px] font-medium">Use</button>
    </form>
  );
}

export default function NotesLanding({
  notes, folders, savedPlaces = [], loading,
  onQuickCapture, onOpenCollection, onOpenNote,
  onNewCollection, onLongPressCollection, onNoteMenu, onNewGroup, notebooksSlot,
  onAddPlace, onPlaceMenu, onPlaceOpen, onPlaceCoords,
  touring = false, tourView = null, socialSlot = null, planTag = null, sharedIn = [], onOpenShared, placesOnly = false,
}) {
  // Remember Notes vs Checklists, so closing a checklist comes back to Checklists.
  const [mapHidden, setMapHidden] = useState(() => { try { return localStorage.getItem("guia-places-map-hidden") === "1"; } catch { return false; } });
  const toggleMap = () => setMapHidden((h) => { const n = !h; try { localStorage.setItem("guia-places-map-hidden", n ? "1" : "0"); } catch { /* private mode */ } return n; });
  const [view, setViewState] = useState(() => {
    if (placesOnly) return "places";
    try {
      const q = new URLSearchParams(window.location.search).get("view"); // ?view=health from Routines or Home
      if (["notes", "checklists", "boards", "health"].includes(q)) return q;
      const v = sessionStorage.getItem("guia-notes-view"); return v === "checklists" || v === "boards" || v === "health" ? v : "notes";
    } catch { return "notes"; }
  }); // "notes" | "checklists" | "boards" | "places"
  const [boardCount, setBoardCount] = useState(0);
  const [healthCount, setHealthCount] = useState(0);
  const [newBoard, setNewBoard] = useState(0);
  const setView = (v) => { setViewState(v); if (!placesOnly) { try { sessionStorage.setItem("guia-notes-view", v); } catch { /* optional */ } } };
  useEffect(() => { if (tourView) { setView(tourView); setQuery(""); } }, [tourView]);
  // Notes and Plan › Saved Places share this screen. Moving between them keeps the same
  // component, so put the right tab back: Places on /places, and never Places on /notes.
  useEffect(() => {
    if (placesOnly) { setViewState("places"); return; }
    setViewState((v) => {
      if (v !== "places") return v;
      try { const s2 = sessionStorage.getItem("guia-notes-view"); return ["checklists", "boards", "health"].includes(s2) ? s2 : "notes"; } catch { return "notes"; }
    });
    setQuery("");
  }, [placesOnly]);
  const [query, setQuery] = useState("");
  const [sortNewest, setSortNewest] = useState(true);
  const [placeFilter, setPlaceFilter] = useState("All");
  const [placeCity, setPlaceCity] = useState("All");
  const [filterOpen, setFilterOpen] = useState(false);
  useEffect(() => {
    if (!filterOpen) return undefined;
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [filterOpen]);

  // Checklist notes already carry note_type "list" — Checklists is purely a
  // filtered view of the same data, not a separate thing to migrate.
  const plainNotes = useMemo(() => notes.filter((n) => n.note_type !== "list"), [notes]);
  const checklistNotes = useMemo(() => notes.filter((n) => n.note_type === "list"), [notes]);

  const visibleFolders = useMemo(
    () => folders.filter((f) => !f.archived).sort((a, b) =>
      (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) ||
      (notes.some((n) => n.folder_id === b.id) ? 1 : 0) - (notes.some((n) => n.folder_id === a.id) ? 1 : 0)),
    [folders, notes]
  );

  // Count everything inside a collection: notes and checklists.
  const countFor = (folderId) => notes.filter((n) => n.folder_id === folderId).length;
  const folderName = (id) => folders.find((f) => f.id === id)?.name;
  const folderColor = (id) => { const f = folders.find((x) => x.id === id); return f ? collectionColor(f) : "#A7773F"; };
  const chipText = (c) => (c === "#7D8A53" ? "#566033" : c === "#A77C81" ? "#8F5F65" : c);
  // The press-and-hold tip shows until it's been used once.
  const [showHint, setShowHint] = useState(() => { try { return !localStorage.getItem(HINT_KEY); } catch { return false; } });
  const openMenu = (n) => { if (showHint) { setShowHint(false); try { localStorage.setItem(HINT_KEY, "1"); } catch { /* optional */ } } onNoteMenu(n); };
  const hold = useHold(openMenu);
  // Checklists have no color setting yet, so each gets a steady brand color from its id.
  const LIST_COLORS = Object.values(COLLECTION_ACCENTS);
  const listColor = (id = "") => LIST_COLORS[[...String(id)].reduce((t, ch) => t + ch.charCodeAt(0), 0) % LIST_COLORS.length];

  const sortNotes = (list) => list.sort((x, y) => new Date(sortNewest ? y.updated_date : x.updated_date) - new Date(sortNewest ? x.updated_date : y.updated_date));
  const searching = !!query.trim();
  const handDate = (n) => { const d = pageDate(n); return d ? new Date(d).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }).toLowerCase() : ""; };
  const matches = (n) => { const q = query.toLowerCase(); return n.title?.toLowerCase().includes(q) || stripHtml(n.content).toLowerCase().includes(q) || (n.note_type === "handwrite" && (handDate(n).includes(q) || "handwritten".includes(q))); };

  const pinned = useMemo(
    () => (searching ? [] : sortNotes(plainNotes.filter((n) => n.pinned))),
    [plainNotes, searching, sortNewest] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const recentAll = useMemo(() => {
    const base = searching ? plainNotes.filter(matches) : plainNotes.filter((n) => !n.pinned && !n.notebook_id);
    return sortNotes([...base]);
  }, [plainNotes, query, sortNewest]); // eslint-disable-line react-hooks/exhaustive-deps
  const [showAllRecent, setShowAllRecent] = useState(false);
  const recent = showAllRecent || searching ? recentAll : recentAll.slice(0, 3);

  const preview = (n) => stripHtml(n.content).replace(/\s+/g, " ").trim();
  const Chip = ({ n }) => {
    const fname = n.folder_id ? folderName(n.folder_id) : null;
    if (!fname) return null;
    const c = folderColor(n.folder_id);
    return <span className="inline-block max-w-full text-[10.5px] font-medium px-2 py-0.5 rounded-full truncate" style={{ background: `${c}1F`, color: chipText(c) }}>{fname}</span>;
  };
  const renderNoteRow = (n, i) => {
    const h = hold(n);
    const text = preview(n);
    return (
      <button key={n.id} type="button" onClick={() => { if (!h.wasHeld()) onOpenNote(n); }}
        onTouchStart={h.onTouchStart} onTouchEnd={h.onTouchEnd} onTouchMove={h.onTouchMove} onContextMenu={h.onContextMenu}
        className={`w-full text-left px-4 py-2.5 hover:bg-secondary/50 transition-colors select-none [-webkit-touch-callout:none] ${i !== 0 ? "border-t border-border/40" : ""}`}>
        {/* Name, then its collection tag, then the date: two lines per note. */}
        <span className="flex items-center gap-2 min-w-0">
          <span className="flex-1 min-w-0 flex items-center gap-1.5">
            <span className="min-w-0 font-heading text-[15px] text-foreground truncate leading-snug">{n.title || "Untitled"}</span>
            {n.folder_id && folderName(n.folder_id) && <span className="flex-shrink-0 max-w-[45%] min-w-0 flex"><Chip n={n} /></span>}
          </span>
          <span className="font-body text-[11px] text-muted-foreground flex-shrink-0">{noteDateLabel(n.updated_date)}</span>
        </span>
        {n.note_type === "handwrite"
          ? <span className="flex items-end justify-between gap-2 mt-1"><span className="font-body text-[12px] text-muted-foreground">Handwritten · {new Date(pageDate(n) || Date.now()).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span><HandwriteThumb note={n} size={36} /></span>
          : text && <span className="block font-body text-[12px] text-muted-foreground mt-0.5 truncate leading-snug">{text}</span>}
      </button>
    );
  };
  const renderPinCard = (n) => {
    const h = hold(n);
    const text = preview(n);
    return (
      <button key={n.id} type="button" onClick={() => { if (!h.wasHeld()) onOpenNote(n); }}
        onTouchStart={h.onTouchStart} onTouchEnd={h.onTouchEnd} onTouchMove={h.onTouchMove} onContextMenu={h.onContextMenu}
        className="text-left bg-card border border-border/60 rounded-2xl p-3 flex flex-col min-w-0 hover:border-[#A7773F]/50 transition-colors select-none [-webkit-touch-callout:none]">
        <span className="font-heading text-[15px] text-foreground truncate leading-snug">{n.title || "Untitled"}</span>
        <span className="font-body text-[12px] text-muted-foreground mt-1 line-clamp-2 leading-snug min-h-[2lh]">{text || noteDateLabel(n.updated_date)}</span>
        <span className="mt-2 min-w-0"><Chip n={n} /></span>
      </button>
    );
  };

  // A list with no name shows its first line ("Sensitive Glow Body Milk") instead of "Untitled".
  const listName = (n) => n.title || firstLine(n.list_note) || "Untitled";
  // The chosen group is remembered too, so coming back keeps your filter.
  const [listGroup, setListGroupState] = useState(() => { try { return sessionStorage.getItem("guia-lists-group") || "all"; } catch { return "all"; } }); // "all" or a collection id
  const setListGroup = (g) => { setListGroupState(g); try { sessionStorage.setItem("guia-lists-group", g); } catch { /* optional */ } };
  const listGroups = useMemo(() => {
    const ids = new Set(checklistNotes.map((n) => n.folder_id).filter(Boolean));
    return folders.filter((f) => ids.has(f.id) && !f.archived);
  }, [checklistNotes, folders]);
  useEffect(() => { if (!loading && listGroup !== "all" && !listGroups.some((f) => f.id === listGroup)) setListGroup("all"); }, [listGroups, listGroup, loading]); // eslint-disable-line react-hooks/exhaustive-deps
  const recentChecklists = useMemo(() => {
    let list = [...checklistNotes];
    if (listGroup !== "all") list = list.filter((n) => n.folder_id === listGroup);
    if (query.trim()) {
      const q = query.toLowerCase();
      list = list.filter((n) => listName(n).toLowerCase().includes(q) || (n.list_items || []).some((it) => String(it.text || "").toLowerCase().includes(q)));
    }
    list.sort((a, b) => new Date(sortNewest ? b.updated_date : a.updated_date) - new Date(sortNewest ? a.updated_date : b.updated_date));
    return list;
  }, [checklistNotes, query, sortNewest, listGroup]); // eslint-disable-line react-hooks/exhaustive-deps
  const isDone = (n) => { const it = n.list_items || []; return it.length > 0 && it.every((x) => x.checked); };
  const folderEmoji = (f) => (f && f.icon_type === "emoji" && f.emoji && !/^https?:/.test(f.emoji) && f.emoji !== "📁" ? f.emoji : "");

  const filteredPlaces = useMemo(() => {
    let list = savedPlaces.filter((p) => (placeFilter === "All" || p.type === placeFilter) && (placeCity === "All" || (cityOf(p.address) || "Other places") === placeCity));
    if (query.trim()) {
      const q = query.toLowerCase();
      list = list.filter((p) => p.name?.toLowerCase().includes(q) || p.type?.toLowerCase().includes(q) || p.address?.toLowerCase().includes(q) || p.notes?.toLowerCase().includes(q));
    }
    list.sort((a, b) => new Date(sortNewest ? b.updated_date : a.updated_date) - new Date(sortNewest ? a.updated_date : b.updated_date));
    return list;
  }, [savedPlaces, query, sortNewest, placeFilter, placeCity]);
  // Community stars beside places with 3+ shared reviews.
  const [community, setCommunity] = useState({});
  const placeIds = savedPlaces.map((p) => p.id).join(",");
  useEffect(() => {
    if (view !== "places" || !savedPlaces.length) return;
    let alive = true;
    loadSummaries(savedPlaces).then((s) => alive && setCommunity(s)).catch(() => {});
    return () => { alive = false; };
  }, [view, placeIds]); // eslint-disable-line react-hooks/exhaustive-deps
  const [placeShut, setPlaceShut] = useState(() => { try { return JSON.parse(localStorage.getItem("guia-places-shut") || "{}"); } catch { return {}; } });
  // City groups start folded so the list stays short; To try / Been there start open.
  const isPlaceShut = (k) => placeShut[k] ?? k.startsWith("city:");
  // A city chip on the map also opens that city's group in the list.
  const openCityGroup = (c) => { if (c === "All") return; const k = `city:${c === "Other" ? "-" : c}`; setPlaceShut((cur) => { const n = { ...cur, [k]: false }; try { localStorage.setItem("guia-places-shut", JSON.stringify(n)); } catch { /* optional */ } return n; }); };
  const togglePlaceGroup = (k) => setPlaceShut((c) => { const n = { ...c, [k]: !(c[k] ?? k.startsWith("city:")) }; try { localStorage.setItem("guia-places-shut", JSON.stringify(n)); } catch { /* optional */ } return n; });
  const placeGroups = useMemo(() => {
    const beenSort = (a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0) || String(b.visited_on || "").localeCompare(String(a.visited_on || ""));
    // With places in more than one city, group by city (not tried first, been there last).
    const byCity = new Map();
    for (const p of filteredPlaces) {
      const c = cityOf(p.address) || "";
      if (!byCity.has(c)) byCity.set(c, []);
      byCity.get(c).push(p);
    }
    const named = [...byCity.keys()].filter(Boolean);
    if (placeCity === "All" && named.length > 1) {
      return [...byCity.entries()]
        .sort(([a, x], [b, y]) => (!a) - (!b) || y.length - x.length || a.localeCompare(b))
        .map(([c, list]) => ({ key: `city:${c || "-"}`, label: c || "Other places", list: [...list.filter((p) => !p.visited), ...list.filter((p) => p.visited).sort(beenSort)] }));
    }
    return [
      { key: "try", label: "To try", list: filteredPlaces.filter((p) => !p.visited) },
      { key: "been", label: "Been there", list: filteredPlaces.filter((p) => p.visited).sort(beenSort) },
    ];
  }, [filteredPlaces, placeCity]);
  const placeCities = useMemo(() => {
    const n = {};
    for (const p of savedPlaces) { const c = cityOf(p.address) || "Other places"; n[c] = (n[c] || 0) + 1; }
    return Object.keys(n).sort((a, b) => (a === "Other places") - (b === "Other places") || n[b] - n[a] || a.localeCompare(b)).map((t) => ({ t, n: n[t] }));
  }, [savedPlaces]);
  const activeFilters = (placeFilter !== "All" ? 1 : 0) + (placeCity !== "All" ? 1 : 0);
  const placeTypes = useMemo(() => {
    const n = {};
    for (const p of savedPlaces) if (p.type) n[p.type] = (n[p.type] || 0) + 1;
    return Object.keys(n).sort((a, b) => (a === "Other") - (b === "Other") || n[b] - n[a] || a.localeCompare(b)).map((t) => ({ t, n: n[t] }));
  }, [savedPlaces]);

  // Typing in the places search also finds NEW places to add, kept to one city.
  const [tripCities, setTripCities] = useState([]);
  useEffect(() => {
    if (view !== "places") return;
    let alive = true;
    ent.Trip.list().then((ts) => {
      if (!alive) return;
      const today = iso(new Date());
      setTripCities([...new Set((ts || []).filter((t) => !t.end_date || t.end_date >= today).flatMap((t) => t.cities || []).map((c) => String(c).split(",")[0].trim()).filter(Boolean))]);
    }).catch(() => {});
    return () => { alive = false; };
  }, [view]);
  const scopeOptions = useMemo(() => {
    const mine = placeCities.map((c) => c.t).filter((c) => c !== "Other places");
    return [...new Set([...mine, ...tripCities])];
  }, [placeCities, tripCities]);
  const [scope, setScopeState] = useState(() => { try { return localStorage.getItem("guia-place-scope") || ""; } catch { return ""; } });
  const setScope = (c) => { setScopeState(c); try { localStorage.setItem("guia-place-scope", c); } catch { /* optional */ } };
  const scopeCity = scope === "Anywhere" ? "" : scope || scopeOptions[0] || "";
  const [scopeOpen, setScopeOpen] = useState(false);
  const [newHits, setNewHits] = useState([]);
  const [newSearching, setNewSearching] = useState(false);
  useEffect(() => {
    const q = query.trim();
    if (view !== "places" || q.length < 2) { setNewHits([]); return; }
    let alive = true;
    setNewSearching(true);
    const t = setTimeout(async () => {
      try {
        const { predictions } = await base44.integrations.Core.SearchPlacesAutocomplete({ input: q, kind: "place", city: scopeCity });
        const have = new Set(savedPlaces.map((p) => p.place_id).filter(Boolean));
        if (alive) setNewHits((predictions || []).filter((h) => !have.has(h.placeId)));
      } catch { if (alive) setNewHits([]); }
      finally { if (alive) setNewSearching(false); }
    }, 350);
    return () => { alive = false; clearTimeout(t); };
  }, [query, scopeCity, view]); // eslint-disable-line react-hooks/exhaustive-deps

  const viewCount = view === "notes" ? plainNotes.length : view === "checklists" ? checklistNotes.length : view === "boards" ? boardCount : view === "health" ? healthCount : savedPlaces.length;
  const countWord = { notes: ["note", "notes"], checklists: ["checklist", "checklists"], boards: ["board", "boards"], places: ["place", "places"], health: ["check-in", "check-ins"] }[view];
  const addLabel = { notes: "Note", checklists: "Checklist", boards: "Board", places: "Place" }[view];
  const onAdd = () => (view === "notes" ? onQuickCapture() : view === "checklists" ? onQuickCapture("list") : view === "boards" ? setNewBoard((n) => n + 1) : onAddPlace({ link: true }));

  // The same header as every other tab: title, italic line, count on the right.
  const countEl = !loading && view !== "health" ? <span className="font-body text-[12px] text-muted-foreground">{viewCount} {viewCount === 1 ? countWord[0] : countWord[1]}</span> : null;
  return (
    <>
    {placesOnly
      ? <PageHeader title="Plan" subtitle="Everything you're working toward." actions={countEl} />
      : <PageHeader title="Notes" subtitle="Capture, plan and keep what matters." actions={countEl} />}
    <div className="px-4 md:px-8 pb-8 max-w-[1200px] 2xl:max-w-[1400px] mx-auto w-full space-y-3" style={{ paddingTop: "0.75rem" }}>
      {placesOnly ? (
        <PlanTabs active="places" />
      ) : (
        <>

      {/* Notes or Checklists */}
      <div data-tour="notes-toggle" className="flex gap-1.5 overflow-x-auto no-scrollbar">
        {[
          { id: "notes", label: "Notes" },
          { id: "checklists", label: "Checklists" },
          { id: "boards", label: "Boards" },
          { id: "health", label: "Health" },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setView(t.id)}
            className={`px-3.5 py-1.5 rounded-full font-body text-[12.5px] font-medium whitespace-nowrap flex-shrink-0 transition-colors ${
              view === t.id ? "border border-[#3A352F] bg-[#3A352F] text-[#FAF9F6]" : "border border-border bg-card text-muted-foreground hover:text-foreground"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

        </>
      )}

      {/* Search, sort, add */}
      {view !== "health" && <div className="flex items-center gap-2">
        <div data-tour="notes-search" className="flex-1 min-w-0 flex items-center gap-2 bg-card border border-border rounded-full px-4 h-10">
          <Search className="w-4 h-4 text-muted-foreground flex-shrink-0" strokeWidth={1.6} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={view === "places" ? "Search or add…" : view === "checklists" ? "Search checklists…" : view === "boards" ? "Search boards…" : "Search notes…"}
            className="flex-1 min-w-0 bg-transparent text-[14px] text-foreground outline-none placeholder:text-muted-foreground"
          />
        </div>
        {view === "places" && query.trim() ? (
          <button onClick={() => setScopeOpen(true)} aria-label="Choose the city to search"
            className="h-10 px-3 rounded-full bg-[#3A352F] text-[#FAF9F6] font-body text-[12.5px] flex-shrink-0 inline-flex items-center gap-1 max-w-[132px]">
            <MapPin className="w-3.5 h-3.5 flex-shrink-0" strokeWidth={1.8} />
            <span className="truncate">{scopeCity || "Anywhere"}</span>
            <ChevronDown className="w-3 h-3 flex-shrink-0" />
          </button>
        ) : view !== "boards" && <button
          onClick={() => (view === "places" ? setFilterOpen(true) : setSortNewest((s) => !s))}
          aria-label={view === "places" ? "Filter places" : sortNewest ? "Sorted newest first" : "Sorted oldest first"}
          title={view === "places" ? "Filter" : sortNewest ? "Newest first" : "Oldest first"}
          className={`relative w-10 h-10 flex items-center justify-center rounded-full border border-border bg-card flex-shrink-0 ${view === "places" && activeFilters ? "text-[#A7773F]" : "text-foreground"}`}
        >
          <SlidersHorizontal className="w-4 h-4" strokeWidth={1.6} />
          {view === "places" && activeFilters > 0 && <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#3A352F] text-white text-[9.5px] flex items-center justify-center">{activeFilters}</span>}
        </button>}
        <button
          data-tour="notes-new"
          onClick={onAdd}
          aria-label={view === "places" ? "Paste a TikTok, Instagram or Maps link" : `New ${addLabel.toLowerCase()}`}
          title={view === "places" ? "Paste a link" : undefined}
          className={view === "places" ? "w-10 h-10 rounded-full border border-border bg-card text-foreground flex-shrink-0 inline-flex items-center justify-center" : "h-10 pl-3 pr-4 rounded-full bg-[#3A352F] text-white font-body text-[13px] font-medium flex-shrink-0 whitespace-nowrap inline-flex items-center gap-1 hover:opacity-90 transition-opacity"}
        >
          {view === "places"
            ? <Link2 className="w-4 h-4" strokeWidth={1.6} />
            : <><Plus className="w-3.5 h-3.5" strokeWidth={1.75} /> New</>}
        </button>
      </div>}

      {view === "health" && <HealthTab onCount={setHealthCount} />}

      {view === "boards" && <BoardsTab query={query} newSignal={newBoard} onCount={setBoardCount} />}

      {/* ---------------- NOTES VIEW ---------------- */}
      {view === "notes" && (
        <>
          {!searching && notebooksSlot}
          <section className="space-y-2.5 pt-1">
            <div className="flex items-end justify-between">
              <h2 className="font-heading text-[17px] text-foreground leading-tight">Collections</h2>
            </div>
            {loading ? (
              <div className="flex gap-2 overflow-hidden">
                {[0, 1, 2, 3].map((i) => <div key={i} className={`${TILE} aspect-square rounded-2xl bg-card border border-border/50 animate-pulse`} />)}
              </div>
            ) : (
              <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-6 px-6 md:mx-0 md:px-0 md:flex-wrap pb-0.5">
                <PostIdeasTile />
                {visibleFolders.map((f) => (
                  <CollectionCard key={f.id} folder={f} count={countFor(f.id)} onOpen={onOpenCollection} onLongPress={onLongPressCollection} compact />
                ))}
                <button onClick={onNewCollection} className={`${TILE} flex flex-col text-center`}>
                  <span className="w-full aspect-square rounded-2xl border border-dashed border-[#CDBFA8] bg-card/40 text-[#A7773F] hover:bg-card transition-colors flex items-center justify-center"><Plus className="w-5 h-5" /></span>
                  <span className="block font-body text-[12.5px] text-[#A7773F] pt-1.5 leading-tight">New</span>
                </button>
              </div>
            )}
          </section>


          {pinned.length > 0 && (
            <section className="space-y-2.5 pt-2">
              <h2 className="font-heading text-[17px] text-foreground leading-tight inline-flex items-center gap-1.5"><Pin className="w-3.5 h-3.5 text-[#A7773F]" strokeWidth={1.8} /> Pinned</h2>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">{pinned.map(renderPinCard)}</div>
            </section>
          )}

          <section className="space-y-2.5 pt-2">
            <div className="flex items-end justify-between">
              <h2 className="font-heading text-[17px] text-foreground leading-tight">{searching ? "Results" : pinned.length ? "Recent" : "Recent notes"}</h2>
              {!searching && recentAll.length > 0 && <span className="font-body text-[12px] text-muted-foreground">{recentAll.length}</span>}
            </div>
            {loading ? (
              <div className="bg-card border border-border/60 rounded-2xl overflow-hidden">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="h-[62px] border-t border-border/40 first:border-t-0 animate-pulse" />
                ))}
              </div>
            ) : recent.length === 0 && touring ? (
              <ExampleCard tour="notes-recent">
                <p className="font-heading text-[16px] text-foreground">Gift ideas</p>
                <p className="font-body text-[12.5px] text-muted-foreground mt-0.5">Candle for Mom, the blue scarf, a book for Ana…</p>
              </ExampleCard>
            ) : recent.length === 0 ? (
              <div data-tour="notes-recent" className="bg-card border border-border/60 rounded-2xl py-8 text-center">
                <p className="font-heading text-base text-foreground">{query ? "No notes match your search." : pinned.length ? "Everything else is pinned." : "Write your first note"}</p>
                {!query && !pinned.length && <button type="button" onClick={() => onQuickCapture()} className="mt-3 px-4 py-1.5 rounded-full border border-[#A7773F] text-[#8A5F2F] text-[12.5px]">New note</button>}
              </div>
            ) : (
              <div data-tour="notes-recent" className="bg-card border border-border/60 rounded-2xl overflow-hidden">
                {recent.map(renderNoteRow)}
                {!searching && recentAll.length > 3 && (
                  <button onClick={() => setShowAllRecent((v) => !v)} className="w-full border-t border-border/40 px-4 py-2.5 text-left font-body text-[12px] font-medium text-[#A7773F]">
                    {showAllRecent ? "Show less" : `Show ${recentAll.length - 3} more`}
                  </button>
                )}
              </div>
            )}
          </section>
          {showHint && !loading && plainNotes.length > 0 && (
            <p className="text-center font-body text-[11.5px] text-muted-foreground pt-1">Press and hold a note or collection to pin, move or edit it</p>
          )}
        </>
      )}

      {/* ---------------- CHECKLISTS VIEW ---------------- */}
      {view === "checklists" && (
        <>
          {/* Group lists by collection: All, each collection with lists, and + New. */}
          {!loading && checklistNotes.length > 0 && (
            <div data-tour="notes-list-groups" className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-4 px-4 md:mx-0 md:px-0">
              {listGroups.length > 0 && [{ id: "all", name: "All" }, ...listGroups].map((f) => (
                <button key={f.id} type="button" onClick={() => setListGroup(f.id)}
                  className={`px-3 py-1 rounded-full font-body text-[12px] whitespace-nowrap flex-shrink-0 border ${listGroup === f.id ? "border-[#A7773F]/30 bg-[#A7773F]/12 text-foreground" : "border-border bg-card text-muted-foreground"}`}>
                  {folderEmoji(f) ? `${folderEmoji(f)} ` : ""}{f.name}
                </button>
              ))}
              <button type="button" onClick={() => onNewGroup?.([])}
                className="px-3 py-1 rounded-full font-body text-[12px] whitespace-nowrap flex-shrink-0 border border-dashed border-[#CDBFA8] text-[#A7773F]">
                {listGroups.length ? "+ New" : "+ Group your lists"}
              </button>
            </div>
          )}
          {sharedIn.length > 0 && !query && (
            <div className="space-y-2.5">
              <h2 className="font-heading text-[17px] text-foreground leading-tight">Shared with you</h2>
              {sharedIn.map((l) => {
                const items = l.list_items || [];
                const done = items.filter((it) => it.checked).length;
                return (
                  <button key={l.key} onClick={() => onOpenShared?.(l)} className="w-full bg-card border border-border/60 rounded-2xl p-3.5 text-left" style={{ borderLeft: "4px solid #A77C81" }}>
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="font-heading text-[16px] text-foreground truncate leading-snug">{l.title}</p>
                      <span className="font-body text-[11px] text-muted-foreground flex-shrink-0">{done} of {items.length}</span>
                    </div>
                    <p className="font-body text-[12px] text-muted-foreground mt-0.5">Shared by {l.owner?.first || l.owner?.name || "a friend"}</p>
                  </button>
                );
              })}
              <h2 className="font-heading text-[17px] text-foreground leading-tight pt-2">Your lists</h2>
            </div>
          )}
          {loading ? (
            <div className="bg-card border border-border/60 rounded-2xl overflow-hidden">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-[62px] border-t border-border/40 first:border-t-0 animate-pulse" />
              ))}
            </div>
          ) : recentChecklists.length === 0 && touring ? (
            <ExampleCard tour="notes-checklists">
              <p className="font-heading text-[16px] text-foreground">Grocery run</p>
              <p className="font-body text-[11px] text-muted-foreground mt-0.5">1 of 4</p>
              <div className="h-1 rounded-full bg-[#EFE9DF] overflow-hidden mt-2"><div className="h-full w-1/4 rounded-full bg-[#8F7E74]" /></div>
              <p className="font-body text-[12.5px] text-foreground mt-2">○ Eggs · ○ Spinach · ○ Oat milk</p>
            </ExampleCard>
          ) : recentChecklists.length === 0 ? (
            <div data-tour="notes-checklists" className="bg-card border border-border/60 rounded-2xl py-8 text-center">
              <p className="font-body text-[14px] text-[#7C7A76]">
                {query ? "No checklists match your search." : "Start a list, or import one from a recipe"}
              </p>
              {!query && <button type="button" onClick={() => onQuickCapture("list")} className="mt-3 px-4 py-1.5 rounded-full border border-[#A7773F] text-[#8A5F2F] text-[12.5px]">New list</button>}
            </div>
          ) : (
            <div data-tour="notes-checklists" className="space-y-2.5">
              {[["", recentChecklists.filter((n) => !isDone(n))], ["Done", recentChecklists.filter(isDone)]].map(([label, group]) => group.length > 0 && (
                <div key={label || "open"} className="space-y-2">
                  {label && <h2 className="font-heading text-[17px] text-foreground leading-tight pt-2">{label}</h2>}
                  {group.map((n) => {
                    const items = n.list_items || [];
                    const done = items.filter((it) => it.checked).length;
                    const pct = items.length ? Math.round((done / items.length) * 100) : 0;
                    const complete = isDone(n);
                    const left = items.filter((it) => !it.checked);
                    const lc = listColor(n.id);
                    const h = hold(n);
                    return (
                      <button key={n.id} type="button" onClick={() => { if (!h.wasHeld()) onOpenNote(n); }}
                        onTouchStart={h.onTouchStart} onTouchEnd={h.onTouchEnd} onTouchMove={h.onTouchMove} onContextMenu={h.onContextMenu}
                        className={`w-full text-left bg-card border border-border/60 rounded-2xl px-3.5 py-3 select-none [-webkit-touch-callout:none] hover:border-[#A7773F]/40 transition-colors ${complete ? "opacity-60" : ""}`}>
                        <span className="flex items-center gap-2 min-w-0">
                          <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: lc }} />
                          <span className="flex-1 min-w-0 flex items-center gap-1.5">
                            <span className="min-w-0 font-heading text-[16px] text-foreground truncate leading-snug">{listName(n)}</span>
                            {listGroup === "all" && n.folder_id && folderName(n.folder_id) && <span className="flex-shrink-0 max-w-[45%] min-w-0 flex"><Chip n={n} /></span>}
                          </span>
                          <span className={`font-body text-[11px] flex-shrink-0 ${complete ? "text-[#566033]" : "text-muted-foreground"}`}>{n.shared_with?.length ? "Shared · " : ""}{complete ? "All done ✓" : `${done} of ${items.length}`}</span>
                          {n.cover_url && <img src={n.cover_url} alt="" className="w-11 h-11 rounded-xl object-cover flex-shrink-0 -my-1" />}
                        </span>
                        {!complete && items.length > 0 && (
                          <span className="block h-[3px] rounded-full bg-[#EFE9DF] overflow-hidden mt-2">
                            <span className="block h-full rounded-full" style={{ width: `${pct}%`, background: lc }} />
                          </span>
                        )}
                        {!complete && (left.length ? (
                          <span className="block mt-1.5 space-y-0.5">
                            {left.slice(0, 2).map((it, k) => (
                              <span key={k} className="font-body text-[12.5px] flex items-center gap-1.5 min-w-0"><span className="w-3 h-3 rounded-full border-[1.5px] border-muted-foreground/40 flex-shrink-0" /><span className="truncate text-foreground/85">{it.text}</span></span>
                            ))}
                          </span>
                        ) : <span className="block font-body text-[12.5px] mt-1.5 text-muted-foreground">Empty list</span>)}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
          {!touring && !loading && checklistNotes.length > 0 && <SpotlightTour id="lists" ready />}
          {showHint && !loading && checklistNotes.length > 0 && (
            <p className="text-center font-body text-[11.5px] text-muted-foreground pt-1">Press and hold a checklist to rename, share, move or delete it</p>
          )}
        </>
      )}

      {/* ---------------- SAVED PLACES VIEW ---------------- */}
      {view === "places" && (
        <>
          {!query && socialSlot}
          {!loading && !query.trim() && filteredPlaces.length > 0 && (
            <div>
              <div className="flex items-center justify-between px-0.5 pt-1 pb-1.5">
                <span className="text-[10.5px] tracking-[0.16em] uppercase text-muted-foreground">Map</span>
                <button type="button" onClick={toggleMap} className="text-[12px] text-muted-foreground hover:text-foreground" aria-expanded={!mapHidden}>{mapHidden ? "Show map" : "Hide map"}</button>
              </div>
              {!mapHidden && <SavedPlacesMap places={filteredPlaces} onOpen={(p) => (onPlaceOpen ? onPlaceOpen(p) : onPlaceMenu(p))} onCoords={onPlaceCoords} onCity={openCityGroup} />}
            </div>
          )}
          {activeFilters > 0 && (
            <div className="flex gap-1.5 flex-wrap">
              {[[placeCity, () => setPlaceCity("All")], [placeFilter, () => setPlaceFilter("All")]].filter(([v]) => v !== "All").map(([v, clear]) => (
                <button key={v} onClick={clear} aria-label={`Remove ${v} filter`}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[12px] font-medium bg-[#F3E8D6] text-[#8A5F27] border border-[#E6D3B0]">
                  {v} <X className="w-3 h-3" strokeWidth={2} />
                </button>
              ))}
            </div>
          )}
          {filterOpen && (
            <div className="fixed inset-0 z-[70] bg-black/30 flex items-end md:items-center justify-center" onClick={() => setFilterOpen(false)}>
              <div onClick={(e) => e.stopPropagation()} className="w-full md:max-w-md bg-background rounded-t-3xl md:rounded-3xl max-h-[85dvh] overflow-y-auto overscroll-contain px-5 pt-4" style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 20px)" }}>
                <div className="flex items-center justify-between">
                  <h2 className="font-heading text-[20px] text-foreground">Filter places</h2>
                  {(activeFilters > 0 || !sortNewest) && <button onClick={() => { setPlaceCity("All"); setPlaceFilter("All"); setSortNewest(true); }} className="text-[13px] text-[#A7773F]">Clear</button>}
                </div>
                {[
                  ["City", [{ t: "All", n: savedPlaces.length }, ...placeCities], placeCity, setPlaceCity],
                  ["Type", [{ t: "All", n: null }, ...placeTypes], placeFilter, setPlaceFilter],
                ].filter(([, opts]) => opts.length > 2).map(([label, opts, cur, set]) => (
                  <div key={label}>
                    <p className="text-[10.5px] font-semibold tracking-[0.14em] uppercase text-muted-foreground mt-4 mb-2">{label}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {opts.map(({ t, n }) => (
                        <button key={t} onClick={() => set(t)}
                          className={`px-3 py-1.5 rounded-full text-[12.5px] border ${cur === t ? "bg-[#F3E8D6] text-[#8A5F27] border-[#E6D3B0]" : "border-border text-muted-foreground"}`}>
                          {t}{n != null && <span className="opacity-60 ml-1">{n}</span>}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                <p className="text-[10.5px] font-semibold tracking-[0.14em] uppercase text-muted-foreground mt-4 mb-2">Sort</p>
                <div className="flex gap-1.5">
                  {[[true, "Newest first"], [false, "Oldest first"]].map(([v, l]) => (
                    <button key={l} onClick={() => setSortNewest(v)} className={`px-3 py-1.5 rounded-full text-[12.5px] border ${sortNewest === v ? "bg-[#F3E8D6] text-[#8A5F27] border-[#E6D3B0]" : "border-border text-muted-foreground"}`}>{l}</button>
                  ))}
                </div>
                <button onClick={() => setFilterOpen(false)} className="w-full mt-5 bg-[#3A352F] text-[#FAF9F6] py-3 rounded-full text-sm font-medium">
                  Show {filteredPlaces.length} {filteredPlaces.length === 1 ? "place" : "places"}
                </button>
              </div>
            </div>
          )}
          {query.trim() && !loading && (
            <p className="text-[10.5px] tracking-[0.12em] uppercase text-muted-foreground px-1 -mb-1">Your saved places</p>
          )}
          {loading ? (
            <div className="bg-card border border-border/60 rounded-2xl overflow-hidden">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-[62px] border-t border-border/40 first:border-t-0 animate-pulse" />
              ))}
            </div>
          ) : filteredPlaces.length === 0 && touring ? (
            <ExampleCard tour="notes-places">
              <div className="flex items-center gap-3">
                <span className="w-11 h-11 rounded-xl bg-[#E3D6C3] flex items-center justify-center flex-shrink-0"><MapPin className="w-4 h-4 text-[#A7773F]" strokeWidth={1.8} /></span>
                <div className="min-w-0"><p className="font-heading text-[16px] text-foreground">A café to try</p><p className="font-body text-[12px] text-muted-foreground">Café · saved from a TikTok link</p></div>
              </div>
            </ExampleCard>
          ) : filteredPlaces.length === 0 && query.trim() ? (
            <p className="font-body text-[12.5px] text-muted-foreground px-1">None of your saved places match.</p>
          ) : filteredPlaces.length === 0 ? (
            <div data-tour="notes-places" className="bg-card border border-border/60 rounded-2xl py-8 text-center">
              <p className="font-body text-[14px] text-[#7C7A76]">
                {query ? "None of your saved places match." : "Save a spot from a TikTok, Instagram or Maps link"}
              </p>
              {!query && <button type="button" onClick={onAddPlace} className="mt-3 px-4 py-1.5 rounded-full border border-[#A7773F] text-[#8A5F2F] text-[12.5px]">Save a place</button>}
            </div>
          ) : (
            <div data-tour="notes-places" className="bg-card border border-border/60 rounded-2xl overflow-hidden">
              {placeGroups.filter((g) => g.list.length).map((g, gi) => (
                <div key={g.key} className={gi ? "border-t border-border/60" : ""}>
                  <button onClick={() => togglePlaceGroup(g.key)} aria-expanded={!isPlaceShut(g.key)}
                    className="w-full flex items-center gap-1.5 px-4 py-2.5 text-left">
                    {isPlaceShut(g.key) ? <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" strokeWidth={1.5} /> : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" strokeWidth={1.5} />}
                    <span className="font-heading text-[15px] text-foreground">{g.label}</span><span className="text-[12px] text-muted-foreground">· {g.list.length}</span>
                  </button>
                  {!isPlaceShut(g.key) && g.list.map((p) => { const note = (p.visited && p.review) || cleanNote(p.notes); const grouped = g.key.startsWith("city:"); return (
                    <div key={p.id} className={`flex items-start gap-3 py-2.5 px-4 border-t border-border/40 ${grouped && p.visited ? "opacity-60" : ""}`}>
                      <button type="button" onClick={() => (onPlaceOpen ? onPlaceOpen(p) : onPlaceMenu(p))} aria-label={`Open ${p.name || "place"}`}
                        className="w-11 h-11 rounded-xl bg-[#A7773F1F] flex items-center justify-center flex-shrink-0 overflow-hidden">
                        {p.photo_url ? <img src={p.photo_url} alt="" className="w-full h-full object-cover" /> : <MapPin className="w-4 h-4 text-[#A7773F]" strokeWidth={1.8} />}
                      </button>
                      <button onClick={() => (onPlaceOpen ? onPlaceOpen(p) : onPlaceMenu(p))} className="flex-1 min-w-0 text-left">
                        <p className="font-heading text-[15px] text-foreground leading-snug line-clamp-2">{p.name || "Untitled place"}</p>
                        <p className="font-body text-[12px] text-muted-foreground mt-0.5 truncate">
                          {p.visited && Number(p.rating) > 0 && <span className="text-[#A7773F] tracking-[1px] mr-1.5">{"★".repeat(p.rating)}<span className="text-[#D9CBB3]">{"★".repeat(5 - p.rating)}</span></span>}
                          {[p.type, grouped ? shortAddress(p.address) : p.address].filter(Boolean).join(" · ")}
                          {(() => { const c = community[placeKey(p)]; return c && c.count >= 3 && c.avg > 0 ? <span className="text-[#8A5F27]"> · ★ {c.avg.toFixed(1)}</span> : null; })()}
                        </p>
                        {note && <p className="font-heading italic text-[12.5px] text-foreground/80 mt-0.5 truncate">{note}</p>}
                        {(() => { const tag = planTag?.(p); return tag ? <span className="inline-block mt-1 text-[11px] rounded-full px-2 py-0.5 bg-[#F3EDE6] text-[#8A5F27]">{tag}</span> : null; })()}
                      </button>
                      {(p.maps_url || p.address) && (
                        <a
                          href={p.maps_url || mapsUrl(p.address)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-8 h-8 flex items-center justify-center text-[#A7773F] hover:text-[#8A5F2E] transition-colors flex-shrink-0"
                          title="Directions" aria-label={`Directions to ${p.name || "this place"}`}
                        >
                          <MapPin className="w-[17px] h-[17px]" strokeWidth={1.7} />
                        </a>
                      )}
                      <button
                        onClick={() => onPlaceMenu(p)}
                        className="w-8 h-8 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors flex-shrink-0"
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </button>
                    </div>
                  ); })}
                </div>
              ))}
            </div>
          )}
          {query.trim().length >= 2 && (
            <>
              <p className="text-[10.5px] tracking-[0.12em] uppercase text-muted-foreground px-1 -mb-1">
                Add a new place{scopeCity ? ` in ${scopeCity}` : ""}
              </p>
              <div className="bg-card border border-border/60 rounded-2xl overflow-hidden">
                {newSearching && newHits.length === 0 ? (
                  <p className="px-4 py-3 font-body text-[12.5px] text-muted-foreground">Searching…</p>
                ) : newHits.length === 0 ? (
                  <p className="px-4 py-3 font-body text-[12.5px] text-muted-foreground">
                    Nothing found{scopeCity ? ` in ${scopeCity}` : ""}.{scopeCity && <button onClick={() => setScope("Anywhere")} className="ml-1 text-[#A7773F]">Search anywhere</button>}
                  </p>
                ) : newHits.map((h, i) => (
                  <button key={h.placeId} onClick={() => onAddPlace(h)}
                    className={`w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-secondary/40 ${i ? "border-t border-border/40" : ""}`}>
                    <span className="flex-1 min-w-0">
                      <span className="block font-body text-[14px] text-foreground truncate">{h.name || h.description}</span>
                      {h.secondary && <span className="block font-body text-[11.5px] text-muted-foreground truncate">{h.secondary}</span>}
                    </span>
                    <span className="w-8 h-8 rounded-full bg-[#3A352F] text-[#FAF9F6] flex items-center justify-center flex-shrink-0" aria-label={`Save ${h.name || "place"}`}>
                      <Plus className="w-4 h-4" strokeWidth={2} />
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
          {scopeOpen && (
            <div className="fixed inset-0 z-[70] bg-black/30 flex items-end md:items-center justify-center" onClick={() => setScopeOpen(false)}>
              <div onClick={(e) => e.stopPropagation()} className="w-full md:max-w-md bg-background rounded-t-3xl md:rounded-3xl px-5 pt-4" style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 20px)" }}>
                <h2 className="font-heading text-[20px] text-foreground">Search in</h2>
                <p className="font-body text-[12.5px] text-muted-foreground mt-0.5">New places will come from this city.</p>
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {[...scopeOptions, "Anywhere"].map((c) => {
                    const on = (c === "Anywhere" && !scopeCity) || c === scopeCity;
                    return (
                      <button key={c} onClick={() => { setScope(c); setScopeOpen(false); }}
                        className={`px-3 py-1.5 rounded-full text-[13px] border ${on ? "bg-[#3A352F] text-[#FAF9F6] border-[#3A352F]" : "border-border text-foreground"}`}>
                        {c}
                      </button>
                    );
                  })}
                </div>
                <CityTyper onPick={(c) => { setScope(c); setScopeOpen(false); }} />
              </div>
            </div>
          )}
        </>
      )}
    </div>
    </>
  );
}

import { useState, useMemo, useEffect } from "react";
import { cityOf, shortAddress, cleanNote } from "@/lib/places";
import { firstLine } from "@/lib/listInstructions";
import { Search, SlidersHorizontal, FileText, MoreHorizontal, MapPin, Pin, ChevronDown, ChevronRight, X } from "lucide-react";
import { isToday, isYesterday, format } from "date-fns";
import CollectionCard from "./CollectionCard";
import { accentHex, COLLECTION_ACCENTS } from "./collectionAccents";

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

// Universal Google Maps search link — opens whatever maps app is installed,
// or falls back to the browser. Same approach used for itinerary addresses.
function mapsUrl(address) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}

export default function NotesLanding({
  notes, folders, savedPlaces = [], loading,
  onQuickCapture, onOpenCollection, onOpenNote,
  onNewCollection, onLongPressCollection, onNoteMenu,
  onAddPlace, onPlaceMenu, onPlaceOpen,
  touring = false, tourView = null, socialSlot = null, sharedIn = [], onOpenShared,
}) {
  const [view, setView] = useState("notes"); // "notes" | "checklists" | "places"
  useEffect(() => { if (tourView) { setView(tourView); setQuery(""); } }, [tourView]);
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
      (plainNotes.some((n) => n.folder_id === b.id) ? 1 : 0) - (plainNotes.some((n) => n.folder_id === a.id) ? 1 : 0)),
    [folders, plainNotes]
  );

  const countFor = (folderId) => plainNotes.filter((n) => n.folder_id === folderId).length;
  const folderName = (id) => folders.find((f) => f.id === id)?.name;
  const folderColor = (id) => { const f = folders.find((x) => x.id === id); return f ? accentHex(f.accent_color) : "#A7773F"; };
  // Checklists have no color setting yet, so each gets a steady brand color from its id.
  const LIST_COLORS = Object.values(COLLECTION_ACCENTS);
  const listColor = (id = "") => LIST_COLORS[[...String(id)].reduce((t, ch) => t + ch.charCodeAt(0), 0) % LIST_COLORS.length];

  const sortNotes = (list) => list.sort((x, y) => new Date(sortNewest ? y.updated_date : x.updated_date) - new Date(sortNewest ? x.updated_date : y.updated_date));
  const searching = !!query.trim();
  const matches = (n) => { const q = query.toLowerCase(); return n.title?.toLowerCase().includes(q) || stripHtml(n.content).toLowerCase().includes(q); };

  const pinned = useMemo(
    () => (searching ? [] : sortNotes(plainNotes.filter((n) => n.pinned))),
    [plainNotes, searching, sortNewest] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const recentAll = useMemo(() => {
    const base = searching ? plainNotes.filter(matches) : plainNotes.filter((n) => !n.pinned);
    return sortNotes([...base]);
  }, [plainNotes, query, sortNewest]); // eslint-disable-line react-hooks/exhaustive-deps
  const [showAllRecent, setShowAllRecent] = useState(false);
  const recent = showAllRecent || searching ? recentAll : recentAll.slice(0, 3);

  const renderNoteRow = (n, i) => {
    const fname = n.folder_id ? folderName(n.folder_id) : null;
    const preview = stripHtml(n.content).replace(/\s+/g, " ").trim();
    return (
      <div key={n.id} className={`flex items-start transition-colors ${i !== 0 ? "border-t border-border/40" : ""}`}>
        <button onClick={() => onOpenNote(n)} className="flex-1 min-w-0 py-3 pl-4 pr-2 flex items-start gap-3 text-left hover:bg-secondary/50 transition-colors">
          <span className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5" style={{ background: `${n.folder_id ? folderColor(n.folder_id) : "#A7773F"}1F` }}>
            <FileText className="w-[17px] h-[17px]" style={{ color: n.folder_id ? folderColor(n.folder_id) : "#A7773F" }} strokeWidth={1.5} />
          </span>
          <div className="flex-1 min-w-0">
            <p className="font-heading text-[16px] text-foreground truncate leading-snug">{n.title || "Untitled"}</p>
            {preview && <p className="font-body text-[12.5px] text-muted-foreground mt-0.5 line-clamp-1 leading-snug">{preview}</p>}
            <div className="flex items-center gap-1.5 mt-1.5 min-w-0">
              {n.pinned && <Pin className="w-3 h-3 text-[#A7773F] flex-shrink-0" strokeWidth={1.8} />}
              <span className="font-body text-[11px] text-muted-foreground flex-shrink-0">{noteDateLabel(n.updated_date)}</span>
              {fname && <span className="text-[10.5px] font-medium px-2 py-0.5 rounded-full truncate" style={{ background: `${folderColor(n.folder_id)}1F`, color: folderColor(n.folder_id) === "#7D8A53" ? "#566033" : folderColor(n.folder_id) === "#A77C81" ? "#8F5F65" : folderColor(n.folder_id) }}>{fname}</span>}
            </div>
          </div>
        </button>
        <button onClick={() => onNoteMenu(n)} aria-label="Note options" className="w-8 h-8 mt-2 mr-2 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors flex-shrink-0">
          <MoreHorizontal className="w-4 h-4" />
        </button>
      </div>
    );
  };

  const recentChecklists = useMemo(() => {
    let list = [...checklistNotes];
    if (query.trim()) {
      const q = query.toLowerCase();
      list = list.filter((n) => n.title?.toLowerCase().includes(q));
    }
    list.sort((a, b) => new Date(sortNewest ? b.updated_date : a.updated_date) - new Date(sortNewest ? a.updated_date : b.updated_date));
    return list;
  }, [checklistNotes, query, sortNewest]);

  const filteredPlaces = useMemo(() => {
    let list = savedPlaces.filter((p) => (placeFilter === "All" || p.type === placeFilter) && (placeCity === "All" || (cityOf(p.address) || "Other places") === placeCity));
    if (query.trim()) {
      const q = query.toLowerCase();
      list = list.filter((p) => p.name?.toLowerCase().includes(q) || p.type?.toLowerCase().includes(q) || p.address?.toLowerCase().includes(q) || p.notes?.toLowerCase().includes(q));
    }
    list.sort((a, b) => new Date(sortNewest ? b.updated_date : a.updated_date) - new Date(sortNewest ? a.updated_date : b.updated_date));
    return list;
  }, [savedPlaces, query, sortNewest, placeFilter, placeCity]);
  const [placeShut, setPlaceShut] = useState(() => { try { return JSON.parse(localStorage.getItem("guia-places-shut") || "{}"); } catch { return {}; } });
  const togglePlaceGroup = (k) => setPlaceShut((c) => { const n = { ...c, [k]: !c[k] }; try { localStorage.setItem("guia-places-shut", JSON.stringify(n)); } catch { /* optional */ } return n; });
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

  const subtitle = { notes: "Capture, plan and keep what matters.", checklists: "Track what needs doing.", places: "Somewhere you want to check out." }[view];
  const addLabel = { notes: "Note", checklists: "Checklist", places: "Place" }[view];
  const onAdd = () => (view === "notes" ? onQuickCapture() : view === "checklists" ? onQuickCapture("list") : onAddPlace());

  return (
    <div className="px-6 md:px-10 lg:px-14 pb-8 max-w-[1200px] 2xl:max-w-[1400px] mx-auto w-full space-y-3" style={{ paddingTop: "1rem" }}>
      {/* Header */}
      <header className="pb-1">
        <h1 className="font-heading text-[30px] leading-tight font-bold text-foreground">Notes</h1>
        <p className="font-heading italic text-[15px] text-muted-foreground mt-0.5">{subtitle}</p>
      </header>

      {/* Three-way toggle */}
      <div data-tour="notes-toggle" className="flex gap-1.5 overflow-x-auto no-scrollbar">
        {[
          { id: "notes", label: "Notes" },
          { id: "checklists", label: "Checklists" },
          { id: "places", label: "Saved places" },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setView(t.id)}
            className={`px-3.5 py-1.5 rounded-full font-body text-[12.5px] font-medium whitespace-nowrap flex-shrink-0 transition-colors ${
              view === t.id ? "bg-[#2E2A27] text-[#F7F3EC]" : "border border-border bg-card text-muted-foreground hover:text-foreground"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Search, sort, add */}
      <div className="flex items-center gap-2">
        <div data-tour="notes-search" className="flex-1 min-w-0 flex items-center gap-2 bg-card border border-border rounded-full px-4 h-10">
          <Search className="w-4 h-4 text-muted-foreground flex-shrink-0" strokeWidth={1.6} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={view === "places" ? "Search saved places…" : view === "checklists" ? "Search checklists…" : "Search notes…"}
            className="flex-1 min-w-0 bg-transparent text-[14px] text-foreground outline-none placeholder:text-muted-foreground"
          />
        </div>
        <button
          onClick={() => (view === "places" ? setFilterOpen(true) : setSortNewest((s) => !s))}
          aria-label={view === "places" ? "Filter places" : sortNewest ? "Sorted newest first" : "Sorted oldest first"}
          title={view === "places" ? "Filter" : sortNewest ? "Newest first" : "Oldest first"}
          className={`relative w-10 h-10 flex items-center justify-center rounded-full border border-border bg-card flex-shrink-0 ${view === "places" && activeFilters ? "text-[#A7773F]" : "text-foreground"}`}
        >
          <SlidersHorizontal className="w-4 h-4" strokeWidth={1.6} />
          {view === "places" && activeFilters > 0 && <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#A7773F] text-white text-[9.5px] flex items-center justify-center">{activeFilters}</span>}
        </button>
        <button
          data-tour="notes-new"
          onClick={onAdd}
          className="h-10 px-1.5 font-body text-[13px] font-medium text-[#A7773F] flex-shrink-0 whitespace-nowrap hover:opacity-80 transition-opacity"
        >
          + New {addLabel.toLowerCase()}
        </button>
      </div>

      {/* ---------------- NOTES VIEW ---------------- */}
      {view === "notes" && (
        <>
          <section className="space-y-2.5 pt-1">
            <div className="flex items-end justify-between">
              <h2 className="font-heading text-[20px] text-foreground leading-tight">Collections</h2>
              {visibleFolders.length > 0 && <span className="font-body text-[11px] text-muted-foreground">Press and hold to edit</span>}
            </div>
            {loading ? (
              <div className="flex gap-2 overflow-hidden">
                {[0, 1, 2].map((i) => <div key={i} className="h-[52px] w-[150px] flex-shrink-0 rounded-2xl bg-card border border-border/50 animate-pulse" />)}
              </div>
            ) : (
              <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-6 px-6 md:mx-0 md:px-0 md:flex-wrap pb-0.5">
                {visibleFolders.map((f) => (
                  <CollectionCard key={f.id} folder={f} count={countFor(f.id)} onOpen={onOpenCollection} onLongPress={onLongPressCollection} compact />
                ))}
                <button onClick={onNewCollection} className="flex-shrink-0 h-[52px] px-4 rounded-2xl border border-dashed border-border bg-card/40 font-body text-[13px] text-muted-foreground hover:bg-card transition-colors">
                  + New
                </button>
              </div>
            )}
          </section>

          {pinned.length > 0 && (
            <section className="space-y-2.5 pt-2">
              <h2 className="font-heading text-[20px] text-foreground leading-tight">Pinned</h2>
              <div className="bg-card border border-border/60 rounded-2xl overflow-hidden">{pinned.map(renderNoteRow)}</div>
            </section>
          )}

          <section className="space-y-2.5 pt-2">
            <div className="flex items-end justify-between">
              <h2 className="font-heading text-[20px] text-foreground leading-tight">{searching ? "Results" : pinned.length ? "Recent" : "Recent notes"}</h2>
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
        </>
      )}

      {/* ---------------- CHECKLISTS VIEW ---------------- */}
      {view === "checklists" && (
        <>
          {sharedIn.length > 0 && !query && (
            <div className="space-y-2.5">
              <p className="text-[10.5px] font-semibold tracking-[0.14em] uppercase text-muted-foreground px-1">Shared with you</p>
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
              <p className="text-[10.5px] font-semibold tracking-[0.14em] uppercase text-muted-foreground px-1 pt-2">Your lists</p>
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
              <div className="h-1 rounded-full bg-[#EFE9DF] overflow-hidden mt-2"><div className="h-full w-1/4 rounded-full bg-[#7D8A53]" /></div>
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
              {recentChecklists.map((n) => {
                const items = n.list_items || [];
                const done = items.filter((it) => it.checked).length;
                const pct = items.length ? Math.round((done / items.length) * 100) : 0;
                const complete = items.length > 0 && done === items.length;
                const left = items.filter((it) => !it.checked);
                const lc = listColor(n.id);
                return (
                  <div key={n.id} className="bg-card border border-border/60 rounded-2xl flex items-start" style={{ borderLeft: `4px solid ${lc}` }}>
                    <button onClick={() => onOpenNote(n)} className="flex-1 min-w-0 p-3.5 text-left">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="font-heading text-[16px] text-foreground truncate leading-snug">{n.title || "Untitled"}</p>
                        <span className="font-body text-[11px] text-muted-foreground flex-shrink-0">{n.shared_with?.length ? "Shared · " : ""}{done} of {items.length}</span>
                      </div>
                      {firstLine(n.list_note) && <p className="font-body text-[12px] text-muted-foreground truncate mt-0.5">{firstLine(n.list_note)}</p>}
                      {items.length > 0 && (
                        <div className="h-1 rounded-full bg-[#EFE9DF] overflow-hidden mt-2.5">
                          <div className="h-full rounded-full" style={{ width: `${pct}%`, background: lc }} />
                        </div>
                      )}
                      {complete ? <p className="font-body text-[12.5px] mt-2 text-[#566033]">All done</p>
                        : left.length ? (
                          <div className="mt-2 space-y-1">
                            {left.slice(0, 3).map((it, k) => (
                              <p key={k} className="font-body text-[12.5px] flex items-center gap-1.5 min-w-0"><span className="w-3 h-3 rounded-full border-[1.5px] border-muted-foreground/40 flex-shrink-0" /><span className="truncate text-foreground">{it.text}</span></p>
                            ))}
                            {left.length > 3 && <p className="font-body text-[11.5px] text-muted-foreground pl-[18px]">+{left.length - 3} more</p>}
                          </div>
                        ) : <p className="font-body text-[12.5px] mt-2 text-muted-foreground">Empty list</p>}
                    </button>
                    <button onClick={() => onNoteMenu(n)} aria-label="Checklist options" className="w-8 h-8 mt-2 mr-2 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors flex-shrink-0">
                      <MoreHorizontal className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* ---------------- SAVED PLACES VIEW ---------------- */}
      {view === "places" && (
        <>
          {!query && socialSlot}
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
                <button onClick={() => setFilterOpen(false)} className="w-full mt-5 bg-[#A7773F] text-[#F7F3EC] py-3 rounded-full text-sm font-medium">
                  Show {filteredPlaces.length} {filteredPlaces.length === 1 ? "place" : "places"}
                </button>
              </div>
            </div>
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
          ) : filteredPlaces.length === 0 ? (
            <div data-tour="notes-places" className="bg-card border border-border/60 rounded-2xl py-8 text-center">
              <p className="font-body text-[14px] text-[#7C7A76]">
                {query ? "No saved places match your search." : "Save a spot from a TikTok, Instagram or Maps link"}
              </p>
              {!query && <button type="button" onClick={onAddPlace} className="mt-3 px-4 py-1.5 rounded-full border border-[#A7773F] text-[#8A5F2F] text-[12.5px]">Save a place</button>}
            </div>
          ) : (
            <div data-tour="notes-places" className="bg-card border border-border/60 rounded-2xl overflow-hidden">
              {placeGroups.filter((g) => g.list.length).map((g, gi) => (
                <div key={g.key} className={gi ? "border-t border-border/60" : ""}>
                  <button onClick={() => togglePlaceGroup(g.key)} aria-expanded={!placeShut[g.key]}
                    className="w-full flex items-center gap-1.5 px-4 py-2.5 text-left">
                    {placeShut[g.key] ? <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" strokeWidth={1.5} /> : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" strokeWidth={1.5} />}
                    <span className="text-[10.5px] font-semibold tracking-[0.14em] uppercase text-muted-foreground">{g.label} · {g.list.length}</span>
                  </button>
                  {!placeShut[g.key] && g.list.map((p) => { const note = cleanNote(p.notes); const grouped = g.key.startsWith("city:"); return (
                    <div key={p.id} className={`flex items-start gap-3 py-2.5 px-4 border-t border-border/40 ${grouped && p.visited ? "opacity-60" : ""}`}>
                      <button type="button" onClick={() => (onPlaceOpen ? onPlaceOpen(p) : onPlaceMenu(p))} aria-label={`Open ${p.name || "place"}`}
                        className="w-11 h-11 rounded-xl bg-[#A7773F1F] flex items-center justify-center flex-shrink-0 overflow-hidden">
                        {p.photo_url ? <img src={p.photo_url} alt="" className="w-full h-full object-cover" /> : <MapPin className="w-4 h-4 text-[#A7773F]" strokeWidth={1.8} />}
                      </button>
                      <button onClick={() => (onPlaceOpen ? onPlaceOpen(p) : onPlaceMenu(p))} className="flex-1 min-w-0 text-left">
                        <p className="font-heading text-[16px] text-foreground leading-snug line-clamp-2">{p.name || "Untitled place"}</p>
                        <p className="font-body text-[12px] text-muted-foreground mt-0.5 truncate">
                          {p.visited && Number(p.rating) > 0 && <span className="text-[#A7773F] tracking-[1px] mr-1.5">{"★".repeat(p.rating)}<span className="text-[#D9CBB3]">{"★".repeat(5 - p.rating)}</span></span>}
                          {[p.type, grouped ? shortAddress(p.address) : p.address].filter(Boolean).join(" · ")}
                        </p>
                        {note && <p className="font-heading italic text-[12.5px] text-foreground/80 mt-0.5 truncate">{note}</p>}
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
        </>
      )}
    </div>
  );
}

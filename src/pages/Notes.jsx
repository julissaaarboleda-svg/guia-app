import { useState, useEffect, useRef, useCallback } from "react";
import DateField from "@/components/DateField";
import { ShareListSheet, SharedListView, itemWho } from "@/components/notes/SharedList";
import Avatar from "@/components/social/Avatar";
import GroceryStarterSheet from "@/components/notes/GroceryStarter";
import { AISLES, byAisle, isGroceryTitle } from "@/lib/aisles";
import { recordUsuals, topUsuals } from "@/lib/usuals";
import { sharedLists as fetchSharedLists, getSharedList, listOps, socialCache, loadSocial, closePlan } from "@/lib/social";
import { cleanNote, BEAUTY_WORDS } from "@/lib/places";
import { saveFile } from "@/lib/saveFile";
import ReactQuill from "react-quill";
import "react-quill/dist/quill.snow.css";

const Size = ReactQuill.Quill.import("attributors/style/size");
Size.whitelist = ["small", "12px", "14px", "16px", "18px", "large", "huge"];
ReactQuill.Quill.register(Size, true);
import { base44 } from "@/api/base44Client";
import { ent } from "@/lib/freshEntities";
import {
  Plus, Trash2, List, FileText, Check, ArrowLeft, Paperclip, Pencil,
  Folder as FolderIcon, Share2, Download, MoreHorizontal, Navigation, X, Pin, Link2, Globe, Instagram, Music2, ListChecks, Image as ImageIcon, CalendarPlus, Search, ChevronDown,
  PenLine, MapPin, Camera, Loader2,
} from "lucide-react";
import PlacePhotoPicker from "@/components/notes/PlacePhotoPicker";
import { useToast } from "@/components/ui/use-toast";
import AttachmentSheet from "@/components/notes/AttachmentSheet";
import ImportListSheet from "@/components/notes/ImportListSheet";
import { ListCover, AddCoverButton, CoverAsk, listPhotos } from "@/components/notes/ListCover";
import HandwriteEditor from "@/components/notes/HandwriteEditor";
import NotebookCover from "@/components/notes/notebooks/NotebookCover";
import NotebookSheet from "@/components/notes/notebooks/NotebookSheet";
import NotebookView, { notebookPages } from "@/components/notes/notebooks/NotebookView";
import { useAuth } from "@/lib/AuthContext";
import ListInstructionsSheet from "@/components/notes/ListInstructionsSheet";
import { isPantry } from "@/lib/pantry";
import SpotlightTour from "@/components/tour/SpotlightTour";
import SocialPlaces from "@/components/social/SocialPlaces";
import PlanDetails from "@/components/social/PlanDetails";
import NewPlanSheet from "@/components/social/NewPlanSheet";
import { useSocialState, planForPlace, planWhenShort, planTime } from "@/lib/social";
import SharePlanSheet from "@/components/social/SharePlanSheet";
import ReviewSheet, { SHARE } from "@/components/notes/ReviewSheet";
import CommunityReviews from "@/components/notes/CommunityReviews";
import { syncReview, removeReview } from "@/lib/community";
import { useLocation, useNavigate } from "react-router-dom";
import { stepsToHtml, firstLine, hasText } from "@/lib/listInstructions";
import { linkAttachment } from "@/lib/linkPreview";
import NoteAttachments from "@/components/notes/NoteAttachments";
import AttachmentViewer from "@/components/notes/AttachmentViewer";
import NotesLanding from "@/components/notes/NotesLanding";
import LinkPlaceImport from "@/components/notes/LinkPlaceImport";
import CollectionSheet from "@/components/notes/CollectionSheet";
import NewCollectionSheet from "@/components/notes/NewCollectionSheet";
import ChecklistGroupSheet from "@/components/notes/ChecklistGroupSheet";
import { collectionColor } from "@/components/notes/CollectionCard";

const PLACE_TYPES = ["Restaurant", "Café", "Bar", "Shop", "Beauty", "Hotel", "Attraction", "Park", "Other"];

function mapsUrl(address) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}

// /notes is Notes and Checklists; /places (inside Plan) is Saved Places, same page.
export default function Notes({ placesOnly = false }) {
  const [notes, setNotes] = useState([]);
  const [folders, setFolders] = useState([]);
  const [savedPlaces, setSavedPlaces] = useState([]);
  const [activeFolder, setActiveFolder] = useState(null);
  const [adding, setAdding] = useState(false);
  const [newType, setNewType] = useState("text");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [selected, setSelected] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [newItemText, setNewItemText] = useState("");
  const [showCheckedItems, setShowCheckedItems] = useState(false);
  const [showAttachmentSheet, setShowAttachmentSheet] = useState(false);
  // Import list (from a file/link, or from a note's own text).
  const [coverAsk, setCoverAsk] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importSource, setImportSource] = useState(null);
  const [linkDraft, setLinkDraft] = useState(null);
  const [listNoteOpen, setListNoteOpen] = useState(false); // the list's instructions pop-up
  useEffect(() => { setListNoteOpen(false); }, [selected?.id]);
  const paperBtn = (
    <button type="button" data-tour="list-paper" onClick={() => setListNoteOpen(true)} aria-label="Notes and instructions" title="Notes and instructions"
      className="relative w-9 h-9 rounded-[10px] bg-[#A7773F]/10 text-[#A7773F] flex items-center justify-center flex-shrink-0">
      <FileText className="w-[18px] h-[18px]" strokeWidth={1.6} />
      {hasText(selected?.list_note) && <span className="absolute top-1.5 right-1.5 w-[7px] h-[7px] rounded-full bg-[#3A352F]" />}
    </button>
  ); // null = closed, string = adding a link
  // First-visit tour on the landing page: example cards and view switching.
  const [touring, setTouring] = useState(false);
  const [tourView, setTourView] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sharing, setSharing] = useState(false);
  const [openCollection, setOpenCollection] = useState(null);
  const [longPressFolder, setLongPressFolder] = useState(null);
  const [noteMenu, setNoteMenu] = useState(null);
  const [groupSheet, setGroupSheet] = useState(null); // { preselect: [ids] } while making a collection from Checklists
  const [moveNote, setMoveNote] = useState(null);
  const [viewerAttachment, setViewerAttachment] = useState(null);
  const [showNewCollection, setShowNewCollection] = useState(false);
  const [placeForm, setPlaceForm] = useState(null); // { id?, name, type, address } | null
  const [placeMenu, setPlaceMenu] = useState(null);
  const [placeView, setPlaceView] = useState(null);
  const [reviewFor, setReviewFor] = useState(null); // place to review ("How was it?")
  // From Home's "Did you go?": open the review for that plan's place.
  useEffect(() => {
    const pid = new URLSearchParams(window.location.search).get("went");
    if (!pid) return;
    loadSocial().then((s) => {
      const plan = (s?.plans || []).find((p) => p.id === pid);
      if (!plan?.place) return;
      const have = savedPlaces.find((x) => (plan.place.place_id && x.place_id === plan.place.place_id) || String(x.name || "").trim().toLowerCase() === String(plan.place.name || "").trim().toLowerCase());
      setReviewFor({ ...plan.place, ...(have || {}), _planId: pid });
    }).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Reviews shared before community reviews went live: send them up once.
  useEffect(() => {
    if (!savedPlaces.length) return;
    try { if (localStorage.getItem("guia-reviews-synced-v1")) return; localStorage.setItem("guia-reviews-synced-v1", "1"); } catch { return; }
    savedPlaces.filter((p) => p.visited && (p.review_share === "named" || p.review_share === "anon")).forEach((p) => syncReview(p));
  }, [savedPlaces.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const [placeShare, setPlaceShare] = useState(null); // { place, mode: "share" | "plan" }
  const [newPlanOpen, setNewPlanOpen] = useState(false);
  const [listShare, setListShare] = useState(null); // my checklist being shared with friends
  const [sharedIn, setSharedIn] = useState([]); // lists friends shared with me
  const [sharedOpen, setSharedOpen] = useState(null);
  const pendingOpen = useRef(null);
  const giftHandled = useRef(false);
  const [starterOpen, setStarterOpen] = useState(false);
  const [restockPick, setRestockPick] = useState(null); // null = the suggested ones
  const [aisleTick, setAisleTick] = useState(0); // re-render after the By aisle switch
  // ?places=plans (from Home) opens Saved places with plans showing.
  const { search: urlSearch } = useLocation();
  const placesParam = new URLSearchParams(urlSearch).get("places");
  const [socialOpen] = useState(placesParam === "plans" ? "plans" : placesParam === "shared" ? "shared" : null);
  // Older links and notifications still say /notes?places=…: send them to Plan.
  const navTo = useNavigate();
  // A plan is an event with people: make it in the calendar's event form.
  const planOnCalendar = (pl) => {
    const keep = ["name", "type", "address", "photo_url", "photo_credit", "place_id", "lat", "lng", "maps_url", "website_url", "instagram_url", "tiktok_url", "custom"];
    try { sessionStorage.setItem("guia-plan-place", JSON.stringify(Object.fromEntries(keep.filter((k) => pl?.[k] != null && pl[k] !== "").map((k) => [k, pl[k]])))); } catch { /* ignore */ }
    navTo("/calendar?add=1&plan=1");
  };
  useEffect(() => { if (!placesOnly && placesParam) navTo(`/places${urlSearch}`, { replace: true }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const newItemRef = useRef(null);
  const autoSaveTimer = useRef(null);
  // Always the note as it is right now, for saves that finish later (autosave,
  // link previews) so they never write back an older copy of the note.
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const { toast } = useToast();
  const { user } = useAuth() || {};
  // Notebooks: handwritten pages kept together under a cover.
  const [notebooks, setNotebooks] = useState([]);
  const [openNotebookId, setOpenNotebookId] = useState(null);
  const [nbSheet, setNbSheet] = useState(null); // { notebook?, movePage? }
  const nbHold = useRef({ t: null, held: false });
  useEffect(() => { ent.Notebook.list("-created_date").then((x) => setNotebooks(x || [])).catch(() => {}); }, []);

  const load = async () => {
    setLoading(true);
    const [n, f, p] = await Promise.all([
      ent.Note.list("-updated_date"),
      ent.Folder.list("-created_date"),
      ent.SavedPlace.list("-updated_date"),
    ]);
    // Repair: a list that got saved back as a plain note (two quick saves could
    // overwrite each other) still has its items. Turn it back into a list.
    const plain = (html) => String(html || "").replace(/<[^>]+>/g, "").trim();
    const healed = n.map((x) => (x.note_type !== "list" && (x.list_items || []).length && !plain(x.content)) ? { ...x, note_type: "list" } : x);
    healed.forEach((x, i) => { if (x !== n[i]) ent.Note.update(x.id, { note_type: "list", list_items: x.list_items, title: x.title }).catch(() => {}); });
    setNotes(healed);
    setFolders(f);
    // ?gift=<name> from a birthday: open (or start) a gift ideas list for them.
    const giftFor = new URLSearchParams(window.location.search).get("gift");
    if (giftFor && !giftHandled.current) {
      giftHandled.current = true;
      const title = `Gift ideas for ${giftFor}`;
      const found = healed.find((x) => String(x.title || "").toLowerCase() === title.toLowerCase());
      if (found) setSelected(found);
      else ent.Note.create({ title, note_type: "list", list_items: [], content: "" }).then((rec) => { if (rec) { setNotes((prev) => [rec, ...prev]); setSelected(rec); } }).catch(() => {});
      window.history.replaceState(null, "", "/notes");
    }
    // One-time: places saved before the Beauty category existed.
    const fixed = p.map((x) => (!localStorage.getItem("guia-beauty-fix-v1") && (!x.type || x.type === "Other") && BEAUTY_WORDS.test(`${x.name} ${x.notes || ""}`)) ? { ...x, type: "Beauty" } : x);
    fixed.forEach((x, i) => { if (x !== p[i]) { const { id, created_date, updated_date, created_by, created_by_id, ...rest } = x; void created_date; void updated_date; void created_by; void created_by_id; ent.SavedPlace.update(id, rest).catch(() => {}); } });
    try { localStorage.setItem("guia-beauty-fix-v1", "1"); } catch { /* optional */ }
    setSavedPlaces(fixed);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  // Notes added with quick capture show up right away.
  useEffect(() => {
    const add = (e) => { const { type, record } = e.detail || {}; if (type === "note") setNotes((n) => [record, ...n.filter((x) => x.id !== record.id)]); };
    const drop = (e) => { const { type, id } = e.detail || {}; if (type === "note") setNotes((n) => n.filter((x) => x.id !== id)); };
    window.addEventListener("guia:captured", add);
    window.addEventListener("guia:capture-undone", drop);
    return () => { window.removeEventListener("guia:captured", add); window.removeEventListener("guia:capture-undone", drop); };
  }, []);

  const createCollection = async (data) => {
    const created = await ent.Folder.create({
      name: data.name,
      icon_type: data.icon_type || "folder",
      emoji: data.emoji,
      accent_color: data.accent_color || "sand",
    });
    setFolders((prev) => [created, ...prev]);
    setShowNewCollection(false);
  };

  // A new collection made from Checklists, with the lists picked for it.
  const createGroup = async (data, ids = []) => {
    const created = await ent.Folder.create({ name: data.name, icon_type: data.icon_type, emoji: data.emoji, accent_color: data.accent_color || "sand" });
    setFolders((prev) => [created, ...prev]);
    if (ids.length) {
      setNotes((prev) => prev.map((n) => (ids.includes(n.id) ? { ...n, folder_id: created.id } : n)));
      setSelected((sel) => (sel && ids.includes(sel.id) ? { ...sel, folder_id: created.id } : sel));
      await Promise.all(ids.map((id) => ent.Note.update(id, { folder_id: created.id }).catch(() => {})));
    }
    setGroupSheet(null);
  };

  const updateCollection = async (id, patch) => {
    await ent.Folder.update(id, patch);
    setFolders((prev) => prev.map((f) => (f.id === id ? { ...f, ...patch } : f)));
    if (openCollection?.id === id) setOpenCollection((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const deleteCollection = async (id) => {
    try {
      const folderNotes = notes.filter((n) => n.folder_id === id);
      await Promise.all(
        folderNotes.map((n) => ent.Note.update(n.id, { folder_id: null }))
      );
      await ent.Folder.delete(id);

      setNotes((prev) => prev.map((n) => (n.folder_id === id ? { ...n, folder_id: null } : n)));
      setFolders((prev) => prev.filter((f) => f.id !== id));
      if (openCollection?.id === id) setOpenCollection(null);
    } catch (err) {
      console.error("Failed to delete collection:", err);
      toast({ title: "Couldn't delete collection", description: "Please try again.", variant: "destructive" });
    }
  };

  // type: "list" jumps straight into checklist mode instead of the default
  // text note — used by the "New checklist" button on the Checklists tab.
  const startNewNote = async (folderId, type) => {
    const note_type = type === "list" ? "list" : "text";
    const extra = note_type === "list" ? { list_items: [] } : {};
    const n = await ent.Note.create({ title: "", content: "", note_type, folder_id: folderId || null, ...extra });
    setNotes(prev => [n, ...prev]);
    setSelected(n);
    setEditingId(n.id);
  };

  const switchNoteType = async (type) => {
    if (!selected || type === selected.note_type) return;
    const patch = type === "list" ? { note_type: "list", list_items: [], content: "" } : { note_type: "text", content: "", list_items: [] };
    setSelected({ ...selected, ...patch });
    setNotes(prev => prev.map(n => n.id === selected.id ? { ...n, ...patch } : n));
    await ent.Note.update(selected.id, patch);
  };

  const persistNote = async (note, showToast = false) => {
    // Send everything we know (type and collection too) so a save can never put
    // back an older version of a field it didn't mention.
    const patch = { title: note.title, content: note.content, list_items: note.list_items, attachments: note.attachments || [], note_type: note.note_type || "text", folder_id: note.folder_id || null, list_note: note.list_note || "", list_steps_done: note.list_steps_done || [], cover_url: note.cover_url || "", cover_photos: note.cover_photos || [] };
    // Shared lists: items change through the friends' service so nobody's
    // check-offs get overwritten by an older copy.
    if (note.share_key) delete patch.list_items;
    setNotes(prev => prev.map(n => n.id === note.id ? { ...n, ...patch } : n));
    await ent.Note.update(note.id, patch);
    if (showToast) toast({ title: "Note saved" });
  };

  const save = async () => {
    if (!selected) return;
    await persistNote(selected, true);
    backToList();
  };

  useEffect(() => {
    if (!selected || adding) return;
    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    const id = selected.id;
    autoSaveTimer.current = setTimeout(() => {
      // Save the latest note, not the copy from when typing paused: a checkbox,
      // new item or move made in the meantime must not be undone.
      const cur = selectedRef.current;
      if (cur && cur.id === id) persistNote(cur, false);
    }, 900);
    return () => { if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current); };
  }, [selected?.title, selected?.content, selected?.list_note, (selected?.list_steps_done || []).join("\u0001")]);

  // Handwrite: a free-writing page that opens full screen.
  const toHandwrite = async () => {
    if (!selected) return;
    const patch = { note_type: "handwrite", content: "", list_items: [], paper: "lined", strokes: [], photos: [], page_h: 1.6, page_date: new Date().toISOString() };
    const next = { ...selected, ...patch };
    setNotes(prev => prev.map(n => n.id === selected.id ? next : n));
    setEditingId(null);
    setSelected(next);
    await ent.Note.update(selected.id, patch);
  };
  const openNotebook = notebooks.find((b) => b.id === openNotebookId) || null;
  const saveNotebook = async (nb) => {
    const data = { name: nb.name, paper: nb.paper, cover: nb.cover };
    const move = nbSheet?.movePage;
    setNbSheet(null);
    if (nb.id) {
      setNotebooks((xs) => xs.map((x) => (x.id === nb.id ? { ...x, ...data } : x)));
      await ent.Notebook.update(nb.id, data);
    } else {
      const made = await ent.Notebook.create(data);
      setNotebooks((xs) => [made, ...xs]);
      if (move) moveToNotebook(move, made.id); else setOpenNotebookId(made.id);
    }
  };
  const deleteNotebook = async (nb) => {
    if (!window.confirm(`Delete "${nb.name}"? Its pages stay in your notes.`)) return;
    setNbSheet(null); setOpenNotebookId(null);
    setNotebooks((xs) => xs.filter((x) => x.id !== nb.id));
    const pages = notes.filter((n) => n.notebook_id === nb.id);
    setNotes((prev) => prev.map((n) => (n.notebook_id === nb.id ? { ...n, notebook_id: null } : n)));
    await Promise.all(pages.map((p) => ent.Note.update(p.id, { notebook_id: null }).catch(() => {})));
    await ent.Notebook.delete(nb.id);
  };
  const moveToNotebook = async (note, notebookId) => {
    setNoteMenu(null);
    setNotes((prev) => prev.map((n) => (n.id === note.id ? { ...n, notebook_id: notebookId } : n)));
    await ent.Note.update(note.id, { notebook_id: notebookId });
    const nb = notebooks.find((b) => b.id === notebookId);
    toast({ title: notebookId ? `Moved to ${nb?.name || "notebook"}` : "Taken out of the notebook" });
  };
  const newNotebookPage = async (nb) => {
    const n = await ent.Note.create({ title: "", content: "", note_type: "handwrite", list_items: [], paper: nb.paper || "lined", strokes: [], photos: [], page_h: 1.6, page_date: new Date().toISOString(), notebook_id: nb.id });
    setNotes((prev) => [n, ...prev]);
    setSelected(n);
  };
  // Flip pages inside a notebook (newest first).
  const navPage = (dir, page) => {
    const merged = notes.map((n) => (n.id === page.id ? { ...n, ...page } : n));
    setNotes(merged);
    const list = notebookPages(merged, page.notebook_id);
    const i = list.findIndex((n) => n.id === page.id);
    const next = list[i + dir];
    if (next) setSelected(next);
  };

  const closeHandwrite = (p) => {
    const empty = !p.title?.trim() && !(p.strokes || []).length && !(p.photos || []).length;
    if (empty) { setNotes(prev => prev.filter(n => n.id !== p.id)); ent.Note.delete(p.id).catch(() => {}); }
    else setNotes(prev => prev.map(n => n.id === p.id ? { ...n, ...p } : n));
    setSelected(null);
  };

  const remove = async (id) => {
    setNotes(prev => prev.filter(n => n.id !== id));
    if (selected?.id === id) setSelected(null);
    if (noteMenu?.id === id) setNoteMenu(null);
    await ent.Note.delete(id);
  };

  const addListItem = async () => {
    if (!newItemText.trim() || !selected) return;
    const items = [...(selected.list_items || []), { text: newItemText.trim(), checked: false }];
    const updated = { ...selected, list_items: items };
    setSelected(updated);
    setNotes(prev => prev.map(n => n.id === selected.id ? { ...n, list_items: items } : n));
    setNewItemText("");
    if (selected.share_key) syncShared([{ type: "add", text: items[items.length - 1].text }]);
    else await ent.Note.update(selected.id, { list_items: items, note_type: "list", title: selected.title || "" });
    newItemRef.current?.focus();
  };

  // A shared list: send the change, then show the list as everyone sees it.
  const applyShared = (r) => {
    if (!r?.id) return;
    setSelected((sel) => (sel && sel.id === r.id ? { ...sel, list_items: r.list_items } : sel));
    setNotes((prev) => prev.map((n) => (n.id === r.id ? { ...n, list_items: r.list_items } : n)));
  };
  const syncShared = (ops) => listOps(selectedRef.current?.share_key, ops).then(applyShared)
    .catch(() => toast({ title: "Couldn't save that", description: "Check your connection and try again.", variant: "destructive" }));

  const toggleItem = async (idx) => {
    const it = (selected.list_items || [])[idx];
    const meFirst = socialCache()?.me?.first;
    const items = (selected.list_items || []).map((x, i) =>
      i === idx ? { ...x, checked: !x.checked, ...(selected.share_key ? { checked_by: !x.checked ? meFirst : undefined } : {}) } : x
    );
    setSelected({ ...selected, list_items: items });
    setNotes(prev => prev.map(n => n.id === selected.id ? { ...n, list_items: items } : n));
    if (selected.share_key) syncShared([{ type: "toggle", idx, text: it.text, checked: !it.checked }]);
    else await ent.Note.update(selected.id, { list_items: items, note_type: "list", title: selected.title || "" });
  };

  const removeItem = async (idx) => {
    const it = (selected.list_items || [])[idx];
    const items = (selected.list_items || []).filter((_, i) => i !== idx);
    setSelected({ ...selected, list_items: items });
    setNotes(prev => prev.map(n => n.id === selected.id ? { ...n, list_items: items } : n));
    if (selected.share_key) syncShared([{ type: "remove", idx, text: it.text }]);
    else await ent.Note.update(selected.id, { list_items: items, note_type: "list", title: selected.title || "" });
  };

  useEffect(() => {
    if (!pendingOpen.current) return;
    const n = notes.find((x) => x.id === pendingOpen.current);
    if (n) { pendingOpen.current = null; setSelected(n); }
  }, [notes]);

  // "By aisle": remembered per list on this device; grocery lists start with it on.
  const aisleOn = (n) => { void aisleTick; if (!n) return false; let v = null; try { v = localStorage.getItem(`guia-aisle-${n.id}`); } catch { /* ignore */ } return v != null ? v === "1" : isGroceryTitle(n.title); };
  const setAisle = (n, on) => { try { localStorage.setItem(`guia-aisle-${n.id}`, on ? "1" : "0"); } catch { /* ignore */ } setAisleTick((t) => t + 1); };

  // Add several items at once (from the grocery starter).
  const addMany = async (picked) => {
    if (!selected || !picked.length) return;
    const add = picked.map((p) => ({ text: p.text, checked: false, aisle: p.aisle }));
    const items = [...(selected.list_items || []), ...add];
    setSelected({ ...selected, list_items: items });
    setNotes((prev) => prev.map((n) => (n.id === selected.id ? { ...n, list_items: items } : n)));
    setAisle(selected, true);
    if (selected.share_key) syncShared(add.map((a) => ({ type: "add", text: a.text, aisle: a.aisle })));
    else await ent.Note.update(selected.id, { list_items: items, note_type: "list", title: selected.title || "" });
  };

  // Put an item in another section.
  const moveItem = async (idx, aisle) => {
    const it = (selected.list_items || [])[idx];
    const items = (selected.list_items || []).map((x, i) => (i === idx ? { ...x, aisle } : x));
    setSelected({ ...selected, list_items: items });
    setNotes((prev) => prev.map((n) => (n.id === selected.id ? { ...n, list_items: items } : n)));
    if (selected.share_key) syncShared([{ type: "aisle", idx, text: it.text, aisle }]);
    else await ent.Note.update(selected.id, { list_items: items, note_type: "list", title: selected.title || "" });
  };

  // Opening one of my shared lists: pick up what friends changed.
  useEffect(() => {
    if (!selected?.share_key) return;
    getSharedList(selected.share_key).then(applyShared).catch(() => {});
  }, [selected?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Lists friends shared with me, and ?shared=<key> from a notification.
  const loadSharedIn = () => fetchSharedLists().then((r) => setSharedIn(r.lists || [])).catch(() => {});
  useEffect(() => {
    loadSharedIn();
    const key = new URLSearchParams(window.location.search).get("shared");
    if (key) getSharedList(key).then((r) => { if (r.mine) pendingOpen.current = r.id; else setSharedOpen(r); }).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleUpload = async (newAttachments) => {
    if (!selected) return;
    const updated = [...(selected.attachments || []), ...newAttachments];
    setSelected({ ...selected, attachments: updated });
    setNotes(prev => prev.map(n => n.id === selected.id ? { ...n, attachments: updated } : n));
    await ent.Note.update(selected.id, { attachments: updated });
    toast({ title: "Attachment saved", description: `${newAttachments.length} file${newAttachments.length > 1 ? "s" : ""} uploaded.` });
  };

  // Cover photo for a list (the finished dish, a finished project…).
  // The first photo is the cover; it also shows in your Checklists.
  const setPhotos = async (id, photos) => {
    const patch = { cover_photos: photos, cover_url: photos[0] || "" };
    setNotes(prev => prev.map(n => n.id === id ? { ...n, ...patch } : n));
    setSelected(sel => (sel && sel.id === id ? { ...sel, ...patch } : sel));
    await ent.Note.update(id, patch);
  };
  const addPhotos = (id, urls) => {
    const n = selected?.id === id ? selected : notes.find(x => x.id === id);
    return setPhotos(id, [...listPhotos(n), ...urls]);
  };

  // Add imported items to a list (or a new list), skipping ones already there.
  // Re-importing the same thing never doubles up: items match by name (the part
  // before the comma), so a corrected amount replaces the old line, and a list
  // with the same name is reused.
  const addImported = async ({ listId, newName, items, from, steps }) => {
    const textOf = (it) => (typeof it === "string" ? it : it.text);
    const mk = (it) => ({ text: textOf(it), checked: false, ...(from ? { from } : {}), ...(typeof it === "object" ? { pantry: !!it.pantry } : {}) });
    const keyOf = (t) => String(t || "").split(",")[0].replace(/\(.*?\)/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\b(\w+?)s\b/g, "$1").trim();
    const safeFrom = (from || "").replace(/[<>&]/g, "");
    const stepsHtml = steps ? `${safeFrom ? `<h3>${safeFrom}</h3>` : ""}${stepsToHtml(steps)}` : "";
    if (!listId) {
      const same = notes.find(n => n.note_type === "list" && String(n.title || "").trim().toLowerCase() === String(newName || "").trim().toLowerCase());
      if (same) listId = same.id;
    }
    if (!listId) {
      const created = await ent.Note.create({ title: newName, note_type: "list", list_items: items.map(mk), content: "", attachments: [], ...(stepsHtml ? { list_note: stepsHtml } : {}), ...(selected?.folder_id ? { folder_id: selected.folder_id } : {}) });
      setNotes(prev => [created, ...prev]);
      toast({ title: `Added ${items.length} to ${newName}` });
      if (steps && created?.id) setCoverAsk({ id: created.id, title: newName });
      return;
    }
    const target = listId === selected?.id ? selected : notes.find(n => n.id === listId);
    const merged = [...(target?.list_items || [])];
    const at = new Map(merged.map((it, i) => [keyOf(it.text), i]));
    let added = 0, updated = 0, same = 0;
    items.forEach((it) => {
      const k = keyOf(textOf(it));
      const i = k ? at.get(k) : undefined;
      if (i === undefined) { merged.push(mk(it)); if (k) at.set(k, merged.length - 1); added++; return; }
      const old = merged[i];
      if (String(old.text).trim().toLowerCase() === String(textOf(it)).trim().toLowerCase()) { same++; return; }
      merged[i] = { ...old, text: textOf(it), ...(from ? { from } : {}), ...(typeof it === "object" ? { pantry: !!it.pantry } : {}) };
      updated++;
    });
    const already = safeFrom && String(target?.list_note || "").includes(`<h3>${safeFrom}</h3>`);
    const note = stepsHtml && !already ? (hasText(target?.list_note) ? `${target.list_note}<p><br></p>${stepsHtml}` : stepsHtml) : (target?.list_note || "");
    await ent.Note.update(listId, { list_items: merged, note_type: "list", title: target?.title || "", list_note: note });
    setNotes(prev => prev.map(n => n.id === listId ? { ...n, list_items: merged, list_note: note } : n));
    if (selected?.id === listId) setSelected(sel => ({ ...sel, list_items: merged, list_note: note }));
    const bits = [updated && `${updated} updated`, same && `${same} already on the list`].filter(Boolean).join(" · ");
    if (steps && !target?.cover_url) setCoverAsk({ id: listId, title: target?.title || "" });
    toast({ title: added ? `Added ${added} to ${target?.title || "your list"}` : `${target?.title || "Your list"} is up to date`, description: bits || undefined });
  };
  const saveLink = async () => {
    const t = String(linkDraft || "").trim();
    if (!t) { setLinkDraft(null); return; }
    const url = /^https?:\/\//i.test(t) ? t : `https://${t}`;
    setLinkDraft(null);
    toast({ title: "Adding link…" });
    await handleUpload([await linkAttachment(url)]);
  };
  const noteText = (n) => { const d = document.createElement("div"); d.innerHTML = n?.content || ""; return `${n?.title || ""}\n${d.innerText || d.textContent || ""}`.trim(); };

  // Links saved before previews existed: fetch their preview once when opened.
  useEffect(() => {
    if (!selected) return;
    const atts = selected.attachments || [];
    if (!atts.some((a) => a.type === "link" && !a.preview_checked)) return;
    let alive = true;
    const id = selected.id;
    (async () => {
      const fresh = await Promise.all(atts.filter((a) => a.type === "link" && !a.preview_checked).map((a) => linkAttachment(a.url)));
      if (!alive) return;
      // Merge the previews into the attachments as they are now, so photos or
      // links added (or removed) while previews loaded are kept.
      const byUrl = new Map(fresh.map((f) => [f.url, f]));
      const cur = selectedRef.current;
      if (!cur || cur.id !== id) return;
      const updated = (cur.attachments || []).map((a) => (a.type === "link" && !a.preview_checked && byUrl.has(a.url) ? byUrl.get(a.url) : a));
      setSelected((sel) => (sel && sel.id === id ? { ...sel, attachments: updated } : sel));
      setNotes((prev) => prev.map((n) => (n.id === id ? { ...n, attachments: updated } : n)));
      ent.Note.update(id, { attachments: updated }).catch(() => {});
    })();
    return () => { alive = false; };
  }, [selected?.id]);

  const removeAttachment = async (idx) => {
    const updated = (selected.attachments || []).filter((_, i) => i !== idx);
    setSelected({ ...selected, attachments: updated });
    setNotes(prev => prev.map(n => n.id === selected.id ? { ...n, attachments: updated } : n));
    await ent.Note.update(selected.id, { attachments: updated });
  };

  const changeFolder = async (folderId) => {
    if (!selected) return;
    setSelected({ ...selected, folder_id: folderId || null });
    setNotes(prev => prev.map(n => n.id === selected.id ? { ...n, folder_id: folderId || null } : n));
    await ent.Note.update(selected.id, { folder_id: folderId || null });
    setMoveNote(null);
    toast({ title: folderId ? "Moved to collection" : "Removed from collection" });
  };

  const moveNoteToFolder = async (noteId, folderId) => {
    setNotes(prev => prev.map(n => n.id === noteId ? { ...n, folder_id: folderId || null } : n));
    await ent.Note.update(noteId, { folder_id: folderId || null });
    setNoteMenu(null);
    toast({ title: folderId ? "Moved to collection" : "Removed from collection" });
  };

  const togglePin = async (note) => {
    const pinned = !note.pinned;
    setNotes(prev => prev.map(n => n.id === note.id ? { ...n, pinned } : n));
    setNoteMenu(null);
    try { await ent.Note.update(note.id, { pinned }); } catch (e) { console.error(e); }
    toast({ title: pinned ? "Pinned" : "Unpinned" });
  };

  const getNoteText = (note) => {
    if (!note) return "";
    let body = "";
    if (note.note_type === "list") {
      body = (note.list_items || []).map((i) => `${i.checked ? "✓" : "○"} ${i.text}`).join("\n");
    } else {
      const tmp = document.createElement("div");
      tmp.innerHTML = note.content || "";
      body = tmp.textContent || "";
    }
    return `${note.title || "Note"}\n\n${body}`;
  };

  const downloadNote = (note) => {
    if (!note) return;
    const text = getNoteText(note);
    const blob = new Blob([text], { type: "text/plain" });
    saveFile(blob, `${(note.title || "note").replace(/[^a-z0-9]/gi, "_")}.txt`, "text/plain")
      .then((r) => { if (r !== "cancelled") toast({ title: "Note saved" }); }).catch(() => {});
  };

  // Share a note or checklist as text through the phone's share sheet
  // (Messages, WhatsApp, email…). Falls back to copying it.
  const shareNote = async (note) => {
    if (!note) return;
    const title = note.title || "Note";
    const text = getNoteText(note).trim();
    setSharing(true);
    try {
      if (navigator.share) {
        await navigator.share({ title, text });
      } else {
        await navigator.clipboard.writeText(text);
        toast({ title: "Copied", description: "Paste it anywhere to share." });
      }
    } catch (err) {
      if (err?.name !== "AbortError") {
        try { await navigator.clipboard.writeText(text); toast({ title: "Copied", description: "Paste it anywhere to share." }); }
        catch { toast({ title: "Couldn't share", description: "Try again.", variant: "destructive" }); }
      }
    } finally {
      setSharing(false);
    }
  };

  // ---- Saved Places ----
  // Map pins found for places saved before the map: keep them on each place.
  const savePlaceCoords = useCallback((coords) => {
    setSavedPlaces((list) => list.map((p) => (coords[p.id] ? { ...p, lat: coords[p.id].lat, lng: coords[p.id].lng } : p)));
    savedPlaces.forEach((p) => {
      const c = coords[p.id];
      if (!c) return;
      const { id, created_date, updated_date, created_by, created_by_id, ...rest } = p; void created_date; void updated_date; void created_by; void created_by_id;
      ent.SavedPlace.update(id, { ...rest, lat: c.lat, lng: c.lng }).catch(() => {});
    });
  }, [savedPlaces]);
  const openAddPlace = (hit) => setPlaceForm({ name: "", type: "", address: "", place_id: "", maps_url: "", photo_url: "", photo_credit: "", notes: "", visited: false, rating: 0, visited_on: "", source_url: "", source_kind: "", website_url: "", instagram_url: "", tiktok_url: "" , _hit: hit && hit.placeId ? hit : undefined, _link: !!(hit && hit.link) });
  const openEditPlace = (p) => { setPlaceMenu(null); setPlaceForm({ id: p.id, name: p.name || "", type: p.type || "", address: p.address || "", place_id: p.place_id || "", maps_url: p.maps_url || "", photo_url: p.photo_url || "", photo_credit: p.photo_credit || "", notes: p.notes || "", visited: !!p.visited, rating: Number(p.rating) || 0, visited_on: p.visited_on || "", source_url: p.source_url || "", source_kind: p.source_kind || "", website_url: p.website_url || "", instagram_url: p.instagram_url || "", tiktok_url: p.tiktok_url || "" }); };

  // A place a friend shared (public details only) becomes your own saved place.
  const saveSharedPlace = async (pl, from) => {
    const have = savedPlaces.find((x) => (pl.place_id && x.place_id === pl.place_id) || String(x.name || "").trim().toLowerCase() === String(pl.name || "").trim().toLowerCase());
    if (have) return have;
    const rec = { name: pl.name, type: pl.type || "", address: pl.address || "", place_id: pl.place_id || null, maps_url: pl.maps_url || null, photo_url: pl.photo_url || null, photo_credit: pl.photo_credit || null, website_url: pl.website_url || null, instagram_url: pl.instagram_url || null, tiktok_url: pl.tiktok_url || null, notes: "", visited: false, rating: 0, source_kind: "friend", source_url: null, shared_by: from?.name || null, links_checked: true };
    const created = await ent.SavedPlace.create(rec);
    setSavedPlaces((prev) => [created, ...prev]);
    return created;
  };
  const socialState = useSocialState();
  // A plan's card or "Details": open the saved place with the plan on it, or the
  // plan's place on its own if you haven't saved it.
  const openPlanPlace = (pp) => {
    const n = (x) => String(x || "").trim().toLowerCase();
    const have = savedPlaces.find((x) => (pp.place.place_id && x.place_id === pp.place.place_id) || (n(x.name) && n(x.name) === n(pp.place.name)));
    setPlaceView(have || { ...pp.place, _unsaved: true });
  };
  const markPlanVisited = async (pl) => {
    const rec = await saveSharedPlace(pl);
    const today = new Date().toISOString().slice(0, 10);
    const patch = { visited: true, visited_on: rec.visited_on || today };
    await ent.SavedPlace.update(rec.id, patch);
    setSavedPlaces((prev) => prev.map((x) => (x.id === rec.id ? { ...x, ...patch } : x)));
    setReviewFor({ ...rec, ...patch });
  };

  const savePlace = async () => {
    if (!placeForm?.name?.trim()) return;
    const patch = { name: placeForm.name.trim(), type: placeForm.type.trim(), address: placeForm.address.trim(), place_id: placeForm.place_id || null, maps_url: placeForm.maps_url || null, photo_url: placeForm.photo_url || null, photo_credit: placeForm.photo_credit || null, notes: (placeForm.notes || "").trim(), visited: !!placeForm.visited, rating: placeForm.visited ? Number(placeForm.rating) || 0 : 0, visited_on: placeForm.visited ? placeForm.visited_on || null : null, source_url: placeForm.source_url || null, source_kind: placeForm.source_kind || null, website_url: normUrl(placeForm.website_url), instagram_url: normSocial(placeForm.instagram_url, "instagram"), tiktok_url: normSocial(placeForm.tiktok_url, "tiktok"), links_checked: true };
    // Keep its map pin unless the place itself changed; a new pin is found next time.
    const prev = placeForm.id ? savedPlaces.find((x) => x.id === placeForm.id) : null;
    const same = prev && (prev.address || "") === patch.address && (prev.place_id || null) === patch.place_id;
    patch.lat = same ? prev.lat ?? null : null;
    patch.lng = same ? prev.lng ?? null : null;
    if (placeForm.id) {
      await ent.SavedPlace.update(placeForm.id, patch);
      setSavedPlaces(prev => prev.map(p => p.id === placeForm.id ? { ...p, ...patch } : p));
    } else {
      const created = await ent.SavedPlace.create(patch);
      setSavedPlaces(prev => [created, ...prev]);
    }
    setPlaceForm(null);
  };

  // Several places from one shared link: look each up (address, photo) and save them all.
  const savePlacesFromLink = async (hits, source) => {
    const made = [];
    for (const h of hits) {
      const rec = { name: h.name, type: guessPlaceType(h.types, h.primaryType), address: h.address || "", place_id: h.placeId, maps_url: null, photo_url: null, photo_credit: null, notes: cleanNote(h.why ? `From the post: "${h.why}"` : ""), visited: false, rating: 0, visited_on: null, source_url: source?.url || null, source_kind: source?.kind || null, website_url: null, instagram_url: null, tiktok_url: null, links_checked: true };
      try {
        const d = await base44.integrations.Core.LookupPlace({ place_id: h.placeId });
        rec.address = d.address || rec.address; rec.maps_url = d.mapsUrl || null;
        rec.website_url = d.website || null; rec.instagram_url = d.instagram || null; rec.tiktok_url = d.tiktok || null; rec.type = guessPlaceType(d.types, d.primaryType) || rec.type;
        if (d.url) {
          const blob = await (await fetch(d.url)).blob();
          const { file_url } = await base44.integrations.Core.UploadFile({ file: new File([blob], "place.jpg", { type: blob.type || "image/jpeg" }) });
          rec.photo_url = file_url; rec.photo_credit = d.attribution || "Google";
        }
      } catch (e) { console.error("Lookup failed:", e); }
      made.push(await ent.SavedPlace.create(rec));
    }
    setSavedPlaces(prev => [...made, ...prev]);
    setPlaceForm(null);
  };

  // Quick changes from the place view (Been there, stars) save right away.
  const patchPlace = async (id, patch) => {
    const before = savedPlaces.find((p) => p.id === id);
    if (before && patch.visited === false && before.review_share && before.review_share !== "private") removeReview(before);
    setSavedPlaces(prev => prev.map(p => p.id === id ? { ...p, ...patch } : p));
    setPlaceView(v => (v && v.id === id ? { ...v, ...patch } : v));
    try { await ent.SavedPlace.update(id, patch); } catch (e) { console.error(e); }
  };

  const deletePlace = async (id) => {
    const gone = savedPlaces.find((p) => p.id === id);
    if (gone?.review_share && gone.review_share !== "private") removeReview(gone);
    setSavedPlaces(prev => prev.filter(p => p.id !== id));
    setPlaceMenu(null);
    await ent.SavedPlace.delete(id);
  };

  const isList = selected?.note_type === "list";
  const isBlank = !!selected && !selected.title?.trim() && !selected.content?.trim() &&
    (!selected.list_items || selected.list_items.length === 0) &&
    (!selected.attachments || selected.attachments.length === 0);
  const checkedCount = (selected?.list_items || []).filter((i) => i.checked).length;
  const totalCount = (selected?.list_items || []).length;
  const showingDetail = !!selected;
  const isEditing = !!selected && editingId === selected.id;
  const stripHtml = (h) => (h || "").replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

  // Only label where items came from when the list mixes more than one source.
  const mixedSources = new Set((selected?.list_items || []).filter((i) => !i.checked).map((i) => i.from || "")).size > 1;
  const renderChecklist = () => (
              <div className="flex flex-col gap-3">
                <div data-tour="list-add" className="flex items-center gap-2">
                  <input ref={newItemRef} value={newItemText} onChange={(e) => setNewItemText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addListItem()} placeholder="Add item…" enterKeyHint="done" className="flex-1 bg-card border border-border rounded-xl px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-[#A7773F] transition-colors" />
                  <button onClick={addListItem} aria-label="Add item" className="bg-[#3A352F] text-[#FAF9F6] w-10 h-10 flex items-center justify-center rounded-xl hover:opacity-90 transition-colors flex-shrink-0"><Plus className="w-4 h-4" /></button>
                </div>
                {(() => {
                  // Restock: the list is empty and there are things you usually buy.
                  const usual = totalCount === 0 ? topUsuals(selected.list_usuals) : [];
                  if (!usual.length) return null;
                  const shown = usual.slice(0, 10);
                  const sel = restockPick ?? shown.slice(0, 5).map((u) => u.text);
                  return (
                    <div className="bg-card border border-border rounded-2xl p-3.5">
                      <p className="text-[14px] text-foreground">All cleared. Restock?</p>
                      <p className="text-[12px] text-muted-foreground mt-0.5">Your usuals, from what you've bought before.</p>
                      <div className="flex flex-wrap gap-1.5 mt-2.5">
                        {shown.map((u) => {
                          const on = sel.includes(u.text);
                          return (
                            <button key={u.text} type="button" onClick={() => setRestockPick(on ? sel.filter((x) => x !== u.text) : [...sel, u.text])}
                              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[13px] border ${on ? "bg-[#E8EBDD] border-[#C9D1B0] text-[#566033]" : "bg-background border-border text-foreground"}`}>
                              {on && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}{u.text}
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex gap-2 mt-3">
                        <button type="button" disabled={!sel.length} onClick={() => { addMany(shown.filter((u) => sel.includes(u.text)).map((u) => ({ text: u.text, aisle: u.aisle }))); setRestockPick(null); }}
                          className="flex-1 bg-[#3A352F] text-[#FAF9F6] py-2 rounded-full text-[13px] disabled:opacity-50">{sel.length ? `Add ${sel.length} ${sel.length === 1 ? "usual" : "usuals"}` : "Pick a few"}</button>
                        <button type="button" onClick={() => setStarterOpen(true)} className="flex-1 border border-border text-[#A7773F] py-2 rounded-full text-[13px]">More ideas</button>
                      </div>
                    </div>
                  );
                })()}
                {(isGroceryTitle(selected.title) ? true : totalCount === 0) && !(totalCount === 0 && topUsuals(selected.list_usuals).length) && (
                  <button type="button" onClick={() => setStarterOpen(true)} className={totalCount === 0 ? "bg-card border border-border rounded-2xl p-3.5 text-left" : "self-start text-[12.5px] text-[#A7773F]"}>
                    {totalCount === 0
                      ? <><span className="block text-[14px] text-foreground">Making a grocery list?</span><span className="block text-[12.5px] text-muted-foreground mt-0.5">Pick from common items, sorted by aisle.</span></>
                      : "+ Add from the grocery starter"}
                  </button>
                )}
                {totalCount > 0 && (
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-muted-foreground">{totalCount - checkedCount} to do · {checkedCount} done</p>
                    <button type="button" onClick={() => setAisle(selected, !aisleOn(selected))}
                      className={`text-[11.5px] px-3 py-1 rounded-full border ${aisleOn(selected) ? "bg-[#3A352F] text-[#FAF9F6] border-[#3A352F]" : "border-border text-muted-foreground"}`}>By aisle</button>
                  </div>
                )}
                {starterOpen && <GroceryStarterSheet existing={(selected.list_items || []).filter((i) => !i.checked).map((i) => i.text)} usuals={topUsuals(selected.list_usuals, selected.list_items)} onClose={() => setStarterOpen(false)} onAdd={addMany} />}
                {(() => {
                  const open = (selected.list_items || []).map((item, idx) => ({ item, idx })).filter(({ item }) => !item.checked);
                  const pantry = open.filter(({ item }) => isPantry(item));
                  const unchecked = open.filter(({ item }) => !isPantry(item));
                  const row = ({ item, idx }) => (
                        <li key={idx} className="flex items-center gap-3 group">
                          <button onClick={() => toggleItem(idx)} className="w-5 h-5 rounded-full border-2 border-muted-foreground/30 hover:border-muted-foreground flex items-center justify-center flex-shrink-0 transition-all" />
                          <button type="button" onClick={() => toggleItem(idx)} className="text-sm flex-1 text-left text-foreground py-1">{item.text}{item.from && mixedSources && <span className="ml-2 text-[11px] text-muted-foreground">{item.from}</span>}</button>
                          {selected.share_key && itemWho(item, socialCache()?.me?.first) && <span className="text-[11px] text-muted-foreground flex-shrink-0">{itemWho(item, socialCache()?.me?.first)}</span>}
                          <button onClick={() => removeItem(idx)} className="[@media(hover:hover)]:opacity-0 group-hover:opacity-100 text-muted-foreground/40 hover:text-destructive transition-all"><Trash2 className="w-3.5 h-3.5" /></button>
                        </li>
                  );
                  const checked = (selected.list_items || []).map((item, idx) => ({ item, idx })).filter(({ item }) => item.checked);
                  const grouped = aisleOn(selected) ? byAisle(unchecked) : null;
                  return (
                    <ul className="space-y-1.5">
                      {grouped ? grouped.map((g) => (
                        <li key={g.id}>
                          <p className="flex justify-between text-[10.5px] tracking-[0.16em] uppercase font-semibold pt-2 pb-1" style={{ color: g.color }}><span>{g.label}</span><span>{g.entries.length}</span></p>
                          <ul className="space-y-1.5">
                            {g.entries.map((e) => g.id !== "other" ? row(e) : (
                              <div key={e.idx} className="flex items-center gap-2">
                                <div className="flex-1 min-w-0"><ul>{row(e)}</ul></div>
                                <select aria-label="Move to section" value="" onChange={(ev) => ev.target.value && moveItem(e.idx, ev.target.value)}
                                  className="text-[11px] text-[#A7773F] bg-transparent border border-border rounded-full px-2 py-0.5 flex-shrink-0">
                                  <option value="">Move</option>
                                  {AISLES.filter((a) => a.id !== "other").map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
                                </select>
                              </div>
                            ))}
                          </ul>
                        </li>
                      )) : unchecked.map(row)}
                      {pantry.length > 0 && (
                        <li className="pt-2.5 mt-1 border-t border-border">
                          <p className="text-[10.5px] tracking-[0.16em] uppercase font-semibold text-[#8F7E74]">Pantry · you may have these</p>
                        </li>
                      )}
                      {pantry.map(row)}
                      {open.length === 0 && checked.length > 0 && <li className="text-sm text-muted-foreground py-1">All done. Nice work.</li>}
                      {checked.length > 0 && (
                        <li className="flex items-center justify-between border-t border-border pt-2.5 mt-1">
                          <button onClick={() => setShowCheckedItems((v) => !v)} className="text-[10.5px] tracking-[0.16em] uppercase font-semibold text-muted-foreground flex items-center gap-1.5">
                            Completed · {checked.length} <span className="text-[9px]">{showCheckedItems ? "▲" : "▼"}</span>
                          </button>
                          <button onClick={async () => { if (!confirm(`Clear ${checked.length} completed ${checked.length === 1 ? "item" : "items"}?`)) return; const items = (selected.list_items || []).filter((i) => !i.checked); const list_usuals = recordUsuals(selected.list_usuals, (selected.list_items || []).filter((i) => i.checked)); setSelected({ ...selected, list_items: items, list_usuals }); setNotes(prev => prev.map(n => n.id === selected.id ? { ...n, list_items: items, list_usuals } : n)); if (selected.share_key) syncShared([{ type: "clear" }]); /* the server keeps the usuals for shared lists */ else await ent.Note.update(selected.id, { list_items: items, list_usuals, note_type: "list", title: selected.title || "" }); }} className="text-xs font-medium text-[#A7773F]">Clear {checked.length}</button>
                        </li>
                      )}
                      {showCheckedItems && checked.map(({ item, idx }) => (
                        <li key={idx} className="flex items-center gap-3 group opacity-70">
                          <button onClick={() => toggleItem(idx)} className="w-5 h-5 rounded-full bg-[#5A6F45] border border-[#5A6F45] flex items-center justify-center flex-shrink-0 transition-all"><Check className="w-3 h-3 text-white" strokeWidth={2.4} /></button>
                          <span className="text-sm flex-1 line-through text-muted-foreground">{item.text}</span>
                          <button onClick={() => removeItem(idx)} className="[@media(hover:hover)]:opacity-0 group-hover:opacity-100 text-muted-foreground/40 hover:text-destructive transition-all"><Trash2 className="w-3.5 h-3.5" /></button>
                        </li>
                      ))}
                    </ul>
                  );
                })()}
                <NoteAttachments attachments={selected.attachments} onRemove={removeAttachment} onPreview={setViewerAttachment} />
                <div data-tour="list-import" className="flex flex-wrap items-center gap-1.5 mt-3">
                  <button onClick={() => { setImportSource(null); setImportOpen(true); }} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#A7773F] text-[#8A5F2F] text-[12.5px]"><ListChecks className="w-4 h-4" /> Import list</button>
                  {!selected.cover_url && <AddCoverButton onChange={(urls) => addPhotos(selected.id, urls)} />}
                  <button onClick={() => setShowAttachmentSheet(true)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-border text-muted-foreground text-[12.5px]"><ImageIcon className="w-4 h-4" /> Attach photo</button>
                  <button onClick={() => setLinkDraft("")} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-border text-muted-foreground text-[12.5px]"><Link2 className="w-4 h-4" /> Add link</button>
                </div>
                {linkDraft !== null && (
                  <div className="flex gap-2 mt-2">
                    <input value={linkDraft} onChange={(e) => setLinkDraft(e.target.value)} onKeyDown={(e) => e.key === "Enter" && saveLink()} placeholder="Paste a link" inputMode="url" autoFocus
                      className="flex-1 min-w-0 bg-card border border-border rounded-xl px-3 h-10 text-[16px] md:text-[14px] text-foreground outline-none focus:border-[#A7773F]" />
                    <button onClick={saveLink} className="h-10 px-3.5 rounded-xl bg-[#3A352F] text-[#FAF9F6] text-[13px]">Save</button>
                    <button onClick={() => setLinkDraft(null)} aria-label="Cancel" className="px-1 text-muted-foreground"><X className="w-4 h-4" /></button>
                  </div>
                )}
                <p className="text-[11px] text-[#A7773F] px-1 mt-2">Saved automatically</p>
              </div>
  );

  const backToList = async () => {
    if (selected) {
      const isBlank = !selected.title?.trim() && !selected.content?.trim() &&
        (!selected.list_items || selected.list_items.length === 0) &&
        (!selected.attachments || selected.attachments.length === 0);
      if (isBlank) {
        setNotes(prev => prev.filter(n => n.id !== selected.id));
        ent.Note.delete(selected.id).catch(() => {});
      } else if (!adding) {
        persistNote(selected, false);
      }
    }
    setEditingId(null);
    setSelected(null);
    setAdding(false);
    setTitle(""); setContent(""); setNewType("text");
  };

  const collectionNotes = openCollection
    ? notes.filter((n) => n.folder_id === openCollection.id)
    : [];

  const noteFolder = adding
    ? openCollection
    : selected?.folder_id
      ? folders.find((f) => f.id === selected.folder_id)
      : null;

  // Make a collection (with an emoji) and put lists or the open note in it.
  const groupSheetEl = (
    <ChecklistGroupSheet open={!!groupSheet} preselect={groupSheet?.preselect || []} folders={folders}
      lists={groupSheet?.onlyThis ? [] : notes.filter((n) => n.note_type === "list")}
      nameOf={(n) => n.title || firstLine(n.list_note) || "Untitled"}
      onClose={() => setGroupSheet(null)} onCreate={createGroup} />
  );
  const shareListEl = listShare && (
    <ShareListSheet
            note={listShare}
            onClose={() => setListShare(null)}
            onSendText={() => shareNote(listShare)}
            onChanged={(members, key, msg) => {
              const patch = { shared_with: members, share_key: members.length ? key : null };
              setSelected((sel) => (sel && sel.id === listShare.id ? { ...sel, ...patch } : sel));
              setNotes((prev) => prev.map((n) => (n.id === listShare.id ? { ...n, ...patch } : n)));
              setListShare((ls) => (ls ? { ...ls, ...patch } : ls));
              if (msg) toast({ title: msg });
            }}
          />
  );

  if (sharedOpen && !selected) {
    return (
      <SharedListView
        list={sharedOpen}
        toast={toast}
        onUpdated={(l) => setSharedIn((prev) => prev.map((x) => (x.key === l.key ? l : x)))}
        onBack={(left) => { setSharedOpen(null); if (left) loadSharedIn(); }}
      />
    );
  }

  if (showingDetail) {
    return (
      <div className="max-w-[900px] mx-auto w-full pb-12">
        {shareListEl}
        {groupSheetEl}
        <div className="sticky top-0 z-10 bg-background/95 backdrop-blur-sm px-6 md:px-10 lg:px-14 pb-4 border-b border-border flex items-center gap-2.5" style={{ paddingTop: "1.25rem" }}>
          <button onClick={backToList} className="w-9 h-9 flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors flex-shrink-0" title="Back">
            <ArrowLeft className="w-4 h-4" />
          </button>
          {noteFolder ? (
            <>
              <span
                className="w-5 h-5 rounded-[6px] flex items-center justify-center flex-shrink-0"
                style={{ backgroundColor: `${collectionColor(noteFolder)}1F` }}
              >
                <FolderIcon className="w-3 h-3" style={{ color: collectionColor(noteFolder) }} strokeWidth={1.8} />
              </span>
              <span className="font-body text-[13px] text-muted-foreground truncate flex-1 min-w-0">{noteFolder.name}</span>
            </>
          ) : (
            <span className="font-body text-[13px] text-muted-foreground flex-1 min-w-0">Notes</span>
          )}
          {selected && (
            <div className="flex items-center gap-1 flex-shrink-0">
              {(isEditing
                ? <button onClick={() => { persistNote(selected, false); setEditingId(null); }} className="mr-1 bg-[#3A352F] text-[#FAF9F6] rounded-full text-xs px-3.5 py-1.5">Done</button>
                : <button onClick={() => setEditingId(selected.id)} className="mr-1 border border-[#A7773F] text-[#A7773F] rounded-full text-xs px-3.5 py-1.5">Edit</button>)}
              <button onClick={() => (selected.note_type === "list" ? setListShare(selected) : shareNote(selected))} disabled={sharing} className="w-8 h-8 flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-secondary rounded-full transition-colors disabled:opacity-50" title="Share">
                <Share2 className="w-4 h-4" />
              </button>
              <button onClick={() => downloadNote(selected)} className="w-8 h-8 flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-secondary rounded-full transition-colors" title="Download">
                <Download className="w-4 h-4" />
              </button>
              <button onClick={() => remove(selected.id)} className="w-8 h-8 flex items-center justify-center text-muted-foreground/50 hover:text-destructive hover:bg-secondary rounded-full transition-colors" title="Delete">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        <div className="px-6 md:px-10 lg:px-14 pt-5">

        {selected && !isEditing && (
          <div className="flex flex-col gap-4">
            {isList && selected.cover_url && (
              <ListCover photos={listPhotos(selected)} title={selected.title} count={totalCount}
                onChange={(photos) => setPhotos(selected.id, photos)} />
            )}
            <div>
              {!(isList && selected.cover_url) && (
              <div className="flex items-start gap-3">
                <h1 className="flex-1 min-w-0 font-heading text-[24px] leading-tight text-foreground">{selected.title || "Untitled"}</h1>
                {isList && paperBtn}
              </div>
              )}
              {isList && selected.cover_url ? (
                <div className="flex items-center gap-3">
                  {selected.updated_date && <p className="flex-1 min-w-0 text-[11px] text-muted-foreground truncate">Edited {new Date(selected.updated_date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</p>}
                  {!selected.updated_date && <span className="flex-1" />}
                  {paperBtn}
                </div>
              ) : selected.updated_date && <p className="text-[11px] text-muted-foreground mt-1 truncate">Edited {new Date(selected.updated_date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}{isList && hasText(selected.list_note) ? ` · ${firstLine(selected.list_note)}` : ""}</p>}
              {isList && selected.shared_with?.length > 0 && (
                <button onClick={() => setListShare(selected)} className="mt-1.5 flex items-center gap-2 text-left">
                  <span className="flex">{selected.shared_with.slice(0, 4).map((m, i) => <span key={m.id} style={{ marginLeft: i ? -8 : 0 }}><Avatar person={m} size={22} ring="ring-2 ring-background" /></span>)}</span>
                  <span className="text-[12px] text-muted-foreground">Shared with {selected.shared_with.map((m) => m.first || m.name).join(", ")}</span>
                </button>
              )}
            </div>
            {isList ? (
              <>
                {selected.folder_id && folders.find((f) => f.id === selected.folder_id) && (
                  <span className="self-start -mt-2 text-[10.5px] font-medium px-2 py-0.5 rounded-full bg-[#E4E9D5] text-[#566033]">{folders.find((f) => f.id === selected.folder_id).name}</span>
                )}
                {renderChecklist()}
              </>
            ) : (
              <>
                <div className="ql-snow cursor-text" onClick={() => setEditingId(selected.id)}>
                  {stripHtml(selected.content)
                    ? <div className="ql-editor !p-0 !min-h-[120px] text-[15px] leading-relaxed text-foreground" dangerouslySetInnerHTML={{ __html: selected.content }} />
                    : <p className="text-sm text-muted-foreground italic min-h-[120px]">Nothing here yet. Tap to start writing.</p>}
                </div>
                <NoteAttachments attachments={selected.attachments} onPreview={setViewerAttachment} />
                <p className="text-[11px] text-muted-foreground text-center pt-6">Tap Edit or the text to make changes</p>
              </>
            )}
          </div>
        )}
        {selected && isEditing && (
          <div className="flex flex-col gap-4">
            {isBlank && (
              <div className="flex gap-2">
                <button onClick={() => switchNoteType("text")} className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm border transition-all ${!isList ? "bg-[#3A352F] text-[#FAF9F6] border-[#3A352F]" : "bg-card text-muted-foreground border-border hover:border-muted-foreground/30"}`}>
                  <FileText className="w-4 h-4" /> Note
                </button>
                <button onClick={() => switchNoteType("list")} className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm border transition-all ${isList ? "bg-[#3A352F] text-[#FAF9F6] border-[#3A352F]" : "bg-card text-muted-foreground border-border hover:border-muted-foreground/30"}`}>
                  <List className="w-4 h-4" /> List
                </button>
                <button onClick={toHandwrite} className="flex items-center gap-2 px-4 py-2 rounded-full text-sm border transition-all bg-card text-muted-foreground border-border hover:border-muted-foreground/30">
                  <PenLine className="w-4 h-4" /> Handwrite
                </button>
              </div>
            )}
            <div className="flex items-center gap-2">
              {isList ? <List className="w-4 h-4 text-[#B49399] flex-shrink-0" /> : <FileText className="w-4 h-4 text-muted-foreground flex-shrink-0" />}
              <input value={selected.title} onChange={(e) => setSelected({ ...selected, title: e.target.value })} placeholder={isList ? "List name (e.g. Grocery)" : "Title"} className="flex-1 bg-transparent border-0 border-b border-border rounded-none text-foreground text-[19px] font-heading px-0 py-1 outline-none focus:border-ring transition-colors" autoFocus />
              {isList && paperBtn}
            </div>

            <div className="flex items-center gap-2">
              <FolderIcon className="w-3.5 h-3.5 text-muted-foreground" />
              <select value={selected.folder_id || ""} onChange={(e) => { if (e.target.value === "__new") setGroupSheet({ preselect: [selected.id], onlyThis: true }); else changeFolder(e.target.value); }} className="bg-card border border-border rounded-lg px-3 py-1.5 text-xs text-muted-foreground outline-none focus:border-ring transition-colors">
                <option value="">No collection</option>
                {folders.filter((f) => !f.archived || f.id === selected.folder_id).map((f) => <option key={f.id} value={f.id}>{f.emoji && f.icon_type === "emoji" && !/^https?:/.test(f.emoji) && f.emoji !== "📁" ? `${f.emoji} ` : ""}{f.name}</option>)}
                <option value="__new">+ New collection…</option>
              </select>
            </div>

            {isList ? (
              renderChecklist()
            ) : (
              <>
                <div className="bg-card rounded-xl overflow-hidden border border-border quill-notes">
                  <ReactQuill theme="snow" value={selected.content || ""} onChange={(val) => setSelected({ ...selected, content: val })} modules={{ toolbar: [[{ size: ["small", false, "large", "huge"] }], ["bold", "italic", "underline", "strike"], [{ list: "ordered" }, { list: "bullet" }], ["link", "blockquote", "clean"]] }} style={{ minHeight: "320px" }} />
                </div>
                <NoteAttachments attachments={selected.attachments} onRemove={removeAttachment} onPreview={setViewerAttachment} />
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] text-[#A7773F] px-1">Saved automatically</span>
                  <button data-tour="note-attach" onClick={() => setShowAttachmentSheet(true)} className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground px-3 py-2 rounded-lg text-sm transition-colors"><Paperclip className="w-4 h-4" /> Attach</button>
                  <button onClick={() => { const t = noteText(selected); if (t.length < 15) { toast({ title: "Add the recipe or instructions to the note first" }); return; } setImportSource({ text: t, title: selected.title || "" }); setImportOpen(true); }}
                    data-tour="note-makelist" className="flex items-center gap-1.5 text-[#8A5F2F] px-3 py-2 rounded-lg text-sm"><ListChecks className="w-4 h-4" /> Make a list from this</button>
                </div>
              </>
            )}
          </div>
        )}
        </div>

        <SpotlightTour key={`tour-${isList ? "list" : "note"}`} id={isList ? "notes-checklist" : "notes-note"} ready={!!selected?.id && (isList || isEditing)} />
        <AttachmentSheet open={showAttachmentSheet} onClose={() => setShowAttachmentSheet(false)} onUpload={handleUpload} />
        {selected && <ListInstructionsSheet open={listNoteOpen} title={selected.title} value={selected.list_note || ""}
          onChange={(html) => setSelected((sel) => (sel ? { ...sel, list_note: html } : sel))} onClose={() => setListNoteOpen(false)}
          done={selected.list_steps_done || []} onDoneChange={(d) => setSelected((sel) => (sel ? { ...sel, list_steps_done: d } : sel))} />}
        {selected?.note_type === "handwrite" && (
          <HandwriteEditor key={selected.id} note={selected} onClose={closeHandwrite}
            {...(selected.notebook_id ? (() => { const list = notebookPages(notes, selected.notebook_id); const i = list.findIndex((n) => n.id === selected.id);
              return { onNav: navPage, hasPrev: i > 0, hasNext: i >= 0 && i < list.length - 1, notebookName: notebooks.find((b) => b.id === selected.notebook_id)?.name || "" }; })() : {})} onSaved={(p) => setNotes(prev => prev.map(n => n.id === p.id ? { ...n, ...p } : n))}
            onDelete={(p) => remove(p.id)} />
        )}
        {coverAsk && <CoverAsk title={coverAsk.title} onPicked={(urls) => addPhotos(coverAsk.id, urls)} onClose={() => setCoverAsk(null)} />}
        <ImportListSheet open={importOpen} onClose={() => { setImportOpen(false); setImportSource(null); }} source={importSource}
          lists={notes.filter(n => n.note_type === "list")} currentListId={selected?.note_type === "list" ? selected.id : null} onAdd={addImported} />
        <AttachmentViewer attachment={viewerAttachment} onClose={() => setViewerAttachment(null)} />
      </div>
    );
  }

  if (openCollection) {
    return (
      <div className="max-w-[900px] mx-auto w-full pb-8">
        <div className="sticky top-0 z-10 bg-background/95 backdrop-blur-sm px-6 md:px-10 lg:px-14 pb-4 border-b border-border flex items-center gap-2.5" style={{ paddingTop: "1.25rem" }}>
          <button onClick={() => setOpenCollection(null)} className="w-9 h-9 flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors flex-shrink-0" title="Back to collections">
            <ArrowLeft className="w-4 h-4" />
          </button>
          <span
            className="w-6 h-6 rounded-[7px] flex items-center justify-center flex-shrink-0"
            style={{ backgroundColor: `${collectionColor(openCollection)}1F` }}
          >
            <FolderIcon className="w-3.5 h-3.5" style={{ color: collectionColor(openCollection) }} strokeWidth={1.8} />
          </span>
          <h1 className="font-heading text-[17px] text-foreground flex-1 min-w-0 truncate">{openCollection.name}</h1>
          <button onClick={() => setLongPressFolder(openCollection)} className="w-9 h-9 flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors flex-shrink-0" title="Edit collection">
            <Pencil className="w-4 h-4" />
          </button>
        </div>
        <div className="px-6 md:px-10 lg:px-14 pt-5 space-y-5">
        <button onClick={() => startNewNote(openCollection.id)} className="w-full h-[60px] flex items-center gap-3 bg-card border border-border rounded-2xl pl-4 pr-5 text-left transition-all hover:shadow-[0_8px_24px_-14px_rgba(0,0,0,0.14)] hover:-translate-y-0.5 active:translate-y-0">
          <span className="w-8 h-8 rounded-full bg-[#B49399] flex items-center justify-center flex-shrink-0">
            <Plus className="w-3.5 h-3.5 text-white" strokeWidth={1.8} />
          </span>
          <span className="font-body text-[14px] text-muted-foreground">Add a note to {openCollection.name}…</span>
        </button>

        {collectionNotes.length === 0 ? (
          <div className="bg-card border border-border rounded-2xl py-10 text-center">
            <p className="font-body text-[15px] text-muted-foreground">No notes in this collection yet.</p>
          </div>
        ) : (
          <div className="bg-card border border-border rounded-2xl overflow-hidden">
            {collectionNotes.map((n, i) => (
              <div key={n.id} className={`flex items-center transition-colors ${i !== 0 ? "border-t border-border/60" : ""}`}>
                <button onClick={() => setSelected(n)} className="flex-1 min-w-0 h-[58px] flex items-center px-4 text-left hover:bg-secondary/60 transition-colors">
                  <div className="flex-1 min-w-0">
                    <p className="font-body text-[15px] font-medium text-foreground truncate leading-snug">{n.title || "Untitled"}</p>
                    <p className="font-body text-[12px] text-muted-foreground mt-0.5 truncate">{n.note_type === "list" ? `${(n.list_items || []).length} items` : (stripHtml(n.content) || "Empty note")}</p>
                  </div>
                </button>
                <button onClick={() => setNoteMenu(n)} className="w-8 h-8 mr-3 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors flex-shrink-0"><MoreHorizontal className="w-4 h-4" /></button>
              </div>
            ))}
          </div>
        )}
        </div>

        <CollectionSheet
          folder={longPressFolder}
          onClose={() => setLongPressFolder(null)}
          onUpdate={updateCollection}
          onDelete={deleteCollection}
        />
        <NoteMenuSheet
          note={noteMenu}
          folders={folders}
          onClose={() => setNoteMenu(null)}
          onDelete={remove}
          onMove={moveNoteToFolder}
          onPin={togglePin}
          notebooks={notebooks} onMoveNotebook={moveToNotebook} onNewNotebook={(n) => { setNoteMenu(null); setNbSheet({ movePage: n }); }}
          onEdit={(n) => { setNoteMenu(null); setSelected(n); setEditingId(n.id); }}
          onShare={(n) => { setNoteMenu(null); if (n.note_type === "list") setListShare(n); else shareNote(n); }}
        />
        {shareListEl}
      </div>
    );
  }

  return (
    <>
      <NotesLanding
        notes={notes}
        folders={folders}
        savedPlaces={savedPlaces}
        loading={loading}
        onQuickCapture={(type) => startNewNote(null, type)}
        onOpenCollection={(f) => setOpenCollection(f)}
        onOpenNote={(n) => setSelected(n)}
        sharedIn={sharedIn}
        onOpenShared={(l) => setSharedOpen(l)}
        onNewCollection={() => setShowNewCollection(true)}
        onLongPressCollection={(f) => setLongPressFolder(f)}
        onNoteMenu={(n) => setNoteMenu(n)}
        onNewGroup={(ids) => setGroupSheet({ preselect: ids || [] })}
        onAddPlace={openAddPlace}
        onPlaceMenu={(p) => setPlaceMenu(p)}
        onPlaceOpen={(p) => setPlaceView(p)}
        onPlaceCoords={savePlaceCoords}
        notebooksSlot={(notebooks.length > 0 || notes.some((n) => n.note_type === "handwrite")) ? (
          <section className="space-y-2.5 pt-1" data-tour="notes-notebooks">
            <div className="flex items-baseline justify-between">
              <h2 className="font-heading text-[17px] text-foreground leading-tight">Notebooks</h2>
              <button type="button" onClick={() => setNbSheet({})} className="font-body text-[12.5px] text-[#A7773F]">+ New notebook</button>
            </div>
            {notebooks.length === 0 ? (
              <button type="button" onClick={() => setNbSheet({})} className="w-full text-left bg-card border border-dashed border-border rounded-2xl px-4 py-3 font-body text-[12.5px] text-muted-foreground">
                Keep your handwritten pages together under a cover.
              </button>
            ) : (
              <div className="flex gap-4 overflow-x-auto no-scrollbar -mx-1 px-1 pb-1">
                {notebooks.map((b) => {
                  const count = notes.filter((n) => n.notebook_id === b.id).length;
                  return (
                    <button key={b.id} type="button" className="flex-shrink-0 text-left w-[84px] select-none [-webkit-touch-callout:none]"
                      onClick={() => { if (!nbHold.current.held) setOpenNotebookId(b.id); }}
                      onContextMenu={(e) => { e.preventDefault(); setNbSheet({ notebook: b }); }}
                      onTouchStart={() => { nbHold.current.held = false; clearTimeout(nbHold.current.t); nbHold.current.t = setTimeout(() => { nbHold.current.held = true; setNbSheet({ notebook: b }); }, 500); }}
                      onTouchEnd={() => clearTimeout(nbHold.current.t)} onTouchMove={() => clearTimeout(nbHold.current.t)}>
                      <NotebookCover notebook={b} width={84} />
                      <span className="block font-body text-[12.5px] text-foreground truncate mt-2">{b.name}</span>
                      <span className="block font-body text-[11px] text-muted-foreground">{count} {count === 1 ? "page" : "pages"}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        ) : null}
        touring={touring}
        tourView={placesOnly ? null : tourView}
        placesOnly={placesOnly}
        socialSlot={<SocialPlaces onSavePlace={saveSharedPlace} onMarkVisited={markPlanVisited} onOpenPlan={openPlanPlace} onNewPlan={() => setNewPlanOpen(true)} startOpen={socialOpen} toast={toast} />}
        planTag={(pl) => { const pp = planForPlace(socialState, pl); return pp ? `Plan · ${planWhenShort(pp) || "soon"}` : null; }}
      />
      {placesOnly
        ? <SpotlightTour id="places-2" ready={!loading} />
        : <SpotlightTour id="notes-2" ready={!loading} onActive={setTouring} onStep={(st) => setTourView(st?.view || null)} />}
      {openNotebook && (
        <NotebookView notebook={openNotebook} pages={notebookPages(notes, openNotebook.id)} onBack={() => setOpenNotebookId(null)}
          onOpenPage={(p) => setSelected(p)} onNewPage={() => newNotebookPage(openNotebook)} onEditCover={() => setNbSheet({ notebook: openNotebook })}
          onPageMenu={(p) => setNoteMenu(p)} />
      )}
      {nbSheet && (
        <NotebookSheet notebook={nbSheet.notebook} userName={user?.full_name} onClose={() => setNbSheet(null)} onSave={saveNotebook} onDelete={deleteNotebook} />
      )}
      <NewCollectionSheet
        open={showNewCollection}
        onClose={() => setShowNewCollection(false)}
        onCreate={createCollection}
      />
      <CollectionSheet
        folder={longPressFolder}
        onClose={() => setLongPressFolder(null)}
        onUpdate={updateCollection}
        onDelete={deleteCollection}
      />
      <NoteMenuSheet
        note={noteMenu}
        folders={folders}
        onClose={() => setNoteMenu(null)}
        onDelete={remove}
        onMove={moveNoteToFolder}
        onPin={togglePin}
        notebooks={notebooks} onMoveNotebook={moveToNotebook} onNewNotebook={(n) => { setNoteMenu(null); setNbSheet({ movePage: n }); }}
        onEdit={(n) => { setNoteMenu(null); setSelected(n); setEditingId(n.id); }}
        onShare={(n) => { setNoteMenu(null); if (n.note_type === "list") setListShare(n); else shareNote(n); }}
        onNewCollection={(n) => { setNoteMenu(null); if (n.note_type === "list") setGroupSheet({ preselect: [n.id] }); else setShowNewCollection(true); }}
      />
      {groupSheetEl}
      {shareListEl}
      <PlaceFormSheet
        key={placeForm ? placeForm.id || "new" : "closed"}
        form={placeForm}
        onChange={setPlaceForm}
        onClose={() => setPlaceForm(null)}
        onSaveMany={savePlacesFromLink}
        onSave={savePlace}
      />
      <PlaceViewSheet
        place={placeView}
        onClose={() => setPlaceView(null)}
        onEdit={(p) => { setPlaceView(null); openEditPlace(p); }}
        onPatch={patchPlace}
        onReview={setReviewFor}
        onShare={(pl, mode) => (mode === "plan" ? planOnCalendar(pl) : setPlaceShare({ place: pl, mode }))}
        social={socialState}
        onSaveShared={async (pl) => { await saveSharedPlace(pl); setPlaceView(null); toast({ title: "Saved to your places" }); }}
        onMarkVisited={markPlanVisited}
        toast={toast}
      />
      {reviewFor && (
        <ReviewSheet
          key={reviewFor.id}
          place={reviewFor}
          onClose={() => setReviewFor(null)}
          onSave={async (patch) => {
            let target = reviewFor;
            if (reviewFor._planId) {
              // A plan's place may not be saved yet; save it, then close the plan.
              if (!savedPlaces.some((x) => x.id === reviewFor.id)) target = await saveSharedPlace(reviewFor);
              closePlan(reviewFor._planId).catch(() => {});
            }
            const merged = { ...target, ...patch };
            await patchPlace(target.id, patch);
            setReviewFor(null);
            if (patch.reviewed_at || (reviewFor.review_share && reviewFor.review_share !== "private")) syncReview(merged);
            if (patch.reviewed_at) toast({ title: merged.review_share && merged.review_share !== "private" ? "Review saved and shared" : "Review saved" });
          }}
        />
      )}
      {newPlanOpen && <NewPlanSheet places={savedPlaces} onClose={() => setNewPlanOpen(false)} onPick={(pl) => { setNewPlanOpen(false); planOnCalendar(pl); }} />}
      {placeShare && <SharePlanSheet place={placeShare.place} mode={placeShare.mode} onClose={() => setPlaceShare(null)} onDone={(msg) => toast({ title: msg })} />}
      <PlaceMenuSheet
        place={placeMenu}
        onClose={() => setPlaceMenu(null)}
        onEdit={openEditPlace}
        onDelete={deletePlace}
      />
    </>
  );
}

function NoteMenuSheet({ note, folders, onClose, onDelete, onMove, onEdit, onPin, onShare, onNewCollection, notebooks = [], onMoveNotebook, onNewNotebook }) {
  if (!note) return null;
  const isList = note.note_type === "list";
  return (
    <div className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative w-full sm:max-w-sm bg-card rounded-t-3xl sm:rounded-3xl shadow-2xl border border-border overflow-hidden">
        <div className="flex items-center justify-between px-5 pt-4 pb-2">
          <div className="w-8" />
          <p className="font-heading text-base text-foreground truncate max-w-[200px]">{note.title}</p>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors">×</button>
        </div>
        <div className="h-1 w-10 rounded-full bg-border mx-auto mb-1" />
        <div className="px-2 pb-6 pt-2">
          <button onClick={() => onEdit(note)} className="w-full flex items-center gap-3 px-3 py-3 rounded-xl text-left text-foreground hover:bg-secondary transition-colors">
            <Pencil className="w-4 h-4" /> {isList ? "Edit checklist" : "Edit note"}
          </button>
          <button onClick={() => onPin(note)} className="w-full flex items-center gap-3 px-3 py-3 rounded-xl text-left text-foreground hover:bg-secondary transition-colors">
            <Pin className="w-4 h-4" /> {note.pinned ? "Unpin note" : "Pin note"}
          </button>
          <button onClick={() => onShare?.(note)} className="w-full flex items-center gap-3 px-3 py-3 rounded-xl text-left text-foreground hover:bg-secondary transition-colors">
            <Share2 className="w-4 h-4" /> {note.note_type === "list" ? (note.shared_with?.length ? `Shared with ${note.shared_with.map((m) => m.first || m.name).join(", ")}` : "Share with friends") : "Share"}
          </button>
          {note.note_type === "handwrite" && onMoveNotebook && (
            <>
              <div className="border-t border-border my-2" />
              <div className="px-3 pb-2"><p className="font-body text-[11px] uppercase tracking-wider text-muted-foreground">Notebook</p></div>
              {note.notebook_id && (
                <button onClick={() => onMoveNotebook(note, null)} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left text-muted-foreground hover:bg-secondary transition-colors">
                  <X className="w-4 h-4" /> Take out of notebook
                </button>
              )}
              {notebooks.filter((b) => b.id !== note.notebook_id).map((b) => (
                <button key={b.id} onClick={() => onMoveNotebook(note, b.id)} className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left text-foreground hover:bg-secondary transition-colors">
                  <NotebookCover notebook={b} width={16} /> {b.name}
                </button>
              ))}
              <button onClick={() => onNewNotebook?.(note)} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left text-[#A7773F] hover:bg-secondary transition-colors">
                <Plus className="w-4 h-4" /> New notebook
              </button>
            </>
          )}
          <div className="border-t border-border my-2" />
          <div className="px-3 pb-2">
            <p className="font-body text-[11px] uppercase tracking-wider text-muted-foreground">Move to</p>
          </div>
          <button onClick={() => onMove(note.id, null)} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left text-muted-foreground hover:bg-secondary transition-colors">
            <FolderIcon className="w-4 h-4" /> No collection
          </button>
          {folders.filter((f) => !f.archived).map((f) => (
            <button key={f.id} onClick={() => onMove(note.id, f.id)} className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-secondary transition-colors ${note.folder_id === f.id ? "text-foreground font-medium" : "text-muted-foreground"}`}>
              <FolderIcon className="w-4 h-4" /> {f.name}
            </button>
          ))}
          {onNewCollection && (
            <button onClick={() => onNewCollection(note)} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left text-[#A7773F] hover:bg-secondary transition-colors">
              <Plus className="w-4 h-4" /> New collection
            </button>
          )}
          <div className="border-t border-border my-2" />
          <button onClick={() => onDelete(note.id)} className="w-full flex items-center gap-3 px-3 py-3 rounded-xl text-left text-destructive hover:bg-secondary transition-colors">
            <Trash2 className="w-4 h-4" /> {isList ? "Delete checklist" : "Delete note"}
          </button>
        </div>
      </div>
    </div>
  );
}

// Pick the closest of our own categories from Google's place types.
function guessPlaceType(types = [], primary = "") {
  const t = new Set(types);
  const has = (...k) => k.some((x) => t.has(x));
  if (has("cafe", "coffee_shop", "bakery", "tea_house")) return "Café";
  if (has("bar", "night_club", "wine_bar", "pub")) return "Bar";
  if (has("restaurant", "meal_takeaway", "meal_delivery", "food") || /restaurant/i.test(primary)) return "Restaurant";
  if (has("beauty_salon", "hair_salon", "hair_care", "nail_salon", "barber_shop", "spa", "day_spa", "beautician", "makeup_artist", "skin_care_clinic", "tanning_studio", "massage")) return "Beauty";
  if (has("lodging", "hotel", "resort_hotel", "bed_and_breakfast")) return "Hotel";
  if (has("park", "national_park", "state_park", "playground")) return "Park";
  if (has("tourist_attraction", "museum", "art_gallery", "amusement_park", "zoo", "aquarium", "landmark")) return "Attraction";
  if (has("store", "shopping_mall", "clothing_store", "book_store", "home_goods_store", "market", "supermarket")) return "Shop";
  return "";
}

// Add/edit a saved place. Type a name to find the real place: its address,
// category and a photo fill in automatically. A place can still be typed by hand.
// Tidy a typed web address or social handle into a full link.
function normUrl(v) {
  const t = String(v || "").trim();
  if (!t) return null;
  return /^https?:\/\//i.test(t) ? t : `https://${t}`;
}
function normSocial(v, kind) {
  const t = String(v || "").trim();
  if (!t) return null;
  if (/^https?:\/\//i.test(t) || /\.(com|net)\//i.test(t)) return normUrl(t);
  const h = t.replace(/^@/, "");
  return kind === "tiktok" ? `https://www.tiktok.com/@${h}` : `https://www.instagram.com/${h}/`;
}
const handleOf = (url) => { const m = String(url || "").match(/(?:instagram\.com\/|tiktok\.com\/@)([A-Za-z0-9._]+)/); return m ? `@${m[1]}` : ""; };
const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; } };

function PlaceFormSheet({ form, onChange, onClose, onSave, onSaveMany }) {
  const [nameHits, setNameHits] = useState([]);
  const [nameSearching, setNameSearching] = useState(false);
  const [typedName, setTypedName] = useState(false);
  const [showLink, setShowLink] = useState(() => !!form?._link);
  const [moreTypes, setMoreTypes] = useState(false);
  const [extras, setExtras] = useState(() => !!(form?.id && (form.visited || form.website_url || form.instagram_url || form.tiktok_url)));
  const [manual, setManual] = useState(false);
  const scopeCity = (() => { try { const v = localStorage.getItem("guia-place-scope") || ""; return v === "Anywhere" ? "" : v; } catch { return ""; } })();
  const [suggestions, setSuggestions] = useState([]);
  const [searching, setSearching] = useState(false);
  const [filling, setFilling] = useState(false);
  const nameTimer = useRef(null);
  const debounceTimer = useRef(null);
  const formRef = useRef(form);
  const [picking, setPicking] = useState(false);
  formRef.current = form;
  // Keep the ref current between quick back-to-back patches (e.g. link source, then the place).
  const patch = (p) => { formRef.current = { ...formRef.current, ...p }; onChange(formRef.current); };

  useEffect(() => {
    if (!form || !typedName || form.name.trim().length < 2) { setNameHits([]); return; }
    clearTimeout(nameTimer.current);
    nameTimer.current = setTimeout(async () => {
      setNameSearching(true);
      try {
        const { predictions } = await base44.integrations.Core.SearchPlacesAutocomplete({ input: form.name, kind: "place", city: scopeCity });
        setNameHits(predictions || []);
      } catch { setNameHits([]); } finally { setNameSearching(false); }
    }, 300);
    return () => clearTimeout(nameTimer.current);
  }, [form?.name, typedName]);

  useEffect(() => {
    if (!form) { setSuggestions([]); return; }
    if (!form.address || form.address.trim().length < 2 || form.place_id) { setSuggestions([]); return; }
    clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(async () => {
      setSearching(true);
      try {
        const { predictions } = await base44.integrations.Core.SearchPlacesAutocomplete({ input: form.address });
        setSuggestions(predictions || []);
      } catch {
        setSuggestions([]);
      } finally {
        setSearching(false);
      }
    }, 350);
    return () => clearTimeout(debounceTimer.current);
  }, [form?.address]);

  // Opened from a search result: fill it in straight away.
  useEffect(() => {
    if (form?._hit) { const h = form._hit; patch({ _hit: undefined }); choosePlace(h); }
  }, [form?._hit]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!form) return null;
  const chosen = !!(form.id || form.place_id || manual || filling);

  const pickSuggestion = (description) => {
    patch({ address: description, place_id: "" });
    setSuggestions([]);
  };

  // A real place was chosen: fill what we know now, then fetch the rest.
  const choosePlace = async (hit) => {
    setNameHits([]);
    setTypedName(false);
    patch({
      name: hit.name || (hit.description || "").split(",")[0],
      address: hit.secondary || hit.description,
      place_id: hit.placeId,
      type: guessPlaceType(hit.types) || formRef.current.type,
    });
    setFilling(true);
    try {
      const d = await base44.integrations.Core.LookupPlace({ place_id: hit.placeId });
      patch({
        name: d.name || formRef.current.name,
        address: d.address || formRef.current.address,
        maps_url: d.mapsUrl || "",
        type: guessPlaceType(d.types, d.primaryType) || formRef.current.type,
        website_url: d.website || formRef.current.website_url || "",
        instagram_url: d.instagram || formRef.current.instagram_url || "",
        tiktok_url: d.tiktok || formRef.current.tiktok_url || "",
      });
      if (d.url) {
        const blob = await (await fetch(d.url)).blob();
        const file = new File([blob], "place.jpg", { type: blob.type || "image/jpeg" });
        const { file_url } = await base44.integrations.Core.UploadFile({ file });
        patch({ photo_url: file_url, photo_credit: d.attribution || "Google" });
      }
    } catch (e) {
      console.error("Place lookup failed:", e); // the place itself is still usable
    } finally {
      setFilling(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative w-full sm:max-w-sm bg-card rounded-t-3xl sm:rounded-3xl shadow-2xl border border-border max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between px-5 pt-4 pb-2">
          <p className="font-heading text-lg text-foreground">{form.id ? "Edit place" : form._link && !chosen ? "Add from a link" : "Save a place"}</p>
          <button onClick={onClose} aria-label="Close" className="w-8 h-8 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-5 pb-6 pt-2 space-y-3">
          {!chosen && (
            <>
              {!form._link && <div className="relative">
                <div className="flex items-center gap-2 bg-secondary border border-border rounded-xl px-3.5">
                  <Search className="w-4 h-4 text-muted-foreground flex-shrink-0" strokeWidth={1.6} />
                  <input
                    autoFocus
                    value={form.name}
                    onChange={(e) => { setTypedName(true); patch({ name: e.target.value, place_id: "" }); }}
                    placeholder={`Search a place${scopeCity ? ` in ${scopeCity}` : ""}`}
                    autoComplete="off"
                    className="flex-1 min-w-0 bg-transparent py-2.5 text-[14px] text-foreground outline-none"
                  />
                </div>
                {(nameHits.length > 0 || nameSearching) && (
                  <div className="mt-1 bg-card border border-border rounded-xl py-1 max-h-64 overflow-y-auto">
                    {nameSearching && nameHits.length === 0 ? (
                      <p className="px-3 py-2 font-body text-[12px] text-muted-foreground">Searching…</p>
                    ) : (
                      nameHits.map((h) => (
                        <button key={h.placeId} onClick={() => choosePlace(h)} className="w-full text-left px-3 py-2 hover:bg-secondary transition-colors">
                          <span className="block font-body text-[13.5px] text-foreground truncate">{h.name || h.description}</span>
                          {h.secondary && <span className="block font-body text-[11.5px] text-muted-foreground truncate">{h.secondary}</span>}
                        </button>
                      ))
                    )}
                  </div>
                )}
                {form.name.trim().length > 1 && !nameSearching && (
                  <button onClick={() => { setManual(true); setNameHits([]); }} className="mt-2 font-body text-[12px] text-muted-foreground hover:text-foreground">
                    Not listed? Save “{form.name.trim()}” by hand
                  </button>
                )}
              </div>}
              {showLink ? (
                <LinkPlaceImport
                  bare={!!form._link}
                  onPickOne={(p, src) => { patch({ source_url: src?.url || "", source_kind: src?.kind || "", notes: p.why ? cleanNote(`From the post: "${p.why}"`) || formRef.current.notes : formRef.current.notes }); choosePlace({ placeId: p.placeId, name: p.name, secondary: p.address, types: p.types }); }}
                  onSaveMany={onSaveMany} />
              ) : (
                <button onClick={() => setShowLink(true)} className="w-full flex items-center justify-center gap-1.5 py-2 font-body text-[12.5px] text-[#A7773F]">
                  <Link2 className="w-3.5 h-3.5" strokeWidth={1.8} /> Or paste a TikTok, Instagram or Maps link
                </button>
              )}
            </>
          )}
          {chosen && (
            <>
          {picking && <PlacePhotoPicker place={form} onClose={() => setPicking(false)} onPick={(ph) => { patch(ph); setPicking(false); }} />}
          {!form.photo_url && !filling && (form.place_id || form.name.trim()) && (
            <button type="button" onClick={() => setPicking(true)} className="w-full h-11 mb-2 rounded-2xl border border-dashed border-border text-[13px] text-muted-foreground inline-flex items-center justify-center gap-1.5"><Camera className="w-4 h-4" />Add a photo</button>
          )}
          {(form.photo_url || filling) && (
            <div className="relative h-32 rounded-2xl overflow-hidden bg-secondary">
              {form.photo_url && <img src={form.photo_url} alt="" className="w-full h-full object-cover" />}
              {filling && <div className="absolute inset-0 flex items-center justify-center bg-black/30 text-white text-xs">Finding details and a photo…</div>}
              {form.photo_url && !filling && (
                <>
                  <span className="absolute bottom-1.5 left-2 text-[10px] text-white/90 drop-shadow">{form.photo_credit ? `Photo: ${form.photo_credit}` : ""}</span>
                  <button type="button" onClick={() => setPicking(true)} className="absolute bottom-2 right-2 h-7 px-2.5 rounded-full bg-black/45 text-white text-[11.5px] inline-flex items-center gap-1"><Camera className="w-3.5 h-3.5" />Change photo</button>
                  <button onClick={() => patch({ photo_url: "", photo_credit: "" })} aria-label="Remove photo" className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/45 text-white flex items-center justify-center">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
          )}

          <input
            value={form.name}
            onChange={(e) => patch({ name: e.target.value })}
            placeholder="Name"
            className="w-full bg-transparent border-0 p-0 font-heading text-[20px] text-foreground outline-none"
          />
          <div className="relative">
            <input
              value={form.address}
              onChange={(e) => patch({ address: e.target.value, place_id: "" })}
              placeholder="Address"
              autoComplete="off"
              className="w-full bg-transparent border-0 p-0 -mt-2 text-[12.5px] text-muted-foreground outline-none"
            />
            {(suggestions.length > 0 || searching) && (
              <div className="absolute left-0 right-0 bottom-full mb-1 bg-card border border-border rounded-xl shadow-lg z-10 py-1 max-h-52 overflow-y-auto">
                {searching && suggestions.length === 0 ? (
                  <p className="px-3 py-2 font-body text-[12px] text-muted-foreground">Searching…</p>
                ) : (
                  suggestions.map((s) => (
                    <button
                      key={s.placeId}
                      onClick={() => pickSuggestion(s.description)}
                      className="w-full text-left px-3 py-2 font-body text-[12.5px] text-foreground hover:bg-secondary transition-colors truncate"
                    >
                      {s.description}
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
          {form.source_url && !form.id && (
            <p className="text-[11.5px] text-muted-foreground">From {form.source_kind === "tiktok" ? "TikTok" : form.source_kind === "instagram" ? "Instagram" : "a link"}. Check it's right, then save.</p>
          )}
          <div className="flex flex-wrap gap-1.5">
            {(moreTypes ? PLACE_TYPES : [...new Set([...(form.type && PLACE_TYPES.includes(form.type) ? [form.type] : []), ...PLACE_TYPES.slice(0, 3)])]).map((t) => (
              <button key={t} type="button" onClick={() => patch({ type: form.type === t ? "" : t })}
                className={`px-3 py-1.5 rounded-full text-[12.5px] font-medium transition-colors ${form.type === t ? "bg-[#3A352F] text-[#FAF9F6]" : "border border-border text-foreground"}`}>
                {t}
              </button>
            ))}
            {!moreTypes && <button type="button" onClick={() => setMoreTypes(true)} className="px-3 py-1.5 rounded-full text-[12.5px] border border-border text-muted-foreground">More</button>}
          </div>
          <textarea
            value={form.notes || ""}
            onChange={(e) => patch({ notes: e.target.value })}
            rows={2}
            placeholder="Note: what to order, who recommended it…"
            className="w-full bg-secondary border border-border rounded-xl px-4 py-2.5 text-[14px] text-foreground outline-none focus:border-ring transition-colors resize-none"
          />
          <button type="button" onClick={() => setExtras((v) => !v)} className="w-full flex items-center justify-between py-1 font-body text-[13px] text-muted-foreground">
            <span>Links, been there</span>
            <ChevronDown className={`w-4 h-4 transition-transform ${extras ? "rotate-180" : ""}`} />
          </button>
          {extras && (
            <>
          <div>
            <label className="font-body text-[12px] text-muted-foreground mb-1 block">Links</label>
            <div className="space-y-1.5">
              {[["website_url", Globe, "Website"], ["instagram_url", Instagram, "Instagram, e.g. @caiahouston"], ["tiktok_url", Music2, "TikTok, e.g. @caiahouston"]].map(([k, Icon, ph]) => (
                <div key={k} className="flex items-center gap-2 bg-secondary border border-border rounded-xl px-3">
                  <Icon className="w-4 h-4 text-muted-foreground flex-shrink-0" strokeWidth={1.6} />
                  <input value={form[k] || ""} onChange={(e) => patch({ [k]: e.target.value })} placeholder={ph} autoComplete="off" inputMode="url"
                    className="flex-1 min-w-0 bg-transparent py-2.5 text-[14px] text-foreground outline-none" />
                </div>
              ))}
            </div>
          </div>
          <button type="button" onClick={() => patch({ visited: !form.visited, visited_on: !form.visited && !form.visited_on ? new Date().toISOString().slice(0, 10) : form.visited_on })}
            className="w-full flex items-center justify-between bg-secondary border border-border rounded-xl px-4 py-2.5">
            <span className="text-[14px] text-foreground">Been there</span>
            <span className="relative w-10 h-6 rounded-full transition-colors" style={{ backgroundColor: form.visited ? "#3A352F" : "#E7D9C6" }}>
              <span className="absolute top-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-all" style={{ left: form.visited ? "18px" : "2px" }} />
            </span>
          </button>
          {form.visited && (
            <div className="flex items-end justify-between gap-3">
              <div>
                <label className="font-body text-[12px] text-muted-foreground mb-1 block">Your rating</label>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} type="button" aria-label={`${n} star${n === 1 ? "" : "s"}`} onClick={() => patch({ rating: form.rating === n ? 0 : n })}
                      className="text-[26px] leading-none" style={{ color: n <= (form.rating || 0) ? "#A7773F" : "#D9CBB3" }}>★</button>
                  ))}
                </div>
              </div>
              <div>
                <label className="font-body text-[12px] text-muted-foreground mb-1 block">Visited</label>
                <DateField value={form.visited_on || ""} onChange={(e) => patch({ visited_on: e.target.value })}
                  className="bg-secondary border border-border rounded-xl px-3 py-2 text-[13px] text-foreground outline-none" />
              </div>
            </div>
          )}
            </>
          )}
            </>
          )}
          {chosen && <button
            onClick={onSave}
            disabled={!form.name.trim() || filling}
            className="w-full py-2.5 rounded-full bg-[#3A352F] text-[#FAF9F6] text-[14px] font-medium flex items-center justify-center gap-1.5 disabled:opacity-40"
          >
            <Check className="w-4 h-4" /> {filling ? "One moment…" : "Save"}
          </button>}
        </div>
      </div>
    </div>
  );
}

function PlaceViewSheet({ place, onClose, onEdit, onPatch, onReview, onShare, social, onSaveShared, onMarkVisited, toast }) {
  const [settled, setSettled] = useState(false); // let the sheet slide in before the tour
  useEffect(() => { setSettled(false); if (!place?.id) return; const t = setTimeout(() => setSettled(true), 400); return () => clearTimeout(t); }, [place?.id]);
  // Places saved before links existed: look up the website and socials once.
  useEffect(() => {
    if (!place || !place.id || !place.place_id || place.links_checked) return;
    let alive = true;
    base44.integrations.Core.LookupPlace({ place_id: place.place_id, links_only: true })
      .then((d) => { if (alive) onPatch(place.id, { website_url: place.website_url || d.website || null, instagram_url: place.instagram_url || d.instagram || null, tiktok_url: place.tiktok_url || d.tiktok || null, links_checked: true }); })
      .catch(() => {});
    return () => { alive = false; };
  }, [place?.id]);
  // Photo picker and "find their socials" (both only when tapped: each costs a Google or AI call).
  const [picking, setPicking] = useState(false);
  const [finding, setFinding] = useState(false);
  const [found, setFound] = useState(null); // { instagram, tiktok } waiting for a yes
  useEffect(() => { setFound(null); setPicking(false); }, [place?.id]);
  const findSocials = async () => {
    setFinding(true); setFound(null);
    try {
      const d = await base44.integrations.Core.InvokeLLM({
        prompt: `Search the web for the official Instagram and TikTok accounts of this exact business: "${place.name}"${place.address ? `, ${place.address}` : ""}${place.website_url ? ` (website ${place.website_url})` : ""}. Only give an account you actually found that clearly belongs to this business at this location, not a fan page, a different branch with another name, or a similarly named place elsewhere. Return JSON {"instagram": "handle without @ or empty", "tiktok": "handle without @ or empty"}.`,
        add_context_from_internet: true,
        response_json_schema: { type: "object" },
      });
      const clean = (h) => String(h || "").trim().replace(/^@/, "").replace(/^https?:\/\/(www\.)?(instagram|tiktok)\.com\/@?/i, "").replace(/[/?#].*$/, "");
      const ig = place.instagram_url ? "" : clean(d?.instagram);
      const tt = place.tiktok_url ? "" : clean(d?.tiktok);
      setFound({ instagram: /^[A-Za-z0-9._]{2,30}$/.test(ig) ? ig : "", tiktok: /^[A-Za-z0-9._]{2,30}$/.test(tt) ? tt : "" });
    } catch { toast?.({ title: "Couldn't search right now. Try again later." }); }
    finally { setFinding(false); }
  };
  if (!place) return null;
  const rating = Number(place.rating) || 0;
  const visitedLabel = place.visited_on ? new Date(`${place.visited_on}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "";
  const href = place.maps_url || (place.address ? mapsUrl(place.address) : null);
  const plan = planForPlace(social, place);
  const saved = !!place.id && !place._unsaved;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onClose} />
      <SpotlightTour id="notes-place" ready={settled} />
      <div className="relative w-full sm:max-w-md bg-card rounded-t-3xl sm:rounded-3xl shadow-2xl border border-border overflow-hidden max-h-[88vh] overflow-y-auto">
        {place.photo_url ? (
          <div className="relative bg-charcoal">
            <button type="button" onClick={() => saved && setPicking(true)} className="block w-full" aria-label={saved ? "Change photo" : undefined}><img src={place.photo_url} alt="" className="block w-full h-auto min-h-[176px] max-h-[52vh] object-cover" /></button>
            {saved && <button type="button" onClick={() => setPicking(true)} className="absolute bottom-2 left-3 h-7 px-2.5 rounded-full bg-black/45 text-white text-[11.5px] inline-flex items-center gap-1"><Camera className="w-3.5 h-3.5" />Change photo</button>}
            <button onClick={onClose} aria-label="Close" className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/45 text-white flex items-center justify-center"><X className="w-4 h-4" /></button>
            {place.photo_credit && <span className="absolute bottom-2 right-3 text-[10px] text-white/80">{place.photo_credit}</span>}
          </div>
        ) : (
          <div className="flex items-center justify-between px-4 pt-3">
            {saved ? <button type="button" onClick={() => setPicking(true)} className="h-8 px-3 rounded-full border border-dashed border-border text-[12px] text-muted-foreground inline-flex items-center gap-1.5"><Camera className="w-3.5 h-3.5" />Add a photo</button> : <span />}
            <button onClick={onClose} aria-label="Close" className="w-8 h-8 flex items-center justify-center text-muted-foreground"><X className="w-4 h-4" /></button>
          </div>
        )}
        {picking && <PlacePhotoPicker place={place} onClose={() => setPicking(false)} onPick={(ph) => { onPatch(place.id, ph); setPicking(false); toast?.({ title: "Photo updated" }); }} />}
        <div className="px-5 pt-4 pb-6">
          <h3 className="font-heading text-[24px] leading-tight text-foreground">{place.name || "Untitled place"}</h3>
          <p className="text-[13px] text-muted-foreground mt-1">{[place.type, place.address].filter(Boolean).join(" · ")}</p>

          {plan && (
            <div className="mt-4 rounded-2xl bg-[#F3EDE6] border border-[#E8E2DA] px-4 py-3">
              <p className="text-[10.5px] tracking-[0.16em] uppercase text-[#8A5F27]">{plan.mine ? "Your plan" : `${plan.owner.first || plan.owner.name}'s plan`}</p>
              <p className="font-heading text-[20px] text-foreground mt-0.5">{plan.date ? new Date(`${plan.date}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }) : "Date to be set"}{plan.time ? ` · ${planTime(plan)}` : ""}</p>
              <PlanDetails plan={plan} meId={social?.me?.id} onMarkVisited={onMarkVisited} toast={toast} />
            </div>
          )}

          {saved && <div className="flex items-center gap-3 mt-4">
            <button type="button" data-tour="place-been" onClick={() => (place.visited ? onPatch(place.id, { visited: false, rating: 0, visited_on: null }) : onReview?.(place))}
              className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-medium border ${place.visited ? "bg-[#E8EBDD] border-[#C9D0B0] text-[#566033]" : "border-border text-muted-foreground"}`}>
              {place.visited ? `✓ Been there${visitedLabel ? ` · ${visitedLabel}` : ""}` : "Mark as been there"}
            </button>
            {place.visited && (
              <div className="flex gap-0.5" aria-label="Your rating">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" aria-label={`${n} star${n === 1 ? "" : "s"}`} onClick={() => onPatch(place.id, { rating: rating === n ? 0 : n })}
                    className="text-[22px] leading-none" style={{ color: n <= rating ? "#A7773F" : "#D9CBB3" }}>★</button>
                ))}
              </div>
            )}
          </div>}

          {place.visited && (
            <div className="mt-4 rounded-2xl bg-[#F3EDE6]/60 border border-[#E8E2DA] px-4 py-3">
              {place.review || place.review_tag || place.review_photo ? (
                <>
                  {place.review_tag && <p className="text-[12px] text-[#8A5F27]">{place.review_tag}</p>}
                  {place.review && <p className="font-heading italic text-[15px] text-foreground leading-snug mt-0.5 whitespace-pre-wrap">{place.review}</p>}
                  {place.review_photo && <img src={place.review_photo} alt="" className="mt-2 w-28 h-28 rounded-xl object-cover" />}
                  <div className="flex items-center justify-between mt-2">
                    <span className="text-[11.5px] text-muted-foreground">{(SHARE.find((x) => x.k === (place.review_share || "private")) || SHARE[0]).label}</span>
                    <button type="button" onClick={() => onReview?.(place)} className="text-[12.5px] text-[#A7773F]">Edit review</button>
                  </div>
                </>
              ) : (
                <button type="button" onClick={() => onReview?.(place)} className="text-[13.5px] text-muted-foreground">How was it? <span className="text-[#A7773F]">Write a review</span></button>
              )}
            </div>
          )}

          <CommunityReviews place={place} />

          <p className="text-[10.5px] font-semibold tracking-[0.14em] uppercase text-muted-foreground mt-5 mb-1.5">Notes</p>
          {place.notes
            ? <p className="text-[14.5px] text-foreground whitespace-pre-wrap leading-relaxed">{place.notes}</p>
            : saved ? <button onClick={() => onEdit(place)} className="text-[13.5px] text-muted-foreground">No notes yet. <span className="text-[#A7773F]">Add a note</span></button> : place.custom ? null : <p className="text-[13.5px] text-muted-foreground">Save this place to add your own notes.</p>}

          {(place.website_url || place.instagram_url || place.tiktok_url || place.source_url || (saved && !place.custom)) && (
            <>
              <p className="text-[10.5px] font-semibold tracking-[0.14em] uppercase text-muted-foreground mt-5 mb-1">Links</p>
              <div data-tour="place-links" className="divide-y divide-border/60">
                {[
                  [place.website_url, Globe, hostOf(place.website_url), "Website"],
                  [place.instagram_url, Instagram, handleOf(place.instagram_url) || "Instagram", "Instagram"],
                  [place.tiktok_url, Music2, handleOf(place.tiktok_url) || "TikTok", "TikTok"],
                  [place.source_url, Link2, place.source_kind === "tiktok" ? "The TikTok you saved" : place.source_kind === "instagram" ? "The Instagram post you saved" : "The link you saved", "Saved from"],
                ].filter(([u]) => u).map(([u, Icon, label, kind]) => (
                  <a key={kind} href={u} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 py-2.5">
                    <Icon className="w-4 h-4 text-[#A7773F] flex-shrink-0" strokeWidth={1.6} />
                    <span className="flex-1 min-w-0 text-[14px] text-foreground truncate">{label}</span>
                    <span className="text-[11.5px] text-muted-foreground">{kind}</span>
                  </a>
                ))}
                {saved && !place.custom && (!place.instagram_url || !place.tiktok_url) && !found && (
                  <button type="button" onClick={findSocials} disabled={finding} className="w-full flex items-center gap-3 py-2.5 text-left">
                    {finding ? <Loader2 className="w-4 h-4 text-[#A7773F] animate-spin flex-shrink-0" /> : <Search className="w-4 h-4 text-[#A7773F] flex-shrink-0" strokeWidth={1.6} />}
                    <span className="flex-1 text-[14px] text-[#8A5F27]">{finding ? "Looking…" : `Find their ${!place.instagram_url && !place.tiktok_url ? "Instagram and TikTok" : !place.instagram_url ? "Instagram" : "TikTok"}`}</span>
                  </button>
                )}
              </div>
              {found && (
                <div className="bg-[#F3EDE6] rounded-2xl px-3.5 py-3 mt-2 space-y-2.5">
                  {!found.instagram && !found.tiktok && <p className="text-[12.5px] text-foreground">Couldn't find their accounts. You can paste them in Edit → Links.</p>}
                  {[["instagram", "Instagram", (h) => `https://www.instagram.com/${h}/`], ["tiktok", "TikTok", (h) => `https://www.tiktok.com/@${h}`]].filter(([k]) => found[k]).map(([k, label, url]) => (
                    <div key={k}>
                      <p className="text-[12.5px] text-foreground">Found <span className="font-medium">@{found[k]}</span> on {label}. Is this them?</p>
                      <div className="flex flex-wrap gap-1.5 mt-1.5">
                        <button type="button" onClick={() => { onPatch(place.id, { [`${k}_url`]: url(found[k]) }); setFound((x) => { const n = { ...x, [k]: "" }; return n.instagram || n.tiktok ? n : null; }); }} className="h-8 px-3 rounded-full bg-[#3A352F] text-[#FAF9F6] text-[12px]">Yes, add it</button>
                        <a href={url(found[k])} target="_blank" rel="noopener noreferrer" className="h-8 px-3 rounded-full border border-border bg-card text-[12px] inline-flex items-center">Open to check</a>
                        <button type="button" onClick={() => setFound((x) => { const n = { ...x, [k]: "" }; return n.instagram || n.tiktok ? n : null; })} className="h-8 px-3 rounded-full border border-border bg-card text-[12px] text-muted-foreground">Not them</button>
                      </div>
                    </div>
                  ))}
                  {(found.instagram || found.tiktok) ? null : <button type="button" onClick={() => setFound(null)} className="text-[12px] text-muted-foreground underline">OK</button>}
                </div>
              )}
            </>
          )}

          <div data-tour="place-actions" className="flex gap-2 mt-6">
            {href && (
              <a href={href} target="_blank" rel="noopener noreferrer" className="flex-1 inline-flex items-center justify-center gap-2 bg-[#3A352F] text-[#FAF9F6] rounded-full py-2.5 text-[14px] font-medium">
                <Navigation className="w-4 h-4" /> Directions
              </a>
            )}
            {saved ? (
              <button onClick={() => onEdit(place)} className="flex-1 inline-flex items-center justify-center gap-2 border border-border rounded-full py-2.5 text-[14px] text-foreground">
                <Pencil className="w-4 h-4" /> Edit
              </button>
            ) : place.custom ? null : (
              <button onClick={() => onSaveShared?.(place)} className="flex-1 inline-flex items-center justify-center gap-2 border border-border rounded-full py-2.5 text-[14px] text-foreground">
                <MapPin className="w-4 h-4" /> Save to my places
              </button>
            )}
          </div>
          <div data-tour="place-friends" className="flex gap-2 mt-2">
            <button type="button" onClick={() => onShare?.(place, "share")} className="flex-1 inline-flex items-center justify-center gap-2 border border-[#A7773F] text-[#8A5F2F] rounded-full py-2.5 text-[14px]">
              <Share2 className="w-4 h-4" /> Share
            </button>
            <button type="button" onClick={() => onShare?.(place, "plan")} className="flex-1 inline-flex items-center justify-center gap-2 border border-[#A7773F] text-[#8A5F2F] rounded-full py-2.5 text-[14px]">
              <CalendarPlus className="w-4 h-4" /> Plan a visit
            </button>
          </div>
          {place.shared_by && <p className="text-[11.5px] text-muted-foreground mt-3 text-center">Shared by {place.shared_by}</p>}
        </div>
      </div>
    </div>
  );
}

function PlaceMenuSheet({ place, onClose, onEdit, onDelete }) {
  if (!place) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative w-full sm:max-w-sm bg-card rounded-t-3xl sm:rounded-3xl shadow-2xl border border-border overflow-hidden">
        <div className="flex items-center justify-between px-5 pt-4 pb-2">
          <div className="w-8" />
          <p className="font-heading text-base text-foreground truncate max-w-[200px]">{place.name}</p>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="h-1 w-10 rounded-full bg-border mx-auto mb-1" />
        <div className="px-2 pb-6 pt-2">
          {place.address && (
            <a
              href={mapsUrl(place.address)}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full flex items-center gap-3 px-3 py-3 rounded-xl text-left text-foreground hover:bg-secondary transition-colors"
            >
              <Navigation className="w-4 h-4" /> Open in maps
            </a>
          )}
          <button onClick={() => onEdit(place)} className="w-full flex items-center gap-3 px-3 py-3 rounded-xl text-left text-foreground hover:bg-secondary transition-colors">
            <Pencil className="w-4 h-4" /> Edit
          </button>
          <div className="border-t border-border my-2" />
          <button onClick={() => onDelete(place.id)} className="w-full flex items-center gap-3 px-3 py-3 rounded-xl text-left text-destructive hover:bg-secondary transition-colors">
            <Trash2 className="w-4 h-4" /> Delete
          </button>
        </div>
      </div>
    </div>
  );
}

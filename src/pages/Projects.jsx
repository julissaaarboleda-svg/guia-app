import { nameFor, initialsFor as initialsOf, sameEmail } from "@/lib/collab";
import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { ent } from "@/lib/freshEntities";
import { parseISO } from "date-fns";
import ProjectDetail from "@/components/projects/ProjectDetail";
import { Plus, ChevronRight, ChevronDown, Briefcase, Calendar, Circle } from "lucide-react";
import { posStyle } from "@/lib/imagePos";
import { PROJECT_CATEGORIES, PROJECT_STATUS_CHIP, projectCategory } from "@/lib/projectCategories";
import { differenceInCalendarDays } from "date-fns";

const CATEGORIES = PROJECT_CATEGORIES;
const categoryInfo = projectCategory;
const DEFAULT_VISIBLE_TABS = { tasks: true, resources: true, notes: true, support: false, budget: true };
const TAB_LABELS = { tasks: "Tasks", resources: "Resources", notes: "Notes", support: "Support", budget: "Budget" };
import PageHeader from "@/components/PageHeader";
import DateInput from "@/components/DateInput";

const statusColors = PROJECT_STATUS_CHIP;

const CHIP_COLORS = ["#A7773F", "#7D8A53", "#A77C81", "#6B655D", "#8A6530"];
function colorForPerson(email) {
  let hash = 0;
  for (let i = 0; i < email.length; i++) hash = email.charCodeAt(i) + ((hash << 5) - hash);
  return CHIP_COLORS[Math.abs(hash) % CHIP_COLORS.length];
}

export default function Projects() {
  const [projects, setProjects] = useState([]);
  // Without this, `projects` starts as an empty array on every visit, and
  // since there was nothing distinguishing "haven't fetched yet" from
  // "genuinely no projects", the empty state flashed on screen for however
  // long the fetch took, then swapped to the real list once it arrived.
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [showAdd, setShowAdd] = useState(false);
  // While the Add New Project sheet is open, the page behind it stays put.
  useEffect(() => {
    if (!showAdd) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [showAdd]);
  const [showCompleted, setShowCompleted] = useState(false);
  const [form, setForm] = useState({ title: "", description: "", status: "planning", target_date: "", category: "", visible_tabs: DEFAULT_VISIBLE_TABS });
  const [currentEmail, setCurrentEmail] = useState("");
  const [currentId, setCurrentId] = useState("");

  const load = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await ent.Project.list("-created_date");
      setProjects(data);
      // Opened from Home's Up Next with ?open=<id>
      try {
        const sp = new URLSearchParams(window.location.search); const id = sp.get("open");
        if (id) { const pr = data.find((x) => x.id === id); if (pr) setSelected(pr); sp.delete("open"); window.history.replaceState(null, "", `${window.location.pathname}${sp.toString() ? `?${sp}` : ""}`); }
      } catch { /* ignore */ }
    } catch (err) {
      console.error("Failed to load projects:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    base44.auth.me().then((u) => { setCurrentEmail(u.email); setCurrentId(u.id); }).catch(() => {});
    // Pick up projects someone just shared with me without a manual reload:
    // refetch quietly whenever the app comes back to the foreground.
    const refresh = () => { if (document.visibilityState === "visible") load(true); };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  const addProject = async () => {
    if (!form.title) return;
    const created = await ent.Project.create({
      ...form,
      description: form.description || "",
      target_date: form.target_date || "",
      tasks: [],
    });
    setShowAdd(false);
    setForm({ title: "", description: "", status: "planning", target_date: "", category: "", visible_tabs: DEFAULT_VISIBLE_TABS });
    await load();
    setSelected(created);
  };

  const calculateProgress = (tasks) => {
    if (!tasks || tasks.length === 0) return 0;
    const completed = tasks.filter(t => t.completed).length;
    return Math.round((completed / tasks.length) * 100);
  };

  if (selected) {
    return (
      <ProjectDetail
        project={selected}
        onBack={() => { setSelected(null); load(); }}
        onUpdate={(updated) => setSelected(updated)}
      />
    );
  }

  const active = projects.filter(p => p.status !== "completed" && p.status !== "on_hold");
  const onHold = projects.filter(p => p.status === "on_hold");
  const completed = projects.filter(p => p.status === "completed");

  return (
    <>
      <div className="max-w-[1200px] 2xl:max-w-[1400px] mx-auto w-full">
      <PageHeader
        title="Projects"
        subtitle="Everything you’re building."
        actions={
          <button
            onClick={() => setShowAdd(true)}
            className="w-9 h-9 flex items-center justify-center rounded-full bg-[#A7773F] text-[#F7F3EC] hover:opacity-90 transition-opacity"
            aria-label="Add project"
            title="Add project"
          >
            <Plus className="w-[18px] h-[18px]" strokeWidth={1.8} />
          </button>
        }
      />
      <div className="p-4 md:p-8">

      {loading ? (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,380px),1fr))] gap-3">
          {[0, 1].map((i) => (
            <div key={i} className="h-[110px] rounded-2xl bg-card border border-border animate-pulse" />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <div className="text-center py-20 text-muted-foreground/60 bg-card border border-border rounded-2xl">
          <Briefcase className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p className="text-muted-foreground mb-1">No projects yet</p>
          <p className="text-sm text-muted-foreground">Add your first project to get started</p>
        </div>
      ) : null}

      {!loading && (active.length > 0 || onHold.length > 0) && (
        <div className="mb-8">
          <h2 className="text-[10px] font-bold tracking-[0.14em] uppercase text-muted-foreground mb-3">Active</h2>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,380px),1fr))] gap-3">
            {[...active, ...onHold].map(project => {
              const progress = calculateProgress(project.tasks);
              return (
                <div key={project.id}
                  className="w-full bg-card border border-border rounded-2xl p-4 text-left hover:border-ring hover:shadow-sm transition-all group relative"
                >
                  <div className="flex items-center gap-3" onClick={() => setSelected(project)} style={{ cursor: 'pointer' }}>
                    <div className="w-14 h-14 rounded-xl flex-shrink-0 overflow-hidden flex items-center justify-center" style={{ background: project.accent_color || "#A7773F" }}>
                      {project.cover_image_url ? (
                        <img
                          src={project.cover_image_url}
                          alt=""
                          className="w-full h-full object-cover"
                          style={posStyle(project.cover_image_pos)}
                          onError={(e) => { e.currentTarget.style.display = "none"; e.currentTarget.nextSibling.style.display = "flex"; }}
                        />
                      ) : null}
                      {project.category && categoryInfo(project.category) ? (
                        (() => { const CI = categoryInfo(project.category).Icon; return (
                          <CI
                            className="w-6 h-6 text-white/90"
                            strokeWidth={1.4}
                            style={{ display: project.cover_image_url ? "none" : "flex" }}
                          />
                        ); })()
                      ) : (
                        <Briefcase
                          className="w-5 h-5 text-white/80"
                          strokeWidth={1.5}
                          style={{ display: project.cover_image_url ? "none" : "flex" }}
                        />
                      )}
                    </div>
                    <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-heading text-base text-foreground truncate">{project.title}</h3>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full border flex-shrink-0 ${statusColors[project.status]}`}>{project.status.replace("_", " ")}</span>
                        {currentId && project.created_by_id && project.created_by_id !== currentId && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full border border-[#A7773F]/40 text-[#A7773F] flex-shrink-0">Shared with you</span>
                        )}
                      </div>
                      {project.description && <p className="text-muted-foreground text-xs line-clamp-1">{project.description}</p>}
                      {(() => {
                        const next = (project.tasks || []).find((t) => !t.completed);
                        return next ? (
                          <p className="flex items-center gap-1.5 text-[12px] text-foreground/80 truncate">
                            <Circle className="w-3 h-3 text-[#A7773F] flex-shrink-0" strokeWidth={1.8} />
                            <span className="truncate"><span className="text-muted-foreground">Next: </span>{next.title}</span>
                          </p>
                        ) : null;
                      })()}
                      <div className="flex items-center gap-2.5">
                        {project.category && categoryInfo(project.category) && (
                          <span className="text-muted-foreground text-[11.5px]">{categoryInfo(project.category).label}</span>
                        )}
                        {project.date_type === "ongoing" ? (
                          <span className="inline-flex items-center gap-1 text-muted-foreground text-[11.5px]">
                            <Calendar className="w-3 h-3" strokeWidth={1.8} />
                            Ongoing
                          </span>
                        ) : project.target_date && (() => {
                          const d = differenceInCalendarDays(parseISO(project.target_date + "T12:00:00"), new Date());
                          const late = d < 0;
                          return (
                            <span className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full ${late ? "bg-[#F4E6E7] text-[#8F5F65]" : "bg-[#F3E8D6] text-[#8A5F27]"}`}>
                              <Calendar className="w-3 h-3" strokeWidth={1.8} />
                              {late ? `${-d} day${d === -1 ? "" : "s"} overdue` : d === 0 ? "Due today" : `${d} day${d === 1 ? "" : "s"} left`}
                            </span>
                          );
                        })()}
                        <div className="flex -space-x-1.5">
                          <div
                            className="w-5 h-5 rounded-full border-2 border-card flex items-center justify-center text-white text-[8px] font-bold"
                            style={{ background: colorForPerson(currentEmail || "me") }}
                            title="Me"
                          >
                            {initialsOf(currentEmail || "me", project.collaborator_names, currentEmail)}
                          </div>
                          {(project.collaborators || []).filter((c) => !sameEmail(c, currentEmail)).map((c) => (
                            <div
                              key={c}
                              className="w-5 h-5 rounded-full border-2 border-card flex items-center justify-center text-white text-[8px] font-bold"
                              style={{ background: colorForPerson(c) }}
                              title={nameFor(c, project.collaborator_names)}
                            >
                              {initialsOf(c, project.collaborator_names, currentEmail)}
                            </div>
                          ))}
                        </div>
                      </div>
                      {project.tasks && project.tasks.length > 0 && (
                        <div className="mt-2">
                          <div className="flex items-center justify-between text-xs mb-1">
                            <span className="text-muted-foreground">Progress</span>
                            <span className="font-medium text-foreground">{progress}%</span>
                          </div>
                          <div className="h-2 bg-muted rounded-full overflow-hidden">
                            <div className="h-full bg-[#A7773F] rounded-full transition-all" style={{ width: `${progress}%` }} />
                          </div>
                          <p className="text-xs text-muted-foreground mt-1">
                            {project.tasks.filter(t => t.completed).length} of {project.tasks.length} tasks complete
                          </p>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 ml-4">
                      <ChevronRight className="w-4 h-4 text-muted-foreground/60 group-hover:text-muted-foreground" />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {!loading && completed.length > 0 && (
        <div>
          <button onClick={() => setShowCompleted((v) => !v)} className="flex items-center gap-1.5 text-[10px] font-bold tracking-[0.14em] uppercase text-muted-foreground mb-3">
            Completed · {completed.length}
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showCompleted ? "rotate-180" : ""}`} />
          </button>
          {showCompleted && (
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,380px),1fr))] gap-2">
              {completed.map(project => (
                <button key={project.id} onClick={() => setSelected(project)}
                  className="w-full bg-card border border-border rounded-xl p-4 text-left hover:border-border transition-all group flex items-center gap-3"
                >
                  <div className="flex-1 min-w-0">
                    <span className="text-foreground block truncate">{project.title}</span>
                    {project.target_date && <span className="text-muted-foreground text-xs">{parseISO(project.target_date).getFullYear()}</span>}
                  </div>
                  <ChevronRight className="w-4 h-4 text-muted-foreground/60 group-hover:text-muted-foreground" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Add project modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center bg-black/30 backdrop-blur-sm" onClick={() => setShowAdd(false)}>
          <div className="bg-card border border-border rounded-t-3xl md:rounded-2xl p-6 w-full max-w-md shadow-lg max-h-[92dvh] overflow-y-auto overscroll-contain" style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 24px)" }} onClick={e => e.stopPropagation()}>
            <h2 className="font-heading text-xl text-foreground mb-4 flex items-center gap-2">
              Add New Project
            </h2>
            <div className="space-y-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1.5 block">What are you working on?</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {CATEGORIES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, category: f.category === c.id ? "" : c.id }))}
                      className={`flex flex-col items-center gap-0.5 py-2 rounded-lg text-[11px] font-medium transition-colors ${
                        form.category === c.id ? "text-white" : "bg-card text-muted-foreground border border-border"
                      }`}
                      style={form.category === c.id ? { backgroundColor: "#A7773F" } : undefined}
                    >
                      <c.Icon className="w-4 h-4" strokeWidth={1.5} />
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Project name</label>
                <input placeholder="e.g. Home Renovation" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                  className="w-full bg-card border border-border rounded-xl px-4 py-2.5 text-foreground text-sm outline-none focus:border-ring transition-colors" autoFocus />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Description</label>
                <textarea placeholder="Brief description" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} rows={2}
                  className="w-full bg-card border border-border rounded-xl px-4 py-2.5 text-foreground text-sm outline-none focus:border-ring transition-colors resize-none" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Status</label>
                <select value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value }))}
                  className="w-full bg-card border border-border rounded-xl px-4 py-2.5 text-foreground text-sm outline-none focus:border-ring transition-colors">
                  <option value="planning">Planning</option>
                  <option value="active">Active</option>
                  <option value="on_hold">On Hold</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Target date</label>
                <DateInput value={form.target_date} onChange={e => setForm(f => ({ ...f, target_date: e.target.value }))}
                  className="w-full bg-card border border-border rounded-xl px-4 py-2.5 text-foreground text-sm outline-none focus:border-ring transition-colors" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1.5 block">Sections shown</label>
                <div className="space-y-1.5">
                  {Object.keys(DEFAULT_VISIBLE_TABS).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, visible_tabs: { ...f.visible_tabs, [key]: !f.visible_tabs[key] } }))}
                      className="w-full flex items-center justify-between bg-card border border-border rounded-xl px-4 py-2.5"
                    >
                      <span className="text-sm text-foreground">{TAB_LABELS[key]}</span>
                      <span
                        className="w-8 h-[18px] rounded-full relative transition-colors flex-shrink-0"
                        style={{ backgroundColor: form.visible_tabs[key] ? "#A7773F" : "#E7E2D8" }}
                      >
                        <span
                          className="absolute top-[2px] w-[14px] h-[14px] rounded-full bg-white transition-all"
                          style={{ left: form.visible_tabs[key] ? "18px" : "2px" }}
                        />
                      </span>
                    </button>
                  ))}
                </div>
              </div>
              <button onClick={addProject} className="w-full bg-[#A7773F] text-[#F7F3EC] py-2.5 rounded-full text-sm font-medium hover:opacity-90 transition-colors flex items-center justify-center gap-2">
                <Plus className="w-4 h-4" /> Add Project
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    </div>
    </>
  );
}

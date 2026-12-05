import { useEffect, useMemo, useRef, useState } from "react";
import { Search, ArrowLeft, Phone, MessageSquare, Mail, Instagram, Globe, Camera, Link2, Contact, PenLine, Loader2, X, Pencil, Trash2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { ent } from "@/lib/freshEntities";
import { imagePayload } from "@/components/notes/LinkPlaceImport";
import { money } from "@/components/business/BusinessLog";

export const CONTACT_KINDS = ["Client", "Supplier", "Venue", "Collaborator"];
const KIND_STYLE = {
  Client: { bg: "#F3E7D8", fg: "#8A5F2F" },
  Supplier: { bg: "#E8EBDD", fg: "#566033" },
  Venue: { bg: "#F1E4E5", fg: "#7E5358" },
  Collaborator: { bg: "#ECE8E2", fg: "#5A524B" },
};
const styleOf = (k) => KIND_STYLE[k] || KIND_STYLE.Collaborator;
const EMPTY = { name: "", company: "", kind: "Client", phone: "", email: "", instagram: "", website: "", notes: "" };
const QUIET_DAYS = 90;

const initials = (n) => String(n || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
const today = () => new Date().toLocaleDateString("en-CA");
const daysSince = (iso) => (iso ? Math.floor((new Date(today()) - new Date(iso.slice(0, 10))) / 86400000) : null);
const ago = (iso) => {
  const d = daysSince(iso);
  if (d == null) return "";
  if (d <= 0) return "today";
  if (d === 1) return "yesterday";
  if (d < 14) return `${d} days ago`;
  if (d < 60) return `${Math.round(d / 7)} weeks ago`;
  return `${Math.round(d / 30)} months ago`;
};
const shortDate = (iso) => (iso ? new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "");
const webUrl = (w) => (!w ? "" : /^https?:\/\//i.test(w) ? w : `https://${w}`);

// A shared phone contact (.vcf) → our fields. No AI needed.
export function parseVCard(text) {
  const lines = String(text || "").replace(/\r?\n[ \t]/g, "").split(/\r?\n/);
  const out = { ...EMPTY, kind: "" };
  const val = (l) => l.slice(l.indexOf(":") + 1).replace(/\\,/g, ",").replace(/\\n/gi, " ").trim();
  for (const l of lines) {
    const key = l.split(":")[0].toUpperCase();
    if (key === "FN" && !out.name) out.name = val(l);
    else if (key === "N" && !out.name) out.name = val(l).split(";").slice(0, 2).reverse().filter(Boolean).join(" ");
    else if (key.startsWith("ORG") && !out.company) out.company = val(l).split(";")[0];
    else if (key.startsWith("TEL") && !out.phone) out.phone = val(l);
    else if (key.startsWith("EMAIL") && !out.email) out.email = val(l);
    else if (key.includes("SOCIALPROFILE") && /instagram/i.test(l) && !out.instagram) out.instagram = val(l).replace(/^.*instagram\.com\//i, "").replace(/[/?].*$/, "").replace(/^x-apple:/i, "").replace(/^@/, "");
    else if ((key.startsWith("URL") || key.startsWith("ITEM1.URL")) && !out.website) out.website = val(l);
    else if (key === "NOTE" && !out.notes) out.notes = val(l).slice(0, 200);
  }
  if (!out.name && out.company) { out.name = out.company; out.company = ""; }
  return out.name ? out : null;
}

function Sheet({ title, onClose, children }) {
  useEffect(() => {
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);
  return (
    <div className="fixed inset-0 z-[70] bg-black/30 flex items-end md:items-center justify-center" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full md:max-w-md bg-background rounded-t-3xl md:rounded-3xl max-h-[92dvh] overflow-y-auto overscroll-contain px-5 pt-4" style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 20px)" }}>
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-heading text-[20px] text-foreground">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="w-8 h-8 rounded-full flex items-center justify-center text-muted-foreground hover:bg-secondary"><X className="w-4 h-4" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

const field = "w-full bg-card border border-border rounded-xl px-3.5 py-2.5 text-foreground text-sm outline-none focus:border-[#A7773F]";

function ContactForm({ value, onChange, onSave, saving, saveLabel = "Save contact" }) {
  const set = (k) => (e) => onChange({ ...value, [k]: e.target.value });
  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap gap-1.5">
        {CONTACT_KINDS.map((k) => (
          <button key={k} type="button" onClick={() => onChange({ ...value, kind: k })}
            className={`px-3 py-1.5 rounded-full text-[12.5px] border ${value.kind === k ? "bg-[#2E2A27] text-[#F7F3EC] border-[#2E2A27]" : "border-border text-muted-foreground"}`}>{k}</button>
        ))}
      </div>
      <input value={value.name} onChange={set("name")} placeholder="Name" className={field} autoFocus={!value.name} />
      <input value={value.company} onChange={set("company")} placeholder="Business (optional)" className={field} />
      <div className="grid grid-cols-2 gap-2">
        <input value={value.phone} onChange={set("phone")} placeholder="Phone" inputMode="tel" className={field} />
        <input value={value.email} onChange={set("email")} placeholder="Email" inputMode="email" autoCapitalize="none" className={field} />
        <input value={value.instagram} onChange={(e) => onChange({ ...value, instagram: e.target.value.replace(/^@/, "") })} placeholder="Instagram handle" autoCapitalize="none" className={field} />
        <input value={value.website} onChange={set("website")} placeholder="Website" autoCapitalize="none" className={field} />
      </div>
      <textarea value={value.notes} onChange={set("notes")} rows={3} placeholder="Notes: measurements, what they like, what they sell…" className={`${field} resize-none`} />
      <button onClick={onSave} disabled={saving || !value.name.trim()}
        className="w-full bg-[#A7773F] text-[#F7F3EC] py-3 rounded-full text-sm font-medium disabled:opacity-50">{saving ? "Saving…" : saveLabel}</button>
    </div>
  );
}

// Add a contact: from a card photo, a link, a shared phone contact, or by hand.
function AddContactSheet({ onClose, onSave }) {
  const [draft, setDraft] = useState(null);
  const [link, setLink] = useState("");
  const [showLink, setShowLink] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);
  const photoRef = useRef(null);
  const cardRef = useRef(null);

  const read = async (payload) => {
    setBusy(true); setErr("");
    try {
      const r = await base44.integrations.Core.ContactFrom(payload);
      if (r.contact) setDraft({ ...EMPTY, ...r.contact, kind: r.contact.kind || "Client" });
      else setErr(r.reason === "unreadable" ? "Guía couldn't read that link. Try a photo or screenshot instead." : "Couldn't find contact details in that. Try another photo, or type it in.");
    } catch (e) { setErr(e.message || "Couldn't read that. Try a photo instead."); }
    setBusy(false);
  };
  const fromPhoto = async (file) => { if (!file) return; try { await read({ image: await imagePayload(file) }); } catch { setErr("Couldn't read that picture."); } };
  const fromCard = async (file) => {
    if (!file) return;
    const c = parseVCard(await file.text().catch(() => ""));
    if (c) setDraft({ ...c, kind: c.kind || "Client" }); else setErr("That file doesn't look like a contact.");
  };
  const save = async () => { setSaving(true); try { await onSave(draft); } finally { setSaving(false); } };

  const option = (Icon, title, sub, onClick) => (
    <button type="button" onClick={onClick} disabled={busy} className="w-full flex items-center gap-3 bg-card border border-border rounded-2xl px-3.5 py-3 text-left disabled:opacity-60">
      <span className="w-9 h-9 rounded-xl bg-[#F3E7D8] text-[#A7773F] flex items-center justify-center flex-shrink-0"><Icon className="w-[18px] h-[18px]" strokeWidth={1.6} /></span>
      <span className="min-w-0"><span className="block text-[14px] text-foreground">{title}</span><span className="block text-[12px] text-muted-foreground">{sub}</span></span>
    </button>
  );

  return (
    <Sheet title={draft ? "Check the details" : "Add contact"} onClose={onClose}>
      {draft ? (
        <ContactForm value={draft} onChange={setDraft} onSave={save} saving={saving} />
      ) : (
        <div className="space-y-2.5">
          {option(Camera, "Photo of a card", "A business card, flyer or screenshot", () => photoRef.current?.click())}
          {option(Link2, "Paste a link", "Their website or Instagram profile", () => setShowLink((v) => !v))}
          {showLink && (
            <div className="flex gap-2">
              <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://…" autoCapitalize="none" inputMode="url" className={field} />
              <button onClick={() => link.trim() && read({ url: link.trim() })} disabled={busy || !link.trim()} className="px-4 rounded-xl bg-[#A7773F] text-[#F7F3EC] text-sm disabled:opacity-50">Read</button>
            </div>
          )}
          {option(Contact, "From your phone's contacts", "Share Contact → Save to Files, then pick it here", () => cardRef.current?.click())}
          {option(PenLine, "Type it in", "Add the details yourself", () => setDraft({ ...EMPTY }))}
          {busy && <p className="text-[12.5px] text-muted-foreground inline-flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" />Reading it…</p>}
          {err && <p className="text-[12.5px] text-[#8F5F65]">{err}</p>}
          <p className="text-[11px] text-muted-foreground">Photos and links use one AI use. Pictures are read once and not kept.</p>
          <input ref={photoRef} type="file" accept="image/*,image/heic,image/heif,.heic,.heif" className="hidden" onChange={(e) => { fromPhoto(e.target.files?.[0]); e.target.value = ""; }} />
          <input ref={cardRef} type="file" accept=".vcf,text/vcard,text/x-vcard" className="hidden" onChange={(e) => { fromCard(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
      )}
    </Sheet>
  );
}

function Avatar({ c, size = 34 }) {
  const s = styleOf(c.kind);
  return <span className="rounded-full flex items-center justify-center flex-shrink-0 font-medium" style={{ width: size, height: size, background: s.bg, color: s.fg, fontSize: size * 0.36 }}>{initials(c.name)}</span>;
}

export default function BusinessContacts({ contacts, entries, businessId, readOnly, onChange, onLog }) {
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("All");
  const [openId, setOpenId] = useState(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);

  // What each contact has done with you, from the Log.
  const stats = useMemo(() => {
    const m = {};
    for (const e of entries) {
      if (!e.contact_id) continue;
      const s = (m[e.contact_id] ||= { list: [], spent: 0, last: "" });
      s.list.push(e); s.spent += Number(e.revenue) || 0;
      if ((e.date || "") > s.last) s.last = e.date || "";
    }
    return m;
  }, [entries]);
  const lastOf = (c) => stats[c.id]?.last || (c.created_date || "").slice(0, 10);

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return contacts
      .filter((c) => kind === "All" || c.kind === kind)
      .filter((c) => !t || [c.name, c.company, c.notes, c.email, c.instagram].some((v) => String(v || "").toLowerCase().includes(t)))
      .sort((a, b) => lastOf(b).localeCompare(lastOf(a)) || String(a.name).localeCompare(String(b.name)));
  }, [contacts, q, kind, stats]);

  const create = async (d) => {
    const rec = await ent.BusinessContact.create({ ...d, name: d.name.trim(), business_id: businessId });
    setAdding(false); await onChange(); if (rec?.id) setOpenId(rec.id);
  };
  const saveEdit = async () => {
    setSaving(true);
    try { await ent.BusinessContact.update(editing.id, { ...editing, name: editing.name.trim() }); setEditing(null); await onChange(); }
    finally { setSaving(false); }
  };
  const remove = async (c) => {
    if (!window.confirm(`Delete ${c.name}? Their log entries stay.`)) return;
    await ent.BusinessContact.delete(c.id); setOpenId(null); onChange();
  };

  const open = contacts.find((c) => c.id === openId);
  if (open) {
    const s = stats[open.id] || { list: [], spent: 0, last: "" };
    const hist = [...s.list].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    const tel = (open.phone || "").replace(/[^\d+]/g, "");
    const actions = [
      tel && { Icon: Phone, href: `tel:${tel}`, label: "Call" },
      tel && { Icon: MessageSquare, href: `sms:${tel}`, label: "Text" },
      open.email && { Icon: Mail, href: `mailto:${open.email}`, label: "Email" },
      open.instagram && { Icon: Instagram, href: `https://instagram.com/${open.instagram}`, label: "Instagram" },
      open.website && { Icon: Globe, href: webUrl(open.website), label: "Website" },
    ].filter(Boolean);
    return (
      <div className="lg:max-w-2xl">
        <div className="flex items-center justify-between mb-3">
          <button onClick={() => setOpenId(null)} className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground"><ArrowLeft className="w-4 h-4" />Contacts</button>
          {!readOnly && (
            <div className="flex gap-1">
              <button onClick={() => setEditing({ ...EMPTY, ...open })} aria-label="Edit" className="w-8 h-8 rounded-full flex items-center justify-center text-muted-foreground hover:bg-secondary"><Pencil className="w-4 h-4" /></button>
              <button onClick={() => remove(open)} aria-label="Delete" className="w-8 h-8 rounded-full flex items-center justify-center text-muted-foreground hover:bg-secondary"><Trash2 className="w-4 h-4" /></button>
            </div>
          )}
        </div>
        <div className="text-center mb-4">
          <div className="flex justify-center"><Avatar c={open} size={56} /></div>
          <p className="font-heading text-[22px] text-foreground mt-2">{open.name}</p>
          <p className="text-[12.5px] text-muted-foreground">{[open.kind, open.company].filter(Boolean).join(" · ")}</p>
        </div>
        {actions.length > 0 && (
          <div className="flex justify-center gap-3 mb-4">
            {actions.map(({ Icon, href, label }) => (
              <a key={label} href={href} target={href.startsWith("http") ? "_blank" : undefined} rel="noreferrer" aria-label={label}
                className="w-11 h-11 rounded-xl bg-card border border-border flex items-center justify-center text-[#A7773F]"><Icon className="w-[18px] h-[18px]" strokeWidth={1.6} /></a>
            ))}
          </div>
        )}
        <div className="grid grid-cols-2 gap-2 mb-3">
          <div className="bg-card border border-border rounded-2xl p-3"><p className="text-[11px] text-muted-foreground">{open.kind === "Supplier" ? "Spent with them" : "Total from them"}</p><p className="font-heading text-[20px] text-foreground">{money(open.kind === "Supplier" ? s.list.reduce((t, e) => t + (Number(e.expense) || 0), 0) : s.spent)}</p></div>
          <div className="bg-card border border-border rounded-2xl p-3"><p className="text-[11px] text-muted-foreground">Last in touch</p><p className="font-heading text-[20px] text-foreground">{s.last ? shortDate(s.last) : "—"}</p></div>
        </div>
        {open.notes && (
          <div className="bg-card border border-border rounded-2xl p-3 mb-3">
            <p className="text-[11px] text-[#A7773F] mb-1">Notes</p>
            <p className="text-[13px] text-foreground whitespace-pre-line">{open.notes}</p>
          </div>
        )}
        <p className="text-[11px] text-[#A7773F] mb-1">History</p>
        {hist.length === 0 ? (
          <p className="text-[13px] text-muted-foreground py-2">Nothing logged with {open.name.split(" ")[0]} yet.</p>
        ) : hist.map((e) => (
          <div key={e.id} className="flex items-center gap-3 py-2.5 border-t border-border">
            <div className="flex-1 min-w-0"><p className="text-[13px] text-foreground truncate">{e.name}</p><p className="text-[11.5px] text-muted-foreground">{[e.category, shortDate(e.date)].filter(Boolean).join(" · ")}</p></div>
            <p className="text-[13px] text-foreground">{e.revenue ? money(e.revenue) : e.expense ? `−${money(e.expense)}` : ""}</p>
          </div>
        ))}
        {!readOnly && (
          <button onClick={() => onLog(open)} className="w-full mt-3 border border-border rounded-full py-2.5 text-[13.5px] text-foreground">Log something with {open.name.split(" ")[0]}</button>
        )}
        {editing && (
          <Sheet title="Edit contact" onClose={() => setEditing(null)}>
            <ContactForm value={editing} onChange={setEditing} onSave={saveEdit} saving={saving} />
          </Sheet>
        )}
      </div>
    );
  }

  const counts = CONTACT_KINDS.filter((k) => contacts.some((c) => c.kind === k));
  return (
    <div className="lg:max-w-2xl">
      {contacts.length > 0 && (
        <>
          <div className="flex items-center gap-2 bg-card border border-border rounded-xl px-3 py-2 mb-2.5">
            <Search className="w-4 h-4 text-muted-foreground" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search contacts" className="flex-1 bg-transparent text-sm outline-none text-foreground" />
          </div>
          {counts.length > 1 && (
            <div className="flex gap-1.5 mb-2 overflow-x-auto no-scrollbar">
              {["All", ...counts].map((k) => (
                <button key={k} onClick={() => setKind(k)} className={`px-3 py-1 rounded-full text-[12px] whitespace-nowrap border ${kind === k ? "bg-[#2E2A27] text-[#F7F3EC] border-[#2E2A27]" : "border-border text-muted-foreground"}`}>
                  {k === "All" ? `All ${contacts.length}` : `${k}s`}
                </button>
              ))}
            </div>
          )}
        </>
      )}
      {contacts.length === 0 ? (
        <div className="bg-card border border-border rounded-2xl p-5 text-center">
          <p className="font-heading text-[18px] text-foreground">Keep your people in one place</p>
          <p className="text-[13px] text-muted-foreground mt-1">Clients, suppliers and venues, with notes and everything you've done together.</p>
        </div>
      ) : shown.length === 0 ? (
        <p className="text-[13px] text-muted-foreground py-4 text-center">No contacts match.</p>
      ) : shown.map((c) => {
        const st = stats[c.id];
        const quiet = c.kind === "Client" && st?.last && daysSince(st.last) > QUIET_DAYS;
        const sub = quiet ? `No contact in ${Math.round(daysSince(st.last) / 30)} months`
          : [st?.list.length ? `${st.list.length} ${st.list.length === 1 ? "entry" : "entries"}` : "", st?.spent ? money(st.spent) : "", st?.last ? ago(st.last) : c.company || c.notes || ""].filter(Boolean).join(" · ");
        const s = styleOf(c.kind);
        return (
          <button key={c.id} onClick={() => setOpenId(c.id)} className="w-full flex items-center gap-3 py-3 border-t border-border text-left">
            <Avatar c={c} />
            <span className="flex-1 min-w-0">
              <span className="block text-[14px] text-foreground truncate">{c.name}</span>
              <span className={`block text-[12px] truncate ${quiet ? "text-[#A7773F]" : "text-muted-foreground"}`}>{sub}</span>
            </span>
            {c.kind && <span className="text-[10.5px] px-2 py-0.5 rounded-full" style={{ background: s.bg, color: s.fg }}>{c.kind}</span>}
          </button>
        );
      })}
      {!readOnly && (
        <button onClick={() => setAdding(true)} className="w-full mt-3 bg-[#A7773F] text-[#F7F3EC] rounded-full py-2.5 text-[14px] font-medium">Add contact</button>
      )}
      {adding && <AddContactSheet onClose={() => setAdding(false)} onSave={create} />}
    </div>
  );
}

// Saves what quick capture found: each item to its place in Guía, friend
// invites for events, and the recording in Notes → Voice notes.
// Returns a short summary like "Saved 3 items · invited Nolberto".

const esc = (s) => String(s || "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
const norm = (s) => String(s || "").trim().toLowerCase();

// Adds a line to a note as a bullet: into the note's last bulleted list if it
// has one, otherwise as a new bulleted list at the end.
export function addBullet(html, text) {
  const item = `<li>${esc(text)}</li>`;
  const src = String(html || "");
  try {
    const doc = new DOMParser().parseFromString(`<div id="r">${src}</div>`, "text/html");
    const root = doc.getElementById("r");
    const lists = root.querySelectorAll("ul, ol");
    if (lists.length) {
      const last = lists[lists.length - 1];
      last.insertAdjacentHTML("beforeend", item);
      return root.innerHTML;
    }
  } catch { /* fall back below */ }
  return `${src}<ul>${item}</ul>`;
}

async function voiceFolder(ent) {
  const folders = (await ent.Folder.list().catch(() => [])) || [];
  const f = folders.find((x) => norm(x.name) === "voice notes" && !x.archived);
  if (f) return f.id;
  const made = await ent.Folder.create({ name: "Voice notes", icon_type: "emoji", emoji: "🎙️", accent_color: "sand" });
  return made?.id || null;
}

async function groceryList(ent) {
  const notes = (await ent.Note.list("-updated_date").catch(() => [])) || [];
  const list = notes.find((n) => n.note_type === "list" && /grocer/i.test(n.title || ""));
  return list || ent.Note.create({ title: "Groceries", note_type: "list", list_items: [], content: "", attachments: [] });
}

export async function saveCapture({ items, transcript, recording, ent, base44, makePlan }) {
  let saved = 0; const invited = []; const failed = [];
  const groceries = items.filter((x) => x.type === "grocery");

  for (const it of items.filter((x) => x.type !== "grocery")) {
    try {
      const title = it.title.trim();
      if (it.type === "task") {
        await ent.Task.create({ title, notes: it.notes || "", priority: "normal", due_date: it.date || "", due_time: it.date ? it.time || "" : "", completed: false });
      } else if (it.type === "event") {
        const who = it.people.map((p) => p.name).filter(Boolean);
        await ent.CalEvent.create({
          kind: "", title, date: it.date || new Date().toISOString().slice(0, 10), time: it.time || "", end_time: "",
          location: it.location || "", place_name: (it.place_name || "").trim(), place_id: it.place_id || "",
          repeat: "none", who: [], visibility: "private", until: "", skip: [], link: "",
          notes: [it.notes, who.length ? `With ${who.join(", ")}` : ""].filter(Boolean).join("\n"),
        });
        const guests = it.people.filter((p) => p.friend && p.invite);
        const outside = it.people.filter((p) => !p.friend).map((p) => p.name);
        if (guests.length) {
          try {
            await makePlan({
              place: { name: (it.place_name || "").trim() || title, address: it.location || "", place_id: it.place_id || "" },
              date: it.date || null, time: it.time || null, note: title,
              guests: guests.map((p) => p.friend.id), invite: [], outside,
            });
            invited.push(...guests.map((p) => p.name));
          } catch { failed.push(`invite for ${title}`); }
        }
      } else if (it.type === "post") {
        await ent.Post.create({ title, date: it.date || "", time: it.date ? it.time || "12:00" : "", platforms: [], status: "idea", caption: it.notes || "", hashtags: [], tagged: [], photo_url: "" });
      } else if (it.target?.kind === "note") {
        // Added to the end of a note they named ("add to my Zoe notebook").
        const all = (await ent.Note.list("-updated_date").catch(() => [])) || [];
        const into = all.find((n) => n.id === it.target.id);
        if (!into) throw new Error("note gone");
        await ent.Note.update(into.id, { content: addBullet(into.content, it.notes || title) });
      } else {
        await ent.Note.create({ title, note_type: "text", content: `<p>${esc(it.notes || title)}</p>`, attachments: [], ...(it.target?.kind === "collection" ? { folder_id: it.target.id } : {}) });
      }
      saved += 1;
    } catch { failed.push(it.title); }
  }

  if (groceries.length) {
    try {
      const list = await groceryList(ent);
      const have = new Set((list.list_items || []).filter((x) => !x.checked).map((x) => norm(x.text)));
      const add = groceries.map((g) => g.title.trim()).filter((t) => t && !have.has(norm(t))).map((text) => ({ text, checked: false }));
      if (add.length) await ent.Note.update(list.id, { list_items: [...(list.list_items || []), ...add] });
      saved += groceries.length;
    } catch { failed.push("groceries"); }
  }

  // Keep the recording with what was said, so it can be replayed.
  if (recording?.blob) {
    try {
      const ext = /webm/.test(recording.blob.type) ? "webm" : /ogg/.test(recording.blob.type) ? "ogg" : "m4a";
      const file = new File([recording.blob], `voice-note-${Date.now()}.${ext}`, { type: recording.blob.type || "audio/mp4" });
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      const folder_id = await voiceFolder(ent);
      const when = new Date().toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
      await ent.Note.create({
        title: `Voice note · ${when}`, note_type: "text", folder_id,
        content: `<p>${esc(transcript)}</p>`,
        attachments: [{ type: "audio", url: file_url, name: "Recording", seconds: recording.seconds || 0 }],
      });
    } catch { failed.push("the recording"); }
  }

  if (failed.length && !saved) throw new Error("nothing saved");
  return [`Saved ${saved} ${saved === 1 ? "item" : "items"}`, invited.length ? `invited ${invited.join(" and ")}` : "", failed.length ? `couldn't save ${failed.join(", ")}` : ""].filter(Boolean).join(" · ");
}

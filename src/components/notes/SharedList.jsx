import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Plus, Send, Check, X, Loader2, UserPlus } from "lucide-react";
import Avatar from "@/components/social/Avatar";
import { loadSocial, socialCache, shareList, unshareList, leaveList, getSharedList, listOps } from "@/lib/social";
import { isPantry } from "@/lib/pantry";
import { byAisle, isGroceryTitle } from "@/lib/aisles";

const first = (p) => p?.first || String(p?.name || "").split(" ")[0] || "a friend";
const names = (list) => {
  const n = list.map(first);
  return n.length <= 2 ? n.join(" and ") : `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`;
};

function useLockScroll() {
  useEffect(() => {
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);
}

// Owner: pick Guía friends to share a checklist with, or remove them.
export function ShareListSheet({ note, onClose, onChanged, onSendText }) {
  useLockScroll();
  const [s, setS] = useState(socialCache());
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const members = note.shared_with || [];
  const [picked, setPicked] = useState([]);
  // Show what we have right away, then get the latest (a friend may have just accepted).
  useEffect(() => { loadSocial(true).then(setS).catch(() => { if (!socialCache()) setErr("Couldn't load your friends. Check your connection."); }); }, []);
  const friends = (s?.friends || []).filter((f) => !members.some((m) => m.id === f.id));

  const share = async () => {
    setBusy(true); setErr("");
    try { const r = await shareList(note.id, picked); onChanged?.(r.members, r.key, `Shared with ${names(friends.filter((f) => picked.includes(f.id)))}`); onClose(); }
    catch (e) { setErr(e.message || "Couldn't share. Try again."); }
    setBusy(false);
  };
  const remove = async (m) => {
    setBusy(true);
    try { const r = await unshareList(note.id, m.id); onChanged?.(r.members, r.members.length ? note.share_key : null); }
    catch { setErr("Couldn't remove them. Try again."); }
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black/30 flex items-end md:items-center justify-center" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full md:max-w-md bg-background rounded-t-3xl md:rounded-3xl max-h-[88dvh] overflow-y-auto overscroll-contain px-5 pt-4" style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 20px)" }}>
        <div className="flex items-center justify-between">
          <h2 className="font-heading text-[20px] text-foreground truncate">Share “{(note.title || "this list").trim()}”</h2>
          <button onClick={onClose} aria-label="Close" className="w-8 h-8 rounded-full flex items-center justify-center text-muted-foreground hover:bg-secondary"><X className="w-4 h-4" /></button>
        </div>

        {members.length > 0 && (
          <>
            <p className="text-[10.5px] font-semibold tracking-[0.14em] uppercase text-muted-foreground mt-4 mb-1">Shared with</p>
            {members.map((m) => (
              <div key={m.id} className="flex items-center gap-3 py-2 border-t border-border/60">
                <Avatar person={m} size={30} /><span className="flex-1 text-[14px] text-foreground">{m.name}</span>
                <button onClick={() => remove(m)} disabled={busy} className="text-[12.5px] text-muted-foreground hover:text-foreground">Remove</button>
              </div>
            ))}
          </>
        )}

        <p className="text-[10.5px] font-semibold tracking-[0.14em] uppercase text-muted-foreground mt-4 mb-1">{members.length ? "Add Guía friends" : "With Guía friends"}</p>
        {!s && !err && <p className="text-[13px] text-muted-foreground py-2 inline-flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" />Loading friends…</p>}
        {s && friends.length === 0 && ((s.friends || []).length ? (
          <p className="text-[13px] text-muted-foreground py-2">It's shared with all your Guía friends.</p>
        ) : (
          <div className="bg-card border border-border rounded-2xl p-3.5 mt-1">
            <p className="text-[13.5px] text-foreground">{(s.sent || []).length ? "Waiting for your friend to accept" : "You don't have Guía friends yet."}</p>
            <p className="text-[12.5px] text-muted-foreground mt-0.5">{(s.sent || []).length
              ? `You've sent ${s.sent.length === 1 ? "a friend request" : `${s.sent.length} friend requests`}. Once ${s.sent.length === 1 ? "they accept" : "someone accepts"}, you can share this list with them.`
              : "Find someone by name and send a request. Once they accept, you can share this list with them."}</p>
            <Link to="/settings#friends" onClick={onClose} className="mt-2.5 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#A7773F] text-[#F7F3EC] text-[13px]">
              <UserPlus className="w-4 h-4" /> Find friends
            </Link>
          </div>
        ))}
        {friends.map((f) => {
          const on = picked.includes(f.id);
          return (
            <button key={f.id} onClick={() => setPicked((p) => (on ? p.filter((x) => x !== f.id) : [...p, f.id]))} className="w-full flex items-center gap-3 py-2 border-t border-border/60 text-left">
              <Avatar person={f} size={30} /><span className="flex-1 text-[14px] text-foreground">{f.name}</span>
              <span className={`w-5 h-5 rounded-full border flex items-center justify-center ${on ? "bg-[#7D8A53] border-[#7D8A53] text-white" : "border-[#C9BBA8]"}`}>{on && <Check className="w-3 h-3" strokeWidth={3} />}</span>
            </button>
          );
        })}
        {(friends.length > 0 || members.length > 0) && <p className="text-[12px] text-muted-foreground mt-2">They can check items off and add to the list. Only you can delete it.</p>}
        {err && <p className="text-[12.5px] text-[#8F5F65] mt-2">{err}</p>}
        {picked.length > 0 && (
          <button onClick={share} disabled={busy} className="w-full mt-4 bg-[#A7773F] text-[#F7F3EC] py-3 rounded-full text-sm font-medium disabled:opacity-50">
            {busy ? "Sharing…" : `Share with ${names(friends.filter((f) => picked.includes(f.id)))}`}
          </button>
        )}
        <button onClick={() => { onClose(); onSendText?.(); }} className="w-full mt-2 border border-border py-2.5 rounded-full text-[13.5px] text-foreground inline-flex items-center justify-center gap-2">
          <Send className="w-4 h-4" /> {friends.length || members.length ? "Send as text instead" : "Send as a text message"}
        </button>
      </div>
    </div>
  );
}

// Who did what, shown next to an item on a shared list.
export function itemWho(item, meFirst) {
  const me = (n) => (n && meFirst && n === meFirst ? "You" : n);
  if (item.checked && item.checked_by) return me(item.checked_by);
  if (!item.checked && item.added_by) return `added by ${me(item.added_by)}`;
  return "";
}

// A list a friend shared with you: check items off and add to it.
export function SharedListView({ list: initial, onBack, onUpdated, toast }) {
  const [list, setList] = useState(initial);
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const [showDone, setShowDone] = useState(false);
  const aisleKey = `guia-aisle-${initial.key}`;
  const [aisle, setAisleState] = useState(() => { try { const v = localStorage.getItem(aisleKey); return v != null ? v === "1" : isGroceryTitle(initial.title); } catch { return isGroceryTitle(initial.title); } });
  const setAisle = (on) => { setAisleState(on); try { localStorage.setItem(aisleKey, on ? "1" : "0"); } catch { /* ignore */ } };
  const inputRef = useRef(null);
  const meFirst = socialCache()?.me?.first;

  useEffect(() => {
    let alive = true;
    getSharedList(initial.key).then((r) => { if (alive) { setList(r); onUpdated?.(r); } }).catch((e) => alive && setErr(e.message || "Couldn't load this list."));
    return () => { alive = false; };
  }, [initial.key]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (ops, optimistic) => {
    if (optimistic) setList((l) => ({ ...l, list_items: optimistic }));
    try { const r = await listOps(list.key, ops); setList(r); onUpdated?.(r); setErr(""); }
    catch (e) { setErr(e.message || "Couldn't save that. Pull to refresh and try again."); }
  };
  const items = list.list_items || [];
  const toggle = (idx) => {
    const it = items[idx];
    run([{ type: "toggle", idx, text: it.text, checked: !it.checked }], items.map((x, i) => (i === idx ? { ...x, checked: !x.checked, checked_by: !x.checked ? meFirst : undefined } : x)));
  };
  const add = () => {
    const t = text.trim(); if (!t) return;
    setText("");
    run([{ type: "add", text: t }], [...items, { text: t, checked: false, added_by: meFirst }]);
    inputRef.current?.focus();
  };
  const leave = async () => {
    if (!window.confirm(`Leave “${list.title}”? ${first(list.owner)} can share it with you again.`)) return;
    try { await leaveList(list.key); toast?.({ title: "You left the list" }); onBack(true); }
    catch { setErr("Couldn't leave the list. Try again."); }
  };

  const open = items.map((item, idx) => ({ item, idx })).filter(({ item }) => !item.checked);
  const done = items.map((item, idx) => ({ item, idx })).filter(({ item }) => item.checked);
  const people = [list.owner, ...(list.members || [])].filter(Boolean);
  const row = ({ item, idx }) => {
    const who = itemWho(item, meFirst);
    return (
      <li key={idx} className="flex items-center gap-3">
        <button onClick={() => toggle(idx)} aria-label={item.checked ? "Uncheck" : "Check"}
          className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${item.checked ? "bg-[#7D8A53] border-[#7D8A53] text-white" : "border-muted-foreground/30"}`}>
          {item.checked && <Check className="w-3 h-3" strokeWidth={3} />}
        </button>
        <button type="button" onClick={() => toggle(idx)} className={`text-sm flex-1 text-left py-1 ${item.checked ? "line-through text-muted-foreground" : "text-foreground"}`}>{item.text}</button>
        {who && <span className="text-[11px] text-muted-foreground flex-shrink-0">{who}</span>}
      </li>
    );
  };

  return (
    <div className="max-w-[900px] mx-auto w-full pb-12">
      <div className="sticky top-0 z-10 bg-background/95 backdrop-blur-sm px-6 md:px-10 lg:px-14 pb-4 border-b border-border flex items-center gap-2.5" style={{ paddingTop: "1.25rem" }}>
        <button onClick={() => onBack(false)} className="w-9 h-9 flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-secondary" title="Back"><ArrowLeft className="w-4 h-4" /></button>
        <span className="font-body text-[13px] text-muted-foreground flex-1 min-w-0">Notes</span>
        <button onClick={leave} className="text-[12.5px] text-muted-foreground hover:text-foreground px-2">Leave list</button>
      </div>
      <div className="px-6 md:px-10 lg:px-14 pt-5 flex flex-col gap-4">
        <div>
          <h1 className="font-heading text-[24px] leading-tight text-foreground">{list.title}</h1>
          <div className="flex items-center gap-2 mt-1.5">
            <span className="flex">{people.slice(0, 4).map((p, i) => <span key={p.id} style={{ marginLeft: i ? -8 : 0 }}><Avatar person={p} size={24} ring="ring-2 ring-background" /></span>)}</span>
            <span className="text-[12px] text-muted-foreground">Shared by {first(list.owner)}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <input ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder="Add item…" enterKeyHint="done" className="flex-1 bg-card border border-border rounded-xl px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-[#A7773F]" />
          <button onClick={add} aria-label="Add item" className="bg-[#A7773F] text-[#F7F3EC] w-10 h-10 flex items-center justify-center rounded-xl flex-shrink-0"><Plus className="w-4 h-4" /></button>
        </div>
        {err && <p className="text-[12.5px] text-[#8F5F65]">{err}</p>}
        {items.length > 0 && (
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">{open.length} to do · {done.length} done</p>
            <button type="button" onClick={() => setAisle(!aisle)} className={`text-[11.5px] px-3 py-1 rounded-full border ${aisle ? "bg-[#2E2A27] text-[#F7F3EC] border-[#2E2A27]" : "border-border text-muted-foreground"}`}>By aisle</button>
          </div>
        )}
        <ul className="space-y-1.5">
          {aisle ? byAisle(open.filter(({ item }) => !isPantry(item))).map((g) => (
            <li key={g.id}>
              <p className="flex justify-between text-[10.5px] tracking-[0.16em] uppercase font-semibold pt-2 pb-1" style={{ color: g.color }}><span>{g.label}</span><span>{g.entries.length}</span></p>
              <ul className="space-y-1.5">{g.entries.map(row)}</ul>
            </li>
          )) : open.filter(({ item }) => !isPantry(item)).map(row)}
          {open.some(({ item }) => isPantry(item)) && <li className="pt-2.5 mt-1 border-t border-border"><p className="text-[10.5px] tracking-[0.16em] uppercase font-semibold text-[#7D8A53]">Pantry · you may have these</p></li>}
          {open.filter(({ item }) => isPantry(item)).map(row)}
          {open.length === 0 && done.length > 0 && <li className="text-sm text-muted-foreground py-1">All done. Nice work.</li>}
          {done.length > 0 && (
            <li className="border-t border-border pt-2.5 mt-1">
              <button onClick={() => setShowDone((v) => !v)} className="text-[10.5px] tracking-[0.16em] uppercase font-semibold text-muted-foreground">Completed · {done.length} <span className="text-[9px]">{showDone ? "▲" : "▼"}</span></button>
            </li>
          )}
          {showDone && done.map(row)}
        </ul>
      </div>
    </div>
  );
}

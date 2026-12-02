import { useEffect, useRef, useState } from "react";
import { Search, X, Loader2 } from "lucide-react";
import Avatar from "@/components/social/Avatar";
import { loadSocial, socialCache, searchPeople, requestFriend, respondFriend, unfriend, syncProfile } from "@/lib/social";

// Settings → Friends: find people by the first name they chose, answer
// requests, see your friends, and choose whether people can find you.
export default function FriendsSettings() {
  const [s, setS] = useState(socialCache());
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState("");
  const seq = useRef(0);

  useEffect(() => {
    const on = (e) => setS(e.detail);
    window.addEventListener("guia:social", on);
    loadSocial(true).catch(() => setErr("Couldn't load friends. Check your connection."));
    if (window.location.hash === "#friends") setTimeout(() => document.getElementById("friends")?.scrollIntoView({ behavior: "smooth", block: "start" }), 300);
    return () => window.removeEventListener("guia:social", on);
  }, []);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setResults([]); return; }
    const n = ++seq.current;
    setSearching(true);
    const t = setTimeout(async () => {
      try { const r = await searchPeople(term); if (n === seq.current) { setResults(r.results || []); setErr(""); } }
      catch { if (n === seq.current) { setResults([]); setErr("Search isn't working right now. Try again in a minute."); } }
      finally { if (n === seq.current) setSearching(false); }
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const act = async (id, fn, status) => {
    setBusy(id); setErr("");
    try { await fn(); if (status) setResults((r) => r.map((x) => (x.id === id ? { ...x, status } : x))); }
    catch { setErr("That didn't go through. Try again."); }
    finally { setBusy(null); }
  };

  const findable = s ? s.findable !== false : true;
  const btn = "h-8 px-3.5 rounded-full text-[12.5px] flex-shrink-0";

  return (
    <section id="friends" className="bg-card border border-border rounded-2xl p-5 space-y-4">
      <div>
        <h2 className="font-heading text-lg text-foreground">Friends</h2>
        <p className="text-xs text-muted-foreground">Share saved places and make plans with people on Guía.</p>
      </div>

      {(s?.incoming || []).length > 0 && (
        <div className="space-y-2">
          <p className="text-[10.5px] tracking-[0.14em] uppercase font-semibold text-[#A7773F]">Requests</p>
          {s.incoming.map((p) => (
            <div key={p.id} className="flex items-center gap-3">
              <Avatar person={p} />
              <p className="flex-1 min-w-0 text-[14px] truncate">{p.name}{p.plan && <span className="block text-[11.5px] text-muted-foreground truncate">Invited you to {p.plan.place}</span>}</p>
              <button type="button" disabled={busy === p.id} onClick={() => act(p.id, () => respondFriend(p.id, false))} className={`${btn} text-muted-foreground`}>Not now</button>
              <button type="button" disabled={busy === p.id} onClick={() => act(p.id, () => respondFriend(p.id, true))} className={`${btn} bg-[#2E2A27] text-[#F7F3EC]`}>Accept</button>
            </div>
          ))}
        </div>
      )}

      <div>
        <div className="flex items-center gap-2 bg-background border border-border rounded-full px-4 h-10">
          <Search className="w-4 h-4 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by first name" className="flex-1 min-w-0 bg-transparent text-[14px] outline-none placeholder:text-muted-foreground" />
          {searching ? <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" /> : q && <button type="button" onClick={() => setQ("")} aria-label="Clear"><X className="w-4 h-4 text-muted-foreground" /></button>}
        </div>
        {q.trim().length >= 2 && !searching && !err && results.length === 0 && <p className="text-[12.5px] text-muted-foreground mt-2 px-1">No one by that name yet. They may need to set their name in Settings first.</p>}
        {results.length > 0 && (
          <div className="mt-2 divide-y divide-border/60">
            {results.map((p) => (
              <div key={p.id} className="flex items-center gap-3 py-2">
                <Avatar person={p} />
                <p className="flex-1 min-w-0 text-[14px] truncate">{p.name}</p>
                {p.status === "friend" ? <span className="text-[12px] text-[#7D8A53]">Friends</span>
                  : p.status === "sent" ? <span className="text-[12px] text-muted-foreground">Requested</span>
                  : p.status === "incoming" ? <button type="button" disabled={busy === p.id} onClick={() => act(p.id, () => respondFriend(p.id, true), "friend")} className={`${btn} bg-[#2E2A27] text-[#F7F3EC]`}>Accept</button>
                  : <button type="button" disabled={busy === p.id} onClick={() => act(p.id, async () => { const r = await requestFriend(p.id); setResults((x) => x.map((y) => (y.id === p.id ? { ...y, status: r.status } : y))); })} className={`${btn} border border-[#A7773F] text-[#8A5F2F]`}>{busy === p.id ? "…" : "Add"}</button>}
              </div>
            ))}
          </div>
        )}
      </div>

      {(s?.friends || []).length > 0 && (
        <div className="space-y-2">
          <p className="text-[10.5px] tracking-[0.14em] uppercase font-semibold text-[#A7773F]">Your friends</p>
          {s.friends.map((p) => (
            <div key={p.id} className="flex items-center gap-3">
              <Avatar person={p} size={32} />
              <p className="flex-1 min-w-0 text-[14px] truncate">{p.name}</p>
              <button type="button" onClick={() => { if (window.confirm(`Remove ${p.first || p.name} from your friends?`)) act(p.id, () => unfriend(p.id)); }} className="text-[12px] text-muted-foreground">Remove</button>
            </div>
          ))}
        </div>
      )}
      {(s?.sent || []).length > 0 && <p className="text-[12px] text-muted-foreground">You've sent {s.sent.length === 1 ? "1 request" : `${s.sent.length} requests`}. Waiting for {s.sent.length === 1 ? "them" : "them"} to accept.</p>}

      <div className="flex items-center justify-between gap-3 pt-3 border-t border-border/60">
        <div>
          <p className="text-[14px]">Let friends find me by name</p>
          <p className="text-[12px] text-muted-foreground">They only see your first name, last initial and photo.</p>
        </div>
        <button type="button" role="switch" aria-checked={findable} aria-label="Let friends find me by name"
          onClick={async () => { const v = !findable; setS((x) => ({ ...(x || {}), findable: v })); try { await syncProfile({ findable: v }); } catch { setErr("Couldn't save that. Try again."); } }}
          className="relative w-10 h-6 rounded-full flex-shrink-0 transition-colors" style={{ backgroundColor: findable ? "#A7773F" : "#E7D9C6" }}>
          <span className="absolute top-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-all" style={{ left: findable ? "18px" : "2px" }} />
        </button>
      </div>
      {err && <p className="text-[12.5px] text-destructive">{err}</p>}
    </section>
  );
}

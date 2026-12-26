import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { X, Check, Loader2, UserPlus } from "lucide-react";
import Avatar from "@/components/social/Avatar";
import { loadSocial, socialCache, shareTrip, setTripRole, unshareTrip, leaveTrip } from "@/lib/social";

const first = (p) => p?.first || String(p?.name || "").split(" ")[0] || "a friend";

// The people on a shared trip. The trip's maker (admin) adds people, sets
// "Can add" or "Can edit", and removes people. Friends see the group and can leave.
export default function TripGroupSheet({ trip, onClose, onChanged, onLeft }) {
  const mine = !trip.shared_from;
  const [s, setS] = useState(socialCache());
  const [members, setMembers] = useState(trip.shared_with || []);
  const [picked, setPicked] = useState([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);
  useEffect(() => { if (mine) loadSocial(true).then(setS).catch(() => { if (!socialCache()) setErr("Couldn't load your friends."); }); }, [mine]);
  const friends = (s?.friends || []).filter((f) => !members.some((m) => m.id === f.id));

  const done = (r, msg) => { setMembers(r.members || []); onChanged?.(r.members || [], r.key, msg); };
  const add = async () => {
    setBusy(true); setErr("");
    try { const r = await shareTrip(trip.id, picked); done(r, `Added ${picked.length === 1 ? first(friends.find((f) => f.id === picked[0])) : `${picked.length} friends`} to the trip`); setPicked([]); }
    catch (e) { setErr(e.message || "Couldn't add them. Try again."); }
    setBusy(false);
  };
  const role = async (m, r) => { setBusy(true); try { done(await setTripRole(trip.id, m.id, r)); } catch { setErr("Couldn't change that. Try again."); } setBusy(false); };
  const remove = async (m) => {
    if (!window.confirm(`Remove ${first(m)} from this trip?`)) return;
    setBusy(true); try { done(await unshareTrip(trip.id, m.id)); } catch { setErr("Couldn't remove them. Try again."); } setBusy(false);
  };
  const leave = async () => {
    if (!window.confirm(`Leave “${trip.title}”? Your packing list and budget for it will be deleted.`)) return;
    setBusy(true);
    try { await leaveTrip(trip.share_key); onLeft?.(); } catch { setErr("Couldn't leave the trip. Try again."); setBusy(false); }
  };

  const owner = mine ? { ...(s?.me || {}), name: "You" } : trip.shared_from;
  return (
    <div className="fixed inset-0 z-[96] bg-black/30 flex items-end md:items-center justify-center" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full md:max-w-md bg-background rounded-t-3xl md:rounded-3xl max-h-[88dvh] overflow-y-auto overscroll-contain px-5 pt-4" style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 20px)" }}>
        <div className="flex items-center justify-between">
          <h2 className="font-heading text-[20px] text-foreground truncate">Traveling with you</h2>
          <button onClick={onClose} aria-label="Close" className="w-8 h-8 rounded-full flex items-center justify-center text-muted-foreground hover:bg-secondary"><X className="w-4 h-4" /></button>
        </div>
        <p className="text-[12.5px] text-muted-foreground">The itinerary and saved places are shared. Packing, budget and memories stay each person's own.</p>

        <p className="text-[10.5px] font-semibold tracking-[0.14em] uppercase text-muted-foreground mt-4 mb-1">In this trip</p>
        <div className="flex items-center gap-3 py-2 border-t border-border/60">
          <Avatar person={owner} size={30} /><span className="flex-1 text-[14px] text-foreground">{mine ? "You" : owner?.name}</span>
          <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#F3E7D8] text-[#8A5F2F]">Admin</span>
        </div>
        {members.map((m) => (
          <div key={m.id} className="flex items-center gap-3 py-2 border-t border-border/60">
            <Avatar person={m} size={30} /><span className="flex-1 min-w-0 text-[14px] text-foreground truncate">{m.id === s?.me?.id ? "You" : m.name}</span>
            {mine ? (
              <>
                <select value={m.role || "add"} disabled={busy} onChange={(e) => role(m, e.target.value)}
                  className={`text-[11.5px] rounded-full px-2.5 py-1 border bg-transparent ${m.role === "edit" ? "border-[#C9D1B0] text-[#566033]" : "border-border text-muted-foreground"}`}>
                  <option value="add">Can add</option>
                  <option value="edit">Can edit</option>
                </select>
                <button onClick={() => remove(m)} disabled={busy} aria-label={`Remove ${first(m)}`} className="w-7 h-7 rounded-full flex items-center justify-center text-muted-foreground hover:bg-secondary"><X className="w-3.5 h-3.5" /></button>
              </>
            ) : (
              <span className="text-[11px] text-muted-foreground">{m.role === "edit" ? "Can edit" : "Can add"}</span>
            )}
          </div>
        ))}
        {mine && (
          <p className="text-[12px] text-muted-foreground mt-2"><b className="font-medium text-foreground">Can add:</b> add to the plan and saved places. <b className="font-medium text-foreground">Can edit:</b> also change or remove things.</p>
        )}

        {mine && (
          <>
            <p className="text-[10.5px] font-semibold tracking-[0.14em] uppercase text-muted-foreground mt-4 mb-1">Add travelers</p>
            {!s && !err && <p className="text-[13px] text-muted-foreground py-2 inline-flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" />Loading friends…</p>}
            {s && friends.length === 0 && ((s.friends || []).length ? (
              <p className="text-[13px] text-muted-foreground py-1">All your Guía friends are on this trip.</p>
            ) : (
              <div className="bg-card border border-border rounded-2xl p-3.5">
                <p className="text-[13.5px] text-foreground">{(s.sent || []).length ? "Waiting for your friend to accept" : "You don't have Guía friends yet."}</p>
                <p className="text-[12.5px] text-muted-foreground mt-0.5">Once someone accepts your friend request, you can add them to this trip.</p>
                <Link to="/settings#friends" onClick={onClose} className="mt-2.5 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#3A352F] text-[#FAF9F6] text-[13px]"><UserPlus className="w-4 h-4" /> Find friends</Link>
              </div>
            ))}
            {friends.map((f) => {
              const on = picked.includes(f.id);
              return (
                <button key={f.id} onClick={() => setPicked((p) => (on ? p.filter((x) => x !== f.id) : [...p, f.id]))} className="w-full flex items-center gap-3 py-2 border-t border-border/60 text-left">
                  <Avatar person={f} size={30} /><span className="flex-1 text-[14px] text-foreground">{f.name}</span>
                  <span className={`w-5 h-5 rounded-full border flex items-center justify-center ${on ? "bg-[#8F7E74] border-[#8F7E74] text-white" : "border-[#C9BBA8]"}`}>{on && <Check className="w-3 h-3" strokeWidth={3} />}</span>
                </button>
              );
            })}
            {picked.length > 0 && (
              <button onClick={add} disabled={busy} className="w-full mt-3 bg-[#3A352F] text-[#FAF9F6] py-3 rounded-full text-sm font-medium disabled:opacity-50">
                {busy ? "Adding…" : `Add ${picked.length === 1 ? first(friends.find((f) => f.id === picked[0])) : `${picked.length} friends`} to the trip`}
              </button>
            )}
          </>
        )}
        {err && <p className="text-[12.5px] text-[#8F5F65] mt-2">{err}</p>}
        {!mine && (
          <button onClick={leave} disabled={busy} className="w-full mt-5 border border-border py-2.5 rounded-full text-[13.5px] text-[#8F5F65]">Leave trip</button>
        )}
      </div>
    </div>
  );
}

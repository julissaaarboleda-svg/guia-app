import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";
import { ChevronRight, CheckCircle2 } from "lucide-react";
import { ent } from "@/lib/freshEntities";
import { useAuth } from "@/lib/AuthContext";
import { fetchFollow, followTrip } from "@/lib/follow";

// Trips other people shared with you through a family link, at the top of
// Journeys. Following one: open its link while signed in and tap Follow
// (or arrive here with ?follow=<token>).
export async function addFollowed(token, myName) {
  await followTrip(token, myName);
  const snap = await fetchFollow(token).catch(() => null);
  const list = await ent.FollowedTrip.list().catch(() => []);
  if (!(list || []).some((x) => x.token === token)) {
    await ent.FollowedTrip.create({ token, title: snap?.title || "", name: snap?.name || "" });
  }
  return snap;
}

export default function FollowingSection() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [items, setItems] = useState([]); // [{ rec, snap }]

  const load = async () => {
    const list = await ent.FollowedTrip.list().catch(() => []);
    const rows = await Promise.all((list || []).map(async (rec) => ({ rec, snap: await fetchFollow(rec.token).catch(() => null) })));
    setItems(rows);
  };

  useEffect(() => {
    const tok = params.get("follow");
    if (tok) {
      addFollowed(tok, user?.full_name || "")
        .then((snap) => { toast.success(`Following ${snap?.name ? `${snap.name}'s trip` : "the trip"}`); load(); })
        .catch((e) => toast.error(e.message || "Couldn't follow that trip"));
      params.delete("follow");
      setParams(params, { replace: true });
    } else {
      load();
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const live = items.filter((x) => x.snap);
  if (!live.length) return null;
  return (
    <section>
      <h2 className="font-heading text-[18px] text-foreground leading-tight mb-2">Following</h2>
      <div className="space-y-2">
        {live.map(({ rec, snap }) => {
          const last = (snap.checkins || []).slice().sort((a, b) => a.at.localeCompare(b.at)).pop();
          const who = snap.name || rec.name || "";
          return (
            <button key={rec.id || rec.token} onClick={() => navigate(`/follow/${rec.token}`)}
              className="w-full flex items-center gap-3 bg-card border border-border rounded-2xl px-3.5 py-3 text-left">
              {last?.photo_url
                ? <img src={last.photo_url} alt="" className="w-11 h-11 rounded-full object-cover flex-shrink-0" />
                : <span className="w-11 h-11 rounded-full bg-[#E9E1D4] flex items-center justify-center font-heading text-[17px] text-foreground flex-shrink-0">{(who || "?").slice(0, 1)}</span>}
              <span className="flex-1 min-w-0">
                <span className="block font-body text-[14px] font-medium text-foreground truncate">{who ? `${who} in ${snap.country || snap.title}` : snap.title}</span>
                <span className="block font-body text-[12px] text-muted-foreground truncate">
                  {last
                    ? <><CheckCircle2 className="inline w-3.5 h-3.5 -mt-0.5 mr-1 text-[#7D8A53]" strokeWidth={1.8} />{last.label}{last.place ? ` · ${last.place.split(",").pop().trim()}` : ""} · {formatDistanceToNow(new Date(last.at), { addSuffix: true })}</>
                    : "No check-ins yet"}
                </span>
              </span>
              <ChevronRight className="w-4 h-4 text-muted-foreground/60 flex-shrink-0" />
            </button>
          );
        })}
      </div>
    </section>
  );
}

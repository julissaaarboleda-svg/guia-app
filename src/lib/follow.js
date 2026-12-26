import { API_BASE, authHeaders } from "@/api/base44Client";
import { getActivityType } from "@/components/travel/itinerary/activityTypes";
import { flightInfo } from "@/components/travel/itinerary/flightInfo";
import { tripRange } from "@/lib/tripDates";
import { iso } from "@/lib/events";

// "Family can follow": a private link that shows the plan and the traveler's
// check-ins. Settings and check-ins live on the trip (trip.follow); the app
// publishes a filtered copy for the link (netlify/functions/follow.js).

export const CHECKIN_LABELS = ["Landed safe", "I'm here", "At the hotel", "Heading out", "All good"];

export function newFollowToken() {
  const a = new Uint8Array(18);
  crypto.getRandomValues(a);
  return btoa(String.fromCharCode(...a)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export const followLink = (token) => `${window.location.origin.startsWith("http") ? window.location.origin : "https://guiaapp.netlify.app"}/f/${token}`;

const short = (c) => String(c || "").split(",")[0].trim();

// What family sees — built here so nothing private ever leaves the phone.
export function buildSnapshot(trip, ownerName) {
  const f = trip.follow || {};
  const { start, end } = tripRange(trip);
  const today = iso(new Date()); // local date, where the phone is
  const days = (trip.itinerary || [])
    .filter((d) => d.date && (f.show_full_plan || d.date === today))
    .map((d) => ({
      date: d.date,
      items: (d.activities || [])
        .filter((a) => !a._companionKey && !/^layover$/i.test(a.activity || ""))
        .map((a) => {
          const kind = a.category === "flight" || a.category === "hotel" ? a.category : getActivityType(a).key;
          if (kind === "flight") {
            const fi = flightInfo(a);
            const route = fi.depCode && fi.arrCode ? `${fi.depCode} → ${fi.arrCode}` : [short(fi.depCity), short(fi.arrCity)].filter(Boolean).join(" → ");
            return { time: fi.depTime || a.time || "", label: [route || "Flight", fi.airline].filter(Boolean).join(" · "), kind, place: "", hidden: true };
          }
          const name = a.name || a.activity || "";
          if (kind === "hotel" && !f.show_hotels) return { time: a.time || "", label: /check-?out/i.test(a.activity || "") ? "Checking out" : "Hotel", kind, place: "", hidden: true };
          const city = short(d.city || (trip.cities || [])[0] || trip.country);
          return { time: a.time || "", label: name, sub: a.location && a.location !== name ? short(a.location) : "", kind, place: name, city };
        }),
    }));
  return {
    v: 1,
    name: String(ownerName || "").split(" ")[0] || "",
    title: trip.title || "",
    country: trip.country || "",
    cities: (trip.cities || []).map(short),
    start, end,
    show_hotels: !!f.show_hotels,
    show_full_plan: !!f.show_full_plan,
    checkins: (f.checkins || []).slice(-60),
    followers: (f.followers || []).filter((x) => x && x.email).map((x) => ({ name: x.name || "", email: x.email })),
    days,
  };
}

async function post(body, auth = true) {
  const headers = auth ? await authHeaders() : { "Content-Type": "application/json" };
  const res = await fetch(`${API_BASE}/follow`, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Couldn't reach Guía (${res.status})`);
  return data;
}

export const publishFollow = (trip, ownerName) =>
  post({ action: "publish", token: trip.follow.token, snapshot: buildSnapshot(trip, ownerName) });

export const checkInFollow = (trip, ownerName, checkin) =>
  post({ action: "checkin", token: trip.follow.token, snapshot: buildSnapshot(trip, ownerName), checkin });

export const stopFollow = (token) => post({ action: "stop", token });

// Family sign-ups: an email only gets a confirm link until they tap it.
export const subscribeFollow = (token, email) => post({ action: "subscribe", token, email }, false);
export const confirmFollow = (token, email, ts, code) => post({ action: "confirm", token, email, ts, code }, false);
export const unsubscribeFollow = (token, email, code) => post({ action: "unsubscribe", token, email, code }, false);
export const removeFollowSignup = (token, email) => post({ action: "remove_subscriber", token, email });

export async function fetchFollow(token) {
  const res = await fetch(`${API_BASE}/follow?token=${encodeURIComponent(token)}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "This trip isn't being shared.");
  return data;
}

export async function followPhoto(token, index) {
  const res = await fetch(`${API_BASE}/follow?token=${encodeURIComponent(token)}&photo=${index}`);
  if (!res.ok) return null;
  return res.json().catch(() => null);
}

// Your location, once, for a check-in. Uses the phone's GPS through the browser.
export function currentPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) { reject(new Error("Location isn't available on this device.")); return; }
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      (e) => reject(new Error(e.code === 1 ? "Location is turned off for Guía." : "Couldn't find your location.")),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  });
}

// A friendly name for a spot, e.g. "Getsemaní, Cartagena" (OpenStreetMap).
export async function placeName({ lat, lng }) {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&zoom=16&addressdetails=1`, { headers: { "Accept-Language": "en-US,en" } });
    const d = await r.json();
    const a = d.address || {};
    const spot = d.name || a.tourism || a.amenity || a.neighbourhood || a.suburb || a.quarter || "";
    const town = a.city || a.town || a.village || a.municipality || "";
    return [spot, town].filter(Boolean).filter((x, i, arr) => arr.indexOf(x) === i).join(", ") || d.display_name?.split(",").slice(0, 2).join(",") || "";
  } catch { return ""; }
}

// Family who use Guía follow from the link and see the trip in their Journeys.
export const followTrip = (token, name) => post({ action: "follow", token, name });
export const unfollowTrip = (token) => post({ action: "unfollow", token });
export const followOwnerInfo = (token) => post({ action: "owner_info", token });

// A person on the list: phone → text from your Messages app; email → email.
export const isPhone = (v) => /^[+()\-.\s\d]{7,}$/.test(String(v || "").trim()) && String(v).replace(/\D/g, "").length >= 7;
export const cleanPhone = (v) => {
  const d = String(v || "").replace(/[^\d+]/g, "");
  if (d.startsWith("+")) return d;
  const digits = d.replace(/\D/g, "");
  return digits.length === 10 ? `+1${digits}` : digits.length === 11 && digits.startsWith("1") ? `+${digits}` : `+${digits}`;
};
export const prettyPhone = (v) => {
  const m = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(v || "");
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : v;
};

// Opens your Messages app with the check-in written and the people filled in.
export function openTextMessage(phones, body) {
  if (!phones.length) return;
  const ios = /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent) && "ontouchend" in document;
  const url = ios || /iPhone|iPad|iPod/.test(navigator.userAgent)
    ? (phones.length === 1 ? `sms:${phones[0]}&body=${encodeURIComponent(body)}` : `sms:/open?addresses=${phones.join(",")}&body=${encodeURIComponent(body)}`)
    : `sms:${phones.join(",")}?body=${encodeURIComponent(body)}`;
  window.location.href = url;
}

export function checkinText(c, link) {
  return `${c.label}${c.place ? ` in ${c.place.split(",").pop().trim()}` : ""} 💛${c.note ? ` ${c.note}` : ""}\nFollow along: ${link}`;
}

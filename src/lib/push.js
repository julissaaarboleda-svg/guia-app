import { base44 } from "@/api/base44Client";

// Phone notifications. On iPhone they only work when Guía was added to the
// Home Screen and opened from there, so the UI checks that first.
const call = (action, args = {}) => base44.integrations.Core.Social({ action, ...args });

export const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const isStandalone = () => window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;
// Running inside the App Store / Google Play app (the wrapper adds "GuiaApp" to its user agent).
export const isNativeApp = () => /GuiaApp\//.test(navigator.userAgent || "");
export const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

export function registerSW() {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("/sw.js").catch(() => {});
  // A tapped notification asks an open Guía to go somewhere.
  navigator.serviceWorker.addEventListener?.("message", (e) => {
    if (e.data?.type === "guia-open" && e.data.url) window.location.assign(e.data.url);
  });
}

async function currentSub() {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration("/") || await navigator.serviceWorker.register("/sw.js");
  return reg.pushManager.getSubscription();
}

// "home-screen" (iPhone in Safari) | "unsupported" | "blocked" | "not-ready" | "off" | "on"
export async function pushState() {
  if (isNativeApp()) return { state: "app" }; // the app gets native notifications in a later update
  if (isIOS() && !isStandalone()) return { state: "home-screen" };
  if (!pushSupported()) return { state: "unsupported" };
  if (Notification.permission === "denied") return { state: "blocked" };
  const sub = await currentSub().catch(() => null);
  if (!sub || Notification.permission !== "granted") {
    // Don't offer a button that can't work yet (keys not set up on Netlify).
    const { key } = await call("pushKey").catch(() => ({ key: "?" }));
    return { state: key ? "off" : "not-ready" };
  }
  try {
    const s = await call("pushStatus", { endpoint: sub.endpoint });
    if (!s.subscribed) { await call("pushSubscribe", { subscription: sub.toJSON() }); return { state: "on", prefs: s.prefs, endpoint: sub.endpoint }; }
    return { state: "on", prefs: s.prefs, endpoint: sub.endpoint };
  } catch { return { state: "on", prefs: null, endpoint: sub.endpoint }; }
}

const toKey = (b64) => {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
};

// Must be called from a tap (the phone asks permission).
export async function turnOnPush() {
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return { state: perm === "denied" ? "blocked" : "off" };
  const { key } = await call("pushKey");
  if (!key) throw new Error("not-configured");
  const reg = await navigator.serviceWorker.getRegistration("/") || await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(key) });
  const r = await call("pushSubscribe", { subscription: sub.toJSON() });
  call("pushTest").catch(() => {});
  try { localStorage.setItem("guia-push-asked", "1"); } catch { /* fine */ }
  return { state: "on", prefs: r.prefs, endpoint: sub.endpoint };
}

export const setPushPrefs = (endpoint, prefs) => call("pushPrefs", { endpoint, prefs });
export async function turnOffPush() {
  const sub = await currentSub().catch(() => null);
  if (sub) { await call("pushUnsubscribe", { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe().catch(() => {}); }
  return { state: "off" };
}

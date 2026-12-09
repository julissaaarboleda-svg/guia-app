// Keep phones on the latest Guía. iPhone can pause the home screen app for
// days and bring it back without reloading, still running an old version.
// Whenever the app comes back into view (at most every few minutes), compare
// the app file the page is running with the one the site serves now, and
// reload quietly if a newer one is out.

const CHECK_EVERY = 3 * 60 * 1000;
let last = 0;
let busy = false;

const runningBundle = () => {
  const s = document.querySelector('script[type="module"][src*="/assets/index-"]');
  return s ? new URL(s.getAttribute("src"), location.origin).pathname : null;
};

async function check() {
  if (busy || Date.now() - last < CHECK_EVERY) return;
  const mine = runningBundle();
  if (!mine) return; // local dev: nothing to compare
  busy = true; last = Date.now();
  try {
    const res = await fetch(`/index.html?v=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) return;
    const html = await res.text();
    const m = html.match(/\/assets\/index-[\w-]+\.js/);
    if (m && m[0] !== mine) location.reload();
  } catch { /* offline: try next time */ } finally { busy = false; }
}

export function startUpdateCheck() {
  last = Date.now(); // just loaded, so it's current
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") check(); });
  window.addEventListener("pageshow", (e) => { if (e.persisted) { last = 0; check(); } });
  window.addEventListener("focus", check);
}

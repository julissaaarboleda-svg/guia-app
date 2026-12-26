// Open the Guía Plus upgrade sheet from anywhere in the app.
// openUpgrade()                       → the plans sheet
// openUpgrade({ limit: { what, used, max } }) → first a short "you've reached the Free limit" step
//   e.g. openUpgrade({ limit: { what: "routines", used: 3, max: 3 } })
// openUpgrade({ reason: "ai" })        → the limit step for this month's AI uses
// UpgradeHost (mounted once in App.jsx) listens for this event.
export const UPGRADE_EVENT = "guia-open-upgrade";

export function openUpgrade(detail = {}) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(UPGRADE_EVENT, { detail }));
}

// Prices shown in the sheet. Keep in step with the pricing page and the website.
export const PRICES = {
  plus: { month: 5.99, year: 49.99, founding: 39.99 },
  family: { month: 9.99, year: 79.99 },
};
export const money = (n) => `$${n.toFixed(2)}`;

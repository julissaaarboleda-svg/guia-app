// Adds a show/hide "eye" to the password field of the sign-up and log-in window.
// That window is Netlify Identity's own, drawn inside an iframe on Guía's page,
// so the eye is added from here whenever a password field appears in it.

import { brandIdentity } from "@/lib/identityBrand";

const EYE = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.6 10.6 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.1M6.6 6.6C3.9 8.4 2 12 2 12s3.5 7 10 7c1.8 0 3.4-.5 4.8-1.3"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';

// The window reuses its input boxes when it switches between Log in and Sign up,
// so the box that held the password can become the email box. Take the eye off
// any box that is no longer the password box.
function isPassword(input) { return input.name === "password"; }

function dropStrayEyes(doc) {
  doc.querySelectorAll("input[data-guia-eye]").forEach((input) => {
    if (isPassword(input)) return;
    delete input.dataset.guiaEye;
    input.style.paddingRight = "";
    if (input.type === "text" && input.name === "email") input.type = "email";
    input.parentElement?.querySelectorAll("button[data-guia-eye-btn]").forEach((b) => b.remove());
  });
}

function addEyes(doc) {
  dropStrayEyes(doc);
  doc.querySelectorAll('input[name="password"]').forEach((input) => {
    if (input.dataset.guiaEye) return;
    input.dataset.guiaEye = "1";
    const wrap = input.parentElement;
    if (!wrap) return;
    if (doc.defaultView.getComputedStyle(wrap).position === "static") wrap.style.position = "relative";
    input.style.paddingRight = "44px";
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.setAttribute("aria-label", "Show password");
    btn.dataset.guiaEyeBtn = "1";
    btn.innerHTML = EYE;
    btn.style.cssText = "position:absolute;right:8px;top:50%;transform:translateY(-50%);width:34px;height:34px;display:flex;align-items:center;justify-content:center;background:transparent;border:0;padding:0;cursor:pointer;color:#6E6158;z-index:2;";
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      btn.innerHTML = show ? EYE_OFF : EYE;
      btn.setAttribute("aria-label", show ? "Hide password" : "Show password");
      input.focus();
    });
    // Keep the eye centred on the field itself, not on any error text under it.
    const place = () => { btn.style.top = `${input.offsetTop + input.offsetHeight / 2}px`; };
    place();
    wrap.appendChild(btn);
    doc.defaultView.requestAnimationFrame(place);
  });
}

export function watchIdentityPasswords(netlifyIdentity) {
  let observer = null; let watched = null;
  const hook = () => {
    const frame = document.getElementById("netlify-identity-widget");
    const doc = frame?.contentDocument;
    if (!doc?.body) return false;
    addEyes(doc);
    brandIdentity(doc);
    if (watched !== doc) { observer?.disconnect(); observer = null; watched = doc; }
    if (!observer) {
      observer = new MutationObserver(() => { addEyes(doc); brandIdentity(doc); });
      observer.observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["name"] });
    }
    return true;
  };
  // The window's iframe is made on first open; switching between Log in and
  // Sign up redraws the fields, which the observer catches.
  netlifyIdentity.on("open", () => { if (!hook()) setTimeout(hook, 150); setTimeout(hook, 600); });
}

// Dresses Netlify Identity's sign-up / log-in window in Guía's brand.
// The window lives in an iframe on Guía's page, so its look is changed by
// adding a stylesheet into that iframe. The widget's own elements are left alone.

const ICON = (body) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='18' height='18' viewBox='0 0 24 24' fill='none' stroke='#9A8E85' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'>${body}</svg>`
  )}")`;

const ICON_NAME = ICON("<circle cx='12' cy='8' r='4'/><path d='M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6'/>");
const ICON_EMAIL = ICON("<rect x='3' y='5' width='18' height='14' rx='2'/><path d='M3 7l9 6 9-6'/>");
const ICON_LOCK = ICON("<rect x='5' y='11' width='14' height='9' rx='2'/><path d='M8 11V8a4 4 0 0 1 8 0v3'/>");

const CSS = `
.modalContainer { font-family: Inter, system-ui, -apple-system, sans-serif !important; background: #FAF9F6 !important; color: #3A352F; }
.modalContainer::before { background: #FAF9F6 !important; }
.modalDialog { max-width: 420px; margin: 0 auto; }
.modalContent { background: #FAF9F6 !important; padding: 40px 30px 24px !important; box-shadow: none !important; border-radius: 0 !important; }
.btnClose { background: transparent !important; color: #9A8E85 !important; top: 12px !important; right: 12px !important; width: 36px !important; height: 36px !important; }
.btnClose::before { font-size: 26px !important; }

/* Logo on top; greeting under it follows the open tab (pure CSS, so the
   widget's own DOM is never touched). Single-tab screens get just the logo. */
.modalContent { background-image: var(--guia-logo) !important; background-repeat: no-repeat !important; background-position: center 52px !important; background-size: auto 52px !important; padding-top: 136px !important; }
.modalContent:has(.btnHeader + .btnHeader) { padding-top: 212px !important; }
.modalContent::before, .modalContent::after { position: absolute; left: 30px; right: 30px; text-align: center; display: none; }
.modalContent::before { top: 126px; font-family: 'Cormorant Garamond', Georgia, serif; font-style: italic; font-weight: 600; font-size: 30px; line-height: 1.15; color: #3A352F; }
.modalContent::after { top: 166px; font-size: 14px; color: #6E6158; }
.modalContent:has(.btnHeader + .btnHeader.active)::before { content: "Welcome back."; display: block; }
.modalContent:has(.btnHeader + .btnHeader.active)::after { content: "Pick up where you left off."; display: block; }
.modalContent:has(.btnHeader.active + .btnHeader)::before { content: "Begin here."; display: block; }
.modalContent:has(.btnHeader.active + .btnHeader)::after { content: "Your first 30 days are free."; display: block; }

.header { margin: 0 0 26px !important; border-bottom: 1px solid #E8E2DA; }
.btnHeader { font-family: 'Cormorant Garamond', Georgia, serif !important; font-size: 24px !important; font-weight: 600 !important; line-height: 1.2 !important; padding: 0 0 12px !important; background: transparent !important; color: #9A8E85 !important; border: 0 !important; border-bottom: 2px solid transparent !important; border-radius: 0 !important; margin-bottom: -1px !important; }
.btnHeader.active { color: #3A352F !important; border-bottom-color: #3A352F !important; }
.btnHeader:only-child { cursor: default; }

.formGroup { margin-top: 12px !important; }
.formControl { height: 54px !important; border-radius: 14px !important; border: 1px solid #DDD5CB !important; background: #fff !important; color: #3A352F !important; font-family: Inter, system-ui, sans-serif !important; font-size: 16px !important; font-weight: 400 !important; padding: 0 16px 0 46px !important; box-shadow: none !important; }
.formControl::placeholder { color: #9A8E85 !important; opacity: 1; }
.formControl:focus { border-color: #3A352F !important; outline: none !important; box-shadow: none !important; }
.inputFieldIcon { top: 18px !important; left: 16px !important; width: 18px !important; height: 18px !important; background-size: 18px 18px !important; }
.inputFieldName { background-image: ${ICON_NAME} !important; }
.inputFieldEmail { background-image: ${ICON_EMAIL} !important; }
.inputFieldPassword { background-image: ${ICON_LOCK} !important; }

.btn:not(.btnClose):not(.btnHeader):not(.btnLink) { height: 54px !important; margin-top: 20px !important; border: 0 !important; border-radius: 999px !important; background: #3A352F !important; color: #FAF9F6 !important; font-family: Inter, system-ui, sans-serif !important; font-size: 16px !important; font-weight: 500 !important; box-shadow: none !important; }
.btn:not(.btnClose):not(.btnHeader):not(.btnLink):hover { background: #2B2723 !important; }
.btn:disabled, .btn.saving { opacity: .6; }
.btnLink { font-family: Inter, system-ui, sans-serif !important; font-size: 14px !important; font-weight: 400 !important; color: #6E6158 !important; border: 0 !important; margin-top: 18px !important; text-decoration: underline; text-underline-offset: 4px; text-decoration-color: #C6B3A2; }

.flashMessage { background: #E8E2DA !important; color: #3A352F !important; border-radius: 12px !important; opacity: 1 !important; font-size: 14px !important; font-weight: 400 !important; padding: 10px 12px !important; margin-bottom: 14px; }
.flashMessage.error { background: #F3E7E1 !important; color: #8A4B36 !important; }
.providersGroup .provider { border-radius: 999px !important; height: 50px !important; }
.hr { border-color: #E8E2DA !important; color: #9A8E85 !important; }

.callOut { font-size: 0 !important; padding: 28px 0 34px !important; pointer-events: none; }
.callOut .netlifyLogo, .callOut::after { display: none !important; }
.callOut::before { content: "EVERYTHING THAT MATTERS, IN ONE PLACE"; font-size: 11px; letter-spacing: .16em; color: #9A8E85; font-weight: 400; }
`;

export function brandIdentity(doc) {
  if (!doc?.head || doc.getElementById("guia-brand-css")) return;
  const fonts = doc.createElement("link");
  fonts.rel = "stylesheet";
  fonts.href = "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,600;1,600&family=Inter:wght@400;500&display=swap";
  doc.head.appendChild(fonts);
  const style = doc.createElement("style");
  style.id = "guia-brand-css";
  style.textContent = `:root { --guia-logo: url("${window.location.origin}/guia-logo.svg"); }\n${CSS}`;
  doc.head.appendChild(style);
}

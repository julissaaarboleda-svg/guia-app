import { useState, useEffect } from "react";
import { socialCache, friendAlerts } from "@/lib/social";
import { Link, useLocation } from "react-router-dom";
import { Home, Settings, MessageCircle, MoreHorizontal, X, LogOut, BarChart3, Sparkles } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { SECTION_META, DEFAULT_SECTION_ORDER, normalizeSections, normalizeOrder, isSectionActive } from "@/lib/navSections";




export default function BottomNav({ prefs, onFeedback }) {
  const { logout } = useAuth();
  const location = useLocation();
  const [showMore, setShowMore] = useState(false);
  // A dot on Notes (or More, if Notes lives there) when friends are waiting on you.
  const [waiting, setWaiting] = useState(() => friendAlerts(socialCache()).length);
  useEffect(() => {
    const on = (e) => setWaiting(friendAlerts(e.detail).length);
    window.addEventListener("guia:social", on);
    return () => window.removeEventListener("guia:social", on);
  }, []);

  // While typing, the phone's keyboard pushes this bar up into the middle of the
  // screen, over the form. Hide it until the keyboard goes away.
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const isField = (el) => el && (el.tagName === "TEXTAREA" || el.isContentEditable || (el.tagName === "INPUT" && !/^(checkbox|radio|button|submit|range|color|file)$/i.test(el.type || "")));
    let t;
    const onIn = (e) => { if (isField(e.target)) { clearTimeout(t); setTyping(true); } };
    const onOut = () => { clearTimeout(t); t = setTimeout(() => setTyping(isField(document.activeElement)), 120); };
    document.addEventListener("focusin", onIn);
    document.addEventListener("focusout", onOut);
    return () => { document.removeEventListener("focusin", onIn); document.removeEventListener("focusout", onOut); clearTimeout(t); };
  }, []);

  const enabledSections = (!prefs?.enabled_sections || prefs.enabled_sections.length === 0)
    ? DEFAULT_SECTION_ORDER
    : normalizeSections(prefs.enabled_sections);
  const sectionOrder = normalizeOrder(prefs?.section_order);

  const orderedSections = sectionOrder.filter(id => enabledSections.includes(id));
  const visibleSections = orderedSections.slice(0, 4);
  const moreSections = orderedSections.slice(4);

  const isActive = (path) => location.pathname === path || Object.values(SECTION_META).some((m) => m.path === path && isSectionActive(m, location.pathname));

  const notesInBar = visibleSections.some((id) => SECTION_META[id]?.path === "/notes");
  const NavButton = ({ path, Icon, label }) => {
    const active = isActive(path);
    return (
      <Link
        to={path}
        className={`flex flex-col items-center justify-center gap-0.5 px-1 py-1.5 min-w-0 flex-1 transition-colors ${
          active ? "text-foreground bg-[#EFEAE3] rounded-2xl" : "text-muted-foreground hover:text-foreground"
        }`}
      >
        <span className="relative">
          <Icon className="w-5 h-5" />
          {waiting > 0 && path === "/notes" && <span className="absolute -top-0.5 -right-1 w-2.5 h-2.5 rounded-full bg-[#A8907F] border-2 border-background" />}
        </span>
        <span className="font-body text-[10px] leading-tight truncate max-w-full">{label}</span>
      </Link>
    );
  };

  return (
    <>
      {/* Bottom bar */}
      <div
        className={`lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-background border-t border-border flex items-center justify-around px-1 ${typing ? "hidden" : ""}`}
        style={{
          paddingBottom: "calc(env(safe-area-inset-bottom, 44px) + 4px)",
          height: "calc(env(safe-area-inset-bottom, 44px) + 60px)",
        }}
      >
        <NavButton path="/" Icon={Home} label="Home" />
        {visibleSections.map(id => {
          const meta = SECTION_META[id];
          if (!meta) return null;
          return <NavButton key={id} path={meta.path} Icon={meta.Icon} label={meta.label} />;
        })}
        <button
          onClick={() => setShowMore(true)}
          className={`flex flex-col items-center justify-center gap-0.5 px-1 py-1.5 min-w-0 flex-1 transition-colors ${
            showMore ? "text-foreground" : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <span className="relative">
            <MoreHorizontal className="w-5 h-5" />
            {waiting > 0 && !notesInBar && <span className="absolute -top-0.5 -right-1 w-2.5 h-2.5 rounded-full bg-[#A8907F] border-2 border-background" />}
          </span>
          <span className="font-body text-[10px] leading-tight">More</span>
        </button>
      </div>

      {/* More drawer */}
      {showMore && (
        <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end">
          <div className="flex-1 bg-black/40 backdrop-blur-sm" onClick={() => setShowMore(false)} />
          <div
            className="bg-card border border-border rounded-t-3xl p-6 shadow-editorial"
            style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 44px) + 20px)" }}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-heading text-lg text-foreground">More</h2>
              <button onClick={() => setShowMore(false)} className="text-muted-foreground hover:text-foreground transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="space-y-1">
              {moreSections.map(id => {
                const meta = SECTION_META[id];
                if (!meta) return null;
                return (
                  <Link
                    key={id}
                    to={meta.path}
                    onClick={() => setShowMore(false)}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors ${
                      isActive(meta.path)
                        ? "bg-[#3A352F] text-accent-foreground font-medium"
                        : "text-foreground hover:bg-secondary"
                    }`}
                  >
                    <meta.Icon className="w-4 h-4" />
                    <span className="font-body">{meta.label}</span>
                  </Link>
                );
              })}
              <div className="border-t border-border my-2" />
              {[["/review", "Weekly review", Sparkles], ["/recap", "Recap", BarChart3]].map(([path, label, I]) => (
                <Link key={path} to={path} onClick={() => setShowMore(false)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors ${isActive(path) ? "bg-[#3A352F] text-accent-foreground font-medium" : "text-foreground hover:bg-secondary"}`}>
                  <I className="w-4 h-4" />
                  <span className="font-body">{label}</span>
                </Link>
              ))}
              <div className="border-t border-border my-2" />
              <Link
                to="/settings"
                onClick={() => setShowMore(false)}
                className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
              >
                <Settings className="w-4 h-4" />
                <span className="font-body">Settings</span>
              </Link>
              <button
                onClick={() => { setShowMore(false); onFeedback(); }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                <span className="font-body">Feedback</span>
              </button>
              <button
                onClick={logout}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-muted-foreground hover:text-destructive hover:bg-secondary transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span className="font-body">Log out</span>
              </button>
            </nav>
          </div>
        </div>
      )}
    </>
  );
}
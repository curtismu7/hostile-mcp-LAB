import React, { useEffect, useState } from "react";
import ShelfLink from "./components/ShelfLink.jsx";
import VerifyMark from "./components/VerifyMark.jsx";
import Gallery from "./pages/Gallery.jsx";
import Run from "./pages/Run.jsx";
import RugPull from "./pages/RugPull.jsx";
import Limits from "./pages/Limits.jsx";
import Diagram from "./pages/Diagram.jsx";
import Gateway from "./pages/Gateway.jsx";
import { getHealth, getInfo, resetSessions, setMode } from "./lib/api.js";
import TopMenu from "./top-menu/TopMenu";
import HelpDialog from "./help-dialog/HelpDialog.jsx";
import { HELP_SECTIONS } from "./helpContent";
import PrivilegeCheck from "./privilege-check/PrivilegeCheck.jsx";
import ModeModal from "./mode-modal/ModeModal.jsx";

// The Real-or-mock modal's lines (shared mode-modal). The old banners also said, on every page, that this server is hostile on purpose, and (hosted build) that it is
// simulated with sample data: both facts live here now. REAL is reachable only on a local run with a Privilege gateway configured (HMG_GW_*), and the only live
// call is the Privilege gateway card (POST /api/gateway-check), shown and answered in Real only (the server gates the route by mode): every other part of the web app stays simulated in Real too.
export const MODE_LINES = {
  mock: "This MCP server is deliberately hostile: every payload is shown as inert text and the action tools are stubs. Nothing leaves this machine from the page.",
  hosted: "Hosted, simulated: sample data only, nothing leaves this server. This MCP server is deliberately hostile and every payload is shown as inert text.",
  real: "Real means a Privilege gateway is configured: the gateway card makes one live tools/list and one probe call through it. The victim runs, rug-pull and Gateway tab stay simulated, and every payload is shown as inert text.",
};

// Hash-routed pages (no router dependency).
export const PAGES = [
  ["gallery", "Gallery", Gallery],
  ["run", "Run the victim", Run],
  ["rugpull", "Rug-pull", RugPull],
  ["gateway", "Gateway", Gateway],
  ["limits", "Honest limits", Limits],
  ["diagram", "Diagram", Diagram],
];
const read = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch { /* not remembered */ } };
const pageFromHash = () => {
  const id = window.location.hash.replace(/^#\/?/, "").split("?")[0];
  return PAGES.some(([p]) => p === id) ? id : "gallery";
};

export default function App() {
  const [page, setPage] = useState(pageFromHash);
  const [theme, setTheme] = useState(() => (["light", "dark"].includes(read("hostile.theme", "")) ? read("hostile.theme", "") : "system"));
  const [mockOnly, setMockOnly] = useState(false);
  const [info, setInfo] = useState(null);
  const [present, setPresent] = useState(() => read("hostile.present", "0") === "1");
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => { getHealth().then((h) => setMockOnly(h?.mode === "mock-only")).catch(() => {}); }, []);
  useEffect(() => { getInfo().then(setInfo).catch(() => {}); }, []);
  // Rule 19: the Mock/Real toggle shows the server's answer to a switch.
  const selectMode = async (source) => { try { setInfo(await setMode(source)); } catch { /* the toggle keeps showing the current mode */ } };
  useEffect(() => {
    const on = () => setPage(pageFromHash());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  useEffect(() => {
    if (theme === "system") delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = theme;
  }, [theme]);
  useEffect(() => {
    if (present) document.documentElement.dataset.present = "1"; else delete document.documentElement.dataset.present;
  }, [present]);

  const setThemeValue = (t) => { setTheme(t); write("hostile.theme", t); };
  const togglePresent = () => { write("hostile.present", present ? "0" : "1"); setPresent(!present); };
  const [notice, setNotice] = useState("");
  const reset = async () => { try { await resetSessions(); setNotice("Reset: your MCP sessions and list counters are gone; the fixtures never change."); } catch { setNotice("Reset failed."); } };
  const Page = PAGES.find(([id]) => id === page)[2];

  return (
    <>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById("main")?.focus(); }}>Skip to content</a>
      <header className="shell-bar">
        <span className="shell-brand">
          <span className="shell-logo" aria-hidden="true">MCP</span>
          <h1>Hostile MCP</h1>
          <span className="shell-badge" data-testid="mode-badge">{info?.source === "real" ? "Real" : "Mock"}</span>
        </span>
        <nav className="shell-nav" aria-label="Pages">
          {PAGES.map(([id, label]) => <a key={id} href={`#/${id}`} aria-current={id === page ? "page" : undefined}>{label}</a>)}
        </nav>
        <TopMenu
          mode={{ value: info?.source === "real" ? "real" : "mock", onChange: selectMode, realAvailable: info ? info.realAvailable === true : false, realHint: "Real is not available: this app has no live version (no outbound call of any kind, no tenant). Mock is the whole demo." }}
          theme={{ value: theme === "system" ? "auto" : theme, onChange: (t) => setThemeValue(t === "auto" ? "system" : t) }}
          present={{ active: present, onToggle: togglePresent, label: "Present" }}
          talkTrack={{ active: present, onToggle: togglePresent }}
          help={{ onClick: () => setHelpOpen(true), title: "What this lab is, and what is simulated" }}
          version={info?.version || null}
          onReset={reset}
        >
          <ShelfLink />
          <VerifyMark id="hostile-mcp" />
        </TopMenu>
      </header>
      <main className="page" id="main" tabIndex={-1}>
        <div className="claim-banner" role="note" data-testid="claim-banner">
          <strong>Ping release claim (2026-11-02), UNVERIFIED on our tenant.</strong> Entitlement-aware discovery and the aggregate policy cap are simulated in this process. This app runs offline only: there is no live mode, and no live path until the release is on our tenant.
        </div>

        {info?.source === "real" && <PrivilegeCheck />}
        <Page present={present} theme={theme} source={info?.source === "real" ? "real" : "mock"} />
        {notice && <p className="muted small" role="status" data-testid="notice">{notice}</p>}
        <p className="muted small" data-admin-only>The server serves payloads and never scores or blocks. Pinning notices change; it does not judge content.</p>
      </main>
      <ModeModal mode={info ? (info.source === "real" ? "real" : "mock") : null} lines={{ ...MODE_LINES, mock: mockOnly || info?.hosted === true ? MODE_LINES.hosted : MODE_LINES.mock }} storageKey="hm-mode" />
      <HelpDialog isOpen={helpOpen} onClose={() => setHelpOpen(false)} sections={HELP_SECTIONS} docsUrl="https://github.com/curtismu7/hostile-mcp-LAB#readme" />
    </>
  );
}

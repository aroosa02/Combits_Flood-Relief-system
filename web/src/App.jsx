import { useCallback, useEffect, useState } from "react";
import { api } from "./api.js";
import ExportMenu from "./components/ExportMenu.jsx";
import Sidebar from "./components/Sidebar.jsx";
import { Alert, Badge, Button, Card, Skeleton } from "./components/ui.jsx";
import { STRINGS } from "./i18n.js";
import LandingPage from "./pages/LandingPage.jsx";
import InputPage from "./pages/InputPage.jsx";
import PlanPage from "./pages/PlanPage.jsx";
import InboxPage from "./pages/InboxPage.jsx";
import ConnectPage from "./pages/ConnectPage.jsx";
import TracePage from "./pages/TracePage.jsx";

const VALID_PAGES = new Set(["overview", "input", "plan", "inbox", "connect", "trace"]);
const THEMES = ["light", "dark"];

function pageFromHash() {
  const clean = window.location.hash.replace(/^#\/?/, "");
  return VALID_PAGES.has(clean) ? clean : "overview";
}

export default function App() {
  const [data, setData] = useState(null);
  const [page, setPage] = useState(pageFromHash);
  const [activeArea, setActiveArea] = useState("shelter");
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState("");
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(
    typeof navigator !== "undefined" ? !navigator.onLine : false
  );
  const [theme, setTheme] = useState(() =>
    localStorage.getItem("relief_theme") === "dark" ? "dark" : "light"
  );
  const [lang, setLang] = useState(() =>
    localStorage.getItem("relief_lang") === "ur" ? "ur" : "en"
  );
  const [installPrompt, setInstallPrompt] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [installed, setInstalled] = useState(
    typeof window !== "undefined" &&
      window.matchMedia?.("(display-mode: standalone)").matches
  );

  const t = STRINGS[lang] || STRINGS.en;

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("relief_theme", theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ur" ? "rtl" : "ltr";
    localStorage.setItem("relief_lang", lang);
  }, [lang]);

  useEffect(() => {
    const onPrompt = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    const onInstalled = () => {
      setInstalled(true);
      setInstallPrompt(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  // Smooth mouse-slide & parallax coordinate tracking
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;
    let raf = 0;
    const onMove = (e) => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const w = window.innerWidth || 1;
        const h = window.innerHeight || 1;
        const mx = (e.clientX / w - 0.5) * 2;
        const my = (e.clientY / h - 0.5) * 2;
        const root = document.documentElement.style;
        root.setProperty("--mx", mx.toFixed(3));
        root.setProperty("--my", my.toFixed(3));
        root.setProperty("--cx", `${e.clientX}px`);
        root.setProperty("--cy", `${e.clientY}px`);
      });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const next = await api.getState();
      setData(next);
      setError("");
      setOffline(false);
      setLastUpdated(
        new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
      );
    } catch (e) {
      setError(e.message);
      if (e.offline) setOffline(true);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const onHash = () => setPage(pageFromHash());
    const onOnline = () => {
      setOffline(false);
      refresh();
    };
    const onOffline = () => setOffline(true);
    window.addEventListener("hashchange", onHash);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [refresh]);

  function navigate(nextPage, area) {
    if (area) setActiveArea(area);
    setPage(nextPage);
    window.location.hash = `#/${nextPage === "overview" ? "" : nextPage}`;
  }

  function cycleTheme() {
    setTheme((prev) => THEMES[(THEMES.indexOf(prev) + 1) % THEMES.length]);
  }

  function toggleLang() {
    setLang((prev) => (prev === "en" ? "ur" : "en"));
  }

  async function triggerInstall() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice.catch(() => null);
    if (choice?.outcome === "accepted") setInstallPrompt(null);
  }

  async function submitText(text) {
    setBusy(true);
    setError("");
    try {
      const next = await api.postMessages(text);
      setData(next);
      setOffline(false);
      setLastUpdated(
        new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
      );
      if (next.error) setError(next.error);
      return next;
    } catch (err) {
      if (err.offline) setOffline(true);
      setError(`${err.message} Your previous plan is unchanged.`);
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function handleReset(stayOnPage = false) {
    setBusy(true);
    setError("");
    try {
      await api.resetState();
      await refresh();
      if (!stayOnPage) navigate("overview");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!data) {
    return (
      <main className="main-area" style={{ margin: "24px auto", maxWidth: "820px", padding: "16px" }}>
        <Card>
          <h1>ReliefDesk</h1>
          {error ? (
            <>
              <Alert tone="err" role="alert" title="Connection error:">
                {error}
              </Alert>
              <Button variant="primary" onClick={refresh}>
                Retry Connection
              </Button>
            </>
          ) : (
            <Skeleton rows={4} />
          )}
        </Card>
      </main>
    );
  }

  const statusTone =
    data.status === "All implemented checks passed"
      ? "ok"
      : data.status?.startsWith("INCOMPLETE")
      ? "fail"
      : data.plan
      ? "held"
      : "no-change";

  const backdrop = (
    <div className="water-backdrop" aria-hidden="true">
      <div className="water-orb orb-a" />
      <div className="water-orb orb-b" />
      <div className="water-orb orb-c" />
      <div className="water-orb orb-d" />
      <div className="cursor-aura" />
      <svg className="water-waves" viewBox="0 0 1440 220" preserveAspectRatio="none">
        <path
          fill="rgba(56, 163, 194, 0.16)"
          d="M0,128L80,138.7C160,149,320,171,480,165.3C640,160,800,128,960,117.3C1120,107,1280,117,1360,122.7L1440,128L1440,220L0,220Z"
        />
        <path
          fill="rgba(24, 130, 148, 0.12)"
          d="M0,160L96,149.3C192,139,384,117,576,128C768,139,960,181,1152,186.7C1344,192,1440,160,1440,160L1440,220L0,220Z"
        />
      </svg>
    </div>
  );

  if (page === "overview") {
    return (
      <div className="landing-shell">
        {backdrop}
        <LandingPage
          data={data}
          busy={busy}
          error={error}
          offline={offline}
          onSubmitText={submitText}
          onNavigate={navigate}
          theme={theme}
          onCycleTheme={cycleTheme}
          lang={lang}
          onToggleLang={toggleLang}
          canInstall={Boolean(installPrompt)}
          onInstall={triggerInstall}
        />
      </div>
    );
  }

  return (
    <div className={`app-shell${sidebarOpen ? "" : " sidebar-closed"}`}>
      {backdrop}

      {sidebarOpen && (
        <div
          className="sidebar-scrim"
          aria-hidden="true"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <Sidebar
        page={page}
        onNavigate={(p, a) => {
          navigate(p, a);
          if (window.innerWidth <= 960) setSidebarOpen(false);
        }}
        data={data}
        onReset={handleReset}
        theme={theme}
        onCycleTheme={cycleTheme}
        lang={lang}
        onToggleLang={toggleLang}
        canInstall={Boolean(installPrompt)}
        onInstall={triggerInstall}
        installed={installed}
        open={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen((v) => !v)}
      />

      <main className="main-area">
        <header className="glass-card topbar">
          <div className="topbar-meta">
            <Button
              size="sm"
              className="sidebar-open-btn"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-expanded={sidebarOpen}
              aria-label={sidebarOpen ? "Close sidebar" : "Open sidebar"}
            >
              {sidebarOpen ? "« Hide Menu" : "☰ Menu"}
            </Button>
            <Badge status={statusTone} label={data.status} />
            <span className="muted">
              {lastUpdated ? `Synced ${lastUpdated}` : "Ready"}
            </span>
          </div>
          <div className="topbar-actions">
            <Button size="sm" onClick={toggleLang}>
              {t.langToggle}
            </Button>
            {installPrompt && (
              <Button size="sm" onClick={triggerInstall}>
                {t.installApp}
              </Button>
            )}
            <Button size="sm" onClick={refresh} disabled={busy || refreshing}>
              {refreshing ? t.refreshing : t.refresh}
            </Button>
            <ExportMenu data={data} />
          </div>
        </header>

        <Alert tone="warn" title={t.advisoryTitle}>
          {data.disclaimer}
        </Alert>

        {offline && (
          <Alert tone="err" role="alert" title="Offline or server unreachable.">
            Showing cached workspace data. Reconnect or ensure uvicorn is running, then{" "}
            <Button size="sm" onClick={refresh} style={{ marginLeft: "6px" }}>
              Retry
            </Button>
          </Alert>
        )}

        <div aria-live="polite">
          {error && page !== "input" && page !== "overview" && (
            <Alert tone="err" role="alert">
              {error}
            </Alert>
          )}
        </div>

        <div key={page} className="page-slide-host">
          {page === "input" && (
            <InputPage
              data={data}
              busy={busy}
              error={error}
              offline={offline}
              onSubmitText={submitText}
              onReset={handleReset}
              onNavigate={navigate}
              lang={lang}
            />
          )}
          {page === "plan" && (
            <PlanPage
              data={data}
              activeArea={activeArea}
              onSelectArea={setActiveArea}
              onNavigate={navigate}
              onSubmitText={submitText}
              busy={busy}
              lang={lang}
            />
          )}
          {page === "inbox" && <InboxPage data={data} onNavigate={navigate} lang={lang} />}
          {page === "connect" && <ConnectPage data={data} lang={lang} onNavigate={navigate} />}
          {page === "trace" && <TracePage data={data} onNavigate={navigate} lang={lang} />}
        </div>
      </main>
    </div>
  );
}

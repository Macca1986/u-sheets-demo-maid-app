import { useCallback, useState, useSyncExternalStore } from "react";
import { currentUser, getState, signOut, subscribe } from "./api/client.ts";
import type { QueueItem } from "./domain/types.ts";
import { ActivityScreen } from "./screens/ActivityScreen.tsx";
import { CodesScreen } from "./screens/CodesScreen.tsx";
import { HomeScreen } from "./screens/HomeScreen.tsx";
import { LoginScreen } from "./screens/LoginScreen.tsx";
import { ScanScreen } from "./screens/ScanScreen.tsx";
import { VisitScreen } from "./screens/VisitScreen.tsx";

type Tab = "today" | "scan" | "codes" | "activity";

export default function App() {
  const state = useSyncExternalStore(subscribe, getState);
  const user = currentUser();
  const [tab, setTab] = useState<Tab>("today");
  const [visitOpen, setVisitOpen] = useState(false);
  const [pendingCode, setPendingCode] = useState<string | null>(null);
  const clearPending = useCallback(() => setPendingCode(null), []);

  function openQueue(screen: QueueItem["screen"]) {
    if (screen === "visit") {
      setVisitOpen(true);
      setTab("today");
      return;
    }
    setVisitOpen(false);
    setTab("scan");
  }

  function identifyFromCodes(payload: string) {
    setVisitOpen(false);
    setTab("scan");
    setPendingCode(payload);
  }

  return (
    <div className="phone">
      <header className="top">
        <div className="brand-row">
          <p className="brand">Uber Sheets</p>
          {user && (
            <button type="button" className="text-button" onClick={() => { signOut(); setVisitOpen(false); setTab("today"); }}>
              Sign out
            </button>
          )}
        </div>
        <h1>{titleFor(tab, visitOpen, Boolean(user))}</h1>
        <p className="sandbox">Sandbox · not connected to the Uber Sheets dashboard</p>
      </header>
      <main className="main">
        {!user && <LoginScreen staff={state.staff} />}
        {user && visitOpen && (
          <VisitScreen user={user} onBack={() => setVisitOpen(false)} onScan={() => { setVisitOpen(false); setTab("scan"); }} />
        )}
        {user && !visitOpen && tab === "today" && <HomeScreen user={user} onOpen={openQueue} />}
        {user && !visitOpen && tab === "scan" && <ScanScreen initialCode={pendingCode} onConsumed={clearPending} />}
        {user && !visitOpen && tab === "codes" && <CodesScreen onIdentify={identifyFromCodes} />}
        {user && !visitOpen && tab === "activity" && <ActivityScreen user={user} />}
      </main>
      {user && (
        <nav className="nav">
          <button type="button" aria-current={tab === "today" && !visitOpen ? "page" : undefined} onClick={() => { setVisitOpen(false); setTab("today"); }}>
            Today
          </button>
          <button type="button" aria-current={tab === "scan" && !visitOpen ? "page" : undefined} onClick={() => { setVisitOpen(false); setTab("scan"); }}>
            Scan
          </button>
          <button type="button" aria-current={tab === "codes" && !visitOpen ? "page" : undefined} onClick={() => { setVisitOpen(false); setTab("codes"); }}>
            Codes
          </button>
          <button type="button" aria-current={tab === "activity" && !visitOpen ? "page" : undefined} onClick={() => { setVisitOpen(false); setTab("activity"); }}>
            Log
          </button>
        </nav>
      )}
    </div>
  );
}

function titleFor(tab: Tab, visitOpen: boolean, signedIn: boolean): string {
  if (!signedIn) return "Staff";
  if (visitOpen) return "Visit";
  if (tab === "today") return "Today";
  if (tab === "scan") return "Scan";
  if (tab === "codes") return "Sample codes";
  return "Scan log";
}

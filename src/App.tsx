import { useEffect, useState, useSyncExternalStore } from "react";
import { currentUser, getState, signOut, subscribe } from "./api/client.ts";
import type { QueueItem, StaffTask, StaffUser } from "./domain/types.ts";
import { ActivityScreen } from "./screens/ActivityScreen.tsx";
import { AssembleScreen } from "./screens/AssembleScreen.tsx";
import { CodesScreen } from "./screens/CodesScreen.tsx";
import { CollectionScreen, DispatchScreen } from "./screens/DispatchScreen.tsx";
import { PackSetScreen } from "./screens/PackSetScreen.tsx";
import { ExceptionsScreen } from "./screens/ExceptionsScreen.tsx";
import { HomeScreen } from "./screens/HomeScreen.tsx";
import { LaundryScreen } from "./screens/LaundryScreen.tsx";
import { LoadScreen } from "./screens/LoadScreen.tsx";
import { LoginScreen } from "./screens/LoginScreen.tsx";
import { ReadyScreen } from "./screens/ReadyScreen.tsx";
import { CountPieces, ReceiveScreen } from "./screens/ReceiveScreen.tsx";
import { ReconcileScreen } from "./screens/ReconcileScreen.tsx";
import { ReserveScreen } from "./screens/ReserveScreen.tsx";
import { PracticeSheet } from "./screens/PracticeSheet.tsx";
import { SetLabel } from "./screens/SetLabel.tsx";
import { ScanScreen } from "./screens/ScanScreen.tsx";
import { VisitScreen } from "./screens/VisitScreen.tsx";

type Tab = "today" | "scan" | "codes" | "activity";

type OpenTask = {
  task: StaffTask;
  visitId?: string;
  intakeId?: string;
};

export default function App() {
  const hash = useHash();
  if (hash === "#practice") return <PracticeSheet />;
  const label = hash.match(/^#label\/(SET-[A-Z0-9-]+)$/i);
  if (label) return <SetLabel setId={label[1].toUpperCase()} />;
  return <StaffApp />;
}

function StaffApp() {
  const state = useSyncExternalStore(subscribe, getState);
  const user = currentUser();
  const [tab, setTab] = useState<Tab>("today");
  const [task, setTask] = useState<OpenTask | null>(null);
  const [pendingCode, setPendingCode] = useState<string | null>(null);

  function openQueue(item: QueueItem) {
    setTask({ task: item.task, visitId: item.visitId, intakeId: item.intakeId });
    setTab("today");
  }

  function leaveTask() {
    setTask(null);
    setTab("today");
  }

  return (
    <div className="phone">
      <header className="top">
        <div className="brand-row">
          <p className="brand">Uber Sheets</p>
          {user && (
            <button
              type="button"
              className="text-button"
              onClick={() => {
                signOut();
                setTask(null);
                setTab("today");
              }}
            >
              Sign out
            </button>
          )}
        </div>
        <h1>{titleFor(tab, task?.task ?? null, Boolean(user))}</h1>
        <p className="sandbox">Sandbox · not connected to the Uber Sheets dashboard</p>
      </header>
      <main className="main">
        {!user && <LoginScreen staff={state.staff} />}
        {user && task && (
          <TaskHost
            user={user}
            task={task}
            onBack={leaveTask}
            onReconcile={(intakeId) => setTask({ task: "reconcile", intakeId })}
          />
        )}
        {user && !task && tab === "today" && <HomeScreen user={user} onOpen={openQueue} />}
        {user && !task && tab === "scan" && (
          <ScanScreen initialCode={pendingCode} onConsumed={() => setPendingCode(null)} />
        )}
        {user && !task && tab === "codes" && (
          <CodesScreen
            onIdentify={(payload) => {
              setTask(null);
              setTab("scan");
              setPendingCode(payload);
            }}
          />
        )}
        {user && !task && tab === "activity" && <ActivityScreen user={user} />}
      </main>
      {user && (
        <nav className="nav">
          <button type="button" aria-current={tab === "today" && !task ? "page" : undefined} onClick={leaveTask}>
            Today
          </button>
          <button
            type="button"
            aria-current={tab === "scan" && !task ? "page" : undefined}
            onClick={() => {
              setTask(null);
              setTab("scan");
            }}
          >
            Scan
          </button>
          <button
            type="button"
            aria-current={tab === "codes" && !task ? "page" : undefined}
            onClick={() => {
              setTask(null);
              setTab("codes");
            }}
          >
            Codes
          </button>
          <button
            type="button"
            aria-current={tab === "activity" && !task ? "page" : undefined}
            onClick={() => {
              setTask(null);
              setTab("activity");
            }}
          >
            Log
          </button>
        </nav>
      )}
    </div>
  );
}

function TaskHost({
  user,
  task,
  onBack,
  onReconcile,
}: {
  user: StaffUser;
  task: OpenTask;
  onBack: () => void;
  onReconcile: (intakeId: string) => void;
}) {
  if (task.task === "assemble") return <AssembleScreen onBack={onBack} />;
  if (task.task === "ready") return <ReadyScreen onBack={onBack} />;
  if (task.task === "reserve") return <ReserveScreen onBack={onBack} />;
  if (task.task === "pack" && task.visitId) return <DispatchScreen visitId={task.visitId} onBack={onBack} />;
  if (task.task === "pack") return <PackSetScreen onBack={onBack} />;
  if (task.task === "collection") return <CollectionScreen onBack={onBack} />;
  if (task.task === "reconcile" && !task.intakeId) return <CountPieces onBack={onBack} onReconcile={onReconcile} />;
  if (task.task === "load") return <LoadScreen user={user} onBack={onBack} />;
  if (task.task === "visit" && task.visitId) return <VisitScreen user={user} visitId={task.visitId} onBack={onBack} />;
  if (task.task === "receive") return <ReceiveScreen onBack={onBack} onReconcile={onReconcile} />;
  if (task.task === "reconcile" && task.intakeId) return <ReconcileScreen intakeId={task.intakeId} onBack={onBack} />;
  if (task.task === "laundry") return <LaundryScreen onBack={onBack} />;
  if (task.task === "exceptions") return <ExceptionsScreen onBack={onBack} />;
  return (
    <div className="screen">
      <div className="pad stack">
        <button type="button" className="text-button" onClick={onBack}>
          Back to today
        </button>
        <p className="banner">That task is not open.</p>
      </div>
    </div>
  );
}

function useHash(): string {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const onChange = () => setHash(window.location.hash);
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return hash;
}

function titleFor(tab: Tab, task: StaffTask | null, signedIn: boolean): string {
  if (!signedIn) return "Staff";
  if (task === "assemble") return "Assemble";
  if (task === "ready") return "Ready stock";
  if (task === "reserve") return "Allocate";
  if (task === "pack") return "Pack";
  if (task === "collection") return "Collection bag";
  if (task === "load") return "Load";
  if (task === "visit") return "Visit";
  if (task === "receive") return "Returns";
  if (task === "reconcile") return "Reconcile";
  if (task === "laundry") return "Laundry";
  if (task === "exceptions") return "Exceptions";
  if (tab === "today") return "Today";
  if (tab === "scan") return "Scan";
  if (tab === "codes") return "Sample codes";
  return "Scan log";
}

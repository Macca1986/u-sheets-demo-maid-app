import { useCallback, useEffect, useRef, useState } from "react";
import { ItemSheet } from "./ItemSheet.tsx";
import { createSeed, loadState, locationFor, nextStep, saveState } from "./inventory.ts";
import { normalizeCode } from "./decode.ts";
import { ScanScreen } from "./ScanScreen.tsx";
import { TagsScreen } from "./TagsScreen.tsx";
import { TodayScreen } from "./TodayScreen.tsx";
import type { LinenItem, ScanEvent, Tab } from "./types.ts";

const TITLES: Record<Tab, string> = {
  scan: "Scan",
  today: "This shift",
  tags: "Demo tags",
};

export default function App() {
  const [tab, setTab] = useState<Tab>("scan");
  const [items, setItems] = useState<LinenItem[]>(() => loadState().items);
  const [events, setEvents] = useState<ScanEvent[]>(() => loadState().events);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [unknownCode, setUnknownCode] = useState<string | null>(null);
  const lastHit = useRef({ code: "", at: 0 });

  useEffect(() => {
    saveState({ items, events });
  }, [items, events]);

  const activeItem = items.find((item) => item.id === activeId) ?? null;
  const sheetOpen = Boolean(activeItem || unknownCode);

  const handleScan = useCallback(
    (raw: string) => {
      const code = normalizeCode(raw);
      if (!code) return;
      const now = Date.now();
      if (lastHit.current.code === code && now - lastHit.current.at < 400) return;
      lastHit.current = { code, at: now };
      navigator.vibrate?.(30);

      const existing = items.find((item) => item.id === code);
      if (!existing) {
        setActiveId(null);
        setUnknownCode(code);
        setTab("scan");
        return;
      }
      setUnknownCode(null);
      setActiveId(existing.id);
      setTab("scan");
      setEvents((prev) => [
        {
          id: crypto.randomUUID(),
          itemId: existing.id,
          type: existing.type,
          at: now,
          note: "Scanned",
        },
        ...prev,
      ]);
    },
    [items],
  );

  function applyAction() {
    if (!activeItem) return;
    const step = nextStep(activeItem.status);
    const updated: LinenItem = {
      ...activeItem,
      status: step.next,
      location: locationFor(step.next, activeItem.location),
      washCount: activeItem.washCount + (step.bumpWash ? 1 : 0),
    };
    setItems((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    setEvents((prev) => [
      {
        id: crypto.randomUUID(),
        itemId: updated.id,
        type: updated.type,
        at: Date.now(),
        note: step.note,
      },
      ...prev,
    ]);
  }

  function register(type: string) {
    if (!unknownCode) return;
    if (items.some((item) => item.id === unknownCode)) {
      setActiveId(unknownCode);
      setUnknownCode(null);
      return;
    }
    const item: LinenItem = {
      id: unknownCode,
      type,
      status: "ready",
      location: "Linen room",
      washCount: 0,
    };
    setItems((prev) => [item, ...prev]);
    setEvents((prev) => [
      {
        id: crypto.randomUUID(),
        itemId: item.id,
        type: item.type,
        at: Date.now(),
        note: "Registered",
      },
      ...prev,
    ]);
    setUnknownCode(null);
    setActiveId(item.id);
  }

  function openItem(id: string) {
    if (!items.some((item) => item.id === id)) return;
    setUnknownCode(null);
    setActiveId(id);
    setTab("scan");
  }

  function dismiss() {
    setActiveId(null);
    setUnknownCode(null);
  }

  function go(next: Tab) {
    setTab(next);
    if (next !== "scan") dismiss();
  }

  function reset() {
    setItems(createSeed());
    setEvents([]);
    setActiveId(null);
    setUnknownCode(null);
    lastHit.current = { code: "", at: 0 };
  }

  return (
    <div className="phone">
      <header className="top">
        <div className="brand-row">
          <Mark />
          <p className="brand">Uber Sheets</p>
        </div>
        <h1>{TITLES[tab]}</h1>
      </header>
      <main className="main">
        {tab === "scan" && <ScanScreen items={items} paused={sheetOpen} onScan={handleScan} />}
        {tab === "today" && <TodayScreen events={events} onOpen={openItem} onReset={reset} />}
        {tab === "tags" && <TagsScreen items={items} onUse={handleScan} />}
      </main>
      <nav className="nav">
        <button type="button" aria-current={tab === "scan" ? "page" : undefined} onClick={() => go("scan")}>
          Scan
        </button>
        <button type="button" aria-current={tab === "today" ? "page" : undefined} onClick={() => go("today")}>
          Shift
        </button>
        <button type="button" aria-current={tab === "tags" ? "page" : undefined} onClick={() => go("tags")}>
          Tags
        </button>
      </nav>
      {sheetOpen && tab === "scan" && (
        <ItemSheet
          item={activeItem}
          unknownCode={unknownCode}
          onAction={applyAction}
          onRegister={register}
          onDismiss={dismiss}
        />
      )}
    </div>
  );
}

function Mark() {
  return (
    <svg className="mark" viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="currentColor" />
      <path
        d="M10 8.5h8.2L23 13.3V23.5H10V8.5z"
        fill="none"
        stroke="#f3efe8"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M18 8.8V13.2H22.6" fill="none" stroke="#f3efe8" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

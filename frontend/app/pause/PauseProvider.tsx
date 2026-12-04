"use client";

import { activity } from "../operations/Activity";

import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { advance, initialState, PauseState, schedule, storageKey } from "./pause-data";
import { deviceGet, deviceSet, deviceEvent } from "../account/device";

type Update = (current: PauseState) => PauseState;
const PauseContext = createContext<{
  state: PauseState;
  ready: boolean;
  storageError: boolean;
  commit: (update: Update) => boolean;
} | null>(null);

function parseState(json: string | null, fallback: PauseState): PauseState {
  if (!json) return fallback;
  const saved = JSON.parse(json) as PauseState;
  if (!saved?.settings || !Array.isArray(saved.sessions)) throw new Error("Invalid Pause data");
  return { ...initialState, ...saved };
}

export function PauseProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState(initialState);
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const current = useRef(initialState);

  const commit = useCallback((update: Update) => {
    let previous = current.current;
    let available = true;
    try {
      previous = parseState(deviceGet(storageKey), previous);
    } catch {
      available = false;
    }
    const next = update(previous);
    try {
      if (!available) throw new Error("Pause storage unavailable");
      if (next !== previous) deviceSet(storageKey, JSON.stringify(next));
      setStorageError(false);
    } catch {
      setStorageError(true);
      return false;
    }
    if (next !== previous) {
      current.current = next;
      setState(next);
    }
    return true;
  }, []);

  useEffect(() => {
    let last: string | null | undefined;
    const sync = () => {
      try {
        const snapshot = deviceGet(storageKey);
        if (snapshot === last) return;
        current.current = parseState(snapshot, initialState);
        last = snapshot;
        setState(current.current);
        setStorageError(false);
      } catch {
        setStorageError(true);
      }
    };
    sync();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Device storage is available only after hydration.
    setReady(true);
    const onStorage = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null) sync();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(deviceEvent, sync);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(deviceEvent, sync);
    };
  }, []);

  useEffect(() => {
    if (!ready || !state.reminder?.at) return;
    const tick = () => {
      const now = Date.now();
      if (advance(current.current, now) === current.current) return;
      let alertAt: number | null = null;
      const saved = commit((previous) => {
        const next = advance(previous, now);
        if (previous.reminder?.status === "scheduled" && next.reminder?.status === "due") {
          alertAt = next.reminder.at;
        }
        return next;
      });
      if (saved && alertAt !== null) void activity("pause_notice", String(alertAt)).catch(() => undefined);
      if (saved && alertAt !== null && current.current.browserAlerts && "Notification" in window && Notification.permission === "granted") {
        try {
          new Notification("bijoux Pause", {
            body: "短い休憩を取りませんか。",
            silent: true,
            tag: "bijoux-pause-" + alertAt,
          });
        } catch {
          // The in-app reminder remains available where the constructor is unsupported.
        }
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [commit, ready, state.reminder?.at, state.reminder?.status]);

  const reschedule = (minutes?: number) => {
    commit((previous) => ({
      ...previous,
      reminder: schedule(previous.settings, Date.now(), minutes),
    }));
  };

  return (
    <PauseContext.Provider value={{ state, ready, storageError, commit }}>
      {children}
      {state.reminder?.status === "due" && (
        <aside className="pause-notice" aria-label="休憩のお知らせ">
          <p role="status">休憩の時間です。</p>
          <Link href="/pause#pause-menu">メニューを開く</Link>
          <Link href="/pause#pause-recommendation">おすすめを見る</Link>
          <button type="button" onClick={() => reschedule(15)}>15分後</button>
          <button type="button" onClick={() => reschedule()}>今回をスキップ</button>
          {storageError && <p role="alert">変更を保存できませんでした。</p>}
        </aside>
      )}
    </PauseContext.Provider>
  );
}

export function usePause() {
  const context = useContext(PauseContext);
  if (!context) throw new Error("PauseProvider is required");
  return context;
}

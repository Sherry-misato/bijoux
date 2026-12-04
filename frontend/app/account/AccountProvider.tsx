"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { configured } from "./config";
import { getConsent, setActiveAccount, synchronize, SyncSchemaError } from "./device";

type User = { id: string; email?: string };
type State = { user: User | null; ready: boolean; sessionError: boolean };
const Context = createContext<State & { sync: () => Promise<boolean>; status: string }>({
  user: null, ready: false, sessionError: false, sync: async () => false, status: "",
});

export function AccountProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ user: null, ready: !configured, sessionError: false });
  const [status, setStatus] = useState("");
  const work = useRef<Promise<boolean> | null>(null);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!configured) { setActiveAccount(null); return; }
    let active = true;
    let last: string | null | undefined;
    async function refresh() {
      try {
        const response = await fetch("/api/account/session", { cache: "no-store", signal: AbortSignal.timeout(10_000) });
        if (!response.ok) throw new Error();
        const { user } = await response.json() as { user: User | null };
        if (!active) return;
        const id = user?.id ?? null;
        if (last !== undefined && id !== last) {
          controller.current?.abort();
          window.location.reload();
          return;
        }
        last = id;
        setActiveAccount(id);
        setState({ user, ready: true, sessionError: false });
      } catch {
        if (active) {
          if (last === undefined) { last = null; setActiveAccount(null); }
          setState((previous) => ({ ...previous, ready: true, sessionError: true }));
        }
      }
    }
    void refresh();
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
      controller.current?.abort();
    };
  }, []);

  const sync = useCallback(async () => {
    if (!state.user || state.sessionError) return false;
    if (work.current) return work.current;
    const abort = new AbortController();
    controller.current = abort;
    const run = (async () => {
      try {
        if (!getConsent().records) { setStatus("クラウド同期はこの端末で無効です。"); return false; }
        setStatus("同期しています…");
        const { conflicts, personalizationUnavailable } = await synchronize(abort.signal);
        if (abort.signal.aborted) return false;
        setStatus(conflicts ? `${conflicts}件で他端末の編集と競合しました。端末上の内容を保持しています。`
          : personalizationUnavailable ? "推薦用の同期テーブルが未設定です。推薦設定と履歴はこの端末に保持しています。"
          : "クラウド同期が完了しました。");
        return conflicts === 0;
      } catch (error) {
        if (!abort.signal.aborted) setStatus(error instanceof SyncSchemaError
          ? error.message + " 端末の記録を保持しています。"
          : "同期できませんでした。端末の記録を保持しています。");
        return false;
      }
    })();
    work.current = run;
    try { return await run; } finally { if (work.current === run) work.current = null; }
  }, [state.user, state.sessionError]);

  useEffect(() => {
    if (!state.user || state.sessionError) return;
    const run = () => { void sync(); };
    run();
    const timer = setInterval(run, 30_000);
    window.addEventListener("online", run);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", run);
    };
  }, [state.user, state.sessionError, sync]);

  return <Context.Provider value={{ ...state, sync, status }}>
    {state.ready ? children : <p className="content-shell account-status" role="status">アカウントを確認しています…</p>}
  </Context.Provider>;
}

export const useAccount = () => useContext(Context);

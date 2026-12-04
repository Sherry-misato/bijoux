"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { deviceEvent, deviceGet, deviceSet } from "../account/device";

export type ViewMode = "auto" | "mobile" | "desktop";

type ViewModeContextValue = {
  mode: ViewMode;
  setMode: (mode: ViewMode) => void;
};

const ViewModeContext = createContext<ViewModeContextValue>({
  mode: "auto",
  setMode: () => {},
});

const STORAGE_KEY = "bijyou-view-mode";

export function ViewModeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ViewMode>("auto");

  // 前回選んだ表示モードを復元する
  useEffect(() => {
    const refresh = () => {
      try {
        const saved = deviceGet(STORAGE_KEY);
        if (saved === "auto" || saved === "mobile" || saved === "desktop") setModeState(saved);
      } catch {}
    };
    refresh();
    window.addEventListener(deviceEvent, refresh);
    return () => window.removeEventListener(deviceEvent, refresh);
  }, []);

  const setMode = (next: ViewMode) => {
    setModeState(next);
    try { deviceSet(STORAGE_KEY, next); } catch {}
  };

  return <ViewModeContext.Provider value={{ mode, setMode }}>{children}</ViewModeContext.Provider>;
}

export function useViewMode() {
  return useContext(ViewModeContext);
}

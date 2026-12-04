"use client";

import { useViewMode } from "../contexts/ViewModeContext";

export default function ViewModeFrame({ children }: { children: React.ReactNode }) {
  const { mode } = useViewMode();
  return <div className="site-frame" data-view={mode}>{children}</div>;
}

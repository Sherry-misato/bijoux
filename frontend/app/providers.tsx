"use client";

import { ViewModeProvider } from "./contexts/ViewModeContext";

export default function Providers({ children }: { children: React.ReactNode }) {
  return <ViewModeProvider>{children}</ViewModeProvider>;
}

"use client";

import { useViewMode, ViewMode } from "../contexts/ViewModeContext";

const options: { value: ViewMode; label: string }[] = [
  { value: "auto", label: "自動" },
  { value: "mobile", label: "スマホ表示" },
  { value: "desktop", label: "PC表示" },
];

export default function ViewModeToggleBar() {
  const { mode, setMode } = useViewMode();
  return (
    <fieldset className="view-options">
      <legend>表示モード</legend>
      {options.map(({ value, label }) => (
        <label key={value}>
          <input type="radio" name="view-mode" checked={mode === value} onChange={() => setMode(value)} />
          {label}
        </label>
      ))}
    </fieldset>
  );
}

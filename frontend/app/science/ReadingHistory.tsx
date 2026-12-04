"use client";

import { useEffect, useState } from "react";
import { emptyGrowth, growthKey, readLocal, updateLocal } from "../growth/growth-data";
import { localDate } from "../lib/localDate";

export default function ReadingHistory({ id }: { id: string }) {
  const [read, setRead] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    try {
      const day = localDate(new Date());
      const { visits } = readLocal(growthKey, emptyGrowth);
      const current = visits.find((visit) => visit.id === id && visit.day === day);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Restore the reading state from device storage after hydration.
      setRead(current?.read ?? false);
      if (!current) updateLocal(growthKey, emptyGrowth, (data) => ({ ...data, visits: [{ id, day, read: false }, ...data.visits] }));
    } catch { setError(true); }
  }, [id]);

  function toggle() {
    try {
      const day = localDate(new Date());
      updateLocal(growthKey, emptyGrowth, (data) => ({
        ...data, visits: [{ id, day, read: !read }, ...data.visits.filter((visit) => visit.id !== id || visit.day !== day)],
      }));
      setRead(!read);
      setError(false);
    } catch { setError(true); }
  }
  return <div>
    <button type="button" className="bijoux-button secondary" onClick={toggle} aria-pressed={read}>
      {read ? "今日の読了を取り消す" : "読了を記録する"}
    </button>
    {error && <p role="alert">この端末に閲覧記録を保存できません。</p>}
  </div>;
}

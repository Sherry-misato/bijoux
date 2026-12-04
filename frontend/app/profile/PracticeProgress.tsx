"use client";

import Link from "next/link";
import { localDate } from "../lib/localDate";
import { usePause } from "../pause/PauseProvider";

export default function PracticeProgress() {
  const { ready, state, storageError } = usePause();
  const start = new Date();
  start.setDate(start.getDate() - 6);
  const firstDay = localDate(start);
  const lastDay = localDate(new Date());
  const recent = state.sessions.filter(({ completedAt }) => {
    const day = localDate(new Date(completedAt));
    return day >= firstDay && day <= lastDay;
  });
  const minutes = recent.reduce((total, session) => total + session.seconds, 0) / 60;

  return (
    <section className="profile-progress" aria-labelledby="progress-title">
      <h2 id="progress-title">直近7日間の休憩記録</h2>
      {storageError ? <p>この端末の休憩記録を読み込めませんでした。</p>
        : ready ? <p>{recent.length} 回 ／ {minutes} 分</p>
        : <p>休憩記録を読み込み中です。</p>}
      <Link className="text-link" href="/pause#pause-history">休憩の履歴を見る</Link>
    </section>
  );
}

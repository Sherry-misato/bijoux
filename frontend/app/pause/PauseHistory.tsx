"use client";

import { useState } from "react";
import { localDate } from "../lib/localDate";
import { clock, lessons, Ratings, Session, weekdays } from "./pause-data";
import { poses } from "./poses";
import { findExercise } from "./recommendation-catalog";

type Period = "day" | "week" | "month";
const periods = {
  day: { label: "日別", count: 7, days: 1 },
  week: { label: "週別", count: 8, days: 7 },
  month: { label: "月別", count: 12, days: 0 },
};

function chartBuckets(period: Period, totals: Map<string, number>, now: Date) {
  const { count, days } = periods[period];
  const current = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (period === "week") current.setDate(current.getDate() - (current.getDay() + 6) % 7);
  if (period === "month") current.setDate(1);
  return Array.from({ length: count }, (_, index) => {
    const offset = index - count + 1;
    const start = new Date(current);
    if (period === "month") start.setMonth(start.getMonth() + offset);
    else start.setDate(start.getDate() + offset * days);
    const end = new Date(start);
    if (period === "month") end.setMonth(end.getMonth() + 1);
    else end.setDate(end.getDate() + days);
    let seconds = 0;
    for (const day = new Date(start); day < end && day <= now; day.setDate(day.getDate() + 1)) {
      seconds += totals.get(localDate(day)) ?? 0;
    }
    const label = period === "month" ? start.getFullYear() + "/" + (start.getMonth() + 1)
      : (start.getMonth() + 1) + "/" + start.getDate() + (period === "week" ? "〜" : "");
    return { start: localDate(start), label, seconds };
  });
}

function ratingText(ratings: Ratings) {
  return "疲労感 " + (ratings.fatigue ?? "未記入") + " ／ 集中力 " + (ratings.focus ?? "未記入");
}

export default function PauseHistory({ sessions }: { sessions: Session[] }) {
  const [month, setMonth] = useState(() => {
    const date = new Date();
    return new Date(date.getFullYear(), date.getMonth(), 1);
  });
  const [selected, setSelected] = useState<string | null>(null);
  const [period, setPeriod] = useState<Period>("day");
  const totals = new Map<string, number>();
  for (const record of sessions) {
    const day = localDate(new Date(record.completedAt));
    totals.set(day, (totals.get(day) ?? 0) + record.seconds);
  }
  const monthly = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const recent = chartBuckets(period, totals, new Date());
  const max = Math.max(60, ...recent.map(({ seconds }) => seconds));
  const records = sessions.filter((record) => !selected || localDate(new Date(record.completedAt)) === selected);
  const totalTime = sessions.reduce((total, record) => total + record.seconds, 0);

  function changeMonth(value: number) {
    setSelected(null);
    setMonth(new Date(month.getFullYear(), month.getMonth() + value, 1));
  }

  return (
    <section className="pause-history pause-surface" aria-labelledby="pause-history">
      <div className="pause-history-heading">
        <h2 id="pause-history">休憩の記録</h2>
        <p><strong>{sessions.length}</strong> 回 <span aria-hidden="true">／</span> <strong>{totalTime / 60}</strong> 分</p>
      </div>
      <div className="pause-history-grid">
        <section>
          <div className="pause-calendar-heading">
            <button type="button" className="text-link" onClick={() => changeMonth(-1)}>前月</button>
            <h3>{month.getFullYear()}年{month.getMonth() + 1}月</h3>
            <button type="button" className="text-link" onClick={() => changeMonth(1)}>翌月</button>
          </div>
          <div className="pause-calendar">
            {weekdays.map((day) => <span key={day}>{day}</span>)}
            {Array.from({ length: month.getDay() }, (_, i) => <span aria-hidden="true" key={"blank-" + i} />)}
            {Array.from({ length: monthly }, (_, index) => {
              const day = index + 1;
              const key = localDate(new Date(month.getFullYear(), month.getMonth(), day));
              const seconds = totals.get(key) ?? 0;
              return <button key={key} type="button" aria-pressed={selected === key}
                aria-label={key + "、運動 " + seconds / 60 + " 分"} data-recorded={seconds > 0}
                onClick={() => setSelected(selected === key ? null : key)}>{day}</button>;
            })}
          </div>
        </section>
        <section>
          <h3>運動時間</h3>
          <div className="pause-actions pause-periods" role="group" aria-label="集計単位">
            {(Object.keys(periods) as Period[]).map((value) => (
              <button key={value} type="button" className="bijoux-button secondary" aria-pressed={period === value}
                onClick={() => setPeriod(value)}>{periods[value].label}</button>
            ))}
          </div>
          <p className="pause-meta">直近{periods[period].count}{period === "day" ? "日" : period === "week" ? "週（月曜始まり）" : "か月"}</p>
          <ul className="pause-chart">
            {recent.map(({ start, label, seconds }) => (
              <li key={start}>
                <time dateTime={start}>{label}</time>
                <span className="pause-chart-track" aria-hidden="true"><span style={{ width: seconds / max * 100 + "%" }} /></span>
                <span>{seconds / 60} 分</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <section className="pause-records">
        <div className="pause-history-heading">
          <h3>{selected ? selected + " の履歴" : "運動履歴"}</h3>
          {selected && <button type="button" className="text-link" onClick={() => setSelected(null)}>すべて表示</button>}
        </div>
        {!records.length ? <p>この期間の運動記録はありません。</p> : (
          <ul>
            {records.map((record) => (
              <li key={record.id}>
                <time dateTime={new Date(record.completedAt).toISOString()}>{new Date(record.completedAt).toLocaleString("ja-JP")}</time>
                <strong>{(record.exerciseId && findExercise(record.exerciseId)?.name) ||
                  poses.find(({ id }) => id === record.poseId)?.name || lessons[record.category].label} · {clock(record.seconds)}</strong>
                <span>前 {ratingText(record.before)}</span>
                <span>後 {ratingText(record.after)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}

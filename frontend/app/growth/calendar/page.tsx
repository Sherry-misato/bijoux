"use client";

import Link from "next/link";
import { useState } from "react";
import PageHeader from "../../components/PageHeader";
import { localDate } from "../../lib/localDate";
import { lessons, weekdays, type Category } from "../../pause/pause-data";
import { GrowthNav } from "../GrowthDashboard";
import { useGrowth } from "../useGrowth";

export default function Page() {
  const growth = useGrowth(true);
  const [month, setMonth] = useState(() => new Date());
  const [selected, setSelected] = useState(() => localDate());
  const start = new Date(month.getFullYear(), month.getMonth(), 1);
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const items = growth.all.filter((item) => item.day === selected);
  const label = { practice: "練習", pause: "休憩", journal: "日記", science: "Science" };

  function move(by: number) {
    const next = new Date(month.getFullYear(), month.getMonth() + by, 1);
    setMonth(next);
    setSelected(localDate(next));
  }

  return <div className="content-shell growth-page">
    <PageHeader title="活動カレンダー" description="練習、運動休憩、レッスン日記を日付ごとに確認する。" />
    <GrowthNav />
    {growth.error && <p role="alert">この端末の記録を読み込めませんでした。</p>}
    {growth.journalError && <p role="alert">レッスン日記を取得できませんでした。</p>}
    {!growth.ready ? <p>読み込み中です。</p> : <>
    <div className="growth-actions growth-month">
      <button type="button" className="bijoux-button secondary" onClick={() => move(-1)}>前月</button>
      <h2>{month.getFullYear()}年{month.getMonth() + 1}月</h2>
      <button type="button" className="bijoux-button secondary" onClick={() => move(1)}>翌月</button>
    </div>
    <div className="growth-calendar">
      {weekdays.map((day) => <span key={day}>{day}</span>)}
      {Array.from({ length: start.getDay() }, (_, index) => <span aria-hidden="true" key={"blank" + index} />)}
      {Array.from({ length: count }, (_, index) => {
        const day = localDate(new Date(month.getFullYear(), month.getMonth(), index + 1));
        const kinds = new Set(growth.all.filter((item) => item.day === day).map((item) => item.kind));
        const marks = [kinds.has("practice") && "練", kinds.has("pause") && "休", kinds.has("journal") && "日"].filter(Boolean);
        return <button key={day} type="button" aria-pressed={day === selected}
          aria-label={[day, ...[...kinds].map((kind) => label[kind])].join(" ")} onClick={() => setSelected(day)}>
          <span>{index + 1}</span><small>{marks.join(" ")}</small>
        </button>;
      })}
    </div>
    <p className="science-kicker">練＝練習、休＝運動休憩、日＝レッスン日記</p>
    <section className="growth-section">
      <h2>{selected} の活動</h2>
      {!items.length ? <p>この日の活動記録はありません。</p> :
        <ul className="growth-list">{items.map((item) => <li key={item.kind + item.id}>
          <strong>{label[item.kind]}</strong>
          {item.kind === "science" ? <p><Link href={"/science/" + item.id}>PMID {item.id}</Link>{item.read && " ／ 読了"}</p>
            : <p>{item.kind === "pause" ? lessons[item.title as Category].label + " · " + (item.seconds ?? 0) / 60 + "分" : item.title}</p>}
        </li>)}</ul>}
      <Link className="text-link" href="/logs">レッスン日記を開く</Link>
    </section>
    </>}
  </div>;
}

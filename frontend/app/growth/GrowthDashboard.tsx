"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import PageHeader from "../components/PageHeader";
import ViewModeToggleBar from "../components/ViewModeToggleBar";
import { localDate } from "../lib/localDate";
import { lessons } from "../pause/pause-data";
import { useFavorites } from "../science/favorites";
import { downloadCsv, metrics, metricValue, periodStart, streak, type Goal } from "./growth-data";
import { useGrowth } from "./useGrowth";
import PracticeProgress from "../profile/PracticeProgress";
import AccountSummary from "../account/AccountSummary";

const periods = { day: "今日", week: "今週", month: "今月" };
const emptyGoal: Goal = { id: "", title: "", metric: "pauses", period: "day", target: 3 };

export const growthLinks = [
  ["/growth", "成長記録"], ["/growth/practice", "練習履歴"], ["/growth/pause", "休憩・健康記録"],
  ["/growth/calendar", "活動カレンダー"], ["/science/bookmarks", "保存した論文"], ["/logs", "レッスン日記"],
];

export function GrowthNav() {
  return <nav className="growth-actions growth-nav" aria-label="成長記録のナビゲーション">
    {growthLinks.map(([href, label]) => <Link key={href} href={href} className="text-link">{label}</Link>)}
  </nav>;
}

export default function GrowthDashboard({ profile = false, articles = [] }: {
  profile?: boolean; articles?: { id: string; title: string }[];
}) {
  const growth = useGrowth(true);
  const favorites = useFavorites();
  const [draft, setDraft] = useState(emptyGoal);
  const [name, setName] = useState<string | null>(null);
  const now = new Date();
  const today = localDate(now);
  const inPeriod = (period: Goal["period"]) => growth.all.filter(({ day }) => day >= periodStart(now, period) && day <= today);
  const week = inPeriod("week");
  const month = inPeriod("month");
  const savedArticles = articles.filter(({ id }) => favorites.ids.includes(id)).slice(0, 3);

  function saveGoal(event: FormEvent) {
    event.preventDefault();
    const title = draft.title.trim();
    if (!title || !Number.isFinite(draft.target) || draft.target <= 0) return;
    const goal = { ...draft, title, movement: draft.metric === "practice" ? draft.movement?.trim() || undefined : undefined,
      id: draft.id || Date.now().toString(36) + Math.random().toString(36).slice(2) };
    if (growth.changeData((data) => ({ ...data, goals: draft.id
      ? data.goals.map((entry) => entry.id === goal.id ? goal : entry) : [...data.goals, goal] }))) setDraft(emptyGoal);
  }

  return <div className="content-shell growth-page">
    <PageHeader title={profile ? "マイページ" : "成長記録"} description="練習、休憩、読んだ論文の記録を振り返る。" />
    <GrowthNav />
    {profile && <AccountSummary />}
    {growth.error && <p role="alert">ブラウザーの記録を読み込み、または保存できませんでした。</p>}
    {!growth.ready ? <p>記録を読み込み中です。</p> : <>
      {profile && <section className="growth-section">
        <h2>プロフィール</h2>
        <form className="growth-actions" onSubmit={(event) => {
          event.preventDefault();
          if (growth.changeData((data) => ({ ...data, name: (name ?? data.name).trim() }))) setName(null);
        }}>
          <label className="growth-field">表示名<input value={name ?? growth.data.name} maxLength={80} onChange={(event) => setName(event.target.value)} /></label>
          <button className="bijoux-button secondary">保存</button>
        </form>
        <ViewModeToggleBar />
        <PracticeProgress />
      </section>}
      <section className="growth-section">
        <h2>活動の概要</h2>
        <dl className="growth-metrics">
          {[
            ["今週の運動時間", metricValue(week, "minutes").toFixed(0), "分"],
            ["今月の運動時間", metricValue(month, "minutes").toFixed(0), "分"],
            ["今週の練習", metricValue(week, "practice"), "回"],
            ["今週の休憩", metricValue(week, "pauses"), "回"],
            ["活動の継続", growth.journalLoaded ? streak(growth.all, now) : "—", "日"],
            ["保存した論文", favorites.error ? "—" : favorites.ids.length, "本"],
          ].map(([label, value, unit]) => <div key={label}><dt>{label}</dt><dd>{value} <small>{unit}</small></dd></div>)}
        </dl>
        <p className="science-kicker">運動時間はPauseの実施時間と、練習記録に入力した時間の合計です。継続日数には練習・日記・休憩・読了を含めます。</p>
        {growth.journalError && <p role="status">日記を取得できないため、日記を含む継続日数は確認できません。</p>}
      </section>
      <section className="growth-section">
        <h2>目標</h2>
        {growth.data.goals.length === 0 && <p>設定した目標はありません。</p>}
        <ul className="growth-list">{growth.data.goals.map((goal) => {
          const value = metricValue(inPeriod(goal.period), goal.metric, goal.movement);
          return <li key={goal.id}>
            <strong>{goal.title}</strong>
            <p>{periods[goal.period]}の{metrics[goal.metric]}{goal.movement && "（" + goal.movement + "）"} {Number(value.toFixed(2))} / {goal.target}{value >= goal.target && " · 達成"}</p>
            <progress aria-label={goal.title} value={Math.min(value, goal.target)} max={goal.target} />
            <div className="growth-actions">
              <button type="button" className="text-link" onClick={() => setDraft(goal)}>編集</button>
              <button type="button" className="text-link" onClick={() => {
                if (window.confirm("この目標を削除しますか？")) growth.changeData((data) => ({ ...data, goals: data.goals.filter((item) => item.id !== goal.id) }));
              }}>削除</button>
            </div>
          </li>;
        })}</ul>
        <form className="growth-actions" onSubmit={saveGoal}>
          <label className="growth-field">目標名<input required maxLength={120} value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></label>
          <label className="growth-field">記録の種類<select value={draft.metric} onChange={(event) => setDraft({ ...draft, metric: event.target.value as Goal["metric"] })}>
            {Object.entries(metrics).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          {draft.metric === "practice" && <label className="growth-field">動作名（任意）<input maxLength={120} value={draft.movement ?? ""}
            onChange={(event) => setDraft({ ...draft, movement: event.target.value })} /></label>}
          <label className="growth-field">期間<select value={draft.period} onChange={(event) => setDraft({ ...draft, period: event.target.value as Goal["period"] })}>
            <option value="day">毎日</option><option value="week">毎週</option><option value="month">毎月</option>
          </select></label>
          <label className="growth-field">目標値<input required type="number" min="1" max="10000" value={draft.target || ""} onChange={(event) => setDraft({ ...draft, target: event.target.valueAsNumber })} /></label>
          <button className="bijoux-button">{draft.id ? "目標を更新" : "目標を追加"}</button>
          {draft.id && <button type="button" className="text-link" onClick={() => setDraft(emptyGoal)}>編集をやめる</button>}
        </form>
      </section>
      <div className="growth-two">
        <section className="growth-section"><h2>最近の練習</h2>
          {growth.practice.length ? <ul className="growth-list">{growth.practice.slice(0, 3).map((item) =>
            <li key={item.id}>{item.movement} · {localDate(new Date(item.createdAt))}</li>)}</ul> : <p>練習記録はありません。</p>}
          <Link className="text-link" href="/growth/practice">練習履歴を見る</Link>
        </section>
        <section className="growth-section"><h2>最近の運動休憩</h2>
          {growth.sessions.length ? <ul className="growth-list">{growth.sessions.slice(0, 3).map((item) =>
            <li key={item.id}>{lessons[item.category].label} · {item.seconds / 60}分 · {localDate(new Date(item.completedAt))}</li>)}</ul> : <p>運動休憩の記録はありません。</p>}
          <Link className="text-link" href="/growth/pause">休憩・健康記録を見る</Link>
        </section>
      </div>
      <section className="growth-section">
        <h2>保存した論文</h2>
        {savedArticles.length ? <ul className="growth-list">{savedArticles.map((item) =>
          <li key={item.id}><Link href={"/science/" + item.id}>{item.title}</Link></li>)}</ul> : <p>表示できる保存済み論文はありません。</p>}
        <Link className="text-link" href="/science/bookmarks">保存した論文と閲覧履歴を見る</Link>
      </section>
      {growth.all.length > 0 && <button className="bijoux-button secondary" type="button" onClick={() => downloadCsv("bijoux-activities", [
        ["日付", "記録の種類", "内容", "運動時間（秒）", "読了"], ...growth.all.map((item) => [
          item.day, item.kind, item.title, item.seconds, item.kind === "science" ? (item.read ? "読了" : "閲覧") : "",
        ]),
      ])}>活動記録をCSV出力</button>}
    </>}
  </div>;
}

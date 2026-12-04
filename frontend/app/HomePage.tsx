"use client";

import Link from "next/link";
import { FormEvent, ReactNode, useEffect, useRef, useState } from "react";
import { fetchLogs, LessonLog } from "./lib/api";
import { localDate } from "./lib/localDate";
import { deviceGet, deviceSet, scopedKey, deviceEvent } from "./account/device";
import { ja } from "./i18n/ja";

type Purpose = keyof typeof ja.home.purposes;
const purposeKey = "bijoux-home-purpose-v1";
const purposeList = Object.entries(ja.home.purposes) as [Purpose, (typeof ja.home.purposes)[Purpose]][];

const dateFormat = new Intl.DateTimeFormat("ja-JP", {
  year: "numeric",
  month: "long",
  day: "numeric",
  weekday: "long",
});

export default function HomePage({ science }: { science: ReactNode }) {
  const [today, setToday] = useState<Date | null>(null);
  const [logs, setLogs] = useState<LessonLog[] | null>(null);
  const [logsFailed, setLogsFailed] = useState(false);
  const [logRequest, setLogRequest] = useState(0);
  const [goalKey, setGoalKey] = useState("");
  const [goal, setGoal] = useState("");
  const [goalMessage, setGoalMessage] = useState("");
  const [purpose, setPurpose] = useState<Purpose | "skip" | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [purposeError, setPurposeError] = useState(false);
  const guideButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let activeScope = "";
    let activeDate = "";
    const refresh = () => {
      const now = new Date();
      const day = localDate(now);
      if (day !== activeDate) {
        activeDate = day;
        setToday(now);
      }
      const monday = new Date(now);
      monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
      const key = `bijoux-weekly-goal:${localDate(monday)}`;
      const scope = scopedKey(key);
      if (scope === activeScope) return;
      activeScope = scope;
      setGoalKey(key);
      setGoal("");
      setGoalMessage("");
      try {
        setGoal(deviceGet(key) ?? "");
      } catch {
        setGoalMessage("この端末の目標を読み込めませんでした。");
      }
    };
    const start = window.setTimeout(() => {
      refresh();
      try {
        const saved = localStorage.getItem(purposeKey);
        if (saved === "skip" || purposeList.some(([key]) => key === saved)) setPurpose(saved as Purpose | "skip");
        else setSelecting(true);
      } catch { setSelecting(true); }
    }, 0);
    const clock = window.setInterval(refresh, 60_000);
    window.addEventListener(deviceEvent, refresh);
    return () => {
      window.clearTimeout(start);
      window.clearInterval(clock);
      window.removeEventListener(deviceEvent, refresh);
    };
  }, []);

  useEffect(() => {
    let active = true;
    let version = 0;
    let scope = "";
    const refresh = () => {
      const currentScope = scopedKey("");
      if (currentScope !== scope) {
        scope = currentScope;
        setLogs(null);
      }
      const request = ++version;
      return fetchLogs()
      .then((records) => {
        if (active && request === version) {
          setLogsFailed(false);
          setLogs([...records].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id));
        }
      })
      .catch(() => {
        if (active && request === version) setLogsFailed(true);
      });
    };
    const start = window.setTimeout(refresh, 0);
    const handleUpdate = () => { void refresh(); };
    window.addEventListener(deviceEvent, handleUpdate);
    return () => { active = false; window.clearTimeout(start); window.removeEventListener(deviceEvent, handleUpdate); };
  }, [logRequest]);

  function retryLogs() {
    setLogsFailed(false);
    setLogRequest((attempt) => attempt + 1);
  }

  function saveGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!goalKey) return;
    const value = goal.trim();
    try {
      if (value) deviceSet(goalKey, value);
      else window.localStorage.removeItem(scopedKey(goalKey));
      setGoal(value);
      setGoalMessage(value ? "この端末に保存しました。" : "目標を削除しました。");
    } catch {
      setGoalMessage("この端末に目標を保存できませんでした。");
    }
  }

  function selectPurpose(value: Purpose | "skip") {
    setPurpose(value);
    try {
      localStorage.setItem(purposeKey, value);
      setPurposeError(false);
    } catch { setPurposeError(true); }
    closeGuide();
  }

  function closeGuide() {
    setSelecting(false);
    guideButton.current?.focus();
  }

  const todayKey = today ? localDate(today) : "";
  const todayLogs = logs?.filter((log) => log.date === todayKey) ?? [];
  const recentLogs = logs?.filter((log) => log.date < todayKey).slice(0, 3) ?? [];
  const recordsStatus = logsFailed ? "日記を読み込めませんでした。" : "日記を読み込み中です。";
  const priority = purpose && purpose !== "skip" ? ja.home.purposes[purpose] : null;
  const shortcuts = [
    { href: "/compare", label: "動画比較" }, { href: "/learn", label: "パ辞書" },
    { href: "/quiz", label: "クイズ" }, { href: "/pause", label: "bijoux Pause" },
  ];
  if (purpose === "work") shortcuts.unshift(shortcuts.pop()!);
  if (purpose === "habit") shortcuts.unshift({ href: "/growth/calendar", label: "活動カレンダー" });
  const links = <nav className="home-links" aria-label="練習と復習">
    {shortcuts.map(({ href, label }) => <Link key={href} href={href}>{label}</Link>)}
  </nav>;
  const practiceFirst = !purpose || purpose === "skip" || purpose === "practice";
  const todayRecords = <div className="today-records" aria-live="polite">
    {logs === null ? (
      <>
        <p>{recordsStatus}</p>
        {logsFailed && <button type="button" className="text-link home-retry" onClick={retryLogs}>日記を再読み込み</button>}
      </>
    ) : todayLogs.length ? (
      <ul className="practice-list">
        {todayLogs.map(({ id, content }) => <li key={id}>{content}</li>)}
      </ul>
    ) : <p>今日の練習はまだ記録されていません。</p>}
  </div>;

  return (
    <div className="content-shell home">
      <section className="home-hero" aria-labelledby="today-heading">
        <div className="hero-copy">
          <time dateTime={todayKey || undefined} className="home-date">{today ? dateFormat.format(today) : "\u00A0"}</time>
          <h1 id="today-heading">{priority?.heading ?? "今日の練習"}</h1>
          {practiceFirst && todayRecords}
          <div className="hero-actions">
            {priority && <Link className="bijoux-button" href={priority.href}>{priority.action}</Link>}
            <Link className={priority ? "text-link" : "bijoux-button"} href="/logs#new-log">練習を記録する</Link>
            <Link className="text-link" href="/todo">練習課題を見る</Link>
          </div>
        </div>
        <div className="hero-image" aria-hidden="true" />
      </section>

      <div className="home-preferences">
        <button type="button" ref={guideButton} className="text-link" aria-expanded={selecting} aria-controls="home-guide"
          onClick={() => setSelecting(!selecting)}>{ja.home.change}</button>
        {purposeError && <p role="status">{ja.home.storageError}</p>}
        <section id="home-guide" hidden={!selecting} className="home-guide" aria-labelledby="guide-heading">
          <h2 id="guide-heading">{ja.home.guide}</h2>
          <div className="home-purpose-options">{purposeList.map(([key, item]) =>
            <button type="button" className="bijoux-button secondary" key={key} aria-pressed={purpose === key}
              onClick={() => selectPurpose(key)}>{item.label}</button>)}</div>
          <button type="button" className="text-link" onClick={() => selectPurpose("skip")}>{ja.home.skip}</button>
          {purpose && <button type="button" className="text-link" onClick={closeGuide}>{ja.home.cancel}</button>}
        </section>
      </div>
      {purpose === "science" && science}
      {purpose === "work" && links}
      <div className="home-columns">
        <section className="weekly-goal" aria-labelledby="goal-heading">
          <h2 id="goal-heading">今週の目標</h2>
          <form onSubmit={saveGoal}>
            <textarea
              aria-labelledby="goal-heading"
              placeholder="今週の練習で意識したいこと"
              rows={3}
              maxLength={300}
              value={goal}
              onChange={(event) => {
                setGoal(event.target.value);
                setGoalMessage("");
              }}
              disabled={!goalKey}
            />
            <div className="goal-actions">
              <button className="bijoux-button secondary" disabled={!goalKey}>目標を保存</button>
              <p role="status">{goalMessage || "この端末に保存されます。"}</p>
            </div>
          </form>
        </section>

        <section className="recent-logs" aria-labelledby="recent-heading">
          <div className="section-heading">
            <h2 id="recent-heading">最近のレッスン記録</h2>
            <Link className="text-link" href="/logs">日記を見る</Link>
          </div>
          {!practiceFirst && todayRecords}
          <div aria-live="polite">
            {logs === null ? <p>{recordsStatus}</p> : recentLogs.length ? (
              <ul className="record-list">
                {recentLogs.map(({ id, date, content }) => (
                  <li key={id}><time dateTime={date}>{date.replaceAll("-", ".")}</time><p>{content}</p></li>
                ))}
              </ul>
            ) : <p>過去のレッスン記録はまだありません。</p>}
          </div>
        </section>
      </div>

      {purpose !== "work" && links}
      {purpose !== "science" && science}
    </div>
  );
}

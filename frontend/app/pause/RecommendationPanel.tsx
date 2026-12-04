"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { deviceEvent } from "../account/device";
import { readLocal, updateLocal } from "../growth/growth-data";
import { RatingFields, type ChosenExercise, type RelatedArticle } from "./ExerciseMenu";
import { catalogForPoses, findExercise } from "./recommendation-catalog";
import type { Pose } from "./poses";
import { recommendationVersion } from "./recommendation-config";
import { emptyContext, emptyPersonalization, environmentLabels, experienceLabels, recommendationKey,
  type Personalization, type Preferences, type Recommendation } from "./recommendation-data";
import { rankRecommendations } from "./rank-recommendations";
import { lessons, type Category, type Session } from "./pause-data";

const toggle = <T,>(values: T[], value: T) => values.includes(value) ? values.filter((entry) => entry !== value) : [...values, value];
const categoryEntries = Object.entries(lessons) as [Category, (typeof lessons)[Category]][];

export default function RecommendationPanel({ sessions, articles, poses, running, onChoose, onSafetyChange, onInvalidate }: {
  sessions: Session[];
  articles: RelatedArticle[];
  poses: readonly Pose[];
  running: boolean;
  onChoose: (selection: ChosenExercise) => void;
  onSafetyChange: (stop: boolean) => void;
  onInvalidate: () => void;
}) {
  const [data, setData] = useState(emptyPersonalization);
  const [context, setContext] = useState(emptyContext);
  const [picked, setPicked] = useState<Recommendation | null>(null);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const refresh = () => {
      try {
        setData(readLocal(recommendationKey, emptyPersonalization));
        setError("");
      } catch { setError("推薦設定や履歴を読み込めませんでした。"); }
      setReady(true);
    };
    refresh();
    window.addEventListener(deviceEvent, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(deviceEvent, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  const { preferences, history } = data;
  const recommendationCatalog = catalogForPoses(poses);
  const activity = sessions.map((session) => ({
    exerciseId: session.exerciseId ?? session.poseId, category: session.category, satisfaction: session.satisfaction,
  }));
  const recent = [...history.slice(0, 4), ...activity.slice(0, 4)];
  const ranking = (exclude?: string | readonly string[]) => rankRecommendations({
    catalog: recommendationCatalog, preferences, context, history: activity, recent, exclude,
  });
  const ranked = ranking();
  const selected = picked ? ranked.find((item) => item.exercise.id === picked.exerciseId) : undefined;
  const current = selected ?? ranked[0];
  const card = current?.exercise;
  const related = articles.filter((article) => card && (card.articleIds.includes(article.id) || article.pause.includes(card.category)));
  const completions = new Map(sessions.filter((session) => session.recommendationId).map((session) => [session.recommendationId, session]));

  function write(update: (current: Personalization) => Personalization) {
    try { updateLocal(recommendationKey, emptyPersonalization, update); return true; }
    catch { setError("この端末に推薦を保存できませんでした。設定を確認してください。"); return false; }
  }

  function preference<K extends keyof Preferences>(key: K, value: Preferences[K]) {
    if (write((current) => ({ ...current, preferences: { ...current.preferences, [key]: value } }))) {
      setPicked(null);
      if (!running && key !== "likes" && key !== "favorites") onInvalidate();
    }
  }

  function record(item: NonNullable<typeof current>, createdAt: number, id: string, use = false) {
    if (running || context.stop) return;
    const reusable = picked && picked.exerciseId === item.exercise.id && !completions.has(picked.id);
    const entry: Recommendation = reusable ? picked : {
      id: "rec-" + id,
      exerciseId: item.exercise.id, category: item.exercise.category, createdAt,
      version: recommendationVersion, reasons: item.reasons,
    };
    if (!reusable && !write((current) => ({ ...current, history: [entry, ...current.history] }))) return;
    setPicked(entry);
    if (use) {
      onChoose({ exercise: item.exercise, id: entry.id, before: { fatigue: context.fatigue, focus: context.focus } });
      requestAnimationFrame(() => document.getElementById("pause-menu")?.scrollIntoView({ block: "start" }));
    }
  }

  return <section id="pause-recommendation" className="pause-surface pause-recommendation" aria-labelledby="recommendation-title">
    <h2 id="recommendation-title">今日のおすすめポーズ</h2>
    <p className="pause-meta">使える時間、作業環境、好みから選びます。疲労感などの入力は任意です。</p>
    {error && <p role="alert">{error}</p>}
    {!ready ? <p>推薦設定を読み込んでいます。</p> : <>
      <div className="pause-recommendation-grid">
        <fieldset className="pause-recommendation-fields">
          <legend>どこで、どのくらい</legend>
          <label>利用できる時間<select value={preferences.minutes} onChange={(event) => preference("minutes", Number(event.target.value))}>
            {[0, 1, 3, 5, 10].map((value) => <option key={value} value={value}>{value === 0 ? "時間が取れない" : value + "分以内"}</option>)}
          </select></label>
          <label>作業環境<select value={preferences.environment} onChange={(event) => preference("environment", event.target.value as Preferences["environment"])}>
            {Object.entries(environmentLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select></label>
          <label>運動経験<select value={preferences.experience} onChange={(event) => preference("experience", event.target.value as Preferences["experience"])}>
            {Object.entries(experienceLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select></label>
          <label>姿勢の希望<select value={preferences.posture} onChange={(event) => preference("posture", event.target.value as Preferences["posture"])}>
            <option value="any">どちらでも</option><option value="seated">座位</option><option value="standing">立位</option>
          </select></label>
        </fieldset>
        <fieldset className="pause-recommendation-fields">
          <legend>今の状態（任意）</legend>
          <RatingFields label="現在" values={context} update={(ratings) => { setContext({ ...context, ...ratings }); setPicked(null); }} />
          <label>気分<select value={context.mood} onChange={(event) => { setContext({ ...context, mood: event.target.value as typeof context.mood }); setPicked(null); }}>
            <option value="">未入力</option><option value="tense">緊張している</option><option value="low">気分転換したい</option><option value="settled">落ち着いている</option>
          </select></label>
          <label className="growth-field">続けて作業した時間（分）<input type="number" min={0} max={1440}
            value={context.workMinutes ?? ""} onChange={(event) => {
              const value = event.target.valueAsNumber;
              setContext({ ...context, workMinutes: Number.isFinite(value) && value >= 0 ? Math.min(1440, value) : null });
              setPicked(null);
            }} /></label>
          <label>時間帯<select value={context.period} onChange={(event) => { setContext({ ...context, period: event.target.value as typeof context.period }); setPicked(null); }}>
            <option value="">未入力</option><option value="morning">朝</option><option value="day">日中</option><option value="evening">夕方・夜</option>
          </select></label>
        </fieldset>
      </div>
      <label className="pause-check">
        <input type="checkbox" checked={context.stop} onChange={(event) => {
          setContext({ ...context, stop: event.target.checked }); setPicked(null); onSafetyChange(event.target.checked);
        }} />今、痛みやめまいがある
      </label>
      <details className="pause-preferences">
        <summary>好み・避けたい運動</summary>
        <fieldset><legend>好きな種類</legend><div className="pause-days">
          {categoryEntries.map(([key, entry]) => <label key={key}><input type="checkbox" checked={preferences.likes.includes(key)}
            onChange={() => preference("likes", toggle(preferences.likes, key))} />{entry.label}</label>)}
        </div></fieldset>
        <fieldset><legend>避けたい種類</legend><div className="pause-days">
          {categoryEntries.map(([key, entry]) => <label key={key}><input type="checkbox" checked={preferences.avoidCategories.includes(key)}
            onChange={() => preference("avoidCategories", toggle(preferences.avoidCategories, key))} />{entry.label}を除外</label>)}
        </div></fieldset>
        <details><summary>個別の運動を除外</summary><div className="pause-days">
          {recommendationCatalog.map((exercise) => <label key={exercise.id}><input type="checkbox" checked={preferences.avoid.includes(exercise.id)}
            onChange={() => preference("avoid", toggle(preferences.avoid, exercise.id))} />{exercise.name}</label>)}
        </div></details>
        <p className="pause-meta">お気に入り</p>
        {preferences.favorites.length ? <ul className="growth-list">{preferences.favorites.map((id) => <li key={id}>
          {findExercise(id)?.name ?? id} <button type="button" className="text-link" onClick={() => preference("favorites", toggle(preferences.favorites, id))}>お気に入りから外す</button>
        </li>)}</ul> : <p>この端末のお気に入りはありません。</p>}
      </details>
      {context.stop ? <p className="pause-safety" role="status">痛みやめまいがある間は運動を中止し、無理をせず休んでください。</p> :
        current ? <article className="pause-recommendation-card">
          <h3>{current.exercise.name}</h3>
          <ul>{(selected && picked ? picked.reasons : current.reasons).map((reason) => <li key={reason}>{reason}</li>)}</ul>
          <div className="pause-actions">
            {/* eslint-disable-next-line react-hooks/purity -- This timestamp is read inside a click handler. */}
            <button type="button" className="bijoux-button" disabled={running} onClick={() => record(current, Date.now(), crypto.randomUUID(), true)}>この運動をセット</button>
            <button type="button" className="bijoux-button secondary" disabled={running || ranked.length < 2} onClick={() => {
              const recentIds = history.slice(0, 3).map(({ exerciseId }) => exerciseId);
              const next = ranking([current.exercise.id, ...recentIds])[0] ?? ranking(current.exercise.id)[0];
              // eslint-disable-next-line react-hooks/purity -- This timestamp is read inside a click handler.
              if (next) record(next, Date.now(), crypto.randomUUID());
            }}>別の運動をすすめる</button>
            <button type="button" className="text-link" aria-pressed={preferences.favorites.includes(current.exercise.id)}
              onClick={() => preference("favorites", toggle(preferences.favorites, current.exercise.id))}>
              {preferences.favorites.includes(current.exercise.id) ? "お気に入りから外す" : "お気に入りに追加"}
            </button>
          </div>
          {running && <p className="pause-meta">運動を終えると、次のメニューをセットできます。</p>}
          {related.length > 0 && <p className="pause-meta">Scienceの関連記事 {related.slice(0, 2).map((article) =>
            <Link key={article.id} href={"/science/" + article.id} className="text-link">{article.title}</Link>)}</p>}
        </article> : <p role="status">条件に合う運動がありません。時間や作業環境、姿勢の希望を確認できます。</p>}
      <details className="pause-preferences">
        <summary>推薦履歴</summary>
        {history.length ? <ul className="growth-list">{history.map((entry) => {
          const done = completions.get(entry.id);
          return <li key={entry.id}>
            <strong>{findExercise(entry.exerciseId)?.name ?? lessons[entry.category].label}</strong>
            <p><time dateTime={new Date(entry.createdAt).toISOString()}>{new Date(entry.createdAt).toLocaleString("ja-JP")}</time> · {done ? "実施済み" : "実施記録なし"}
              {done?.satisfaction != null && " · 満足度 " + done.satisfaction + "/5"}</p>
            <p className="pause-meta">{entry.reasons.join(" / ")} · {entry.version}</p>
          </li>;
        })}</ul> : <p>運動を選ぶか、別の運動を推薦すると履歴が残ります。</p>}
        <Link href="/growth/pause" className="text-link">休憩と自己評価の記録を開く</Link>
      </details>
    </>}
  </section>;
}

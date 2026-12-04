"use client";

import Link from "next/link";
import { useState } from "react";
import PageHeader from "../../components/PageHeader";
import { localDate } from "../../lib/localDate";
import { RatingFields } from "../../pause/ExerciseMenu";
import PauseHistory from "../../pause/PauseHistory";
import { findExercise } from "../../pause/recommendation-catalog";
import { lessons, type Ratings, type Session } from "../../pause/pause-data";
import { GrowthNav } from "../GrowthDashboard";
import { downloadCsv } from "../growth-data";
import { useGrowth } from "../useGrowth";

const missing: Ratings = { fatigue: null, focus: null };
const dimensions = { fatigue: "疲労感", focus: "集中力" } as const;

export default function Page() {
  const growth = useGrowth();
  const [edit, setEdit] = useState<Session | null>(null);
  const [metric, setMetric] = useState<keyof Ratings>("fatigue");
  const [saveError, setSaveError] = useState(false);
  const completed = growth.notices.filter((notice) => notice.completed).length;
  const graph = growth.sessions.slice(0, 10).reverse();

  return <div className="content-shell growth-page">
    <PageHeader title="運動休憩・健康記録" description="休憩の実施状況と、運動前後の自己評価を振り返る。" />
    <GrowthNav />
    <Link className="bijoux-button" href="/pause">休憩を始める</Link>
    {(growth.error || saveError) && <p role="alert">休憩記録を読み込み、または保存できませんでした。</p>}
    {growth.ready && <>
      <div className="growth-two">
        <section className="growth-section">
          <h2>通知に対する実施率</h2>
          <p className="growth-big">{growth.notices.length ? Math.round(completed / growth.notices.length * 100) + "%" : "記録なし"}</p>
          <p className="science-kicker">サイト内に表示された通知のうち、休憩の完了を保存した割合です。{growth.notices.length > 0 && " " + completed + " / " + growth.notices.length + " 回。"}</p>
        </section>
        <section className="growth-section">
          <h2>種類別の実施回数</h2>
          {growth.sessions.length ? <dl className="growth-list">
            {Object.entries(lessons).map(([id, lesson]) => <div key={id}>
              <dt>{lesson.label}</dt><dd>{growth.sessions.filter((item) => item.category === id).length} 回</dd>
            </div>)}
          </dl> : <p>運動休憩の記録はありません。</p>}
        </section>
      </div>
      <PauseHistory sessions={growth.sessions} />
      <section className="growth-section">
        <h2>自己評価の変化</h2>
        <label className="growth-field">項目<select value={metric} onChange={(event) => setMetric(event.target.value as keyof Ratings)}>
          <option value="fatigue">疲労感</option><option value="focus">集中力</option>
        </select></label>
        <p className="science-kicker">直近10件の自己評価（0〜10）。旧形式の5段階評価は履歴で確認できます。</p>
        {graph.length ? <ul className="growth-list">{graph.map((item) => {
          const before = item.ratingScale === 10 ? item.before[metric] : null;
          const after = item.ratingScale === 10 ? item.after[metric] : null;
          return <li key={item.id}>
            <time>{localDate(new Date(item.completedAt))}</time>
            {([["前", before], ["後", after]] as const).map(([label, score]) => <div key={label} className="growth-bar">
              <span>{label}</span><span aria-hidden="true"><span style={{ width: (score ?? 0) * 10 + "%" }} /></span><span>{score ?? "未測定"}</span>
            </div>)}
            <p>{before !== null && after !== null ? dimensions[metric] + "の差 " + (after - before) : "前後差は未測定"}</p>
          </li>;
        })}</ul> : <p>自己評価の記録はありません。</p>}
      </section>
      <section className="growth-section">
        <h2>休憩記録の管理</h2>
        {growth.sessions.length > 0 && <button type="button" className="bijoux-button secondary" onClick={() => downloadCsv("bijoux-pause", [
          ["日時", "種類", "秒", "評価の上限", "前の疲労感", "後の疲労感", "前の集中力", "後の集中力", "気分", "推薦ID", "満足度（1〜5）"],
          ...growth.sessions.map((item) => [new Date(item.completedAt).toISOString(), lessons[item.category].label, item.seconds, item.ratingScale ?? 5,
            item.before.fatigue, item.after.fatigue, item.before.focus, item.after.focus, item.mood, item.recommendationId, item.satisfaction]),
        ])}>休憩記録をCSV出力</button>}
        {growth.sessions.length ? <ul className="growth-list">{growth.sessions.map((item) => <li key={item.id}>
          <strong>{(item.exerciseId && findExercise(item.exerciseId)?.name) || lessons[item.category].label} · {localDate(new Date(item.completedAt))}</strong>
          <p>気分 {item.mood || "未記入"}</p>
          {item.recommendationId && <p>推薦から実施 · 満足度 {item.satisfaction ?? "未評価"}</p>}
          <div className="growth-actions">
            <button className="text-link" type="button" onClick={() => setEdit(item)}>編集</button>
            <button className="text-link" type="button" onClick={() => {
              if (!window.confirm("この休憩記録を削除しますか？")) return;
              setSaveError(!growth.changePause((state) => ({
                ...state, sessions: state.sessions.filter(({ id }) => id !== item.id),
                notices: state.notices?.map((notice) => notice.at === item.noticeAt ? { ...notice, completed: false } : notice),
              })));
              if (edit?.id === item.id) setEdit(null);
            }}>削除</button>
          </div>
          {edit?.id === item.id && <form className="growth-edit" onSubmit={(event) => {
            event.preventDefault();
            const ok = growth.changePause((state) => ({ ...state, sessions: state.sessions.map((current) => current.id === edit.id ? edit : current) }));
            setSaveError(!ok);
            if (ok) setEdit(null);
          }}>
            {edit.ratingScale === 10 ? <>
              <RatingFields label="運動前" values={edit.before} update={(before) => setEdit({ ...edit, before })} />
              <RatingFields label="運動後" values={edit.after} update={(after) => setEdit({ ...edit, after })} />
            </> : <div>
              <p>この記録は5段階で保存されています。</p>
              <button type="button" className="text-link" onClick={() => setEdit({ ...edit, ratingScale: 10, before: missing, after: missing })}>0〜10で入力し直す</button>
            </div>}
            <label className="growth-field">気分<input maxLength={120} value={edit.mood ?? ""} onChange={(event) => setEdit({ ...edit, mood: event.target.value })} /></label>
            <div className="growth-actions"><button className="bijoux-button">変更を保存</button>
              <button className="text-link" type="button" onClick={() => setEdit(null)}>キャンセル</button></div>
          </form>}
        </li>)}</ul> : <p>編集できる記録はありません。</p>}
      </section>
    </>}
  </div>;
}

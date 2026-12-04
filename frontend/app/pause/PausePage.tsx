"use client";

import { useState } from "react";
import { usePause } from "./PauseProvider";
import ExerciseMenu, { type ChosenExercise, type RelatedArticle } from "./ExerciseMenu";
import PauseHistory from "./PauseHistory";
import ReminderSettings from "./ReminderSettings";
import type { Category } from "./pause-data";
import RecommendationPanel from "./RecommendationPanel";
import CloudNotifications from "../notifications/CloudNotifications";
import type { Pose } from "./poses";

export default function PausePage({ category, articles, notice, poses }: { category: Category; articles: RelatedArticle[]; notice?: string; poses: readonly Pose[] }) {
  const { state, ready, storageError } = usePause();
  const [saved, setSaved] = useState(false);
  const [picked, setPicked] = useState<ChosenExercise>();
  const [choice, setChoice] = useState(0);
  const [running, setRunning] = useState(false);
  const [safetyStop, setSafetyStop] = useState(false);

  return (
    <div className="content-shell pause-page">
      <header className="pause-hero">
        <div>
          <h1>bijoux <em>Pause</em></h1>
          <p>作業の合間に、1分・3分・5分の運動と呼吸休憩。</p>
          <a className="bijoux-button" href="#pause-menu">運動メニューを選ぶ</a>
          <a className="text-link pause-recommendation-link" href="#pause-recommendation">今日のおすすめを見る</a>
        </div>
        <div className="hero-image" aria-hidden="true" />
      </header>
      {storageError && <p className="pause-error" role="alert">このブラウザーの保存領域を利用できません。保存設定をご確認ください。</p>}
      {notice && <CloudNotifications compact notice={notice} />}
      {ready && <RecommendationPanel sessions={state.sessions} articles={articles} poses={poses} running={running}
        onChoose={(selection) => { setPicked(selection); setChoice((value) => value + 1); }} onSafetyChange={setSafetyStop}
        onInvalidate={() => {
          if (picked) { setPicked(undefined); setChoice((value) => value + 1); }
        }} />}
      <div className="pause-workspace">
        <ExerciseMenu key={category + ":" + choice} initialCategory={category} chosen={picked} safetyStop={safetyStop}
          articles={articles} poses={poses} onSave={() => setSaved(true)} onStart={() => { setSaved(false); setRunning(true); }}
          onEnd={() => setRunning(false)} />
        <ReminderSettings />
      </div>
      <p className="pause-save-status" role="status">{saved && "運動をこのブラウザーに記録しました。"}</p>
      {ready && <PauseHistory sessions={state.sessions} />}
      <p className="pause-meta">設定、運動履歴、自己評価はこのブラウザーに保存されます。</p>
    </div>
  );
}

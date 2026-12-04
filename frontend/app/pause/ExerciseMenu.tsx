"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Category, clock, durations, lessons, lessonSteps, Ratings, schedule } from "./pause-data";
import { usePause } from "./PauseProvider";
import { recommendPose, type Pose } from "./poses";
import { activity } from "../operations/Activity";
import { type Exercise } from "./recommendation-catalog";

const emptyRatings: Ratings = { fatigue: null, focus: null };
const references: Record<Category, { label: string; href: string }> = {
  yoga: { label: "座位のひねりの参考写真（NHS）", href: "https://www.nhs.uk/live-well/exercise/sitting-exercises/#upper-body-twist" },
  ballet: { label: "足首を動かす参考写真（NHS）", href: "https://www.nhs.uk/live-well/exercise/sitting-exercises/#ankle-stretch" },
  stretch: { label: "胸のストレッチの参考動画（NHS）", href: "https://www.nhs.uk/live-well/exercise/strength-and-flex-exercise-plan-how-to-videos/" },
  breath: { label: "座って行う呼吸の参考手順（NHS）", href: "https://www.nhs.uk/mental-health/self-help/guides-tools-and-activities/breathing-exercises-for-stress/" },
  walk: { label: "歩行時の参考情報（NHS）", href: "https://www.nhs.uk/live-well/exercise/walking-for-health/" },
};
type Run = { id: string; end: number; category: Category; seconds: number; poseId?: string; before: Ratings; noticeAt?: number;
  recommendationId?: string; exerciseId?: string; steps: Exercise["steps"]; caution?: string };
export type RelatedArticle = { id: string; title: string; pause: Category[] };
export type ChosenExercise = { exercise: Exercise; id: string; before: Ratings };

export function RatingFields({ label, values, update }: { label: string; values: Ratings; update: (value: Ratings) => void }) {
  return (
    <fieldset className="pause-ratings">
      <legend>{label}の自己評価（任意）</legend>
      <div className="pause-pair">
        {(["fatigue", "focus"] as const).map((key) => (
          <label key={key}>
            {key === "fatigue" ? "疲労感" : "集中力"}
            <select value={values[key] ?? ""} onChange={(event) => update({
              ...values, [key]: event.target.value ? Number(event.target.value) : null,
            })}>
              <option value="">未記入</option>
              {Array.from({ length: 11 }, (_, value) => <option key={value} value={value}>
                {value === 0 ? (key === "fatigue" ? "0 · 疲労感なし" : "0 · 集中しづらい") :
                  value === 10 ? (key === "fatigue" ? "10 · 非常に強い" : "10 · よく集中できる") : value}
              </option>)}
            </select>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export default function ExerciseMenu({ initialCategory, chosen, safetyStop, articles, poses, onSave, onStart, onEnd }: {
  initialCategory: Category;
  chosen?: ChosenExercise;
  safetyStop: boolean;
  articles: RelatedArticle[];
  poses: readonly Pose[];
  onSave: () => void;
  onStart: () => void;
  onEnd: () => void;
}) {
  const { state, ready, commit } = usePause();
  const [category, setCategory] = useState<Category>(chosen?.exercise.category ?? initialCategory);
  const [seatedOnly, setSeatedOnly] = useState(false);
  const [poseId, setPoseId] = useState("");
  const [minutes, setMinutes] = useState<(typeof durations)[number]>(1);
  const [before, setBefore] = useState(chosen?.before ?? emptyRatings);
  const [after, setAfter] = useState(emptyRatings);
  const [mood, setMood] = useState("");
  const [satisfaction, setSatisfaction] = useState<number | null>(null);
  const [selection, setSelection] = useState(chosen);
  const [run, setRun] = useState<Run | null>(null);
  const [now, setNow] = useState(0);
  const [error, setError] = useState("");
  const available = poses.filter((pose) => pose.category === category && (!seatedOnly || pose.seated));
  const pose = poses.find(({ id }) => id === (selection?.exercise.poseId ?? poseId));
  const lesson = lessons[category];
  const seconds = selection?.exercise.seconds ?? pose?.seconds ?? minutes * 60;
  const steps = selection?.exercise.steps ?? (pose ? [{ title: pose.name, instruction: pose.instructions, seconds }] : lessonSteps(category, minutes));
  const matches = articles.filter((article) => article.pause.includes(category) ||
    selection?.exercise.articleIds.includes(article.id) || pose?.articleIds.includes(article.id));
  const related = matches.length ? matches : articles.filter(({ id }) => id === "36044424");
  const remaining = run ? Math.max(0, Math.ceil((run.end - now) / 1000)) : 0;
  const done = run !== null && remaining === 0;
  let sectionEnd = 0;
  const currentStep = run && !done ? run.steps.find((step) => {
    sectionEnd += step.seconds;
    return run.seconds - remaining < sectionEnd;
  }) : null;

  useEffect(() => {
    if (!run || done) return;
    const tick = () => setNow(Date.now());
    tick();
    const timer = window.setInterval(tick, 250);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [run, done]);

  function start(startTime: number, id: string) {
    if (safetyStop) return;
    setAfter(emptyRatings);
    setSatisfaction(null);
    setError("");
    setNow(startTime);
    setRun({ id, end: startTime + seconds * 1000,
      category, seconds, poseId: pose?.id, before, noticeAt: state.reminder?.status === "due" ? state.reminder.at : undefined,
      recommendationId: selection?.id, exerciseId: selection?.exercise.id, steps, caution: selection?.exercise.caution ?? pose?.caution });
    commit((state) => state.reminder?.status === "due" ? { ...state, reminder: schedule(state.settings, startTime) } : state);
    onStart();
  }

  function reset() {
    setRun(null);
    setBefore(emptyRatings);
    setAfter(emptyRatings);
    setMood("");
    setSatisfaction(null);
    setError("");
    onEnd();
  }

  function save() {
    if (!run || !done) return;
    const saved = commit((state) => {
      if (state.sessions.some(({ id }) => id === run.id)) return state;
      return {
        ...state,
        notices: state.notices?.map((notice) => notice.at === run.noticeAt ? { ...notice, completed: true } : notice),
        sessions: [{
          id: run.id,
          completedAt: run.end,
          category: run.category,
          seconds: run.seconds,
          poseId: run.poseId,
          before: run.before,
          after,
          mood: mood.trim() || undefined,
          ratingScale: 10 as const,
          noticeAt: run.noticeAt,
          recommendationId: run.recommendationId,
          exerciseId: run.exerciseId,
          satisfaction,
        }, ...state.sessions].sort((a, b) => b.completedAt - a.completedAt),
      };
    });
    if (!saved) {
      setError("運動を記録できませんでした。入力を保持しています。");
      return;
    }
    void activity("pause_completed", run.id).catch(() => undefined);
    if (run.noticeAt !== undefined) void activity("pause_notice_completed", String(run.noticeAt)).catch(() => undefined);
    reset();
    setSelection(undefined);
    onSave();
  }

  return (
    <section id="pause-menu" className="pause-surface" aria-labelledby="pause-menu-heading">
      <h2 id="pause-menu-heading">運動メニュー</h2>
      <p className="pause-safety">座る場合は車輪のない安定した椅子を使ってください。痛み、めまい、気分の悪さを感じたら中止してください。</p>
      {!run && (
        <>
          {selection ? <p className="pause-controls"><button type="button" className="text-link" onClick={() => setSelection(undefined)}>メニューを自分で選ぶ</button></p> :
          <div className="pause-pair pause-controls">
            <label>種類<select value={category} onChange={(event) => {
              setCategory(event.target.value as Category);
              setPoseId("");
            }}>
              {Object.entries(lessons).map(([key, value]) => <option key={key} value={key}>{value.label}</option>)}
            </select></label>
            {!pose && <label>時間<select value={minutes} onChange={(event) => setMinutes(Number(event.target.value) as typeof minutes)}>
              {durations.map((value) => <option key={value} value={value}>{value} 分</option>)}
            </select></label>}
          </div>}
          {!selection && available.length > 0 && <div className="pause-pose-picker">
            <label className="pause-check"><input type="checkbox" checked={seatedOnly} onChange={(event) => {
              const checked = event.target.checked;
              setSeatedOnly(checked);
              if (checked && pose && !pose.seated) setPoseId("");
            }} />座ったままできるポーズのみ</label>
            <label>ポーズ<select value={poseId} onChange={(event) => setPoseId(event.target.value)}>
              <option value="">いつものメニュー</option>
              {available.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select></label>
            <button type="button" className="bijoux-button secondary" onClick={() => {
              const recommendation = recommendPose(available, poseId);
              if (recommendation) setPoseId(recommendation.id);
            }} disabled={!available.length}>ポーズをランダムに選ぶ</button>
            {!available.length && <p className="pause-meta">この条件に合うポーズはありません。カテゴリーまたは座位の条件を変更してください。</p>}
          </div>}
          <h3>{selection?.exercise.name ?? pose?.name ?? lesson.title}</h3>
          {pose && <p className="pause-meta">{pose.difficulty} ／ {pose.seated ? "座位" : "立位・床のメニュー"} ／ {pose.seconds} 秒。途中で休みながら行えます。</p>}
          <ol className="pause-steps">
            {steps.map((step) => <li key={step.title}><strong>{step.title} · {step.seconds} 秒</strong><p>{step.instruction}</p></li>)}
          </ol>
          {(selection?.exercise.caution || pose?.caution) && <p className="pause-meta">{selection?.exercise.caution ?? pose?.caution}</p>}
          {pose?.image && <figure>
            <Image className="pause-pose-image" src={pose.image.src} alt={pose.image.alt} width={480} height={320} unoptimized />
            <figcaption><a className="text-link" href={pose.image.source}>画像の出典</a></figcaption>
          </figure>}
          {pose?.video && <video className="pause-pose-image" src={pose.video} aria-label={pose.name} preload="none" controls />}
          {(!pose || pose.referenceUrl) && <p className="pause-reference"><a className="text-link" href={pose?.referenceUrl ?? references[category].href} target="_blank" rel="noreferrer">{pose ? "動作の参考（NHS）" : references[category].label}</a></p>}
          <RatingFields label="運動前" values={before} update={setBefore} />
          {/* eslint-disable-next-line react-hooks/purity -- This timestamp is read inside a click handler. */}
          <button type="button" className="bijoux-button" onClick={() => start(Date.now(), globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2))}
            disabled={!ready || safetyStop}>運動を始める</button>
          <p className="pause-meta">動ける範囲から始め、痛みやめまい、気分の悪さがあれば中止してください。椅子を使う場合は、安定した椅子を選んでください。</p>
          {safetyStop && <p className="pause-safety">痛みやめまいがある間は、運動を始めず休んでください。</p>}
          {related.length > 0 && <div className="pause-related">
            <h3>Science &amp; Wellnessの関連記事</h3>
            <p className="pause-meta">休憩や運動を扱う研究です。各ポーズとの直接の研究対応は、確認できた場合に掲載します。</p>
            <ul>{related.map(({ id, title }) => <li key={id}><Link className="text-link" href={"/science/" + id}>{title}</Link></li>)}</ul>
          </div>}
        </>
      )}
      {run && !done && currentStep && (
        <div className="pause-running">
          <p className="pause-clock" role="timer" aria-label="残り時間">{clock(remaining)}</p>
          <div role="status">
            <h3>{currentStep.title}</h3>
            <p>{currentStep.instruction}</p>
          </div>
          {run.caution && <p className="pause-meta">{run.caution}</p>}
          <button type="button" className="bijoux-button secondary" onClick={reset}>中止する</button>
        </div>
      )}
      {done && (
        <div className="pause-running">
          <p role="status">タイマーが終了しました。運動を終えたら記録できます。</p>
          <RatingFields label="運動後" values={after} update={setAfter} />
          <label className="growth-field">気分（任意）<input value={mood} maxLength={120} onChange={(event) => setMood(event.target.value)} /></label>
          <label className="growth-field">運動の満足度（任意）<select value={satisfaction ?? ""} onChange={(event) =>
            setSatisfaction(event.target.value ? Number(event.target.value) : null)}>
            <option value="">未評価</option><option value="1">1 · 満足していない</option>
            <option value="2">2</option><option value="3">3</option><option value="4">4</option><option value="5">5 · とても満足</option>
          </select></label>
          <div className="pause-actions">
            <button type="button" className="bijoux-button" onClick={save}>運動を記録する</button>
            <button type="button" className="bijoux-button secondary" onClick={reset}>記録せずに閉じる</button>
          </div>
          {error && <p role="alert">{error}</p>}
        </div>
      )}
    </section>
  );
}

import Link from "next/link";
import { forbidden } from "next/navigation";
import PageHeader from "../components/PageHeader";
import { publicPoses } from "../operations/catalog";
import { adminAccount, scienceAdmin } from "../operations/server";
import Editor from "./Editor";
import PoseEditor from "./PoseEditor";

export type Operations = {
  registered: number; daily: number; weekly: number; monthly: number;
  retentionBase: number; retained: number; features: Record<string, number>; satisfaction: number | null;
  feedback: { id: string; kind: string; created_at: string; answers: Record<string, unknown>; message: string }[];
};
type Review = {
  paper: { id: string; paperTitle: string; doi: string | null };
  draft: object | null; article: object | null; retrievedAt: string;
};
const featureNames: Record<string, string> = {
  practice: "Practice", pause: "Pause", science: "Science", growth: "Growth",
  journal: "レッスン日記", dictionary: "パ辞書", quiz: "クイズ",
  pause_completed: "休憩実施", pause_notice: "サイト内通知", pause_notice_completed: "サイト内通知から実施",
};
const blankArticle = {
  title: "", summary: "", category: "research", background: "", purpose: "", methods: "",
  participants: "", results: "", numbers: [], limitations: "", application: "", pause: [], peerReview: "unverified",
};

function rate(value: number, base: number) {
  return base ? (value / base * 100).toFixed(1) + "%" : "集計対象なし";
}

export default async function Admin({ searchParams }: { searchParams: Promise<{ pmid?: string }> }) {
  const admin = await adminAccount();
  if (!admin) forbidden();
  const { pmid } = await searchParams;
  const path = typeof pmid === "string" && /^\d{1,12}$/.test(pmid) ? "/" + pmid : "";
  const [aggregate, response, poses] = await Promise.all([
    admin.client.rpc("bijoux_operations"), scienceAdmin(path), publicPoses(),
  ]);
  const data = !aggregate.error ? aggregate.data as Operations | null : null;
  const science = response?.ok ? await response.json() as Review | Review[] : null;
  const reviews = Array.isArray(science) ? science : science ? [science] : [];

  return <div className="content-shell account-page">
    <PageHeader title="運営管理" description="利用状況、論文、運動メニューを管理する。" />
    <nav className="pause-actions"><a href="#usage">利用状況</a><a href="#feedback">フィードバック</a><a href="#papers">Science</a><a href="#poses">Pause</a></nav>
    <section className="account-section" id="usage">
      <h2>利用状況</h2>
      {data ? <>
        <p>集計は日本時間。アクティブ・継続・機能別の集計は、利用状況の共有に同意したアカウントが対象です。</p>
        <dl className="growth-list">{Object.entries({
          "登録ユーザー": data.registered, "本日のアクティブ": data.daily, "直近7日間のアクティブ": data.weekly,
          "直近30日間のアクティブ": data.monthly, "週次継続率": rate(data.retained, data.retentionBase),
          "サイト内通知に対する実施率（30日）": rate(data.features.pause_notice_completed ?? 0, data.features.pause_notice ?? 0),
          "サイト全体の満足度": data.satisfaction === null ? "回答なし" : Number(data.satisfaction).toFixed(2) + " / 5",
        }).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        <h3>機能の利用・休憩実施（30日）</h3>
        <dl className="growth-list">{Object.entries(featureNames).map(([key, label]) => <div key={key}>
          <dt>{label}</dt><dd>{data.features[key] ?? 0}</dd>
        </div>)}</dl>
        <a className="text-link" href="/admin/export?kind=usage">利用集計のCSVを出力</a>
      </> : <p>集計データを取得できません。</p>}
    </section>
    <section className="account-section" id="feedback">
      <h2>フィードバック</h2>
      {data && <a className="text-link" href="/admin/export?kind=feedback">フィードバックのCSVを出力</a>}
      {[["feedback", "感想・改善要望"], ["bug", "不具合報告"]].map(([kind, label]) => <div key={kind}>
        <h3>{label}</h3>
        {data?.feedback.some((row) => row.kind === kind) ? <ul className="growth-list">{data.feedback.filter((row) => row.kind === kind).map((row) => <li key={row.id}>
          <time dateTime={row.created_at}>{row.created_at.slice(0, 10)}</time>
          <p>{row.message || "コメントなし"}</p>
          <p>{Object.entries(row.answers).map(([key, value]) => key + " " + String(value)).join(" · ")}</p>
        </li>)}</ul> : <p>{data ? "回答なし" : "取得できません。"}</p>}
      </div>)}
    </section>
    <section className="account-section" id="papers">
      <h2>Science編集</h2>
      <form className="growth-list"><label className="growth-field">PMIDで開く<input name="pmid" pattern="[0-9]{1,12}" /></label>
        <button className="bijoux-button secondary">検索</button></form>
      {path && <Link className="text-link" href="/admin#papers">新着一覧へ</Link>}
      {!science && <p>{response?.status === 404 ? "該当する論文候補がありません。" : "Science編集サービスに接続できません。"}</p>}
      {science && !reviews.length && <p>新着候補はありません。</p>}
      {reviews.map(({ paper, draft, article, retrievedAt }) => <details key={paper.id} open={Boolean(path)}>
        <summary>{paper.paperTitle} · {article ? "公開済み" : draft ? "下書き" : "新着"}</summary>
        <p>取得日 <time dateTime={retrievedAt}>{retrievedAt.slice(0, 10)}</time></p>
        <p><a className="text-link" href={"https://pubmed.ncbi.nlm.nih.gov/" + paper.id + "/"}>PubMed</a>
          {paper.doi && <> · <a className="text-link" href={"https://doi.org/" + paper.doi}>原著 DOI</a></>}</p>
        <Editor id={paper.id} content={{ ...blankArticle, ...(article ?? {}), ...(draft ?? {}) }} />
      </details>)}
    </section>
    <section className="account-section" id="poses">
      <h2>Pauseの運動メニュー</h2>
      <p>公開利用が許可された写真・動画を指定してください。</p>
      <details><summary>ポーズを新規登録</summary><PoseEditor /></details>
      {poses.map((pose) => <details key={pose.id}><summary>{pose.name}</summary><PoseEditor pose={pose} /></details>)}
    </section>
  </div>;
}

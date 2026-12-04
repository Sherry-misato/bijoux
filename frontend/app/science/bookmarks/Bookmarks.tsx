"use client";

import Link from "next/link";
import { useState } from "react";
import PageHeader from "../../components/PageHeader";
import { useGrowth } from "../../growth/useGrowth";
import { downloadCsv } from "../../growth/growth-data";
import { lessons } from "../../pause/pause-data";
import { categories, type Article } from "../articles";
import { useFavorites } from "../favorites";

export default function Bookmarks({ articles }: { articles: Article[] }) {
  const { ids, error, toggle } = useFavorites();
  const growth = useGrowth();
  const [category, setCategory] = useState("");
  const bookmarks = articles.filter((item) => ids.includes(item.id));
  const visible = bookmarks.filter((item) => !category || item.category === category);
  const names = new Map(articles.map((item) => [item.id, item.title]));
  return <div className="content-shell science-page">
    <Link href="/science" className="section-link">Science &amp; Wellness</Link>
    <PageHeader title="保存した論文" description="お気に入りと、この端末での閲覧履歴。" />
    <div className="growth-actions">
      <label className="growth-field">カテゴリー<select value={category} onChange={(event) => setCategory(event.target.value)}>
        <option value="">すべて</option>
        {Object.entries(categories).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
      </select></label>
      <button type="button" className="bijoux-button secondary" onClick={() => downloadCsv("bijoux-science", [
        ["PMID", "タイトル", "カテゴリー", "原著URL"],
        ...bookmarks.map((item) => [item.id, item.title, categories[item.category], item.originalUrl]),
      ])}>保存した論文をCSV出力</button>
    </div>
    {(error || growth.error) && <p role="alert">ブラウザーの保存領域を利用できません。</p>}
    {!growth.ready ? <p>読み込み中です。</p> : !visible.length ? <p>この条件で保存した論文はありません。</p>
      : <ul className="growth-list">{visible.map((item) => <li key={item.id}>
        <p className="science-kicker">{categories[item.category]}</p>
        <h2><Link href={"/science/" + item.id}>{item.title}</Link></h2>
        <div className="growth-actions">
          {item.originalUrl && <a className="text-link" href={item.originalUrl}>原著論文</a>}
          {item.pause.map((menu) => <Link key={menu} className="text-link" href={"/pause?menu=" + menu + "#pause-menu"}>{lessons[menu].title}</Link>)}
          <button type="button" className="text-link" onClick={() => toggle(item.id)}>お気に入りから外す</button>
        </div>
      </li>)}</ul>}
    <section className="growth-section">
      <h2>閲覧履歴</h2>
      {growth.ready && (growth.data.visits.length ? <ul className="growth-list">
        {growth.data.visits.map((visit) => <li key={visit.id + visit.day}>
          <time dateTime={visit.day}>{visit.day}</time> · {names.has(visit.id) ? <Link href={"/science/" + visit.id}>{names.get(visit.id)}</Link> : "PMID " + visit.id}
          {visit.read && " ／ 読了"}
          <button className="text-link" type="button" onClick={() => growth.changeData((data) => ({
            ...data, visits: data.visits.filter((entry) => entry.id !== visit.id || entry.day !== visit.day),
          }))}>履歴を削除</button>
        </li>)}
      </ul> : <p>閲覧した記事はありません。</p>)}
    </section>
  </div>;
}

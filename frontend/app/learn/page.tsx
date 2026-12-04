"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchPasList } from "../lib/api";
import PageHeader from "../components/PageHeader";
import { deviceEvent, deviceGet, deviceSet } from "../account/device";
import { byTermId, combineTerms, normalize, reference, terms, type Term } from "./terms";

const favoritesKey = "bijoux-dictionary-favorites-v1";
const alphabet = new Intl.Collator("fr", { sensitivity: "base" });

function DictionaryEntry({ entry, saved, toggle }: { entry: Term; saved: boolean; toggle: () => void }) {
  const [speechStatus, setSpeechStatus] = useState("");
  function speak() {
    if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) {
      setSpeechStatus("このブラウザーでは読み上げを利用できません。");
      return;
    }
    setSpeechStatus("");
    const utterance = new SpeechSynthesisUtterance(entry.french);
    utterance.lang = "fr-FR";
    const voices = window.speechSynthesis.getVoices();
    const voice = voices.find((candidate) => candidate.lang.toLowerCase().startsWith("fr"));
    if (voices.length && !voice) {
      setSpeechStatus("フランス語の音声をブラウザーまたは端末に追加してください。");
      return;
    }
    if (voice) utterance.voice = voice;
    window.speechSynthesis.cancel();
    utterance.onerror = (event) => {
      if (event.error !== "canceled" && event.error !== "interrupted") setSpeechStatus("フランス語の音声を再生できませんでした。");
    };
    window.speechSynthesis.speak(utterance);
  }
  return <article className="dictionary-entry">
    <header><h2 lang="fr">{entry.french}</h2><p>{entry.japanese}</p>
      <p className="dictionary-meta">{entry.category ?? "分類未登録"} · {entry.level ?? "難易度未設定"}</p>
    </header>
    <div className="dictionary-copy">
      <p>{entry.meaning}</p>
      <div className="practice-controls">
        <button type="button" className="text-link dictionary-action" onClick={speak}>フランス語で聞く</button>
        <button type="button" className="text-link dictionary-action" aria-pressed={saved} onClick={toggle}>お気に入り</button>
      </div>
      {speechStatus && <p role="status">{speechStatus}</p>}
      <details>
        <summary>用語の詳細</summary>
        <dl>
          {entry.origin && <div><dt>語義</dt><dd>{entry.origin}</dd></div>}
          <div><dt>動き方</dt><dd>{entry.movement}</dd></div>
          <div><dt>注意点</dt><dd>{entry.caution}</dd></div>
          {entry.scene && <div><dt>使用場面</dt><dd>{entry.scene}</dd></div>}
        </dl>
        <div className="practice-controls">
          {byTermId(entry.id) && <>
            <Link className="text-link dictionary-action" href={"/quiz?term=" + encodeURIComponent(entry.id)}>この用語のクイズ</Link>
            <Link className="text-link dictionary-action" href={"/logs?term=" + encodeURIComponent(entry.id) + "#new-log"}>日記に用語を使う</Link>
          </>}
          <Link className="text-link dictionary-action" href="/compare">Practiceで動画を比較する</Link>
        </div>
      </details>
    </div>
  </article>;
}

export default function LearnPage() {
  const [entries, setEntries] = useState<Term[]>(() => [...terms]);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [level, setLevel] = useState("");
  const [descending, setDescending] = useState(false);
  const [onlySaved, setOnlySaved] = useState(false);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [storageError, setStorageError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchPasList(controller.signal).then((remote) => {
      if (!controller.signal.aborted) setEntries(combineTerms(remote));
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    const read = () => {
      try {
        const value: unknown = JSON.parse(deviceGet(favoritesKey) ?? "[]");
        setFavorites(Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : []);
      } catch { setStorageError(true); }
    };
    const start = window.setTimeout(read, 0);
    window.addEventListener(deviceEvent, read);
    window.addEventListener("storage", read);
    return () => {
      window.clearTimeout(start);
      window.removeEventListener(deviceEvent, read);
      window.removeEventListener("storage", read);
      window.speechSynthesis?.cancel();
    };
  }, []);

  function toggle(id: string) {
    try {
      const next = favorites.includes(id) ? favorites.filter((value) => value !== id) : [...favorites, id];
      deviceSet(favoritesKey, JSON.stringify(next));
      setFavorites(next);
      setStorageError(false);
    } catch { setStorageError(true); }
  }

  const search = normalize(query);
  const matches = entries.filter((entry) => (!category || (entry.category ?? "未分類") === category)
    && (!level || (entry.level ?? "未設定") === level) && (!onlySaved || favorites.includes(entry.id))
    && (!search || [entry.french, entry.japanese, entry.meaning].some((value) => normalize(value).includes(search))))
    .sort((a, b) => alphabet.compare(a.french, b.french) * (descending ? -1 : 1));
  return <div className="content-shell dictionary">
    <PageHeader title="パ辞書" description="フランス語の名称から、バレエの動きと用語を調べる。" />
    <div className="dictionary-search">
      <label className="growth-field">パの名前または意味<input type="search" value={query}
        onChange={(event) => setQuery(event.target.value)} placeholder="例：プリエ、plie" /></label>
      <Link className="text-link" href="/quiz">クイズで復習する</Link>
    </div>
    <div className="dictionary-filters">
      <label className="growth-field">カテゴリー<select value={category} onChange={(event) => setCategory(event.target.value)}>
        <option value="">すべて</option>
        {[...new Set(entries.map((entry) => entry.category ?? "未分類"))].map((value) => <option key={value}>{value}</option>)}
      </select></label>
      <label className="growth-field">難易度<select value={level} onChange={(event) => setLevel(event.target.value)}>
        <option value="">すべて</option>
        {[...new Set(entries.map((entry) => entry.level ?? "未設定"))].map((value) => <option key={value}>{value}</option>)}
      </select></label>
      <label className="growth-field">アルファベット順<select value={descending ? "desc" : "asc"} onChange={(event) => setDescending(event.target.value === "desc")}>
        <option value="asc">A → Z</option><option value="desc">Z → A</option>
      </select></label>
      <label className="practice-check"><input type="checkbox" checked={onlySaved} onChange={(event) => setOnlySaved(event.target.checked)} />お気に入りのみ</label>
    </div>
    {failed && <div role="alert" className="dictionary-status">
      <p>追加データに接続できません。同梱の用語は引き続き利用できます。</p>
      <button type="button" className="text-link dictionary-action" onClick={() => { setFailed(false); setAttempt(attempt + 1); }}>再読み込み</button>
    </div>}
    {storageError && <p role="alert">この端末のお気に入りを読み込み、または保存できませんでした。</p>}
    <p role="status" className="dictionary-status">{matches.length ? matches.length + "件" : "この検索に一致するパはありません。"}</p>
    {matches.map((entry) => <DictionaryEntry key={entry.id} entry={entry}
      saved={favorites.includes(entry.id)} toggle={() => toggle(entry.id)} />)}
    <a className="text-link dictionary-action" href={reference}>用語の参考資料（American Ballet Theatre）</a>
  </div>;
}

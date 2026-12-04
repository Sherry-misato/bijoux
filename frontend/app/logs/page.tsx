"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Box,
  Container,
  Text,
  Stack,
  Spinner,
  Button,
  Input,
  Textarea,
} from "@chakra-ui/react";
import { fetchLogs, createLog, deleteLog, updateLog, LessonLog } from "../lib/api";
import PageHeader from "../components/PageHeader";

import { localDate } from "../lib/localDate";
import Link from "next/link";
import { deviceEvent } from "../account/device";
import { byTermId } from "../learn/terms";

export default function LogsPage() {
  return <Suspense fallback={<p role="status" className="content-shell">日記を読み込んでいます。</p>}><Logs /></Suspense>;
}

function Logs() {
  const dictionaryTerm = byTermId(useSearchParams().get("term"));
  const [logs, setLogs] = useState<LessonLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [date, setDate] = useState(localDate);
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);

  const loadLogs = () => {
    setLoading(true);
    setError(null);
    fetchLogs()
      .then(setLogs)
      .catch(() => setError("レッスン日記の読み込みに失敗しました。"))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Load device records after hydration.
    loadLogs();
    const refresh = () => { void fetchLogs().then(setLogs).catch(() => setError("レッスン日記の読み込みに失敗しました。")); };
    window.addEventListener(deviceEvent, refresh);
    return () => window.removeEventListener(deviceEvent, refresh);
  }, []);

  const handleSubmit = async () => {
    if (submitting) return; // 連打防止
    if (!content.trim() || !date) return;

    setSubmitting(true);
    try {
      if (editingId === null) await createLog({ date, content });
      else await updateLog(editingId, { date, content });
      setContent("");
      setEditingId(null);
      loadLogs();
    } catch {
      setError("日記を保存できませんでした。");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (deletingId !== null) return;
    if (!window.confirm("この日記を削除しますか？")) return;

    setDeletingId(id);
    try {
      await deleteLog(id);
      if (id === editingId) {
        setEditingId(null);
        setContent("");
        setDate(localDate());
      }
      loadLogs();
    } catch {
      setError("削除に失敗しました。");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <Container className="content-shell" maxW="720px" px="0" py="8">
      <PageHeader
        title="レッスン日記"
        description="今日練習した内容、できたこと、難しかったこと、次回意識することを記録しましょう。"
      />

      <div className="growth-actions"><Link className="text-link" href="/todo">練習課題を管理する</Link>
        <Link className="text-link" href="/growth/calendar">活動カレンダー</Link></div>
      <Box id="new-log" bg="white" borderWidth="1px" borderColor="pink.100" borderRadius="xl" p="6" boxShadow="sm" mb="8" className="bijoux-panel">
        <Stack gap="3">
          {dictionaryTerm && <div className="practice-controls">
            <button type="button" className="bijoux-button secondary" onClick={() => {
              const phrase = `${dictionaryTerm.french}（${dictionaryTerm.japanese}）`;
              setContent((previous) => previous.includes(phrase) ? previous : (previous ? previous + "\n" : "") + phrase);
            }}>日記に「{dictionaryTerm.japanese}」を挿入</button>
            <Link className="text-link" href="/learn">パ辞書に戻る</Link>
          </div>}
          <Box>
            <Text fontSize="xs" fontWeight="700" color="pink.700" mb="1">
              日付
            </Text>
            <Input
              type="date"
              aria-label="レッスンの日付"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              borderColor="pink.200"
              maxW="200px"
            />
          </Box>
          <Box>
            <Text fontSize="xs" fontWeight="700" color="pink.700" mb="1">
              内容
            </Text>
            <Textarea
              aria-label="レッスン日記の内容"
              placeholder="例：プリエとタンデュを重点的に練習した。軸がまだぶれる。"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              borderColor="pink.200"
              rows={4}
            />
          </Box>
          <Button
            className="bijoux-primary"
            colorPalette="pink"
            alignSelf="flex-end"
            onClick={handleSubmit}
            loading={submitting}
            disabled={!content.trim() || !date}
          >
            {editingId === null ? "記録する" : "変更を保存"}
          </Button>
          {editingId !== null && <button className="text-link" type="button" disabled={submitting} onClick={() => {
            setEditingId(null); setContent(""); setDate(localDate());
          }}>編集をキャンセル</button>}
        </Stack>
      </Box>

      {error && (
        <Box bg="red.50" borderWidth="1px" borderColor="red.200" borderRadius="xl" p="4" mb="4">
          <Text color="red.600" fontSize="sm">
            {error}
          </Text>
        </Box>
      )}

      {loading ? (
        <Stack align="center" py="10">
          <Spinner color="pink.400" size="lg" />
        </Stack>
      ) : logs.length === 0 ? (
        <Box bg="white" borderWidth="1px" borderColor="pink.100" borderRadius="xl" p="8" textAlign="center">
          <Text color="gray.500" fontSize="sm">
            まだ日記がありません。今日の練習を記録してみましょう。
          </Text>
        </Box>
      ) : (
        <Stack gap="4">
          {logs.map((log) => (
            <Box key={log.id} className="bijoux-panel" bg="white" borderWidth="1px" borderColor="pink.100" borderRadius="xl" p="5" boxShadow="sm">
              <Stack direction="row" justify="space-between" align="flex-start">
                <Text fontSize="xs" fontWeight="700" color="pink.600">
                  {log.date}
                </Text>
                <a className="text-link" href="#new-log" onClick={(event) => {
                  if (submitting) { event.preventDefault(); return; }
                  setEditingId(log.id); setDate(log.date); setContent(log.content);
                }}>編集</a>
                <Button
                  size="xs"
                  variant="ghost"
                  colorPalette="pink"
                  onClick={() => handleDelete(log.id)}
                  loading={deletingId === log.id}
                >
                  削除
                </Button>
              </Stack>
              <Text mt="2" fontSize="sm" color="gray.700" whiteSpace="pre-wrap">
                {log.content}
              </Text>
            </Box>
          ))}
        </Stack>
      )}
    </Container>
  );
}

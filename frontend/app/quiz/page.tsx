"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Box,
  Container,
  Heading,
  Text,
  Stack,
  Spinner,
  Button,
  RadioGroup,
} from "@chakra-ui/react";
import { fetchQuizQuestions, answerQuiz, QuizQuestion } from "../lib/api";
import PageHeader from "../components/PageHeader";
import { byTermId, terms, type Term } from "../learn/terms";

export default function QuizPage() {
  return <Suspense fallback={<p role="status" className="content-shell">クイズを読み込んでいます。</p>}><QuizRoute /></Suspense>;
}

function QuizRoute() {
  const selection = byTermId(useSearchParams().get("term"));
  return <Quiz key={selection?.id ?? "all"} term={selection} />;
}

function Quiz({ term }: { term?: Term }) {
  const [questions, setQuestions] = useState<QuizQuestion[]>(() => {
    if (!term) return [];
    const distractors = terms.filter((entry) => entry.id !== term.id).slice(0, 3).map((entry) => entry.meaning);
    const answer = term.id.length % 4;
    distractors.splice(answer, 0, term.meaning);
    return [{ id: 0, question: `「${term.french}（${term.japanese}）」の意味は？`, choices: distractors, answer_index: answer }];
  });
  const [loading, setLoading] = useState(!term);
  const [error, setError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ correct: boolean; correctIndex: number } | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    if (term) return;
    const abort = new AbortController();
    fetchQuizQuestions(abort.signal)
      .then(setQuestions)
      .catch(() => { if (!abort.signal.aborted) setError("クイズを読み込めませんでした。"); })
      .finally(() => { if (!abort.signal.aborted) setLoading(false); });
    return () => abort.abort();
  }, [attempt, term]);

  const currentQuestion = questions[currentIndex];

  const handleSubmitAnswer = async () => {
    if (submitting || selected === null || !currentQuestion) return;
    setSubmitError(false);
    setSubmitting(true);
    try {
      const result = term
        ? { correct: Number(selected) === currentQuestion.answer_index, correct_index: currentQuestion.answer_index }
        : await answerQuiz(currentQuestion.id, Number(selected));
      setFeedback({ correct: result.correct, correctIndex: result.correct_index });
      if (result.correct) setScore((s) => s + 1);
    } catch {
      setSubmitError(true);
    } finally {
      setSubmitting(false);
    }
  };

  const handleNext = () => {
    setSelected(null);
    setFeedback(null);
    if (currentIndex + 1 < questions.length) {
      setCurrentIndex((i) => i + 1);
    } else {
      setFinished(true);
    }
  };

  const handleRestart = () => {
    setCurrentIndex(0);
    setSelected(null);
    setFeedback(null);
    setScore(0);
    setFinished(false);
  };

  return (
    <Container className="content-shell" maxW="600px" px="0" py="8">
      <PageHeader
        title="クイズ"
        description="パの名前や意味をクイズ形式で復習しましょう。"
      />
      {term && <div className="practice-controls">
        <Link className="text-link" href="/learn">パ辞書に戻る</Link>
        <Link className="text-link" href="/quiz">すべてのクイズ</Link>
      </div>}

      {loading && (
        <Stack align="center" py="10" role="status">
          <Spinner color="pink.400" size="lg" />
        </Stack>
      )}

      {!loading && error && (
        <Box role="alert" bg="red.50" borderWidth="1px" borderColor="red.200" p="4">
          <Text color="red.600" fontSize="sm">
            {error}
          </Text>
          <button type="button" className="bijoux-button secondary" onClick={() => {
            setLoading(true); setError(null); setAttempt(attempt + 1);
          }}>再読み込み</button>
        </Box>
      )}

      {!loading && !error && questions.length === 0 && (
        <Box bg="white" borderWidth="1px" borderColor="pink.100" borderRadius="xl" p="8" textAlign="center">
          <Text color="gray.500" fontSize="sm">
            まだクイズが登録されていません。
          </Text>
        </Box>
      )}

      {!loading && !error && questions.length > 0 && !finished && currentQuestion && (
        <Box className="bijoux-panel" bg="white" borderWidth="1px" borderColor="pink.100" borderRadius="xl" p="6" boxShadow="sm">
          <Text fontSize="xs" color="gray.500" mb="2">
            {currentIndex + 1} / {questions.length} 問
          </Text>
          <Heading fontSize="lg" mb="4" color="gray.800">
            {currentQuestion.question}
          </Heading>

          <RadioGroup.Root
            value={selected ?? ""}
            onValueChange={(e) => setSelected(e.value)}
            disabled={feedback !== null}
          >
            <Stack gap="3">
              {currentQuestion.choices.map((choice, idx) => (
                <RadioGroup.Item key={idx} value={String(idx)}>
                  <RadioGroup.ItemHiddenInput />
                  <RadioGroup.ItemIndicator />
                  <RadioGroup.ItemText>{choice}</RadioGroup.ItemText>
                </RadioGroup.Item>
              ))}
            </Stack>
          </RadioGroup.Root>

          {submitError && <Text role="alert" color="red.700" mt="3">回答を送信できませんでした。もう一度送信できます。</Text>}

          {feedback && (
            <Box
              mt="4"
              p="3"
              borderRadius="lg"
              bg={feedback.correct ? "green.50" : "red.50"}
              borderWidth="1px"
              borderColor={feedback.correct ? "green.200" : "red.200"}
            >
              <Text fontSize="sm" fontWeight="700" color={feedback.correct ? "green.700" : "red.700"}>
                {feedback.correct ? "正解です！" : "不正解です"}
              </Text>
              {!feedback.correct && (
                <Text fontSize="sm" color="gray.600" mt="1">
                  正解：{currentQuestion.choices[feedback.correctIndex]}
                </Text>
              )}
            </Box>
          )}

          <Stack direction="row" justify="flex-end" mt="5">
            {feedback === null ? (
              <Button className="bijoux-primary" colorPalette="pink" onClick={handleSubmitAnswer} loading={submitting} disabled={selected === null}>
                回答する
              </Button>
            ) : (
              <Button className="bijoux-primary" colorPalette="pink" onClick={handleNext}>
                {currentIndex + 1 < questions.length ? "次の問題へ" : "結果を見る"}
              </Button>
            )}
          </Stack>
        </Box>
      )}

      {!loading && !error && finished && (
        <Box className="bijoux-panel" bg="white" borderWidth="1px" borderColor="pink.100" borderRadius="xl" p="8" textAlign="center" boxShadow="sm">
          <Text fontSize="sm" color="gray.500" mb="2">
            クイズの結果
          </Text>
          <Heading className="font-display" fontSize="3xl" color="pink.700" mb="4">
            {score} / {questions.length} 問正解
          </Heading>
          <Button className="bijoux-primary" colorPalette="pink" onClick={handleRestart}>
            もう一度挑戦する
          </Button>
        </Box>
      )}
    </Container>
  );
}

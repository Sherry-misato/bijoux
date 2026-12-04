"use client";

import { useEffect, useState } from "react";
import { fetchLogs, type LessonLog } from "../lib/api";
import { usePause } from "../pause/PauseProvider";
import { deviceEvent } from "../account/device";
import { activities, emptyGrowth, growthKey, localChange, practiceKey, readLocal, updateLocal, type GrowthData, type PracticeRecord } from "./growth-data";

export function useGrowth(includeJournal = false) {
  const pause = usePause();
  const [data, setData] = useState(emptyGrowth);
  const [practice, setPractice] = useState<PracticeRecord[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  const [logs, setLogs] = useState<LessonLog[]>([]);
  const [journalError, setJournalError] = useState(false);
  const [journalLoaded, setJournalLoaded] = useState(false);
  useEffect(() => {
    const refresh = () => {
      let failed = false;
      try { setData(readLocal(growthKey, emptyGrowth)); } catch { failed = true; }
      try { setPractice(readLocal<PracticeRecord[]>(practiceKey, [])); } catch { failed = true; }
      setError(failed);
      setReady(true);
    };
    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener(localChange, refresh);
    window.addEventListener(deviceEvent, refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener(localChange, refresh);
      window.removeEventListener(deviceEvent, refresh);
    };
  }, []);

  useEffect(() => {
    if (!includeJournal) return;
    let active = true;
    const refresh = () => {
      fetchLogs().then((entries) => { if (active) { setLogs(entries); setJournalLoaded(true); setJournalError(false); } })
        .catch(() => { if (active) setJournalError(true); });
    };
    refresh();
    window.addEventListener(deviceEvent, refresh);
    return () => { active = false; window.removeEventListener(deviceEvent, refresh); };
  }, [includeJournal]);

  function change<T>(key: string, fallback: T, update: (current: T) => T) {
    try { updateLocal(key, fallback, update); return true; }
    catch { setError(true); return false; }
  }
  return {
    data, practice, logs, journalError, journalLoaded, error: error || pause.storageError, ready: ready && pause.ready,
    sessions: pause.state.sessions, notices: pause.state.notices ?? [],
    all: activities(practice, pause.state.sessions, logs, data.visits),
    changeData: (update: (current: GrowthData) => GrowthData) => change(growthKey, emptyGrowth, update),
    changePractice: (update: (current: PracticeRecord[]) => PracticeRecord[]) => change(practiceKey, [], update),
    changePause: pause.commit,
  };
}

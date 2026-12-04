import type { Category } from "./pause-data";
import { recommendationWeights, type Weights } from "./recommendation-config";
import { environmentLabels, type Context, type Preferences } from "./recommendation-data";
import type { Exercise } from "./recommendation-catalog";

export type ActivitySignal = { exerciseId?: string; category: Category; satisfaction?: number | null };
type Input = {
  catalog: readonly Exercise[];
  preferences: Preferences;
  context: Context;
  history: readonly ActivitySignal[];
  recent: readonly ActivitySignal[];
  exclude?: string | readonly string[];
  weights?: Weights;
};

export function rankRecommendations({ catalog, preferences, context, history, recent, exclude, weights = recommendationWeights }: Input) {
  if (context.stop || !Number.isFinite(preferences.minutes) || preferences.minutes <= 0) return [];
  return catalog.flatMap((exercise) => {
    const { id, seconds, category, posture, level } = exercise;
    if ((typeof exclude === "string" ? id === exclude : exclude?.includes(id)) ||
        seconds > preferences.minutes * 60 || preferences.avoid.includes(id) ||
        preferences.avoidCategories.includes(category) ||
        (preferences.posture !== "any" && preferences.posture !== posture) ||
        ((preferences.environment === "desk" || preferences.environment === "quiet") && posture !== "seated") ||
        (preferences.environment === "path" && category !== "walk") ||
        (category === "walk" && preferences.environment !== "path") ||
        (level === "ballet" && preferences.experience !== "ballet") ||
        (level === "active" && preferences.experience === "beginner")) return [];

    const reasons = [Math.ceil(seconds / 60) + "分で、設定した時間内にできるため"];
    if (preferences.posture === "seated") reasons.push("座ったままできる運動を希望しているため");
    if (preferences.posture === "standing") reasons.push("立って行う運動を希望しているため");
    let sum = 0, total = 0;
    const score = (name: keyof Weights, value: number, reason?: string) => {
      const weight = weights[name];
      if (!Number.isFinite(weight) || weight <= 0) return;
      sum += weight * value;
      total += weight;
      if (reason) reasons.push(reason);
    };

    const gentle = exercise.tone === "gentle";
    const gentleRequested = (context.fatigue !== null && context.fatigue >= 7) || context.mood === "tense" || context.period === "evening";
    const activeRequested = (context.focus !== null && context.focus <= 4) || context.mood === "low" ||
      (context.workMinutes !== null && context.workMinutes >= 60);
    const desired = gentleRequested ? "gentle" : activeRequested ? "active" : null;
    const desiredReason = context.fatigue !== null && context.fatigue >= 7 ? "疲労感を高めに入力したため、動きの小さい候補を優先しました"
      : context.mood === "tense" ? "気分を「緊張している」と入力したため、ゆっくり行う候補を優先しました"
      : context.period === "evening" ? "夕方・夜を選んだため、ゆっくり行う候補を優先しました"
      : context.focus !== null && context.focus <= 4 ? "集中力を低めに入力したため、体を動かす候補を優先しました"
      : context.mood === "low" ? "気分を「気分転換したい」と入力したため、体を動かす候補を優先しました"
      : "作業時間が60分以上のため、体を動かす候補を優先しました";
    const experienceMatch = preferences.experience === "ballet" && category === "ballet";
    const timeFit = seconds / (preferences.minutes * 60);
    score("context", (timeFit + (desired ? (exercise.tone === desired ? 1 : 0.2) : (experienceMatch || level === "beginner" ? 1 : 0.65))) / 2,
      desired && exercise.tone === desired ? desiredReason : !desired && experienceMatch ? "バレエ経験に合う種類のため" :
        !desired && preferences.experience === "beginner" && level === "beginner" ? "初心者向けの動作のため" : undefined);

    const rated = history.filter((item) => item.category === category && typeof item.satisfaction === "number" &&
      item.satisfaction >= 1 && item.satisfaction <= 5).slice(0, 12);
    const exact = rated.filter((item) => item.exerciseId === id);
    const evidence = exact.length ? exact : rated;
    if (evidence.length) {
      const average = evidence.reduce((sum, item) => sum + item.satisfaction!, 0) / evidence.length;
      score("satisfaction", (average - 1) / 4, average >= 4 ?
        (exact.length ? "過去にこの運動を高く評価しているため" : "過去にこの種類の運動を高く評価しているため") : undefined);
    }
    if (preferences.likes.length || preferences.favorites.length) {
      const favorite = preferences.favorites.includes(id);
      const like = preferences.likes.includes(category);
      score("preferences", favorite ? 1 : like ? 0.8 : 0, favorite ? "お気に入りに登録しているため" : like ? "好きな運動の種類に合うため" : undefined);
    }
    const environmentFit = preferences.environment === "room" ? (posture === "standing" ? 1 : 0.8)
      : preferences.environment === "quiet" ? (gentle ? 1 : 0.6) : 1;
    score("environment", environmentFit, environmentFit === 1 ? "「" + environmentLabels[preferences.environment] + "」で実施できるため" : undefined);
    if (recent.length) {
      const seen = recent.slice(0, 8);
      const exact = seen.filter((item) => item.exerciseId === id).length;
      const similar = seen.filter((item) => item.category === category).length;
      score("diversity", 1 / (1 + exact * 2 + similar), similar === 0 ? "最近の記録とは別の種類を織り交ぜるため" : undefined);
    }
    return [{ exercise, score: total ? sum / total : 0, reasons }];
  }).sort((a, b) => b.score - a.score || a.exercise.id.localeCompare(b.exercise.id));
}

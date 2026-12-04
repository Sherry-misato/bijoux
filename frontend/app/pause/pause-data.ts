export const intervals = [30, 60, 90, 120, 180] as const;
export const durations = [1, 3, 5] as const;
export const weekdays = ["日", "月", "火", "水", "木", "金", "土"];

export type Settings = {
  minutes: (typeof intervals)[number];
  days: number[];
  start: string;
  end: string;
};
export type Category = "yoga" | "ballet" | "stretch" | "breath" | "walk";
export type Ratings = { fatigue: number | null; focus: number | null };
export type Session = {
  id: string;
  completedAt: number;
  category: Category;
  poseId?: string;
  seconds: number;
  before: Ratings;
  after: Ratings;
  ratingScale?: 10;
  mood?: string;
  noticeAt?: number;
  recommendationId?: string;
  exerciseId?: string;
  satisfaction?: number | null;
};
export type PauseNotice = { at: number; completed: boolean };
export type PauseState = {
  settings: Settings;
  reminder: { at: number; status: "scheduled" | "due" } | null;
  browserAlerts: boolean;
  sessions: Session[];
  notices?: PauseNotice[];
};

export const storageKey = "bijoux-pause-v1";
export const initialState: PauseState = {
  settings: { minutes: 60, days: [1, 2, 3, 4, 5], start: "09:00", end: "18:00" },
  reminder: null,
  browserAlerts: false,
  sessions: [],
};

function timeOnDay(day: Date, time: string) {
  const [hours, minutes] = time.split(":").map(Number);
  const value = new Date(day);
  value.setHours(hours, minutes, 0, 0);
  return value.getTime();
}

export function nextAllowed(settings: Settings, earliest: number): number | null {
  const day = new Date(earliest);
  day.setHours(0, 0, 0, 0);
  for (let offset = 0; offset <= 7; offset++) {
    const date = new Date(day);
    date.setDate(day.getDate() + offset);
    if (!settings.days.includes(date.getDay())) continue;
    const candidate = Math.max(earliest, timeOnDay(date, settings.start));
    if (candidate < timeOnDay(date, settings.end)) return candidate;
  }
  return null;
}

export function schedule(settings: Settings, now = Date.now(), minutes: number = settings.minutes): PauseState["reminder"] {
  const at = nextAllowed(settings, now + minutes * 60_000);
  return at === null ? null : { at, status: "scheduled" };
}

export function advance(state: PauseState, now: number): PauseState {
  const reminder = state.reminder;
  if (!reminder || reminder.at > now) return state;
  if (nextAllowed(state.settings, now) !== now) {
    return { ...state, reminder: schedule(state.settings, now) };
  }
  if (reminder.status === "due") return state;
  return {
    ...state, reminder: { ...reminder, status: "due" },
    notices: [...(state.notices ?? []), { at: reminder.at, completed: false }],
  };
}

type Step = { title: string; instruction: string };
const breathing: Step = {
  title: "自然な呼吸",
  instruction: "足裏を床につけ、肩とあごの力を抜きます。楽な範囲でやさしく息を吸い、ゆっくり吐きます。息は止めません。",
};
export const lessons: Record<Category, { label: string; title: string; steps: Step[] }> = {
  yoga: {
    label: "ヨガ",
    title: "椅子で整える座り姿勢",
    steps: [
      { title: "座り姿勢を整える", instruction: "両足を床につけ、手を太ももの上に置きます。背筋を楽に伸ばし、肩を下ろします。" },
      { title: "座ったまま体をひねる", instruction: "骨盤と足を動かさず、胸を快適な範囲で片側へ向けます。中央に戻り、反対側へ。勢いはつけません。" },
      breathing,
    ],
  },
  ballet: {
    label: "バレエ",
    title: "座って足先を動かす",
    steps: [
      { title: "足先を伸ばす・戻す", instruction: "椅子の両側を持ち、片足を少し浮かせます。足先を軽く前へ伸ばし、次に足先を自分の方へ戻します。足を下ろして反対側も行います。" },
      { title: "左右の足を交互に上げる", instruction: "椅子を持ったまま、曲げた膝を小さく持ち上げます。ゆっくり足を下ろし、左右を交互に行います。" },
      breathing,
    ],
  },
  stretch: {
    label: "ストレッチ",
    title: "胸と肩をほぐす",
    steps: [
      { title: "胸を開く", instruction: "椅子に座り、肩を下ろして、両腕を楽な高さで横へ開きます。胸が軽く伸びたら数秒で戻し、休みながら繰り返します。" },
      { title: "肩をゆるめる", instruction: "手を太ももに置き、肩をゆっくり上げて下ろします。動く幅は小さくし、呼吸を続けます。" },
      breathing,
    ],
  },
  breath: {
    label: "呼吸休憩",
    title: "呼吸に意識を向ける",
    steps: [
      breathing,
      { title: "楽な姿勢で続ける", instruction: "背もたれに体を預けてもかまいません。呼吸を深くしようと力まず、楽なリズムで続けます。" },
      { title: "普段の呼吸に戻る", instruction: "息を整えようとせず、普段どおりに呼吸します。足裏が床に触れる感覚を確かめます。" },
    ],
  },
  walk: {
    label: "軽い歩行",
    title: "会話できるペースの軽い歩行",
    steps: [{ title: "ゆっくり歩く", instruction: "安全な場所で、無理なく会話できる程度のペースで歩きます。痛みやめまいを感じたら中止します。" }],
  },
};

export function lessonSteps(category: Category, minutes: number) {
  const seconds = minutes * 60;
  return lessons[category].steps.map((step, index, steps) => ({
    ...step,
    seconds: Math.floor((index + 1) * seconds / steps.length) - Math.floor(index * seconds / steps.length),
  }));
}

export function clock(seconds: number) {
  return String(Math.floor(seconds / 60)).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
}

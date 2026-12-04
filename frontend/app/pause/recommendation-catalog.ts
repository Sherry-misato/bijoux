import { lessons, type Category } from "./pause-data";
import { poses, type Pose } from "./poses";

export type Exercise = {
  id: string;
  name: string;
  category: Category;
  posture: "seated" | "standing";
  seconds: number;
  tone: "gentle" | "active";
  level: "beginner" | "active" | "ballet";
  steps: { title: string; instruction: string; seconds: number }[];
  caution?: string;
  poseId?: string;
  articleIds: readonly string[];
};

const chosen: Record<string, [Exercise["tone"], Exercise["level"]]> = {
  "seated-mountain": ["gentle", "beginner"], "seated-twist": ["gentle", "beginner"],
  "seated-cat-cow": ["active", "beginner"], "standing-mountain": ["gentle", "beginner"],
  "seated-point-flex": ["active", "beginner"], "seated-tendu": ["active", "beginner"],
  "seated-port-de-bras": ["active", "beginner"], "supported-plie": ["active", "ballet"],
  "supported-releve": ["active", "ballet"], "chest-opener": ["gentle", "beginner"],
  "shoulder-release": ["gentle", "beginner"], "upper-back-reach": ["gentle", "beginner"],
  "seated-leg-extension": ["active", "beginner"], "wall-calf": ["active", "active"],
};
export function catalogForPoses(items: readonly Pose[]): readonly Exercise[] {
  const catalogPoses: Exercise[] = items.filter(({ id }) => Object.hasOwn(chosen, id)).map((pose) => {
  const [tone, level] = chosen[pose.id];
  return {
    id: pose.id, name: pose.name, category: pose.category, posture: pose.seated ? "seated" : "standing",
    steps: [{ title: pose.name, instruction: pose.instructions, seconds: pose.seconds }],
    caution: pose.caution, poseId: pose.id, seconds: pose.seconds, tone, level, articleIds: pose.articleIds,
  };
  });
  return [...catalogPoses, ...fallbackExercises];
}

const fallbackExercises: readonly Exercise[] = [
  {
    id: "easy-walk", name: "会話できるペースの軽い歩行", category: "walk", posture: "standing",
    seconds: 180, tone: "active", level: "beginner", articleIds: ["36434768", "22374636"],
    steps: [{ title: "ゆっくり歩く", instruction: "歩きやすい安全な場所を選び、無理なく話せる程度のペースで歩きます。", seconds: 180 }],
    caution: "通路の安全を確認し、足元が不安定な場所は避けてください。",
  },
  {
    id: "quiet-breath", name: "椅子で自然な呼吸", category: "breath", posture: "seated",
    seconds: 60, tone: "gentle", level: "beginner", articleIds: ["36044424"],
    steps: [{ ...lessons.breath.steps[0], seconds: 60 }],
  },
  {
    id: "quiet-rest", name: "背もたれに預ける休息", category: "breath", posture: "seated",
    seconds: 180, tone: "gentle", level: "beginner", articleIds: ["36044424"],
    steps: [
      { title: "楽な姿勢になる", instruction: "椅子の背もたれに体を預け、足裏を床につけます。肩やあごの力を抜きます。", seconds: 60 },
      { ...lessons.breath.steps[1], seconds: 60 },
      { ...lessons.breath.steps[2], seconds: 60 },
    ],
  },
];
export const recommendationCatalog = catalogForPoses(poses);
export const findExercise = (id: string) => recommendationCatalog.find((exercise) => exercise.id === id);

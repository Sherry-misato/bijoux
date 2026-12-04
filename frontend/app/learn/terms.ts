import type { Pas } from "../lib/api";

export const normalize = (value: string) =>
  value.normalize("NFKD").replace(/(\p{Script=Latin})\p{M}+/gu, "$1").normalize("NFC")
    .toLocaleLowerCase("ja").replace(/[’‘']/g, "'").replace(/\s+/g, " ").trim();

type Category = "基本動作" | "足の動き" | "姿勢・腕" | "回転" | "跳躍" | "つなぎのステップ";
type Level = "入門" | "初級" | "中級";
export type Term = {
  id: string; french: string; japanese: string; category?: Category; level?: Level;
  meaning: string; movement: string; caution: string; origin?: string; scene?: string;
};

function term(id: string, french: string, japanese: string, category: Category, level: Level,
  meaning: string, movement: string, caution: string): Term {
  return { id, french, japanese, category, level, meaning, movement, caution };
}

// 用語の定義はAmerican Ballet Theatreの辞書を参照し、日本語で要約。
export const reference = "https://www.abt.org/explore/learn/ballet-dictionary/";
export const terms = [
  term("plie","Plié","プリエ","基本動作","入門","膝を曲げる動作。","ドゥミ・プリエでは足裏を床につけたまま膝を浅く曲げて伸ばす。","つま先を無理に開かず、膝とつま先を同じ方向に向ける。"),
  term("tendu","Tendu","タンデュ","足の動き","入門","足を床に沿って滑らせて伸ばす動作。","体重を軸足に保ち、動かす足のつま先を床につけたまま伸ばし、元の位置へ戻す。","足首を無理に反らさず、軸が傾かない範囲で行う。"),
  term("degage","Dégagé","デガジェ","足の動き","初級","伸ばした足を床から低く離す動作。","タンデュと同様に床を滑らせ、その先で足を低く離して元の位置へ戻す。","高さより軸足の安定を優先する。呼び方は流派で異なる。"),
  term("rond-de-jambe","Rond de jambe à terre","ロン・ド・ジャンブ・ア・テール","足の動き","初級","床の上で足で円を描く動作。","軸足に体重を保ち、動かす足のつま先で前・横・後ろ、またはその逆をたどる。","骨盤を無理に固定せず、股関節が楽に動く範囲で行う。"),
  term("releve","Relevé","ルルヴェ","基本動作","入門","かかとを上げて身体を持ち上げる動作。","足の前部で床を押し、かかとを上げてドゥミ・ポワントになり、ゆっくり戻す。","足首の外側に体重が逃げないようにし、安定した支えを使う。"),
  term("fondu","Fondu","フォンデュ","足の動き","初級","軸足の膝を曲げる動作。","バットマン・フォンデュでは軸足を曲げながら動く足を引き寄せ、両脚を伸ばす。","膝の向きを保てる範囲で行う。"),
  term("developpe","Développé","デヴェロッペ","足の動き","中級","曲げた脚をほどくように伸ばす動作。","動く足を軸脚に沿わせて上げ、指定の方向へゆっくり伸ばす。","腰を反らさず、保持できる高さで止める。"),
  term("arabesque","Arabesque","アラベスク","姿勢・腕","初級","片脚で立ち、もう一方の脚を後ろに伸ばす姿勢。","軸足に体重を置き、反対の脚を後ろへ伸ばす。腕の形は指定に従う。","高さを無理に上げず、必要に応じてバーで支える。"),
  term("retire","Retiré","ルティレ","姿勢・腕","初級","足先を軸脚の膝の近くに引き上げる姿勢。","動かす膝を曲げ、つま先を軸脚に沿わせて膝の近くまで上げる。","膝を押し付けず、足の高さより軸の安定を優先する。"),
  term("port-de-bras","Port de bras","ポール・ド・ブラ","姿勢・腕","入門","腕の運び方、または腕を運ぶ練習。","指定された腕の位置を滑らかにつなぎ、腕の曲線を保つ。","肩を引き上げず、楽に呼吸できる高さで行う。"),
  term("pirouette","Pirouette","ピルエット","回転","中級","片脚を軸に回る動作。","準備姿勢から片脚に体重を移し、軸を立てて回転する。","滑りにくく回転できる床で、まず指導のもとで練習する。"),
  term("soutenu","Soutenu","スートゥニュ","回転","中級","支えを保ちながら行う動作。","トゥール・スートゥニュでは脚を寄せた位置で身体を持ち上げ、脚を揃えて回る。","足元だけをひねらず、指導者と軸を確認する。"),
  term("saute","Sauté","ソテ","跳躍","初級","跳んで行うことを示す語。","跳躍の前後に膝を曲げ、指定された足の位置を保って小さく跳ぶ。","着地では膝とつま先の向きを揃え、痛みがあれば中止する。"),
  term("changement","Changement","シャンジュマン","跳躍","初級","跳びながら前後の足を入れ替える動作。","両足で踏み切り、空中で前後を入れ替えて両足で着地する。","高さを追わず、安定して着地できる範囲で行う。"),
  term("assemble","Assemblé","アッサンブレ","跳躍","中級","空中で両脚を合わせる跳躍。","片足を床から振り出してもう一方の足で踏み切り、空中で両脚を合わせて着地する。","踏み切りと着地を、指導のもとでゆっくり分けて練習する。"),
  term("echappe","Échappé","エシャペ","跳躍","初級","閉じた足の位置から開いた位置へ移る動作。","エシャペ・ソテでは閉じた位置から跳び、両足を開いた位置で着地する。","開き幅を欲張らず、着地で膝の向きを保つ。"),
  term("glissade","Glissade","グリッサード","つなぎのステップ","初級","床を滑るように移動するステップ。","片足を方向へ滑らせ、体重を移してもう一方の足を寄せる。","移動先の床とスペースを確認する。"),
  term("pas-de-bourree","Pas de bourrée","パ・ド・ブレ","つなぎのステップ","初級","小さな足の踏み替えをつなぐステップ。","一般的な形の一つは、後ろ・横・前へと交互に踏み替える。","まず低速で重心が移る順番を確認する。"),
  term("chasse","Chassé","シャッセ","つなぎのステップ","初級","一方の足がもう一方を追うようなステップ。","先の足を方向へ出し、後ろの足を寄せてから再び進む。","狭い場所では歩幅を小さくする。"),
  term("grand-battement","Grand battement","グラン・バットマン","足の動き","中級","伸ばした脚を大きく上げる動作。","動かす足を床から滑らせて上げ、制御しながら元の位置へ戻す。","反動や腰の反りで高さを稼がず、軸が保てる範囲で行う。"),
] as const;

export const byTermId = (id: string | null) => terms.find((entry) => entry.id === id);

export function combineTerms(remote: Pas[]): Term[] {
  const merged = new Map<string, Term>(terms.map((entry) => [normalize(entry.french), entry]));
  for (const item of remote) {
    if (!item || ![item.french, item.japanese, item.meaning].every((value) => typeof value === "string" && value.trim())) continue;
    const key = normalize(item.french);
    const curated = merged.get(key);
    if (curated) {
      merged.set(key, { ...curated, origin: item.french_meaning ?? curated.origin, scene: item.used_scene ?? curated.scene });
    } else {
      merged.set(key, { id: "dictionary:" + key, french: item.french, japanese: item.japanese,
        meaning: item.meaning, movement: item.movement || "未登録", caution: item.caution || "未登録",
        origin: item.french_meaning, scene: item.used_scene });
    }
  }
  return [...merged.values()];
}

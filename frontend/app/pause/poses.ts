import type { Category } from "./pause-data";

export type Pose = {
  id: string;
  name: string;
  category: Exclude<Category, "breath" | "walk">;
  difficulty: "入門" | "初級";
  seated: boolean;
  seconds: number;
  instructions: string;
  caution: string;
  image: { src: string; alt: string; source: string } | null;
  articleIds: readonly string[];
  video?: string;
  referenceUrl?: string;
};

function pose(
  category: Pose["category"], id: string, name: string, seated: boolean,
  instructions: string, caution: string, referenceUrl?: string,
): Pose {
  return { id, name, category, seated, instructions, caution, referenceUrl,
    difficulty: seated ? "入門" : "初級", seconds: 60, image: null, articleIds: [] };
}

const sitting = "https://www.nhs.uk/live-well/exercise/sitting-exercises/";
const flexibility = "https://www.nhs.uk/live-well/exercise/flexibility-exercises/";

export const poses: readonly Pose[] = [
  pose("yoga", "seated-mountain", "椅子の山のポーズ", true, "足裏を床につけ、手は太ももに。頭頂を上に向け、肩を下ろして自然に呼吸します。", "背中を反らせず、姿勢を固めすぎないようにします。"),
  pose("yoga", "seated-twist", "椅子のやさしいねじり", true, "足を床につけたまま胸を片側へ向け、中央に戻って反対へ。各方向を短く試します。", "手で体を引っ張らず、腰に痛みが出る範囲を避けます。", sitting + "#upper-body-twist"),
  pose("yoga", "seated-side-reach", "椅子の体側伸ばし", true, "片手を椅子に添え、反対の手を斜め上へ。体を小さく横へ傾け、戻って反対側へ。", "肩がつらければ手を上げずに行います。"),
  pose("yoga", "seated-cat-cow", "椅子のキャット・カウ", true, "手を太ももに置き、背中を少し丸めてから起こします。呼吸を止めず、小さく繰り返します。", "首を反らさず、腰を押し込まないようにします。"),
  pose("yoga", "seated-hinge", "椅子で股関節から前傾", true, "足を少し開き、手を太ももに置きます。背筋を楽に保ち、股関節から少し前傾して戻ります。", "深く倒れず、ふらつく場合は中止します。"),
  pose("yoga", "standing-mountain", "立位の山のポーズ", false, "足を腰幅に開き、重さを両足に均等にのせます。膝をゆるめ、手を体の横に置いて呼吸します。", "安定した床で行い、膝を突っ張らないようにします。"),
  pose("yoga", "wall-half-dog", "壁を使うハーフドッグ", false, "手を胸の高さで壁につき、一歩下がります。腰を後ろへ引き、腕と背中を気持ちよい範囲で伸ばして戻ります。", "肩に負担があれば手を低くし、腰を反らせません。"),
  pose("yoga", "supported-tree", "壁に手を添える木のポーズ", false, "壁に手をつき、片足のつま先を床につけたまま踵を反対の足首の近くへ。左右を交代します。", "足を膝に押し当てず、ぐらつく場合は両足を床に戻します。"),
  pose("yoga", "supine-rest", "仰向けで膝を立てる休息", false, "マットで仰向けになり、膝を立てて足を床へ。手を体の横に置き、肩の力を抜きます。", "床への移動が難しい場合は椅子のメニューを選びます。"),
  pose("yoga", "supine-knee-sway", "仰向けの小さな膝倒し", false, "仰向けで膝を立て、両膝をそろえて小さく片側へ傾けます。中央に戻り反対側へ。", "脚を床へ押しつけず、腰が不快なら中止します。"),
  pose("ballet", "seated-point-flex", "座位のポワン・フレックス", true, "片足を少し浮かせ、足先を軽く伸ばしてから自分の方へ戻します。足を下ろして交代します。", "つま先を強く丸めないようにします。", sitting + "#ankle-stretch"),
  pose("ballet", "seated-demi-pointe", "座位のドゥミ・ポワント", true, "両足を床につけ、足指の付け根を残して踵をゆっくり上げ下げします。", "足の外側に体重を逃がさず、小さく動きます。"),
  pose("ballet", "seated-tendu", "座位のタンデュ", true, "片足を床に沿って前へ滑らせ、つま先を軽く伸ばして戻します。左右を交代します。", "膝を伸ばし切ろうとせず、滑りすぎる床を避けます。"),
  pose("ballet", "seated-port-de-bras", "座位のポール・ド・ブラ", true, "両腕を丸く体の前に置き、横へ開いてから下ろします。肩が上がらない高さで続けます。", "腕を頭上まで上げる必要はありません。"),
  pose("ballet", "seated-epaulement", "座位のエポールマン", true, "手は低く保ち、胸をわずかに斜めへ向けます。中央を通って反対側へ移ります。", "視線を大きく振らず、首と骨盤は楽に保ちます。"),
  pose("ballet", "supported-plie", "支えを使う小さなプリエ", false, "固定された台に手を添え、楽な足幅で膝をわずかに曲げて戻します。", "膝とつま先を同じ方向に向け、外向きにひねりません。"),
  pose("ballet", "supported-releve", "支えを使うルルヴェ", false, "固定された台に手を添え、両踵をゆっくり少し上げて下ろします。", "足首を横に倒さず、安定した範囲で行います。"),
  pose("ballet", "side-tendu", "横へのタンデュ", false, "台に手を添え、片足を床に沿って横へ滑らせ、軸足の近くへ戻します。", "腰を持ち上げず、滑る距離を小さくします。"),
  pose("ballet", "supported-degage", "支えを使う小さなデガジェ", false, "台に手を添え、片足を横へ滑らせて床からわずかに浮かせます。そっと戻し、反対も行います。", "脚を振り上げず、バランスが崩れる前に下ろします。"),
  pose("ballet", "supported-coupe", "支えを使うクペの足位置", false, "台に手を添え、片足のつま先を反対の足首の近くへ軽く寄せ、床に戻します。", "軸足の膝や足首をひねらず、必要ならつま先を床につけます。"),
  pose("stretch", "chest-opener", "椅子で胸を開く", true, "肩を下げて両腕を楽な高さで横へ開きます。軽く伸びたら戻し、短く繰り返します。", "背中を反らしたり、腕を無理に後ろへ引いたりしません。", sitting + "#chest-stretch"),
  pose("stretch", "shoulder-release", "肩を上げてゆるめる", true, "肩を少し持ち上げ、ゆっくり下ろします。手は太ももの上に置き、間に休みを入れます。", "首をすくめ続けず、力を抜く時間を取ります。"),
  pose("stretch", "neck-turn", "座位で首を左右に向ける", true, "肩を下ろし、顔を片側へ少し向けて正面に戻します。反対側も同様に行います。", "首を回し切らず、めまいがあれば中止します。", flexibility + "#neck-rotation"),
  pose("stretch", "neck-side", "首の横を伸ばす", true, "正面を向き、片耳を肩に近づけるように頭を少し傾けます。中央へ戻り、反対側へ。", "手で頭を引かず、肩を持ち上げません。", flexibility + "#neck-stretch"),
  pose("stretch", "wrist-mobility", "手首の曲げ伸ばし", true, "肘を体の横に置き、手首を軽く曲げて戻し、反対方向にも小さく動かします。", "反対の手で押し込まず、しびれが出たら中止します。"),
  pose("stretch", "upper-back-reach", "両手を前へ伸ばす", true, "両腕を胸より低い位置で前に伸ばし、肩甲骨の間を広げます。短く伸ばして腕を戻します。", "顎を引き込みすぎず、肩に力を入れ続けません。"),
  pose("stretch", "seated-leg-extension", "座位で膝を伸ばす", true, "椅子に深すぎない位置で座り、片脚をゆっくり伸ばして下ろします。反対も行います。", "膝を強く伸ばし切らず、椅子を安定させます。"),
  pose("stretch", "wall-calf", "壁を使うふくらはぎ伸ばし", false, "壁に手をつき片足を後ろへ。両踵を床につけ、前の膝を少し曲げます。左右を交代します。", "後ろ足の踵を押し込まず、軽い張りで止めます。", flexibility + "#calf-stretch"),
  pose("stretch", "standing-side-bend", "立位の体側伸ばし", false, "足を腰幅に開き、片手を太ももに沿わせながら少し横へ傾きます。中央に戻り反対側へ。", "反動をつけず、体を前に倒さないようにします。", flexibility + "#sideways-bend"),
  pose("stretch", "wall-chest", "壁を使う片側の胸伸ばし", false, "片手を肩より低い位置で壁に添え、体を壁からわずかに離す方向へ向けます。左右を交代します。", "肩の前に痛みが出る位置を避けます。"),
];

export function recommendPose(options: readonly Pose[], currentId?: string) {
  const alternatives = options.filter(({ id }) => id !== currentId);
  const pool = alternatives.length ? alternatives : options;
  return pool[Math.floor(Math.random() * pool.length)];
}

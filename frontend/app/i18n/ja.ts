export const ja = {
  navigation: {
    skip: "本文へ移動", main: "メインナビゲーション", footer: "フッター",
    home: "ホーム", practice: "練習", learn: "パ辞書", journal: "日記", profile: "マイページ",
    science: "Science", pause: "Pause", feedback: "フィードバック", privacy: "プライバシーポリシー", terms: "利用規約",
  },
  home: {
    guide: "bijouxを使う目的",
    change: "利用目的を変更",
    skip: "今はスキップ",
    cancel: "閉じる",
    storageError: "利用目的をこの端末に保存できませんでした。",
    purposes: {
      practice: { label: "バレエ・スポーツの上達", heading: "今日の練習", action: "動画を比較する", href: "/compare" },
      work: { label: "研究・仕事中の運動休憩", heading: "作業の合間に休憩を", action: "休憩メニューを選ぶ", href: "/pause#pause-menu" },
      habit: { label: "健康習慣の形成", heading: "運動習慣を記録する", action: "活動と目標を見る", href: "/growth" },
      science: { label: "科学論文・健康情報の閲覧", heading: "運動と休息の研究", action: "科学論文を読む", href: "/science" },
    },
  },
} as const;

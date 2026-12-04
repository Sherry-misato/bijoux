import Link from "next/link";
import PageHeader from "../components/PageHeader";

export default function Page() {
  return <article className="content-shell account-page">
    <PageHeader title="利用規約" description="bijouxを利用する際の基本事項。" />
    <section className="account-section"><h2>アカウントと記録</h2>
      <p>ログイン情報はご自身で管理してください。記録や動画を登録する際は、ご自身が利用する権利を持つものに限り、第三者が含まれる場合は必要な許可を得てください。</p>
      <p>練習記録を長期保管する場合は、記録をエクスポートし元動画もご自身で保管してください。ブラウザーの保存領域を消去すると端末だけにある記録が失われます。</p>
    </section>
    <section className="account-section"><h2>分析と健康情報</h2>
      <p>推定した関節角度や健康情報は、練習や休憩の振り返りに使えます。医療上の診断や治療を目的としません。体調に合わせ、痛みや不調を感じたら運動を中止してください。</p>
      <Link href="/privacy" className="text-link">プライバシーポリシー</Link>
    </section>
  </article>;
}

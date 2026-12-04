import PageHeader from "../../components/PageHeader";
import CloudNotifications from "../../notifications/CloudNotifications";

export default function Page() {
  return <div className="content-shell account-page">
    <PageHeader title="休憩の通知設定" description="休憩のお知らせを受け取る時刻と端末を選ぶ。" />
    <CloudNotifications />
  </div>;
}

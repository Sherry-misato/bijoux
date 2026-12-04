import type { Metadata } from "next";
import "./globals.css";
import Providers from "./providers";
import SiteNav from "./components/SiteNav";
import ViewModeFrame from "./components/ViewModeFrame";
import { PauseProvider } from "./pause/PauseProvider";
import "./pause/pause.css";
import "./science/science.css";
import "./growth/growth.css";
import { AccountProvider } from "./account/AccountProvider";
import "./account/account.css";
import PwaUpdates from "./notifications/PwaUpdates";
import Link from "next/link";
import Activity from "./operations/Activity";
import { ja } from "./i18n/ja";

export const metadata: Metadata = {
  title: { default: "bijoux | バレエの練習と記録", template: "%s | bijoux" },
  description:
    "バレエとスポーツの動画比較、作業中の運動休憩、練習記録、運動と休息の研究記事。",
  icons: { icon: "/icons/bijoux-192.png", apple: "/icons/bijoux-192.png" },
  appleWebApp: { capable: true, statusBarStyle: "default", title: "bijoux" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja">
      <body>
        <AccountProvider><Providers>
          <ViewModeFrame>
            <PauseProvider>
              <a className="skip-link" href="#main-content">{ja.navigation.skip}</a>
              <SiteNav />
              <PwaUpdates />
              <Activity />
              <main id="main-content" tabIndex={-1}>{children}</main>
              <footer className="content-shell site-footer">
                <nav aria-label={ja.navigation.footer}>
                  <Link className="text-link" href="/feedback">{ja.navigation.feedback}</Link>
                  <Link className="text-link" href="/privacy">{ja.navigation.privacy}</Link>
                  <Link className="text-link" href="/terms">{ja.navigation.terms}</Link>
                </nav>
              </footer>
            </PauseProvider>
          </ViewModeFrame>
        </Providers></AccountProvider>
      </body>
    </html>
  );
}

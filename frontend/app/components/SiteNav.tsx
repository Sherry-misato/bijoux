"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ja } from "../i18n/ja";

const destinations = [
  { label: ja.navigation.home, href: "/", routes: ["/"] },
  { label: ja.navigation.practice, href: "/compare", routes: ["/compare"] },
  { label: ja.navigation.learn, href: "/learn", routes: ["/learn", "/quiz"] },
  { label: ja.navigation.journal, href: "/logs", routes: ["/logs", "/todo"] },
  { label: ja.navigation.profile, href: "/profile", routes: ["/profile", "/growth", "/growth/practice", "/growth/pause", "/growth/calendar", "/settings", "/settings/privacy", "/settings/notifications"] },
];

export default function SiteNav() {
  const pathname = usePathname();

  return (
    <header className="site-header">
      <div className="site-header-inner">
        <div className="site-identity">
          <Link className="wordmark" href="/">bijoux</Link>
          <Link className="site-shortcut" href="/science" prefetch={false} aria-current={pathname === "/science" ? "page" : undefined}
            data-active={pathname === "/science" || pathname.startsWith("/science/")}>
            {ja.navigation.science}
          </Link>
          <Link className="site-shortcut" href="/pause" prefetch={false} aria-current={pathname === "/pause" ? "page" : undefined}>
            {ja.navigation.pause}
          </Link>
        </div>
        <nav className="site-nav" aria-label={ja.navigation.main}>
          {destinations.map(({ label, href, routes }) => (
            <Link
              key={href}
              href={href}
              prefetch={false}
              aria-current={pathname === href ? "page" : undefined}
              data-active={routes.some((route) => route === pathname)}
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}

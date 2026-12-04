"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarHeart,
  ClipboardPlus,
  History,
  Home,
  TrendingUp,
  UserRound,
} from "lucide-react";

type Item = {
  key: string;
  href: string;
  label: string;
  Icon: typeof Home;
  /** Hidden from the five-slot phone bar; still present in the desktop rail. */
  phoneHidden?: boolean;
};

const ITEMS: Item[] = [
  { key: "today", href: "/portal", label: "Today", Icon: Home },
  { key: "check-in", href: "/portal/check-in", label: "Check-in", Icon: ClipboardPlus },
  { key: "progress", href: "/portal/progress", label: "Progress", Icon: TrendingUp },
  { key: "history", href: "/portal/history", label: "History", Icon: History, phoneHidden: true },
  { key: "plan", href: "/portal/plan", label: "My plan", Icon: CalendarHeart },
  { key: "profile", href: "/portal/profile", label: "Profile", Icon: UserRound },
];

function activeKey(pathname: string): string {
  if (pathname === "/portal" || pathname === "/portal/") return "today";
  const match = ITEMS.find(
    (item) => item.key !== "today" && pathname.startsWith(item.href),
  );
  return match?.key ?? "today";
}

/**
 * Journal navigation. Plain links, active state derived from the pathname on the
 * client, so no extra server work or per-page wiring is needed.
 */
export function JournalNav() {
  const pathname = usePathname() ?? "/portal";
  const active = activeKey(pathname);

  return (
    <>
      <nav aria-label="Patient portal links" className="pj-rail-nav">
        {ITEMS.map((item) => {
          const isActive = item.key === active;
          return (
            <Link
              key={item.key}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              data-key={item.key}
            >
              <item.Icon aria-hidden="true" />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}

export function JournalBottomNav() {
  const pathname = usePathname() ?? "/portal";
  const active = activeKey(pathname);

  return (
    <nav aria-label="Patient portal" className="pj-bottomnav">
      {ITEMS.filter((item) => !item.phoneHidden).map((item) => {
        const isActive = item.key === active;
        return (
          <Link
            key={item.key}
            href={item.href}
            aria-current={isActive ? "page" : undefined}
          >
            <item.Icon aria-hidden="true" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

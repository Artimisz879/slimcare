import Link from "next/link";
import { CalendarHeart, Home, TrendingUp, UserRound } from "lucide-react";

export type PortalSection = "today" | "progress" | "plan" | "profile";

const ITEMS: Array<{
  key: PortalSection;
  href: string;
  label: string;
  icon: typeof Home;
}> = [
  { key: "today", href: "/portal", label: "Today", icon: Home },
  { key: "progress", href: "/portal/progress", label: "Progress", icon: TrendingUp },
  { key: "plan", href: "/portal/plan", label: "My plan", icon: CalendarHeart },
  { key: "profile", href: "/portal/profile", label: "Profile", icon: UserRound },
];

/**
 * Portal navigation. One thumb-reachable bottom bar on phones, the same four
 * destinations as a pill row on larger screens. Rendered on the server and told
 * which section is active, so the active state costs no client JavaScript.
 */
export function PortalNav({ active }: { active: PortalSection }) {
  return (
    <>
      <nav
        aria-label="Portal sections"
        className="portal-tabs mt-4 hidden gap-1 border p-1 sm:grid sm:grid-cols-4"
      >
        {ITEMS.map((item) => {
          const isActive = item.key === active;
          return (
            <Link
              key={item.key}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={`flex min-h-11 items-center justify-center gap-1.5 rounded-full px-2 py-2 text-xs font-semibold transition ${
                isActive ? "text-brand-800" : "text-slate-500 hover:bg-slate-50"
              }`}
            >
              <item.icon className="h-4 w-4" aria-hidden="true" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <nav
        aria-label="Portal sections"
        className="portal-bottomnav sm:hidden"
      >
        {ITEMS.map((item) => {
          const isActive = item.key === active;
          return (
            <Link
              key={item.key}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-semibold ${
                isActive ? "text-brand-700" : "text-slate-500"
              }`}
            >
              <span
                className={`flex h-8 w-12 items-center justify-center rounded-full transition ${
                  isActive ? "bg-brand-50 text-brand-700" : "text-slate-400"
                }`}
              >
                <item.icon className="h-[18px] w-[18px]" aria-hidden="true" />
              </span>
              {item.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}

import Link from "next/link";
import { CalendarDays, Footprints } from "lucide-react";

/**
 * Segmented control for My Plan. Both destinations are real routes, so the tab
 * strip stays a pair of links (no client JavaScript, works with back/forward).
 */
export function PlanTabs({ active }: { active: "appointments" | "activities" }) {
  const base =
    "flex min-h-11 items-center justify-center gap-1.5 rounded-full text-xs font-semibold";
  return (
    <nav
      aria-label="My plan sections"
      className="mt-4 grid grid-cols-2 gap-1 rounded-full border border-slate-200 bg-white/80 p-1"
    >
      <Link
        href="/portal/plan"
        aria-current={active === "appointments" ? "page" : undefined}
        className={`${base} ${
          active === "appointments"
            ? "bg-brand-50 text-brand-800"
            : "text-slate-500"
        }`}
      >
        <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" /> Appointments
      </Link>
      <Link
        href="/portal/plan/activities"
        aria-current={active === "activities" ? "page" : undefined}
        className={`${base} ${
          active === "activities" ? "bg-brand-50 text-brand-800" : "text-slate-500"
        }`}
      >
        <Footprints className="h-3.5 w-3.5" aria-hidden="true" /> Activities
      </Link>
    </nav>
  );
}

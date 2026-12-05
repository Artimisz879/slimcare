import Link from "next/link";
import type { ReactNode } from "react";
import { connection } from "next/server";
import { Bell, LogOut } from "lucide-react";
import { JournalBottomNav, JournalNav } from "@/components/portal/journal/journal-nav";
import { dayLabel } from "@/components/portal/journal/trend";
import { getOptionalPatientAuth } from "@/lib/auth/patient-guards";
import { clinicDateOnly } from "@/modules/portal/daily";
import { patientLogoutAction } from "@/modules/portal/actions";
import { portalContextFromAuth } from "@/modules/portal/service";
import { countUnreadNotifications } from "@/modules/notifications/service";

/** Every journal screen is authenticated, so there is no useful static shell. */
export const instant = false;

/**
 * Journal shell for signed-in patients only. The sign-in screen lives outside
 * this route group so it can still be server-rendered without JavaScript.
 */
export default async function JournalLayout({ children }: { children: ReactNode }) {
  await connection();
  const auth = await getOptionalPatientAuth();

  if (!auth) {
    return <>{children}</>;
  }

  const ctx = portalContextFromAuth(auth);
  const [unread, today] = await Promise.all([
    countUnreadNotifications(ctx).catch(() => 0),
    Promise.resolve(clinicDateOnly(new Date(), ctx.clinicTimezone)),
  ]);

  return (
    <div className="pj">
      <a className="pj-skip" href="#pj-main">
        Skip to content
      </a>

      <aside className="pj-rail">
        <Link href="/portal" className="pj-brand">
          <svg viewBox="0 0 24 24" aria-hidden="true" style={{ width: "1.15em", height: "1.15em" }}>
            <g fill="currentColor">
              <ellipse cx="12" cy="7.1" rx="2.5" ry="3.7" />
              <ellipse cx="12" cy="7.1" rx="2.5" ry="3.7" transform="rotate(72 12 12)" />
              <ellipse cx="12" cy="7.1" rx="2.5" ry="3.7" transform="rotate(144 12 12)" />
              <ellipse cx="12" cy="7.1" rx="2.5" ry="3.7" transform="rotate(216 12 12)" />
              <ellipse cx="12" cy="7.1" rx="2.5" ry="3.7" transform="rotate(288 12 12)" />
            </g>
            <circle cx="12" cy="12" r="1.9" fill="currentColor" fillOpacity="0.38" />
          </svg>{" "}
          SlimCare
        </Link>
        <JournalNav />
        <div className="pj-rail-actions">
          <Link
            href="/portal/notifications"
            aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
            className="pj-icon-link"
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
            {unread > 0 ? <span className="pj-badge">{unread > 9 ? "9+" : unread}</span> : null}
          </Link>
          <form action={patientLogoutAction}>
            <button type="submit" aria-label="Sign out" className="pj-icon-link">
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </div>
        <div className="pj-rail-note">Your patient journal</div>
      </aside>

      <main className="pj-main" id="pj-main" tabIndex={-1}>
        <div className="pj-topbar">
          <time dateTime={today}>{dayLabel(today, "long")}</time>
          <span className="pj-clinic-pill">{ctx.clinicName}</span>
        </div>
        {children}
        <footer className="pj-footer">SlimCare patient journal</footer>
      </main>

      <JournalBottomNav />
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { connection } from "next/server";
import { Bell, LogOut } from "lucide-react";
import "./portal-journal.css";
import { JournalBottomNav, JournalNav } from "@/components/portal/journal/journal-nav";
import { dayLabel } from "@/components/portal/journal/trend";
import { getOptionalPatientAuth } from "@/lib/auth/patient-guards";
import { clinicDateOnly } from "@/modules/portal/daily";
import { patientLogoutAction } from "@/modules/portal/actions";
import { portalContextFromAuth } from "@/modules/portal/service";
import { countUnreadNotifications } from "@/modules/notifications/service";

// Every journal screen is authenticated, so there is no useful static shell:
// block instead of streaming a signed-out placeholder.
export const instant = false;

export const metadata: Metadata = {
  title: "Patient portal",
  robots: { index: false, follow: false },
};

/**
 * Patient journal shell.
 *
 * Signed-in patients get the rail / bottom-nav frame. The sign-in screen shares
 * this layout and renders bare, because it has no session to read a name from.
 */
export default async function PatientPortalLayout({
  children,
}: {
  children: ReactNode;
}) {
  // The journal header shows a live date and an unread badge, so the shell is
  // per-request by design.
  await connection();
  const auth = await getOptionalPatientAuth();

  if (!auth) {
    return <div className="portal-theme min-h-screen bg-canvas">{children}</div>;
  }

  const ctx = portalContextFromAuth(auth);
  const [unread, today] = await Promise.all([
    countUnreadNotifications(ctx).catch(() => 0),
    Promise.resolve(clinicDateOnly(new Date(), ctx.clinicTimezone)),
  ]);

  return (
    <div className="pj portal-theme">
      <a className="pj-skip" href="#pj-main">
        Skip to content
      </a>

      <aside className="pj-rail">
        <Link href="/portal" className="pj-brand">
          <span aria-hidden="true">✿</span> SlimCare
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

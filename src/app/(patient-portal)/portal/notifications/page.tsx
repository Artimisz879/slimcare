import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft, BellRing } from "lucide-react";
import { PortalNav } from "@/components/portal/portal-nav";
import { formatDateTime } from "@/components/portal/format";
import { loadPatientPageContext } from "@/lib/auth/patient-guards";
import { portalContextFromAuth } from "@/modules/portal/service";
import {
  listPatientNotifications,
  markAllNotificationsRead,
} from "@/modules/notifications/service";

export const metadata: Metadata = {
  title: "Notifications",
  robots: { index: false, follow: false },
};

async function NotificationsContent() {
  const auth = await loadPatientPageContext();
  const ctx = portalContextFromAuth(auth);
  const notifications = await listPatientNotifications(ctx, { limit: 30 });
  const unread = notifications.filter((item) => item.readAt === null).length;

  return (
    <div>
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="portal-hello text-2xl font-semibold tracking-tight text-slate-900">
            Notifications
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {unread > 0 ? `${unread} unread` : "You are all caught up"}
          </p>
        </div>
        <Link
          href="/portal"
          className="inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-brand-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Today
        </Link>
      </header>

      <PortalNav active="today" />

      <div className="mt-5 space-y-3">
        {unread > 0 ? (
          <form
            action={async () => {
              "use server";
              const innerAuth = await loadPatientPageContext();
              await markAllNotificationsRead(portalContextFromAuth(innerAuth));
            }}
          >
            <button
              type="submit"
              className="inline-flex min-h-11 items-center text-xs font-semibold text-brand-700 underline-offset-4 hover:underline"
            >
              Mark all as read
            </button>
          </form>
        ) : null}

        {notifications.length === 0 ? (
          <section className="card px-5 py-12 text-center">
            <BellRing className="mx-auto h-8 w-8 text-slate-300" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold text-slate-900">Nothing yet</p>
            <p className="mx-auto mt-1 max-w-xs text-xs leading-5 text-slate-500">
              When your clinic books, moves or cancels an appointment, you will see it
              here — even if you were offline at the time.
            </p>
          </section>
        ) : (
          <ul className="space-y-2">
            {notifications.map((notification) => (
              <li
                key={notification.id}
                className={`card p-4 ${
                  notification.readAt === null ? "border-brand-200" : ""
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                      {notification.readAt === null ? (
                        <span
                          className="h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600"
                          aria-label="Unread"
                        />
                      ) : null}
                      {notification.subject}
                    </p>
                    {notification.body ? (
                      <p className="mt-1 text-xs leading-5 text-slate-600">
                        {notification.body}
                      </p>
                    ) : null}
                    <p className="mt-1 text-[10px] text-slate-400">
                      {formatDateTime(notification.createdAt, ctx.clinicTimezone)}
                    </p>
                  </div>
                  {notification.appointmentId ? (
                    <Link
                      href={`/portal/plan/${notification.appointmentId}`}
                      className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center text-[11px] font-semibold text-brand-700"
                    >
                      View
                    </Link>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export default function NotificationsPage() {
  return (
    <Suspense
      fallback={
        <div className="animate-pulse space-y-4">
          <div className="h-8 w-40 rounded bg-slate-200/70" />
          <div className="h-20 rounded-2xl bg-slate-100" />
        </div>
      }
    >
      <NotificationsContent />
    </Suspense>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Check, RotateCcw } from "lucide-react";
import { ActivityIllustration } from "@/components/portal/activity-illustration";
import { loadPatientPageContext } from "@/lib/auth/patient-guards";
import {
  CATEGORY_LABELS,
  DIFFICULTY_LABELS,
  SAFETY_BASELINE,
  getActivity,
} from "@/modules/activities/catalog";
import { addActivityAction, setActivityStatusAction } from "@/modules/activities/actions";
import { getPortalActivityOverview } from "@/modules/activities/service";
import { portalContextFromAuth } from "@/modules/portal/service";

export const metadata: Metadata = {
  title: "Activity",
  robots: { index: false, follow: false },
};

export default async function ActivityDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ key: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const auth = await loadPatientPageContext();
  const ctx = portalContextFromAuth(auth);
  const { key } = await params;
  const search = await searchParams;

  const activity = getActivity(key);
  if (!activity) {
    notFound();
  }

  const overview = await getPortalActivityOverview(ctx);
  const todayRow = overview.today.find((row) => row.key === activity.key) ?? null;
  const back = firstString(search.back) === "/portal" ? "/portal" : "/portal/plan/activities";
  const notice = firstString(search.notice).slice(0, 160);

  return (
    <div>
      <Link
        href={back}
        className="inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-brand-700"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        {back === "/portal" ? "Back to today" : "Back to library"}
      </Link>

      {notice ? (
        <p
          role="status"
          className="mt-4 rounded-xl border border-brand-100 bg-brand-50 px-4 py-3 text-sm text-brand-900"
        >
          {notice}
        </p>
      ) : null}

      <header className="mt-3 flex items-start gap-4">
        <ActivityIllustration
          category={activity.category}
          className="h-20 w-20 shrink-0 text-brand-400"
        />
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {activity.name}
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            {CATEGORY_LABELS[activity.category]} · {activity.minutes} min ·{" "}
            {DIFFICULTY_LABELS[activity.difficulty]}
          </p>
        </div>
      </header>

      <p className="mt-4 text-sm leading-6 text-slate-700">{activity.summary}</p>

      {activity.equipment.length > 0 ? (
        <section className="card mt-4 p-4">
          <h2 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            What you need
          </h2>
          <ul className="mt-2 flex flex-wrap gap-2">
            {activity.equipment.map((item) => (
              <li
                key={item}
                className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs text-slate-700"
              >
                {item}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="card mt-4 p-5">
        <h2 className="text-sm font-semibold text-slate-900">How to do it</h2>
        <ol className="mt-3 space-y-3">
          {activity.steps.map((step, index) => (
            <li key={step} className="flex gap-3 text-sm leading-6 text-slate-700">
              <span
                aria-hidden="true"
                className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[11px] font-semibold text-brand-800"
              >
                {index + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="card mt-4 border-amber-200/60 p-5">
        <h2 className="text-sm font-semibold text-slate-900">Safety</h2>
        <p className="mt-2 text-sm leading-6 text-slate-700">{activity.safety}</p>
        <p className="mt-2 text-xs leading-5 text-slate-500">{SAFETY_BASELINE}</p>
      </section>

      <div className="mt-5 flex flex-col gap-2 sm:flex-row">
        {todayRow ? (
          <>
            {todayRow.status !== "COMPLETED" ? (
              <form action={setActivityStatusAction} className="flex-1">
                <input type="hidden" name="activityKey" value={activity.key} />
                <input type="hidden" name="status" value="COMPLETED" />
                <input type="hidden" name="back" value={back} />
                <button type="submit" className="btn-primary w-full">
                  <Check className="mr-1.5 inline h-4 w-4" aria-hidden="true" />
                  Mark as done
                </button>
              </form>
            ) : (
              <form action={setActivityStatusAction} className="flex-1">
                <input type="hidden" name="activityKey" value={activity.key} />
                <input type="hidden" name="status" value="PLANNED" />
                <input type="hidden" name="back" value={back} />
                <button type="submit" className="btn-secondary w-full">
                  <RotateCcw className="mr-1.5 inline h-3.5 w-3.5" aria-hidden="true" />
                  Undo — back to today
                </button>
              </form>
            )}
            <p className="self-center text-xs text-slate-500">
              {todayRow.status === "COMPLETED"
                ? "Done today."
                : todayRow.status === "SKIPPED"
                  ? "Skipped today — you can pick it up any time."
                  : "On today's list."}
            </p>
          </>
        ) : (
          <form action={addActivityAction} className="flex-1">
            <input type="hidden" name="activityKey" value={activity.key} />
            <input type="hidden" name="back" value={back} />
            <button type="submit" className="btn-primary w-full">
              Add to today&apos;s plan
            </button>
          </form>
        )}
      </div>

      <p className="mt-6 text-[11px] leading-5 text-slate-500">
        Activity tracking is self-reported. It is a personal record of what you
        did, not a clinical measurement, and it never replaces advice from your
        clinic.
      </p>
    </div>
  );
}

function firstString(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

import Link from "next/link";
import { ChevronRight, Check, Footprints, RotateCcw, SkipForward } from "lucide-react";
import { ActivityIllustration } from "@/components/portal/activity-illustration";
import {
  CATEGORY_LABELS,
  DIFFICULTY_LABELS,
  type Activity,
} from "@/modules/activities/catalog";
import type {
  ActivitySummary,
  ActivityStatus,
} from "@/modules/activities/progress";
import type { PortalActivityRow } from "@/modules/activities/service";
import {
  addActivityAction,
  setActivityStatusAction,
} from "@/modules/activities/actions";

const STATUS_LABEL: Record<ActivityStatus, string> = {
  PLANNED: "To do",
  COMPLETED: "Done",
  SKIPPED: "Skipped",
};

function StatusChip({ status }: { status: ActivityStatus }) {
  const tone =
    status === "COMPLETED"
      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
      : status === "SKIPPED"
        ? "border-slate-200 bg-slate-50 text-slate-500"
        : "border-brand-100 bg-brand-50 text-brand-800";
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase ${tone}`}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}

/** Today-tab card: today's list, completion bar and the weekly consistency line. */
export function TodayActivityCard({
  rows,
  summary,
}: {
  rows: PortalActivityRow[];
  summary: ActivitySummary;
}) {
  const { today } = summary;
  const doneLabel =
    today.completed + today.planned === 0
      ? "Nothing planned yet"
      : `${today.completed} of ${today.completed + today.planned} done`;

  return (
    <section className="card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold tracking-wide text-brand-700 uppercase">
            Today&apos;s movement
          </p>
          <h2 className="mt-1 text-lg font-semibold text-slate-900">
            {doneLabel}
          </h2>
        </div>
        <Link
          href="/portal/plan/activities"
          className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-white/80 px-3.5 py-2 text-xs font-semibold text-brand-700"
        >
          Library <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      <div
        className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={today.percent}
        aria-label="Activities completed today"
      >
        <div
          className="portal-journey-bar h-full rounded-full bg-brand-500 transition-all duration-500"
          style={{ width: `${today.percent}%` }}
        />
      </div>

      {rows.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-slate-200 px-4 py-5 text-center text-xs leading-5 text-slate-500">
          Nothing on today&apos;s list. Browse the library and pick something
          gentle — even five minutes counts.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-slate-100">
          {rows.map((row) => (
            <li key={row.id} className="flex items-center gap-3 py-3">
              <ActivityIllustration
                category={row.category}
                className="h-10 w-10 shrink-0 text-brand-400"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-900">
                  {row.name}
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                  <StatusChip status={row.status} />
                  <span>{row.minutes} min</span>
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {row.status !== "COMPLETED" ? (
                  <form action={setActivityStatusAction}>
                    <input type="hidden" name="activityKey" value={row.key} />
                    <input type="hidden" name="status" value="COMPLETED" />
                    <input type="hidden" name="back" value="/portal" />
                    <button
                      type="submit"
                      aria-label={`Mark ${row.name} as done`}
                      className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-800"
                    >
                      <Check className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </form>
                ) : (
                  <form action={setActivityStatusAction}>
                    <input type="hidden" name="activityKey" value={row.key} />
                    <input type="hidden" name="status" value="PLANNED" />
                    <input type="hidden" name="back" value="/portal" />
                    <button
                      type="submit"
                      aria-label={`Undo completion for ${row.name}`}
                      className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </form>
                )}
                {row.status !== "SKIPPED" ? (
                  <form action={setActivityStatusAction}>
                    <input type="hidden" name="activityKey" value={row.key} />
                    <input type="hidden" name="status" value="SKIPPED" />
                    <input type="hidden" name="back" value="/portal" />
                    <button
                      type="submit"
                      aria-label={`Skip ${row.name} for today`}
                      className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-400"
                    >
                      <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </form>
                ) : (
                  <form action={setActivityStatusAction}>
                    <input type="hidden" name="activityKey" value={row.key} />
                    <input type="hidden" name="status" value="PLANNED" />
                    <input type="hidden" name="back" value="/portal" />
                    <button
                      type="submit"
                      aria-label={`Put ${row.name} back on today's list`}
                      className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500"
                    >
                      <Footprints className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </form>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-3 text-[11px] leading-5 text-slate-500">
        {summary.weekCompleted} done this week · {summary.weekActiveDays}{" "}
        {summary.weekActiveDays === 1 ? "day" : "days"} with movement. Skipping a
        day never undoes your progress.
      </p>
    </section>
  );
}

/** Library card. The whole card links to the detail page; the button adds it. */
export function ActivityCard({
  activity,
  onToday,
  back,
}: {
  activity: Activity;
  onToday: boolean;
  back: string;
}) {
  return (
    <li className="card flex flex-col gap-3 p-4">
      <Link
        href={`/portal/plan/activities/${activity.key}`}
        className="flex items-start gap-3"
      >
        <ActivityIllustration
          category={activity.category}
          className="h-12 w-12 shrink-0 text-brand-400"
        />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900">{activity.name}</p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {CATEGORY_LABELS[activity.category]} · {activity.minutes} min ·{" "}
            {DIFFICULTY_LABELS[activity.difficulty]}
          </p>
          <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-600">
            {activity.summary}
          </p>
        </div>
      </Link>
      <div className="flex items-center justify-between gap-2">
        <Link
          href={`/portal/plan/activities/${activity.key}`}
          className="inline-flex min-h-11 items-center text-[11px] font-semibold text-brand-700 underline-offset-4 hover:underline"
        >
          How to do it
        </Link>
        {onToday ? (
          <span className="inline-flex min-h-11 items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 text-[11px] font-semibold text-emerald-800">
            <Check className="h-3 w-3" aria-hidden="true" /> On today&apos;s list
          </span>
        ) : (
          <form action={addActivityAction}>
            <input type="hidden" name="activityKey" value={activity.key} />
            <input type="hidden" name="back" value={back} />
            <button
              type="submit"
              className="min-h-11 rounded-full border border-brand-200 bg-brand-50 px-3.5 text-[11px] font-semibold text-brand-800"
            >
              Add to today
            </button>
          </form>
        )}
      </div>
    </li>
  );
}

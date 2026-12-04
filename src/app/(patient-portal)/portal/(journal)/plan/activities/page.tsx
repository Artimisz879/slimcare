import type { Metadata } from "next";
import Link from "next/link";
import { Search } from "lucide-react";
import { ActivityCard } from "@/components/portal/activity-cards";
import { PlanTabs } from "@/components/portal/plan-tabs";
import { loadPatientPageContext } from "@/lib/auth/patient-guards";
import {
  ACTIVITY_CATEGORIES,
  ACTIVITY_DIFFICULTIES,
  CATEGORY_LABELS,
  DIFFICULTY_LABELS,
  SAFETY_BASELINE,
  browseActivities,
  type ActivityCategoryKey,
  type ActivityDifficultyKey,
} from "@/modules/activities/catalog";
import { getPortalActivityOverview } from "@/modules/activities/service";
import { portalContextFromAuth } from "@/modules/portal/service";

export const metadata: Metadata = {
  title: "Activity library",
  robots: { index: false, follow: false },
};

function firstString(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

function asCategory(value: string): ActivityCategoryKey | null {
  return (ACTIVITY_CATEGORIES as readonly string[]).includes(value)
    ? (value as ActivityCategoryKey)
    : null;
}

function asDifficulty(value: string): ActivityDifficultyKey | null {
  return (ACTIVITY_DIFFICULTIES as readonly string[]).includes(value)
    ? (value as ActivityDifficultyKey)
    : null;
}

export default async function ActivitiesPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const auth = await loadPatientPageContext();
  const ctx = portalContextFromAuth(auth);
  const params = await searchParams;

  const query = firstString(params.q).trim().slice(0, 80);
  const category = asCategory(firstString(params.category));
  const difficulty = asDifficulty(firstString(params.difficulty));
  const notice = firstString(params.notice).slice(0, 160);

  const [overview, results] = await Promise.all([
    getPortalActivityOverview(ctx),
    Promise.resolve(browseActivities({ query, category, difficulty })),
  ]);

  const onToday = new Set(overview.today.map((row) => row.key));
  const back = "/portal/plan/activities";
  const filtered = Boolean(query || category || difficulty);

  return (
    <div>
      <h1 className="portal-hello text-2xl font-semibold tracking-tight text-slate-900">
        My plan
      </h1>
      <p className="mt-1 text-sm leading-6 text-slate-600">
        Gentle movement to choose from, alongside your clinic appointments.
      </p>
      <PlanTabs active="activities" />
      <p className="mt-1 text-sm leading-6 text-slate-600">
        Gentle, everyday movement you can do at home or nearby. Pick what suits
        you today — nothing here is a prescription, and your clinic&apos;s advice
        always comes first.
      </p>

      {notice ? (
        <p
          role="status"
          className="mt-4 rounded-xl border border-brand-100 bg-brand-50 px-4 py-3 text-sm text-brand-900"
        >
          {notice}
        </p>
      ) : null}

      <section className="card mt-4 flex items-center justify-between gap-3 p-4">
        <div>
          <p className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
            Today&apos;s movement
          </p>
          <p className="mt-1 text-sm font-semibold text-slate-900">
            {overview.summary.today.completed} done ·{" "}
            {overview.summary.today.planned} to do
          </p>
        </div>
        <p className="text-right text-[11px] leading-5 text-slate-500">
          {overview.summary.weekCompleted} this week
          <br />
          {overview.summary.monthCompleted} this month
        </p>
      </section>

      <form className="mt-4 flex flex-col gap-3" role="search">
        <label htmlFor="activity-search" className="sr-only">
          Search activities
        </label>
        <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2.5 shadow-sm focus-within:border-brand-400">
          <Search className="h-4 w-4 text-slate-400" aria-hidden="true" />
          <input
            id="activity-search"
            name="q"
            type="search"
            defaultValue={query}
            placeholder="Search walking, stretching, housework…"
            className="w-full border-0 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="sr-only" htmlFor="activity-category">
            Category
          </label>
          <select
            id="activity-category"
            name="category"
            defaultValue={category ?? ""}
            className="field-input text-sm"
          >
            <option value="">All categories</option>
            {ACTIVITY_CATEGORIES.map((key) => (
              <option key={key} value={key}>
                {CATEGORY_LABELS[key]}
              </option>
            ))}
          </select>
          <label className="sr-only" htmlFor="activity-difficulty">
            Difficulty
          </label>
          <select
            id="activity-difficulty"
            name="difficulty"
            defaultValue={difficulty ?? ""}
            className="field-input text-sm"
          >
            <option value="">Any effort</option>
            {ACTIVITY_DIFFICULTIES.map((key) => (
              <option key={key} value={key}>
                {DIFFICULTY_LABELS[key]}
              </option>
            ))}
          </select>
        </div>
        <div className="mt-1 flex items-center gap-2">
          <button type="submit" className="btn-primary flex-1">
            Show activities
          </button>
          {filtered ? (
            <Link
              href="/portal/plan/activities"
              className="btn-secondary flex-1 text-center"
            >
              Clear
            </Link>
          ) : null}
        </div>
      </form>

      <p className="mt-4 text-xs text-slate-500" role="status">
        {results.length} {results.length === 1 ? "activity" : "activities"}
        {filtered ? " match your filters" : " in the library"}
      </p>

      {results.length === 0 ? (
        <div className="card mt-3 px-5 py-10 text-center">
          <p className="text-sm font-semibold text-slate-900">
            Nothing matches that search
          </p>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            Try a simpler word, or clear the filters to see the whole library.
          </p>
        </div>
      ) : (
        <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {results.map((activity) => (
            <ActivityCard
              key={activity.key}
              activity={activity}
              onToday={onToday.has(activity.key)}
              back={back}
            />
          ))}
        </ul>
      )}

      <p className="mt-6 rounded-xl border border-slate-200 bg-white/60 px-4 py-3 text-[11px] leading-5 text-slate-500">
        {SAFETY_BASELINE}
      </p>
    </div>
  );
}

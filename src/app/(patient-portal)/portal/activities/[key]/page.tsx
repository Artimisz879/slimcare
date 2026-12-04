import { redirect } from "next/navigation";

/** Old activity detail URL → My Plan library detail. */
export default async function LegacyActivityDetailPage({
  params,
}: {
  params: Promise<{ key: string }>;
}) {
  const { key } = await params;
  redirect(`/portal/plan/activities/${encodeURIComponent(key)}`);
}

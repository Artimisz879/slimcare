import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { PhasePage } from "@/components/dashboard/phase-page";

export const metadata: Metadata = { title: "Subscription" };

async function Content({ params }: { params: Promise<{ clinicSlug: string }> }) {
  const { clinicSlug } = await params;
  return (
    <PhasePage
      clinicSlug={clinicSlug}
      title="Subscription"
      phase="Phase 7"
      description="Plans, trials, usage limits and the manual billing sandbox arrive in Phase 7. No payment is ever shown as captured without a real provider result."
    />
  );
}

export default function SubscriptionPage({
  params,
}: {
  params: Promise<{ clinicSlug: string }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content params={params} />
    </Suspense>
  );
}

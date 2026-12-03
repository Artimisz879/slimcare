import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { PhasePage } from "@/components/dashboard/phase-page";

export const metadata: Metadata = { title: "Appointments" };

async function Content({ params }: { params: Promise<{ clinicSlug: string }> }) {
  const { clinicSlug } = await params;
  return (
    <PhasePage
      clinicSlug={clinicSlug}
      title="Appointments"
      phase="Phase 6"
      description="Follow-up scheduling, appointment statuses and reminder records arrive in Phase 6. Reminders will link to tokenised destinations and never carry clinical detail."
    />
  );
}

export default function AppointmentsPage({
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

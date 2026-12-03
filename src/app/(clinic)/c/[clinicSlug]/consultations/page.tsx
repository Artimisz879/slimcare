import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { PhasePage } from "@/components/dashboard/phase-page";

export const metadata: Metadata = { title: "Consultations" };

async function Content({ params }: { params: Promise<{ clinicSlug: string }> }) {
  const { clinicSlug } = await params;
  return (
    <PhasePage
      clinicSlug={clinicSlug}
      title="Consultations"
      phase="Phase 5"
      description="The doctor workspace, consultation notes, assessments, treatment plans and amendment history arrive in Phase 5. Clinical access is permission-controlled and never granted by ownership alone."
    />
  );
}

export default function ConsultationsPage({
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

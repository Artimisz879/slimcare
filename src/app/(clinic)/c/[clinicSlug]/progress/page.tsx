import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { PhasePage } from "@/components/dashboard/phase-page";

export const metadata: Metadata = { title: "Progress monitoring" };

async function Content({ params }: { params: Promise<{ clinicSlug: string }> }) {
  const { clinicSlug } = await params;
  return (
    <PhasePage
      clinicSlug={clinicSlug}
      title="Progress monitoring"
      phase="Phase 6"
      description="Weight, height, BMI and other measurements, plus non-diagnostic trend charts, arrive in Phase 6. BMI will be calculated as kg/m² and clearly labelled as patient-reported data."
    />
  );
}

export default function ProgressPage({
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

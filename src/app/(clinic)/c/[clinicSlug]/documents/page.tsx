import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { PhasePage } from "@/components/dashboard/phase-page";

export const metadata: Metadata = { title: "Documents" };

async function Content({ params }: { params: Promise<{ clinicSlug: string }> }) {
  const { clinicSlug } = await params;
  return (
    <PhasePage
      clinicSlug={clinicSlug}
      title="Documents"
      phase="Phase 4"
      description="Private patient document uploads, access-controlled downloads and scan status arrive in Phase 4. Files are never served from public URLs."
    />
  );
}

export default function DocumentsPage({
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

import { Suspense, type ReactNode } from "react";
import { BrandMark } from "@/components/brand/brand-mark";
import { ClinicShell } from "@/components/dashboard/clinic-shell";
import { TenantAccessError } from "@/components/dashboard/tenant-access-error";
import { loadTenantContext } from "@/lib/auth/page-context";
import { ROLE_LABELS } from "@/lib/auth/roles";

interface ClinicLayoutProps {
  children: ReactNode;
  params: Promise<{ clinicSlug: string }>;
}

function LayoutFallback() {
  return (
    <div className="min-h-screen bg-canvas">
      <div className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-72 lg:flex-col lg:border-r lg:border-slate-200/80 lg:bg-white">
        <div className="flex h-16 items-center border-b border-slate-100 px-5">
          <BrandMark />
        </div>
        <div className="animate-pulse space-y-3 px-5 py-6">
          {Array.from({ length: 9 }).map((_, index) => (
            <div key={index} className="h-6 rounded bg-slate-100" />
          ))}
        </div>
      </div>
      <div className="lg:pl-72">
        <div className="h-16 border-b border-slate-200/80 bg-white" />
        <div className="mx-auto w-full max-w-7xl animate-pulse px-4 py-8 sm:px-6 lg:px-8">
          <div className="h-8 w-56 rounded bg-slate-200/70" />
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="card h-28" />
            <div className="card h-28" />
            <div className="card h-28" />
            <div className="card h-28" />
          </div>
        </div>
      </div>
    </div>
  );
}

async function ClinicLayoutInner({ children, params }: ClinicLayoutProps) {
  const { clinicSlug } = await params;
  const result = await loadTenantContext(clinicSlug);

  if (!result.ok) {
    return (
      <div className="mx-auto w-full max-w-3xl px-6 py-10">
        <BrandMark />
        <div className="mt-8">
          <TenantAccessError error={result.error} />
        </div>
      </div>
    );
  }

  const { ctx } = result;

  return (
    <ClinicShell
      clinicSlug={ctx.clinicSlug}
      clinicName={ctx.clinicName}
      userName={ctx.userName}
      roleLabel={ROLE_LABELS[ctx.role] ?? ctx.role}
      permissions={ctx.permissions}
    >
      {children}
    </ClinicShell>
  );
}

export default function ClinicLayout(props: ClinicLayoutProps) {
  return (
    <Suspense fallback={<LayoutFallback />}>
      <ClinicLayoutInner {...props} />
    </Suspense>
  );
}

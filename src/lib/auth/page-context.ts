import { connection } from "next/server";
import { redirect } from "next/navigation";
import {
  isAuthError,
  UnauthenticatedError,
  type AuthError,
} from "./errors";
import { requireTenant, type TenantContext } from "./guards";

export type TenantPageResult =
  | { ok: true; ctx: TenantContext }
  | { ok: false; error: AuthError };

/**
 * Page-level tenant resolver. Unauthenticated visitors are redirected to the
 * clinic login; known clinics without membership or with an inactive
 * membership render an access card instead of leaking existence.
 */
export async function loadTenantContext(
  clinicSlug: string,
): Promise<TenantPageResult> {
  // Opt the route out of prerendering before reading cookies or the clock.
  // Cache Components otherwise flags `new Date()` inside session validation.
  await connection();
  try {
    const ctx = await requireTenant(clinicSlug);
    return { ok: true, ctx };
  } catch (error) {
    if (error instanceof UnauthenticatedError) {
      redirect("/login");
    }
    if (isAuthError(error)) {
      return { ok: false, error };
    }
    throw error;
  }
}

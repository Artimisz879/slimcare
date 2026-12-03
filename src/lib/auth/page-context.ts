import { cache } from "react";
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
 *
 * `cache()` memoises the call for the lifetime of ONE request render only. The
 * clinic layout and the page both need the same session + clinic + membership,
 * so without this they each re-query all three. This is deliberately not a
 * cross-request cache: authorization and permission decisions are always
 * re-evaluated for every request. Session revocation, membership suspension,
 * role changes and permission grants therefore take effect on the very next
 * navigation, exactly as before. (Do not swap this for `unstable_cache`.)
 */
export const loadTenantContext = cache(
  async (clinicSlug: string): Promise<TenantPageResult> => {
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
  },
);

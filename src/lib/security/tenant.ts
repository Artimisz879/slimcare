import { recordSecurityEvent } from "@/lib/auth/security-log";
import { writeAuditLog } from "./audit";

export interface TenantViolationInput {
  actorUserId: string;
  /** The clinic the actor is actually authorised for. */
  actorClinicId: string;
  /** The clinic id that was supplied by the request/URL/body. */
  attemptedClinicId: string;
  resourceType: string;
  resourceId?: string | null;
  requestId?: string | null;
  ipHash?: string | null;
}

/**
 * Records a blocked cross-clinic attempt. ARCHITECTURE §3.2 and Scenario D
 * require both a security event and an audit row, without leaking whether the
 * other clinic record exists.
 */
export async function recordTenantViolation(
  input: TenantViolationInput,
): Promise<void> {
  await Promise.all([
    recordSecurityEvent({
      eventType: "PERMISSION_DENIED",
      severity: "HIGH",
      description: "Cross-clinic access attempt blocked",
      userId: input.actorUserId,
      clinicId: input.actorClinicId,
      metadata: {
        attemptedClinicId: input.attemptedClinicId,
        resourceType: input.resourceType,
        resourceId: input.resourceId ?? null,
      },
    }),
    writeAuditLog({
      clinicId: input.actorClinicId,
      actorUserId: input.actorUserId,
      action: "security.cross_clinic_access_denied",
      entityType: input.resourceType,
      entityId: input.resourceId ?? null,
      summary: "Blocked cross-clinic access attempt",
      changes: {
        attemptedClinicId: input.attemptedClinicId,
        resourceType: input.resourceType,
      },
      requestId: input.requestId ?? null,
      ipHash: input.ipHash ?? null,
    }),
  ]);
}

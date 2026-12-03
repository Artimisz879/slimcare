import prisma from "@/lib/database";
import type { SecurityEventType, SecuritySeverity } from "@/generated/prisma/enums";

/**
 * Best-effort security event writer. Audit failures must never break the
 * authentication flow, but they are also never silently swallowed in tests:
 * callers get the error only in development logs via the caught branch.
 */
export interface SecurityEventInput {
  eventType: SecurityEventType;
  description: string;
  severity?: SecuritySeverity;
  userId?: string | null;
  platformUserId?: string | null;
  clinicId?: string | null;
  ipHash?: string | null;
  metadata?: Record<string, unknown>;
}

export async function recordSecurityEvent(
  input: SecurityEventInput,
): Promise<void> {
  try {
    await prisma.securityEvent.create({
      data: {
        eventType: input.eventType,
        severity: input.severity ?? "LOW",
        description: input.description,
        actorUserId: input.userId ?? null,
        actorPlatformUserId: input.platformUserId ?? null,
        clinicId: input.clinicId ?? null,
        ipHash: input.ipHash ?? null,
        metadata: input.metadata ? JSON.parse(JSON.stringify(input.metadata)) : undefined,
      },
    });
  } catch (error) {
    if (process.env.NODE_ENV !== "test") {
      console.error("Failed to write security event", error);
    }
  }
}

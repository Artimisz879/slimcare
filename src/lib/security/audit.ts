import prisma from "@/lib/database";

type JsonValueRecord = { [key: string]: JsonValueRecordValue };
type JsonValueRecordValue =
  | string
  | number
  | boolean
  | null
  | JsonValueRecord
  | JsonValueRecordValue[];

/**
 * Append-only audit writer (ARCHITECTURE §3.2, §10).
 *
 * Mutations call this inside the same transaction as the change where possible.
 * `changes` must never contain passwords, raw tokens, full ID numbers or
 * clinical values; callers pass field names / non-sensitive summaries only.
 */
export interface AuditLogInput {
  clinicId?: string | null;
  actorUserId?: string | null;
  actorPlatformUserId?: string | null;
  actorPatientAccountId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  patientId?: string | null;
  summary?: string | null;
  changes?: Record<string, unknown> | null;
  requestId?: string | null;
  ipHash?: string | null;
  userAgentHash?: string | null;
}

function jsonValue(
  value: Record<string, unknown> | null | undefined,
): JsonValueRecord | undefined {
  if (!value) {
    return undefined;
  }
  // Prisma's Json input type rejects readonly/class instances; a JSON round
  // trip also guarantees no undefined nested values reach the database.
  return JSON.parse(JSON.stringify(value)) as JsonValueRecord;
}

export async function writeAuditLog(input: AuditLogInput): Promise<void> {
  await prisma.auditLog.create({
    data: {
      clinicId: input.clinicId ?? null,
      actorUserId: input.actorUserId ?? null,
      actorPlatformUserId: input.actorPlatformUserId ?? null,
      actorPatientAccountId: input.actorPatientAccountId ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      patientId: input.patientId ?? null,
      summary: input.summary ?? null,
      changes: jsonValue(input.changes),
      requestId: input.requestId ?? null,
      ipHash: input.ipHash ?? null,
      userAgentHash: input.userAgentHash ?? null,
    },
  });
}

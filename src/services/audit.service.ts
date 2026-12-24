import { Types } from "mongoose";
import { AuditLog } from "@/models";
import type { UserRole } from "@/types";

export interface WriteAuditInput {
  organizationId?: string | null;
  branchId?: string | null;
  actorId?: string | null;
  actorName: string;
  actorRole: UserRole | "SYSTEM";
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
  metadata?: Record<string, unknown>;
}

export async function writeAuditLog(input: WriteAuditInput): Promise<void> {
  try {
    await AuditLog.create({
      organizationId:
        input.organizationId && Types.ObjectId.isValid(input.organizationId)
          ? new Types.ObjectId(input.organizationId)
          : null,
      branchId:
        input.branchId && Types.ObjectId.isValid(input.branchId)
          ? new Types.ObjectId(input.branchId)
          : null,
      actorId:
        input.actorId && Types.ObjectId.isValid(input.actorId)
          ? new Types.ObjectId(input.actorId)
          : null,
      actorName: input.actorName,
      actorRole: input.actorRole,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      summary: input.summary,
      metadata: input.metadata ?? {},
    });
  } catch (err) {
    console.error("[AuditLog] Failed to record event:", err);
  }
}

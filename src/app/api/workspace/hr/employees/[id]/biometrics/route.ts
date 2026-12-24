import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { handleApiError, HttpError, requireOrgAdminWithModule } from "@/lib/tenant";
import { biometricEnrollSchema } from "@/lib/validators-stage3";
import { encryptBiometricVector } from "@/lib/biometric-crypto";
import { BiometricEnrollment, Employee } from "@/models";
import { writeAuditLog } from "@/services/audit.service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireOrgAdminWithModule(["employees", "attendance"]);
    await connectDB();

    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "Invalid employee ID.", "INVALID_ID");
    }

    const body = await request.json();
    const parsed = biometricEnrollSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid biometric enrollment payload.",
        "VALIDATION_ERROR"
      );
    }

    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const emp = await Employee.findOne({
      _id: new Types.ObjectId(id),
      organizationId: orgObjId,
    }).lean();
    if (!emp) {
      throw new HttpError(404, "Employee not found.", "NOT_FOUND");
    }

    // Encrypt template at rest with AES-256-GCM; raw camera images are never transmitted or stored
    const encrypted = encryptBiometricVector(parsed.data.vector);
    const now = new Date();

    await BiometricEnrollment.findOneAndUpdate(
      { organizationId: orgObjId, employeeId: emp._id },
      {
        $set: {
          consentGiven: true,
          consentAt: now,
          encryptedTemplate: encrypted.ciphertext,
          iv: encrypted.iv,
          authTag: encrypted.authTag,
          algorithm: "ozorko-local-face-v1",
          enrolledBy: new Types.ObjectId(ctx.user.id),
          enrolledByName: ctx.user.name,
        },
      },
      { upsert: true, new: true }
    );

    await writeAuditLog({
      organizationId: ctx.organizationId,
      branchId: emp.branchId.toString(),
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "BIOMETRIC_ENROLLED",
      entityType: "BiometricEnrollment",
      entityId: emp._id.toString(),
      summary: `Enrolled encrypted face template for ${emp.fullName} (${emp.employeeCode}) with explicit consent.`,
    });

    return NextResponse.json({
      enrolled: true,
      enrolledAt: now.toISOString(),
      enrolledByName: ctx.user.name,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireOrgAdminWithModule(["employees", "attendance"]);
    await connectDB();

    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "Invalid employee ID.", "INVALID_ID");
    }

    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const emp = await Employee.findOne({
      _id: new Types.ObjectId(id),
      organizationId: orgObjId,
    }).lean();
    if (!emp) {
      throw new HttpError(404, "Employee not found.", "NOT_FOUND");
    }

    await BiometricEnrollment.deleteOne({
      organizationId: orgObjId,
      employeeId: emp._id,
    });

    await writeAuditLog({
      organizationId: ctx.organizationId,
      branchId: emp.branchId.toString(),
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "BIOMETRIC_REMOVED",
      entityType: "BiometricEnrollment",
      entityId: emp._id.toString(),
      summary: `Removed face verification enrollment for ${emp.fullName} (${emp.employeeCode}).`,
    });

    return NextResponse.json({ enrolled: false });
  } catch (err) {
    return handleApiError(err);
  }
}

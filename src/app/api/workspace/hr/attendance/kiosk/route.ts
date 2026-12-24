import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  HttpError,
  requireModuleAccess,
  resolveAuthorizedBranchId,
} from "@/lib/tenant";
import { kioskVerifySchema } from "@/lib/validators-stage3";
import { verifyKioskFaceAndRecordAttendance } from "@/services/hr.service";

export async function POST(request: Request) {
  try {
    const ctx = await requireModuleAccess("attendance", "canView");
    await connectDB();

    const body = await request.json();
    const parsed = kioskVerifySchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid verification payload.",
        "VALIDATION_ERROR"
      );
    }

    const branchId = await resolveAuthorizedBranchId(ctx, parsed.data.branchId);
    const result = await verifyKioskFaceAndRecordAttendance(ctx, {
      employeeCode: parsed.data.employeeCode,
      branchId,
      vector: parsed.data.vector,
    });

    return NextResponse.json(result, { status: result.matched ? 200 : 401 });
  } catch (err) {
    return handleApiError(err);
  }
}

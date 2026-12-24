import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { handleApiError, requireSuperAdmin } from "@/lib/tenant";
import { getSuperAdminOverviewData } from "@/services/dashboard.service";

export async function GET() {
  try {
    await requireSuperAdmin();
    await connectDB();
    const data = await getSuperAdminOverviewData();
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}

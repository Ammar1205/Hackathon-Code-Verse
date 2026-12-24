import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { handleApiError } from "@/lib/tenant";
import { getPublicMenuData } from "@/services/digital-menu.service";

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const { searchParams } = new URL(request.url);
    const tableNumber = searchParams.get("table");
    const branchCode = searchParams.get("branch");

    await connectDB();
    const data = await getPublicMenuData(slug, tableNumber, branchCode);
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}

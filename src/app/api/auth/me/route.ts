import { NextResponse } from "next/server";
import { getSessionUser, handleApiError } from "@/lib/tenant";

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ user: null }, { status: 401 });
    }
    return NextResponse.json({ user });
  } catch (err) {
    return handleApiError(err);
  }
}

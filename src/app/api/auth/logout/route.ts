import { NextResponse } from "next/server";
import { clearSessionCookies } from "@/lib/auth";
import { getSessionUser, handleApiError } from "@/lib/tenant";
import { writeAuditLog } from "@/services/audit.service";

export async function POST() {
  try {
    const user = await getSessionUser();
    if (user) {
      await writeAuditLog({
        organizationId: user.organizationId,
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: "USER_LOGOUT",
        entityType: "User",
        entityId: user.id,
        summary: `${user.name} signed out.`,
      });
    }
    await clearSessionCookies();
    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}

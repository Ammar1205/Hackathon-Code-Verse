import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { handleApiError, HttpError, requireSuperAdmin } from "@/lib/tenant";
import { ALL_MODULE_IDS } from "@/config/modules";
import { Organization } from "@/models";
import { setOrganizationModules } from "@/services/module.service";
import { ensureDefaultChartOfAccounts } from "@/services/finance.service";
import { writeAuditLog } from "@/services/audit.service";
import type { ModuleId } from "@/types";

const modulesBodySchema = z.object({
  enabledModules: z.array(z.enum(ALL_MODULE_IDS as [string, ...string[]])),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireSuperAdmin();
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "Invalid organization ID.", "INVALID_ID");
    }

    const body = await request.json();
    const parsed = modulesBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        "Invalid module list provided.",
        "VALIDATION_ERROR"
      );
    }

    await connectDB();
    const org = await Organization.findById(id).lean();
    if (!org) {
      throw new HttpError(404, "Organization not found.", "NOT_FOUND");
    }

    const enabledModules = await setOrganizationModules(
      id,
      parsed.data.enabledModules as ModuleId[],
      admin.id
    );

    if (
      enabledModules.includes("transactions") ||
      enabledModules.includes("chart_of_accounts")
    ) {
      await ensureDefaultChartOfAccounts(id);
    }

    await writeAuditLog({
      organizationId: id,
      actorId: admin.id,
      actorName: admin.name,
      actorRole: admin.role,
      action: "MODULES_UPDATED",
      entityType: "OrganizationModule",
      entityId: id,
      summary: `Updated enabled modules for "${org.name}" (${enabledModules.length} active).`,
    });

    return NextResponse.json({ enabledModules });
  } catch (err) {
    return handleApiError(err);
  }
}

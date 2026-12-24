import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { handleApiError, HttpError, requireSuperAdmin } from "@/lib/tenant";
import { createOrganizationWizardSchema } from "@/lib/validators";
import {
  Branch,
  BrandingSettings,
  Organization,
  OrganizationModule,
  User,
} from "@/models";
import { createOrganizationWithSetup } from "@/services/organization.service";

export async function GET(request: Request) {
  try {
    await requireSuperAdmin();
    await connectDB();

    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search")?.trim();
    const businessType = searchParams.get("businessType");
    const status = searchParams.get("status");

    const filter: Record<string, unknown> = {};
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: "i" } },
        { slug: { $regex: search, $options: "i" } },
        { ownerName: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
      ];
    }
    if (businessType && businessType !== "ALL") {
      filter.businessType = businessType;
    }
    if (status && status !== "ALL") {
      filter.status = status;
    }

    const orgs = await Organization.find(filter)
      .sort({ createdAt: -1 })
      .lean();
    const orgIds = orgs.map((o) => o._id);

    const [branchCounts, userCounts, moduleDocs, brandingDocs] =
      await Promise.all([
        Branch.aggregate([
          { $match: { organizationId: { $in: orgIds } } },
          { $group: { _id: "$organizationId", count: { $sum: 1 } } },
        ]),
        User.aggregate([
          { $match: { organizationId: { $in: orgIds } } },
          { $group: { _id: "$organizationId", count: { $sum: 1 } } },
        ]),
        OrganizationModule.find({
          organizationId: { $in: orgIds },
          enabled: true,
        }).lean(),
        BrandingSettings.find({ organizationId: { $in: orgIds } })
          .select("organizationId logoUrl primaryColor useCustomTheme")
          .lean(),
      ]);

    const branchMap = new Map(branchCounts.map((b) => [b._id.toString(), b.count]));
    const userMap = new Map(userCounts.map((u) => [u._id.toString(), u.count]));
    const modulesMap = new Map<string, string[]>();
    for (const m of moduleDocs) {
      const k = m.organizationId.toString();
      const arr = modulesMap.get(k) ?? [];
      arr.push(m.moduleId);
      modulesMap.set(k, arr);
    }
    const brandingMap = new Map(
      brandingDocs.map((b) => [b.organizationId.toString(), b])
    );

    return NextResponse.json({
      organizations: orgs.map((org) => {
        const id = org._id.toString();
        const brand = brandingMap.get(id);
        return {
          id,
          name: org.name,
          slug: org.slug,
          businessType: org.businessType,
          ownerName: org.ownerName,
          email: org.email,
          phone: org.phone,
          address: org.address,
          currency: org.currency,
          timezone: org.timezone,
          status: org.status,
          isDemo: org.isDemo,
          logoUrl: brand?.logoUrl ?? org.logoUrl ?? null,
          primaryColor: brand?.useCustomTheme ? brand.primaryColor : "#159A80",
          branchesCount: branchMap.get(id) ?? 0,
          usersCount: userMap.get(id) ?? 0,
          enabledModules: modulesMap.get(id) ?? [],
          createdAt: org.createdAt.toISOString(),
          updatedAt: org.updatedAt.toISOString(),
        };
      }),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireSuperAdmin();
    const body = await request.json();
    const parsed = createOrganizationWizardSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid organization data.",
        "VALIDATION_ERROR"
      );
    }

    await connectDB();
    const result = await createOrganizationWithSetup(parsed.data, admin);

    return NextResponse.json(
      {
        organizationId: result.organization._id.toString(),
        slug: result.organization.slug,
        adminUser: result.adminUser,
        enabledModules: result.enabledModules,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}

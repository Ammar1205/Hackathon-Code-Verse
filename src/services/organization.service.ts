import { Types } from "mongoose";
import {
  Branch,
  BrandingSettings,
  Department,
  Organization,
  OrganizationModule,
  User,
} from "@/models";
import { hashPassword } from "@/lib/auth";
import { HttpError } from "@/lib/tenant";
import { deriveBrandTokens, DEFAULT_BRANDING } from "@/config/theme";
import { setOrganizationModules } from "@/services/module.service";
import { writeAuditLog } from "@/services/audit.service";
import type { ModuleId, SessionUser } from "@/types";
import type { z } from "zod";
import type { createOrganizationWizardSchema } from "@/lib/validators";

export type CreateOrganizationInput = z.infer<
  typeof createOrganizationWizardSchema
>;

export async function createOrganizationWithSetup(
  input: CreateOrganizationInput,
  actor: SessionUser,
  options?: { isDemo?: boolean }
) {
  const existingSlug = await Organization.findOne({
    slug: input.slug.toLowerCase(),
  }).lean();
  if (existingSlug) {
    throw new HttpError(
      409,
      `Organization code "${input.slug}" is already in use.`,
      "DUPLICATE_SLUG"
    );
  }

  const existingUser = await User.findOne({
    $or: [
      { username: input.adminUsername.toLowerCase() },
      { email: input.adminEmail.toLowerCase() },
    ],
  }).lean();
  if (existingUser) {
    throw new HttpError(
      409,
      "An account with this admin username or email already exists.",
      "DUPLICATE_USER"
    );
  }

  const org = await Organization.create({
    name: input.name,
    slug: input.slug.toLowerCase(),
    businessType: input.businessType,
    ownerName: input.ownerName,
    email: input.email.toLowerCase(),
    phone: input.phone,
    address: input.address || "",
    logoUrl: input.logoUrl ?? null,
    currency: input.currency.toUpperCase(),
    timezone: input.timezone,
    status: "ACTIVE",
    isDemo: options?.isDemo ?? false,
  });

  const branch = await Branch.create({
    organizationId: org._id,
    name: input.defaultBranchName || "Main Branch",
    code: (input.defaultBranchCode || "MAIN").toUpperCase(),
    address: input.address || "",
    phone: input.phone,
    email: input.email.toLowerCase(),
    status: "ACTIVE",
    isDefault: true,
  });

  const tokens = deriveBrandTokens(
    input.primaryColor || DEFAULT_BRANDING.primaryColor,
    input.secondaryColor || DEFAULT_BRANDING.secondaryColor
  );

  await BrandingSettings.create({
    organizationId: org._id,
    useCustomTheme: Boolean(input.useCustomTheme),
    logoUrl: input.logoUrl ?? null,
    primaryColor: tokens.primary,
    primaryDarkColor: tokens.primaryDark,
    secondaryColor: tokens.secondary,
    softAccentColor: tokens.softAccentLight,
    extractedColors: input.extractedColors || [],
    updatedBy: Types.ObjectId.isValid(actor.id)
      ? new Types.ObjectId(actor.id)
      : null,
  });

  const enabledModules = await setOrganizationModules(
    org._id.toString(),
    input.enabledModules as ModuleId[],
    actor.id
  );

  const passwordHash = await hashPassword(input.adminPassword);

  const adminUser = await User.create({
    name: input.adminName,
    username: input.adminUsername.toLowerCase(),
    email: input.adminEmail.toLowerCase(),
    passwordHash,
    role: "ADMIN",
    organizationId: org._id,
    branchIds: [branch._id],
    status: "ACTIVE",
  });

  await writeAuditLog({
    organizationId: org._id.toString(),
    branchId: branch._id.toString(),
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: "ORGANIZATION_CREATED",
    entityType: "Organization",
    entityId: org._id.toString(),
    summary: `Created organization "${org.name}" with ${enabledModules.length} enabled modules and admin "${adminUser.username}".`,
  });

  return {
    organization: org,
    defaultBranch: branch,
    adminUser: {
      id: adminUser._id.toString(),
      name: adminUser.name,
      username: adminUser.username,
      email: adminUser.email,
      role: adminUser.role,
    },
    enabledModules,
  };
}

export async function getOrganizationDetail(orgId: string) {
  if (!Types.ObjectId.isValid(orgId)) {
    throw new HttpError(400, "Invalid organization ID.", "INVALID_ID");
  }

  const org = await Organization.findById(orgId).lean();
  if (!org) {
    throw new HttpError(404, "Organization not found.", "NOT_FOUND");
  }

  const [branches, departments, users, moduleDocs, brandingDoc] =
    await Promise.all([
      Branch.find({ organizationId: org._id }).sort({ isDefault: -1, createdAt: 1 }).lean(),
      Department.find({ organizationId: org._id }).sort({ createdAt: -1 }).lean(),
      User.find({ organizationId: org._id })
        .select("-passwordHash")
        .sort({ role: 1, createdAt: -1 })
        .lean(),
      OrganizationModule.find({ organizationId: org._id, enabled: true }).lean(),
      BrandingSettings.findOne({ organizationId: org._id }).lean(),
    ]);

  return {
    organization: {
      id: org._id.toString(),
      name: org.name,
      slug: org.slug,
      businessType: org.businessType,
      ownerName: org.ownerName,
      email: org.email,
      phone: org.phone,
      address: org.address,
      logoUrl: brandingDoc?.logoUrl ?? org.logoUrl ?? null,
      currency: org.currency,
      timezone: org.timezone,
      status: org.status,
      isDemo: org.isDemo,
      createdAt: org.createdAt.toISOString(),
      updatedAt: org.updatedAt.toISOString(),
    },
    enabledModules: moduleDocs.map((m) => m.moduleId),
    branding: brandingDoc
      ? {
          useCustomTheme: brandingDoc.useCustomTheme,
          logoUrl: brandingDoc.logoUrl ?? org.logoUrl ?? null,
          primaryColor: brandingDoc.primaryColor,
          primaryDarkColor: brandingDoc.primaryDarkColor,
          secondaryColor: brandingDoc.secondaryColor,
          softAccentColor: brandingDoc.softAccentColor,
          extractedColors: brandingDoc.extractedColors,
        }
      : { ...DEFAULT_BRANDING, logoUrl: org.logoUrl ?? null },
    branches: branches.map((b) => ({
      id: b._id.toString(),
      organizationId: b.organizationId.toString(),
      name: b.name,
      code: b.code,
      address: b.address,
      phone: b.phone,
      email: b.email,
      status: b.status,
      isDefault: b.isDefault,
      createdAt: b.createdAt.toISOString(),
      updatedAt: b.updatedAt.toISOString(),
    })),
    departmentsCount: departments.length,
    users: users.map((u) => ({
      id: u._id.toString(),
      name: u.name,
      username: u.username,
      email: u.email ?? "",
      role: u.role,
      status: u.status,
      branchIds: (u.branchIds || []).map((id) => id.toString()),
      employeeRefId: u.employeeRefId ?? null,
      lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
      createdAt: u.createdAt.toISOString(),
    })),
  };
}

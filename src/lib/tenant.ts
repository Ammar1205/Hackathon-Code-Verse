import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import {
  ACTIVE_ORG_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "@/lib/auth";
import {
  Branch,
  BrandingSettings,
  Organization,
  OrganizationModule,
  User,
  UserModuleAccess,
} from "@/models";
import {
  ADMIN_CORE_MODULES,
  ALL_MODULE_IDS,
  isValidModuleId,
} from "@/config/modules";
import { DEFAULT_BRANDING } from "@/config/theme";
import {
  defaultOrderTypesForBusiness,
  type BrandingPalette,
  type BusinessType,
  type ModuleActionPermissions,
  type ModuleId,
  type OrderType,
  type SessionUser,
  type UserRole,
} from "@/types";

export class HttpError extends Error {
  status: number;
  code: string;

  constructor(status: number, message: string, code = "ERROR") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function handleApiError(err: unknown) {
  if (err instanceof HttpError) {
    return NextResponse.json(
      { error: err.message, code: err.code },
      { status: err.status }
    );
  }
  if (err instanceof Error && err.message.startsWith("Invalid environment")) {
    return NextResponse.json(
      {
        error:
          "Database or authentication environment is not configured. Check .env.local.",
        code: "ENV_NOT_CONFIGURED",
      },
      { status: 503 }
    );
  }
  const mongoErr = err as { code?: number; keyValue?: Record<string, unknown> };
  if (mongoErr && mongoErr.code === 11000) {
    const field = mongoErr.keyValue
      ? Object.keys(mongoErr.keyValue).join(", ")
      : "value";
    return NextResponse.json(
      {
        error: `A duplicate record already exists (${field}).`,
        code: "DUPLICATE_KEY",
      },
      { status: 409 }
    );
  }
  console.error("[Ozorko API Error]", err);
  return NextResponse.json(
    { error: "An unexpected server error occurred.", code: "INTERNAL_ERROR" },
    { status: 500 }
  );
}

/**
 * Loads and validates the current authenticated user from the HTTP-only session cookie.
 * Always checks MongoDB so deactivated accounts or rotated tokens are immediately rejected.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const payload = await verifySessionToken(token);
  if (!payload || !Types.ObjectId.isValid(payload.sub)) return null;

  await connectDB();
  const user = await User.findById(payload.sub).lean();
  if (!user) return null;
  if (user.status !== "ACTIVE") return null;
  if ((user.tokenVersion ?? 0) !== payload.tokenVersion) return null;

  if (user.role !== "SUPER_ADMIN") {
    if (!user.organizationId) return null;
    const org = await Organization.findById(user.organizationId)
      .select("status")
      .lean();
    if (!org || org.status !== "ACTIVE") return null;
  }

  return {
    id: user._id.toString(),
    name: user.name,
    username: user.username,
    email: user.email,
    role: user.role,
    organizationId: user.organizationId ? user.organizationId.toString() : null,
    branchIds: (user.branchIds || []).map((id) => id.toString()),
    status: user.status,
    employeeRefId: user.employeeRefId ?? null,
  };
}

export async function requireSession(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    throw new HttpError(401, "Authentication required.", "UNAUTHORIZED");
  }
  return user;
}

export async function requireRole(allowed: UserRole[]): Promise<SessionUser> {
  const user = await requireSession();
  if (!allowed.includes(user.role)) {
    throw new HttpError(
      403,
      "You do not have permission to perform this action.",
      "FORBIDDEN"
    );
  }
  return user;
}

export async function requireSuperAdmin(): Promise<SessionUser> {
  return requireRole(["SUPER_ADMIN"]);
}

export interface TenantContext {
  user: SessionUser;
  organizationId: string;
  organization: {
    id: string;
    name: string;
    slug: string;
    businessType: string;
    ownerName: string;
    email: string;
    phone: string;
    address: string;
    logoUrl: string | null;
    currency: string;
    timezone: string;
    status: string;
    isDemo: boolean;
    allowedOrderTypes: OrderType[];
  };
  branding: BrandingPalette;
  orgEnabledModules: ModuleId[];
  effectiveModules: ModuleId[];
  modulePermissions: Partial<Record<ModuleId, ModuleActionPermissions>>;
  isSuperAdminInspecting: boolean;
}

/**
 * Resolves the authoritative tenant context for the authenticated session.
 * NEVER trusts organizationId supplied by client request bodies or query params.
 */
export async function requireTenantContext(): Promise<TenantContext> {
  const user = await requireSession();
  await connectDB();

  let targetOrgId: string | null = null;
  let isSuperAdminInspecting = false;

  if (user.role === "SUPER_ADMIN") {
    const cookieStore = await cookies();
    const activeOrgCookie = cookieStore.get(ACTIVE_ORG_COOKIE_NAME)?.value;
    if (activeOrgCookie && Types.ObjectId.isValid(activeOrgCookie)) {
      targetOrgId = activeOrgCookie;
      isSuperAdminInspecting = true;
    }
  } else {
    targetOrgId = user.organizationId;
  }

  if (!targetOrgId || !Types.ObjectId.isValid(targetOrgId)) {
    throw new HttpError(
      403,
      user.role === "SUPER_ADMIN"
        ? "Select an organization workspace first."
        : "No organization is assigned to your account.",
      "NO_TENANT_CONTEXT"
    );
  }

  const org = await Organization.findById(targetOrgId).lean();
  if (!org) {
    throw new HttpError(404, "Organization not found.", "ORG_NOT_FOUND");
  }

  if (user.role !== "SUPER_ADMIN" && org.status !== "ACTIVE") {
    throw new HttpError(
      403,
      "This organization is currently inactive.",
      "ORG_INACTIVE"
    );
  }

  const [orgModuleDocs, brandingDoc] = await Promise.all([
    OrganizationModule.find({
      organizationId: org._id,
      enabled: true,
    }).lean(),
    BrandingSettings.findOne({ organizationId: org._id }).lean(),
  ]);

  const orgEnabledSet = new Set<ModuleId>();
  for (const doc of orgModuleDocs) {
    if (isValidModuleId(doc.moduleId)) {
      orgEnabledSet.add(doc.moduleId);
    }
  }
  const orgEnabledModules = Array.from(orgEnabledSet);

  const modulePermissions: Partial<Record<ModuleId, ModuleActionPermissions>> =
    {};
  let effectiveModules: ModuleId[] = [];

  if (user.role === "SUPER_ADMIN" || user.role === "ADMIN") {
    const combined = new Set<ModuleId>([...orgEnabledModules, ...ADMIN_CORE_MODULES]);
    effectiveModules = Array.from(combined);
    for (const modId of effectiveModules) {
      modulePermissions[modId] = {
        canView: true,
        canCreate: true,
        canEdit: true,
        canDelete: true,
        canApprove: true,
      };
    }
  } else {
    const userAccessDocs = await UserModuleAccess.find({
      organizationId: org._id,
      userId: new Types.ObjectId(user.id),
      canView: true,
    }).lean();

    const allowed: ModuleId[] = [];
    for (const doc of userAccessDocs) {
      if (isValidModuleId(doc.moduleId) && orgEnabledSet.has(doc.moduleId)) {
        allowed.push(doc.moduleId);
        modulePermissions[doc.moduleId] = {
          canView: doc.canView,
          canCreate: doc.canCreate,
          canEdit: doc.canEdit,
          canDelete: doc.canDelete,
          canApprove: doc.canApprove,
        };
      }
    }
    effectiveModules = allowed;
  }

  const branding: BrandingPalette = brandingDoc
    ? {
        useCustomTheme: brandingDoc.useCustomTheme,
        logoUrl: brandingDoc.logoUrl ?? org.logoUrl ?? null,
        primaryColor: brandingDoc.primaryColor || DEFAULT_BRANDING.primaryColor,
        primaryDarkColor:
          brandingDoc.primaryDarkColor || DEFAULT_BRANDING.primaryDarkColor,
        secondaryColor:
          brandingDoc.secondaryColor || DEFAULT_BRANDING.secondaryColor,
        softAccentColor:
          brandingDoc.softAccentColor || DEFAULT_BRANDING.softAccentColor,
        extractedColors: brandingDoc.extractedColors || [],
      }
    : {
        ...DEFAULT_BRANDING,
        logoUrl: org.logoUrl ?? null,
      };

  const allowedOrderTypes: OrderType[] =
    org.allowedOrderTypes && org.allowedOrderTypes.length > 0
      ? org.allowedOrderTypes
      : defaultOrderTypesForBusiness(org.businessType as BusinessType);

  return {
    user,
    organizationId: org._id.toString(),
    organization: {
      id: org._id.toString(),
      name: org.name,
      slug: org.slug,
      businessType: org.businessType,
      ownerName: org.ownerName,
      email: org.email,
      phone: org.phone,
      address: org.address,
      logoUrl: branding.logoUrl,
      currency: org.currency,
      timezone: org.timezone,
      status: org.status,
      isDemo: org.isDemo,
      allowedOrderTypes,
    },
    branding,
    orgEnabledModules,
    effectiveModules,
    modulePermissions,
    isSuperAdminInspecting,
  };
}

/**
 * Enforces that the authenticated user has access to the requested module
 * (and optional action) within their authoritative tenant context.
 */
export async function requireModuleAccess(
  moduleId: ModuleId,
  action: keyof ModuleActionPermissions = "canView"
): Promise<TenantContext> {
  const ctx = await requireTenantContext();
  const perms = ctx.modulePermissions[moduleId];
  if (!perms || !perms[action]) {
    throw new HttpError(
      403,
      `Access denied for module "${moduleId}".`,
      "MODULE_FORBIDDEN"
    );
  }
  return ctx;
}

export async function requireAnyModuleAccess(
  moduleIds: ModuleId[],
  action: keyof ModuleActionPermissions = "canView"
): Promise<TenantContext> {
  const ctx = await requireTenantContext();
  const allowed = moduleIds.some((id) => Boolean(ctx.modulePermissions[id]?.[action]));
  if (!allowed) {
    throw new HttpError(
      403,
      "You do not have permission to access this module.",
      "MODULE_FORBIDDEN"
    );
  }
  return ctx;
}

export async function requireOrgAdmin(): Promise<TenantContext> {
  const ctx = await requireTenantContext();
  if (ctx.user.role !== "ADMIN" && ctx.user.role !== "SUPER_ADMIN") {
    throw new HttpError(
      403,
      "Only organization administrators can perform this action.",
      "ADMIN_REQUIRED"
    );
  }
  return ctx;
}

/**
 * Enforces BOTH organization administrator role AND that at least one of the
 * specified business modules is enabled for this organization.
 * Prevents an admin of a limited-module org (e.g. POS + Inventory only) from
 * calling disabled Finance, HR, Payroll, or Expense endpoints directly.
 */
export async function requireOrgAdminWithModule(
  moduleIds: ModuleId | ModuleId[]
): Promise<TenantContext> {
  const ctx = await requireOrgAdmin();
  const ids = Array.isArray(moduleIds) ? moduleIds : [moduleIds];
  const allowed = ids.some((id) => ctx.effectiveModules.includes(id));
  if (!allowed) {
    throw new HttpError(
      403,
      `Module "${ids[0]}" is not enabled for this organization.`,
      "MODULE_FORBIDDEN"
    );
  }
  return ctx;
}

/**
 * Resolves and validates a specific branchId for the current tenant and user.
 * Never trusts client-supplied branchId without verifying org ownership and team branch scope.
 */
export async function resolveAuthorizedBranchId(
  ctx: TenantContext,
  requestedBranchId?: string | null
): Promise<string> {
  const orgObjectId = new Types.ObjectId(ctx.organizationId);

  if (requestedBranchId && requestedBranchId !== "ALL") {
    if (!Types.ObjectId.isValid(requestedBranchId)) {
      throw new HttpError(400, "Invalid branch ID.", "INVALID_BRANCH");
    }
    const branch = await Branch.findOne({
      _id: new Types.ObjectId(requestedBranchId),
      organizationId: orgObjectId,
    })
      .select("_id status")
      .lean();
    if (!branch) {
      throw new HttpError(
        403,
        "Selected branch does not belong to your organization.",
        "BRANCH_FORBIDDEN"
      );
    }
    if (
      ctx.user.role === "TEAM_MEMBER" &&
      ctx.user.branchIds.length > 0 &&
      !ctx.user.branchIds.includes(branch._id.toString())
    ) {
      throw new HttpError(
        403,
        "You are not assigned to the selected branch.",
        "BRANCH_FORBIDDEN"
      );
    }
    return branch._id.toString();
  }

  // Fallback to user's assigned branch or organization's default branch
  if (ctx.user.role === "TEAM_MEMBER" && ctx.user.branchIds.length > 0) {
    return ctx.user.branchIds[0];
  }

  const defaultBranch = await Branch.findOne({
    organizationId: orgObjectId,
    status: "ACTIVE",
  })
    .sort({ isDefault: -1, createdAt: 1 })
    .select("_id")
    .lean();

  if (!defaultBranch) {
    throw new HttpError(
      400,
      "No active branch is configured for this organization.",
      "NO_BRANCH"
    );
  }

  return defaultBranch._id.toString();
}

/**
 * Returns the authorized branch ObjectId filter for read queries.
 * - If requestedBranchId is provided and not "ALL", validates it and returns [branchObjectId].
 * - If TEAM_MEMBER with assigned branches, always restricts reads to their assigned branches.
 * - If ADMIN / SUPER_ADMIN and "ALL", returns null (meaning all branches in this organization).
 */
export async function resolveAuthorizedBranchFilter(
  ctx: TenantContext,
  requestedBranchId?: string | null
): Promise<Types.ObjectId[] | null> {
  if (requestedBranchId && requestedBranchId !== "ALL") {
    const validId = await resolveAuthorizedBranchId(ctx, requestedBranchId);
    return [new Types.ObjectId(validId)];
  }
  if (ctx.user.role === "TEAM_MEMBER" && ctx.user.branchIds.length > 0) {
    return ctx.user.branchIds
      .filter((id) => Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id));
  }
  return null;
}

export function filterModulesToOrgEnabled(
  requested: string[],
  orgEnabled: ModuleId[]
): ModuleId[] {
  const enabledSet = new Set<string>(orgEnabled);
  return requested.filter(
    (m): m is ModuleId =>
      ALL_MODULE_IDS.includes(m as ModuleId) && enabledSet.has(m)
  );
}

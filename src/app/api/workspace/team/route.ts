import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import {
  filterModulesToOrgEnabled,
  handleApiError,
  HttpError,
  requireOrgAdmin,
} from "@/lib/tenant";
import { createTeamMemberSchema } from "@/lib/validators";
import { Branch, Employee, User, UserModuleAccess } from "@/models";
import { writeAuditLog } from "@/services/audit.service";

export async function GET() {
  try {
    const ctx = await requireOrgAdmin();
    await connectDB();
    const orgObjectId = new Types.ObjectId(ctx.organizationId);

    const [users, accessDocs, branches, unlinkedEmployees] = await Promise.all([
      User.find({ organizationId: orgObjectId })
        .select("-passwordHash")
        .sort({ role: 1, createdAt: -1 })
        .lean(),
      UserModuleAccess.find({ organizationId: orgObjectId }).lean(),
      Branch.find({ organizationId: orgObjectId })
        .select("_id name code status")
        .lean(),
      Employee.find({
        organizationId: orgObjectId,
        linkedUserId: null,
        status: { $in: ["ACTIVE", "ON_LEAVE"] },
      })
        .select("_id employeeCode fullName email branchId designation")
        .sort({ fullName: 1 })
        .lean(),
    ]);

    const accessMap = new Map<
      string,
      Array<{
        moduleId: string;
        canView: boolean;
        canCreate: boolean;
        canEdit: boolean;
        canDelete: boolean;
        canApprove: boolean;
      }>
    >();

    for (const doc of accessDocs) {
      const uid = doc.userId.toString();
      const arr = accessMap.get(uid) ?? [];
      arr.push({
        moduleId: doc.moduleId,
        canView: doc.canView,
        canCreate: doc.canCreate,
        canEdit: doc.canEdit,
        canDelete: doc.canDelete,
        canApprove: doc.canApprove,
      });
      accessMap.set(uid, arr);
    }

    return NextResponse.json({
      members: users.map((u) => ({
        id: u._id.toString(),
        name: u.name,
        username: u.username,
        email: u.email ?? "",
        role: u.role,
        status: u.status,
        branchIds: (u.branchIds || []).map((id) => id.toString()),
        employeeRefId: u.employeeRefId ?? null,
        moduleAccess: accessMap.get(u._id.toString()) ?? [],
        lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
        createdAt: u.createdAt.toISOString(),
      })),
      branches: branches.map((b) => ({
        id: b._id.toString(),
        name: b.name,
        code: b.code,
        status: b.status,
      })),
      unlinkedEmployees: unlinkedEmployees.map((e) => ({
        id: e._id.toString(),
        employeeCode: e.employeeCode,
        fullName: e.fullName,
        email: e.email,
        branchId: e.branchId.toString(),
        designation: e.designation,
      })),
      orgEnabledModules: ctx.orgEnabledModules,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireOrgAdmin();
    const body = await request.json();
    const parsed = createTeamMemberSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid team member data.",
        "VALIDATION_ERROR"
      );
    }

    await connectDB();
    const orgObjectId = new Types.ObjectId(ctx.organizationId);
    const normalizedUsername = parsed.data.username.toLowerCase();
    const normalizedEmail = parsed.data.email
      ? parsed.data.email.toLowerCase()
      : undefined;

    const dupQuery: Record<string, unknown>[] = [
      { username: normalizedUsername },
    ];
    if (normalizedEmail) dupQuery.push({ email: normalizedEmail });

    const existing = await User.findOne({ $or: dupQuery }).lean();
    if (existing) {
      throw new HttpError(
        409,
        "A user with this username or email already exists.",
        "DUPLICATE_USER"
      );
    }

    // Verify branches belong to this organization (strict tenant isolation)
    const validBranchIds = parsed.data.branchIds.filter((id) =>
      Types.ObjectId.isValid(id)
    );
    const orgBranches = validBranchIds.length
      ? await Branch.find({
          _id: { $in: validBranchIds.map((id) => new Types.ObjectId(id)) },
          organizationId: orgObjectId,
        })
          .select("_id")
          .lean()
      : [];

    // Enforce module ceiling: team members CANNOT receive modules not enabled for the org
    const allowedModuleIds = new Set(
      filterModulesToOrgEnabled(
        parsed.data.moduleAccess.map((m) => m.moduleId),
        ctx.orgEnabledModules
      )
    );

    // If linking to an Employee record, verify the employee exists and has no active login yet
    let linkedEmployeeDoc = null;
    if (parsed.data.employeeRefId) {
      const ref = parsed.data.employeeRefId.trim();
      const empFilter = Types.ObjectId.isValid(ref)
        ? { _id: new Types.ObjectId(ref), organizationId: orgObjectId }
        : { employeeCode: ref.toUpperCase(), organizationId: orgObjectId };
      linkedEmployeeDoc = await Employee.findOne(empFilter);
      if (linkedEmployeeDoc?.linkedUserId) {
        const existingLinkedUser = await User.findById(linkedEmployeeDoc.linkedUserId)
          .select("status username")
          .lean();
        if (existingLinkedUser && existingLinkedUser.status === "ACTIVE") {
          throw new HttpError(
            409,
            `Employee ${linkedEmployeeDoc.fullName} already has an active login (@${existingLinkedUser.username}).`,
            "EMPLOYEE_ALREADY_LINKED"
          );
        }
      }
    }

    const passwordHash = await hashPassword(parsed.data.password);

    const user = await User.create({
      name: parsed.data.name,
      username: normalizedUsername,
      ...(normalizedEmail ? { email: normalizedEmail } : {}),
      passwordHash,
      role: "TEAM_MEMBER",
      organizationId: orgObjectId,
      branchIds: orgBranches.map((b) => b._id),
      employeeRefId: linkedEmployeeDoc
        ? linkedEmployeeDoc.employeeCode
        : parsed.data.employeeRefId || null,
      status: parsed.data.status,
    });

    if (linkedEmployeeDoc) {
      linkedEmployeeDoc.linkedUserId = user._id;
      await linkedEmployeeDoc.save();
    }

    const filteredAccess = parsed.data.moduleAccess.filter((m) =>
      allowedModuleIds.has(m.moduleId as never)
    );

    if (filteredAccess.length > 0) {
      await UserModuleAccess.insertMany(
        filteredAccess.map((m) => ({
          organizationId: orgObjectId,
          userId: user._id,
          moduleId: m.moduleId,
          canView: true,
          canCreate: Boolean(m.canCreate),
          canEdit: Boolean(m.canEdit),
          canDelete: Boolean(m.canDelete),
          canApprove: Boolean(m.canApprove),
          assignedBy: Types.ObjectId.isValid(ctx.user.id)
            ? new Types.ObjectId(ctx.user.id)
            : null,
        }))
      );
    }

    await writeAuditLog({
      organizationId: ctx.organizationId,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "TEAM_MEMBER_CREATED",
      entityType: "User",
      entityId: user._id.toString(),
      summary: `${ctx.user.name} created team login "${user.username}" with ${filteredAccess.length} assigned modules.`,
    });

    return NextResponse.json(
      {
        member: {
          id: user._id.toString(),
          name: user.name,
          username: user.username,
          email: user.email ?? "",
          role: user.role,
          status: user.status,
          branchIds: orgBranches.map((b) => b._id.toString()),
          employeeRefId: user.employeeRefId,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}

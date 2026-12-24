import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  HttpError,
  requireOrgAdmin,
  requireTenantContext,
} from "@/lib/tenant";
import { updateBrandingSchema } from "@/lib/validators";
import { DEFAULT_BRANDING, deriveBrandTokens } from "@/config/theme";
import { BrandingSettings, Organization } from "@/models";
import { writeAuditLog } from "@/services/audit.service";

export async function GET() {
  try {
    const ctx = await requireTenantContext();
    return NextResponse.json({ branding: ctx.branding });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requireOrgAdmin();
    const body = await request.json();
    const parsed = updateBrandingSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid branding configuration.",
        "VALIDATION_ERROR"
      );
    }

    const tokens = deriveBrandTokens(
      parsed.data.primaryColor,
      parsed.data.secondaryColor
    );

    await connectDB();
    const orgObjectId = new Types.ObjectId(ctx.organizationId);

    const updated = await BrandingSettings.findOneAndUpdate(
      { organizationId: orgObjectId },
      {
        $set: {
          useCustomTheme: parsed.data.useCustomTheme,
          logoUrl:
            parsed.data.logoUrl !== undefined
              ? parsed.data.logoUrl
              : ctx.branding.logoUrl,
          primaryColor: tokens.primary,
          primaryDarkColor: tokens.primaryDark,
          secondaryColor: tokens.secondary,
          softAccentColor: tokens.softAccentLight,
          extractedColors: parsed.data.extractedColors,
          updatedBy: new Types.ObjectId(ctx.user.id),
        },
      },
      { upsert: true, new: true }
    ).lean();

    if (parsed.data.logoUrl !== undefined) {
      await Organization.findByIdAndUpdate(orgObjectId, {
        $set: { logoUrl: parsed.data.logoUrl },
      });
    }

    await writeAuditLog({
      organizationId: ctx.organizationId,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "BRANDING_UPDATED",
      entityType: "BrandingSettings",
      entityId: updated._id.toString(),
      summary: `${ctx.user.name} updated organization branding (${updated.useCustomTheme ? `custom theme ${updated.primaryColor}` : "Ozorko default theme"}).`,
    });

    return NextResponse.json({
      branding: {
        useCustomTheme: updated.useCustomTheme,
        logoUrl: updated.logoUrl,
        primaryColor: updated.primaryColor,
        primaryDarkColor: updated.primaryDarkColor,
        secondaryColor: updated.secondaryColor,
        softAccentColor: updated.softAccentColor,
        extractedColors: updated.extractedColors,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE() {
  try {
    const ctx = await requireOrgAdmin();
    await connectDB();
    const orgObjectId = new Types.ObjectId(ctx.organizationId);

    const updated = await BrandingSettings.findOneAndUpdate(
      { organizationId: orgObjectId },
      {
        $set: {
          useCustomTheme: false,
          primaryColor: DEFAULT_BRANDING.primaryColor,
          primaryDarkColor: DEFAULT_BRANDING.primaryDarkColor,
          secondaryColor: DEFAULT_BRANDING.secondaryColor,
          softAccentColor: DEFAULT_BRANDING.softAccentColor,
          updatedBy: new Types.ObjectId(ctx.user.id),
        },
      },
      { upsert: true, new: true }
    ).lean();

    await writeAuditLog({
      organizationId: ctx.organizationId,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "BRANDING_RESET",
      entityType: "BrandingSettings",
      entityId: updated._id.toString(),
      summary: `${ctx.user.name} reset workspace branding to Ozorko default theme.`,
    });

    return NextResponse.json({
      branding: {
        useCustomTheme: false,
        logoUrl: updated.logoUrl,
        primaryColor: DEFAULT_BRANDING.primaryColor,
        primaryDarkColor: DEFAULT_BRANDING.primaryDarkColor,
        secondaryColor: DEFAULT_BRANDING.secondaryColor,
        softAccentColor: DEFAULT_BRANDING.softAccentColor,
        extractedColors: updated.extractedColors,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

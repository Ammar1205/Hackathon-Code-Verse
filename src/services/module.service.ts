import { Types } from "mongoose";
import {
  OrganizationModule,
  UserModuleAccess,
} from "@/models";
import { ADMIN_CORE_MODULES, isValidModuleId } from "@/config/modules";
import type { ModuleId } from "@/types";

export async function setOrganizationModules(
  organizationId: string,
  moduleIds: ModuleId[],
  actorId: string | null
): Promise<ModuleId[]> {
  const orgObjectId = new Types.ObjectId(organizationId);
  const validUnique = Array.from(
    new Set<ModuleId>([
      ...moduleIds.filter((m) => isValidModuleId(m)),
      ...ADMIN_CORE_MODULES,
    ])
  );

  const actorObjectId =
    actorId && Types.ObjectId.isValid(actorId)
      ? new Types.ObjectId(actorId)
      : null;

  // Disable any previously enabled module not in the new set
  await OrganizationModule.updateMany(
    {
      organizationId: orgObjectId,
      moduleId: { $nin: validUnique },
    },
    {
      $set: {
        enabled: false,
        updatedBy: actorObjectId,
      },
    }
  );

  // Upsert enabled modules
  if (validUnique.length > 0) {
    await OrganizationModule.bulkWrite(
      validUnique.map((moduleId) => ({
        updateOne: {
          filter: { organizationId: orgObjectId, moduleId },
          update: {
            $set: {
              enabled: true,
              enabledAt: new Date(),
              updatedBy: actorObjectId,
            },
          },
          upsert: true,
        },
      }))
    );
  }

  // Revoke team member access for modules that were disabled at the organization level
  await UserModuleAccess.deleteMany({
    organizationId: orgObjectId,
    moduleId: { $nin: validUnique },
  });

  return validUnique;
}

export async function getOrganizationEnabledModules(
  organizationId: string
): Promise<ModuleId[]> {
  const docs = await OrganizationModule.find({
    organizationId: new Types.ObjectId(organizationId),
    enabled: true,
  }).lean();
  return docs
    .map((d) => d.moduleId)
    .filter((id): id is ModuleId => isValidModuleId(id));
}

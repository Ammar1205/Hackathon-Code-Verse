import { Types } from "mongoose";
import {
  Branch,
  BranchStock,
  BrandingSettings,
  CustomerOrderRequest,
  DigitalMenuSettings,
  OrderDraft,
  Organization,
  OrganizationModule,
  Product,
  ProductCategory,
  ProductUnit,
  Shift,
  Table,
} from "@/models";
import { HttpError, type TenantContext } from "@/lib/tenant";
import { DEFAULT_BRANDING } from "@/config/theme";
import { generateNextSequenceCode } from "@/services/inventory.service";
import { validateAndPriceCart, type CartItemInput } from "@/services/order.service";
import { runWithOptionalTransaction, sessionOpts } from "@/lib/transactions";
import { writeAuditLog } from "@/services/audit.service";

export async function getOrCreateDigitalMenuSettings(organizationId: string) {
  const orgObjId = new Types.ObjectId(organizationId);
  const existing = await DigitalMenuSettings.findOne({
    organizationId: orgObjId,
  }).lean();
  if (existing) return existing;

  const [org, defaultBranch] = await Promise.all([
    Organization.findById(orgObjId).select("slug name").lean(),
    Branch.findOne({ organizationId: orgObjId, status: "ACTIVE" })
      .sort({ isDefault: -1, createdAt: 1 })
      .select("_id")
      .lean(),
  ]);
  if (!org) throw new HttpError(404, "Organization not found.", "NOT_FOUND");
  await DigitalMenuSettings.create({
    organizationId: orgObjId,
    enabled: false,
    publicSlug: org.slug,
    tagline: org.name,
    defaultBranchId: defaultBranch?._id ?? null,
  });
  const created = await DigitalMenuSettings.findOne({
    organizationId: orgObjId,
  }).lean();
  if (!created) throw new HttpError(500, "Failed to initialize digital menu.", "INIT_FAILED");
  return created;
}

/**
 * Exposes ONLY public menu data for a given publicSlug.
 * Never exposes internal admin details, purchase prices, or private credentials.
 */
export async function getPublicMenuData(
  publicSlug: string,
  tableNumber?: string | null,
  branchCode?: string | null
) {
  const settings = await DigitalMenuSettings.findOne({
    publicSlug: publicSlug.toLowerCase().trim(),
    enabled: true,
  }).lean();

  if (!settings) {
    throw new HttpError(
      404,
      "This digital menu is unavailable or currently disabled.",
      "MENU_NOT_FOUND"
    );
  }

  const [org, moduleEnabled, brandingDoc] = await Promise.all([
    Organization.findById(settings.organizationId)
      .select("name slug currency address phone logoUrl status")
      .lean(),
    OrganizationModule.findOne({
      organizationId: settings.organizationId,
      moduleId: "digital_menu",
      enabled: true,
    }).lean(),
    BrandingSettings.findOne({ organizationId: settings.organizationId }).lean(),
  ]);

  if (!org || org.status !== "ACTIVE" || !moduleEnabled) {
    throw new HttpError(
      404,
      "This digital menu is currently unavailable.",
      "MENU_DISABLED"
    );
  }

  // Resolve public branch
  let branch = null;
  if (branchCode) {
    branch = await Branch.findOne({
      organizationId: org._id,
      code: branchCode.toUpperCase(),
      status: "ACTIVE",
    })
      .select("_id name code address phone")
      .lean();
  }
  if (!branch && settings.defaultBranchId) {
    branch = await Branch.findOne({
      _id: settings.defaultBranchId,
      organizationId: org._id,
      status: "ACTIVE",
    })
      .select("_id name code address phone")
      .lean();
  }
  if (!branch) {
    branch = await Branch.findOne({
      organizationId: org._id,
      status: "ACTIVE",
    })
      .sort({ isDefault: -1, createdAt: 1 })
      .select("_id name code address phone")
      .lean();
  }

  let tableInfo: { tableNumber: string; name: string } | null = null;
  if (tableNumber && branch) {
    const t = await Table.findOne({
      organizationId: org._id,
      branchId: branch._id,
      tableNumber: tableNumber.trim(),
      status: "ACTIVE",
    })
      .select("tableNumber name")
      .lean();
    if (t) {
      tableInfo = { tableNumber: t.tableNumber, name: t.name };
    }
  }

  const catFilter: Record<string, unknown> = {
    organizationId: org._id,
    status: "ACTIVE",
  };
  if (settings.visibleCategoryIds.length > 0) {
    catFilter._id = { $in: settings.visibleCategoryIds };
  }

  const prodFilter: Record<string, unknown> = {
    organizationId: org._id,
    status: "ACTIVE",
  };
  if (settings.visibleProductIds.length > 0) {
    prodFilter._id = { $in: settings.visibleProductIds };
  } else if (settings.visibleCategoryIds.length > 0) {
    prodFilter.categoryId = { $in: settings.visibleCategoryIds };
  }

  const [categories, products, units, stocks] = await Promise.all([
    ProductCategory.find(catFilter).sort({ name: 1 }).lean(),
    Product.find(prodFilter).sort({ name: 1 }).lean(),
    ProductUnit.find({ organizationId: org._id }).select("_id symbol").lean(),
    branch
      ? BranchStock.find({
          organizationId: org._id,
          branchId: branch._id,
        }).lean()
      : Promise.resolve([]),
  ]);

  const unitMap = new Map(units.map((u) => [u._id.toString(), u.symbol]));
  const stockMap = new Map(
    stocks.map((s) => [
      `${s.productId.toString()}::${
        s.variationId ? s.variationId.toString() : "SIMPLE"
      }`,
      s.quantity,
    ])
  );

  const publicProducts = products
    .map((p) => {
      const pid = p._id.toString();
      const baseSymbol = unitMap.get(p.unitId.toString()) ?? "pcs";
      const variations = p.hasVariations
        ? p.variations
            .filter((v) => v.status === "ACTIVE")
            .map((v) => {
              const qty = stockMap.get(`${pid}::${v._id.toString()}`) ?? 0;
              return {
                id: v._id.toString(),
                name: v.name,
                salePriceMinor: v.salePriceMinor,
                unitSymbol: v.unitId
                  ? unitMap.get(v.unitId.toString()) ?? baseSymbol
                  : baseSymbol,
                available: qty > 0,
                stock: qty,
                imageUrl: v.imageUrl,
              };
            })
        : [];

      const simpleStock = stockMap.get(`${pid}::SIMPLE`) ?? 0;
      const available = p.hasVariations
        ? variations.some((v) => v.available)
        : simpleStock > 0;

      return {
        id: pid,
        name: p.name,
        categoryId: p.categoryId.toString(),
        description: p.description,
        imageUrl: p.imageUrl,
        hasVariations: p.hasVariations,
        salePriceMinor: p.salePriceMinor,
        unitSymbol: baseSymbol,
        available,
        stock: p.hasVariations
          ? variations.reduce((acc, v) => acc + v.stock, 0)
          : simpleStock,
        variations,
      };
    })
    .filter((p) => (settings.showOutOfStock ? true : p.available));

  return {
    organization: {
      name: org.name,
      slug: settings.publicSlug,
      currency: org.currency,
      phone: branch?.phone || org.phone,
      address: branch?.address || org.address,
      logoUrl: brandingDoc?.logoUrl ?? org.logoUrl ?? null,
    },
    branding: brandingDoc
      ? {
          useCustomTheme: brandingDoc.useCustomTheme,
          logoUrl: brandingDoc.logoUrl ?? org.logoUrl ?? null,
          primaryColor: brandingDoc.primaryColor,
          primaryDarkColor: brandingDoc.primaryDarkColor,
          secondaryColor: brandingDoc.secondaryColor,
          softAccentColor: brandingDoc.softAccentColor,
          extractedColors: [],
        }
      : { ...DEFAULT_BRANDING, logoUrl: org.logoUrl ?? null },
    menuSettings: {
      tagline: settings.tagline,
      welcomeMessage: settings.welcomeMessage,
      allowCustomerNotes: settings.allowCustomerNotes,
    },
    branch: branch ? { name: branch.name, code: branch.code } : null,
    table: tableInfo,
    categories: categories.map((c) => ({
      id: c._id.toString(),
      name: c.name,
      description: c.description,
    })),
    products: publicProducts,
  };
}

/**
 * Customer QR order submission.
 * - Validates prices & stock on server.
 * - Protects against duplicate submissions via idempotencyKey.
 * - NEVER becomes a paid sale automatically.
 * - If a table already has an active draft, routes to CustomerOrderRequest (PENDING_REVIEW)
 *   for staff review rather than overwriting the existing draft.
 */
export async function submitPublicCustomerOrder(
  publicSlug: string,
  input: {
    idempotencyKey: string;
    tableNumber?: string | null;
    branchCode?: string | null;
    customerNotes?: string;
    items: CartItemInput[];
  }
) {
  const settings = await DigitalMenuSettings.findOne({
    publicSlug: publicSlug.toLowerCase().trim(),
    enabled: true,
  }).lean();
  if (!settings) {
    throw new HttpError(404, "Digital menu is not enabled.", "MENU_NOT_FOUND");
  }

  const orgObjId = settings.organizationId;

  // Deduplicate repeated clicks/retries
  const existingReq = await CustomerOrderRequest.findOne({
    organizationId: orgObjId,
    idempotencyKey: input.idempotencyKey,
  }).lean();
  if (existingReq) {
    return {
      referenceNumber: existingReq.referenceNumber,
      mode: "PENDING_REVIEW" as const,
      subtotalMinor: existingReq.subtotalMinor,
      tableNumber: existingReq.tableNumber,
      deduplicated: true,
    };
  }

  // Resolve branch
  let branch = input.branchCode
    ? await Branch.findOne({
        organizationId: orgObjId,
        code: input.branchCode.toUpperCase(),
        status: "ACTIVE",
      }).lean()
    : null;
  if (!branch && settings.defaultBranchId) {
    branch = await Branch.findOne({
      _id: settings.defaultBranchId,
      organizationId: orgObjId,
      status: "ACTIVE",
    }).lean();
  }
  if (!branch) {
    branch = await Branch.findOne({
      organizationId: orgObjId,
      status: "ACTIVE",
    })
      .sort({ isDefault: -1, createdAt: 1 })
      .lean();
  }
  if (!branch) {
    throw new HttpError(400, "No active branch available to receive orders.", "NO_BRANCH");
  }

  // Server-side price & availability validation
  const priced = await validateAndPriceCart({
    organizationId: orgObjId.toString(),
    branchId: branch._id.toString(),
    items: input.items,
    discountId: null,
    checkStock: true,
  });

  // Resolve optional table
  let table = null;
  if (input.tableNumber) {
    table = await Table.findOne({
      organizationId: orgObjId,
      branchId: branch._id,
      tableNumber: input.tableNumber.trim(),
      status: "ACTIVE",
    }).lean();
  }

  // Check if table already has an active draft
  const existingTableDraft = table
    ? await OrderDraft.findOne({
        organizationId: orgObjId,
        tableId: table._id,
        status: "ACTIVE",
      }).lean()
    : null;

  const activeShift = await Shift.findOne({
    organizationId: orgObjId,
    branchId: branch._id,
    status: "OPEN",
  })
    .select("_id")
    .lean();

  // If table already has an active draft -> route to CustomerOrderRequest for staff review
  if (existingTableDraft) {
    const reqCount = await CustomerOrderRequest.countDocuments({
      organizationId: orgObjId,
    });
    const referenceNumber = await generateNextSequenceCode("QR", reqCount);

    const orderReq = await CustomerOrderRequest.create({
      organizationId: orgObjId,
      branchId: branch._id,
      referenceNumber,
      idempotencyKey: input.idempotencyKey,
      tableId: table?._id ?? null,
      tableNumber: table?.tableNumber ?? null,
      items: priced.snapshots,
      subtotalMinor: priced.subtotalMinor,
      customerNotes: input.customerNotes || "",
      status: "PENDING_REVIEW",
      targetDraftId: existingTableDraft._id,
    });

    await writeAuditLog({
      organizationId: orgObjId.toString(),
      branchId: branch._id.toString(),
      actorName: `QR Guest${table ? ` (Table ${table.tableNumber})` : ""}`,
      actorRole: "SYSTEM",
      action: "QR_ORDER_REQUEST_SUBMITTED",
      entityType: "CustomerOrderRequest",
      entityId: orderReq._id.toString(),
      summary: `Customer submitted QR add-on request ${referenceNumber} for Table ${
        table?.tableNumber ?? "N/A"
      } (pending staff review).`,
    });

    return {
      referenceNumber,
      mode: "PENDING_REVIEW" as const,
      subtotalMinor: priced.subtotalMinor,
      tableNumber: table?.tableNumber ?? null,
      deduplicated: false,
    };
  }

  // Otherwise create a pending QR OrderDraft directly so it appears in staff's Order Drafts
  const draftCount = await OrderDraft.countDocuments({
    organizationId: orgObjId,
  });
  const draftNumber = await generateNextSequenceCode("QRD", draftCount);

  const created = await runWithOptionalTransaction(async (session) => {
    const opts = sessionOpts(session);
    const [draft] = await OrderDraft.create(
      [
        {
          organizationId: orgObjId,
          branchId: branch!._id,
          shiftId: activeShift?._id ?? null,
          draftNumber,
          tableId: table?._id ?? null,
          tableNumber: table?.tableNumber ?? null,
          orderType: table ? "DINE_IN" : "TAKE_AWAY",
          source: "QR_MENU",
          items: priced.snapshots,
          subtotalMinor: priced.subtotalMinor,
          discountAmountMinor: 0,
          totalMinor: priced.subtotalMinor,
          notes: input.customerNotes
            ? `[QR Order] ${input.customerNotes}`
            : "[QR Order] Submitted by guest via Digital Menu",
          status: "ACTIVE",
          createdBy: null,
          createdByName: `QR Guest${table ? ` (Table ${table.tableNumber})` : ""}`,
        },
      ],
      opts
    );

    if (table) {
      await Table.findOneAndUpdate(
        { _id: table._id, organizationId: orgObjId },
        { $set: { occupancyStatus: "OCCUPIED", activeDraftId: draft._id } },
        opts
      );
    }

    // Store idempotency record in CustomerOrderRequest as already accepted into draft
    await CustomerOrderRequest.create(
      [
        {
          organizationId: orgObjId,
          branchId: branch!._id,
          referenceNumber: draftNumber,
          idempotencyKey: input.idempotencyKey,
          tableId: table?._id ?? null,
          tableNumber: table?.tableNumber ?? null,
          items: priced.snapshots,
          subtotalMinor: priced.subtotalMinor,
          customerNotes: input.customerNotes || "",
          status: "ACCEPTED",
          targetDraftId: draft._id,
          reviewedByName: "Auto-queued to Order Drafts",
          reviewedAt: new Date(),
        },
      ],
      opts
    );

    return draft;
  });

  await writeAuditLog({
    organizationId: orgObjId.toString(),
    branchId: branch._id.toString(),
    actorName: "QR Menu Guest",
    actorRole: "SYSTEM",
    action: "QR_ORDER_DRAFT_CREATED",
    entityType: "OrderDraft",
    entityId: created._id.toString(),
    summary: `Guest placed QR order ${draftNumber}${
      table ? ` for Table ${table.tableNumber}` : ""
    } — awaiting staff confirmation in Order Drafts.`,
  });

  return {
    referenceNumber: draftNumber,
    mode: "QUEUED_TO_DRAFTS" as const,
    subtotalMinor: priced.subtotalMinor,
    tableNumber: table?.tableNumber ?? null,
    deduplicated: false,
  };
}

/**
 * Staff reviews a PENDING_REVIEW QR CustomerOrderRequest and merges it into the table's active draft
 * (or creates a fresh draft if the table draft was closed in the meantime).
 */
export async function reviewCustomerOrderRequest(
  ctx: TenantContext,
  requestId: string,
  action: "ACCEPT" | "REJECT"
) {
  if (!Types.ObjectId.isValid(requestId)) {
    throw new HttpError(400, "Invalid order request ID.", "INVALID_ID");
  }
  const orgObjId = new Types.ObjectId(ctx.organizationId);

  const reqDoc = await CustomerOrderRequest.findOne({
    _id: new Types.ObjectId(requestId),
    organizationId: orgObjId,
    status: "PENDING_REVIEW",
  });

  if (!reqDoc) {
    throw new HttpError(404, "Pending customer order request not found.", "NOT_FOUND");
  }

  if (action === "REJECT") {
    reqDoc.status = "REJECTED";
    reqDoc.reviewedBy = new Types.ObjectId(ctx.user.id);
    reqDoc.reviewedByName = ctx.user.name;
    reqDoc.reviewedAt = new Date();
    await reqDoc.save();
    return { status: "REJECTED", draftId: null };
  }

  // ACCEPT -> merge items into active table draft or create a new draft
  let targetDraft = reqDoc.targetDraftId
    ? await OrderDraft.findOne({
        _id: reqDoc.targetDraftId,
        organizationId: orgObjId,
        status: "ACTIVE",
      })
    : null;

  if (!targetDraft && reqDoc.tableId) {
    targetDraft = await OrderDraft.findOne({
      organizationId: orgObjId,
      tableId: reqDoc.tableId,
      status: "ACTIVE",
    });
  }

  if (targetDraft) {
    const mergedItems = [
      ...targetDraft.items.map((i) => ({
        productId: i.productId.toString(),
        variationId: i.variationId ? i.variationId.toString() : null,
        quantity: i.quantity,
      })),
      ...reqDoc.items.map((i) => ({
        productId: i.productId.toString(),
        variationId: i.variationId ? i.variationId.toString() : null,
        quantity: i.quantity,
      })),
    ];

    const repriced = await validateAndPriceCart({
      organizationId: ctx.organizationId,
      branchId: targetDraft.branchId.toString(),
      items: mergedItems,
      discountId: targetDraft.discountId
        ? targetDraft.discountId.toString()
        : null,
      checkStock: true,
    });

    targetDraft.items = repriced.snapshots;
    targetDraft.subtotalMinor = repriced.subtotalMinor;
    targetDraft.discountAmountMinor = repriced.discountAmountMinor;
    targetDraft.totalMinor = repriced.totalMinor;
    if (reqDoc.customerNotes) {
      targetDraft.notes = [targetDraft.notes, `[QR Add-on] ${reqDoc.customerNotes}`]
        .filter(Boolean)
        .join(" | ");
    }
    await targetDraft.save();
  } else {
    const draftCount = await OrderDraft.countDocuments({
      organizationId: orgObjId,
    });
    const draftNumber = await generateNextSequenceCode("QRD", draftCount);
    targetDraft = await OrderDraft.create({
      organizationId: orgObjId,
      branchId: reqDoc.branchId,
      draftNumber,
      tableId: reqDoc.tableId,
      tableNumber: reqDoc.tableNumber,
      orderType: reqDoc.tableId ? "DINE_IN" : "TAKE_AWAY",
      source: "QR_MENU",
      items: reqDoc.items,
      subtotalMinor: reqDoc.subtotalMinor,
      discountAmountMinor: 0,
      totalMinor: reqDoc.subtotalMinor,
      notes: reqDoc.customerNotes || "[QR Order Accepted]",
      status: "ACTIVE",
      createdBy: new Types.ObjectId(ctx.user.id),
      createdByName: ctx.user.name,
    });

    if (reqDoc.tableId) {
      await Table.findOneAndUpdate(
        { _id: reqDoc.tableId, organizationId: orgObjId },
        {
          $set: {
            occupancyStatus: "OCCUPIED",
            activeDraftId: targetDraft._id,
          },
        }
      );
    }
  }

  reqDoc.status = "ACCEPTED";
  reqDoc.targetDraftId = targetDraft._id;
  reqDoc.reviewedBy = new Types.ObjectId(ctx.user.id);
  reqDoc.reviewedByName = ctx.user.name;
  reqDoc.reviewedAt = new Date();
  await reqDoc.save();

  await writeAuditLog({
    organizationId: ctx.organizationId,
    branchId: reqDoc.branchId.toString(),
    actorId: ctx.user.id,
    actorName: ctx.user.name,
    actorRole: ctx.user.role,
    action: "QR_ORDER_REQUEST_ACCEPTED",
    entityType: "CustomerOrderRequest",
    entityId: reqDoc._id.toString(),
    summary: `${ctx.user.name} accepted QR order ${reqDoc.referenceNumber} into draft ${targetDraft.draftNumber}.`,
  });

  return { status: "ACCEPTED", draftId: targetDraft._id.toString() };
}

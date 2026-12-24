import dotenv from "dotenv";
import path from "path";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import {
  AuditLog,
  Branch,
  BranchStock,
  BrandingSettings,
  BusinessAccessRequest,
  Department,
  DigitalMenuSettings,
  Discount,
  InventoryRequest,
  Order,
  OrderDraft,
  Organization,
  OrganizationModule,
  Product,
  ProductCategory,
  ProductUnit,
  PurchaseReceipt,
  Shift,
  StockMovement,
  Table,
  User,
  UserModuleAccess,
  Vendor,
} from "../src/models";
import { DEFAULT_BRANDING } from "../src/config/theme";
import { toMinor } from "../src/lib/money";
import { seedStage3DemoData } from "./seed-stage3";
import { seedStage4DemoData } from "./seed-stage4";
import type { ModuleId } from "../src/types";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env") });

function requireSeedEnv(key: string): string {
  const val = process.env[key];
  if (!val || !val.trim()) {
    throw new Error(
      `Missing required seed environment variable: ${key}. Copy .env.example to .env.local and set all SEED_* variables.`
    );
  }
  return val.trim();
}

const DEMO_RESTAURANT_MODULES: ModuleId[] = [
  "pos_terminal",
  "shift_management",
  "order_desk",
  "order_drafts",
  "tables",
  "discounts",
  "digital_menu",
  "products",
  "product_categories",
  "product_units",
  "inventory_requests",
  "stock_movements",
  "vendors",
  "customers",
  "customer_credit",
  "installments",
  "employees",
  "attendance",
  "overtime_requests",
  "salary_payments",
  "my_expenses",
  "expense_approvals",
  "expense_payments",
  "expense_categories",
  "transactions",
  "chart_of_accounts",
  "reports",
  "team_management",
  "organization",
  "branches",
  "departments",
];

// Retail org strictly demonstrates limited-module SaaS: POS + Inventory + Core Admin only
const RETAIL_POS_INVENTORY_MODULES: ModuleId[] = [
  "pos_terminal",
  "shift_management",
  "order_desk",
  "order_drafts",
  "discounts",
  "products",
  "product_categories",
  "product_units",
  "inventory_requests",
  "stock_movements",
  "vendors",
  "team_management",
  "organization",
  "branches",
  "departments",
];

function makeSvgThumb(label: string, bg: string, accent: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="180" viewBox="0 0 240 180"><rect width="240" height="180" rx="18" fill="${bg}"/><circle cx="120" cy="76" r="36" fill="${accent}" opacity="0.22"/><circle cx="120" cy="76" r="22" fill="${accent}"/><text x="120" y="144" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" font-weight="700" fill="#172B29">${label}</text></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

async function upsertModules(
  orgId: mongoose.Types.ObjectId,
  modules: ModuleId[],
  actorId: mongoose.Types.ObjectId
) {
  await OrganizationModule.updateMany(
    { organizationId: orgId, moduleId: { $nin: modules } },
    { $set: { enabled: false, updatedBy: actorId } }
  );

  await OrganizationModule.bulkWrite(
    modules.map((moduleId) => ({
      updateOne: {
        filter: { organizationId: orgId, moduleId },
        update: {
          $set: {
            enabled: true,
            enabledAt: new Date(),
            updatedBy: actorId,
          },
        },
        upsert: true,
      },
    }))
  );
}

async function ensureStockAndInitialMovement(params: {
  orgId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  productId: mongoose.Types.ObjectId;
  productName: string;
  variationId: mongoose.Types.ObjectId | null;
  variationName: string | null;
  sku: string;
  quantity: number;
  minStockLevel: number;
  actorId: mongoose.Types.ObjectId;
  actorName: string;
}) {
  const existing = await BranchStock.findOne({
    organizationId: params.orgId,
    branchId: params.branchId,
    productId: params.productId,
    variationId: params.variationId,
  });
  if (existing) return existing;

  const created = await BranchStock.create({
    organizationId: params.orgId,
    branchId: params.branchId,
    productId: params.productId,
    variationId: params.variationId,
    quantity: params.quantity,
    minStockLevel: params.minStockLevel,
  });

  await StockMovement.create({
    organizationId: params.orgId,
    branchId: params.branchId,
    productId: params.productId,
    productName: params.productName,
    variationId: params.variationId,
    variationName: params.variationName,
    sku: params.sku,
    quantity: params.quantity,
    movementType: "INITIAL_STOCK",
    previousQuantity: 0,
    newQuantity: params.quantity,
    referenceType: "SEED",
    referenceNumber: params.sku,
    performedBy: params.actorId,
    performedByName: params.actorName,
    reason: "Initial demo stock seeded",
  });

  return created;
}

async function seed() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to run development seed script in production.");
  }

  const mongoUri = requireSeedEnv("MONGODB_URI");

  const superAdminName = requireSeedEnv("SEED_SUPER_ADMIN_NAME");
  const superAdminUsername = requireSeedEnv("SEED_SUPER_ADMIN_USERNAME").toLowerCase();
  const superAdminEmail = requireSeedEnv("SEED_SUPER_ADMIN_EMAIL").toLowerCase();
  const superAdminPassword = requireSeedEnv("SEED_SUPER_ADMIN_PASSWORD");

  const demoAdminName = requireSeedEnv("SEED_DEMO_ADMIN_NAME");
  const demoAdminUsername = requireSeedEnv("SEED_DEMO_ADMIN_USERNAME").toLowerCase();
  const demoAdminEmail = requireSeedEnv("SEED_DEMO_ADMIN_EMAIL").toLowerCase();
  const demoAdminPassword = requireSeedEnv("SEED_DEMO_ADMIN_PASSWORD");

  const demoTeamName = requireSeedEnv("SEED_DEMO_TEAM_NAME");
  const demoTeamUsername = requireSeedEnv("SEED_DEMO_TEAM_USERNAME").toLowerCase();
  const demoTeamEmail = requireSeedEnv("SEED_DEMO_TEAM_EMAIL").toLowerCase();
  const demoTeamPassword = requireSeedEnv("SEED_DEMO_TEAM_PASSWORD");

  const retailAdminName = requireSeedEnv("SEED_RETAIL_ADMIN_NAME");
  const retailAdminUsername = requireSeedEnv("SEED_RETAIL_ADMIN_USERNAME").toLowerCase();
  const retailAdminEmail = requireSeedEnv("SEED_RETAIL_ADMIN_EMAIL").toLowerCase();
  const retailAdminPassword = requireSeedEnv("SEED_RETAIL_ADMIN_PASSWORD");

  console.log("Connecting to MongoDB...");
  await mongoose.connect(mongoUri);
  console.log("Connected to MongoDB.");

  // 1. Super Admin
  let superAdmin = await User.findOne({ username: superAdminUsername });
  if (!superAdmin) {
    superAdmin = await User.create({
      name: superAdminName,
      username: superAdminUsername,
      email: superAdminEmail,
      passwordHash: await bcrypt.hash(superAdminPassword, 12),
      role: "SUPER_ADMIN",
      organizationId: null,
      branchIds: [],
      status: "ACTIVE",
    });
    console.log(`Created Super Admin: ${superAdmin.username}`);
  }

  // =========================================================================
  // 2. DEMO ORG 1: OZORKO DEMO RESTAURANT
  // =========================================================================
  const restaurantOrg = await Organization.findOneAndUpdate(
    { slug: "ozorko-demo-restaurant" },
    {
      $setOnInsert: {
        name: "Ozorko Demo Restaurant",
        slug: "ozorko-demo-restaurant",
        businessType: "RESTAURANT",
        ownerName: demoAdminName,
        email: demoAdminEmail,
        phone: "+92 300 4112233",
        address: "MM Alam Road, Gulberg III, Lahore",
        currency: "PKR",
        timezone: "Asia/Karachi",
        status: "ACTIVE",
        isDemo: true,
        allowedOrderTypes: [
          "DINE_IN",
          "TAKE_AWAY",
          "FOODPANDA_DELIVERY",
          "GENERAL_SALE",
        ],
      },
    },
    { upsert: true, new: true }
  );

  await BrandingSettings.findOneAndUpdate(
    { organizationId: restaurantOrg._id },
    {
      $setOnInsert: {
        organizationId: restaurantOrg._id,
        ...DEFAULT_BRANDING,
        updatedBy: superAdmin._id,
      },
    },
    { upsert: true }
  );

  await upsertModules(
    restaurantOrg._id,
    DEMO_RESTAURANT_MODULES,
    superAdmin._id
  );

  const gulbergBranch = await Branch.findOneAndUpdate(
    { organizationId: restaurantOrg._id, code: "GLB-01" },
    {
      $setOnInsert: {
        organizationId: restaurantOrg._id,
        name: "Gulberg Flagship",
        code: "GLB-01",
        address: "MM Alam Road, Gulberg III, Lahore",
        phone: "+92 42 35751001",
        email: "gulberg@ozorko-demo.com",
        status: "ACTIVE",
        isDefault: true,
      },
    },
    { upsert: true, new: true }
  );

  const dhaBranch = await Branch.findOneAndUpdate(
    { organizationId: restaurantOrg._id, code: "DHA-05" },
    {
      $setOnInsert: {
        organizationId: restaurantOrg._id,
        name: "DHA Phase 5",
        code: "DHA-05",
        address: "Sector K Commercial, DHA Phase 5, Lahore",
        phone: "+92 42 37182002",
        email: "dha@ozorko-demo.com",
        status: "ACTIVE",
        isDefault: false,
      },
    },
    { upsert: true, new: true }
  );

  for (const d of [
    { name: "Kitchen Operations", branchId: gulbergBranch._id, description: "Line prep, hot kitchen, and order dispatch." },
    { name: "Counter & POS", branchId: gulbergBranch._id, description: "Cashier terminals, shift closures, and takeaway orders." },
    { name: "Front of House", branchId: dhaBranch._id, description: "Dine-in floor service and guest reception." },
    { name: "Management & Accounts", branchId: null, description: "Cross-branch operations, procurement, and reporting." },
  ]) {
    await Department.findOneAndUpdate(
      { organizationId: restaurantOrg._id, branchId: d.branchId, name: d.name },
      { $setOnInsert: { ...d, organizationId: restaurantOrg._id, status: "ACTIVE" } },
      { upsert: true }
    );
  }

  let demoAdmin = await User.findOne({ username: demoAdminUsername });
  if (!demoAdmin) {
    demoAdmin = await User.create({
      name: demoAdminName,
      username: demoAdminUsername,
      email: demoAdminEmail,
      passwordHash: await bcrypt.hash(demoAdminPassword, 12),
      role: "ADMIN",
      organizationId: restaurantOrg._id,
      branchIds: [gulbergBranch._id, dhaBranch._id],
      status: "ACTIVE",
    });
  }

  let demoTeam = await User.findOne({ username: demoTeamUsername });
  if (!demoTeam) {
    demoTeam = await User.create({
      name: demoTeamName,
      username: demoTeamUsername,
      email: demoTeamEmail,
      passwordHash: await bcrypt.hash(demoTeamPassword, 12),
      role: "TEAM_MEMBER",
      organizationId: restaurantOrg._id,
      branchIds: [gulbergBranch._id],
      employeeRefId: "EMP-102",
      status: "ACTIVE",
    });
  }

  // Team member permissions (can operate POS, Drafts, Tables, Order Desk, submit Inventory Requests — cannot directly create/modify products!)
  for (const mod of [
    { moduleId: "pos_terminal" as ModuleId, canCreate: true, canEdit: true },
    { moduleId: "order_desk" as ModuleId, canCreate: false, canEdit: false },
    { moduleId: "order_drafts" as ModuleId, canCreate: true, canEdit: true },
    { moduleId: "tables" as ModuleId, canCreate: false, canEdit: false },
    { moduleId: "shift_management" as ModuleId, canCreate: true, canEdit: true },
    { moduleId: "inventory_requests" as ModuleId, canCreate: true, canEdit: false },
    { moduleId: "my_expenses" as ModuleId, canCreate: true, canEdit: false },
  ]) {
    await UserModuleAccess.findOneAndUpdate(
      { organizationId: restaurantOrg._id, userId: demoTeam._id, moduleId: mod.moduleId },
      {
        $set: {
          canView: true,
          canCreate: mod.canCreate,
          canEdit: mod.canEdit,
          canDelete: false,
          canApprove: false,
          assignedBy: demoAdmin._id,
        },
      },
      { upsert: true }
    );
  }

  // Restaurant Units
  const restUnits: Record<string, mongoose.Types.ObjectId> = {};
  for (const u of [
    { name: "Piece", symbol: "pcs", description: "Single item or portion" },
    { name: "Serving", symbol: "srv", description: "Plated or boxed serving" },
    { name: "Bottle", symbol: "btl", description: "Beverage bottle or can" },
    { name: "Box", symbol: "box", description: "Pizza box or multi-pack" },
  ]) {
    const doc = await ProductUnit.findOneAndUpdate(
      { organizationId: restaurantOrg._id, name: u.name },
      { $setOnInsert: { ...u, organizationId: restaurantOrg._id, status: "ACTIVE" } },
      { upsert: true, new: true }
    );
    restUnits[u.name] = doc._id;
  }

  // Restaurant Categories
  const restCats: Record<string, mongoose.Types.ObjectId> = {};
  for (const c of [
    { name: "Burgers", description: "Crispy chicken, grilled, and gourmet beef burgers." },
    { name: "Pizza", description: "Fresh stone-baked pizzas in Small, Medium, and Large." },
    { name: "Beverages", description: "Chilled soft drinks and mineral water." },
    { name: "Fries", description: "Crispy golden fries and sides." },
    { name: "Desserts", description: "Freshly baked sweet treats." },
  ]) {
    const doc = await ProductCategory.findOneAndUpdate(
      { organizationId: restaurantOrg._id, name: c.name },
      { $setOnInsert: { ...c, organizationId: restaurantOrg._id, status: "ACTIVE" } },
      { upsert: true, new: true }
    );
    restCats[c.name] = doc._id;
  }

  // Restaurant Products (Simple + Variations)
  const restProductDefs = [
    {
      sku: "BRG-ZNG",
      name: "Zinger Burger",
      category: "Burgers",
      unit: "Piece",
      description: "Crunchy fried chicken fillet with lettuce, cheese, and house mayo.",
      imageUrl: makeSvgThumb("Zinger Burger", "#FEF3E6", "#D97706"),
      hasVariations: false,
      purchasePrice: 320,
      salePrice: 650,
      stock: 48,
      minStock: 10,
      variations: [],
    },
    {
      sku: "BRG-CHK",
      name: "Chicken Burger",
      category: "Burgers",
      unit: "Piece",
      description: "Char-grilled chicken patty on a toasted brioche bun.",
      imageUrl: makeSvgThumb("Chicken Burger", "#FEF7E0", "#CA8A04"),
      hasVariations: false,
      purchasePrice: 270,
      salePrice: 550,
      stock: 36,
      minStock: 10,
      variations: [],
    },
    {
      sku: "BRG-BEF",
      name: "Beef Burger",
      category: "Burgers",
      unit: "Piece",
      description: "Double smashed beef patty with cheddar and caramelized onions.",
      imageUrl: makeSvgThumb("Beef Burger", "#FCECEF", "#B91C1C"),
      hasVariations: false,
      purchasePrice: 410,
      salePrice: 820,
      stock: 6, // intentionally low stock for alert showcase!
      minStock: 10,
      variations: [],
    },
    {
      sku: "PIZ-CHK",
      name: "Chicken Pizza",
      category: "Pizza",
      unit: "Box",
      description: "Smoky tikka chicken, mozzarella, bell peppers, and signature sauce.",
      imageUrl: makeSvgThumb("Chicken Pizza", "#FFF1E6", "#EA580C"),
      hasVariations: true,
      purchasePrice: 450,
      salePrice: 950,
      stock: 0,
      minStock: 5,
      variations: [
        { name: "Small (8\")", sku: "PIZ-CHK-SM", unit: "Box", purchasePrice: 420, salePrice: 950, stock: 24, minStock: 5 },
        { name: "Medium (12\")", sku: "PIZ-CHK-MD", unit: "Box", purchasePrice: 680, salePrice: 1450, stock: 22, minStock: 5 },
        { name: "Large (15\")", sku: "PIZ-CHK-LG", unit: "Box", purchasePrice: 950, salePrice: 1950, stock: 16, minStock: 5 },
      ],
    },
    {
      sku: "PIZ-PEP",
      name: "Pepperoni Pizza",
      category: "Pizza",
      unit: "Box",
      description: "Classic beef pepperoni with extra mozzarella and oregano.",
      imageUrl: makeSvgThumb("Pepperoni Pizza", "#FDECEB", "#DC2626"),
      hasVariations: true,
      purchasePrice: 480,
      salePrice: 1050,
      stock: 0,
      minStock: 5,
      variations: [
        { name: "Small (8\")", sku: "PIZ-PEP-SM", unit: "Box", purchasePrice: 460, salePrice: 1050, stock: 18, minStock: 5 },
        { name: "Medium (12\")", sku: "PIZ-PEP-MD", unit: "Box", purchasePrice: 740, salePrice: 1600, stock: 15, minStock: 5 },
        { name: "Large (15\")", sku: "PIZ-PEP-LG", unit: "Box", purchasePrice: 1020, salePrice: 2150, stock: 12, minStock: 5 },
      ],
    },
    {
      sku: "FRS-REG",
      name: "French Fries",
      category: "Fries",
      unit: "Serving",
      description: "Golden crispy salted potato fries with garlic dip.",
      imageUrl: makeSvgThumb("French Fries", "#FEF9C3", "#EAB308"),
      hasVariations: false,
      purchasePrice: 110,
      salePrice: 320,
      stock: 75,
      minStock: 15,
      variations: [],
    },
    {
      sku: "BEV-CLD",
      name: "Cold Drink",
      category: "Beverages",
      unit: "Bottle",
      description: "Chilled carbonated soft drink.",
      imageUrl: makeSvgThumb("Cold Drink", "#E8F6F2", "#159A80"),
      hasVariations: true,
      purchasePrice: 70,
      salePrice: 150,
      stock: 0,
      minStock: 12,
      variations: [
        { name: "Regular (345ml)", sku: "BEV-CLD-REG", unit: "Bottle", purchasePrice: 70, salePrice: 150, stock: 84, minStock: 15 },
        { name: "Family (1.5L)", sku: "BEV-CLD-15L", unit: "Bottle", purchasePrice: 165, salePrice: 320, stock: 28, minStock: 8 },
      ],
    },
    {
      sku: "BEV-WTR",
      name: "Mineral Water",
      category: "Beverages",
      unit: "Bottle",
      description: "Purified chilled bottled drinking water.",
      imageUrl: makeSvgThumb("Mineral Water", "#E0F2FE", "#0284C7"),
      hasVariations: true,
      purchasePrice: 40,
      salePrice: 90,
      stock: 0,
      minStock: 15,
      variations: [
        { name: "Small (500ml)", sku: "BEV-WTR-500", unit: "Bottle", purchasePrice: 40, salePrice: 90, stock: 95, minStock: 15 },
        { name: "Large (1.5L)", sku: "BEV-WTR-15L", unit: "Bottle", purchasePrice: 80, salePrice: 170, stock: 42, minStock: 10 },
      ],
    },
    {
      sku: "DES-BRW",
      name: "Chocolate Brownie",
      category: "Desserts",
      unit: "Piece",
      description: "Warm Belgian chocolate walnut fudge brownie.",
      imageUrl: makeSvgThumb("Choc Brownie", "#F3ECE8", "#78350F"),
      hasVariations: false,
      purchasePrice: 180,
      salePrice: 420,
      stock: 4, // low stock alert!
      minStock: 8,
      variations: [],
    },
  ];

  const restProductsMap: Record<string, InstanceType<typeof Product>> = {};
  for (const def of restProductDefs) {
    let prod = await Product.findOne({
      organizationId: restaurantOrg._id,
      sku: def.sku,
    });
    if (!prod) {
      prod = await Product.create({
        organizationId: restaurantOrg._id,
        sku: def.sku,
        name: def.name,
        categoryId: restCats[def.category],
        unitId: restUnits[def.unit],
        description: def.description,
        imageUrl: def.imageUrl,
        hasVariations: def.hasVariations,
        purchasePriceMinor: toMinor(def.purchasePrice),
        salePriceMinor: toMinor(def.salePrice),
        minStockLevel: def.minStock,
        variations: def.variations.map((v) => ({
          _id: new mongoose.Types.ObjectId(),
          name: v.name,
          sku: v.sku,
          unitId: restUnits[v.unit],
          purchasePriceMinor: toMinor(v.purchasePrice),
          salePriceMinor: toMinor(v.salePrice),
          minStockLevel: v.minStock,
          imageUrl: null,
          status: "ACTIVE" as const,
        })),
        status: "ACTIVE",
        createdBy: demoAdmin._id,
      });
    }
    restProductsMap[def.sku] = prod;

    if (def.hasVariations) {
      for (let i = 0; i < prod.variations.length; i++) {
        const vDoc = prod.variations[i];
        const vDef = def.variations[i];
        await ensureStockAndInitialMovement({
          orgId: restaurantOrg._id,
          branchId: gulbergBranch._id,
          productId: prod._id,
          productName: prod.name,
          variationId: vDoc._id,
          variationName: vDoc.name,
          sku: vDoc.sku,
          quantity: vDef?.stock ?? 15,
          minStockLevel: vDoc.minStockLevel,
          actorId: demoAdmin._id,
          actorName: demoAdmin.name,
        });
      }
    } else {
      await ensureStockAndInitialMovement({
        orgId: restaurantOrg._id,
        branchId: gulbergBranch._id,
        productId: prod._id,
        productName: prod.name,
        variationId: null,
        variationName: null,
        sku: prod.sku,
        quantity: def.stock,
        minStockLevel: def.minStock,
        actorId: demoAdmin._id,
        actorName: demoAdmin.name,
      });
    }
  }

  // 10 Restaurant Tables in Gulberg Flagship
  const restTables: Array<InstanceType<typeof Table>> = [];
  for (let i = 1; i <= 10; i++) {
    const num = String(i).padStart(2, "0");
    const t = await Table.findOneAndUpdate(
      { organizationId: restaurantOrg._id, branchId: gulbergBranch._id, tableNumber: num },
      {
        $setOnInsert: {
          organizationId: restaurantOrg._id,
          branchId: gulbergBranch._id,
          tableNumber: num,
          name: `Table ${num}`,
          capacity: i <= 4 ? 2 : i <= 8 ? 4 : 6,
          status: "ACTIVE",
          occupancyStatus: "AVAILABLE",
          activeDraftId: null,
        },
      },
      { upsert: true, new: true }
    );
    restTables.push(t);
  }

  // 3 Vendors + Confirmed Purchase Receipt
  const vendorDocs: Array<InstanceType<typeof Vendor>> = [];
  for (const v of [
    {
      name: "Lahore Fresh Poultry & Meats",
      companyName: "FreshCut Foods Pvt Ltd",
      phone: "+92 300 8451122",
      email: "orders@freshcut.demo",
      address: "Kot Lakhpat Industrial Area, Lahore",
      contactPerson: "Tariq Mehmood",
      notes: "Daily chilled chicken & beef delivery before 10 AM.",
    },
    {
      name: "Golden Crust Bakery Supplies",
      companyName: "Golden Crust Mills",
      phone: "+92 321 4455667",
      email: "supply@goldencrust.demo",
      address: "Ferozepur Road, Lahore",
      contactPerson: "Sajid Ali",
      notes: "Brioche buns, pizza dough flour, and brownies.",
    },
    {
      name: "Punjab Beverage Distributors",
      companyName: "PBD Logistics",
      phone: "+92 333 9988776",
      email: "sales@pbd.demo",
      address: "Sundar Road, Lahore",
      contactPerson: "Noman Butt",
      notes: "Weekly soft drinks & mineral water crates.",
    },
  ]) {
    const doc = await Vendor.findOneAndUpdate(
      { organizationId: restaurantOrg._id, name: v.name },
      { $setOnInsert: { ...v, organizationId: restaurantOrg._id, status: "ACTIVE" } },
      { upsert: true, new: true }
    );
    vendorDocs.push(doc);
  }

  const zinger = restProductsMap["BRG-ZNG"];
  const fries = restProductsMap["FRS-REG"];
  const chickenPizza = restProductsMap["PIZ-CHK"];
  const coldDrink = restProductsMap["BEV-CLD"];
  const beefBurger = restProductsMap["BRG-BEF"];

  // Sample Confirmed Purchase Receipt (idempotent)
  await PurchaseReceipt.findOneAndUpdate(
    { organizationId: restaurantOrg._id, receiptReference: "PO-DEMO-1001" },
    {
      $setOnInsert: {
        organizationId: restaurantOrg._id,
        branchId: gulbergBranch._id,
        vendorId: vendorDocs[0]._id,
        vendorName: vendorDocs[0].name,
        receiptReference: "PO-DEMO-1001",
        receiptDate: new Date(Date.now() - 2 * 86400000),
        items: [
          {
            productId: zinger._id,
            productName: zinger.name,
            variationId: null,
            variationName: null,
            sku: zinger.sku,
            quantity: 40,
            purchasePriceMinor: zinger.purchasePriceMinor,
            lineTotalMinor: zinger.purchasePriceMinor * 40,
          },
        ],
        totalAmountMinor: zinger.purchasePriceMinor * 40,
        paymentStatus: "PAID",
        paidAmountMinor: zinger.purchasePriceMinor * 40,
        status: "CONFIRMED",
        confirmedAt: new Date(Date.now() - 2 * 86400000),
        confirmedBy: demoAdmin._id,
        confirmedByName: demoAdmin.name,
        financialEventRef: "FIN-PUR-DEMO-1001",
        notes: "Seeded confirmed vendor receipt.",
        createdBy: demoAdmin._id,
        createdByName: demoAdmin.name,
      },
    },
    { upsert: true }
  );

  // 3 Discounts
  for (const disc of [
    { name: "Weekend Offer", type: "PERCENTAGE" as const, value: 10, minOrderAmountMinor: toMinor(1000) },
    { name: "Student Discount", type: "PERCENTAGE" as const, value: 15, minOrderAmountMinor: toMinor(500) },
    { name: "Flat PKR 500 Off", type: "FIXED" as const, value: 500, minOrderAmountMinor: toMinor(2500) },
  ]) {
    await Discount.findOneAndUpdate(
      { organizationId: restaurantOrg._id, name: disc.name },
      {
        $setOnInsert: {
          organizationId: restaurantOrg._id,
          ...disc,
          status: "ACTIVE",
          createdBy: demoAdmin._id,
        },
      },
      { upsert: true }
    );
  }

  // Several Inventory Requests
  for (const r of [
    {
      requestNumber: "REQ-DEMO-0001",
      productId: beefBurger._id,
      productName: beefBurger.name,
      requestedQuantity: 30,
      unitName: "Piece (pcs)",
      reason: "Stock dropped to 6 units before dinner rush.",
      priority: "URGENT" as const,
      preferredVendorId: vendorDocs[0]._id,
      status: "PENDING" as const,
    },
    {
      requestNumber: "REQ-DEMO-0002",
      productId: null,
      productName: "Brioche Burger Buns",
      requestedQuantity: 100,
      unitName: "Piece (pcs)",
      reason: "Low bakery stock for weekend service.",
      priority: "HIGH" as const,
      preferredVendorId: vendorDocs[1]._id,
      status: "APPROVED" as const,
      adminRemarks: "Approved for tomorrow morning delivery.",
      reviewedBy: demoAdmin._id,
      reviewedByName: demoAdmin.name,
      reviewedAt: new Date(Date.now() - 3600000 * 5),
    },
    {
      requestNumber: "REQ-DEMO-0003",
      productId: fries._id,
      productName: fries.name,
      requestedQuantity: 50,
      receivedQuantity: 50,
      unitName: "Serving (srv)",
      reason: "Weekly frozen fries replenishment.",
      priority: "MEDIUM" as const,
      preferredVendorId: vendorDocs[1]._id,
      status: "FULFILLED" as const,
      adminRemarks: "Received in full and verified.",
      reviewedBy: demoAdmin._id,
      reviewedByName: demoAdmin.name,
      reviewedAt: new Date(Date.now() - 86400000),
      fulfilledBy: demoAdmin._id,
      fulfilledByName: demoAdmin.name,
      fulfilledAt: new Date(Date.now() - 86400000),
    },
  ]) {
    await InventoryRequest.findOneAndUpdate(
      { organizationId: restaurantOrg._id, requestNumber: r.requestNumber },
      {
        $setOnInsert: {
          organizationId: restaurantOrg._id,
          branchId: gulbergBranch._id,
          requestedBy: demoTeam._id,
          requestedByName: demoTeam.name,
          ...r,
        },
      },
      { upsert: true }
    );
  }

  // Active Demo Shift + Sample Historical Sales
  let activeDemoShift = await Shift.findOne({
    organizationId: restaurantOrg._id,
    branchId: gulbergBranch._id,
    status: "OPEN",
  });

  if (!activeDemoShift) {
    activeDemoShift = await Shift.create({
      organizationId: restaurantOrg._id,
      branchId: gulbergBranch._id,
      shiftNumber: "SHF-DEMO-001",
      status: "OPEN",
      openedBy: demoAdmin._id,
      openedByName: demoAdmin.name,
      openedAt: new Date(Date.now() - 3 * 3600 * 1000),
      openingCashMinor: toMinor(15000),
      openingNotes: "Demo flagship shift ready for live POS transactions.",
      expectedCashMinor: toMinor(15000),
    });
  }

  // Seed Sample Historical Sales (idempotent by orderNumber)
  const medPizza = chickenPizza.variations[1] || chickenPizza.variations[0];
  const regDrink = coldDrink.variations[0];

  const sampleOrders = [
    {
      orderNumber: "ORD-DEMO-1001",
      daysAgo: 4,
      orderType: "DINE_IN" as const,
      tableNumber: "01",
      paymentMethod: "CASH" as const,
      items: [
        { p: zinger, v: null, qty: 2, cat: "Burgers", unit: "pcs" },
        { p: fries, v: null, qty: 2, cat: "Fries", unit: "srv" },
        { p: coldDrink, v: regDrink, qty: 2, cat: "Beverages", unit: "btl" },
      ],
    },
    {
      orderNumber: "ORD-DEMO-1002",
      daysAgo: 3,
      orderType: "TAKE_AWAY" as const,
      tableNumber: null,
      paymentMethod: "CARD" as const,
      items: [
        { p: chickenPizza, v: medPizza, qty: 2, cat: "Pizza", unit: "box" },
        { p: coldDrink, v: regDrink, qty: 3, cat: "Beverages", unit: "btl" },
      ],
    },
    {
      orderNumber: "ORD-DEMO-1003",
      daysAgo: 2,
      orderType: "FOODPANDA_DELIVERY" as const,
      tableNumber: null,
      paymentMethod: "CARD" as const,
      items: [
        { p: beefBurger, v: null, qty: 2, cat: "Burgers", unit: "pcs" },
        { p: fries, v: null, qty: 2, cat: "Fries", unit: "srv" },
      ],
    },
    {
      orderNumber: "ORD-DEMO-1004",
      daysAgo: 1,
      orderType: "DINE_IN" as const,
      tableNumber: "04",
      paymentMethod: "CASH" as const,
      items: [
        { p: chickenPizza, v: medPizza, qty: 1, cat: "Pizza", unit: "box" },
        { p: zinger, v: null, qty: 3, cat: "Burgers", unit: "pcs" },
      ],
    },
    {
      orderNumber: "ORD-DEMO-1005",
      daysAgo: 0,
      orderType: "DINE_IN" as const,
      tableNumber: "03",
      paymentMethod: "CASH" as const,
      items: [
        { p: zinger, v: null, qty: 2, cat: "Burgers", unit: "pcs" },
        { p: fries, v: null, qty: 1, cat: "Fries", unit: "srv" },
        { p: coldDrink, v: regDrink, qty: 2, cat: "Beverages", unit: "btl" },
      ],
    },
    {
      orderNumber: "ORD-DEMO-1006",
      daysAgo: 0,
      orderType: "TAKE_AWAY" as const,
      tableNumber: null,
      paymentMethod: "CARD" as const,
      items: [
        { p: chickenPizza, v: medPizza, qty: 2, cat: "Pizza", unit: "box" },
        { p: fries, v: null, qty: 2, cat: "Fries", unit: "srv" },
      ],
    },
  ];

  for (const so of sampleOrders) {
    const exists = await Order.findOne({
      organizationId: restaurantOrg._id,
      orderNumber: so.orderNumber,
    });
    if (exists) continue;

    const snapshots = so.items.map((it) => {
      const price = it.v ? it.v.salePriceMinor : it.p.salePriceMinor;
      const cost = it.v ? it.v.purchasePriceMinor : it.p.purchasePriceMinor;
      return {
        productId: it.p._id,
        productName: it.p.name,
        variationId: it.v ? it.v._id : null,
        variationName: it.v ? it.v.name : null,
        sku: it.v ? it.v.sku : it.p.sku,
        categoryId: it.p.categoryId,
        categoryName: it.cat,
        unitSymbol: it.unit,
        quantity: it.qty,
        unitPriceMinor: price,
        purchasePriceMinor: cost,
        lineTotalMinor: price * it.qty,
      };
    });
    const subtotalMinor = snapshots.reduce((s, i) => s + i.lineTotalMinor, 0);
    const createdAt = new Date(Date.now() - so.daysAgo * 86400000 - 3600000);

    await Order.create({
      organizationId: restaurantOrg._id,
      branchId: gulbergBranch._id,
      shiftId: activeDemoShift._id,
      orderNumber: so.orderNumber,
      idempotencyKey: `seed-${so.orderNumber}`,
      orderType: so.orderType,
      tableNumber: so.tableNumber,
      items: snapshots,
      itemCount: snapshots.reduce((s, i) => s + i.quantity, 0),
      subtotalMinor,
      discountAmountMinor: 0,
      totalMinor: subtotalMinor,
      paymentMethod: so.paymentMethod,
      cashReceivedMinor: so.paymentMethod === "CASH" ? subtotalMinor : null,
      changeAmountMinor: so.paymentMethod === "CASH" ? 0 : null,
      status: "COMPLETED",
      cashierId: demoTeam._id,
      cashierName: demoTeam.name,
      notes: "Seeded demo order",
      createdAt,
      updatedAt: createdAt,
    });

    if (so.daysAgo === 0) {
      await Shift.findByIdAndUpdate(activeDemoShift._id, {
        $inc: {
          runningSalesMinor: subtotalMinor,
          runningOrdersCount: 1,
          ...(so.paymentMethod === "CASH"
            ? {
                runningCashSalesMinor: subtotalMinor,
                expectedCashMinor: subtotalMinor,
              }
            : { runningCardSalesMinor: subtotalMinor }),
        },
      });
    }
  }

  // Two Active Order Drafts linked to Table 02 & Table 05
  const draftDefs = [
    {
      draftNumber: "DRF-DEMO-001",
      table: restTables[1], // Table 02
      items: [
        { p: zinger, v: null, qty: 2, cat: "Burgers", unit: "pcs" },
        { p: coldDrink, v: regDrink, qty: 2, cat: "Beverages", unit: "btl" },
      ],
      notes: "Extra garlic mayo on the side",
    },
    {
      draftNumber: "DRF-DEMO-002",
      table: restTables[4], // Table 05
      items: [
        { p: chickenPizza, v: medPizza, qty: 1, cat: "Pizza", unit: "box" },
        { p: fries, v: null, qty: 1, cat: "Fries", unit: "srv" },
      ],
      notes: "Guest dining in — dessert to be added later",
    },
  ];

  for (const dd of draftDefs) {
    const exists = await OrderDraft.findOne({
      organizationId: restaurantOrg._id,
      draftNumber: dd.draftNumber,
    });
    if (exists) continue;

    const snapshots = dd.items.map((it) => {
      const price = it.v ? it.v.salePriceMinor : it.p.salePriceMinor;
      return {
        productId: it.p._id,
        productName: it.p.name,
        variationId: it.v ? it.v._id : null,
        variationName: it.v ? it.v.name : null,
        sku: it.v ? it.v.sku : it.p.sku,
        categoryId: it.p.categoryId,
        categoryName: it.cat,
        unitSymbol: it.unit,
        quantity: it.qty,
        unitPriceMinor: price,
        purchasePriceMinor: it.v ? it.v.purchasePriceMinor : it.p.purchasePriceMinor,
        lineTotalMinor: price * it.qty,
      };
    });
    const subtotalMinor = snapshots.reduce((s, i) => s + i.lineTotalMinor, 0);

    const createdDraft = await OrderDraft.create({
      organizationId: restaurantOrg._id,
      branchId: gulbergBranch._id,
      shiftId: activeDemoShift._id,
      draftNumber: dd.draftNumber,
      tableId: dd.table._id,
      tableNumber: dd.table.tableNumber,
      orderType: "DINE_IN",
      source: "POS",
      items: snapshots,
      subtotalMinor,
      discountAmountMinor: 0,
      totalMinor: subtotalMinor,
      notes: dd.notes,
      status: "ACTIVE",
      createdBy: demoTeam._id,
      createdByName: demoTeam.name,
    });

    await Table.findByIdAndUpdate(dd.table._id, {
      $set: { occupancyStatus: "OCCUPIED", activeDraftId: createdDraft._id },
    });
  }

  // Enable Digital Menu for Ozorko Demo Restaurant
  await DigitalMenuSettings.findOneAndUpdate(
    { organizationId: restaurantOrg._id },
    {
      $setOnInsert: {
        organizationId: restaurantOrg._id,
        enabled: true,
        publicSlug: "ozorko-demo-restaurant",
        tagline: "Freshly crafted burgers, stone-baked pizzas & chilled drinks",
        welcomeMessage:
          "Scan, browse, and place your order directly to our Gulberg Flagship counter.",
        showOutOfStock: true,
        allowCustomerNotes: true,
        defaultBranchId: gulbergBranch._id,
        updatedBy: demoAdmin._id,
      },
    },
    { upsert: true }
  );

  // =========================================================================
  // 3. DEMO ORG 2: METRO MART EXPRESS (General Retail — POS & Inventory ONLY)
  // =========================================================================
  const retailOrg = await Organization.findOneAndUpdate(
    { slug: "metro-mart-express" },
    {
      $setOnInsert: {
        name: "Metro Mart Express",
        slug: "metro-mart-express",
        businessType: "RETAIL",
        ownerName: retailAdminName,
        email: retailAdminEmail,
        phone: "+92 321 9876543",
        address: "Main Boulevard, Johar Town, Lahore",
        currency: "PKR",
        timezone: "Asia/Karachi",
        status: "ACTIVE",
        isDemo: true,
        allowedOrderTypes: ["GENERAL_SALE", "TAKE_AWAY"],
      },
    },
    { upsert: true, new: true }
  );

  const retailLogoSvg = makeSvgThumb("METRO", "#EFF6FF", "#2563EB");
  await BrandingSettings.findOneAndUpdate(
    { organizationId: retailOrg._id },
    {
      $setOnInsert: {
        organizationId: retailOrg._id,
        useCustomTheme: true,
        logoUrl: retailLogoSvg,
        primaryColor: "#2563EB",
        primaryDarkColor: "#1D4ED8",
        secondaryColor: "#0F172A",
        softAccentColor: "#EFF6FF",
        extractedColors: ["#2563EB", "#1D4ED8", "#0F172A"],
        updatedBy: superAdmin._id,
      },
    },
    { upsert: true }
  );

  await upsertModules(
    retailOrg._id,
    RETAIL_POS_INVENTORY_MODULES,
    superAdmin._id
  );

  const metroBranch = await Branch.findOneAndUpdate(
    { organizationId: retailOrg._id, code: "JT-01" },
    {
      $setOnInsert: {
        organizationId: retailOrg._id,
        name: "Johar Town Store",
        code: "JT-01",
        address: "Main Boulevard, Johar Town, Lahore",
        phone: "+92 42 35301122",
        email: "store@metromart.demo",
        status: "ACTIVE",
        isDefault: true,
      },
    },
    { upsert: true, new: true }
  );

  await Department.findOneAndUpdate(
    { organizationId: retailOrg._id, branchId: metroBranch._id, name: "Store Operations" },
    {
      $setOnInsert: {
        organizationId: retailOrg._id,
        branchId: metroBranch._id,
        name: "Store Operations",
        description: "Counter checkout and shelf replenishment.",
        status: "ACTIVE",
      },
    },
    { upsert: true }
  );

  let retailAdmin = await User.findOne({ username: retailAdminUsername });
  if (!retailAdmin) {
    retailAdmin = await User.create({
      name: retailAdminName,
      username: retailAdminUsername,
      email: retailAdminEmail,
      passwordHash: await bcrypt.hash(retailAdminPassword, 12),
      role: "ADMIN",
      organizationId: retailOrg._id,
      branchIds: [metroBranch._id],
      status: "ACTIVE",
    });
  }

  // Retail Custom Units
  const retailUnits: Record<string, mongoose.Types.ObjectId> = {};
  for (const u of [
    { name: "Piece", symbol: "pcs", description: "Individual retail item" },
    { name: "Pack", symbol: "pk", description: "Pack of 12 units" },
    { name: "Box", symbol: "box", description: "Wholesale carton / box of 100" },
    { name: "Dozen", symbol: "dz", description: "Set of 12" },
  ]) {
    const doc = await ProductUnit.findOneAndUpdate(
      { organizationId: retailOrg._id, name: u.name },
      { $setOnInsert: { ...u, organizationId: retailOrg._id, status: "ACTIVE" } },
      { upsert: true, new: true }
    );
    retailUnits[u.name] = doc._id;
  }

  // Retail Categories
  const retailCats: Record<string, mongoose.Types.ObjectId> = {};
  for (const c of [
    { name: "Stationery", description: "Office supplies, clips, pens, and notebooks." },
    { name: "Electronics Accessories", description: "Cables, adapters, mice, and peripherals." },
  ]) {
    const doc = await ProductCategory.findOneAndUpdate(
      { organizationId: retailOrg._id, name: c.name },
      { $setOnInsert: { ...c, organizationId: retailOrg._id, status: "ACTIVE" } },
      { upsert: true, new: true }
    );
    retailCats[c.name] = doc._id;
  }

  // Retail Products (Binder Clips with Single / Pack of 12 / Box of 100 variations!)
  const retailDefs = [
    {
      sku: "STA-CLIP",
      name: "Binder Clips",
      category: "Stationery",
      unit: "Piece",
      description: "Heavy-duty steel binder clips available in single piece, pack of 12, or box of 100.",
      imageUrl: makeSvgThumb("Binder Clips", "#E8F6F2", "#0F766E"),
      hasVariations: true,
      purchasePrice: 12,
      salePrice: 25,
      stock: 0,
      minStock: 10,
      variations: [
        { name: "Single Piece", sku: "STA-CLIP-1", unit: "Piece", purchasePrice: 12, salePrice: 25, stock: 160, minStock: 20 },
        { name: "Pack of 12", sku: "STA-CLIP-12", unit: "Pack", purchasePrice: 130, salePrice: 240, stock: 45, minStock: 8 },
        { name: "Box of 100", sku: "STA-CLIP-100", unit: "Box", purchasePrice: 980, salePrice: 1750, stock: 14, minStock: 3 },
      ],
    },
    {
      sku: "STA-PEN",
      name: "Gel Ink Pens",
      category: "Stationery",
      unit: "Piece",
      description: "Smooth 0.5mm blue gel ink pens.",
      imageUrl: makeSvgThumb("Gel Pens", "#E0F2FE", "#2563EB"),
      hasVariations: true,
      purchasePrice: 35,
      salePrice: 70,
      stock: 0,
      minStock: 15,
      variations: [
        { name: "Single Pen", sku: "STA-PEN-1", unit: "Piece", purchasePrice: 35, salePrice: 70, stock: 120, minStock: 20 },
        { name: "Pack of 12", sku: "STA-PEN-12", unit: "Pack", purchasePrice: 380, salePrice: 720, stock: 25, minStock: 5 },
      ],
    },
    {
      sku: "STA-NBK",
      name: "Spiral Notebooks",
      category: "Stationery",
      unit: "Piece",
      description: "Hardcover 200-page ruled spiral notebooks.",
      imageUrl: makeSvgThumb("Notebooks", "#FEF3C7", "#D97706"),
      hasVariations: true,
      purchasePrice: 160,
      salePrice: 320,
      stock: 0,
      minStock: 10,
      variations: [
        { name: "A5 Pocket", sku: "STA-NBK-A5", unit: "Piece", purchasePrice: 160, salePrice: 320, stock: 40, minStock: 8 },
        { name: "A4 Register", sku: "STA-NBK-A4", unit: "Piece", purchasePrice: 260, salePrice: 480, stock: 32, minStock: 8 },
      ],
    },
    {
      sku: "ELC-USBC",
      name: "USB-C Fast Charging Cable",
      category: "Electronics Accessories",
      unit: "Piece",
      description: "Braided 60W USB-C to USB-C 1.5m cable.",
      imageUrl: makeSvgThumb("USB-C Cable", "#F3E8FF", "#7C3AED"),
      hasVariations: false,
      purchasePrice: 450,
      salePrice: 890,
      stock: 30,
      minStock: 6,
      variations: [],
    },
    {
      sku: "ELC-MOU",
      name: "Wireless Optical Mouse",
      category: "Electronics Accessories",
      unit: "Piece",
      description: "Silent-click 2.4GHz ergonomic wireless mouse.",
      imageUrl: makeSvgThumb("Wireless Mouse", "#ECFDF5", "#059669"),
      hasVariations: false,
      purchasePrice: 950,
      salePrice: 1650,
      stock: 18,
      minStock: 5,
      variations: [],
    },
  ];

  for (const def of retailDefs) {
    let prod = await Product.findOne({ organizationId: retailOrg._id, sku: def.sku });
    if (!prod) {
      prod = await Product.create({
        organizationId: retailOrg._id,
        sku: def.sku,
        name: def.name,
        categoryId: retailCats[def.category],
        unitId: retailUnits[def.unit],
        description: def.description,
        imageUrl: def.imageUrl,
        hasVariations: def.hasVariations,
        purchasePriceMinor: toMinor(def.purchasePrice),
        salePriceMinor: toMinor(def.salePrice),
        minStockLevel: def.minStock,
        variations: def.variations.map((v) => ({
          _id: new mongoose.Types.ObjectId(),
          name: v.name,
          sku: v.sku,
          unitId: retailUnits[v.unit],
          purchasePriceMinor: toMinor(v.purchasePrice),
          salePriceMinor: toMinor(v.salePrice),
          minStockLevel: v.minStock,
          imageUrl: null,
          status: "ACTIVE" as const,
        })),
        status: "ACTIVE",
        createdBy: retailAdmin._id,
      });
    }

    if (def.hasVariations) {
      for (let i = 0; i < prod.variations.length; i++) {
        const vDoc = prod.variations[i];
        const vDef = def.variations[i];
        await ensureStockAndInitialMovement({
          orgId: retailOrg._id,
          branchId: metroBranch._id,
          productId: prod._id,
          productName: prod.name,
          variationId: vDoc._id,
          variationName: vDoc.name,
          sku: vDoc.sku,
          quantity: vDef?.stock ?? 20,
          minStockLevel: vDoc.minStockLevel,
          actorId: retailAdmin._id,
          actorName: retailAdmin.name,
        });
      }
    } else {
      await ensureStockAndInitialMovement({
        orgId: retailOrg._id,
        branchId: metroBranch._id,
        productId: prod._id,
        productName: prod.name,
        variationId: null,
        variationName: null,
        sku: prod.sku,
        quantity: def.stock,
        minStockLevel: def.minStock,
        actorId: retailAdmin._id,
        actorName: retailAdmin.name,
      });
    }
  }

  await Vendor.findOneAndUpdate(
    { organizationId: retailOrg._id, name: "National Stationery & Tech Wholesale" },
    {
      $setOnInsert: {
        organizationId: retailOrg._id,
        name: "National Stationery & Tech Wholesale",
        companyName: "NST Trading Co",
        phone: "+92 301 5556677",
        email: "wholesale@nst.demo",
        address: "Urdu Bazaar, Lahore",
        contactPerson: "Kashif Iqbal",
        status: "ACTIVE",
      },
    },
    { upsert: true }
  );

  // Active shift for Metro Mart Express
  const retailShift = await Shift.findOne({
    organizationId: retailOrg._id,
    branchId: metroBranch._id,
    status: "OPEN",
  });
  if (!retailShift) {
    await Shift.create({
      organizationId: retailOrg._id,
      branchId: metroBranch._id,
      shiftNumber: "SHF-MTR-001",
      status: "OPEN",
      openedBy: retailAdmin._id,
      openedByName: retailAdmin.name,
      openedAt: new Date(Date.now() - 2 * 3600 * 1000),
      openingCashMinor: toMinor(10000),
      openingNotes: "Retail counter shift open",
      expectedCashMinor: toMinor(10000),
    });
  }

  // 4. Sample Pending Access Request
  await BusinessAccessRequest.findOneAndUpdate(
    { email: "onboarding@crescent-installments.demo" },
    {
      $setOnInsert: {
        businessName: "Crescent Home Appliances",
        contactName: "Hamza Raza",
        email: "onboarding@crescent-installments.demo",
        phone: "+92 333 5550199",
        businessType: "INSTALLMENT",
        branchCount: 3,
        interestedModules: [
          "pos_terminal",
          "products",
          "customers",
          "customer_credit",
          "installments",
          "reports",
        ],
        notes:
          "Looking to unify installment schedules and branch inventory across 3 showrooms.",
        status: "PENDING",
      },
    },
    { upsert: true }
  );

  const existingAudit = await AuditLog.countDocuments({
    action: "STAGE2_SEED_COMPLETED",
  });
  if (existingAudit === 0) {
    await AuditLog.create({
      organizationId: restaurantOrg._id,
      actorId: superAdmin._id,
      actorName: superAdmin.name,
      actorRole: "SUPER_ADMIN",
      action: "STAGE2_SEED_COMPLETED",
      entityType: "Organization",
      entityId: restaurantOrg._id.toString(),
      summary:
        "Seeded Stage 02 Inventory & Business Operations demo data for Ozorko Demo Restaurant and Metro Mart Express.",
    });
  }

  // 5. Stage 03 Demo Data (Customers, Credit, Installments, HR, Attendance, Payroll, Expenses)
  await seedStage3DemoData({
    restaurantOrgId: restaurantOrg._id,
    restaurantMainBranchId: gulbergBranch._id,
    restaurantSecondBranchId: dhaBranch._id,
    restaurantAdminId: demoAdmin._id,
    restaurantAdminName: demoAdmin.name,
    restaurantTeamId: demoTeam._id,
    restaurantTeamName: demoTeam.name,
    retailOrgId: retailOrg._id,
    retailBranchId: metroBranch._id,
    retailAdminId: retailAdmin._id,
    retailAdminName: retailAdmin.name,
  });

  // 6. Stage 04 Demo Data (30-day sales, double-entry Finance reconciliation, Retail team)
  await seedStage4DemoData({
    restaurantOrgId: restaurantOrg._id,
    restaurantMainBranchId: gulbergBranch._id,
    restaurantSecondBranchId: dhaBranch._id,
    restaurantAdminId: demoAdmin._id,
    restaurantAdminName: demoAdmin.name,
    retailOrgId: retailOrg._id,
    retailBranchId: metroBranch._id,
    retailAdminId: retailAdmin._id,
    retailAdminName: retailAdmin.name,
    retailCashierPassword: demoTeamPassword,
  });

  console.log("Stage 01 + Stage 02 + Stage 03 + Stage 04 idempotent seed completed successfully.");
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error("Seed error:", err);
  process.exit(1);
});

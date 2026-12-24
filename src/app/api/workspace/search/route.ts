import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  requireTenantContext,
  resolveAuthorizedBranchFilter,
} from "@/lib/tenant";
import {
  Customer,
  Employee,
  InstallmentPlan,
  JournalEntry,
  Order,
  Product,
  Vendor,
} from "@/models";
import type { ModuleId } from "@/types";

export interface GlobalSearchItem {
  id: string;
  category:
    | "Product"
    | "Customer"
    | "Order"
    | "Employee"
    | "Vendor"
    | "Installment"
    | "Journal";
  title: string;
  subtitle: string;
  href: string;
}

export async function GET(request: Request) {
  try {
    const ctx = await requireTenantContext();
    await connectDB();

    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim() || "";
    if (q.length < 2) {
      return NextResponse.json({ results: [] });
    }

    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const branchFilter = await resolveAuthorizedBranchFilter(
      ctx,
      searchParams.get("branchId")
    );
    const branchMatch = branchFilter ? { branchId: { $in: branchFilter } } : {};
    const regex = { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
    const isAdmin = ctx.user.role === "ADMIN" || ctx.user.role === "SUPER_ADMIN";
    const hasAny = (...mods: ModuleId[]) =>
      mods.some((m) => ctx.effectiveModules.includes(m));

    const results: GlobalSearchItem[] = [];

    const tasks: Array<Promise<void>> = [];

    if (hasAny("products", "pos_terminal")) {
      tasks.push(
        Product.find({
          organizationId: orgObjId,
          $or: [{ name: regex }, { sku: regex }],
        })
          .select("_id name sku salePriceMinor")
          .limit(5)
          .lean()
          .then((rows) => {
            for (const p of rows) {
              results.push({
                id: `prod-${p._id}`,
                category: "Product",
                title: p.name,
                subtitle: `SKU ${p.sku} • ${(p.salePriceMinor / 100).toLocaleString()} ${ctx.organization.currency}`,
                href: "/workspace/inventory/products",
              });
            }
          })
      );
    }

    if (hasAny("customers", "customer_credit", "installments")) {
      tasks.push(
        Customer.find({
          organizationId: orgObjId,
          $or: [{ fullName: regex }, { phone: regex }, { customerCode: regex }],
        })
          .select("_id fullName customerCode phone")
          .limit(5)
          .lean()
          .then((rows) => {
            for (const c of rows) {
              results.push({
                id: `cust-${c._id}`,
                category: "Customer",
                title: c.fullName,
                subtitle: `${c.customerCode} • ${c.phone}`,
                href: `/workspace/customers/${c._id.toString()}`,
              });
            }
          })
      );
    }

    if (hasAny("order_desk", "pos_terminal")) {
      tasks.push(
        Order.find({
          organizationId: orgObjId,
          ...branchMatch,
          $or: [{ orderNumber: regex }, { customerName: regex }, { tableNumber: regex }],
        })
          .select("_id orderNumber totalMinor paymentMethod customerName")
          .sort({ createdAt: -1 })
          .limit(5)
          .lean()
          .then((rows) => {
            for (const o of rows) {
              results.push({
                id: `ord-${o._id}`,
                category: "Order",
                title: o.orderNumber,
                subtitle: `${(o.totalMinor / 100).toLocaleString()} ${ctx.organization.currency} • ${o.paymentMethod}${o.customerName ? ` • ${o.customerName}` : ""}`,
                href: "/workspace/orders",
              });
            }
          })
      );
    }

    if (hasAny("employees")) {
      tasks.push(
        Employee.find({
          organizationId: orgObjId,
          ...branchMatch,
          $or: [{ fullName: regex }, { employeeCode: regex }, { designation: regex }],
        })
          .select("_id fullName employeeCode designation")
          .limit(5)
          .lean()
          .then((rows) => {
            for (const e of rows) {
              results.push({
                id: `emp-${e._id}`,
                category: "Employee",
                title: e.fullName,
                subtitle: `${e.employeeCode} • ${e.designation}`,
                href: isAdmin
                  ? `/workspace/hr/employees/${e._id.toString()}`
                  : "/workspace/hr/employees",
              });
            }
          })
      );
    }

    if (hasAny("vendors")) {
      tasks.push(
        Vendor.find({
          organizationId: orgObjId,
          $or: [{ name: regex }, { companyName: regex }, { phone: regex }],
        })
          .select("_id name companyName phone")
          .limit(5)
          .lean()
          .then((rows) => {
            for (const v of rows) {
              results.push({
                id: `vnd-${v._id}`,
                category: "Vendor",
                title: v.name,
                subtitle: `${v.companyName || "Supplier"} • ${v.phone}`,
                href: `/workspace/inventory/vendors/${v._id.toString()}`,
              });
            }
          })
      );
    }

    if (hasAny("installments")) {
      tasks.push(
        InstallmentPlan.find({
          organizationId: orgObjId,
          ...branchMatch,
          $or: [{ planNumber: regex }, { customerName: regex }, { orderNumber: regex }],
        })
          .select("_id planNumber customerName status")
          .limit(5)
          .lean()
          .then((rows) => {
            for (const p of rows) {
              results.push({
                id: `emi-${p._id}`,
                category: "Installment",
                title: p.planNumber,
                subtitle: `${p.customerName} • ${p.status}`,
                href: "/workspace/customers/installments",
              });
            }
          })
      );
    }

    if (isAdmin && hasAny("transactions", "chart_of_accounts")) {
      tasks.push(
        JournalEntry.find({
          organizationId: orgObjId,
          ...branchMatch,
          $or: [{ referenceNumber: regex }, { description: regex }],
        })
          .select("_id referenceNumber description totalDebitMinor")
          .sort({ transactionDate: -1 })
          .limit(5)
          .lean()
          .then((rows) => {
            for (const j of rows) {
              results.push({
                id: `jrn-${j._id}`,
                category: "Journal",
                title: j.referenceNumber,
                subtitle: `${j.description} (${(j.totalDebitMinor / 100).toLocaleString()} ${ctx.organization.currency})`,
                href: "/workspace/finance",
              });
            }
          })
      );
    }

    await Promise.all(tasks);
    return NextResponse.json({ results: results.slice(0, 20) });
  } catch (err) {
    return handleApiError(err);
  }
}

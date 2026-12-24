"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  CalendarClock,
  CreditCard,
  Printer,
  ShoppingBag,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState, PageSkeleton } from "@/components/ui/states";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/utils";
import { openPrintableHtmlDocument } from "@/lib/export";
import {
  CUSTOMER_TYPE_LABELS,
  PAYMENT_METHOD_LABELS,
  type CustomerType,
  type PaymentMethod,
} from "@/types";

interface CustomerProfileResponse {
  customer: {
    id: string;
    customerCode: string;
    fullName: string;
    phone: string;
    email: string;
    address: string;
    identificationNumber: string;
    customerType: CustomerType;
    creditLimitMinor: number;
    openingBalanceMinor: number;
    outstandingCreditMinor: number;
    notes: string;
    status: "ACTIVE" | "INACTIVE";
    createdAt: string;
  };
  metrics: {
    totalPurchasesMinor: number;
    totalOrdersCount: number;
    totalAmountPaidMinor: number;
    outstandingCreditMinor: number;
    outstandingInstallmentsMinor: number;
  };
  orders: Array<{
    id: string;
    orderNumber: string;
    totalMinor: number;
    paymentMethod: PaymentMethod;
    itemCount: number;
    createdAt: string;
  }>;
  creditEntries: Array<{
    id: string;
    referenceNumber: string;
    orderNumber: string | null;
    transactionType: string;
    debitMinor: number;
    creditMinor: number;
    previousBalanceMinor: number;
    newBalanceMinor: number;
    dueDate: string | null;
    recordedByName: string;
    notes: string;
    createdAt: string;
  }>;
  installmentPlans: Array<{
    id: string;
    planNumber: string;
    orderNumber: string;
    productSummary: string;
    totalSaleMinor: number;
    downPaymentMinor: number;
    amountPaidMinor: number;
    outstandingMinor: number;
    numberOfInstallments: number;
    frequency: string;
    status: string;
    createdAt: string;
  }>;
  installmentPayments: Array<{
    id: string;
    receiptNumber: string;
    planNumber: string;
    amountMinor: number;
    paymentMethod: string;
    recordedByName: string;
    paidAt: string;
  }>;
}

export default function CustomerProfilePage() {
  const params = useParams();
  const id = String(params.id || "");
  const { organization } = useWorkspace();

  const [data, setData] = useState<CustomerProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"orders" | "credit" | "installments" | "payments">("orders");

  const loadProfile = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/workspace/customers/${id}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load profile");
      setData(json);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load customer");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  function printStatement() {
    if (!data) return;
    const rows = data.creditEntries
      .map(
        (e) => `<tr>
          <td>${formatDate(e.createdAt, true)}</td>
          <td>${e.referenceNumber}</td>
          <td>${e.transactionType.replace(/_/g, " ")}</td>
          <td class="right">${e.debitMinor ? formatMoney(e.debitMinor, organization.currency) : "—"}</td>
          <td class="right">${e.creditMinor ? formatMoney(e.creditMinor, organization.currency) : "—"}</td>
          <td class="right"><strong>${formatMoney(e.newBalanceMinor, organization.currency)}</strong></td>
        </tr>`
      )
      .join("");
    openPrintableHtmlDocument(
      `Customer Statement — ${data.customer.fullName}`,
      `<h1>${organization.name} — Customer Statement</h1>
      <div class="meta">
        Customer: <strong>${data.customer.fullName}</strong> (${data.customer.customerCode}) • Phone: ${data.customer.phone}<br/>
        Generated: ${formatDate(new Date(), true)} • Outstanding Credit: <strong>${formatMoney(data.customer.outstandingCreditMinor, organization.currency)}</strong>
      </div>
      <table>
        <thead><tr><th>Date</th><th>Ref #</th><th>Type</th><th class="right">Debit</th><th class="right">Credit</th><th class="right">Balance</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="6">No credit ledger entries recorded.</td></tr>'}</tbody>
      </table>`
    );
  }

  if (loading || !data) return <PageSkeleton />;

  const { customer, metrics } = data;
  const combinedPayments = [
    ...data.creditEntries
      .filter((e) => e.transactionType === "REPAYMENT")
      .map((e) => ({
        id: e.id,
        ref: e.referenceNumber,
        kind: "Credit Repayment",
        amountMinor: e.creditMinor,
        recordedBy: e.recordedByName,
        date: e.createdAt,
      })),
    ...data.installmentPayments.map((p) => ({
      id: p.id,
      ref: p.receiptNumber,
      kind: `EMI Payment (${p.planNumber})`,
      amountMinor: p.amountMinor,
      recordedBy: p.recordedByName,
      date: p.paidAt,
    })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-xs">
        <Link
          href="/workspace/customers"
          className="inline-flex items-center gap-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] font-semibold"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Customers
        </Link>
      </div>

      <PageHeader
        title={customer.fullName}
        description={`${customer.customerCode} • ${CUSTOMER_TYPE_LABELS[customer.customerType]} • ${customer.phone}`}
        actions={
          <div className="flex items-center gap-2">
            <Badge variant={customer.status === "ACTIVE" ? "success" : "neutral"}>
              {customer.status}
            </Badge>
            <Button variant="outline" size="sm" onClick={printStatement}>
              <Printer className="h-3.5 w-3.5" />
              Print Statement
            </Button>
          </div>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Total Purchases</p>
          <p className="mt-1.5 text-lg font-extrabold text-[var(--text-primary)]">
            {formatMoney(metrics.totalPurchasesMinor, organization.currency)}
          </p>
          <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
            {metrics.totalOrdersCount} orders
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Total Amount Paid</p>
          <p className="mt-1.5 text-lg font-extrabold text-emerald-600">
            {formatMoney(metrics.totalAmountPaidMinor, organization.currency)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Outstanding Credit</p>
          <p className="mt-1.5 text-lg font-extrabold text-amber-600">
            {formatMoney(metrics.outstandingCreditMinor, organization.currency)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Credit Limit</p>
          <p className="mt-1.5 text-lg font-extrabold text-[var(--text-primary)]">
            {customer.creditLimitMinor > 0
              ? formatMoney(customer.creditLimitMinor, organization.currency)
              : "Unrestricted"}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">EMI Balance</p>
          <p className="mt-1.5 text-lg font-extrabold text-[var(--brand-text)]">
            {formatMoney(metrics.outstandingInstallmentsMinor, organization.currency)}
          </p>
        </Card>
      </div>

      {/* Contact Details Card */}
      <Card className="p-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div>
          <p className="text-[var(--text-muted)]">Email</p>
          <p className="font-semibold text-[var(--text-primary)] mt-0.5">
            {customer.email || "—"}
          </p>
        </div>
        <div>
          <p className="text-[var(--text-muted)]">Address</p>
          <p className="font-semibold text-[var(--text-primary)] mt-0.5">
            {customer.address || "—"}
          </p>
        </div>
        <div>
          <p className="text-[var(--text-muted)]">ID / Notes</p>
          <p className="font-semibold text-[var(--text-primary)] mt-0.5">
            {[customer.identificationNumber, customer.notes]
              .filter(Boolean)
              .join(" — ") || "—"}
          </p>
        </div>
      </Card>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--border-subtle)] pb-2">
        {(
          [
            { id: "orders", label: `Orders (${data.orders.length})`, icon: ShoppingBag },
            { id: "credit", label: `Credit Ledger (${data.creditEntries.length})`, icon: Wallet },
            {
              id: "installments",
              label: `Installment Plans (${data.installmentPlans.length})`,
              icon: CalendarClock,
            },
            {
              id: "payments",
              label: `Payments (${combinedPayments.length})`,
              icon: CreditCard,
            },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                tab === t.id
                  ? "bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]"
                  : "bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <Card className="overflow-hidden">
        {tab === "orders" &&
          (data.orders.length === 0 ? (
            <EmptyState
              icon={<ShoppingBag className="h-5 w-5" />}
              title="No orders linked yet"
              description="Orders billed to this customer in POS will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 text-left text-xs uppercase text-[var(--text-muted)]">
                    <th className="px-4 py-3">Order #</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Items</th>
                    <th className="px-4 py-3">Payment</th>
                    <th className="px-4 py-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {data.orders.map((o) => (
                    <tr key={o.id}>
                      <td className="px-4 py-3 font-mono font-bold">{o.orderNumber}</td>
                      <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                        {formatDate(o.createdAt, true)}
                      </td>
                      <td className="px-4 py-3">{o.itemCount}</td>
                      <td className="px-4 py-3">
                        <Badge variant="info">
                          {PAYMENT_METHOD_LABELS[o.paymentMethod]}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right font-bold">
                        {formatMoney(o.totalMinor, organization.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}

        {tab === "credit" &&
          (data.creditEntries.length === 0 ? (
            <EmptyState
              icon={<Wallet className="h-5 w-5" />}
              title="No credit ledger transactions"
              description="Credit sales and repayments for this customer will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 text-left text-xs uppercase text-[var(--text-muted)]">
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Ref #</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3 text-right">Debit</th>
                    <th className="px-4 py-3 text-right">Credit</th>
                    <th className="px-4 py-3 text-right">Balance</th>
                    <th className="px-4 py-3">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {data.creditEntries.map((e) => (
                    <tr key={e.id}>
                      <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                        {formatDate(e.createdAt, true)}
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold text-xs">
                        {e.referenceNumber}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            e.transactionType === "REPAYMENT"
                              ? "success"
                              : e.transactionType === "REVERSAL"
                                ? "warning"
                                : "info"
                          }
                        >
                          {e.transactionType.replace(/_/g, " ")}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right text-amber-600 font-semibold">
                        {e.debitMinor > 0
                          ? formatMoney(e.debitMinor, organization.currency)
                          : "—"}
                      </td>
                      <td className="px-4 py-3 text-right text-emerald-600 font-semibold">
                        {e.creditMinor > 0
                          ? formatMoney(e.creditMinor, organization.currency)
                          : "—"}
                      </td>
                      <td className="px-4 py-3 text-right font-bold">
                        {formatMoney(e.newBalanceMinor, organization.currency)}
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                        {e.notes || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}

        {tab === "installments" &&
          (data.installmentPlans.length === 0 ? (
            <EmptyState
              icon={<CalendarClock className="h-5 w-5" />}
              title="No installment plans"
              description="EMI sales created in POS for this customer will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 text-left text-xs uppercase text-[var(--text-muted)]">
                    <th className="px-4 py-3">Plan #</th>
                    <th className="px-4 py-3">Products</th>
                    <th className="px-4 py-3 text-right">Sale</th>
                    <th className="px-4 py-3 text-right">Paid</th>
                    <th className="px-4 py-3 text-right">Remaining</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {data.installmentPlans.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3 font-mono font-bold text-xs">
                        {p.planNumber}
                      </td>
                      <td className="px-4 py-3 text-xs">{p.productSummary}</td>
                      <td className="px-4 py-3 text-right">
                        {formatMoney(p.totalSaleMinor, organization.currency)}
                      </td>
                      <td className="px-4 py-3 text-right text-emerald-600 font-semibold">
                        {formatMoney(p.amountPaidMinor, organization.currency)}
                      </td>
                      <td className="px-4 py-3 text-right font-bold">
                        {formatMoney(p.outstandingMinor, organization.currency)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            p.status === "COMPLETED"
                              ? "success"
                              : p.status === "OVERDUE"
                                ? "danger"
                                : "info"
                          }
                        >
                          {p.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}

        {tab === "payments" &&
          (combinedPayments.length === 0 ? (
            <EmptyState
              icon={<CreditCard className="h-5 w-5" />}
              title="No repayments recorded"
              description="Credit repayments and installment collections will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 text-left text-xs uppercase text-[var(--text-muted)]">
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Receipt #</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Recorded By</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {combinedPayments.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                        {formatDate(p.date, true)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-bold">
                        {p.ref}
                      </td>
                      <td className="px-4 py-3 text-xs">{p.kind}</td>
                      <td className="px-4 py-3 text-xs">{p.recordedBy}</td>
                      <td className="px-4 py-3 text-right font-bold text-emerald-600">
                        {formatMoney(p.amountMinor, organization.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
      </Card>
    </div>
  );
}

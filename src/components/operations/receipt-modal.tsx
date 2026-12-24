"use client";

import React, { useState } from "react";
import { Download, Printer, Receipt as ReceiptIcon } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/utils";
import {
  ORDER_TYPE_LABELS,
  PAYMENT_METHOD_LABELS,
  type OrderType,
  type PaymentMethod,
} from "@/types";

export interface ReceiptOrderData {
  id: string;
  orderNumber: string;
  orderType: OrderType;
  tableNumber?: string | null;
  customerName?: string | null;
  installmentPlanNumber?: string | null;
  cashierName: string;
  branchName: string;
  branchAddress?: string;
  branchPhone?: string;
  items: Array<{
    productName: string;
    variationName?: string | null;
    sku: string;
    unitSymbol?: string;
    quantity: number;
    unitPriceMinor: number;
    lineTotalMinor: number;
  }>;
  discountName?: string | null;
  subtotalMinor: number;
  discountAmountMinor: number;
  totalMinor: number;
  paymentMethod: PaymentMethod;
  cashReceivedMinor?: number | null;
  changeAmountMinor?: number | null;
  notes?: string;
  createdAt: string;
}

export function ReceiptModal({
  open,
  onClose,
  order,
  organization,
  onNewOrder,
}: {
  open: boolean;
  onClose: () => void;
  order: ReceiptOrderData | null;
  organization: {
    name: string;
    logoUrl: string | null;
    currency: string;
    phone: string;
    address: string;
  };
  onNewOrder?: () => void;
}) {
  const [layout, setLayout] = useState<"80mm" | "a4">("80mm");

  if (!order) return null;

  function triggerPrint(targetLayout: "80mm" | "a4") {
    if (!order) return;
    const isThermal = targetLayout === "80mm";
    const rowsHtml = order.items
      .map(
        (item) => `
      <tr>
        <td style="padding:4px 0;vertical-align:top;">
          <div style="font-weight:600;">${item.productName}${
            item.variationName ? ` (${item.variationName})` : ""
          }</div>
          <div style="font-size:10px;color:#555;">${item.quantity} × ${formatMoney(
            item.unitPriceMinor,
            organization.currency
          )}</div>
        </td>
        <td style="padding:4px 0;text-align:right;font-weight:600;white-space:nowrap;vertical-align:top;">
          ${formatMoney(item.lineTotalMinor, organization.currency)}
        </td>
      </tr>`
      )
      .join("");

    const win = window.open("", "_blank", isThermal ? "width=400,height=720" : "width=860,height=840");
    if (!win) {
      window.print();
      return;
    }

    win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Receipt ${order.orderNumber}</title>
  <style>
    @page { size: ${isThermal ? "80mm auto" : "A4 portrait"}; margin: ${isThermal ? "4mm" : "14mm"}; }
    * { box-sizing: border-box; font-family: ${isThermal ? "'Courier New', monospace" : "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"}; }
    body { margin: 0; padding: ${isThermal ? "6px" : "20px"}; color: #111; font-size: ${isThermal ? "11px" : "13px"}; width: ${isThermal ? "72mm" : "100%"}; margin-inline: auto; }
    .center { text-align: center; }
    .divider { border-top: 1px dashed #888; margin: 10px 0; }
    table { width: 100%; border-collapse: collapse; }
    .row { display: flex; justify-content: space-between; margin: 4px 0; }
    .total { font-size: ${isThermal ? "14px" : "16px"}; font-weight: 800; }
  </style>
</head>
<body>
  <div class="center">
    ${
      organization.logoUrl
        ? `<img src="${organization.logoUrl}" alt="${organization.name}" style="max-height:44px;max-width:140px;object-fit:contain;margin-bottom:6px;" />`
        : ""
    }
    <div style="font-size:${isThermal ? "15px" : "20px"};font-weight:800;">${organization.name}</div>
    <div style="font-size:11px;color:#444;">${order.branchName}</div>
    ${
      order.branchAddress || organization.address
        ? `<div style="font-size:10px;color:#555;">${order.branchAddress || organization.address}</div>`
        : ""
    }
    ${
      order.branchPhone || organization.phone
        ? `<div style="font-size:10px;color:#555;">Tel: ${order.branchPhone || organization.phone}</div>`
        : ""
    }
  </div>
  <div class="divider"></div>
  <div class="row"><span>Order #:</span><strong>${order.orderNumber}</strong></div>
  <div class="row"><span>Date:</span><span>${formatDate(order.createdAt, true)}</span></div>
  <div class="row"><span>Cashier:</span><span>${order.cashierName}</span></div>
  <div class="row"><span>Order Type:</span><span>${ORDER_TYPE_LABELS[order.orderType]}</span></div>
  ${order.customerName ? `<div class="row"><span>Customer:</span><strong>${order.customerName}</strong></div>` : ""}
  ${order.installmentPlanNumber ? `<div class="row"><span>EMI Plan #:</span><strong>${order.installmentPlanNumber}</strong></div>` : ""}
  ${order.tableNumber ? `<div class="row"><span>Table:</span><strong>${order.tableNumber}</strong></div>` : ""}
  <div class="divider"></div>
  <table>
    <thead>
      <tr style="border-bottom:1px solid #ccc;">
        <th style="text-align:left;padding-bottom:4px;">Item</th>
        <th style="text-align:right;padding-bottom:4px;">Amount</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="divider"></div>
  <div class="row"><span>Subtotal</span><span>${formatMoney(order.subtotalMinor, organization.currency)}</span></div>
  ${
    order.discountAmountMinor > 0
      ? `<div class="row"><span>Discount (${order.discountName || "Promo"})</span><span>-${formatMoney(order.discountAmountMinor, organization.currency)}</span></div>`
      : ""
  }
  <div class="row total"><span>TOTAL</span><span>${formatMoney(order.totalMinor, organization.currency)}</span></div>
  <div class="divider"></div>
  <div class="row"><span>Payment Method</span><strong>${PAYMENT_METHOD_LABELS[order.paymentMethod]}</strong></div>
  ${
    order.paymentMethod === "CASH" && order.cashReceivedMinor !== null && order.cashReceivedMinor !== undefined
      ? `<div class="row"><span>Cash Received</span><span>${formatMoney(order.cashReceivedMinor, organization.currency)}</span></div>
         <div class="row"><span>Change Returned</span><strong>${formatMoney(order.changeAmountMinor ?? 0, organization.currency)}</strong></div>`
      : ""
  }
  <div class="divider"></div>
  <div class="center" style="margin-top:10px;font-size:11px;color:#444;">
    Thank you for your business!<br/>Powered by Ozorko
  </div>
  <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 200); };</script>
</body>
</html>`);
    win.document.close();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Receipt — ${order.orderNumber}`}
      description="Preview, print (80mm thermal or A4), or save as PDF."
      size="md"
    >
      <div className="space-y-4">
        {/* Format Toggle */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="inline-flex rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)] p-1">
            {(["80mm", "a4"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setLayout(mode)}
                className={`rounded-lg px-3 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                  layout === mode
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-muted)]"
                }`}
              >
                {mode === "80mm" ? "80mm Thermal" : "Standard A4"}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => triggerPrint(layout)}
            >
              <Printer className="h-3.5 w-3.5" />
              Print
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => triggerPrint("a4")}
            >
              <Download className="h-3.5 w-3.5" />
              Save PDF
            </Button>
          </div>
        </div>

        {/* Visual Receipt Preview */}
        <div
          className={`mx-auto rounded-2xl border border-[var(--border-default)] bg-white text-slate-900 p-5 shadow-xs ${
            layout === "80mm" ? "max-w-[320px] font-mono text-xs" : "w-full text-sm"
          }`}
        >
          <div className="text-center pb-3 border-b border-dashed border-slate-300">
            {organization.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={organization.logoUrl}
                alt={organization.name}
                className="h-10 mx-auto object-contain mb-1.5"
              />
            ) : (
              <div className="mx-auto mb-1.5 flex h-8 w-8 items-center justify-center rounded-lg bg-[#159A80] text-white">
                <ReceiptIcon className="h-4 w-4" />
              </div>
            )}
            <p className="font-bold text-base text-slate-900">
              {organization.name}
            </p>
            <p className="text-[11px] text-slate-600">{order.branchName}</p>
            {(order.branchAddress || organization.address) && (
              <p className="text-[11px] text-slate-500">
                {order.branchAddress || organization.address}
              </p>
            )}
            {(order.branchPhone || organization.phone) && (
              <p className="text-[11px] text-slate-500">
                Tel: {order.branchPhone || organization.phone}
              </p>
            )}
          </div>

          <div className="py-2.5 space-y-1 text-[11px] border-b border-dashed border-slate-300">
            <div className="flex justify-between">
              <span className="text-slate-500">Order #</span>
              <span className="font-bold">{order.orderNumber}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Date</span>
              <span>{formatDate(order.createdAt, true)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Cashier</span>
              <span>{order.cashierName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Type</span>
              <span>{ORDER_TYPE_LABELS[order.orderType]}</span>
            </div>
            {order.customerName && (
              <div className="flex justify-between">
                <span className="text-slate-500">Customer</span>
                <span className="font-bold">{order.customerName}</span>
              </div>
            )}
            {order.installmentPlanNumber && (
              <div className="flex justify-between">
                <span className="text-slate-500">EMI Plan</span>
                <span className="font-bold">{order.installmentPlanNumber}</span>
              </div>
            )}
            {order.tableNumber && (
              <div className="flex justify-between">
                <span className="text-slate-500">Table</span>
                <span className="font-bold">{order.tableNumber}</span>
              </div>
            )}
          </div>

          <div className="py-2.5 space-y-2 border-b border-dashed border-slate-300">
            {order.items.map((item, idx) => (
              <div key={idx} className="flex justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold leading-tight">
                    {item.productName}
                    {item.variationName ? ` (${item.variationName})` : ""}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {item.quantity} ×{" "}
                    {formatMoney(item.unitPriceMinor, organization.currency)}
                  </p>
                </div>
                <p className="font-semibold shrink-0">
                  {formatMoney(item.lineTotalMinor, organization.currency)}
                </p>
              </div>
            ))}
          </div>

          <div className="py-2.5 space-y-1 text-xs border-b border-dashed border-slate-300">
            <div className="flex justify-between">
              <span className="text-slate-600">Subtotal</span>
              <span>{formatMoney(order.subtotalMinor, organization.currency)}</span>
            </div>
            {order.discountAmountMinor > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Discount ({order.discountName || "Promo"})</span>
                <span>
                  -{formatMoney(order.discountAmountMinor, organization.currency)}
                </span>
              </div>
            )}
            <div className="flex justify-between font-bold text-sm pt-1">
              <span>Total</span>
              <span>{formatMoney(order.totalMinor, organization.currency)}</span>
            </div>
          </div>

          <div className="pt-2.5 space-y-1 text-[11px]">
            <div className="flex justify-between">
              <span className="text-slate-500">Payment</span>
              <span className="font-bold">
                {PAYMENT_METHOD_LABELS[order.paymentMethod]}
              </span>
            </div>
            {order.paymentMethod === "CASH" &&
              order.cashReceivedMinor !== null &&
              order.cashReceivedMinor !== undefined && (
                <>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Cash Received</span>
                    <span>
                      {formatMoney(order.cashReceivedMinor, organization.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between font-semibold">
                    <span className="text-slate-500">Change</span>
                    <span>
                      {formatMoney(
                        order.changeAmountMinor ?? 0,
                        organization.currency
                      )}
                    </span>
                  </div>
                </>
              )}
          </div>

          <p className="mt-4 text-center text-[11px] text-slate-500">
            Thank you for choosing {organization.name}!
          </p>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          {onNewOrder && (
            <Button onClick={onNewOrder}>Start New Order</Button>
          )}
        </div>
      </div>
    </Modal>
  );
}

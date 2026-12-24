"use client";

/**
 * Client-side CSV / Excel-compatible export and branded printable PDF helpers.
 */

function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? "" : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadExcelCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>
) {
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) => row.map(escapeCsvCell).join(",")),
  ];
  // UTF-8 BOM ensures Microsoft Excel opens columns and currency symbols cleanly
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function openPrintableHtmlDocument(title: string, bodyHtml: string) {
  const win = window.open("", "_blank", "width=960,height=760");
  if (!win) {
    window.print();
    return;
  }
  win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${title}</title>
  <style>
    @page { size: A4 portrait; margin: 14mm; }
    * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    body { margin: 20px; color: #172b29; font-size: 12px; }
    h1 { font-size: 18px; margin: 0 0 4px 0; }
    h2 { font-size: 14px; margin: 16px 0 6px 0; color: #0d7865; }
    .meta { color: #5b726f; font-size: 11px; margin-bottom: 14px; }
    .header { display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid #159a80; padding-bottom: 12px; margin-bottom: 16px; }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 16px; }
    .kpi { border: 1px solid #d5e2df; border-radius: 8px; padding: 8px 10px; background: #f7faf9; }
    .kpi-label { font-size: 10px; color: #5b726f; text-transform: uppercase; }
    .kpi-value { font-size: 14px; font-weight: 800; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; }
    th, td { border: 1px solid #d5e2df; padding: 7px 9px; text-align: left; }
    th { background: #f1f7f5; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; }
    .right { text-align: right; }
    .badge { display: inline-block; padding: 2px 7px; border-radius: 999px; font-size: 10px; font-weight: 600; background: #e8f6f2; color: #0d7865; }
    .footer { margin-top: 24px; padding-top: 8px; border-top: 1px solid #d5e2df; font-size: 10px; color: #5b726f; display: flex; justify-content: space-between; }
    @media print { body { margin: 0; } .no-print { display: none !important; } }
  </style>
</head>
<body>
  ${bodyHtml}
  <script>window.onload = function() { setTimeout(function() { window.print(); }, 200); };</script>
</body>
</html>`);
  win.document.close();
}

export function openBrandedReportPdf(params: {
  organizationName: string;
  logoUrl?: string | null;
  primaryColor?: string;
  reportTitle: string;
  dateRangeLabel: string;
  branchLabel: string;
  summaryItems: Array<{ label: string; value: string }>;
  tables: Array<{
    title: string;
    headers: string[];
    rows: Array<Array<string | number>>;
  }>;
}) {
  const accent = params.primaryColor || "#159A80";
  const kpisHtml = params.summaryItems
    .map(
      (k) => `<div class="kpi"><div class="kpi-label">${k.label}</div><div class="kpi-value">${k.value}</div></div>`
    )
    .join("");
  const tablesHtml = params.tables
    .map(
      (t) => `
      <h2 style="color:${accent};">${t.title}</h2>
      <table>
        <thead><tr>${t.headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead>
        <tbody>${
          t.rows.length > 0
            ? t.rows
                .map(
                  (r) =>
                    `<tr>${r.map((cell) => `<td>${cell}</td>`).join("")}</tr>`
                )
                .join("")
            : `<tr><td colspan="${t.headers.length}">No records for this period.</td></tr>`
        }</tbody>
      </table>`
    )
    .join("");

  openPrintableHtmlDocument(
    `${params.organizationName} — ${params.reportTitle}`,
    `<div class="header" style="border-bottom-color:${accent};">
      <div style="display:flex;align-items:center;gap:12px;">
        ${
          params.logoUrl
            ? `<img src="${params.logoUrl}" alt="${params.organizationName}" style="max-height:40px;max-width:120px;object-fit:contain;" />`
            : ""
        }
        <div>
          <h1>${params.organizationName}</h1>
          <div style="font-size:13px;font-weight:700;color:${accent};">${params.reportTitle}</div>
        </div>
      </div>
      <div style="text-align:right;font-size:11px;color:#5b726f;">
        <div><strong>Period:</strong> ${params.dateRangeLabel}</div>
        <div><strong>Scope:</strong> ${params.branchLabel}</div>
        <div><strong>Generated:</strong> ${new Date().toLocaleString()}</div>
      </div>
    </div>
    <div class="kpi-grid">${kpisHtml}</div>
    ${tablesHtml}
    <div class="footer">
      <span>Generated by Ozorko Business Management Platform</span>
      <span>${params.organizationName} • Confidential Business Report</span>
    </div>`
  );
}

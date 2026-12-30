import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  computeLiftingAllotmentMetrics,
  extractCleaningMeta,
  roundQty
} from './liftingAllotmentProcessor';

const pdfText = (val) => String(val ?? '-').replace(/→/g, '->').replace(/—/g, '-');
const sanitize = (str) => String(str || 'GSCSCL_Lifting_Against_Allotment').replace(/[^a-z0-9_-]/gi, '_').replace(/_+/g, '_');

const buildSummarySpec = (filteredRows) => {
  const metrics = computeLiftingAllotmentMetrics(filteredRows);
  const rows = [...metrics.districtSummary].sort((a, b) => a.district.localeCompare(b.district));
  return {
    metrics,
    headers: [
      'Row Labels (District)',
      'Unique ROs',
      'Sum of Total RO Quantity(MT)',
      'Sum of Final Quantity Allocated',
      'Balance Qty (MT)',
      'Lifting %'
    ],
    rows: rows.map((d) => [
      d.district,
      d.uniqueRoCount,
      roundQty(d.uniqueRoQty, 4),
      roundQty(d.totalLiftedQty, 5),
      roundQty(d.balanceQty, 4),
      `${d.liftingPct.toFixed(2)}%`
    ]),
    totals: [
      'Grand Total',
      metrics.kpi.uniqueRoCount,
      roundQty(metrics.kpi.uniqueRoQty, 4),
      roundQty(metrics.kpi.totalLiftedQty, 5),
      roundQty(metrics.kpi.balanceQty, 4),
      `${metrics.kpi.liftingPct.toFixed(2)}%`
    ]
  };
};

export function exportLiftingAllotmentExcel(filteredRows, reportTitle = 'Lifting Against Allotment', filterNote = '', rawRows = []) {
  const meta = extractCleaningMeta(rawRows.length > 0 ? rawRows : filteredRows);
  const spec = buildSummarySpec(filteredRows);
  const companyTitle = localStorage.getItem('companyTitle');
  const finalTitle = companyTitle === null ? 'Government of Gujarat - GSCSCL' : companyTitle;

  const aoa = [
    ...(finalTitle.trim() ? [[finalTitle]] : []),
    [reportTitle],
    [`Generated: ${new Date().toLocaleString('en-IN')}${filterNote ? ` | Filters: ${filterNote}` : ''}`],
    [`Cleaned Valid TPs: ${meta.validRows} (Excluded _cancel: ${meta.cancelRemoved}, Blank TP Date: ${meta.blankTpDateRemoved})`],
    [],
    spec.headers,
    ...spec.rows,
    spec.totals
  ];

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = spec.headers.map((h, i) => {
    const maxLen = Math.max(
      String(h || '').length,
      ...spec.rows.map((r) => String(r[i] ?? '').length),
      String(spec.totals[i] ?? '').length
    );
    return { wch: Math.min(40, Math.max(14, maxLen + 3)) };
  });

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Lifting Against Allotment');
  XLSX.writeFile(wb, `${sanitize(reportTitle)}.xlsx`);
}

export function exportLiftingAllotmentPDF(filteredRows, reportTitle = 'Lifting Against Allotment', filterNote = '', rawRows = [], options = {}) {
  const meta = extractCleaningMeta(rawRows.length > 0 ? rawRows : filteredRows);
  const spec = buildSummarySpec(filteredRows);
  const orientation = options.orientation || 'portrait';
  const doc = new jsPDF({ orientation, format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  const companyTitle = localStorage.getItem('companyTitle');
  const brand = companyTitle === null ? 'Government of Gujarat - Food, Civil Supplies & Consumer Affairs Dept. (GSCSCL)' : companyTitle;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(29, 78, 216);
  if (brand.trim()) doc.text(pdfText(brand), 12, 13);

  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text(pdfText(reportTitle), 12, 20);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  const sub = `Cleaned Valid TPs: ${meta.validRows} (Excluded _cancel: ${meta.cancelRemoved}, Blank TP Date: ${meta.blankTpDateRemoved})${filterNote ? ` | Filters: ${filterNote}` : ''}`;
  doc.text(pdfText(sub), 12, 25.5);

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.line(12, 28, w - 12, 28);

  const bodyRows = [...spec.rows, spec.totals].map((r) => r.map((c) => pdfText(c)));

  autoTable(doc, {
    startY: 32,
    head: [spec.headers.map((h) => pdfText(h))],
    body: bodyRows,
    theme: 'grid',
    styles: { fontSize: 8.2, cellPadding: 2.5, textColor: [15, 23, 42] },
    headStyles: { fillColor: [29, 78, 216], textColor: [255, 255, 255], fontStyle: 'bold' },
    margin: { left: 10, right: 10, top: 32 },
    didParseCell: (data) => {
      if (data.row.index === bodyRows.length - 1 && data.section === 'body') {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fillColor = [226, 232, 240];
      }
    }
  });

  doc.save(`${sanitize(reportTitle)}.pdf`);
}

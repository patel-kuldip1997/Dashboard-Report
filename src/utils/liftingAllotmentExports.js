import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  computeLiftingAllotmentMetrics,
  extractCleaningMeta,
  filterDistrictRowsByUnlifted,
  filterLiftingAllotmentRows,
  computeCombinedWheatRiceRows,
  getGrainCategory,
  roundQty
} from './liftingAllotmentProcessor';

const pdfText = (val) => String(val ?? '-').replace(/→/g, '->').replace(/—/g, '-');
const sanitize = (str) => String(str || 'GSCSCL_Lifting_Against_Allotment').replace(/[^a-z0-9_-]/gi, '_').replace(/_+/g, '_');

const DEFAULT_EXPORT_COLS = [
  { id: 'district', label: 'District', visible: true },
  { id: 'uniqueRoQty', label: 'Total RO Quantity(MT)', visible: true },
  { id: 'totalLiftedQty', label: 'Total Lifting(MT)', visible: true },
  { id: 'balanceQty', label: 'Balance Qty(MT)', visible: true },
  { id: 'unliftedQty', label: 'Unlifted Qty(MT)', visible: true }
];

const getActiveCols = (visibleColumns) => {
  if (Array.isArray(visibleColumns) && visibleColumns.length > 0) {
    const visible = visibleColumns.filter((c) => c.visible !== false);
    if (visible.length > 0) return visible;
  }
  return DEFAULT_EXPORT_COLS;
};

const scopeCommoditiesForGrain = (commodities, grain) => {
  if (!Array.isArray(commodities) || commodities.length === 0) return commodities;
  if (!grain || grain === 'all' || grain === 'combined') return commodities;
  const matched = commodities.filter((c) => getGrainCategory(c) === grain);
  return matched.length === 0 ? null : matched;
};

const formatCellVal = (row, colId) => {
  if (colId === 'district') return row.district;
  if (colId === 'liftingPct') return `${Number(row.liftingPct || 0).toFixed(2)}%`;
  if (colId === 'uniqueRoCount' || colId === 'tpCount') return Number(row[colId] || 0);
  return roundQty(row[colId] || 0, 4);
};

const formatTotalCellVal = (totals, colId, isFirstCol) => {
  if (colId === 'district' || isFirstCol) return 'Grand Total';
  if (colId === 'liftingPct') return `${Number(totals.liftingPct || 0).toFixed(2)}%`;
  if (colId === 'uniqueRoCount' || colId === 'tpCount') return Number(totals[colId] || 0);
  return roundQty(totals[colId] || 0, 4);
};

const buildGrainSheetSpec = (rawRows, grain, filters, unliftedFilter, visibleColumns) => {
  const cols = getActiveCols(visibleColumns);
  const scopedFilters = { ...filters, grain, commodities: scopeCommoditiesForGrain(filters?.commodities, grain) };
  const grainRows = filterLiftingAllotmentRows(rawRows, scopedFilters);
  const metrics = computeLiftingAllotmentMetrics(grainRows);
  const { rows, totals } = filterDistrictRowsByUnlifted(metrics.districtSummary, unliftedFilter);

  const headers = cols.map((c) => c.label);
  const body = rows.map((r) => cols.map((c) => formatCellVal(r, c.id)));
  const totalRow = cols.map((c, idx) => formatTotalCellVal(totals, c.id, idx === 0));

  return { headers, body, totalRow, rowCount: rows.length, totals };
};

const TAB_FILE_SUFFIX = {
  wheat: 'Wheat_Report',
  rice: 'Rice_Report',
  combined: 'Wheat_Rice_Grouped',
  all: 'All_Reports'
};

export function exportLiftingAllotmentExcel(
  rawRows,
  reportTitle = 'Lifting Against Allotment',
  filters = {},
  unliftedFilter = {},
  visibleColumns = null,
  filterNote = '',
  options = {}
) {
  const targetTab = options?.activeTab || 'all';
  const meta = extractCleaningMeta(rawRows);
  const companyTitle = localStorage.getItem('companyTitle');
  const finalTitle = companyTitle === null ? 'FarEye Technologies Pvt. Ltd.' : companyTitle;
  const wb = XLSX.utils.book_new();

  const includeWheat = targetTab === 'all' || targetTab === 'wheat';
  const includeRice = targetTab === 'all' || targetTab === 'rice';
  const includeCombined = targetTab === 'all' || targetTab === 'combined';

  const grainSections = [];
  if (includeWheat) grainSections.push(['wheat', 'Wheat Report']);
  if (includeRice) grainSections.push(['rice', 'Rice Report']);

  grainSections.forEach(([grain, sheetName]) => {
    const spec = buildGrainSheetSpec(rawRows, grain, filters, unliftedFilter, visibleColumns);
    const aoa = [
      ...(finalTitle.trim() ? [[finalTitle]] : []),
      [`${reportTitle} (${sheetName})`],
      [`Generated: ${new Date().toLocaleString('en-IN')}${filterNote ? ` | Filters: ${filterNote}` : ''}`],
      [`Cleaned Valid TPs: ${meta.validRows} (Excluded _cancel: ${meta.cancelRemoved}, Blank TP Date: ${meta.blankTpDateRemoved})`],
      [],
      spec.headers,
      ...spec.body,
      spec.totalRow
    ];

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = spec.headers.map((h, i) => {
      const maxLen = Math.max(
        String(h || '').length,
        ...spec.body.map((r) => String(r[i] ?? '').length),
        String(spec.totalRow[i] ?? '').length
      );
      return { wch: Math.min(38, Math.max(14, maxLen + 3)) };
    });

    XLSX.utils.book_append_sheet(wb, ws, sheetName);
  });

  if (includeCombined) {
    const cols = getActiveCols(visibleColumns);
    const metricCols = cols.filter((c) => c.id !== 'district');
    const combined = computeCombinedWheatRiceRows(rawRows, filters, unliftedFilter);
    if (metricCols.length > 0) {
      const groupHeaderRow = [
        'District',
        'WHEAT',
        ...Array(Math.max(0, metricCols.length - 1)).fill(''),
        'RICE',
        ...Array(Math.max(0, metricCols.length - 1)).fill('')
      ];
      const subHeaderRow = [
        '',
        ...metricCols.map((c) => c.label),
        ...metricCols.map((c) => c.label)
      ];
      const body = combined.rows.map((r) => [
        r.district,
        ...metricCols.map((c) => formatCellVal(r.wheat, c.id)),
        ...metricCols.map((c) => formatCellVal(r.rice, c.id))
      ]);
      const totalRow = [
        'Grand Total',
        ...metricCols.map((c) => formatTotalCellVal(combined.totals.wheat, c.id, false)),
        ...metricCols.map((c) => formatTotalCellVal(combined.totals.rice, c.id, false))
      ];
      const headerStartRow = finalTitle.trim() ? 5 : 4;
      const aoa = [
        ...(finalTitle.trim() ? [[finalTitle]] : []),
        [`${reportTitle} (Wheat & Rice Grouped)`],
        [`Generated: ${new Date().toLocaleString('en-IN')}${filterNote ? ` | Filters: ${filterNote}` : ''}`],
        [`Cleaned Valid TPs: ${meta.validRows} (Excluded _cancel: ${meta.cancelRemoved}, Blank TP Date: ${meta.blankTpDateRemoved})`],
        [],
        groupHeaderRow,
        subHeaderRow,
        ...body,
        totalRow
      ];
      const wsComb = XLSX.utils.aoa_to_sheet(aoa);
      wsComb['!merges'] = [
        { s: { r: headerStartRow, c: 0 }, e: { r: headerStartRow + 1, c: 0 } },
        { s: { r: headerStartRow, c: 1 }, e: { r: headerStartRow, c: metricCols.length } },
        { s: { r: headerStartRow, c: metricCols.length + 1 }, e: { r: headerStartRow, c: metricCols.length * 2 } }
      ];
      wsComb['!cols'] = [
        { wch: 24 },
        ...metricCols.map((c) => ({ wch: Math.max(16, c.label.length + 3) })),
        ...metricCols.map((c) => ({ wch: Math.max(16, c.label.length + 3) }))
      ];
      XLSX.utils.book_append_sheet(wb, wsComb, 'Wheat & Rice Grouped');
    }
  }

  const suffix = TAB_FILE_SUFFIX[targetTab] || 'Report';
  XLSX.writeFile(wb, `${sanitize(reportTitle)}_${suffix}.xlsx`);
}

export function exportLiftingAllotmentPDF(
  rawRows,
  reportTitle = 'Lifting Against Allotment',
  filters = {},
  unliftedFilter = {},
  visibleColumns = null,
  filterNote = '',
  options = {}
) {
  const targetTab = options?.activeTab || 'all';
  const meta = extractCleaningMeta(rawRows);
  const orientation = options.orientation || (targetTab === 'combined' ? 'landscape' : 'portrait');
  const doc = new jsPDF({ orientation, format: 'a4' });
  const companyTitle = localStorage.getItem('companyTitle');
  const brand = companyTitle === null ? 'FarEye Technologies Pvt. Ltd.' : companyTitle;

  const drawHeader = (sectionTitle) => {
    const w = doc.internal.pageSize.getWidth();
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(29, 78, 216);
    if (brand.trim()) doc.text(pdfText(brand), 12, 13);

    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42);
    doc.text(pdfText(sectionTitle), 12, 20);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(71, 85, 105);
    const sub = `Cleaned Valid TPs: ${meta.validRows} (Excluded _cancel: ${meta.cancelRemoved}, Blank TP Date: ${meta.blankTpDateRemoved})${filterNote ? ` | ${filterNote}` : ''}`;
    doc.text(pdfText(sub), 12, 25.5);

    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.4);
    doc.line(12, 28, w - 12, 28);
  };

  const includeWheat = targetTab === 'all' || targetTab === 'wheat';
  const includeRice = targetTab === 'all' || targetTab === 'rice';
  const includeCombined = targetTab === 'all' || targetTab === 'combined';

  const grainSections = [];
  if (includeWheat) grainSections.push(['wheat', 'Wheat Report']);
  if (includeRice) grainSections.push(['rice', 'Rice Report']);

  let pageRendered = false;
  grainSections.forEach(([grain, label]) => {
    if (pageRendered) doc.addPage();
    pageRendered = true;
    drawHeader(`${reportTitle} - ${label}`);
    const spec = buildGrainSheetSpec(rawRows, grain, filters, unliftedFilter, visibleColumns);
    const bodyRows = [...spec.body, spec.totalRow].map((r) => r.map((c) => pdfText(c)));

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
  });

  if (includeCombined) {
    const cols = getActiveCols(visibleColumns);
    const metricCols = cols.filter((c) => c.id !== 'district');
    if (metricCols.length > 0) {
      if (pageRendered) doc.addPage('a4', 'landscape');
      pageRendered = true;
      drawHeader(`${reportTitle} - Wheat & Rice (Grouped)`);
      const combined = computeCombinedWheatRiceRows(rawRows, filters, unliftedFilter);
      const bodyRows = [
        ...combined.rows.map((r) => [
          pdfText(r.district),
          ...metricCols.map((c) => pdfText(formatCellVal(r.wheat, c.id))),
          ...metricCols.map((c) => pdfText(formatCellVal(r.rice, c.id)))
        ]),
        [
          'Grand Total',
          ...metricCols.map((c) => pdfText(formatTotalCellVal(combined.totals.wheat, c.id, false))),
          ...metricCols.map((c) => pdfText(formatTotalCellVal(combined.totals.rice, c.id, false)))
        ]
      ];

      autoTable(doc, {
        startY: 32,
        head: [
          [
            { content: 'District', rowSpan: 2, styles: { valign: 'middle' } },
            { content: 'WHEAT', colSpan: metricCols.length, styles: { halign: 'center', fillColor: [217, 119, 6] } },
            { content: 'RICE', colSpan: metricCols.length, styles: { halign: 'center', fillColor: [5, 150, 105] } }
          ],
          [
            ...metricCols.map((c) => pdfText(c.label)),
            ...metricCols.map((c) => pdfText(c.label))
          ]
        ],
        body: bodyRows,
        theme: 'grid',
        styles: { fontSize: 7.2, cellPadding: 2, textColor: [15, 23, 42] },
        headStyles: { fillColor: [29, 78, 216], textColor: [255, 255, 255], fontStyle: 'bold' },
        margin: { left: 10, right: 10, top: 32 },
        didParseCell: (data) => {
          if (data.row.index === bodyRows.length - 1 && data.section === 'body') {
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.fillColor = [226, 232, 240];
          }
        }
      });
    }
  }

  const suffix = TAB_FILE_SUFFIX[targetTab] || 'Report';
  doc.save(`${sanitize(reportTitle)}_${suffix}.pdf`);
}

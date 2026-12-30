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
  { id: 'srNo', label: 'Sr. No.', visible: true },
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

const formatCellVal = (row, colId, rowIdx = 0) => {
  if (colId === 'srNo') return rowIdx + 1;
  if (colId === 'district') return row.district;
  if (colId === 'liftingPct') return `${Number(row.liftingPct || 0).toFixed(2)}%`;
  if (colId === 'uniqueRoCount' || colId === 'tpCount') return Number(row[colId] || 0);
  return roundQty(row[colId] || 0, 4);
};

const formatTotalCellVal = (totals, colId, isGrandLabelCell) => {
  if (colId === 'srNo') return '';
  if (colId === 'district' || isGrandLabelCell) return 'Grand Total';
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

  const hasDistrict = cols.some((c) => c.id === 'district');
  const firstLabelIdx = cols.findIndex((c) => c.id !== 'srNo');
  const headers = cols.map((c) => c.label);
  const body = rows.map((r, rowIdx) => cols.map((c) => formatCellVal(r, c.id, rowIdx)));
  const totalRow = cols.map((c, idx) => formatTotalCellVal(totals, c.id, !hasDistrict && idx === firstLabelIdx));

  return { cols, headers, body, totalRow, rowCount: rows.length, totals };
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
    const hasSrNo = cols.some((c) => c.id === 'srNo');
    const metricCols = cols.filter((c) => c.id !== 'district' && c.id !== 'srNo');
    const combined = computeCombinedWheatRiceRows(rawRows, filters, unliftedFilter);
    if (metricCols.length > 0) {
      const leadOffset = hasSrNo ? 2 : 1;
      const groupHeaderRow = [
        ...(hasSrNo ? ['Sr. No.'] : []),
        'District',
        'WHEAT',
        ...Array(Math.max(0, metricCols.length - 1)).fill(''),
        'RICE',
        ...Array(Math.max(0, metricCols.length - 1)).fill('')
      ];
      const subHeaderRow = [
        ...(hasSrNo ? [''] : []),
        '',
        ...metricCols.map((c) => c.label),
        ...metricCols.map((c) => c.label)
      ];
      const body = combined.rows.map((r, rowIdx) => [
        ...(hasSrNo ? [rowIdx + 1] : []),
        r.district,
        ...metricCols.map((c) => formatCellVal(r.wheat, c.id, rowIdx)),
        ...metricCols.map((c) => formatCellVal(r.rice, c.id, rowIdx))
      ]);
      const totalRow = [
        ...(hasSrNo ? [''] : []),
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
      const merges = [];
      if (hasSrNo) {
        merges.push({ s: { r: headerStartRow, c: 0 }, e: { r: headerStartRow + 1, c: 0 } });
        merges.push({ s: { r: headerStartRow, c: 1 }, e: { r: headerStartRow + 1, c: 1 } });
      } else {
        merges.push({ s: { r: headerStartRow, c: 0 }, e: { r: headerStartRow + 1, c: 0 } });
      }
      merges.push({ s: { r: headerStartRow, c: leadOffset }, e: { r: headerStartRow, c: leadOffset + metricCols.length - 1 } });
      merges.push({ s: { r: headerStartRow, c: leadOffset + metricCols.length }, e: { r: headerStartRow, c: leadOffset + metricCols.length * 2 - 1 } });
      wsComb['!merges'] = merges;
      wsComb['!cols'] = [
        ...(hasSrNo ? [{ wch: 9 }] : []),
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
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const companyTitle = localStorage.getItem('companyTitle');
  const finalTitle = companyTitle === null ? 'FarEye Technologies Pvt. Ltd.' : companyTitle;

  const drawHeader = (sectionTitle) => {
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(20);
    doc.setFont('helvetica', 'bold');
    if (finalTitle.trim() !== '') {
      doc.text(pdfText(finalTitle), pageWidth / 2, 17, { align: 'center' });
    }

    const displayTitle = pdfText(sectionTitle);
    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    const titleWidth = doc.getTextWidth(displayTitle);
    const padding = 10;
    const boxHeight = 8;
    const boxX = (pageWidth - (titleWidth + padding)) / 2;
    const boxY = 20;

    doc.setFillColor(240, 240, 240);
    doc.rect(boxX, boxY, titleWidth + padding, boxHeight, 'F');

    doc.setTextColor(0, 0, 0);
    doc.text(displayTitle, pageWidth / 2, 26, { align: 'center' });

    doc.setLineWidth(0.5);
    doc.setDrawColor(200, 200, 200);
    doc.line(10, 31, pageWidth - 10, 31);
  };

  const drawWatermarkAndFooter = (data) => {
    doc.setGState(new doc.GState({ opacity: 0.15 }));
    doc.setFontSize(80);
    doc.setTextColor(150, 150, 150);
    doc.setFont('helvetica', 'bold');
    const defaultWatermark = companyTitle === null ? 'FarEye' : (companyTitle ? companyTitle.split(' ')[0] : '');
    if (defaultWatermark.trim() !== '') {
      doc.text(pdfText(defaultWatermark), (pageWidth - doc.getTextWidth(defaultWatermark)) / 2, pageHeight / 2);
    }
    doc.setGState(new doc.GState({ opacity: 1.0 }));
    doc.setLineWidth(0.5);
    doc.setDrawColor(200, 200, 200);
    doc.line(10, pageHeight - 13, pageWidth - 10, pageHeight - 13);

    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 100, 100);
    const footerInfo = `Cleaned: ${meta.validRows} TPs (Excluded _cancel: ${meta.cancelRemoved}, Blank TP Date: ${meta.blankTpDateRemoved})${filterNote ? ` | ${filterNote}` : ''}`;
    doc.text(pdfText(footerInfo), 10, pageHeight - 8);

    doc.setFontSize(9);
    doc.text('Page ' + data.pageNumber, pageWidth - 10, pageHeight - 8, { align: 'right' });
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

    const columnStyles = {};
    spec.cols.forEach((col, idx) => {
      columnStyles[idx] = { halign: col.id === 'district' ? 'left' : 'center' };
    });

    autoTable(doc, {
      startY: 36,
      head: [spec.headers.map((h) => pdfText(h))],
      body: bodyRows,
      theme: 'grid',
      styles: {
        fontSize: spec.cols.length > 7 ? 7.2 : 8.5,
        cellPadding: 2.2,
        textColor: [0, 0, 0],
        lineColor: [0, 0, 0],
        lineWidth: 0.1
      },
      headStyles: {
        fillColor: [180, 198, 231],
        textColor: [0, 0, 0],
        fontStyle: 'bold',
        halign: 'center',
        valign: 'middle'
      },
      columnStyles,
      margin: { left: 10, right: 10, top: 36, bottom: 18 },
      didDrawPage: drawWatermarkAndFooter,
      didParseCell: (data) => {
        if (data.row.index === bodyRows.length - 1 && data.section === 'body') {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fillColor = [217, 217, 217];
          data.cell.styles.textColor = [0, 0, 0];
        }
      }
    });
  });

  if (includeCombined) {
    const cols = getActiveCols(visibleColumns);
    const hasSrNo = cols.some((c) => c.id === 'srNo');
    const metricCols = cols.filter((c) => c.id !== 'district' && c.id !== 'srNo');
    if (metricCols.length > 0) {
      if (pageRendered) doc.addPage('a4', 'landscape');
      pageRendered = true;
      drawHeader(`${reportTitle} - Wheat & Rice (Grouped)`);
      const combined = computeCombinedWheatRiceRows(rawRows, filters, unliftedFilter);
      const bodyRows = [
        ...combined.rows.map((r, rowIdx) => [
          ...(hasSrNo ? [String(rowIdx + 1)] : []),
          pdfText(r.district),
          ...metricCols.map((c) => pdfText(formatCellVal(r.wheat, c.id, rowIdx))),
          ...metricCols.map((c) => pdfText(formatCellVal(r.rice, c.id, rowIdx)))
        ]),
        [
          ...(hasSrNo ? [''] : []),
          'Grand Total',
          ...metricCols.map((c) => pdfText(formatTotalCellVal(combined.totals.wheat, c.id, false))),
          ...metricCols.map((c) => pdfText(formatTotalCellVal(combined.totals.rice, c.id, false)))
        ]
      ];

      const leadOffset = hasSrNo ? 2 : 1;
      const combColumnStyles = hasSrNo
        ? { 0: { halign: 'center', cellWidth: 13 }, 1: { halign: 'left' } }
        : { 0: { halign: 'left' } };
      for (let i = leadOffset; i < leadOffset + metricCols.length * 2; i++) {
        combColumnStyles[i] = { halign: 'center' };
      }

      autoTable(doc, {
        startY: 36,
        head: [
          [
            ...(hasSrNo ? [{ content: 'Sr. No.', rowSpan: 2, styles: { valign: 'middle', fillColor: [180, 198, 231], textColor: [0, 0, 0] } }] : []),
            { content: 'District', rowSpan: 2, styles: { valign: 'middle', fillColor: [180, 198, 231], textColor: [0, 0, 0] } },
            { content: 'WHEAT', colSpan: metricCols.length, styles: { halign: 'center', fillColor: [252, 228, 214], textColor: [0, 0, 0] } },
            { content: 'RICE', colSpan: metricCols.length, styles: { halign: 'center', fillColor: [226, 239, 218], textColor: [0, 0, 0] } }
          ],
          [
            ...metricCols.map((c) => ({ content: pdfText(c.label), styles: { fillColor: [255, 242, 204], textColor: [0, 0, 0] } })),
            ...metricCols.map((c) => ({ content: pdfText(c.label), styles: { fillColor: [226, 239, 218], textColor: [0, 0, 0] } }))
          ]
        ],
        body: bodyRows,
        theme: 'grid',
        styles: {
          fontSize: 7.5,
          cellPadding: 2,
          textColor: [0, 0, 0],
          lineColor: [0, 0, 0],
          lineWidth: 0.1
        },
        headStyles: {
          fillColor: [180, 198, 231],
          textColor: [0, 0, 0],
          fontStyle: 'bold',
          halign: 'center',
          valign: 'middle'
        },
        columnStyles: combColumnStyles,
        margin: { left: 10, right: 10, top: 36, bottom: 18 },
        didDrawPage: drawWatermarkAndFooter,
        didParseCell: (data) => {
          if (data.row.index === bodyRows.length - 1 && data.section === 'body') {
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.fillColor = [217, 217, 217];
            data.cell.styles.textColor = [0, 0, 0];
          }
        }
      });
    }
  }

  const suffix = TAB_FILE_SUFFIX[targetTab] || 'Report';
  doc.save(`${sanitize(reportTitle)}_${suffix}.pdf`);
}

import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  MODULE_TITLES,
  computeDistrictAadhaarRows,
  computeGodownEpodRows,
  computeStageFunnel,
  computeLrGroups,
  computeTransporterRows,
  computeSchemeAndCommodityRows
} from './lastMileInsightProcessor';

const pdfText = (val) => String(val ?? '-').replace(/→/g, '->').replace(/—/g, '-');
const sanitize = (str) => String(str || 'GSCSCL_Last_Mile_Insight').replace(/[^a-z0-9_-]/gi, '_').replace(/_+/g, '_');

const buildSheetWithHeader = (title, filterNote, headers, rows, totalsRow = null) => {
  const companyTitle = localStorage.getItem('companyTitle');
  const finalTitle = companyTitle === null ? 'Government of Gujarat - GSCSCL' : companyTitle;
  const aoa = [
    ...(finalTitle.trim() ? [[finalTitle]] : []),
    [title],
    [`Generated: ${new Date().toLocaleString('en-IN')}${filterNote ? ` | Filters: ${filterNote}` : ''}`],
    [],
    headers,
    ...rows,
    ...(totalsRow ? [totalsRow] : [])
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = headers.map((h, i) => {
    const maxLen = Math.max(
      String(h || '').length,
      ...rows.slice(0, 200).map(r => String(r[i] ?? '').length)
    );
    return { wch: Math.min(46, Math.max(12, maxLen + 3)) };
  });
  return ws;
};

const buildModuleTableSpec = (modKey, filteredDcs, ctx = {}) => {
  const { aadhaarSearch = '', aadhaarSort, godownSearch = '', godownSort, actionRows, auditRows } = ctx;

  if (modKey === 'pie') {
    const deliv = filteredDcs.filter(d => d.stage === 'DELIVERED').length;
    const pend = filteredDcs.length - deliv;
    const pct = (n) => (filteredDcs.length ? ((n / filteredDcs.length) * 100).toFixed(1) : '0.0');
    return {
      headers: ['EPOD Status', 'DC Count', 'Share (%)'],
      rows: [
        ['DELIVERED', deliv, `${pct(deliv)}%`],
        ['PENDING', pend, `${pct(pend)}%`]
      ],
      totals: ['TOTAL', filteredDcs.length, '100.0%']
    };
  }

  if (modKey === 'funnel') {
    const funnel = computeStageFunnel(filteredDcs);
    return {
      headers: ['Lifecycle Stage', 'DC Count', 'Share (%)'],
      rows: funnel.map(f => [f.label, f.val, `${f.pct}%`]),
      totals: ['Total Challans', filteredDcs.length, '100.0%']
    };
  }

  if (modKey === 'aadhaar_district') {
    const res = computeDistrictAadhaarRows(filteredDcs, aadhaarSearch, aadhaarSort);
    return {
      headers: ['District', 'Total DC Generated', 'Total DC Delivered', 'Total DC Verified', 'Total Verified Member'],
      rows: res.rows.map(r => [r.name, r.total, r.deliv, r.verifiedDcs, r.mem]),
      totals: ['Totals', res.totals.total, res.totals.deliv, res.totals.verifiedDcs, res.totals.mem]
    };
  }

  if (modKey === 'godown_epod') {
    const res = computeGodownEpodRows(filteredDcs, godownSearch, godownSort);
    return {
      headers: ['District', 'Godown', 'Total DC', 'Delivered DC', 'Pending DC', 'Pending DC (%)'],
      rows: res.rows.map(g => [g.district, g.godown, g.total, g.deliv, g.pend, `${g.pendPct}%`]),
      totals: ['Totals', `${res.rows.length} Godowns`, res.totals.total, res.totals.deliv, res.totals.pend, `${res.totals.pendPct}%`]
    };
  }

  if (modKey === 'pending_alerts') {
    const list = actionRows || filteredDcs.filter(d => d.flags && d.flags.length > 0);
    return {
      headers: ['DC No', 'District', 'Godown', 'FPS ID', 'FPS Name', 'FPS Phone', 'Transporter', 'Driver Phone', 'Vehicle', 'LR Number', 'Qty (MT)', 'Alerts'],
      rows: list.map(d => [
        d.refNo, d.district, d.godown, d.fpsId, d.fpsName, d.fpsPhone || '-',
        d.transporter || 'UNASSIGNED', d.driverPhone || '-', d.vehicle || 'UNASSIGNED',
        d.lrNumber || '-', Number((d.qtyMt || 0).toFixed(3)), (d.flags || []).join('; ')
      ]),
      totals: null
    };
  }

  if (modKey === 'geofence_audit') {
    const list = auditRows || filteredDcs;
    return {
      headers: ['DC No', 'District', 'Godown', 'FPS Name', 'Godown Dist (km)', 'Godown Radius (km)', 'Godown Geofence', 'Dest Dist (km)', 'FPS Radius (km)', 'FPS Geofence', 'Verified Members', 'Driver Login', 'IMEI Match'],
      rows: list.map(d => [
        d.refNo, d.district, d.godown, d.fpsName,
        d.godownKm ?? '-', d.godownRadiusKm ?? '-', d.godownGeo,
        d.destKm ?? '-', d.fpsRadiusKm ?? '-', d.fpsGeo,
        d.verifiedMembers || 0, d.loginOk ? 'Yes' : 'NO', d.imeiOk ? 'Yes' : 'No'
      ]),
      totals: null
    };
  }

  if (modKey === 'lr_assignment') {
    const { list } = computeLrGroups(filteredDcs);
    return {
      headers: ['LR Number', 'District', 'Godown', 'Transporter', 'Vehicle', 'Driver Phone', 'Assigned DCs', 'DC Numbers', 'Qty (MT)', 'Delivered', 'Pending', 'Verified Members'],
      rows: list.map(g => [
        g.lrNumber, g.district, g.godown, g.transporter, g.vehicle, g.driverPhone || '-',
        g.dcList.length, g.dcList.map(x => x.refNo).join(', '),
        Number(g.totalMt.toFixed(3)), g.delivCount, g.pendCount, g.verifiedMembers
      ]),
      totals: null
    };
  }

  if (modKey === 'transporter_sla') {
    const tRows = computeTransporterRows(filteredDcs);
    return {
      headers: ['Transporter', 'Total DCs', 'Active LRs', 'Vehicles', 'Delivered DCs', 'Delivered (%)', 'FPS Outside Radius', 'Driver Login NO', 'Avg Assign Lag (m)', 'Avg Transit (m)', 'Qty (MT)'],
      rows: tRows.map(t => [
        t.name, t.dcs, t.lrCount, t.vehCount, t.deliv, `${t.delivPct}%`,
        t.fpsOut, t.noLogin, t.avgLagMins ?? '-', t.avgTransitMins ?? '-', Number(t.mt.toFixed(2))
      ]),
      totals: null
    };
  }

  if (modKey === 'commodity_stock' || modKey === 'scheme_summary') {
    const { commodities } = computeSchemeAndCommodityRows(filteredDcs);
    const totBags = commodities.reduce((s, c) => s + c.bags, 0);
    const totKg = commodities.reduce((s, c) => s + c.kg, 0);
    return {
      headers: ['Scheme', 'Commodity Name', 'DC Allocations', 'Total Bags / Units', 'Total Qty (Kg)', 'Total Qty (MT)'],
      rows: commodities.map(c => [c.scheme, c.name, c.dcCount, c.bags, Math.round(c.kg), Number((c.kg / 1000).toFixed(3))]),
      totals: ['Totals', `${commodities.length} Commodities`, '-', totBags, Math.round(totKg), Number((totKg / 1000).toFixed(2))]
    };
  }

  // Default: master_register
  return {
    headers: ['DC No', 'District', 'Godown', 'FPS ID', 'Area ID', 'FPS Name', 'FPS Phone', 'Transporter', 'Driver Phone', 'Mo/Yr', 'Vehicle', 'LR Number', 'Qty (MT)', 'Verified Members', 'GD Dist/Rad (km)', 'FPS Dist/Rad (km)', 'EPOD Status'],
    rows: filteredDcs.map(d => [
      d.refNo, d.district, d.godown, d.fpsId, d.areaId || '-', d.fpsName, d.fpsPhone || '-',
      d.transporter || 'UNASSIGNED', d.driverPhone || '-', d.monYr || '-', d.vehicle || 'UNASSIGNED',
      d.lrNumber || '-', Number((d.qtyMt || 0).toFixed(3)), d.verifiedMembers || 0,
      d.godownKm !== null ? `${d.godownKm}/${d.godownRadiusKm}` : d.godownGeo,
      d.destKm !== null ? `${d.destKm}/${d.fpsRadiusKm}` : 'Pending',
      d.epodStatus
    ]),
    totals: null
  };
};

export function exportLastMileInsightModuleExcel(modKey, filteredDcs, filterNote = '', ctx = {}) {
  const title = MODULE_TITLES[modKey] || 'GSCSCL Last Mile Insight';
  const spec = buildModuleTableSpec(modKey, filteredDcs, ctx);
  const wb = XLSX.utils.book_new();
  const ws = buildSheetWithHeader(title, filterNote, spec.headers, spec.rows, spec.totals);
  XLSX.utils.book_append_sheet(wb, ws, sanitize(modKey).slice(0, 31));
  XLSX.writeFile(wb, `${sanitize(title)}.xlsx`);
}

export function exportLastMileInsightAllExcel(filteredDcs, reportTitle = 'GSCSCL Last Mile Insight', filterNote = '', ctx = {}) {
  const wb = XLSX.utils.book_new();
  const sheetOrder = [
    ['aadhaar_district', 'Aadhaar Verified EPOD'],
    ['godown_epod', 'Godown EPOD Pct'],
    ['pending_alerts', 'Pending & Delay Alerts'],
    ['geofence_audit', 'Geofence & Aadhaar Audit'],
    ['lr_assignment', 'LR-wise DC Assignment'],
    ['transporter_sla', 'Transporter SLA'],
    ['commodity_stock', 'Commodity Stock'],
    ['master_register', 'Master DC Register']
  ];

  sheetOrder.forEach(([key, sheetName]) => {
    const spec = buildModuleTableSpec(key, filteredDcs, ctx);
    const ws = buildSheetWithHeader(MODULE_TITLES[key] || reportTitle, filterNote, spec.headers, spec.rows, spec.totals);
    XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  });

  XLSX.writeFile(wb, `${sanitize(reportTitle || 'GSCSCL_Last_Mile_Insight')}.xlsx`);
}

const drawPdfBrandHeader = (doc, title, subtitle) => {
  const w = doc.internal.pageSize.getWidth();
  const companyTitle = localStorage.getItem('companyTitle');
  const brand = companyTitle === null ? 'Government of Gujarat - Food, Civil Supplies & Consumer Affairs Dept. (GSCSCL)' : companyTitle;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(29, 78, 216);
  if (brand.trim()) doc.text(pdfText(brand), 12, 13);

  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text(pdfText(title), 12, 20);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(pdfText(subtitle), 12, 25.5);

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.line(12, 28, w - 12, 28);
};

export function exportLastMileInsightModulePDF(modKey, filteredDcs, filterNote = '', ctx = {}, options = {}) {
  const title = MODULE_TITLES[modKey] || 'GSCSCL Last Mile Insight';
  const spec = buildModuleTableSpec(modKey, filteredDcs, ctx);
  const orientation = options.orientation || (spec.headers.length > 7 ? 'landscape' : 'portrait');
  const doc = new jsPDF({ orientation, format: 'a4' });
  const sub = `Generated: ${new Date().toLocaleString('en-IN')} | Records: ${spec.rows.length}${filterNote ? ` | Filters: ${filterNote}` : ''}`;

  drawPdfBrandHeader(doc, title, sub);

  const bodyRows = spec.rows.map(r => r.map(c => pdfText(c)));
  if (spec.totals) bodyRows.push(spec.totals.map(c => pdfText(c)));

  autoTable(doc, {
    startY: 32,
    head: [spec.headers.map(h => pdfText(h))],
    body: bodyRows,
    theme: 'grid',
    styles: { fontSize: spec.headers.length > 10 ? 6.5 : 7.5, cellPadding: 2, textColor: [15, 23, 42], overflow: 'linebreak' },
    headStyles: { fillColor: [29, 78, 216], textColor: [255, 255, 255], fontStyle: 'bold' },
    margin: { left: 10, right: 10, top: 32 },
    didParseCell: (data) => {
      if (spec.totals && data.row.index === bodyRows.length - 1 && data.section === 'body') {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fillColor = [241, 245, 249];
      }
    }
  });

  doc.save(`${sanitize(title)}.pdf`);
}

export function exportLastMileInsightFullPDF(filteredDcs, reportTitle = 'GSCSCL Last Mile Insight Command Center', filterNote = '', ctx = {}, options = {}) {
  const orientation = options.orientation || 'landscape';
  const doc = new jsPDF({ orientation, format: 'a4' });
  const deliv = filteredDcs.filter(d => d.stage === 'DELIVERED').length;
  const members = filteredDcs.reduce((s, d) => s + (d.verifiedMembers || 0), 0);
  const fpsOut = filteredDcs.filter(d => d.fpsGeo === 'OUTSIDE').length;
  const sub = `Total DCs: ${filteredDcs.length} | Delivered: ${deliv} | Verified Members: ${members} | Outside FPS Radius: ${fpsOut}${filterNote ? ` | Filters: ${filterNote}` : ''}`;

  drawPdfBrandHeader(doc, reportTitle, sub);

  const sections = ['funnel', 'aadhaar_district', 'godown_epod', 'lr_assignment', 'commodity_stock'];
  let curY = 33;

  sections.forEach((secKey, idx) => {
    const spec = buildModuleTableSpec(secKey, filteredDcs, ctx);
    if (idx > 0) {
      doc.addPage();
      drawPdfBrandHeader(doc, `${reportTitle} - ${MODULE_TITLES[secKey]}`, sub);
      curY = 33;
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);
      doc.text(pdfText(MODULE_TITLES[secKey]), 12, curY);
      curY += 3;
    }
    const body = spec.rows.slice(0, 120).map(r => r.map(c => pdfText(c)));
    if (spec.totals) body.push(spec.totals.map(c => pdfText(c)));

    autoTable(doc, {
      startY: curY,
      head: [spec.headers.map(h => pdfText(h))],
      body,
      theme: 'grid',
      styles: { fontSize: 7.5, cellPadding: 2, textColor: [15, 23, 42] },
      headStyles: { fillColor: [29, 78, 216], textColor: [255, 255, 255], fontStyle: 'bold' },
      margin: { left: 10, right: 10 }
    });
  });

  doc.save(`${sanitize(reportTitle)}.pdf`);
}

import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatMinsDuration } from './lmAlertsProcessor.js';

const sanitizeFilename = (str) => String(str || 'LM_Alerts_Report').replace(/[^a-z0-9_-]/gi, '_').replace(/_+/g, '_');
const pdfText = (val) => String(val ?? '-').replace(/→/g, '->').replace(/—/g, '-');

export const exportLmAlertsExcel = (analysis, filteredRows = [], reportTitle = 'LM Alerts Configuration & Event ID Analysis', filterNote = '') => {
  if (!analysis || analysis.isEmpty) return;

  const { summary, alertTypeConfigs, eventGroups, districtSummary, vehicleSummary, routeSummary = [], districtTopRoutes = [], transporterSummary = [], clientActionWatchlist = [], insights } = analysis;
  const wb = XLSX.utils.book_new();
  const generatedStr = new Date().toLocaleString('en-IN');

  const companyTitleStr = localStorage.getItem('companyTitle');
  const finalCompanyTitle = companyTitleStr === null ? 'FarEye Technologies Pvt. Ltd.' : companyTitleStr;

  // Sheet 1: Executive Summary & Detected Configurations
  const cfgHeader = [
    'Alert Type',
    'Subscription ID',
    'Total Alerts Triggered',
    'Unique Alert Events (Event IDs)',
    'Avg. Repeats per Event',
    'Recurring Events (>1 Trigger)',
    'Configured Min. Duration (Threshold)',
    'Repeat Alert Interval (Config Time)',
    'Typical Repeat Gap (Median Min)',
    'Duplicate / Rapid Triggers (<5 Min)',
    'Long / Chronic Events (>=10x or >=24h)',
    'Highest Repeats in Single Event',
    'Longest Duration Observed'
  ];

  const cfgRows = alertTypeConfigs.map(c => [
    `${c.label} (${c.alertType})`,
    c.subscriptionIds,
    c.totalTriggers,
    c.uniqueEvents,
    `${c.repeatRatio}x`,
    `${c.multiTriggerEvents} (${c.multiTriggerPct}%)`,
    c.configuredThresholdMins !== null ? formatMinsDuration(c.configuredThresholdMins) : 'Instant / N/A',
    c.isOneShot ? 'One-Shot (No Repeat)' : (c.configuredIntervalMins !== null ? `~${c.configuredIntervalMins} min` : '-'),
    c.medianGapMins ?? '-',
    c.rapidIntervals,
    c.chronicEvents,
    c.maxRepeatsInEvent,
    formatMinsDuration(c.maxDurationMins)
  ]);

  const execAoA = [
    ...(finalCompanyTitle.trim() !== '' ? [[finalCompanyTitle]] : []),
    [reportTitle || 'LM Alerts Configuration & Event ID Analysis'],
    [`Period: ${summary.displayStartDate} to ${summary.displayEndDate} | Generated: ${generatedStr}`],
    [filterNote ? `Applied Filters: ${filterNote}` : 'Applied Filters: All Alerts & Districts'],
    [],
    ['KEY SUMMARY METRICS', 'VALUE', 'DETAIL'],
    ['Total Alert Triggers', summary.totalTriggers, `Across ${summary.uniqueEvents} unique LM Alert Event IDs (${summary.repeatRatio}x amplification)`],
    ['Unique LM Alert Event IDs', summary.uniqueEvents, `${summary.multiTriggerEvents} Event IDs triggered more than once`],
    ['Rapid / Duplicate Anomalies (<5m)', summary.rapidAnomalyIntervals, `Across ${summary.rapidAnomalyEvents} Event IDs`],
    ['Chronic High-Repeat Events', summary.chronicEvents, '>=10 repeats or >=24h duration'],
    ['Districts / Vehicles Affected', `${summary.activeDistricts} Districts`, `${summary.uniqueVehicles} Unique Vehicles`],
    [],
    ['KEY FINDINGS'],
    ...insights.map((ins, i) => [`${i + 1}. ${ins.title}`, ins.text]),
    [],
    ['DETECTED ALERT TYPE CONFIGURATIONS & TRIGGER PROFILES'],
    cfgHeader,
    ...cfgRows
  ];

  const wsExec = XLSX.utils.aoa_to_sheet(execAoA);
  wsExec['!cols'] = [
    { wch: 38 }, { wch: 16 }, { wch: 14 }, { wch: 16 }, { wch: 13 }, { wch: 20 },
    { wch: 22 }, { wch: 20 }, { wch: 18 }, { wch: 22 }, { wch: 24 }, { wch: 18 }, { wch: 14 }
  ];
  XLSX.utils.book_append_sheet(wb, wsExec, 'Summary & Configurations');

  // Sheet 2: Unique LM Alert Event IDs (AutoFilter)
  const evHeader = [
    'Sr. No.',
    'LM Alert Event ID',
    'Alert Type',
    'Subscription ID',
    'Alert Behavior Status',
    'District Name',
    'Godown / Destination',
    'Vehicle Number',
    'GPS IMEI Number',
    'Transporter Name',
    'Total Times Triggered',
    'First Trigger Date & Time',
    'Last Trigger Date & Time',
    'Shortest Repeat Gap (Min)',
    'Typical Repeat Gap (Median Min)',
    'Rapid Re-Triggers (<5 Min)',
    'First Trigger Duration',
    'Longest / Max Duration',
    'Driver Name',
    'Driver Phone',
    'Live Trip Link'
  ];
  const evRows = eventGroups.map((e, i) => [
    i + 1,
    e.eventId,
    e.alertLabel,
    e.subscriptionId,
    e.statusFlag,
    e.district,
    e.godown,
    e.vehicleNo,
    e.imei,
    e.transporter,
    e.triggerCount,
    e.firstTriggerAt,
    e.lastTriggerAt,
    e.minGapMins ?? '-',
    e.medianGapMins ?? '-',
    e.rapidCount,
    formatMinsDuration(e.firstDurationMins),
    formatMinsDuration(e.maxDurationMins),
    e.driverName,
    e.driverPhone,
    e.tripLink
  ]);
  const wsEv = XLSX.utils.aoa_to_sheet([
    [`Unique LM Alert Event IDs (${eventGroups.length.toLocaleString()} Events)`],
    [],
    evHeader,
    ...evRows
  ]);
  wsEv['!cols'] = [
    { wch: 8 }, { wch: 16 }, { wch: 24 }, { wch: 14 }, { wch: 22 }, { wch: 18 },
    { wch: 20 }, { wch: 15 }, { wch: 18 }, { wch: 24 }, { wch: 13 }, { wch: 20 },
    { wch: 20 }, { wch: 13 }, { wch: 15 }, { wch: 18 }, { wch: 13 }, { wch: 13 },
    { wch: 18 }, { wch: 14 }, { wch: 42 }
  ];
  if (evRows.length > 0) {
    wsEv['!autofilter'] = {
      ref: XLSX.utils.encode_range({ s: { r: 2, c: 0 }, e: { r: 2 + evRows.length, c: evHeader.length - 1 } })
    };
  }
  XLSX.utils.book_append_sheet(wb, wsEv, 'Unique Event IDs');

  // Sheet 3: District Summary
  const distHeader = [
    'Sr. No.', 'District Name', 'Total Alerts Triggered', 'Unique Alert Events', 'Avg. Repeats / Event',
    'Vehicles Affected', 'GPS Blackout Alerts', 'Idle / Halt Alerts', 'GPS Disconnection Alerts',
    'POI Alerts', 'Load Sensor Alerts', 'Rapid Re-Triggers (<5 Min)', 'Chronic Events (>=10x / >=24h)', 'Longest Alert Duration'
  ];
  const distRows = districtSummary.map((d, i) => [
    i + 1, d.district, d.totalTriggers, d.uniqueEvents, `${d.repeatRatio}x`,
    d.vehiclesCount, d.blackoutTriggers, d.idleTriggers, d.disconnectionEvents,
    d.poiEvents, d.loadSensorEvents, d.rapidIntervals, d.chronicEvents, formatMinsDuration(d.maxDurationMins)
  ]);
  const wsDist = XLSX.utils.aoa_to_sheet([
    ['District-Wise LM Alerts Summary'],
    [],
    distHeader,
    ...distRows
  ]);
  wsDist['!cols'] = [
    { wch: 8 }, { wch: 20 }, { wch: 14 }, { wch: 15 }, { wch: 12 }, { wch: 16 },
    { wch: 16 }, { wch: 13 }, { wch: 18 }, { wch: 11 }, { wch: 12 }, { wch: 18 }, { wch: 14 }, { wch: 14 }
  ];
  if (distRows.length > 0) {
    wsDist['!autofilter'] = {
      ref: XLSX.utils.encode_range({ s: { r: 2, c: 0 }, e: { r: 2 + distRows.length, c: distHeader.length - 1 } })
    };
  }
  XLSX.utils.book_append_sheet(wb, wsDist, 'District Summary');

  // Sheet 4: Vehicle Summary
  const vehHeader = [
    'Sr. No.', 'Vehicle Number', 'GPS IMEI Number', 'District Name', 'Godown / Destination', 'Transporter Name',
    'Total Alerts Triggered', 'Unique Alert Events', 'GPS Blackout Alerts', 'Idle / Halt Alerts',
    'Disconnection Alerts', 'Longest Blackout Duration', 'Longest Idle / Halt Duration', 'Rapid Re-Triggers (<5 Min)', 'Chronic Events'
  ];
  const vehRows = vehicleSummary.map((v, i) => [
    i + 1, v.vehicleNo, v.imei, v.district, v.godown, v.transporter,
    v.totalTriggers, v.uniqueEvents, v.blackoutTriggers, v.idleTriggers,
    v.disconnectionEvents, formatMinsDuration(v.maxBlackoutMins), formatMinsDuration(v.maxIdleMins),
    v.rapidIntervals, v.chronicEvents
  ]);
  const wsVeh = XLSX.utils.aoa_to_sheet([
    ['Vehicle-Wise Alert Risk Summary'],
    [],
    vehHeader,
    ...vehRows
  ]);
  wsVeh['!cols'] = [
    { wch: 8 }, { wch: 15 }, { wch: 18 }, { wch: 18 }, { wch: 20 }, { wch: 24 },
    { wch: 13 }, { wch: 15 }, { wch: 15 }, { wch: 13 }, { wch: 18 }, { wch: 14 }, { wch: 14 }, { wch: 13 }, { wch: 14 }
  ];
  if (vehRows.length > 0) {
    wsVeh['!autofilter'] = {
      ref: XLSX.utils.encode_range({ s: { r: 2, c: 0 }, e: { r: 2 + vehRows.length, c: vehHeader.length - 1 } })
    };
  }
  XLSX.utils.book_append_sheet(wb, wsVeh, 'Vehicle Risk Summary');

  // Sheet 4B: District-Wise Top Problem Route (Government Summary)
  if (districtTopRoutes.length > 0) {
    const dtrHeader = [
      'Sr. No.', 'District Name', 'District Total Alerts', 'Routes Affected',
      '#1 Hotspot Route (Origin Godown -> FPS)', 'Alerts on Top Route', '% of District Alerts',
      'Why Alerts Occurred (Root Cause)', 'Longest Alert Duration', 'Primary Vehicle', 'Transporter Name',
      'Primary Alert Location / Landmark', '#2 Problem Route'
    ];
    const dtrRows = districtTopRoutes.map((d, i) => [
      i + 1, d.district, d.districtTotalTriggers, d.totalRoutesWithAlerts,
      d.topRouteName, d.topRouteTriggers, `${d.topRouteSharePct}%`,
      d.topRouteReason, formatMinsDuration(d.topRouteMaxDur), d.topRouteVehicle, d.topRouteTransporter,
      d.topRouteLandmark, d.secondRouteName
    ]);
    const wsDtr = XLSX.utils.aoa_to_sheet([
      ['District-Wise Top Problematic Route & Root Cause Summary (Government Officer View)'],
      [],
      dtrHeader,
      ...dtrRows
    ]);
    wsDtr['!cols'] = [
      { wch: 8 }, { wch: 18 }, { wch: 16 }, { wch: 14 }, { wch: 36 }, { wch: 16 }, { wch: 16 },
      { wch: 40 }, { wch: 18 }, { wch: 15 }, { wch: 24 }, { wch: 38 }, { wch: 34 }
    ];
    wsDtr['!autofilter'] = {
      ref: XLSX.utils.encode_range({ s: { r: 2, c: 0 }, e: { r: 2 + dtrRows.length, c: dtrHeader.length - 1 } })
    };
    XLSX.utils.book_append_sheet(wb, wsDtr, 'District Top Routes');
  }

  // Sheet 4C: Route-Wise Alert Analysis
  if (routeSummary.length > 0) {
    const rtHeader = [
      'Sr. No.', 'District Name', 'Origin Godown', 'Destination (FPS / Consignee)', 'Route (Origin -> Destination)',
      'Issue Severity', 'Total Alerts Triggered', 'Unique Alert Events', 'Trips (LR Count)', 'Vehicles Affected',
      'GPS Blackout Alerts', 'Idle / Halt Alerts', 'Disconnection Alerts', 'POI & Load Alerts',
      'Rapid Re-Triggers (<5 Min)', 'Chronic Events', 'Longest Alert Duration', 'Why Alerts Occurred (Root Cause)',
      'Primary Vehicle', 'Transporter Name', 'Top Alert Location / Landmark'
    ];
    const rtRows = routeSummary.map((r, i) => [
      i + 1, r.district, r.origin, r.destination, r.routeName,
      r.issueSeverity, r.totalTriggers, r.uniqueEvents, r.tripsCount, r.vehiclesCount,
      r.blackoutTriggers, r.idleTriggers, r.disconnectionEvents, r.poiEvents + r.loadSensorEvents,
      r.rapidIntervals, r.chronicEvents, formatMinsDuration(r.maxDurationMins), r.primaryIssueReason,
      r.primaryVehicle, r.primaryTransporter, r.topLandmark
    ]);
    const wsRt = XLSX.utils.aoa_to_sheet([
      [`Route-Wise LM Alert Analysis (${routeSummary.length.toLocaleString()} Routes)`],
      [],
      rtHeader,
      ...rtRows
    ]);
    wsRt['!cols'] = [
      { wch: 8 }, { wch: 18 }, { wch: 20 }, { wch: 30 }, { wch: 42 }, { wch: 14 },
      { wch: 16 }, { wch: 15 }, { wch: 14 }, { wch: 15 }, { wch: 15 }, { wch: 14 },
      { wch: 15 }, { wch: 14 }, { wch: 18 }, { wch: 13 }, { wch: 18 }, { wch: 40 },
      { wch: 15 }, { wch: 24 }, { wch: 38 }
    ];
    wsRt['!autofilter'] = {
      ref: XLSX.utils.encode_range({ s: { r: 2, c: 0 }, e: { r: 2 + rtRows.length, c: rtHeader.length - 1 } })
    };
    XLSX.utils.book_append_sheet(wb, wsRt, 'Route Wise Analysis');
  }

  // Sheet: Transporter Compliance Scorecard (Client Deliverable)
  if (transporterSummary.length > 0) {
    const trHeader = [
      'Sr. No.',
      'Transporter Name',
      'District Name(s)',
      'Compliance Risk',
      'District Count',
      'Vehicles Flagged',
      'Routes Impacted',
      'Real Alert Incidents (Unique Events)',
      'Total Notifications',
      'GPS Blackout Triggers',
      'Route Hold / Idle Triggers',
      'Disconnection Events',
      'Max Issue Duration',
      'Recommended Client Action'
    ];
    const trRows = transporterSummary.map((t, i) => [
      i + 1,
      t.transporter,
      t.districts,
      t.riskLevel,
      t.districtsCount,
      t.vehiclesCount,
      t.routesCount,
      t.uniqueEvents,
      t.totalTriggers,
      t.blackoutTriggers,
      t.idleTriggers,
      t.disconnectionEvents,
      formatMinsDuration(t.maxDurationMins),
      t.recommendedAction
    ]);
    const wsTr = XLSX.utils.aoa_to_sheet([
      [`Transporter Compliance Scorecard (${transporterSummary.length} Transporters)`],
      [],
      trHeader,
      ...trRows
    ]);
    wsTr['!cols'] = [
      { wch: 8 }, { wch: 28 }, { wch: 30 }, { wch: 15 }, { wch: 13 }, { wch: 14 }, { wch: 14 },
      { wch: 18 }, { wch: 16 }, { wch: 18 }, { wch: 20 }, { wch: 17 }, { wch: 16 }, { wch: 46 }
    ];
    wsTr['!autofilter'] = {
      ref: XLSX.utils.encode_range({ s: { r: 2, c: 0 }, e: { r: 2 + trRows.length, c: trHeader.length - 1 } })
    };
    XLSX.utils.book_append_sheet(wb, wsTr, 'Transporter Scorecard');
  }

  // Sheet: Client Immediate Action Plan
  if (clientActionWatchlist.length > 0) {
    const actHeader = [
      'Sr. No.',
      'Action Priority',
      'District Name',
      'Transporter Name',
      'Vehicle Number',
      'Route (Origin -> Destination)',
      'Primary Issue Type',
      'Alert Repeats',
      'Max Duration',
      'Last Reported Landmark',
      'Recommended Field Action',
      'Live Trip Link'
    ];
    const actRows = clientActionWatchlist.map((w) => [
      w.srNo,
      w.priority,
      w.district,
      w.transporter,
      w.vehicleNo,
      w.routeName,
      w.issueType,
      w.triggerCount,
      w.durationLabel,
      w.landmark,
      w.recommendedAction,
      w.tripLink
    ]);
    const wsAct = XLSX.utils.aoa_to_sheet([
      [`Client Immediate Action Plan — Top ${clientActionWatchlist.length} Priority Field Interventions`],
      [],
      actHeader,
      ...actRows
    ]);
    wsAct['!cols'] = [
      { wch: 8 }, { wch: 14 }, { wch: 18 }, { wch: 24 }, { wch: 15 }, { wch: 38 },
      { wch: 24 }, { wch: 13 }, { wch: 14 }, { wch: 34 }, { wch: 46 }, { wch: 40 }
    ];
    wsAct['!autofilter'] = {
      ref: XLSX.utils.encode_range({ s: { r: 2, c: 0 }, e: { r: 2 + actRows.length, c: actHeader.length - 1 } })
    };
    XLSX.utils.book_append_sheet(wb, wsAct, 'Client Action Plan');
  }

  // Sheet 5: Rapid Trigger Anomalies
  const rapidEvents = eventGroups.filter(e => e.rapidCount > 0);
  const rapRows = rapidEvents.map((e, i) => [
    i + 1, e.eventId, e.alertLabel, e.district, e.vehicleNo, e.triggerCount,
    e.rapidCount, e.minGapMins ?? '-', e.medianGapMins ?? '-', e.firstTriggerAt, e.lastTriggerAt
  ]);
  const wsRap = XLSX.utils.aoa_to_sheet([
    ['Rapid / Duplicate Re-Trigger Anomalies (Gap < 5 mins for >=10 min Configured Cycles)'],
    [],
    ['Sr. No.', 'LM Alert Event ID', 'Alert Type', 'District Name', 'Vehicle Number', 'Total Times Triggered', 'Rapid Re-Triggers (<5 Min)', 'Shortest Gap (Min)', 'Typical Gap (Median Min)', 'First Trigger Date & Time', 'Last Trigger Date & Time'],
    ...(rapRows.length ? rapRows : [['-', 'No rapid-trigger anomalies detected', '', '', '', '', '', '', '', '', '']])
  ]);
  wsRap['!cols'] = [
    { wch: 8 }, { wch: 15 }, { wch: 24 }, { wch: 18 }, { wch: 15 }, { wch: 13 }, { wch: 18 }, { wch: 12 }, { wch: 14 }, { wch: 20 }, { wch: 20 }
  ];
  XLSX.utils.book_append_sheet(wb, wsRap, 'Rapid Glitch Anomalies');

  // Sheet 6: Cleaned Raw Alert Triggers (cap at 50k rows for browser Excel safety)
  if (filteredRows.length > 0) {
    const rawSlice = filteredRows.slice(0, 50000).map((r, i) => ({
      'Sr. No.': i + 1,
      'Alert Reference Number': r.refNo,
      'LM Alert Event ID': r.eventId,
      'Alert Type': r.alertType,
      'Subscription ID': r.subscriptionId,
      'Alert Trigger Date & Time': r.displayDateTime || r.createdAt,
      'District Name': r.district,
      'Godown / Destination': r.godown,
      'Vehicle Number': r.vehicleNo,
      'GPS IMEI Number': r.imei,
      'Alert Duration (Mins)': r.effectiveDurationMins ?? '',
      'Transporter Name': r.transporter,
      'Vehicle Location / Landmark': r.landmark
    }));
    const wsRaw = XLSX.utils.json_to_sheet(rawSlice);
    wsRaw['!cols'] = [
      { wch: 8 }, { wch: 24 }, { wch: 14 }, { wch: 28 }, { wch: 14 }, { wch: 20 },
      { wch: 18 }, { wch: 20 }, { wch: 15 }, { wch: 18 }, { wch: 14 }, { wch: 24 }, { wch: 36 }
    ];
    XLSX.utils.book_append_sheet(wb, wsRaw, 'Cleaned Raw Triggers');
  }

  const slug = sanitizeFilename(reportTitle);
  XLSX.writeFile(wb, `GSCSCL_${slug}_${summary.endDate || 'Report'}.xlsx`);
};

export const exportLmAlertsPDF = (analysis, reportTitle = 'LM Alerts Configuration & Event ID Analysis', options = {}) => {
  if (!analysis || analysis.isEmpty) return;

  const { orientation = 'landscape', filterNote = '' } = options;
  const { summary, alertTypeConfigs, districtSummary, eventGroups, routeSummary = [], districtTopRoutes = [], insights } = analysis;

  const doc = new jsPDF(orientation === 'portrait' ? 'p' : 'l', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 10;
  const usableWidth = pageWidth - marginX * 2;

  const companyTitleStr = localStorage.getItem('companyTitle');
  const finalCompanyTitle = companyTitleStr === null ? 'FarEye Technologies Pvt. Ltd.' : companyTitleStr;
  const defaultWatermark = companyTitleStr === null ? 'FarEye' : (companyTitleStr ? companyTitleStr.split(' ')[0] : '');

  // 1. Company Header
  if (finalCompanyTitle.trim() !== '') {
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(20);
    doc.setFont('helvetica', 'bold');
    doc.text(finalCompanyTitle, pageWidth / 2, 16, { align: 'center' });
  }

  // 2. Title inside Grey Pill Box
  const titleToUse = reportTitle && reportTitle.trim() ? reportTitle.trim() : 'LM Alerts Configuration & Event ID Analysis';
  const titleY = finalCompanyTitle.trim() !== '' ? 19 : 11;
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  const titleWidth = doc.getTextWidth(titleToUse);
  doc.setFillColor(240, 240, 240);
  doc.rect((pageWidth - (titleWidth + 10)) / 2, titleY, titleWidth + 10, 8, 'F');
  doc.setTextColor(0, 0, 0);
  doc.text(titleToUse, pageWidth / 2, titleY + 5.7, { align: 'center' });

  const metaY = titleY + 11.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Period: ${summary.displayStartDate} to ${summary.displayEndDate}   |   Generated: ${new Date().toLocaleDateString('en-GB')}${filterNote ? `   |   Filters: ${filterNote}` : ''}`,
    pageWidth / 2,
    metaY,
    { align: 'center' }
  );
  doc.setLineWidth(0.5);
  doc.setDrawColor(200, 200, 200);
  doc.line(marginX, metaY + 2.5, pageWidth - marginX, metaY + 2.5);

  let cursorY = metaY + 6;

  // KPI Strip
  const kpis = [
    { label: 'TOTAL TRIGGERS', value: summary.totalTriggers.toLocaleString(), sub: `${summary.repeatRatio}x avg repeat`, accent: [37, 99, 235] },
    { label: 'UNIQUE EVENT IDS', value: summary.uniqueEvents.toLocaleString(), sub: `${summary.multiTriggerEvents} recurring IDs`, accent: [16, 185, 129] },
    { label: 'ALERT TYPES', value: String(summary.alertTypesCount), sub: 'Distinct configs', accent: [14, 165, 233] },
    { label: 'RAPID GLITCHES', value: summary.rapidAnomalyIntervals.toLocaleString(), sub: `${summary.rapidAnomalyEvents} Event IDs (<5m)`, accent: [239, 68, 68] },
    { label: 'CHRONIC EVENTS', value: summary.chronicEvents.toLocaleString(), sub: '>=10x or >=24h', accent: [245, 158, 11] },
    { label: 'SCOPE', value: `${summary.activeDistricts} Dist.`, sub: `${summary.uniqueVehicles} Vehicles`, accent: [124, 58, 237] }
  ];

  const cardGap = 3;
  const cardW = (usableWidth - cardGap * (kpis.length - 1)) / kpis.length;
  const cardH = 15;
  kpis.forEach((k, idx) => {
    const cx = marginX + idx * (cardW + cardGap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(cx, cursorY, cardW, cardH, 1.5, 1.5, 'FD');
    doc.setFillColor(...k.accent);
    doc.rect(cx, cursorY, 1.3, cardH, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(k.label, cx + 3, cursorY + 4.3);
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text(k.value, cx + 3, cursorY + 10);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.3);
    doc.setTextColor(71, 85, 105);
    doc.text(k.sub, cx + 3, cursorY + 13.7);
  });

  cursorY += cardH + 4;

  // Insights Box
  const insightLines = [];
  insights.forEach((ins, idx) => {
    insightLines.push(...doc.splitTextToSize(pdfText(`${idx + 1}. ${ins.title}: ${ins.text}`), usableWidth - 8));
  });
  const boxH = insightLines.length * 3.6 + 7;
  doc.setFillColor(255, 247, 237);
  doc.setDrawColor(253, 186, 116);
  doc.roundedRect(marginX, cursorY, usableWidth, boxH, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(154, 52, 18);
  doc.text('KEY FINDINGS & ALERT CONFIGURATION ANALYSIS', marginX + 4, cursorY + 4.8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(51, 65, 85);
  doc.text(insightLines, marginX + 4, cursorY + 8.8);
  cursorY += boxH + 5;

  // Table 1: Detected Alert Configurations
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('1. Detected Alert Type Configuration & Trigger Behavior', marginX, cursorY);

  autoTable(doc, {
    startY: cursorY + 2.5,
    margin: { left: marginX, right: marginX, bottom: 16 },
    head: [[
      'Alert Type', 'Subscription ID', 'Total Triggered', 'Unique Event IDs', 'Avg. Repeats',
      'Min. Threshold', 'Repeat Config Time', 'Rapid (<5m)', 'Chronic (>=10x)', 'Max Repeats', 'Longest Duration'
    ]],
    body: alertTypeConfigs.map(c => [
      c.label,
      c.subscriptionIds,
      c.totalTriggers.toLocaleString(),
      c.uniqueEvents.toLocaleString(),
      `${c.repeatRatio}x`,
      c.configuredThresholdMins !== null ? formatMinsDuration(c.configuredThresholdMins) : 'Instant',
      c.isOneShot ? 'One-Shot' : (c.configuredIntervalMins !== null ? `~${c.configuredIntervalMins} min` : '-'),
      c.rapidIntervals.toLocaleString(),
      c.chronicEvents.toLocaleString(),
      `${c.maxRepeatsInEvent}x`,
      formatMinsDuration(c.maxDurationMins)
    ]),
    theme: 'grid',
    styles: { fontSize: 7.2, cellPadding: 1.8, textColor: [15, 23, 42] },
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' }
  });

  // Table 2: Top Chronic / High-Repeat Event IDs
  const nextY = (doc.lastAutoTable?.finalY || cursorY + 25) + 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('2. Top Recurring / Chronic LM Alert Event IDs (Top 25)', marginX, nextY);

  autoTable(doc, {
    startY: nextY + 2.5,
    margin: { left: marginX, right: marginX, bottom: 16 },
    head: [['Sr. No.', 'LM Alert Event ID', 'Alert Type', 'District Name', 'Vehicle Number', 'Times Triggered', 'Rapid (<5m)', 'Typical Gap', 'Longest Duration', 'Alert Behavior Status']],
    body: eventGroups.slice(0, 25).map((e, i) => [
      i + 1,
      e.eventId,
      e.alertShort,
      e.district,
      e.vehicleNo,
      e.triggerCount,
      e.rapidCount,
      e.medianGapMins !== null ? `${e.medianGapMins}m` : '-',
      formatMinsDuration(e.maxDurationMins),
      e.statusFlag
    ]),
    theme: 'grid',
    styles: { fontSize: 7, cellPadding: 1.6, textColor: [15, 23, 42] },
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' }
  });

  // Table 3: District Summary (on new page)
  doc.addPage();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('3. District-Wise LM Alerts Summary & #1 Hotspot Route', marginX, 16);

  autoTable(doc, {
    startY: 20,
    margin: { left: marginX, right: marginX, bottom: 16 },
    head: [['Sr. No.', 'District Name', 'Total Triggered', 'Unique Events', 'Vehicles', 'Blackout', 'Idle / Halt', 'Disconn.', 'Rapid (<5m)', '#1 Hotspot Route', 'Why Alerts Occurred']],
    body: districtSummary.map((d, i) => {
      const topR = districtTopRoutes.find(x => x.district === d.district);
      return [
        i + 1, pdfText(d.district), d.totalTriggers.toLocaleString(), d.uniqueEvents.toLocaleString(),
        d.vehiclesCount, d.blackoutTriggers.toLocaleString(), d.idleTriggers.toLocaleString(),
        d.disconnectionEvents, d.rapidIntervals,
        topR ? pdfText(`${topR.topRouteName} (${topR.topRouteTriggers})`) : '-',
        topR ? pdfText(topR.topRouteReason) : '-'
      ];
    }),
    theme: 'grid',
    styles: { fontSize: 6.8, cellPadding: 1.6, textColor: [15, 23, 42] },
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' }
  });

  // Table 4: Top 30 Problematic Routes Overall
  if (routeSummary.length > 0) {
    doc.addPage();
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text('4. Top 30 High-Alert Routes & Root Cause Breakdown', marginX, 16);

    autoTable(doc, {
      startY: 20,
      margin: { left: marginX, right: marginX, bottom: 16 },
      head: [['Sr. No.', 'District Name', 'Route (Godown -> FPS)', 'Alerts', 'Events', 'Blackout', 'Idle', 'Longest Dur.', 'Why Alerts Occurred (Root Cause)', 'Top Location / Landmark']],
      body: routeSummary.slice(0, 30).map((r, i) => [
        i + 1,
        pdfText(r.district),
        pdfText(r.routeName),
        r.totalTriggers.toLocaleString(),
        r.uniqueEvents,
        r.blackoutTriggers,
        r.idleTriggers,
        formatMinsDuration(r.maxDurationMins),
        pdfText(r.primaryIssueReason),
        pdfText(r.topLandmark)
      ]),
      theme: 'grid',
      styles: { fontSize: 6.7, cellPadding: 1.5, textColor: [15, 23, 42] },
      headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' }
    });
  }

  // Watermark & Clean Footer on all pages
  const totalPages = doc.internal.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    if (defaultWatermark.trim() !== '') {
      doc.setGState(new doc.GState({ opacity: 0.15 }));
      doc.setFontSize(80);
      doc.setTextColor(150, 150, 150);
      doc.setFont('helvetica', 'bold');
      const tw = doc.getTextWidth(defaultWatermark);
      doc.text(defaultWatermark, (pageWidth - tw) / 2, pageHeight / 2);
      doc.setGState(new doc.GState({ opacity: 1.0 }));
    }
    doc.setLineWidth(0.5);
    doc.setDrawColor(200, 200, 200);
    doc.line(marginX, pageHeight - 13, pageWidth - marginX, pageHeight - 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(100, 100, 100);
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - marginX, pageHeight - 7.5, { align: 'right' });
  }

  const slug = sanitizeFilename(reportTitle);
  doc.save(`GSCSCL_${slug}_${summary.endDate || 'Report'}.pdf`);
};

/**
 * Dedicated Government Officer Route-Wise Hotspot PDF Report
 */
export const exportLmAlertsRoutePDF = (analysis, reportTitle = 'District & Route-Wise LM Alerts Hotspot Report', options = {}) => {
  if (!analysis || analysis.isEmpty) return;

  const { filterNote = '' } = options;
  const { summary, routeSummary = [], districtTopRoutes = [] } = analysis;

  const doc = new jsPDF('l', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 10;

  const companyTitleStr = localStorage.getItem('companyTitle');
  const finalCompanyTitle = companyTitleStr === null ? 'FarEye Technologies Pvt. Ltd.' : companyTitleStr;
  const defaultWatermark = companyTitleStr === null ? 'FarEye' : (companyTitleStr ? companyTitleStr.split(' ')[0] : '');

  if (finalCompanyTitle.trim() !== '') {
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(20);
    doc.setFont('helvetica', 'bold');
    doc.text(finalCompanyTitle, pageWidth / 2, 16, { align: 'center' });
  }

  const titleToUse = pdfText(`${reportTitle || 'LM Alerts'} - District & Route-Wise Issue Report`);
  const titleY = finalCompanyTitle.trim() !== '' ? 19 : 11;
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  const titleWidth = Math.min(pageWidth - marginX * 2 - 4, doc.getTextWidth(titleToUse));
  doc.setFillColor(240, 240, 240);
  doc.rect((pageWidth - (titleWidth + 10)) / 2, titleY, titleWidth + 10, 8, 'F');
  doc.setTextColor(0, 0, 0);
  doc.text(titleToUse, pageWidth / 2, titleY + 5.7, { align: 'center' });

  const metaY = titleY + 11.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Period: ${summary.displayStartDate} to ${summary.displayEndDate}   |   Routes With Alerts: ${summary.uniqueRoutes.toLocaleString()}   |   Districts: ${summary.activeDistricts}${filterNote ? `   |   Filters: ${filterNote}` : ''}`,
    pageWidth / 2,
    metaY,
    { align: 'center' }
  );
  doc.setLineWidth(0.5);
  doc.setDrawColor(200, 200, 200);
  doc.line(marginX, metaY + 2.5, pageWidth - marginX, metaY + 2.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('1. District-Wise #1 Problematic Route & Root Cause (Officer Summary)', marginX, metaY + 7);

  autoTable(doc, {
    startY: metaY + 9.5,
    margin: { left: marginX, right: marginX, bottom: 16 },
    head: [['Sr. No.', 'District Name', 'Dist. Alerts', '#1 Hotspot Route (Godown -> FPS)', 'Route Alerts', 'Share %', 'Why Alerts Occurred (Root Cause)', 'Max Dur.', 'Vehicle', 'Alert Location / Landmark']],
    body: districtTopRoutes.map((d, i) => [
      i + 1,
      pdfText(d.district),
      d.districtTotalTriggers.toLocaleString(),
      pdfText(d.topRouteName),
      d.topRouteTriggers.toLocaleString(),
      `${d.topRouteSharePct}%`,
      pdfText(d.topRouteReason),
      formatMinsDuration(d.topRouteMaxDur),
      pdfText(d.topRouteVehicle),
      pdfText(d.topRouteLandmark)
    ]),
    theme: 'grid',
    styles: { fontSize: 6.8, cellPadding: 1.6, textColor: [15, 23, 42] },
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' }
  });

  doc.addPage();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('2. Top 60 High-Alert Routes Across Districts (With Root Cause & Landmark)', marginX, 16);

  autoTable(doc, {
    startY: 20,
    margin: { left: marginX, right: marginX, bottom: 16 },
    head: [['Sr. No.', 'District Name', 'Origin Godown', 'Destination (FPS)', 'Severity', 'Alerts', 'Events', 'Blackout', 'Idle', 'Rapid', 'Longest Dur.', 'Why Alerts Occurred', 'Top Location / Landmark']],
    body: routeSummary.slice(0, 60).map((r, i) => [
      i + 1,
      pdfText(r.district),
      pdfText(r.origin),
      pdfText(r.destination),
      pdfText(r.issueSeverity),
      r.totalTriggers.toLocaleString(),
      r.uniqueEvents,
      r.blackoutTriggers,
      r.idleTriggers,
      r.rapidIntervals,
      formatMinsDuration(r.maxDurationMins),
      pdfText(r.primaryIssueReason),
      pdfText(r.topLandmark)
    ]),
    theme: 'grid',
    styles: { fontSize: 6.5, cellPadding: 1.5, textColor: [15, 23, 42] },
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' }
  });

  const totalPages = doc.internal.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    if (defaultWatermark.trim() !== '') {
      doc.setGState(new doc.GState({ opacity: 0.15 }));
      doc.setFontSize(80);
      doc.setTextColor(150, 150, 150);
      doc.setFont('helvetica', 'bold');
      const tw = doc.getTextWidth(defaultWatermark);
      doc.text(defaultWatermark, (pageWidth - tw) / 2, pageHeight / 2);
      doc.setGState(new doc.GState({ opacity: 1.0 }));
    }
    doc.setLineWidth(0.5);
    doc.setDrawColor(200, 200, 200);
    doc.line(marginX, pageHeight - 13, pageWidth - marginX, pageHeight - 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(100, 100, 100);
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - marginX, pageHeight - 7.5, { align: 'right' });
  }

  const slug = sanitizeFilename(reportTitle);
  doc.save(`GSCSCL_${slug}_Route_Hotspots_${summary.endDate || 'Report'}.pdf`);
};

/**
 * Client-Ready Executive PDF Report (Non-Technical Summary, Transporter Scorecard, District Impact & Immediate Actions)
 */
export const exportLmAlertsClientPDF = (analysis, reportTitle = 'LM Fleet Compliance & Exception Report', options = {}) => {
  if (!analysis || analysis.isEmpty) return;

  const { filterNote = '' } = options;
  const {
    summary = {},
    districtSummary = [],
    districtTopRoutes = [],
    transporterSummary = [],
    clientActionWatchlist = [],
    clientInsights = []
  } = analysis;

  const doc = new jsPDF('l', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 10;
  const usableWidth = pageWidth - marginX * 2;

  const companyTitleStr = localStorage.getItem('companyTitle');
  const finalCompanyTitle = companyTitleStr === null ? 'FarEye Technologies Pvt. Ltd.' : companyTitleStr;
  const defaultWatermark = companyTitleStr === null ? 'FarEye' : (companyTitleStr ? companyTitleStr.split(' ')[0] : '');

  // 1. Company Header
  if (finalCompanyTitle.trim() !== '') {
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(20);
    doc.setFont('helvetica', 'bold');
    doc.text(pdfText(finalCompanyTitle), pageWidth / 2, 16, { align: 'center' });
  }

  // 2. Centered Title Pill Box
  const titleToUse = pdfText(`${reportTitle || 'LM Alerts'} - Client Executive Report`);
  const titleY = finalCompanyTitle.trim() !== '' ? 19 : 11;
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  const titleWidth = Math.min(usableWidth - 4, doc.getTextWidth(titleToUse));
  doc.setFillColor(240, 240, 240);
  doc.rect((pageWidth - (titleWidth + 10)) / 2, titleY, titleWidth + 10, 8, 'F');
  doc.setTextColor(0, 0, 0);
  doc.text(titleToUse, pageWidth / 2, titleY + 5.7, { align: 'center' });

  // 3. Meta Bar
  const metaY = titleY + 11.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    pdfText(`Reporting Period: ${summary.displayStartDate || '-'} to ${summary.displayEndDate || '-'}   |   Real Fleet Incidents: ${Number(summary.uniqueEvents || 0).toLocaleString()}   |   Vehicles Monitored: ${Number(summary.uniqueVehicles || 0).toLocaleString()}   |   Districts: ${Number(summary.activeDistricts || 0).toLocaleString()}${filterNote ? `   |   Filters: ${filterNote}` : ''}`),
    pageWidth / 2,
    metaY,
    { align: 'center' }
  );
  doc.setLineWidth(0.5);
  doc.setDrawColor(200, 200, 200);
  doc.line(marginX, metaY + 2.5, pageWidth - marginX, metaY + 2.5);

  // 4. Client KPI Cards
  const kpiY = metaY + 5;
  const kpiGap = 4;
  const cardW = (usableWidth - kpiGap * 4) / 5;
  const criticalTransporters = transporterSummary.filter(t => t.riskLevel === 'Critical').length;
  const topDistName = summary.topDistrict || districtSummary[0]?.district || '-';
  const topDistCount = summary.topDistrictCount ?? districtSummary[0]?.totalTriggers ?? 0;
  const kpis = [
    { label: 'Real Vehicle Incidents', val: Number(summary.uniqueEvents || 0).toLocaleString(), sub: `From ${Number(summary.totalTriggers || 0).toLocaleString()} raw alerts` },
    { label: 'Vehicles With Alerts', val: Number(summary.uniqueVehicles || 0).toLocaleString(), sub: `${Number(summary.activeDistricts || 0)} Districts covered` },
    { label: 'High-Priority Actions', val: clientActionWatchlist.filter(w => w.priority === 'Critical').length.toLocaleString(), sub: 'Immediate intervention needed' },
    { label: 'Critical Transporters', val: String(criticalTransporters), sub: `Out of ${transporterSummary.length} active` },
    { label: 'Top Problem District', val: pdfText(topDistName), sub: `${Number(topDistCount).toLocaleString()} alert triggers` }
  ];

  kpis.forEach((k, idx) => {
    const x = marginX + idx * (cardW + kpiGap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, kpiY, cardW, 17, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(71, 85, 105);
    doc.text(pdfText(k.label), x + 2.5, kpiY + 4.8);
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(pdfText(k.val).slice(0, 20), x + 2.5, kpiY + 10.6);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(pdfText(k.sub).slice(0, 32), x + 2.5, kpiY + 14.8);
  });

  // 5. Plain-English Executive Summary Box
  let yPos = kpiY + 21;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('1. Executive Summary & Key Client Takeaways', marginX, yPos);
  yPos += 3.5;

  const insightRows = (clientInsights || []).map(ins => [pdfText(ins.title), pdfText(ins.text)]);
  autoTable(doc, {
    startY: yPos,
    margin: { left: marginX, right: marginX, bottom: 16 },
    head: [['Focus Area', 'Executive Observation (Plain Language)']],
    body: insightRows.length ? insightRows : [['Summary', 'No major fleet exceptions detected in selected scope.']],
    theme: 'grid',
    styles: { fontSize: 7.2, cellPadding: 1.8, textColor: [15, 23, 42] },
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: { 0: { cellWidth: 52, fontStyle: 'bold' } }
  });

  // 6. Transporter Compliance Scorecard (Page 1 continuation / auto-flow)
  yPos = (doc.lastAutoTable?.finalY || yPos + 30) + 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('2. Transporter Compliance Scorecard (Top 30 By Operational Risk)', marginX, yPos);

  autoTable(doc, {
    startY: yPos + 2.5,
    margin: { left: marginX, right: marginX, bottom: 16 },
    head: [['Sr.', 'Transporter Name', 'District Name(s)', 'Risk', 'Veh.', 'Routes', 'Real Incidents', 'GPS Blackout', 'Idle Hold', 'Disconn.', 'Max Dur.', 'Recommended Client Action']],
    body: transporterSummary.slice(0, 30).map((t, i) => [
      i + 1,
      pdfText(t.transporter),
      pdfText(t.districts),
      pdfText(t.riskLevel),
      t.vehiclesCount ?? 0,
      t.routesCount ?? 0,
      t.uniqueEvents ?? 0,
      t.blackoutTriggers ?? 0,
      t.idleTriggers ?? 0,
      t.disconnectionEvents ?? 0,
      formatMinsDuration(t.maxDurationMins),
      pdfText(t.recommendedAction)
    ]),
    theme: 'grid',
    styles: { fontSize: 6.5, cellPadding: 1.4, textColor: [15, 23, 42] },
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' },
    columnStyles: {
      1: { cellWidth: 36, fontStyle: 'bold' },
      2: { cellWidth: 34 },
      11: { cellWidth: 46 }
    }
  });

  // 7. Page: District Impact & #1 Hotspot Route
  doc.addPage();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('3. District-Wise Operational Impact & #1 Problematic Route', marginX, 16);

  autoTable(doc, {
    startY: 20,
    margin: { left: marginX, right: marginX, bottom: 16 },
    head: [['Sr.', 'District Name', 'Total Alerts', '#1 Affected Route (Godown -> FPS)', 'Route Alerts', 'Share %', 'Primary Issue Reason', 'Max Dur.', 'Primary Vehicle']],
    body: districtTopRoutes.map((d, i) => [
      i + 1,
      pdfText(d.district),
      Number(d.districtTotalTriggers || 0).toLocaleString(),
      pdfText(d.topRouteName),
      Number(d.topRouteTriggers || 0).toLocaleString(),
      `${d.topRouteSharePct ?? 0}%`,
      pdfText(d.topRouteReason),
      formatMinsDuration(d.topRouteMaxDur),
      pdfText(d.topRouteVehicle)
    ]),
    theme: 'grid',
    styles: { fontSize: 6.8, cellPadding: 1.6, textColor: [15, 23, 42] },
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' }
  });

  // 8. Page: Immediate Field Action Watchlist
  doc.addPage();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('4. Immediate Action Watchlist - Top 25 Priority Incidents for Transporter Follow-up', marginX, 16);

  autoTable(doc, {
    startY: 20,
    margin: { left: marginX, right: marginX, bottom: 16 },
    head: [['Sr.', 'Priority', 'District', 'Transporter', 'Vehicle No.', 'Route (Godown -> FPS)', 'Issue Type', 'Repeats', 'Max Dur.', 'Landmark / Location', 'Recommended Action']],
    body: clientActionWatchlist.slice(0, 25).map((w) => [
      w.srNo,
      pdfText(w.priority),
      pdfText(w.district),
      pdfText(w.transporter),
      pdfText(w.vehicleNo),
      pdfText(w.routeName),
      pdfText(w.issueType),
      w.triggerCount ?? 0,
      pdfText(w.durationLabel),
      pdfText(w.landmark),
      pdfText(w.recommendedAction)
    ]),
    theme: 'grid',
    styles: { fontSize: 6.4, cellPadding: 1.4, textColor: [15, 23, 42] },
    headStyles: { fillColor: [185, 28, 28], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' }
  });

  // Watermark & Page Number Footer on ALL pages
  const totalPages = doc.internal.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    if (defaultWatermark.trim() !== '') {
      doc.setGState(new doc.GState({ opacity: 0.15 }));
      doc.setFontSize(80);
      doc.setTextColor(150, 150, 150);
      doc.setFont('helvetica', 'bold');
      const tw = doc.getTextWidth(defaultWatermark);
      doc.text(defaultWatermark, (pageWidth - tw) / 2, pageHeight / 2);
      doc.setGState(new doc.GState({ opacity: 1.0 }));
    }
    doc.setLineWidth(0.5);
    doc.setDrawColor(200, 200, 200);
    doc.line(marginX, pageHeight - 13, pageWidth - marginX, pageHeight - 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(100, 100, 100);
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - marginX, pageHeight - 7.5, { align: 'right' });
  }

  const slug = sanitizeFilename(reportTitle);
  doc.save(`GSCSCL_${slug}_Client_Executive_Report_${summary.endDate || 'Report'}.pdf`);
};

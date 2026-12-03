import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

const sanitizeFilename = (str) => String(str || 'Login_Activity_Report').replace(/[^a-z0-9_-]/gi, '_').replace(/_+/g, '_');

/**
 * Generates a multi-sheet Excel workbook tailored for Government of Gujarat / GSCSCL review.
 */
export const exportLoginActivityExcel = (analysis, filteredRows = [], reportTitle = 'Login Activity Report', filterNote = '') => {
  if (!analysis || analysis.isEmpty) return;

  const { summary, districtStats, attendanceMatrix, dailyTrend, sharedIps, afterHoursEvents, insights } = analysis;
  const wb = XLSX.utils.book_new();
  const generatedStr = new Date().toLocaleString('en-IN');

  const companyTitleStr = localStorage.getItem('companyTitle');
  const finalCompanyTitle = companyTitleStr === null ? 'FarEye Technologies Pvt. Ltd.' : companyTitleStr;

  // Sheet 1: Executive Summary & Officer Briefing
  const execAoA = [
    ...(finalCompanyTitle.trim() !== '' ? [[finalCompanyTitle]] : []),
    [reportTitle || 'District Login Activity & Portal Compliance Report'],
    [`Period: ${summary.displayStartDate} to ${summary.displayEndDate} (${summary.totalPeriodDays} Calendar Days) | Generated: ${generatedStr}`],
    [filterNote ? `Applied Filters: ${filterNote}` : 'Applied Filters: All Districts & Dates'],
    [],
    ['KEY PERFORMANCE INDICATORS (KPI)', 'VALUE', 'DESCRIPTION / BENCHMARK'],
    ['Total Activity Events', summary.totalEvents, 'Combined LOGIN and LOGOUT events'],
    ['Total Logins', summary.totalLogins, `Avg ${summary.avgDailyLogins} logins per day`],
    ['Total Explicit Logouts', summary.totalLogouts, `Logout Ratio: ${summary.logoutRatioPct}%`],
    ['Active Districts / Branches', summary.activeDistricts, `Avg Active-Day Compliance: ${summary.avgCompliancePct}%`],
    ['Active Field Executives / Users', summary.activeUsers, 'Unique operator accounts logged'],
    ['Regular Compliance Districts (>=75% days)', summary.regularDistricts, 'Consistent daily portal operation'],
    ['Moderate Compliance Districts (45–74% days)', summary.moderateDistricts, 'Periodic usage; monitor continuity'],
    ['Irregular / Low Districts (<45% days)', summary.irregularDistricts, 'Priority follow-up required'],
    ['Avg Paired Session Duration (Mins)', summary.avgSessionMins, `Across ${summary.pairedSessions} matched LOGIN→LOGOUT pairs`],
    ['Office Hours Logins (09:00–20:00)', `${summary.officeHoursPct}%`, `Peak Window: ${summary.peakHourLabel} (${summary.peakHourCount} logins)`],
    ['After-Hours Logins (<09:00 or >=20:00)', summary.afterHoursLogins, 'Review odd-hour access if unexpected'],
    ['Sunday Logins', summary.sundayLogins, 'Holiday / weekend portal activity'],
    ['Multi-District Shared IPs', summary.sharedIpsCount, `${summary.uniqueIps} total unique IPs observed`],
    ['Legacy Browser Events (Chrome < v120)', summary.legacyBrowserEvents, 'Outdated OS/browser terminals needing IT update'],
    [],
    ['AUTOMATED EXECUTIVE BRIEFING (FOR REVIEW MEETING)', '', '']
  ];

  insights.forEach((item, idx) => {
    execAoA.push([`${idx + 1}. ${item.title}`, item.text, '']);
  });

  const wsExec = XLSX.utils.aoa_to_sheet(execAoA);
  wsExec['!cols'] = [{ wch: 44 }, { wch: 28 }, { wch: 58 }];
  XLSX.utils.book_append_sheet(wb, wsExec, 'Executive Summary');

  // Sheet 2: District Compliance Summary (AutoFilter enabled)
  const distHeader = [
    'Sr. No.',
    'Branch Code',
    'District / Branch',
    'Field Executive',
    'Compliance Status',
    'Active Days',
    'Total Period Days',
    'Missed Days',
    'Compliance (%)',
    'Total Events',
    'Logins',
    'Logouts',
    'Logout Ratio (%)',
    'Avg Logins / Active Day',
    'Avg First Login',
    'Earliest Login',
    'Latest Activity',
    'Avg Session (Mins)',
    'Unique IPs',
    'Shared IP Events',
    'After-Hours Logins',
    'Sunday Logins',
    'Legacy Browser Events',
    'Primary OS',
    'Last Login Date'
  ];

  const distRows = districtStats.map((d, idx) => [
    idx + 1,
    d.branchCode,
    d.district,
    d.primaryUser,
    d.complianceTier,
    d.activeDays,
    d.totalPeriodDays,
    d.missedDays,
    d.compliancePct,
    d.totalEvents,
    d.loginCount,
    d.logoutCount,
    d.logoutRatioPct,
    d.avgLoginsPerActiveDay,
    d.avgFirstLoginTime,
    d.earliestLoginTime,
    d.latestActivityTime,
    d.avgSessionMins ?? '-',
    d.uniqueIpsCount,
    d.sharedIpEvents,
    d.afterHoursLogins,
    d.sundayLogins,
    d.legacyBrowserEvents,
    d.primaryOs,
    d.lastLoginDisplayDate
  ]);

  const distAoA = [
    [`GSCSCL - District Login Compliance Summary (${summary.displayStartDate} to ${summary.displayEndDate})`],
    [`Total Districts: ${districtStats.length} | Regular: ${summary.regularDistricts} | Moderate: ${summary.moderateDistricts} | Irregular: ${summary.irregularDistricts}`],
    [],
    distHeader,
    ...distRows
  ];
  const wsDist = XLSX.utils.aoa_to_sheet(distAoA);
  wsDist['!cols'] = [
    { wch: 8 }, { wch: 12 }, { wch: 20 }, { wch: 32 }, { wch: 16 },
    { wch: 12 }, { wch: 15 }, { wch: 12 }, { wch: 14 }, { wch: 12 },
    { wch: 10 }, { wch: 10 }, { wch: 14 }, { wch: 18 }, { wch: 14 },
    { wch: 13 }, { wch: 14 }, { wch: 16 }, { wch: 11 }, { wch: 15 },
    { wch: 16 }, { wch: 13 }, { wch: 18 }, { wch: 13 }, { wch: 14 }
  ];
  if (distRows.length > 0) {
    wsDist['!autofilter'] = {
      ref: XLSX.utils.encode_range({ s: { r: 3, c: 0 }, e: { r: 3 + distRows.length, c: distHeader.length - 1 } })
    };
  }
  XLSX.utils.book_append_sheet(wb, wsDist, 'District Compliance');

  // Sheet 3: District x Date Attendance Matrix
  if (attendanceMatrix.dates.length > 0) {
    const matHeader = [
      'Sr. No.',
      'Code',
      'District / Branch',
      'Active Days',
      'Missed Days',
      'Compliance %',
      'Status',
      ...attendanceMatrix.dates.map(dt => `${dt.dayNum}/${dt.monthNum} (${dt.dayName})`)
    ];
    const matRows = attendanceMatrix.rows.map((r, idx) => [
      idx + 1,
      r.branchCode,
      r.district,
      r.activeDays,
      r.missedDays,
      r.compliancePct,
      r.complianceTier,
      ...attendanceMatrix.dates.map(dt => r.cells[dt.date] || 0)
    ]);
    const matAoA = [
      [`District x Date Daily Login Matrix (${summary.displayStartDate} to ${summary.displayEndDate})`],
      ['Values represent LOGIN count per day (0 = No Login recorded on that date)'],
      [],
      matHeader,
      ...matRows
    ];
    const wsMat = XLSX.utils.aoa_to_sheet(matAoA);
    wsMat['!cols'] = [
      { wch: 8 }, { wch: 8 }, { wch: 20 }, { wch: 11 }, { wch: 11 }, { wch: 13 }, { wch: 12 },
      ...attendanceMatrix.dates.map(() => ({ wch: 11 }))
    ];
    wsMat['!autofilter'] = {
      ref: XLSX.utils.encode_range({ s: { r: 3, c: 0 }, e: { r: 3 + matRows.length, c: matHeader.length - 1 } })
    };
    XLSX.utils.book_append_sheet(wb, wsMat, 'Daily Attendance Matrix');
  }

  // Sheet 4: Daily Trend
  const dailyHeader = ['Date', 'Day', 'Sunday?', 'Total Events', 'Logins', 'Logouts', 'Active Districts', 'Inactive Districts', 'Active Users'];
  const dailyRows = dailyTrend.map(d => [
    d.displayDate,
    d.dayName,
    d.isSunday ? 'Yes' : 'No',
    d.totalEvents,
    d.logins,
    d.logouts,
    d.activeDistricts,
    d.inactiveDistricts,
    d.activeUsers
  ]);
  const wsDaily = XLSX.utils.aoa_to_sheet([
    ['Day-Wise Statewide Login Activity Trend'],
    [],
    dailyHeader,
    ...dailyRows
  ]);
  wsDaily['!cols'] = [
    { wch: 14 }, { wch: 10 }, { wch: 10 }, { wch: 13 }, { wch: 11 }, { wch: 11 }, { wch: 15 }, { wch: 16 }, { wch: 13 }
  ];
  XLSX.utils.book_append_sheet(wb, wsDaily, 'Daily Trend');

  // Sheet 5: Security & Shared IP Audit
  const ipHeader = ['IP Address', 'Districts Count', 'Districts Used In', 'Users Count', 'Total Events', 'Logins', 'Logouts', 'First Seen', 'Last Seen'];
  const ipRows = sharedIps.map(ip => [
    ip.ipAddress,
    ip.districtCount,
    ip.districts.join(', '),
    ip.userCount,
    ip.totalEvents,
    ip.loginCount,
    ip.logoutCount,
    ip.firstSeen,
    ip.lastSeen
  ]);
  const ahHeader = ['Branch / District', 'Field Executive', 'Date', 'Time', 'Activity Type', 'Audit Flag', 'IP Address', 'OS', 'Browser'];
  const ahRows = afterHoursEvents.slice(0, 2000).map(ev => [
    ev.district,
    ev.fieldExecutive,
    ev.displayDate,
    ev.time,
    ev.activityType,
    ev.reason,
    ev.ipAddress,
    ev.os,
    ev.browser
  ]);
  const secAoA = [
    ['MULTI-DISTRICT SHARED IP ADDRESSES (IP used across 2+ Branches)'],
    ipHeader,
    ...(ipRows.length ? ipRows : [['No multi-district shared IPs detected', '', '', '', '', '', '', '', '']]),
    [],
    ['AFTER-HOURS (<09:00 or >=20:00) & SUNDAY ACTIVITY LOGS'],
    ahHeader,
    ...(ahRows.length ? ahRows : [['No after-hours or Sunday events detected', '', '', '', '', '', '', '', '']])
  ];
  const wsSec = XLSX.utils.aoa_to_sheet(secAoA);
  wsSec['!cols'] = [
    { wch: 18 }, { wch: 24 }, { wch: 40 }, { wch: 14 }, { wch: 14 }, { wch: 22 }, { wch: 18 }, { wch: 14 }, { wch: 16 }
  ];
  XLSX.utils.book_append_sheet(wb, wsSec, 'IP & Security Audit');

  // Sheet 6: Filtered Raw Logs
  const rawExportRows = (filteredRows || []).map((r, idx) => ({
    'Sr. No.': idx + 1,
    'Branch': r.district,
    'Branch Code': r.branchCode,
    'Field Executive': r.fieldExecutive,
    'Date': r.displayDate || r.date,
    'Time': r.time,
    'Activity Type': r.activityType,
    'IP Address': r.ipAddress,
    'OS': r.os,
    'Device': r.deviceType,
    'Browser': r.browser,
    'Legacy Browser?': r.isLegacyBrowser ? 'Yes' : 'No',
    'After Hours?': r.isAfterHours ? 'Yes' : 'No',
    'User Agent': r.userAgent
  }));
  if (rawExportRows.length > 0) {
    const wsRaw = XLSX.utils.json_to_sheet(rawExportRows);
    wsRaw['!cols'] = [
      { wch: 8 }, { wch: 18 }, { wch: 12 }, { wch: 32 }, { wch: 13 }, { wch: 11 },
      { wch: 14 }, { wch: 17 }, { wch: 12 }, { wch: 10 }, { wch: 16 }, { wch: 15 }, { wch: 13 }, { wch: 50 }
    ];
    XLSX.utils.book_append_sheet(wb, wsRaw, 'Raw Activity Logs');
  }

  const fileSlug = sanitizeFilename(reportTitle);
  const dateTag = summary.endDate || new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `GSCSCL_${fileSlug}_${dateTag}.xlsx`);
};

/**
 * Generates an official, presentation-ready PDF report for Government of Gujarat Officers.
 * @param {object} analysis Output from analyzeLoginActivity
 * @param {string} reportTitle Custom or default title
 * @param {object} options { mode: 'executive' | 'matrix' | 'security', orientation: 'portrait' | 'landscape', filterNote?: string }
 */
export const exportLoginActivityPDF = (analysis, reportTitle = 'District Login Activity & Portal Compliance Report', options = {}) => {
  if (!analysis || analysis.isEmpty) return;

  const {
    mode = 'executive',
    orientation = mode === 'matrix' ? 'landscape' : 'landscape',
    filterNote = ''
  } = options;

  const { summary, districtStats, attendanceMatrix, sharedIps, afterHoursEvents, insights } = analysis;
  const doc = new jsPDF(orientation === 'portrait' ? 'p' : 'l', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 10;
  const usableWidth = pageWidth - marginX * 2;

  const companyTitleStr = localStorage.getItem('companyTitle');
  const finalCompanyTitle = companyTitleStr === null ? 'FarEye Technologies Pvt. Ltd.' : companyTitleStr;
  const defaultWatermark = companyTitleStr === null ? 'FarEye' : (companyTitleStr ? companyTitleStr.split(' ')[0] : '');

  // 1. Company Header (Matches All Reports)
  if (finalCompanyTitle.trim() !== '') {
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(20);
    doc.setFont('helvetica', 'bold');
    doc.text(finalCompanyTitle, pageWidth / 2, 16, { align: 'center' });
  }

  // 2. Report Title inside Grey Pill Box
  const modeLabel = mode === 'matrix'
    ? 'District x Date Daily Login Attendance Matrix'
    : mode === 'security'
      ? 'IT Security, Shared IP & Odd-Hours Audit Report'
      : 'District Login Activity & Portal Compliance Report';
  const titleToUse = reportTitle && reportTitle.trim() ? reportTitle.trim() : modeLabel;
  const titleY = finalCompanyTitle.trim() !== '' ? 19 : 11;

  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  const titleWidth = doc.getTextWidth(titleToUse);
  const padding = 10;
  const boxHeight = 8;
  const boxX = (pageWidth - (titleWidth + padding)) / 2;

  doc.setFillColor(240, 240, 240);
  doc.rect(boxX, titleY, titleWidth + padding, boxHeight, 'F');
  doc.setTextColor(0, 0, 0);
  doc.text(titleToUse, pageWidth / 2, titleY + 5.7, { align: 'center' });

  // 3. Period & Separator Line
  const metaY = titleY + 11.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  const periodStr = `Reporting Period: ${summary.displayStartDate} to ${summary.displayEndDate} (${summary.totalPeriodDays} Days)   |   Generated: ${new Date().toLocaleDateString('en-GB')} ${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}${filterNote ? `   |   Filters: ${filterNote}` : ''}`;
  doc.text(periodStr, pageWidth / 2, metaY, { align: 'center' });

  doc.setLineWidth(0.5);
  doc.setDrawColor(200, 200, 200);
  doc.line(marginX, metaY + 2.5, pageWidth - marginX, metaY + 2.5);

  let cursorY = metaY + 6;

  // KPI Summary Strip (6 clean cards)
  const kpis = [
    { label: 'TOTAL LOGINS', value: summary.totalLogins.toLocaleString(), sub: `${summary.avgDailyLogins}/day avg`, accent: [37, 99, 235] },
    { label: 'ACTIVE DISTRICTS', value: String(summary.activeDistricts), sub: `${summary.avgCompliancePct}% avg attendance`, accent: [16, 185, 129] },
    { label: 'REGULAR (>=75%)', value: String(summary.regularDistricts), sub: 'Consistent districts', accent: [5, 150, 105] },
    { label: 'IRREGULAR (<45%)', value: String(summary.irregularDistricts), sub: 'Follow-up needed', accent: [220, 38, 38] },
    { label: 'AVG SESSION', value: `${summary.avgSessionMins}m`, sub: `${summary.logoutRatioPct}% logout rate`, accent: [245, 158, 11] },
    { label: 'AUDIT SIGNALS', value: `${summary.sharedIpsCount} IPs`, sub: `${summary.afterHoursLogins} odd-hr logins`, accent: [124, 58, 237] }
  ];

  const cardGap = 3;
  const cardW = (usableWidth - cardGap * (kpis.length - 1)) / kpis.length;
  const cardH = 16;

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
    doc.text(k.label, cx + 3, cursorY + 4.5);

    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(k.value, cx + 3, cursorY + 10.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(71, 85, 105);
    doc.text(k.sub, cx + 3, cursorY + 14.3);
  });

  cursorY += cardH + 5;

  if (mode === 'executive') {
    // Key Executive Insights Box
    doc.setFillColor(255, 247, 237);
    doc.setDrawColor(253, 186, 116);
    const insightLines = [];
    insights.forEach((ins, idx) => {
      const wrapped = doc.splitTextToSize(`${idx + 1}. ${ins.title}: ${ins.text}`, usableWidth - 8);
      insightLines.push(...wrapped);
    });
    const boxH = insightLines.length * 3.8 + 8;
    doc.roundedRect(marginX, cursorY, usableWidth, boxH, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(154, 52, 18);
    doc.text('EXECUTIVE BRIEFING & KEY OBSERVATIONS', marginX + 4, cursorY + 5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(51, 65, 85);
    doc.text(insightLines, marginX + 4, cursorY + 9.5);
    cursorY += boxH + 5;

    // District Compliance Table
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text('District-Wise Login Compliance & Operational Discipline Summary', marginX, cursorY);
    cursorY += 2.5;

    const body = districtStats.map((d, idx) => [
      idx + 1,
      d.branchCode,
      d.district,
      d.primaryUser,
      `${d.activeDays} / ${d.totalPeriodDays}`,
      `${d.compliancePct}%`,
      d.complianceTier,
      d.loginCount,
      d.logoutCount,
      d.avgFirstLoginTime,
      d.avgSessionMins !== null ? `${d.avgSessionMins}m` : '-',
      d.uniqueIpsCount,
      d.afterHoursLogins,
      d.primaryOs,
      d.lastLoginDisplayDate
    ]);

    autoTable(doc, {
      startY: cursorY,
      margin: { left: marginX, right: marginX },
      head: [[
        'Sr.', 'Code', 'District / Branch', 'Field Executive', 'Active Days',
        'Attend. %', 'Status', 'Logins', 'Logouts', 'Avg 1st Login',
        'Avg Sess.', 'IPs', 'Odd Hrs', 'Primary OS', 'Last Login'
      ]],
      body,
      theme: 'grid',
      styles: { fontSize: 7, cellPadding: 1.8, textColor: [15, 23, 42], lineColor: [226, 232, 240] },
      headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center', fontSize: 7 },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        0: { halign: 'center', cellWidth: 8 },
        1: { halign: 'center', cellWidth: 10 },
        2: { fontStyle: 'bold', cellWidth: 28 },
        3: { cellWidth: 42 },
        4: { halign: 'center', cellWidth: 18 },
        5: { halign: 'right', fontStyle: 'bold', cellWidth: 15 },
        6: { halign: 'center', fontStyle: 'bold', cellWidth: 17 },
        7: { halign: 'right', cellWidth: 13 },
        8: { halign: 'right', cellWidth: 13 },
        9: { halign: 'center', cellWidth: 18 },
        10: { halign: 'center', cellWidth: 15 },
        11: { halign: 'center', cellWidth: 10 },
        12: { halign: 'center', cellWidth: 13 },
        13: { halign: 'center', cellWidth: 16 },
        14: { halign: 'center', cellWidth: 20 }
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 6) {
          const val = String(data.cell.raw || '');
          if (val === 'Regular') {
            data.cell.styles.fillColor = [220, 252, 231];
            data.cell.styles.textColor = [22, 101, 52];
          } else if (val === 'Moderate') {
            data.cell.styles.fillColor = [254, 243, 199];
            data.cell.styles.textColor = [146, 64, 14];
          } else {
            data.cell.styles.fillColor = [254, 226, 226];
            data.cell.styles.textColor = [153, 27, 27];
          }
        }
      }
    });
  } else if (mode === 'matrix') {
    // Chunk dates into pages of max 22 date columns so every column is crisp & readable
    const allDates = attendanceMatrix.dates;
    const chunkSize = orientation === 'portrait' ? 12 : 22;
    const chunks = [];
    for (let i = 0; i < allDates.length; i += chunkSize) {
      chunks.push(allDates.slice(i, i + chunkSize));
    }
    if (chunks.length === 0) chunks.push([]);

    chunks.forEach((dateChunk, chunkIdx) => {
      if (chunkIdx > 0) {
        doc.addPage();
        cursorY = 14;
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(15, 23, 42);
      const rangeTitle = dateChunk.length > 0
        ? `Daily Login Attendance Matrix — Part ${chunkIdx + 1}/${chunks.length} (${dateChunk[0].displayDate} to ${dateChunk[dateChunk.length - 1].displayDate})`
        : 'Daily Login Attendance Matrix';
      doc.text(rangeTitle, marginX, cursorY);

      const headRow = [
        'Sr.', 'District', 'Act/Tot', '%',
        ...dateChunk.map(d => `${d.dayNum}/${d.monthNum}`)
      ];

      const bodyRows = attendanceMatrix.rows.map((r, idx) => [
        idx + 1,
        r.district,
        `${r.activeDays}/${r.totalPeriodDays}`,
        `${r.compliancePct}%`,
        ...dateChunk.map(d => r.cells[d.date] || 0)
      ]);

      autoTable(doc, {
        startY: cursorY + 3,
        margin: { left: marginX, right: marginX },
        head: [headRow],
        body: bodyRows,
        theme: 'grid',
        styles: { fontSize: 6.5, cellPadding: 1.4, halign: 'center', lineColor: [226, 232, 240] },
        headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 6.3 },
        columnStyles: {
          0: { cellWidth: 7 },
          1: { halign: 'left', fontStyle: 'bold', cellWidth: 28 },
          2: { cellWidth: 13 },
          3: { cellWidth: 12, fontStyle: 'bold' }
        },
        didParseCell: (data) => {
          if (data.section === 'body' && data.column.index >= 4) {
            const count = Number(data.cell.raw || 0);
            if (count === 0) {
              data.cell.styles.fillColor = [254, 242, 242];
              data.cell.styles.textColor = [185, 28, 28];
            } else if (count >= 5) {
              data.cell.styles.fillColor = [209, 250, 229];
              data.cell.styles.textColor = [6, 95, 70];
              data.cell.styles.fontStyle = 'bold';
            } else {
              data.cell.styles.fillColor = [239, 246, 255];
              data.cell.styles.textColor = [30, 64, 175];
            }
          }
        }
      });
    });
  } else if (mode === 'security') {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text('1. Multi-District Shared IP Addresses (IPs Used Across 2+ Districts)', marginX, cursorY);

    autoTable(doc, {
      startY: cursorY + 3,
      margin: { left: marginX, right: marginX },
      head: [['Sr.', 'IP Address', 'Districts', 'District Names', 'Total Events', 'Logins', 'Logouts', 'Date Span']],
      body: sharedIps.length > 0
        ? sharedIps.slice(0, 60).map((ip, idx) => [
            idx + 1,
            ip.ipAddress,
            ip.districtCount,
            ip.districts.join(', '),
            ip.totalEvents,
            ip.loginCount,
            ip.logoutCount,
            `${ip.firstSeen} to ${ip.lastSeen}`
          ])
        : [['-', 'No shared multi-district IPs found', '-', '-', '-', '-', '-', '-']],
      theme: 'grid',
      styles: { fontSize: 7, cellPadding: 1.8 },
      headStyles: { fillColor: [124, 58, 237], textColor: [255, 255, 255], fontStyle: 'bold' },
      columnStyles: {
        0: { halign: 'center', cellWidth: 9 },
        1: { fontStyle: 'bold', cellWidth: 30 },
        2: { halign: 'center', cellWidth: 16 },
        3: { cellWidth: 95 },
        4: { halign: 'right', cellWidth: 18 },
        5: { halign: 'right', cellWidth: 14 },
        6: { halign: 'right', cellWidth: 14 }
      }
    });

    const nextY = (doc.lastAutoTable?.finalY || cursorY + 20) + 7;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('2. After-Hours (<09:00 or >=20:00) & Sunday Login Activity (Latest 80 Events)', marginX, nextY);

    autoTable(doc, {
      startY: nextY + 3,
      margin: { left: marginX, right: marginX },
      head: [['Sr.', 'District', 'Field Executive', 'Date', 'Time', 'Type', 'Audit Flag', 'IP Address', 'OS / Browser']],
      body: afterHoursEvents.length > 0
        ? afterHoursEvents.slice(0, 80).map((ev, idx) => [
            idx + 1,
            ev.district,
            ev.fieldExecutive,
            ev.displayDate,
            ev.time,
            ev.activityType,
            ev.reason,
            ev.ipAddress,
            `${ev.os} / ${ev.browser}`
          ])
        : [['-', 'No after-hours or Sunday activity found', '-', '-', '-', '-', '-', '-', '-']],
      theme: 'grid',
      styles: { fontSize: 6.8, cellPadding: 1.6 },
      headStyles: { fillColor: [180, 83, 9], textColor: [255, 255, 255], fontStyle: 'bold' }
    });
  }

  // Watermark & Clean Page Number Footer on all pages (Matches All Reports)
  const totalPages = doc.internal.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);

    if (defaultWatermark.trim() !== '') {
      doc.setGState(new doc.GState({ opacity: 0.15 }));
      doc.setFontSize(80);
      doc.setTextColor(150, 150, 150);
      doc.setFont('helvetica', 'bold');
      const textWidth = doc.getTextWidth(defaultWatermark);
      doc.text(defaultWatermark, (pageWidth - textWidth) / 2, pageHeight / 2);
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

  const fileSlug = sanitizeFilename(reportTitle);
  const modeSuffix = mode === 'executive' ? 'Executive_Brief' : (mode === 'matrix' ? 'Attendance_Matrix' : 'Security_Audit');
  doc.save(`GSCSCL_${fileSlug}_${modeSuffix}_${summary.endDate || 'Report'}.pdf`);
};

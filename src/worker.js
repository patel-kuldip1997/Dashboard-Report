import * as XLSX from 'xlsx';
import { processFirstMileVehicleRegisteredData } from './utils/firstMileVehicleProcessor.js';

const calculatePendingDays = (dateString) => {
  if (!dateString || dateString === 'PENDING') return '';
  
  let targetDate = new Date(dateString);
  if (isNaN(targetDate.getTime())) return '';

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  targetDate.setHours(0, 0, 0, 0);

  const diffTime = today.getTime() - targetDate.getTime();
  const diffDays = Math.max(0, Math.round(diffTime / (1000 * 60 * 60 * 24)));
  return diffDays + ' days';
};

const formatExcelTime = (timeVal) => {
  if (timeVal === undefined || timeVal === null || timeVal === 'NaT') return '';
  if (typeof timeVal === 'number') {
    const parsed = XLSX.SSF.parse_date_code(timeVal);
    return String(parsed.H).padStart(2, '0') + ':' + String(parsed.M).padStart(2, '0');
  }
  return String(timeVal).trim().substring(0, 5);
};

const formatExcelDate = (dateVal) => {
  if (!dateVal || dateVal === 'NaT') return '';
  if (typeof dateVal === 'number') {
    const parsed = XLSX.SSF.parse_date_code(dateVal);
    return parsed.y + '-' + String(parsed.m).padStart(2, '0') + '-' + String(parsed.d).padStart(2, '0');
  }
  return String(dateVal).split(' ')[0];
};

const cleanImageUrl = (raw) => {
  if (!raw || typeof raw !== 'string') return '';
  let str = raw.trim();
  const match = str.match(/HYPERLINK\s*\(\s*["']([^"']+)["']/i);
  if (match) str = match[1].trim();
  str = str.replace(/^["']|["']$/g, '').trim();
  const lower = str.toLowerCase();
  if (!str || lower === 'n/a' || lower === 'na' || lower === 'null' || lower === 'undefined' || lower === '-' || lower === '#n/a' || lower === 'none') {
    return '';
  }
  if (str.startsWith('data:image') || str.startsWith('blob:')) {
    return str;
  }
  const urlMatch = str.match(/https?:\/\/[^\s"'<>|,\r\n]+/i);
  if (urlMatch) {
    return urlMatch[0].trim();
  }
  return '';
};

self.onmessage = async (e) => {
  const { data, trackingData, activeReport, etaApiKey, etaVehicleType, weighbridgeVendors, customAttributes, epodPhotoMode } = e.data;

  if (activeReport === 'first-mile-vehicle-registered') {
    try {
      const result = processFirstMileVehicleRegisteredData({
        vehicleMasterData: e.data.vehicleMasterData,
        transporterMasterData: e.data.transporterMasterData,
        ro4Data: e.data.ro4Data,
        onProgress: (percent, message) => self.postMessage({ type: 'progress', percent, message })
      });
      self.postMessage({ type: 'success', data: result.records, filters: result.filters });
    } catch (err) {
      console.error('FM Vehicle Registered Worker Error:', err);
      self.postMessage({ type: 'error', message: err.message || 'Failed to process First Mile Vehicle Registered files' });
    }
    return;
  }
  
  // Helper to get dynamically resolved aliases for an attribute
  const getAliases = (attributeName) => {
     if (customAttributes && customAttributes[activeReport] && customAttributes[activeReport][attributeName]) {
         return customAttributes[activeReport][attributeName];
     }
     // Fallback for internal lookups if not found in customAttributes
     return [attributeName];
  };
  
  try {
    self.postMessage({ type: 'progress', percent: 20, message: 'Reading Excel File (This may take a minute for large files)...' });
    const wb = XLSX.read(data, { 
      type: 'array', 
      dense: true, 
      cellFormula: false, 
      cellHTML: false, 
      cellText: false 
    });
    
    self.postMessage({ type: 'progress', percent: 40, message: 'Extracting Data...' });
    
    let allJsonDataRaw = [];
    let firstHeadersRaw = [];
    let totalRowsCount = 0;

    // Intelligent sheet and header detection based on activeReport attributes
    let targetAliases = [];
    if (customAttributes && customAttributes[activeReport]) {
        Object.keys(customAttributes[activeReport]).forEach(attr => {
            const aliases = getAliases(attr);
            aliases.forEach(a => targetAliases.push(String(a || '').toLowerCase().replace(/[\s_]+/g, '')));
        });
    }

    let bestSheetName = null;
    let bestHeaderRowIndex = -1;
    let bestHeaders = [];
    let bestScore = -1;
    let bestColCount = 0;

    for (const wsname of wb.SheetNames) {
        const cleanWs = String(wsname || '').trim().toLowerCase();
        if (cleanWs.includes('pivot') || cleanWs.includes('summary')) continue;
        const ws = wb.Sheets[wsname];
        if (!ws) continue;
        let allRows;
        if (ws && ws['!ref']) {
            const decRange = XLSX.utils.decode_range(ws['!ref']);
            allRows = XLSX.utils.sheet_to_json(ws, { 
                header: 1, 
                range: { s: { r: decRange.s.r, c: decRange.s.c }, e: { r: Math.min(decRange.e.r, decRange.s.r + 50), c: decRange.e.c } } 
            });
        } else {
            allRows = XLSX.utils.sheet_to_json(ws, { header: 1 });
        }
        if (!allRows || allRows.length === 0) continue;

        const maxScan = Math.min(allRows.length, 50);
        for (let r = 0; r < maxScan; r++) {
            const rowData = allRows[r] || [];
            const validCells = rowData.filter(cell => cell !== undefined && cell !== null && String(cell).trim().length > 0);
            if (validCells.length < 2) continue;

            const cleanCells = rowData.map(c => String(c || '').toLowerCase().replace(/[\s_]+/g, ''));
            let matchCount = 0;
            targetAliases.forEach(alias => {
                if (alias && cleanCells.includes(alias)) matchCount++;
            });

            const genericKeywords = ['district', 'godown', 'reference', 'status', 'challan', 'trip', 'vehicle', 'date', 'month', 'imei', 'qty', 'weight', 'route', 'destination', 'location'];
            let genericCount = 0;
            genericKeywords.forEach(kw => {
                if (cleanCells.some(c => c.includes(kw))) genericCount++;
            });

            const score = matchCount * 10 + genericCount + (validCells.length > 15 ? 30 : 0);
            if (score > bestScore || (score === bestScore && validCells.length > bestColCount)) {
                bestScore = score;
                bestColCount = validCells.length;
                bestSheetName = wsname;
                bestHeaderRowIndex = (ws['!ref'] ? XLSX.utils.decode_range(ws['!ref']).s.r : 0) + r;
                bestHeaders = rowData;
            }
        }
    }

    if (bestSheetName && bestScore > 0 && bestHeaderRowIndex !== -1) {
        firstHeadersRaw = bestHeaders;
        const ws = wb.Sheets[bestSheetName];
        const jsonDataRaw = XLSX.utils.sheet_to_json(ws, { range: bestHeaderRowIndex });
        allJsonDataRaw = allJsonDataRaw.concat(jsonDataRaw);
        totalRowsCount += jsonDataRaw.length;

        // Check if subsequent sheets share identical headers and concatenate data
        const cleanBestHeaders = bestHeaders.map(h => String(h || '').trim().toLowerCase());
        wb.SheetNames.forEach(wsname => {
            if (wsname === bestSheetName) return;
            const wsOther = wb.Sheets[wsname];
            if (!wsOther) return;
            const otherRows = XLSX.utils.sheet_to_json(wsOther, { header: 1 });
            if (!otherRows || otherRows.length <= bestHeaderRowIndex) return;
            const otherHeaders = (otherRows[bestHeaderRowIndex] || []).map(h => String(h || '').trim().toLowerCase());
            let matchesOther = 0;
            cleanBestHeaders.forEach((bh, i) => {
                if (bh && otherHeaders[i] === bh) matchesOther++;
            });
            if (matchesOther >= Math.min(3, cleanBestHeaders.filter(Boolean).length)) {
                const otherJson = XLSX.utils.sheet_to_json(wsOther, { range: bestHeaderRowIndex });
                allJsonDataRaw = allJsonDataRaw.concat(otherJson);
                totalRowsCount += otherJson.length;
            }
        });
    } else {
        // Fallback for legacy files
        const firstWs = wb.Sheets[wb.SheetNames[0]];
        if (firstWs) {
            const allRows = XLSX.utils.sheet_to_json(firstWs, { header: 1 });
            let headerRowIndex = 0;
            for (let i = 0; i < allRows.length; i++) {
                const rowData = allRows[i] || [];
                const valid = rowData.filter(cell => cell !== undefined && cell !== null && String(cell).trim().length > 0);
                if (valid.length >= 2) {
                    firstHeadersRaw = rowData;
                    headerRowIndex = i;
                    break;
                }
            }
            allJsonDataRaw = XLSX.utils.sheet_to_json(firstWs, { range: headerRowIndex });
            totalRowsCount = allJsonDataRaw.length;
        }
    }

    if (false) wb.SheetNames.forEach((wsname, idx) => {
        const ws = wb.Sheets[wsname];
        let allRows;
        if (ws && ws['!ref']) {
            const decRange = XLSX.utils.decode_range(ws['!ref']);
            allRows = XLSX.utils.sheet_to_json(ws, { 
                header: 1, 
                range: { s: { r: decRange.s.r, c: decRange.s.c }, e: { r: Math.min(decRange.e.r, decRange.s.r + 50), c: decRange.e.c } } 
            });
        } else {
            allRows = XLSX.utils.sheet_to_json(ws, { header: 1 });
        }
        if (allRows.length === 0) return;
        
        let headersRaw = [];
        let headerRowIndex = 0;
        for (let i = 0; i < allRows.length; i++) {
            const rowData = allRows[i] || [];
            // Check if row has at least 2 valid string headers
            const validHeaders = rowData.filter(cell => cell && String(cell).trim().length > 0);
            if (validHeaders.length >= 2) {
                headersRaw = rowData;
                headerRowIndex = i;
                break; // Stop at the very first header row!
            }
        }
        
        if (idx === 0) {
            firstHeadersRaw = headersRaw;
            const jsonDataRaw = XLSX.utils.sheet_to_json(ws, { range: headerRowIndex });
            allJsonDataRaw = allJsonDataRaw.concat(jsonDataRaw);
        } else {
            let isSameHeader = true;
            for(let i=0; i<Math.max(headersRaw.length, firstHeadersRaw.length); i++) {
                if (String(headersRaw[i] || '').trim().toLowerCase() !== String(firstHeadersRaw[i] || '').trim().toLowerCase()) {
                    isSameHeader = false;
                    break;
                }
            }
            
            let jsonDataRaw;
            if (isSameHeader) {
                jsonDataRaw = XLSX.utils.sheet_to_json(ws, { range: headerRowIndex });
            } else {
                // Subsequent sheet does not repeat the header, it's just raw data
                jsonDataRaw = XLSX.utils.sheet_to_json(ws, { header: firstHeadersRaw, range: 0 });
            }
            allJsonDataRaw = allJsonDataRaw.concat(jsonDataRaw);
        }
        
        totalRowsCount += allRows.length;
    });

    const headers = firstHeadersRaw.map(h => String(h).trim().toLowerCase());
    let isValid = true;
    let expectedColumns = '';

    // Dynamic Validation Check based on customAttributes
    if (customAttributes && customAttributes[activeReport]) {
        const requiredAttributes = Object.keys(customAttributes[activeReport]);
        // Special case loose validation for some reports
        if (activeReport === 'first-mile-epod') {
            const hasStatus = getAliases('EPOD status').some(alias => headers.includes(alias.toLowerCase()));
            const hasRef = getAliases('Reference Number').some(alias => headers.includes(alias.toLowerCase()));
            const hasTrack = headers.includes('tracking');
            if (!hasStatus && !hasRef && !hasTrack) {
                isValid = false;
                expectedColumns = requiredAttributes.join(', ');
            }
        } else if (false) { /*
        if (activeReport === 'first-mile-epod') {
         const refNoStr = fmRefKey && row[fmRefKey] !== undefined ? String(row[fmRefKey]).trim() : '';
         if (refNoStr.toLowerCase().includes('_cancel') || rowContainsCancel(row)) return;
         
         const tpDateRaw = fmTpDateKey ? row[fmTpDateKey] : undefined;
         if (tpDateRaw === undefined || tpDateRaw === null || String(tpDateRaw).trim() === '') return;
         
         const dtStr = formatExcelDate(tpDateRaw);
         if (dtStr) uniqueTpDates.add(dtStr);

         const district = (fmDistrictKey && row[fmDistrictKey] !== undefined ? String(row[fmDistrictKey]).trim() : '') || 'Unknown';
         if (district) uniqueDistricts.add(district);

         const epodDateRaw = fmEpodDateKey ? row[fmEpodDateKey] : undefined;
         const epodStatusVal = fmEpodStatusKey && row[fmEpodStatusKey] !== undefined ? String(row[fmEpodStatusKey]).toUpperCase().trim() : '';
         const isCompleted = (epodDateRaw !== undefined && epodDateRaw !== null && String(epodDateRaw).trim() !== '') || epodStatusVal === 'COMPLETED' || epodStatusVal === 'DELIVERED';

         const destLoc = fmDestLocKey && row[fmDestLocKey] !== undefined ? String(row[fmDestLocKey]).trim() : '';
         const transporter = fmTransporterKey && row[fmTransporterKey] !== undefined ? String(row[fmTransporterKey]).trim() : '';

         processed.push({ ...row, ...extractDynamicColumns(row),
           district: district,
           destLoc: destLoc,
           transporter: transporter,
           transporterName: transporter,
           tpDate: dtStr,
           status: isCompleted ? 'Completed' : 'Pending',
           epodComplete: isCompleted ? 1 : 0,
           epodPending: isCompleted ? 0 : 1,
           trips: isCompleted ? 0 : 1,
           totalTps: 1,
           _ref: refNoStr
         });
         return;
      }

      if (false && activeReport === 'first-mile-epod') {
            const hasStatus = getAliases('EPOD status').some(alias => headers.includes(alias.toLowerCase()));
            const hasRef = getAliases('Reference Number').some(alias => headers.includes(alias.toLowerCase()));
            const hasTrack = headers.includes('tracking');
            if (!hasStatus && !hasRef && !hasTrack) {
                isValid = false;
                expectedColumns = requiredAttributes.join(', ');
            }
        */ } else if (activeReport === 'lm-alerts') {
            const cleanH = s => String(s || '').toLowerCase().replace(/[\s_]+/g, '');
            const hasAlertCol = headers.some(h => ['lmalerteventid', 'lmalerttype', 'lmsubscriptionid', 'alerteventid', 'alerttype'].includes(cleanH(h)));
            if (!hasAlertCol) {
                isValid = false;
                expectedColumns = 'Reference Number, LM Alert Event Id, LM Alert Type, LM Subscription ID, Created At';
            }
        } else if (activeReport === 'login-activity') {
            const cleanH = s => String(s || '').toLowerCase().replace(/[\s_]+/g, '');
            const hasBranchOrUser = headers.some(h => ['branch', 'district', 'branchname', 'fieldexecutive', 'user', 'username', 'operator'].includes(cleanH(h)));
            const hasDateOrActivity = headers.some(h => ['date', 'logindate', 'activitydate', 'activitytype', 'activity', 'action'].includes(cleanH(h)));
            if (!hasBranchOrUser || !hasDateOrActivity) {
                isValid = false;
                expectedColumns = 'Branch, Branch Code, Field Executive, Date, Time, IP Address, Activity Type, User Agent';
            }
        } else if (activeReport === 'last-mile-insight') {
         const cleanH = s => String(s || '').toLowerCase().replace(/[\s_]+/g, '');
         const hasRef = headers.some(h => ['referencenumber', 'deliverychallannumber', 'dcno', 'referenceno'].includes(cleanH(h)));
         const hasDistOrGodown = headers.some(h => ['district', 'gscsclgodown', 'godown', 'fpsname', 'fpsid'].includes(cleanH(h)));
         if (!hasRef || !hasDistOrGodown) {
           isValid = false;
           expectedColumns = 'Reference Number, District, GSCSCL Godown, FPS Name, LR Number, EPOD Status';
         }
       } else if (activeReport === 'lifting-against-allotment') {
         const cleanH = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
         const hasRoOrRef = headers.some(h => ['roid', 'ronumber', 'referencenumber', 'referenceno', 'tpnumber'].includes(cleanH(h)));
         const hasAllotOrDist = headers.some(h => ['district', 'commodity', 'tpdate', 'totalroquantitymt', 'finalquantityallocated'].includes(cleanH(h)));
         if (!hasRoOrRef || !hasAllotOrDist) {
           isValid = false;
           expectedColumns = 'Reference Number, RO ID, TP date, District, Commodity, Total RO Quantity(MT), Final Quantity Allocated, ro_month';
         }
       } else if (activeReport === 'epod-photo-analysis' || activeReport === 'image-gallery') {
            // Very lenient validation for EPOD photo analysis & Image Gallery
            isValid = true;
        } else {
            // Strict check: At least ONE standard attribute must have a matching header
            let matchCount = 0;
            for (const attr of requiredAttributes) {
                const aliases = getAliases(attr);
                const cleanH = s => String(s || '').toLowerCase().replace(/[\s_]+/g, '');
                if (aliases.some(alias => headers.some(h => cleanH(h) === cleanH(alias)))) {
                    matchCount++;
                }
            }
            if (matchCount === 0) {
                isValid = false;
                expectedColumns = requiredAttributes.join(', ') + ". Found headers: " + headers.slice(0, 10).join(', ');
            }
        }
    } else {
       // Fallback to original validation if customAttributes are somehow missing
       if (activeReport === 'first-mile-epod') {
         if (!headers.includes('epod status') && !headers.includes('reference no') && !headers.includes('reference number') && !headers.includes('tracking')) {
           isValid = false;
           expectedColumns = 'Reference No, EPOD status, TP date';
         }
       } else if (false) { /*
       if (activeReport === 'first-mile-epod') {
         const refNoStr = fmRefKey && row[fmRefKey] !== undefined ? String(row[fmRefKey]).trim() : '';
         if (refNoStr.toLowerCase().includes('_cancel') || rowContainsCancel(row)) return;
         
         const tpDateRaw = fmTpDateKey ? row[fmTpDateKey] : undefined;
         if (tpDateRaw === undefined || tpDateRaw === null || String(tpDateRaw).trim() === '') return;
         
         const dtStr = formatExcelDate(tpDateRaw);
         if (dtStr) uniqueTpDates.add(dtStr);

         const district = (fmDistrictKey && row[fmDistrictKey] !== undefined ? String(row[fmDistrictKey]).trim() : '') || 'Unknown';
         if (district) uniqueDistricts.add(district);

         const epodDateRaw = fmEpodDateKey ? row[fmEpodDateKey] : undefined;
         const epodStatusVal = fmEpodStatusKey && row[fmEpodStatusKey] !== undefined ? String(row[fmEpodStatusKey]).toUpperCase().trim() : '';
         const isCompleted = (epodDateRaw !== undefined && epodDateRaw !== null && String(epodDateRaw).trim() !== '') || epodStatusVal === 'COMPLETED' || epodStatusVal === 'DELIVERED';

         const destLoc = fmDestLocKey && row[fmDestLocKey] !== undefined ? String(row[fmDestLocKey]).trim() : '';
         const transporter = fmTransporterKey && row[fmTransporterKey] !== undefined ? String(row[fmTransporterKey]).trim() : '';

         processed.push({ ...row, ...extractDynamicColumns(row),
           district: district,
           destLoc: destLoc,
           transporter: transporter,
           transporterName: transporter,
           tpDate: dtStr,
           status: isCompleted ? 'Completed' : 'Pending',
           epodComplete: isCompleted ? 1 : 0,
           epodPending: isCompleted ? 0 : 1,
           trips: isCompleted ? 0 : 1,
           totalTps: 1,
           _ref: refNoStr
         });
         return;
      }

      if (false && activeReport === 'first-mile-epod') {
         if (!headers.includes('epod status') && !headers.includes('reference no') && !headers.includes('reference number') && !headers.includes('tracking')) {
           isValid = false;
           expectedColumns = 'Reference No, EPOD status, TP date';
         }
       */ } else if (activeReport === 'godown-to-miller') {
         if (!headers.includes('tp district') && !headers.includes('lifting location name')) {
           isValid = false;
           expectedColumns = 'TP District, Lifting Location Name, TP Destination Name';
         }
       } else if (activeReport === 'miller-to-godown') {
         if (!headers.includes('gp source name') && !headers.includes('gp destination name')) {
           isValid = false;
           expectedColumns = 'GP Source Name, GP Destination Name';
         }
       } else if (activeReport === 'lifting-report') {
         if (!headers.includes('reference number') && !headers.includes('district') && !headers.includes('tp creation mode')) {
           isValid = false;
           expectedColumns = 'Reference Number, District, TP Creation Mode, Final Quantity Allocated';
         }
       } else if (activeReport === 'last-mile-epod') {
         if (!headers.includes('dc month') && !headers.includes('dc date') && !headers.includes('dc creation date')) {
           isValid = false;
           expectedColumns = 'DC Month, DC Creation Date';
         }
       } else if (activeReport === 'eta-route') {
         if (!headers.includes('origin_lat') && !headers.includes('origin lat') && !headers.includes('origin_lat_origin_lng') && !headers.includes('origin lat origin lng') && !headers.includes('destination_lat') && !headers.includes('destination lat')) {
           isValid = false;
           expectedColumns = 'Origin_Lat, Origin_Lng, Destination_Lat, Destination_Lng, Actual_Time_Mins';
         }
       } else if (activeReport === 'vehicle-assigned') {
         if (!headers.includes('reference number') && !headers.includes('tp date') && !headers.includes('district')) {
           isValid = false;
           expectedColumns = 'Reference Number, District, TP Date';
         }
       } else if (activeReport === 'last-mile-vehicle-assigned') {
         if (!headers.includes('reference number') && !headers.includes('lr number')) {
           isValid = false;
           expectedColumns = 'Reference Number, LR Number';
         }
       } else if (activeReport === 'multi-trip-analysis') {
         if (!headers.includes('vehicle number') && !headers.includes('vehicle no')) {
           isValid = false;
           expectedColumns = 'Vehicle Number';
         }
       } else if (activeReport === 'weighbridge-report') {
         if (!headers.includes('weighbridge id') && !headers.includes('weighbridge_id')) {
           isValid = false;
           expectedColumns = 'TP date, District, Destination Godown, EPOD status, Weighbridge ID';
         }
       } else if (activeReport === 'penalty-epod') {
         if (!headers.includes('start_trip') && !headers.includes('start trip')) {
           isValid = false;
           expectedColumns = 'Reference Number, Penalty Hours, Start_Trip, end_trip';
         }
       } else if (activeReport === 'lm-alerts') {
         const cleanH = s => String(s || '').toLowerCase().replace(/[\s_]+/g, '');
         const hasAlertCol = headers.some(h => ['lmalerteventid', 'lmalerttype', 'lmsubscriptionid', 'alerteventid', 'alerttype'].includes(cleanH(h)));
         if (!hasAlertCol) {
           isValid = false;
           expectedColumns = 'Reference Number, LM Alert Event Id, LM Alert Type, LM Subscription ID, Created At';
         }
       } else if (activeReport === 'login-activity') {
         const cleanH = s => String(s || '').toLowerCase().replace(/[\s_]+/g, '');
         const hasBranchOrUser = headers.some(h => ['branch', 'district', 'branchname', 'fieldexecutive', 'user', 'username', 'operator'].includes(cleanH(h)));
         const hasDateOrActivity = headers.some(h => ['date', 'logindate', 'activitydate', 'activitytype', 'activity', 'action'].includes(cleanH(h)));
         if (!hasBranchOrUser || !hasDateOrActivity) {
           isValid = false;
           expectedColumns = 'Branch, Branch Code, Field Executive, Date, Time, IP Address, Activity Type, User Agent';
         }
       } else if (activeReport === 'last-mile-insight') {
         const cleanH = s => String(s || '').toLowerCase().replace(/[\s_]+/g, '');
         const hasRef = headers.some(h => ['referencenumber', 'deliverychallannumber', 'dcno', 'referenceno'].includes(cleanH(h)));
         const hasDistOrGodown = headers.some(h => ['district', 'gscsclgodown', 'godown', 'fpsname', 'fpsid'].includes(cleanH(h)));
         if (!hasRef || !hasDistOrGodown) {
           isValid = false;
           expectedColumns = 'Reference Number, District, GSCSCL Godown, FPS Name, LR Number, EPOD Status';
         }
       } else if (activeReport === 'lifting-against-allotment') {
         const cleanH = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
         const hasRoOrRef = headers.some(h => ['roid', 'ronumber', 'referencenumber', 'referenceno', 'tpnumber'].includes(cleanH(h)));
         const hasAllotOrDist = headers.some(h => ['district', 'commodity', 'tpdate', 'totalroquantitymt', 'finalquantityallocated'].includes(cleanH(h)));
         if (!hasRoOrRef || !hasAllotOrDist) {
           isValid = false;
           expectedColumns = 'Reference Number, RO ID, TP date, District, Commodity, Total RO Quantity(MT), Final Quantity Allocated, ro_month';
         }
       } else if (activeReport === 'epod-photo-analysis' || activeReport === 'image-gallery') {
         isValid = true;
       }
    }

    if (!isValid) {
      self.postMessage({ type: 'error', message: 'Data Not Match! Expected cols: ' + expectedColumns });
      return;
    }

    self.postMessage({ type: 'progress', percent: 60, message: 'Processing ' + totalRowsCount + ' rows...' });
    
    const processed = [];
    const uniqueDcMonths = new Set();
    const uniqueDcDates = new Set();
    const uniqueEpodStatuses = new Set();
    const uniqueImeiStatuses = new Set();
    const uniqueTpDates = new Set();
    const uniqueDistricts = new Set();
    const uniqueLrNumbers = new Set();
    const uniqueWbIds = new Set();

    // Use the combined data from all sheets
    const jsonDataRaw = allJsonDataRaw;
    const cleanStr = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const rowContainsCancel = (row) => {
      if (!row || typeof row !== 'object') return false;
      for (const k in row) {
        const v = row[k];
        if (v !== undefined && v !== null && String(v).toLowerCase().includes('_cancel')) {
          return true;
        }
      }
      return false;
    };

    // High performance column resolver cache (Pre-computed for 1000x speedup across all reports)
    const sampleRow = jsonDataRaw[0] || {};
    const actualRowKeys = Object.keys(sampleRow);
    const cleanKeyMap = new Map();
    actualRowKeys.forEach(k => cleanKeyMap.set(cleanStr(k), k));
    (firstHeadersRaw || []).forEach(h => {
      if (h !== undefined && h !== null && String(h).trim() !== '') cleanKeyMap.set(cleanStr(h), String(h));
    });

    const keyResolutionCache = new Map();
    const resolveKey = (standardAttribute, ...fallbackAliases) => {
      const cacheKey = standardAttribute + '|||' + (fallbackAliases ? fallbackAliases.join('|||') : '');
      if (keyResolutionCache.has(cacheKey)) return keyResolutionCache.get(cacheKey);

      let aliases = [standardAttribute];
      if (customAttributes && customAttributes[activeReport] && customAttributes[activeReport][standardAttribute]) {
        aliases = customAttributes[activeReport][standardAttribute];
      }
      if (fallbackAliases && fallbackAliases.length > 0) {
        aliases = [...aliases, ...fallbackAliases];
      }

      for (let i = 0; i < aliases.length; i++) {
        const c = cleanStr(aliases[i]);
        if (cleanKeyMap.has(c)) {
          const found = cleanKeyMap.get(c);
          keyResolutionCache.set(cacheKey, found);
          return found;
        }
      }

      for (let i = 0; i < aliases.length; i++) {
        const c = cleanStr(aliases[i]);
        if (!c) continue;
        for (const [cleanK, actualK] of cleanKeyMap.entries()) {
          if (cleanK.includes(c) || c.includes(cleanK)) {
            keyResolutionCache.set(cacheKey, actualK);
            return actualK;
          }
        }
      }

      keyResolutionCache.set(cacheKey, null);
      return null;
    };
    
    // Helper to get value case-insensitively and trim keys
    // Helper to get value using custom resolved aliases
    const getVal = (row, standardAttribute, ...fallbackAliases) => {
        const fastKey = resolveKey(standardAttribute, ...fallbackAliases);
        return (fastKey && row[fastKey] !== undefined) ? row[fastKey] : undefined;
        let aliases = [standardAttribute];
        if (customAttributes && customAttributes[activeReport] && customAttributes[activeReport][standardAttribute]) {
           aliases = customAttributes[activeReport][standardAttribute];
        }

        if (fallbackAliases && fallbackAliases.length > 0) {
           aliases.push(...fallbackAliases);
        }

        const cleanStr = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
        const lowerKeys = aliases.map(cleanStr);
        
        for (const k in row) {
            if (lowerKeys.includes(cleanStr(k))) {
                return row[k];
            }
        }
        return undefined;
    };
    const dynamicAttrs = (customAttributes && customAttributes[activeReport]) ? Object.keys(customAttributes[activeReport]) : [];
    const dynamicKeyMap = {};
    dynamicAttrs.forEach(attr => { dynamicKeyMap[attr] = resolveKey(attr); });
    const extractDynamicColumns = (row) => {
        if (dynamicAttrs.length === 0) return {};
        const dynamicProps = {};
        for (let i = 0; i < dynamicAttrs.length; i++) {
            const attr = dynamicAttrs[i];
            const k = dynamicKeyMap[attr];
            dynamicProps[attr] = (k && row[k] !== undefined) ? row[k] : '';
        }
        return dynamicProps;
    };
    const _legacyExtractDynamic = (row) => {
        const dynamicProps = {};
        if (customAttributes && customAttributes[activeReport]) {
            Object.keys(customAttributes[activeReport]).forEach(attr => {
                dynamicProps[attr] = getVal(row, attr) || '';
            });
        }
        return dynamicProps;
    };
    
    const jsonData = jsonDataRaw;
    
    const tripEndAliases = [
       'trip_end_datetime', 'Trip End Datetime', 'Trip End Date Time', 'trip_end_date_time', 
       'end_trip_datetime', 'End Trip Date Time', 'End Trip Date', 'Trip End Time', 'end_trip_time', 
       'End Date Time', 'Trip End'
    ];
    const cleanTripAliases = tripEndAliases.map(a => String(a).toLowerCase().replace(/[^a-z0-9]/g, ''));
    const fileHasTripEndCol = (firstHeadersRaw || []).some(h => 
       cleanTripAliases.includes(String(h || '').toLowerCase().replace(/[^a-z0-9]/g, ''))
    ) || (jsonData.length > 0 && [jsonData[0]].some(r => 
       Object.keys(r).some(k => cleanTripAliases.includes(String(k || '').toLowerCase().replace(/[^a-z0-9]/g, '')))
    ));
    
    // Parse tracking data if provided
    let trackingMap = null;
    let distanceMap = null;
    if (trackingData) {
      try {
         const wbTrack = XLSX.read(trackingData, { type: 'array' });
         const wsTrackName = wbTrack.SheetNames[0];
         const wsTrack = wbTrack.Sheets[wsTrackName];
         const trackingJson = XLSX.utils.sheet_to_json(wsTrack);
         
         trackingMap = {};
         distanceMap = {};
         trackingJson.forEach(row => {
            const refNo = String(getVal(row, 'Reference Number') || getVal(row, 'Reference No') || getVal(row, 'Ref No') || '').trim();
            if (refNo) {
               const rowValues = Object.values(row).map(v => String(v).toLowerCase());
               const isUntrack = rowValues.some(v => v.includes('untrack') || v === 'untracked');
               trackingMap[refNo.toLowerCase()] = isUntrack ? 'untracked' : 'tracked';
            }
            if (activeReport === 'last-mile-commodity') {
               const invoiceNo = String(getVal(row, 'Invoice No.') || row['Invoice No.'] || row['Invoice No'] || '').trim().toLowerCase();
               const distRaw = getVal(row, 'Distance(Km)') || row['Distance(Km)'] || row['Distance (Km)'];
               if (invoiceNo && distRaw !== undefined && distRaw !== null && distRaw !== '') {
                  const num = Number(distRaw);
                  if (!isNaN(num) && num > 0) {
                      if (!distanceMap[invoiceNo] || num > distanceMap[invoiceNo]) {
                          distanceMap[invoiceNo] = num;
                      }
                  }
               }
            }
         });
      } catch (err) {
         console.warn("Could not process tracking data:", err);
      }
    }

    if (activeReport === 'lifting-report') {



    // cleaned

    let liftRefKey = resolveKey('Reference Number', 'Reference No', 'Ref No');
    let liftDistKey = resolveKey('District', 'TP District');
    let liftVehKey = resolveKey('Vehicle Number', 'Vehicle No');
    let liftModeKey = resolveKey('TP Creation Mode', 'created_from');
    let liftQtyKey = resolveKey('Final Quantity Allocated', 'TP Qty (MT)', 'TP Qty', 'Net Weight', 'Lifted Qty', 'Qty (MT)', 'Quantity');
    let liftDriverStatusKey = resolveKey('Driver Status');
    let liftEpodStatusKey = resolveKey('EPOD status');
    let liftCommodityKey = resolveKey('Commodity', 'Commodity Name', 'Commodity ID/Name', 'Item Name', 'item', 'Item', 'Commodity_Name', 'commodity_name');
    let liftStartPhotoKey = resolveKey('Start Trip Photo', 'Start Trip Image', 'Start Photo', 'start_trip_image', 'start_trip_photo', 'Start Image');
    let liftEndPhotoKey = resolveKey('End Trip Photo', 'End Trip Image', 'End Trip Image - EPOD', 'EPOD Photo', 'EPOD Image', 'Delivered Photo', 'Delivered Image', 'end_trip_photo', 'end_trip_image');
    let lastFmVehicleNo = '';
      let lastProgressTime = Date.now();
    const totalCount = jsonData.length;
    jsonData.forEach((row, rowIndex) => {
      if (rowIndex % 1000 === 0 && Date.now() - lastProgressTime > 200) {
        lastProgressTime = Date.now();
        const p = 60 + Math.round((rowIndex / totalCount) * 35);
        self.postMessage({ type: 'progress', percent: p, message: `Processing ${rowIndex.toLocaleString()} of ${totalCount.toLocaleString()} rows...` });
      }
        const refNum = String(getVal(row, 'Reference Number', 'Reference No', 'Ref No') || '').trim();

        if (refNum.toLowerCase().includes('_cancel') || rowContainsCancel(row)) return;
        const hasCancel = false;
        if (hasCancel) return;

        const dist = (getVal(row, 'District', 'TP District') || '').trim();
        if (!dist) return;
        uniqueDistricts.add(dist);
        
        const veh = String(getVal(row, 'Vehicle Number') || getVal(row, 'Vehicle No') || '').trim();
        const createdFrom = String(getVal(row, 'TP Creation Mode') || getVal(row, 'created_from') || '').toLowerCase();
        let qtyRaw = getVal(row, 'Final Quantity Allocated', 'TP Qty (MT)', 'TP Qty', 'Net Weight', 'Lifted Qty', 'Qty (MT)', 'Quantity');
        if (qtyRaw === undefined || qtyRaw === null) {
          for (const k in row) {
            const cleanK = String(k).toLowerCase().replace(/[^a-z0-9]/g, '');
            if (cleanK.includes('tpqty') || cleanK.includes('finalquant') || cleanK.includes('liftedqty')) {
              qtyRaw = row[k];
              break;
            }
          }
        }
        const qty = Number(qtyRaw) || 0;
        
        const dStatus = String(getVal(row, 'Driver Status') || '').toLowerCase();
        const isEpodDriver = (dStatus === 'end_trip' || dStatus === 'endtrip');
        
        const eStatus = String(getVal(row, 'EPOD status') || '').toLowerCase();
        const isEpodManager = (eStatus === 'deliver' || eStatus === 'delivered' || eStatus === 'completed');
        
        // Commodity
        let commodityVal = getVal(row, 'Commodity', 'Commodity Name', 'Commodity ID/Name', 'Item Name', 'item', 'Item', 'Commodity_Name', 'commodity_name');
        if (!commodityVal) {
          for (const k in row) {
            const cleanK = String(k).toLowerCase().replace(/[^a-z0-9]/g, '');
            if (cleanK.includes('commodity') || cleanK.includes('itemname')) {
              if (row[k] !== undefined && row[k] !== null && String(row[k]).trim() !== '') {
                commodityVal = row[k];
                break;
              }
            }
          }
        }
        const comm = String(commodityVal || '').trim() || 'Unknown Commodity';

        // Start Trip Photo
        let startPhotoRaw = getVal(row, 'Start Trip Photo', 'Start Trip Image', 'Start Photo', 'start_trip_image', 'start_trip_photo', 'Start Image');
        if (!startPhotoRaw) {
          for (const k in row) {
            const cleanK = String(k).toLowerCase().replace(/[^a-z0-9]/g, '');
            if (cleanK.includes('starttripimage') || cleanK.includes('starttripphoto') || cleanK.includes('startphoto')) {
              startPhotoRaw = row[k];
              break;
            }
          }
        }
        const startPhotoStr = String(startPhotoRaw || '').trim();
        const hasStartPhoto = (startPhotoStr && !['n/a', 'na', 'null', 'undefined', '-', '#n/a', 'none', '0'].includes(startPhotoStr.toLowerCase())) ? 1 : 0;

        // End Trip Photo
        let endPhotoRaw = getVal(row, 'End Trip Photo', 'End Trip Image', 'End Trip Image - EPOD', 'EPOD Photo', 'EPOD Image', 'Delivered Photo', 'Delivered Image', 'end_trip_photo', 'end_trip_image');
        if (!endPhotoRaw) {
          for (const k in row) {
            const cleanK = String(k).toLowerCase().replace(/[^a-z0-9]/g, '');
            if (cleanK.includes('endtripphoto') || cleanK.includes('endtripimage') || cleanK.includes('epodphoto') || cleanK.includes('epodimage') || cleanK.includes('deliveredphoto')) {
              endPhotoRaw = row[k];
              break;
            }
          }
        }
        const endPhotoStr = String(endPhotoRaw || '').trim();
        const hasEndPhoto = (endPhotoStr && !['n/a', 'na', 'null', 'undefined', '-', '#n/a', 'none', '0'].includes(endPhotoStr.toLowerCase())) ? 1 : 0;

        
        let isTracked = true;
        if (trackingMap && refNum && trackingMap[refNum.toLowerCase()] === 'untracked') {
           isTracked = false;
        }

        let tpDateRaw = getVal(row, 'TP date') || getVal(row, 'TP Date') || getVal(row, 'tp_date') || getVal(row, 'Created At') || '';
        let tpDate = String(tpDateRaw);
        if (typeof tpDateRaw === 'number') {
            const parsed = XLSX.SSF.parse_date_code(tpDateRaw);
            tpDate = parsed.y + '-' + String(parsed.m).padStart(2, '0') + '-' + String(parsed.d).padStart(2, '0');
        } else if (tpDate) {
            tpDate = tpDate.split(' ')[0];
        }

        processed.push({ ...row, ...extractDynamicColumns(row),
           district: dist,
           tpDate: (function(){ const d = formatExcelDate(tpDateRaw) || tpDate; if (d) uniqueTpDates.add(d); return d; })(),
           vehicleAssignedRaw: veh,
           dosTpCreated: (createdFrom === 'auto' || createdFrom === 'dos' || createdFrom.includes('anna') || createdFrom.includes('darpan')) ? 1 : 0,
           manualTpCreated: (createdFrom === 'manual') ? 1 : 0,
           tpsGenerated: 1,
           liftedQty: qty,
           tripsTracked: isTracked ? 1 : 0,
           untracked: isTracked ? 0 : 1,
           epodDriver: isEpodDriver ? 1 : 0,
           epodManager: isEpodManager ? 1 : 0,
           refNo: refNum,
           commodity: comm,
           hasStartPhoto: hasStartPhoto,
           hasEndPhoto: hasEndPhoto,
           startPhotoVal: startPhotoStr,
           endPhotoVal: endPhotoStr
        });
      });
      self.postMessage({
        type: 'success',
        data: processed,
        filters: {
          uniqueDistricts: Array.from(uniqueDistricts).sort(),
          uniqueTpDates: Array.from(uniqueTpDates).sort()
        }
      });
      return;
    } else if (activeReport === 'multi-trip-analysis') {
       const tripGroups = {};
       
 


    // cleaned

    let liftRefKey = resolveKey('Reference Number', 'Reference No', 'Ref No');
    let liftDistKey = resolveKey('District', 'TP District');
    let liftVehKey = resolveKey('Vehicle Number', 'Vehicle No');
    let liftModeKey = resolveKey('TP Creation Mode', 'created_from');
    let liftQtyKey = resolveKey('Final Quantity Allocated', 'TP Qty (MT)', 'TP Qty', 'Net Weight', 'Lifted Qty', 'Qty (MT)', 'Quantity');
    let liftDriverStatusKey = resolveKey('Driver Status');
    let liftEpodStatusKey = resolveKey('EPOD status');
    let liftCommodityKey = resolveKey('Commodity', 'Commodity Name', 'Commodity ID/Name', 'Item Name', 'item', 'Item', 'Commodity_Name', 'commodity_name');
    let liftStartPhotoKey = resolveKey('Start Trip Photo', 'Start Trip Image', 'Start Photo', 'start_trip_image', 'start_trip_photo', 'Start Image');
    let liftEndPhotoKey = resolveKey('End Trip Photo', 'End Trip Image', 'End Trip Image - EPOD', 'EPOD Photo', 'EPOD Image', 'Delivered Photo', 'Delivered Image', 'end_trip_photo', 'end_trip_image');
    let lastFmVehicleNo = '';
       let lastProgressTime = Date.now();
    const totalCount = jsonData.length;
    jsonData.forEach((row, rowIndex) => {
      if (rowIndex % 1000 === 0 && Date.now() - lastProgressTime > 200) {
        lastProgressTime = Date.now();
        const p = 60 + Math.round((rowIndex / totalCount) * 35);
        self.postMessage({ type: 'progress', percent: p, message: `Processing ${rowIndex.toLocaleString()} of ${totalCount.toLocaleString()} rows...` });
      }
          // Ignore rows containing _cancel
          if (JSON.stringify(row).toLowerCase().includes('_cancel')) return;

          let veh = String(getVal(row, 'Vehicle Number') || '').trim();
          if (!veh) return;
          
          let tpDateRaw = getVal(row, 'TP date') || getVal(row, 'TP Date') || getVal(row, 'tp_date') || getVal(row, 'Created At') || '';
          let tpDate = String(tpDateRaw);
          if (typeof tpDateRaw === 'number') {
              const parsed = XLSX.SSF.parse_date_code(tpDateRaw);
              tpDate = parsed.y + '-' + String(parsed.m).padStart(2, '0') + '-' + String(parsed.d).padStart(2, '0');
          } else if (tpDate) {
              tpDate = tpDate.split(' ')[0];
          }
          if (!tpDate) return;
          
          const key = veh + '|||' + tpDate;
          if (!tripGroups[key]) tripGroups[key] = [];
          
          let hrs = '';
          let timeVal = getVal(row, 'TP Time');
          if (timeVal !== undefined && timeVal !== null) {
              if (typeof timeVal === 'number') {
                  hrs = Math.floor(timeVal * 24);
              } else {
                  let timeStr = String(timeVal).trim();
                  if (timeStr.includes(':')) {
                     hrs = parseInt(timeStr.split(':')[0], 10);
          } else {
                     hrs = parseInt(parseFloat(timeStr), 10);
                  }
              }
              if (isNaN(hrs)) hrs = String(timeVal);
          }
          
          let qty = Number(getVal(row, 'Final Quantity Allocated'));
          if (isNaN(qty)) {
              qty = Number(getVal(row, 'Net Weight')) || 0;
          }
          
          tripGroups[key].push({ ...extractDynamicColumns(row),
          district: getVal(row, 'District') || '',
             tpDate: (function(){ const d = formatExcelDate(tpDateRaw) || tpDate; if (d) uniqueTpDates.add(d); return d; })(),
             hrs: hrs,
             refNo: getVal(row, 'Reference Number') || '',
             vehicle: veh,
             source: getVal(row, 'Source Godown') || '',
             dest: getVal(row, 'Destination Godown') || '',
             qty: qty
          });
       });
       
       Object.values(tripGroups).forEach(group => {
           if (group.length > 1) {
               group.sort((a, b) => {
                  let ha = typeof a.hrs === 'number' ? a.hrs : 999;
                  let hb = typeof b.hrs === 'number' ? b.hrs : 999;
                  return ha - hb;
               });
               
               let totalQty = 0;
               let totalCount = group.length;
               
               group.forEach((row, idx) => {
                   totalQty += row.qty;
                   processed.push({ ...row,
                       district: row.district,
                       tpDate: idx === 0 ? row.tpDate : '',
                       hrs: row.hrs,
                       refNo: row.refNo,
                       vehicle: row.vehicle,
                       source: row.source,
                       dest: row.dest,
                       tripCount: 1,
                       netWeight: row.qty,
                       remarks: '',
                       isSubtotal: false,
                       sortKey: row.district + '|||' + row.vehicle + '|||' + row.tpDate
                   });
               });
               
               const remarks = totalQty > 35 ? "Greater than 35" : "Less than or equal to 35";
               
               processed.push({ ...group[0],
                   district: group[0].district,
                   tpDate: group[0].tpDate + ' Total',
                   hrs: '',
                   refNo: '',
                   vehicle: '',
                   source: '',
                   dest: '',
                   tripCount: totalCount,
                   netWeight: totalQty,
                   remarks: remarks,
                   isSubtotal: true,
                   sortKey: group[0].district + '|||' + group[0].vehicle + '|||' + group[0].tpDate
               });
           }
       });
       
       processed.sort((a, b) => a.sortKey.localeCompare(b.sortKey));
       self.postMessage({ 
         type: 'success', 
         data: processed,
         filters: {
           uniqueDistricts: Array.from(uniqueDistricts),
           uniqueTpDates: Array.from(uniqueTpDates),
        uniqueLrNumbers: Array.from(uniqueLrNumbers),
        uniqueWbIds: Array.from(uniqueWbIds)
         }
       });
       return;
       // done
       
       self.postMessage({
        type: 'success',
        data: processed,
        filters: {
          uniqueDistricts: Array.from(uniqueDistricts).sort(),
          uniqueTpDates: Array.from(uniqueTpDates).sort()
        }
      });
       return;
    } else if (activeReport === 'eta-route') {
       if (!etaApiKey) {
           self.postMessage({ type: 'error', message: 'API Key is required.' });
           return;
       }

        // Helper to clean coordinates
        const cleanCoords = (val) => {
            if (val === undefined || val === null) return null;
            let s = String(val).replace(/\s+/g, '').toLowerCase();
            if (s === '' || s === 'nan,nan' || s === ',' || s === 'undefined,undefined' || s === 'null,null') return null;
            return s;
        };

        // Helper to parse transit time
        const parseTransitTime = (timeStr) => {
            if (timeStr === undefined || timeStr === null || String(timeStr).trim() === '') return NaN;
            if (typeof timeStr === 'number') {
                if (timeStr < 10) return Math.round(timeStr * 24 * 60);
                return timeStr;
            }
            
            let colonMatch = String(timeStr).trim().match(/^(\d+):(\d+)(?::(\d+))?$/);
            if (colonMatch) {
                let h = parseInt(colonMatch[1], 10);
                let m = parseInt(colonMatch[2], 10);
                return h * 60 + m;
            }

            if (!isNaN(Number(timeStr))) return Number(timeStr);
            
            let t = String(timeStr).toLowerCase();
            let days = 0, hours = 0, mins = 0;
            let dMatch = t.match(/(\d+)\s*d/);
            let hMatch = t.match(/(\d+)\s*h/);
            let mMatch = t.match(/(\d+)\s*m/);
            if (dMatch) days = parseInt(dMatch[1], 10);
            if (hMatch) hours = parseInt(hMatch[1], 10);
            if (mMatch) mins = parseInt(mMatch[1], 10);
            
            let total = days * 1440 + hours * 60 + mins;
            return total > 0 ? total : NaN;
        };

        const adjustForTruck = (carMins) => {
            if (carMins === null) return null;
            let base = carMins * 1.20;
            let breaks = Math.floor(base / 300) * 60;
            return Math.round(base + breaks);
        };

        // 1. Validate and prepare data
        let routesData = [];
        let lastProgressTime = Date.now();
    const totalCount = jsonData.length;
    jsonData.forEach((row, rowIndex) => {
      if (rowIndex % 1000 === 0 && Date.now() - lastProgressTime > 200) {
        lastProgressTime = Date.now();
        const p = 60 + Math.round((rowIndex / totalCount) * 35);
        self.postMessage({ type: 'progress', percent: p, message: `Processing ${rowIndex.toLocaleString()} of ${totalCount.toLocaleString()} rows...` });
      }
            let routeCode = getVal(row, 'Route Code', 'Route_Code', 'Route');
            
            let originLat = getVal(row, 'Origin_Lat', 'Origin Lat');
            let originLng = getVal(row, 'Origin_Lng', 'Origin Lng');
            let combinedOrigin = getVal(row, 'Origin_Lat_Origin_Lng', 'Origin Lat Origin Lng');
            
            let destLat = getVal(row, 'Destination_Lat', 'Destination Lat');
            let destLng = getVal(row, 'Destination_Lng', 'Destination Lng');
            let combinedDest = getVal(row, 'Destination_Lat_Destination_Lng', 'Destination Lat Destination Lng');
            
            let orig = cleanCoords(combinedOrigin || ((originLat !== undefined && originLng !== undefined) ? (originLat + ',' + originLng) : null));
            let dest = cleanCoords(combinedDest || ((destLat !== undefined && destLng !== undefined) ? (destLat + ',' + destLng) : null));
           
           let actualTime = parseTransitTime(getVal(row, 'Actual_Time_Mins', 'Transit Time(hh:mm)', 'Transit Time'));
           
           if (orig && dest) {
               routesData.push({ ...extractDynamicColumns(row), orig, dest, actualTime, routeCode: routeCode || 'N/A', originalRow: row });
           }
       });

       if (routesData.length === 0) {
           self.postMessage({ type: 'error', message: 'No valid Origin/Destination pairs found in the data.' });
           return;
       }

       // 2. Find unique routes to minimize API calls
       const uniqueRoutes = new Set();
       routesData.forEach(r => uniqueRoutes.add(r.orig + '|||' + r.dest));
       
       const etaCache = {};
       const totalUnique = uniqueRoutes.size;
       
       // 3. Fetch ETAs sequentially
       try {
           let processedCount = 0;
           for (const routeKey of uniqueRoutes) {
               const [orig, dest] = routeKey.split('|||');
               const url = `${self.location.origin}/google-maps/maps/api/distancematrix/json?origins=${orig}&destinations=${dest}&mode=driving&departure_time=now&key=${etaApiKey}`;
               
               const response = await fetch(url);
               const data = await response.json();
               
               let mins = null, km = null;
               if (data.status === 'OK' && data.rows && data.rows[0].elements && data.rows[0].elements[0].status === 'OK') {
                   const element = data.rows[0].elements[0];
                   const durationData = element.duration_in_traffic || element.duration;
                   mins = Math.round(durationData.value / 60);
                   km = (element.distance.value / 1000).toFixed(2);
               }
               
               if (etaVehicleType === 'Truck' && mins !== null) {
                   mins = adjustForTruck(mins);
               }
               
               etaCache[routeKey] = { mins, km };
               
               processedCount++;
               let percent = 10 + Math.round((processedCount / totalUnique) * 85);
               self.postMessage({ type: 'progress', percent, message: `Fetching ETAs for ${routesData.length} Rows (API ${processedCount} of ${totalUnique})...` });
               
               await new Promise(r => setTimeout(r, 50));
           }
       } catch (err) {
           console.warn('API Error', err);
       }

       // 4. Map back to processed
       routesData.forEach((r, idx) => {
           const routeKey = r.orig + '|||' + r.dest;
           const cache = etaCache[routeKey] || { mins: null, km: null };
           
           let status = 'N/A (Missing Lat/Long or API Error)';
           if (cache.mins !== null) {
               if (isNaN(r.actualTime)) {
                   status = 'N/A (No Actual Time)';
       } else {
                   let diff = r.actualTime - cache.mins;
                   if (diff > 15) status = 'Delay';
                   else if (diff < -15) status = 'Early';
                   else status = 'On-Time';
               }
           }
           
           processed.push({ ...r.originalRow, ...extractDynamicColumns(r.originalRow),
               routeCode: r.routeCode,
               origin: r.orig,
               destination: r.dest,
               actualTime: isNaN(r.actualTime) ? 'N/A' : r.actualTime,
               googleEta: cache.mins !== null ? cache.mins : 'N/A',
               distance: cache.km !== null ? cache.km : 'N/A',
               vehicleType: etaVehicleType,
               tripStatus: status,
               isSubtotal: false,
               sortKey: `${idx}`
           });
       });

       self.postMessage({
        type: 'success',
        data: processed,
        filters: {
          uniqueDistricts: Array.from(uniqueDistricts).sort(),
          uniqueTpDates: Array.from(uniqueTpDates).sort()
        }
      });
       return;
    }

    if (activeReport === 'epod-photo-analysis' || activeReport === 'image-gallery') {
      const totalRows = jsonData.length;
      const keySet = new Set();
      (firstHeadersRaw || []).forEach(h => {
        if (h !== undefined && h !== null && String(h).trim() !== '') keySet.add(String(h));
      });
      const sampleLimit = Math.min(totalRows, 100);
      for (let s = 0; s < sampleLimit; s++) {
        if (jsonData[s]) {
          Object.keys(jsonData[s]).forEach(k => keySet.add(k));
        }
      }
      const allKeys = Array.from(keySet);
      const cleanKeySet = new Set(allKeys.map(k => String(k || '').trim().toLowerCase()));

      // Detect First Mile (RO4: start_trip_photo, end_trip_photo, Photo) vs Last Mile (Start Trip Image, EPOD Image)
      const hasFmPhotoCols = cleanKeySet.has('start_trip_photo') || cleanKeySet.has('end_trip_photo') || cleanKeySet.has('photo');
      const hasFmDomainCols = cleanKeySet.has('ro id') || cleanKeySet.has('ro number') || cleanKeySet.has('tp number') || cleanKeySet.has('source godown') || cleanKeySet.has('destination godown') || cleanKeySet.has('nic_tp_id') || cleanKeySet.has('tp date');
      const hasLmPhotoCols = cleanKeySet.has('start trip image') || cleanKeySet.has('epod image');
      const hasLmDomainCols = cleanKeySet.has('delivery challan number') || cleanKeySet.has('dc creation date') || cleanKeySet.has('fps name') || cleanKeySet.has('fps id') || cleanKeySet.has('gscscl godown') || cleanKeySet.has('vehicle number user') || cleanKeySet.has('lr number');

      let detectedMileType = activeReport === 'image-gallery'
        ? 'first-mile'
        : (epodPhotoMode === 'first-mile' ? 'first-mile' : 'last-mile');
      if (hasFmPhotoCols && !hasLmPhotoCols) {
        detectedMileType = 'first-mile';
      } else if (hasLmPhotoCols && !hasFmPhotoCols) {
        detectedMileType = 'last-mile';
      } else if (hasFmDomainCols && !hasLmDomainCols) {
        detectedMileType = 'first-mile';
      } else if (hasLmDomainCols && !hasFmDomainCols) {
        detectedMileType = 'last-mile';
      }

      const isFirstMile = detectedMileType === 'first-mile';

      const findKey = (priorityList, fallbackCheck) => {
        for (const p of priorityList) {
          const match = allKeys.find(k => k && k.trim().toLowerCase() === p.toLowerCase());
          if (match) return match;
        }
        if (fallbackCheck) {
          const match = allKeys.find(k => k && fallbackCheck(k.toLowerCase()));
          if (match) return match;
        }
        return null;
      };

      const districtKey = findKey(
        ['District', 'District Name', 'TP District', 'Godown District', 'district_name', 'district'],
        k => k.includes('district') && !k.includes('code')
      );

      const godownKey = findKey(
        isFirstMile
          ? ['Destination Godown', 'GSCSCL Godown', 'Godown Name', 'Godown', 'Lifting Location Name', 'Source Godown', 'godown_name', 'godown']
          : ['GSCSCL Godown', 'Godown Name', 'Godown', 'Destination Godown', 'Lifting Location Name', 'Source Godown', 'godown_name', 'godown'],
        k => k.includes('godown') || k.includes('destination') || k.includes('location')
      );

      const sourceGodownKey = findKey(['Source Godown', 'New FCI Location name', 'Lifting Location Name']);
      const fpsNameKey = findKey(['FPS Name', 'Area ID/FPS Name']);
      const tpNumberKey = findKey(['TP Number', 'TP No']);
      const roNumberKey = findKey(['RO Number', 'RO ID']);
      const commodityKey = findKey(['Commodity', 'Commodity Name']);
      const transporterKey = findKey(['Transporter Name', 'Transporter']);
      const signatureKey = findKey(['Signature', 'EPOD Signature', 'signature']);
      const notDeliveredKey = findKey(['EPOD Not Delivered Image', 'Not Delivered Image']);

      const vehicleKey = findKey(
        ['Vehicle Number User', 'Vehicle Number', 'Vehicle', 'Vehicle No', 'Truck Number', 'vehicle_number', 'truck_number', 'Truck No', 'vehicle', 'Truck'],
        k => (k.includes('vehicle') || k.includes('truck')) && !k.includes('response') && !k.includes('capacity') && !k.includes('entry') && !k.includes('exit') && !k.includes('status') && !k.includes('assign') && !k.includes('unassign') && !k.includes('old') && !k.includes('chit') && !k.includes('login')
      );

      const startImgKey = isFirstMile
        ? findKey(
            ['start_trip_photo', 'Start Trip Photo', 'Start Trip Image', 'start_trip_image', 'Start Photo', 'Start Image'],
            k => k.includes('start') && (k.includes('photo') || k.includes('image') || k.includes('pic') || k.includes('url') || k.includes('img'))
          )
        : findKey(
            ['Start Trip Image', 'Start Trip Photo', 'Start Photo', 'Start Image', 'start_trip_image', 'start_trip_photo', 'Start Trip Photos', 'start trip photo', 'start trip image', 'Start Trip', 'Start Trip Link', 'start_trip_link', 'start_photo', 'start_image'],
            k => k.includes('start') && (k.includes('image') || k.includes('photo') || k.includes('link') || k.includes('pic') || k.includes('url') || k.includes('img'))
          );

      const endTripImgKey = isFirstMile
        ? findKey(
            ['end_trip_photo', 'End Trip Photo', 'end_trip_image', 'End Trip Image'],
            k => k.includes('end') && (k.includes('photo') || k.includes('image') || k.includes('pic') || k.includes('url') || k.includes('img'))
          )
        : null;

      const epodImgKey = isFirstMile
        ? findKey(
            ['Photo', 'photo', 'EPOD Photo', 'epod_photo', 'EPOD Image', 'epod_image', 'Delivered Photo', 'delivered_photo', 'Delivered Image', 'delivered_image'],
            null
          )
        : findKey(
            ['EPOD Image', 'Delivered Photo', 'Delivered Image', 'Delivered Photos', 'delivered_photo', 'EPOD Photo', 'delivered image', 'epod_image', 'End Trip Image - EPOD', 'EPOD Photos', 'EPOD Link', 'epod_link', 'Delivered Link', 'delivered_image', 'epod_photo', 'end_trip_image', 'End Trip Image', 'End Trip Photo'],
            k => (k.includes('epod') || k.includes('deliver')) && !k.includes('signature') && !k.includes('not delivered') && (k.includes('image') || k.includes('photo') || k.includes('link') || k.includes('pic') || k.includes('url') || k.includes('img'))
          );

      const refNoKey = findKey(
        ['Reference Number', 'Delivery Challan Number', 'DC Number', 'Reference No', 'Ref No', 'DC No', 'DC No.', 'Delivery Challan No', 'ref_no', 'dc_no', 'DC', 'Invoice No', 'Invoice Number'],
        k => k.includes('dc') || k.includes('reference') || k.includes('challan') || k.includes('invoice') || k.includes('ref')
      );

      const dateKey = findKey(
        isFirstMile
          ? ['TP date', 'TP Date', 'TP Job creation Date', 'EPOD Date', 'Date of Trip', 'Trip Date', 'Date', 'trip_date']
          : ['DC Creation Date', 'Trip create date', 'Created At', 'Date of Trip', 'Trip Date', 'TP date', 'TP Date', 'Date', 'Start Trip Date', 'trip_date'],
        k => k.includes('date') || k.includes('time')
      );

      let lastReportTime = Date.now();

      for (let i = 0; i < totalRows; i++) {
        const row = jsonData[i];
        if (!row) continue;

        const vehicle = vehicleKey ? String(row[vehicleKey] || '').trim() : '';
        const district = districtKey ? String(row[districtKey] || '').trim() : '';
        const godown = godownKey ? String(row[godownKey] || '').trim() : '';
        const sourceGodown = sourceGodownKey ? String(row[sourceGodownKey] || '').trim() : '';
        const fpsName = fpsNameKey ? String(row[fpsNameKey] || '').trim() : '';
        const tpNumber = tpNumberKey ? String(row[tpNumberKey] || '').trim() : '';
        const roNumber = roNumberKey ? String(row[roNumberKey] || '').trim() : '';
        const refNo = refNoKey ? String(row[refNoKey] || '').trim() : '';
        const commodity = commodityKey ? String(row[commodityKey] || '').trim() : '';
        const transporter = transporterKey ? String(row[transporterKey] || '').trim() : '';
        const startTripImage = startImgKey ? cleanImageUrl(String(row[startImgKey] || '')) : '';
        const endTripPhoto = (isFirstMile && endTripImgKey) ? cleanImageUrl(String(row[endTripImgKey] || '')) : '';
        const epodImage = epodImgKey ? cleanImageUrl(String(row[epodImgKey] || '')) : '';
        const signatureImage = signatureKey ? cleanImageUrl(String(row[signatureKey] || '')) : '';
        const notDeliveredImage = notDeliveredKey ? cleanImageUrl(String(row[notDeliveredKey] || '')) : '';

        let tripDate = '';
        if (dateKey && row[dateKey]) {
          tripDate = formatExcelDate(row[dateKey]) || String(row[dateKey]).split(' ')[0];
        }

        // Only skip if row is entirely empty
        if (!vehicle && !district && !godown && !refNo && !startTripImage && !endTripPhoto && !epodImage && !signatureImage && !notDeliveredImage) {
          continue;
        }

        processed.push({
          id: `${detectedMileType}_${vehicle || 'V'}_${refNo || tripDate || i}_${i + 1}`,
          mileType: detectedMileType,
          district: district || 'N/A',
          godown: godown || 'N/A',
          sourceGodown: sourceGodown || '',
          fpsName: fpsName || '',
          tpNumber: tpNumber || '',
          roNumber: roNumber || '',
          commodity: commodity || '',
          transporter: transporter || '',
          vehicle: vehicle || 'N/A',
          refNo: refNo || 'N/A',
          startTripImage: startTripImage || '',
          endTripPhoto: endTripPhoto || '',
          epodImage: epodImage || '',
          signatureImage: signatureImage || '',
          notDeliveredImage: notDeliveredImage || '',
          tripDate: tripDate || 'N/A'
        });

        // Periodic progress reporting for large datasets (e.g., 2 Lakh rows)
        if (i % 25000 === 0 || Date.now() - lastReportTime > 600) {
          lastReportTime = Date.now();
          const percent = 60 + Math.round((i / totalRows) * 38);
          self.postMessage({
            type: 'progress',
            percent,
            message: `Processing EPOD Photos (${i.toLocaleString()} of ${totalRows.toLocaleString()} rows)...`
          });
        }
      }

      self.postMessage({ type: 'progress', percent: 99, message: 'Finalizing EPOD Data...' });
      self.postMessage({
        type: 'success',
        data: processed,
        mileType: detectedMileType,
        filters: {
          uniqueDistricts: Array.from(uniqueDistricts).sort(),
          uniqueTpDates: Array.from(uniqueTpDates).sort()
        }
      });
      return;
    }

    if (activeReport === 'login-activity') {
      const totalRows = jsonData.length;
      const sampleRow = jsonData[0] || {};
      const allKeys = Object.keys(sampleRow).filter(k => k && !k.startsWith('__EMPTY'));

      const findKey = (priorityList, fallbackCheck) => {
        const clean = s => String(s || '').toLowerCase().replace(/[\s_]+/g, '');
        for (const p of priorityList) {
          const match = allKeys.find(k => clean(k) === clean(p));
          if (match) return match;
        }
        if (fallbackCheck) {
          const match = allKeys.find(k => fallbackCheck(clean(k)));
          if (match) return match;
        }
        return null;
      };

      const branchKey = findKey(['Branch', 'District', 'Branch Name', 'Office'], k => k.includes('branch') && !k.includes('code'));
      const codeKey = findKey(['Branch Code', 'Code', 'BranchCode'], k => k.includes('code'));
      const userKey = findKey(['Field Executive', 'User', 'Username', 'User Name', 'Operator', 'Executive'], k => k.includes('executive') || (k.includes('user') && !k.includes('agent')));
      const dateKey = findKey(['Date', 'Login Date', 'Activity Date'], k => k.includes('date'));
      const timeKey = findKey(['Time', 'Login Time', 'Activity Time'], k => k.includes('time'));
      const ipKey = findKey(['IP Address', 'IP', 'IPAddress'], k => k === 'ip' || k.includes('ipaddress'));
      const activityKey = findKey(['Activity Type', 'Activity', 'Action', 'Event Type'], k => k.includes('activity') || k.includes('action'));
      const uaKey = findKey(['User Agent', 'UserAgent', 'Device', 'Browser'], k => k.includes('agent') || k.includes('browser') || k.includes('device'));

      const normalizeDate = (val) => {
        if (val === undefined || val === null || val === '') return '';
        if (typeof val === 'number') {
          const parsed = XLSX.SSF.parse_date_code(val);
          if (parsed && parsed.y) {
            return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
          }
        }
        const s = String(val).trim().split(' ')[0];
        if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
        if (/^\d{4}\/\d{2}\/\d{2}$/.test(s)) return s.replace(/\//g, '-');
        const dmy = s.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})$/);
        if (dmy) {
          return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
        }
        return s;
      };

      const normalizeTime = (val) => {
        if (val === undefined || val === null || val === '') return '';
        if (typeof val === 'number') {
          const frac = val >= 1 ? val - Math.floor(val) : val;
          const totalSecs = Math.round(frac * 86400);
          const hh = Math.floor(totalSecs / 3600) % 24;
          const mm = Math.floor((totalSecs % 3600) / 60);
          const ss = totalSecs % 60;
          return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
        }
        const raw = String(val).trim();
        const ampm = raw.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)$/i);
        if (ampm) {
          let hh = parseInt(ampm[1], 10);
          const mm = ampm[2];
          const ss = ampm[3] || '00';
          const mer = ampm[4].toUpperCase();
          if (mer === 'PM' && hh < 12) hh += 12;
          if (mer === 'AM' && hh === 12) hh = 0;
          return `${String(hh).padStart(2, '0')}:${mm}:${ss}`;
        }
        const hms = raw.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
        if (hms) {
          return `${hms[1].padStart(2, '0')}:${hms[2]}:${hms[3] || '00'}`;
        }
        return raw;
      };

      const parseUserAgent = (uaStr) => {
        const ua = String(uaStr || '').trim();
        let os = 'Other';
        let deviceType = 'Desktop';
        if (/Windows NT/i.test(ua)) os = 'Windows';
        else if (/iPhone|iPad|iPod/i.test(ua)) { os = 'iOS'; deviceType = 'Mobile'; }
        else if (/Android/i.test(ua)) { os = 'Android'; deviceType = 'Mobile'; }
        else if (/Macintosh|Mac OS X/i.test(ua)) os = 'macOS';
        else if (/Linux|X11/i.test(ua)) os = 'Linux';

        let browser = 'Other';
        if (/Edg\//i.test(ua)) browser = 'Microsoft Edge';
        else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
        else if (/Chrome\//i.test(ua)) browser = 'Google Chrome';
        else if (/Firefox\//i.test(ua)) browser = 'Firefox';
        else if (/Safari\//i.test(ua)) browser = 'Safari';

        let chromeMajor = null;
        const chromeMatch = ua.match(/Chrome\/(\d+)/i);
        if (chromeMatch) chromeMajor = parseInt(chromeMatch[1], 10);
        const isLegacyBrowser = chromeMajor !== null && chromeMajor < 120;

        return { os, deviceType, browser, chromeMajor, isLegacyBrowser };
      };

      const uniqueActivityTypes = new Set();
      let lastReportTime = Date.now();

      for (let i = 0; i < totalRows; i++) {
        const row = jsonData[i];
        if (!row) continue;

        const branch = branchKey ? String(row[branchKey] ?? '').trim() : '';
        let branchCode = codeKey ? String(row[codeKey] ?? '').trim() : '';
        if (/^\d+$/.test(branchCode) && branchCode.length === 1) {
          branchCode = branchCode.padStart(2, '0');
        }
        const fieldExecutive = userKey ? String(row[userKey] ?? '').trim() : '';
        const date = dateKey ? normalizeDate(row[dateKey]) : '';
        const time = timeKey ? normalizeTime(row[timeKey]) : '';
        const ipAddress = ipKey ? String(row[ipKey] ?? '').trim() : '';
        const activityType = activityKey ? String(row[activityKey] ?? '').trim().toUpperCase() : 'LOGIN';
        const userAgent = uaKey ? String(row[uaKey] ?? '').trim() : '';

        if (!branch && !fieldExecutive && !date) continue;

        const districtName = branch || (fieldExecutive.includes('-') ? fieldExecutive.split('-').pop().trim() : 'Unknown');
        uniqueDistricts.add(districtName);
        if (date) uniqueTpDates.add(date);
        if (activityType) uniqueActivityTypes.add(activityType);

        let hour = -1;
        if (time) {
          const parsedH = parseInt(time.split(':')[0], 10);
          if (!isNaN(parsedH) && parsedH >= 0 && parsedH <= 23) hour = parsedH;
        }

        let dayOfWeek = -1;
        let isSunday = false;
        let displayDate = date;
        if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
          const [y, m, d] = date.split('-').map(Number);
          const dtObj = new Date(Date.UTC(y, m - 1, d));
          dayOfWeek = dtObj.getUTCDay();
          isSunday = dayOfWeek === 0;
          displayDate = `${String(d).padStart(2, '0')}-${String(m).padStart(2, '0')}-${y}`;
        }

        const isAfterHours = hour >= 0 && (hour < 9 || hour >= 20);
        const { os, deviceType, browser, chromeMajor, isLegacyBrowser } = parseUserAgent(userAgent);
        const rolePrefix = fieldExecutive.includes('_') ? fieldExecutive.split('_')[0].toUpperCase() : 'USER';

        processed.push({
          id: `${districtName}_${fieldExecutive}_${date}_${time}_${i + 1}`,
          branch: districtName,
          district: districtName,
          branchCode: branchCode || '-',
          fieldExecutive: fieldExecutive || 'Unknown',
          rolePrefix,
          date,
          displayDate,
          time,
          timestampMs: (date && time) ? new Date(`${date}T${time}`).getTime() : (date ? new Date(`${date}T00:00:00`).getTime() : 0),
          hour,
          dayOfWeek,
          isSunday,
          isAfterHours,
          ipAddress: ipAddress || '-',
          activityType: activityType || 'LOGIN',
          userAgent,
          os,
          deviceType,
          browser,
          chromeMajor,
          isLegacyBrowser
        });

        if (i % 10000 === 0 || Date.now() - lastReportTime > 500) {
          lastReportTime = Date.now();
          const percent = 60 + Math.round((i / totalRows) * 38);
          self.postMessage({
            type: 'progress',
            percent,
            message: `Analyzing Login Activity (${i.toLocaleString()} of ${totalRows.toLocaleString()} rows)...`
          });
        }
      }

      self.postMessage({ type: 'progress', percent: 99, message: 'Finalizing Login Activity Data...' });
      self.postMessage({
        type: 'success',
        data: processed,
        filters: {
          uniqueDistricts: Array.from(uniqueDistricts).sort(),
          uniqueTpDates: Array.from(uniqueTpDates).sort(),
          uniqueActivityTypes: Array.from(uniqueActivityTypes).sort()
        }
      });
      return;
    }

    if (activeReport === 'lm-alerts') {
      const totalRows = jsonData.length;
      const sampleRow = jsonData[0] || {};
      const allKeys = Object.keys(sampleRow).filter(k => k && !k.startsWith('__EMPTY'));

      const findKey = (priorityList, fallbackCheck) => {
        const clean = s => String(s || '').toLowerCase().replace(/[\s_]+/g, '');
        for (const p of priorityList) {
          const match = allKeys.find(k => clean(k) === clean(p));
          if (match) return match;
        }
        if (fallbackCheck) {
          const match = allKeys.find(k => fallbackCheck(clean(k)));
          if (match) return match;
        }
        return null;
      };

      const cleanFormulaCell = (val) => {
        if (val === undefined || val === null) return '';
        let s = String(val).trim();
        if (s.startsWith('="') && s.endsWith('"')) s = s.slice(2, -1);
        else if (s.startsWith('=') && s.length > 1) s = s.slice(1).replace(/^"|"$/g, '');
        if (!s || s === 'NaN' || s === 'null' || s === 'undefined' || s === '=') return '';
        return s.trim();
      };

      const parseNum = (val) => {
        if (typeof val === 'number') return isNaN(val) ? null : val;
        const s = cleanFormulaCell(val);
        if (!s) return null;
        const n = parseFloat(s);
        return isNaN(n) ? null : n;
      };

      const normalizeDateTime = (val) => {
        if (val === undefined || val === null || val === '') return { isoDate: '', time: '', displayDateTime: '', timestampMs: 0, hour: -1 };
        if (typeof val === 'number') {
          const parsed = XLSX.SSF.parse_date_code(val);
          if (parsed && parsed.y) {
            const isoDate = `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
            const time = `${String(parsed.H || 0).padStart(2, '0')}:${String(parsed.M || 0).padStart(2, '0')}:${String(parsed.S || 0).padStart(2, '0')}`;
            const displayDateTime = `${String(parsed.d).padStart(2, '0')}-${String(parsed.m).padStart(2, '0')}-${parsed.y} ${time}`;
            return {
              isoDate,
              time,
              displayDateTime,
              timestampMs: new Date(`${isoDate}T${time}`).getTime(),
              hour: parsed.H || 0
            };
          }
        }
        const s = cleanFormulaCell(val);
        if (!s) return { isoDate: '', time: '', displayDateTime: '', timestampMs: 0, hour: -1 };
        const m = s.match(/^(\d{4})[-/](\d{2})[-/](\d{2})[T ](\d{2}):(\d{2}):(\d{2})/);
        if (m) {
          const isoDate = `${m[1]}-${m[2]}-${m[3]}`;
          const time = `${m[4]}:${m[5]}:${m[6]}`;
          return {
            isoDate,
            time,
            displayDateTime: `${m[3]}-${m[2]}-${m[1]} ${time}`,
            timestampMs: new Date(`${isoDate}T${time}`).getTime(),
            hour: parseInt(m[4], 10)
          };
        }
        const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
        if (dmy) {
          const isoDate = `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
          const time = `${String(dmy[4] || '00').padStart(2, '0')}:${dmy[5] || '00'}:${dmy[6] || '00'}`;
          return {
            isoDate,
            time,
            displayDateTime: `${dmy[1].padStart(2, '0')}-${dmy[2].padStart(2, '0')}-${dmy[3]} ${time}`,
            timestampMs: new Date(`${isoDate}T${time}`).getTime(),
            hour: parseInt(dmy[4] || '0', 10)
          };
        }
        const t = new Date(s).getTime();
        return { isoDate: s.slice(0, 10), time: '', displayDateTime: s, timestampMs: isNaN(t) ? 0 : t, hour: -1 };
      };

      const refKey = findKey(['Reference Number', 'reference_number', 'Ref No']);
      const eventIdKey = findKey(['LM Alert Event Id', 'Alert Event Id', 'Event Id', 'lm_alert_event_id']);
      const alertTypeKey = findKey(['LM Alert Type', 'Alert Type', 'lm_alert_type']);
      const subIdKey = findKey(['LM Subscription ID', 'Subscription ID', 'lm_subscription_id']);
      const createdAtKey = findKey(['Created At', 'created_at', 'Date']);
      const recordedAtKey = findKey(['LM Recorded At', 'recorded_at']);
      const blackoutDurKey = findKey(['lm blackout duration', 'blackout duration']);
      const haltDurKey = findKey(['LM Halt Duration', 'halt duration']);
      const lmDurKey = findKey(['LM Duration', 'duration']);
      const etaElapsedKey = findKey(['LM Eta Elapsed']);
      const distDsKey = findKey(['lm_district_ds']);
      const distKey = findKey(['district', 'District']);
      const godownKey = findKey(['lm godown name ds', 'LM Origin', 'lm_consigner_name', 'Godown']);
      const originKey = findKey(['LM Origin', 'lm godown name ds', 'lm_consigner_name', 'Origin']);
      const destKey = findKey(['lm_consignee_name', 'LM Destination', 'Destination', 'FPS Name']);
      const vehicleKey = findKey(['LM Vehicle Number', 'Vehicle Number', 'Vehicle No']);
      const imeiKey = findKey(['LM IMEI', 'IMEI']);
      const transporterKey = findKey(['lm_transporter_name_ds', 'Transporter Name', 'Transporter']);
      const driverNameKey = findKey(['lm_driver_name_ds', 'Driver Name']);
      const driverPhoneKey = findKey(['lm_driver_phone_number_ds', 'Driver Phone']);
      const tripLinkKey = findKey(['lm trip link', 'Trip Link']);
      const lrKey = findKey(['LR Number', 'LR No']);
      const landmarkKey = findKey(['LM landmark', 'LM Current Landmark', 'Landmark']);
      const stateKey = findKey(['LM Current State', 'State']);
      const poiNameKey = findKey(['LM POI Nick Name - Alert', 'LM POI Nick Name - DS']);
      const poiTypeKey = findKey(['LM POI Type', 'lm poi alert type']);

      let lastReportTime = Date.now();

      for (let i = 0; i < totalRows; i++) {
        const row = jsonData[i];
        if (!row) continue;

        const refNo = refKey ? cleanFormulaCell(row[refKey]) : '';
        const eventId = eventIdKey ? cleanFormulaCell(row[eventIdKey]) : '';
        const alertType = alertTypeKey ? cleanFormulaCell(row[alertTypeKey]) : '';

        // Skip empty child notification sub-rows (e.g., lm_name: "107-2", "107-3", "107-4")
        if (!refNo && !eventId && !alertType) continue;

        const subscriptionId = subIdKey ? cleanFormulaCell(row[subIdKey]) : '-';
        const { isoDate, time, displayDateTime, timestampMs, hour } = normalizeDateTime(createdAtKey ? row[createdAtKey] : '');
        const recordedAt = recordedAtKey ? cleanFormulaCell(row[recordedAtKey]) : '';

        const blackoutDurationMins = blackoutDurKey ? parseNum(row[blackoutDurKey]) : null;
        const haltDurationMins = haltDurKey ? parseNum(row[haltDurKey]) : null;
        const lmDurationHours = lmDurKey ? parseNum(row[lmDurKey]) : null;
        const lmDurationMins = lmDurationHours !== null ? Math.round(lmDurationHours * 60 * 10) / 10 : null;
        const etaElapsedMins = etaElapsedKey ? parseNum(row[etaElapsedKey]) : null;

        let effectiveDurationMins = null;
        if (blackoutDurationMins !== null) effectiveDurationMins = blackoutDurationMins;
        else if (haltDurationMins !== null) effectiveDurationMins = haltDurationMins;
        else if (lmDurationMins !== null) effectiveDurationMins = lmDurationMins;
        else if (etaElapsedMins !== null) effectiveDurationMins = etaElapsedMins;

        const districtRaw = (distDsKey ? cleanFormulaCell(row[distDsKey]) : '') || (distKey ? cleanFormulaCell(row[distKey]) : '');
        const district = districtRaw ? districtRaw.toUpperCase() : 'UNKNOWN';
        const godown = godownKey ? cleanFormulaCell(row[godownKey]) : '-';
        const origin = (originKey ? cleanFormulaCell(row[originKey]) : '') || godown || 'Unknown Origin';
        const destination = (destKey ? cleanFormulaCell(row[destKey]) : '') || 'Unknown Destination';
        const vehicleNo = vehicleKey ? cleanFormulaCell(row[vehicleKey]) : '-';
        const imei = imeiKey ? cleanFormulaCell(row[imeiKey]) : '-';
        const transporter = transporterKey ? cleanFormulaCell(row[transporterKey]) : '-';
        const driverName = driverNameKey ? cleanFormulaCell(row[driverNameKey]) : '-';
        const driverPhone = driverPhoneKey ? cleanFormulaCell(row[driverPhoneKey]) : '-';
        const tripLink = tripLinkKey ? cleanFormulaCell(row[tripLinkKey]) : '';
        const lrNumber = lrKey ? cleanFormulaCell(row[lrKey]) : '-';
        const landmark = landmarkKey ? cleanFormulaCell(row[landmarkKey]) : '';
        const vehicleState = stateKey ? cleanFormulaCell(row[stateKey]) : '';
        const poiName = poiNameKey ? cleanFormulaCell(row[poiNameKey]) : '';
        const poiType = poiTypeKey ? cleanFormulaCell(row[poiTypeKey]) : '';

        if (district && district !== 'UNKNOWN') uniqueDistricts.add(district);
        if (isoDate) uniqueTpDates.add(isoDate);

        processed.push({
          id: `${refNo || eventId || 'ALM'}_${i + 1}`,
          refNo: refNo || '-',
          eventId: eventId || refNo || `ROW_${i + 1}`,
          alertType: alertType || 'UnknownAlert',
          subscriptionId: subscriptionId || '-',
          createdAt: createdAtKey ? cleanFormulaCell(row[createdAtKey]) : '',
          date: isoDate,
          time,
          displayDateTime,
          timestampMs,
          hour,
          recordedAt,
          blackoutDurationMins,
          haltDurationMins,
          lmDurationMins,
          etaElapsedMins,
          effectiveDurationMins,
          district,
          godown: godown || '-',
          origin: origin || '-',
          destination: destination || '-',
          routeName: `${origin || '-'} -> ${destination || '-'}`,
          vehicleNo: vehicleNo || '-',
          imei: imei || '-',
          transporter: transporter || '-',
          driverName: driverName || '-',
          driverPhone: driverPhone || '-',
          tripLink,
          lrNumber: lrNumber || '-',
          landmark,
          vehicleState,
          poiName,
          poiType
        });

        if (i % 15000 === 0 || Date.now() - lastReportTime > 500) {
          lastReportTime = Date.now();
          const percent = 60 + Math.round((i / totalRows) * 38);
          self.postMessage({
            type: 'progress',
            percent,
            message: `Analyzing LM Alerts (${i.toLocaleString()} of ${totalRows.toLocaleString()} rows)...`
          });
        }
      }

      self.postMessage({ type: 'progress', percent: 99, message: 'Finalizing LM Alerts Data...' });
      self.postMessage({
        type: 'success',
        data: processed,
        filters: {
          uniqueDistricts: Array.from(uniqueDistricts).sort(),
          uniqueTpDates: Array.from(uniqueTpDates).sort()
        }
      });
      return;
    }

    if (activeReport === 'last-mile-insight') {
      const totalRows = jsonData.length;
      const keySet = new Set([...(firstHeadersRaw || []).map(h => String(h || '').trim()), ...Object.keys(jsonData[0] || {})]);
      const allKeys = Array.from(keySet).filter(k => k && !k.startsWith('__EMPTY'));
      const cleanHdr = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

      const findKey = (...candidates) => {
        const customList = (customAttributes && customAttributes[activeReport] && customAttributes[activeReport][candidates[0]]) || [];
        const allCands = [...customList, ...candidates];
        for (const c of allCands) {
          const tc = cleanHdr(c);
          const match = allKeys.find(k => cleanHdr(k) === tc);
          if (match) return match;
        }
        return null;
      };

      const cleanCell = (val) => {
        if (val === undefined || val === null) return '';
        let s = String(val).trim();
        if (s.startsWith('="') && s.endsWith('"')) s = s.slice(2, -1);
        else if (s.startsWith('=') && s.length > 1) s = s.slice(1).replace(/^"|"$/g, '');
        if (!s || s === 'NaN' || s === 'null' || s === 'undefined' || s === 'NaT') return '';
        return s.trim();
      };

      const parseNum = (val) => {
        if (val === undefined || val === null || val === '') return null;
        if (typeof val === 'number') return isNaN(val) ? null : val;
        const s = cleanCell(val);
        if (!s) return null;
        const n = parseFloat(s);
        return isNaN(n) ? null : n;
      };

      const toTimeStr = (val) => {
        if (val === undefined || val === null || val === '' || val === 'NaT') return '';
        if (typeof val === 'number') {
          const parsed = XLSX.SSF.parse_date_code(val);
          if (parsed) return `${String(parsed.H || 0).padStart(2, '0')}:${String(parsed.M || 0).padStart(2, '0')}`;
        }
        const s = cleanCell(val);
        const m = s.match(/(\d{1,2}:\d{2})/);
        if (m) return m[1].padStart(5, '0');
        return s.slice(0, 16);
      };

      const toDateStr = (val) => {
        if (!val || val === 'NaT') return '';
        if (typeof val === 'number') {
          const p = XLSX.SSF.parse_date_code(val);
          if (p && p.y) return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
        }
        const s = cleanCell(val);
        const iso = s.match(/(\d{4}-\d{2}-\d{2})/);
        if (iso) return iso[1];
        return s.split(' ')[0] || '';
      };

      const toMins = (hhmm) => {
        if (!hhmm || !hhmm.includes(':')) return null;
        const [h, m] = hhmm.split(':').map(Number);
        return isNaN(h) || isNaN(m) ? null : h * 60 + m;
      };

      const kRef = findKey('Reference Number', 'Delivery Challan Number', 'DC No', 'Reference No');
      const kDist = findKey('District', 'TP District', 'Godown District');
      const kGodown = findKey('GSCSCL Godown', 'Godown Name', 'Godown', 'Destination Godown');
      const kFps = findKey('FPS Name');
      const kFpsId = findKey('FPS ID', 'FPS id');
      const kAreaId = findKey('Area ID/FPS Name', 'FPS Area ID', 'Area ID');
      const kFpsPh = findKey('FPS Phone Number', 'FPS Phone');
      const kDrvPh = findKey('Driver Phone Number', 'Driver Phone', 'Transporter Phone');
      const kMon = findKey('DC Month', 'dc_month', 'Month');
      const kYr = findKey('DC Year', 'dc_year', 'Year');
      const kTrans = findKey('Transporter Name', 'Transporter', 'DSD Transporter Name');
      const kVeh = findKey('Vehicle Number User', 'Vehicle Number', 'Vehicle No');
      const kLr = findKey('LR Number', 'LR No', 'LR');
      const kQtyTon = findKey('Total DC Qty (Ton)', 'Total DC Qty(Ton)');
      const kQtyKg = findKey('Total DC Qty(Kg)', 'Total DC Qty');
      const kFlow = findKey('Current Flow', 'Flow');
      const kStatus = findKey('Current Status', 'Trip Status', 'Status');
      const kEpod = findKey('EPOD Status', 'EPOD status');
      const kCreated = findKey('Created At', 'DC Creation Date');
      const kAssign = findKey('Vehicle Assign Date Time');
      const kStart = findKey('Trip start date and time', 'time_of_start_trip', 'Start Trip Time');
      const kDeliv = findKey('update_deliver_date_time1', 'delivered_date_time', 'Time of Delivery');
      const kEnd = findKey('trip_end_datetime', 'Time of end trip');
      const kDestKm = findKey('Destination Aerial Distance');
      const kFpsRad = findKey('FPS Radius');
      const kGdKm = findKey('Godown Aerial Distance');
      const kGdRad = findKey('Godown Radius');
      const kImeiS = findKey('IMEI At Start', 'Start IMEI');
      const kImeiE = findKey('IMEI At End', 'End IMEI');
      const kLogin = findKey('Truck User Login Status');
      const kMembers = findKey('Verified Members Count', 'Verified Member Count');
      const kStartImg = findKey('Start Trip Image', 'Start Trip Photo');
      const kEpodImg = findKey('EPOD Image', 'End Trip Photo');
      const kEpodSig = findKey('EPOD Signature');
      const kSchMaster = findKey('Scheme Master Name', 'Scheme name', 'Scheme key/Name');
      const kComm = findKey('Commodity Name', 'Commodity');
      const kBags = findKey('No. of Bags/ Tin/Carton/Pouch', 'No. of Bags');
      const kBagWt = findKey('Bag/Tin/Carton/Pouch weight (in Kg)', 'Bag weight');

      const rawDcs = [];
      let cur = null;
      let lastPctTime = Date.now();
      const uniqueDistricts = new Set();
      const uniqueDcDates = new Set();

      const finalizeDc = (d) => {
        const schList = Array.from(d.schSet);
        const commEntries = Array.from(d.commMap.values());
        const topItems = commEntries.slice(0, 4).map(c => c.name + (c.kg ? ` ${Math.round(c.kg)}kg` : '')).join(', ');
        const itemsSummary = topItems + (commEntries.length > 4 ? ` +${commEntries.length - 4} more` : '');

        const cM = toMins(d.createdAt);
        const aM = toMins(d.assignTime);
        const sM = toMins(d.startTime);
        const dlM = toMins(d.deliveryTime);
        const assignLagMins = (cM !== null && aM !== null && aM >= cM) ? (aM - cM) : null;
        const transitMins = (sM !== null && dlM !== null && dlM >= sM) ? (dlM - sM) : null;

        const isDelivered = d.epodStatus.toUpperCase() === 'DELIVERED';
        const stage = isDelivered
          ? 'DELIVERED'
          : (!d.vehicle || d.flow === 'LM-Transporter' || d.curStatus === 'UNASSIGNED')
            ? 'UNASSIGNED'
            : (!d.startTime && !d.lrNumber)
              ? 'START_PENDING'
              : (d.curStatus.toLowerCase().startsWith('check_geofence_del'))
                ? 'AT_FPS_GEOFENCE'
                : 'IN_TRANSIT';

        let godownGeo = 'PENDING';
        if (d.godownKm !== null && d.godownRadiusKm !== null) {
          godownGeo = d.godownKm <= d.godownRadiusKm ? 'PASS' : 'OUTSIDE';
        } else if (d.startTime) {
          godownGeo = 'NO_GPS';
        }

        let fpsGeo = 'PENDING';
        if (d.destKm !== null && d.fpsRadiusKm !== null) {
          fpsGeo = d.destKm <= d.fpsRadiusKm ? 'PASS' : 'OUTSIDE';
        }

        const wideRadius = (d.fpsRadiusKm !== null && d.fpsRadiusKm > 0.5) || (d.godownRadiusKm !== null && d.godownRadiusKm > 0.5);
        const flags = [];
        if (stage === 'UNASSIGNED') flags.push('No Vehicle Assigned');
        if (stage === 'START_PENDING') flags.push(d.curStatus === 'check_geofence_org' ? 'At Godown Geofence' : 'Trip Start Pending');
        if (godownGeo === 'OUTSIDE') flags.push('Outside Godown Radius');
        if (fpsGeo === 'OUTSIDE') flags.push('Outside FPS Radius');
        if (stage === 'AT_FPS_GEOFENCE' && fpsGeo !== 'OUTSIDE') flags.push('FPS Geofence Check');
        if (d.flow === 'Trip Closure' && !d.endTime) flags.push('Trip Closure Pending');
        if (d.vehicle && !d.loginOk) flags.push('Driver Login NO');
        if (stage === 'DELIVERED' && d.verifiedMembers <= 0) flags.push('0 Verified Members');
        if (wideRadius) flags.push('Wide Radius Config (>0.5km)');

        rawDcs.push({
          id: d.refNo,
          refNo: d.refNo,
          district: d.district,
          godown: d.godown,
          fpsName: d.fpsName,
          fpsId: d.fpsId,
          areaId: d.areaId,
          fpsPhone: d.fpsPhone,
          driverPhone: d.driverPhone,
          monYr: d.monYr,
          dcDate: d.dcDate,
          transporter: d.transporter,
          vehicle: d.vehicle,
          lrNumber: d.lrNumber,
          qtyMt: d.qtyMt,
          flow: d.flow,
          curStatus: d.curStatus,
          epodStatus: d.epodStatus,
          createdAt: d.createdAt,
          assignTime: d.assignTime,
          startTime: d.startTime,
          deliveryTime: d.deliveryTime,
          endTime: d.endTime,
          assignLagMins,
          transitMins,
          destKm: d.destKm,
          fpsRadiusKm: d.fpsRadiusKm,
          godownKm: d.godownKm,
          godownRadiusKm: d.godownRadiusKm,
          godownGeo,
          fpsGeo,
          wideRadius,
          imeiOk: d.imeiOk,
          loginOk: d.loginOk,
          verifiedMembers: d.verifiedMembers,
          proofCount: d.proofCount,
          schemes: schList,
          schemeMt: [
            Number(d.schMt.PDS.toFixed(3)),
            Number(d.schMt.ICDS.toFixed(3)),
            Number(d.schMt.MDM.toFixed(3))
          ],
          commodities: commEntries,
          itemsSummary,
          stage,
          flags
        });
      };

      for (let i = 0; i < totalRows; i++) {
        const row = jsonData[i];
        const ref = kRef ? cleanCell(row[kRef]) : '';
        if (ref) {
          if (cur) finalizeDc(cur);
          const dist = kDist ? cleanCell(row[kDist]).toUpperCase() : 'UNKNOWN';
          const dcDate = kCreated ? toDateStr(row[kCreated]) : '';
          if (dist && dist !== 'UNKNOWN') uniqueDistricts.add(dist);
          if (dcDate) uniqueDcDates.add(dcDate);

          const rawTon = kQtyTon ? parseNum(row[kQtyTon]) : null;
          const rawKg = kQtyKg ? parseNum(row[kQtyKg]) : null;
          const qtyMt = rawTon !== null ? Number(rawTon.toFixed(3)) : (rawKg !== null ? Number((rawKg / 1000).toFixed(3)) : 0);

          const imeiS = kImeiS ? cleanCell(row[kImeiS]) : '';
          const imeiE = kImeiE ? cleanCell(row[kImeiE]) : '';
          const imeiOk = Boolean(imeiS && (!imeiE || imeiS === imeiE));
          const loginVal = kLogin ? cleanCell(row[kLogin]).toUpperCase() : '';
          const loginOk = loginVal === 'USER EXISTS' || loginVal === 'YES';
          const memVal = kMembers ? parseNum(row[kMembers]) : 0;

          const pCheck = (k) => {
            if (!k) return false;
            const v = cleanCell(row[k]);
            return v.toUpperCase() === 'YES' || v.toLowerCase().startsWith('http');
          };
          const proofCount = [kStartImg, kEpodImg, kEpodSig].filter(pCheck).length;

          const dKm = kDestKm ? parseNum(row[kDestKm]) : null;
          const fRad = kFpsRad ? parseNum(row[kFpsRad]) : null;
          const gKm = kGdKm ? parseNum(row[kGdKm]) : null;
          const gRad = kGdRad ? parseNum(row[kGdRad]) : null;
          const mStr = kMon ? cleanCell(row[kMon]) : '';
          const yStr = kYr ? cleanCell(row[kYr]) : '';

          cur = {
            refNo: ref,
            district: dist,
            godown: kGodown ? cleanCell(row[kGodown]) : '-',
            fpsName: kFps ? cleanCell(row[kFps]) : '-',
            fpsId: kFpsId ? cleanCell(row[kFpsId]) : '',
            areaId: kAreaId ? cleanCell(row[kAreaId]) : '',
            fpsPhone: kFpsPh ? cleanCell(row[kFpsPh]) : '',
            driverPhone: kDrvPh ? cleanCell(row[kDrvPh]) : '',
            monYr: (mStr && yStr) ? `${mStr}/${yStr}` : (mStr || yStr || ''),
            dcDate,
            transporter: kTrans ? cleanCell(row[kTrans]) : '',
            vehicle: kVeh ? cleanCell(row[kVeh]) : '',
            lrNumber: kLr ? cleanCell(row[kLr]) : '',
            qtyMt,
            flow: kFlow ? cleanCell(row[kFlow]) : '',
            curStatus: kStatus ? cleanCell(row[kStatus]) : '',
            epodStatus: (kEpod ? cleanCell(row[kEpod]) : '') || 'Pending',
            createdAt: kCreated ? toTimeStr(row[kCreated]) : '',
            assignTime: kAssign ? toTimeStr(row[kAssign]) : '',
            startTime: kStart ? toTimeStr(row[kStart]) : '',
            deliveryTime: kDeliv ? toTimeStr(row[kDeliv]) : '',
            endTime: kEnd ? toTimeStr(row[kEnd]) : '',
            destKm: dKm !== null ? Number(dKm.toFixed(3)) : null,
            fpsRadiusKm: fRad !== null ? Number(fRad.toFixed(3)) : null,
            godownKm: gKm !== null ? Number(gKm.toFixed(3)) : null,
            godownRadiusKm: gRad !== null ? Number(gRad.toFixed(3)) : null,
            imeiOk,
            loginOk,
            verifiedMembers: memVal ? Math.round(memVal) : 0,
            proofCount,
            schSet: new Set(),
            schMt: { PDS: 0, ICDS: 0, MDM: 0 },
            commMap: new Map()
          };
        }

        if (cur) {
          const sch = kSchMaster ? cleanCell(row[kSchMaster]).toUpperCase() : '';
          const normSch = sch.includes('ICDS') ? 'ICDS' : (sch.includes('MDM') || sch.includes('POSHAN') ? 'MDM' : (sch ? 'PDS' : ''));
          const comm = kComm ? cleanCell(row[kComm]) : '';
          const bags = (kBags ? parseNum(row[kBags]) : null) || 0;
          const wt = (kBagWt ? parseNum(row[kBagWt]) : null) || 0;
          const kg = bags * wt;
          if (normSch) {
            cur.schSet.add(normSch);
            cur.schMt[normSch] += kg / 1000;
          }
          if (comm) {
            const cKey = `${normSch || 'OTHER'}||${comm}`;
            const prev = cur.commMap.get(cKey) || { name: comm, scheme: normSch || 'OTHER', bags: 0, kg: 0 };
            prev.bags += bags;
            prev.kg += kg;
            cur.commMap.set(cKey, prev);
          }
        }

        if (i % 1000 === 0 && Date.now() - lastPctTime > 200) {
          lastPctTime = Date.now();
          const percent = 60 + Math.round((i / Math.max(totalRows, 1)) * 38);
          self.postMessage({ type: 'progress', percent, message: `Processing Last Mile Insights (${i.toLocaleString()} of ${totalRows.toLocaleString()} rows)...` });
        }
      }
      if (cur) finalizeDc(cur);

      self.postMessage({ type: 'progress', percent: 99, message: 'Finalizing Last Mile Insight Dashboard...' });
      self.postMessage({
        type: 'success',
        data: rawDcs,
        filters: {
          uniqueDistricts: Array.from(uniqueDistricts).sort(),
          uniqueTpDates: Array.from(uniqueDcDates).sort()
        }
      });
      return;
    }

    if (activeReport === 'lifting-against-allotment') {
      const totalRawRows = jsonData.length;
      if (totalRawRows === 0) {
        self.postMessage({ type: 'error', message: 'The uploaded file is empty (0 rows).' });
        return;
      }

      const keySet = new Set([...(firstHeadersRaw || []).map(h => String(h || '').trim()), ...Object.keys(jsonData[0] || {})]);
      const allKeys = Array.from(keySet).filter(k => k && !k.startsWith('__EMPTY'));
      const cleanHdr = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

      const findKey = (...candidates) => {
        const customList = (customAttributes && customAttributes[activeReport] && customAttributes[activeReport][candidates[0]]) || [];
        const allCands = [...customList, ...candidates];
        for (const c of allCands) {
          const tc = cleanHdr(c);
          const match = allKeys.find(k => cleanHdr(k) === tc);
          if (match) return match;
        }
        return null;
      };

      const cleanCell = (val) => {
        if (val === undefined || val === null) return '';
        let s = String(val).trim();
        if (s.startsWith('="') && s.endsWith('"')) s = s.slice(2, -1);
        else if (s.startsWith('=') && s.length > 1) s = s.slice(1).replace(/^"|"$/g, '');
        if (!s || s === 'NaN' || s === 'null' || s === 'undefined' || s === 'NaT') return '';
        return s.trim();
      };

      const parseNum = (val) => {
        if (val === undefined || val === null || val === '') return 0;
        if (typeof val === 'number') return isNaN(val) ? 0 : val;
        const s = cleanCell(val).replace(/,/g, '');
        if (!s) return 0;
        const n = parseFloat(s);
        return isNaN(n) ? 0 : n;
      };

      const toDateStr = (val) => {
        if (val === undefined || val === null || val === '' || val === 'NaT') return '';
        if (typeof val === 'number') {
          const p = XLSX.SSF.parse_date_code(val);
          if (p && p.y) return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
          return '';
        }
        const s = cleanCell(val);
        if (!s || s === '-' || s.toLowerCase() === 'hold' || s.toLowerCase() === 'na' || s.toLowerCase() === 'n/a') return '';
        const iso = s.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
        if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
        const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
        if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
        return '';
      };

      const kRef = findKey('Reference Number', 'Reference No', 'Ref No');
      const kFlow = findKey('Current Flow', 'Flow');
      const kRoId = findKey('RO ID', 'ro_id', 'RO Id');
      const kRoNo = findKey('RO Number', 'ro_number', 'RO No');
      const kRoDate = findKey('RO Date', 'ro_date');
      const kRoLeft = findKey('RO Quantity Left', 'RO Qty Left', 'ro_qty_left');
      const kRoMonth = findKey('ro_month', 'RO Month', 'Month');
      const kRoYear = findKey('ro_year', 'RO Year', 'Year');
      const kTpNo = findKey('TP Number', 'tp_number', 'TP No');
      const kTpDate = findKey('TP date', 'TP Date', 'tp_date', 'TP Creation Date');
      const kTpTime = findKey('TP Time', 'tp_time');
      const kTpMode = findKey('TP Creation Mode', 'tp_creation_mode');
      const kDist = findKey('District', 'district_name', 'TP District');
      const kSrcGd = findKey('Source Godown', 'Source Location', 'src_godown');
      const kDestGd = findKey('Destination Godown', 'Destination Location', 'GSCSCL Godown', 'dest_godown');
      const kComm = findKey('Commodity', 'commodity_name');
      const kTotalRoQty = findKey('Total RO Quantity(MT)', 'Total RO Quantity (MT)', 'Total RO Qty(MT)', 'Total RO Qty (MT)', 'Total RO Quantity');
      const kTrans = findKey('Transporter Name', 'Transporter');
      const kVeh = findKey('Vehicle Number', 'Vehicle No');
      const kNetWt = findKey('Net Weight', 'Net Wt');
      const kIndentQty = findKey('Indent Quantity Allocated(MT)', 'Indent Quantity Allocated (MT)', 'Indent Qty Allocated(MT)');
      const kFinalQty = findKey('Final Quantity Allocated', 'Final Quantity Allocated(MT)', 'Final Qty Allocated');
      const kBags = findKey('No. of Bags/ Tin/Carton/Pouch', 'No of Bags', 'Bags', 'No. of Bags');
      const kEpodStatus = findKey('EPOD status', 'EPOD Status');
      const kEpodDate = findKey('EPOD Date', 'epod_date');

      let cancelRemoved = 0;
      let blankTpDateRemoved = 0;
      const cleanedRows = [];
      const uniqueDistricts = new Set();
      const uniqueTpDates = new Set();

      for (let i = 0; i < totalRawRows; i++) {
        const row = jsonData[i];
        const refNo = kRef ? cleanCell(row[kRef]) : '';

        // Clean rule 1: Exclude Reference Number containing _cancel (case-insensitive)
        if (refNo && refNo.toLowerCase().includes('_cancel')) {
          cancelRemoved++;
          continue;
        }

        // Clean rule 2: Exclude blank / invalid TP date rows
        const rawTpDateVal = kTpDate ? row[kTpDate] : '';
        const tpDate = toDateStr(rawTpDateVal);
        if (!tpDate) {
          blankTpDateRemoved++;
          continue;
        }

        const districtRaw = kDist ? cleanCell(row[kDist]) : '';
        const district = districtRaw || 'UNKNOWN';
        const commodity = (kComm ? cleanCell(row[kComm]) : '') || 'UNKNOWN';
        const roId = kRoId ? cleanCell(row[kRoId]) : '';
        const roNumber = kRoNo ? cleanCell(row[kRoNo]) : '';
        const roMonthRaw = kRoMonth ? cleanCell(row[kRoMonth]) : '';
        const roMonth = roMonthRaw && !isNaN(Number(roMonthRaw)) ? String(parseInt(Number(roMonthRaw), 10)) : roMonthRaw;
        const roYearRaw = kRoYear ? cleanCell(row[kRoYear]) : '';
        const roYear = roYearRaw && !isNaN(Number(roYearRaw)) ? String(parseInt(Number(roYearRaw), 10)) : roYearRaw;

        if (district !== 'UNKNOWN') uniqueDistricts.add(district);
        uniqueTpDates.add(tpDate);
        const commLow = commodity.toLowerCase();
        const grainGroup = commLow.includes('wheat') ? 'wheat' : (commLow.includes('rice') ? 'rice' : 'other');

        cleanedRows.push({
          id: i + 1,
          refNo: refNo || `ROW-${i + 1}`,
          currentFlow: kFlow ? cleanCell(row[kFlow]) : '',
          roId: roId || 'N/A',
          roNumber: roNumber || 'N/A',
          grainGroup,
          roDate: kRoDate ? (toDateStr(row[kRoDate]) || cleanCell(row[kRoDate])) : 'N/A',
          roMonth: roMonth || 'N/A',
          roYear: roYear || 'N/A',
          tpNumber: kTpNo ? (cleanCell(row[kTpNo]) || 'N/A') : 'N/A',
          tpDate,
          tpTime: kTpTime ? cleanCell(row[kTpTime]) : '',
          tpCreationMode: kTpMode ? cleanCell(row[kTpMode]) : 'N/A',
          district,
          sourceGodown: kSrcGd ? (cleanCell(row[kSrcGd]) || 'N/A') : 'N/A',
          destinationGodown: kDestGd ? (cleanCell(row[kDestGd]) || 'N/A') : 'N/A',
          commodity,
          transporterName: kTrans ? (cleanCell(row[kTrans]) || 'N/A') : 'N/A',
          vehicleNumber: kVeh ? (cleanCell(row[kVeh]) || 'N/A') : 'N/A',
          totalRoQty: kTotalRoQty ? parseNum(row[kTotalRoQty]) : 0,
          roQtyLeft: kRoLeft ? parseNum(row[kRoLeft]) : 0,
          netWeight: kNetWt ? parseNum(row[kNetWt]) : 0,
          indentQtyAllocated: kIndentQty ? parseNum(row[kIndentQty]) : 0,
          finalQtyAllocated: kFinalQty ? parseNum(row[kFinalQty]) : 0,
          bagsCount: kBags ? Math.round(parseNum(row[kBags])) : 0,
          epodStatus: kEpodStatus ? (cleanCell(row[kEpodStatus]) || 'PENDING') : 'PENDING',
          epodDate: kEpodDate ? (toDateStr(row[kEpodDate]) || cleanCell(row[kEpodDate])) : ''
        });

        if (i % 1000 === 0) {
          self.postMessage({ type: 'progress', value: Math.round((i / totalRawRows) * 85), status: `Cleaning First Mile TP rows (${i}/${totalRawRows})...` });
        }
      }

      if (cleanedRows.length === 0) {
        self.postMessage({
          type: 'error',
          message: `No valid rows remained after cleaning: ${cancelRemoved} "_cancel" rows and ${blankTpDateRemoved} blank TP Date rows were excluded out of ${totalRawRows} total rows.`
        });
        return;
      }

      cleanedRows[0]._cleanMeta = {
        totalRawRows,
        cancelRemoved,
        blankTpDateRemoved,
        validRows: cleanedRows.length
      };

      self.postMessage({ type: 'progress', value: 96, status: 'Finalizing Lifting Against Allotment Analytics...' });
      self.postMessage({
        type: 'success',
        data: cleanedRows,
        filters: {
          uniqueDistricts: Array.from(uniqueDistricts).sort(),
          uniqueTpDates: Array.from(uniqueTpDates).sort()
        }
      });
      return;
    }



    let lmDist = '';
    let lmRefNo = '';
    let lmLrNo = '';
    let lmFpsArea = '';
    let lmFpsId = '';
    let lmFpsName = '';
    let lmTransporter = '';

    const lmDistrictKey = resolveKey('District', 'TP District', 'Godown District', 'district_name', 'district');
    const lmRefNoKey = resolveKey('Reference Number', 'Reference No', 'Ref No');
    const lmEpodStatusKey = resolveKey('EPOD Status');
    const lmLrNoKey = resolveKey('LR Number', 'LR No', 'LR No.', 'lr_number', 'lr_no', 'LR', 'LR NO', 'LR NO.', 'lr', 'LR#', 'trip_id', 'trip_no', 'Trip ID', 'Trip No', 'Trip Number', 'trip_number', 'LR_Number', 'LR_No', 'lr_num');
    const lmDcMonthKey = resolveKey('DC Month');
    const lmDcDateKey = resolveKey('DC Creation Date');
    const lmGodownKey = resolveKey('GSCSCL Godown', 'Godown Name', 'Godown', 'Destination Godown', 'Destination Name', 'Destination', 'Taluka Godown', 'Taluka', 'Taluka Name', 'Lifting Location Name', 'Lifting Location', 'godown_name', 'godown', 'dest_loc', 'dest_name', 'dest_godown');
    const lmTripStatusKey = resolveKey('Trip Status', 'Current Status', 'Driver Status', 'Trip State', 'Stage', 'Delivery Status', 'Trip Current Status');
    const lmTripEndTimeKey = resolveKey('trip_end_datetime', 'Trip End Datetime', 'Trip End Date Time', 'trip_end_date_time', 'end_trip_datetime', 'End Trip Date Time', 'End Trip Date', 'Trip End Time', 'end_trip_time', 'End Date Time', 'Trip End');
    const lmTransporterKey = resolveKey('Transporter Name', 'Transporter', 'DSD Transporter Name');

    const fmRefKey = resolveKey('Reference No', 'Reference Number');
    const fmTpDateKey = resolveKey('TP date', 'TP Date', 'tp_date', 'TP Creation Date', 'tp date ', 'Created At', 'Date');
    const fmEpodDateKey = resolveKey('EPOD Date');
    const fmEpodStatusKey = resolveKey('EPOD status', 'EPOD Status');
    const fmDistrictKey = resolveKey('District');
    const fmDestLocKey = resolveKey('Destination Godown');
    const fmTransporterKey = resolveKey('Transporter Name', 'Transporter', 'DSD Transporter Name');
    {

    const tripEndAliases = [
       'trip_end_datetime', 'Trip End Datetime', 'Trip End Date Time', 'trip_end_date_time', 
       'end_trip_datetime', 'End Trip Date Time', 'End Trip Date', 'Trip End Time', 'end_trip_time', 
       'End Date Time', 'Trip End'
    ];
    const cleanTripAliases = tripEndAliases.map(a => String(a).toLowerCase().replace(/[^a-z0-9]/g, ''));
    const fileHasTripEndCol = (firstHeadersRaw || []).some(h => 
       cleanTripAliases.includes(String(h || '').toLowerCase().replace(/[^a-z0-9]/g, ''))
    ) || (jsonData.length > 0 && [jsonData[0]].some(r => 
       Object.keys(r).some(k => cleanTripAliases.includes(String(k || '').toLowerCase().replace(/[^a-z0-9]/g, '')))
    ));

    let liftRefKey = resolveKey('Reference Number', 'Reference No', 'Ref No');
    let liftDistKey = resolveKey('District', 'TP District');
    let liftVehKey = resolveKey('Vehicle Number', 'Vehicle No');
    let liftModeKey = resolveKey('TP Creation Mode', 'created_from');
    let liftQtyKey = resolveKey('Final Quantity Allocated', 'TP Qty (MT)', 'TP Qty', 'Net Weight', 'Lifted Qty', 'Qty (MT)', 'Quantity');
    let liftDriverStatusKey = resolveKey('Driver Status');
    let liftEpodStatusKey = resolveKey('EPOD status');
    let liftCommodityKey = resolveKey('Commodity', 'Commodity Name', 'Commodity ID/Name', 'Item Name', 'item', 'Item', 'Commodity_Name', 'commodity_name');
    let liftStartPhotoKey = resolveKey('Start Trip Photo', 'Start Trip Image', 'Start Photo', 'start_trip_image', 'start_trip_photo', 'Start Image');
    let liftEndPhotoKey = resolveKey('End Trip Photo', 'End Trip Image', 'End Trip Image - EPOD', 'EPOD Photo', 'EPOD Image', 'Delivered Photo', 'Delivered Image', 'end_trip_photo', 'end_trip_image');
    let lastFmVehicleNo = '';
    let lastProgressTime = Date.now();
    const totalCount = jsonData.length;
    jsonData.forEach((row, rowIndex) => {
      if (rowIndex % 1000 === 0 && Date.now() - lastProgressTime > 200) {
        lastProgressTime = Date.now();
        const p = 60 + Math.round((rowIndex / totalCount) * 35);
        self.postMessage({ type: 'progress', percent: p, message: `Processing ${rowIndex.toLocaleString()} of ${totalCount.toLocaleString()} rows...` });
      }

      if (activeReport === 'penalty-epod') {
         const refNoStr = String(getVal(row, 'Reference Number') || getVal(row, 'Reference No') || '').trim();
         const currentDcNo = String(getVal(row, 'DC No.', 'DC No') || '').trim();
         
         if (refNoStr === '' && currentDcNo !== '') {
             if (processed.length > 0) {
                 const prev = processed[processed.length - 1];
                 if (prev.dcNo) {
                     prev.dcNo += ', ' + currentDcNo;
         } else {
                     prev.dcNo = currentDcNo;
                 }
             }
             return;
         }
         
         const penaltyHoursRaw = getVal(row, 'Penalty Hours');
         let penaltyHours = 16;
         if (penaltyHoursRaw !== undefined && penaltyHoursRaw !== null && penaltyHoursRaw !== '') {
            penaltyHours = Number(penaltyHoursRaw) || 16;
         }

         const startTripRaw = getVal(row, 'Start_Trip', 'Start Trip', 'start trip');
         const endTripRaw = getVal(row, 'end_trip', 'End_Trip', 'End Trip', 'end trip');
         
         const formatPenaltyTime = (t) => {
             if (t === undefined || t === null || t === '') return '';
             if (typeof t === 'number') {
                 const parsed = XLSX.SSF.parse_date_code(t);
                 return `${parsed.y}-${String(parsed.m).padStart(2,'0')}-${String(parsed.d).padStart(2,'0')} ${String(parsed.H).padStart(2,'0')}:${String(parsed.M).padStart(2,'0')}`;
             }
             return String(t);
         };

         const startTripStr = formatPenaltyTime(startTripRaw);
         const endTripStr = formatPenaltyTime(endTripRaw);
         
         let totalTime = '';
         let finalPenalty = '';
         
         if (startTripRaw === '' || endTripRaw === '' || startTripRaw === undefined || endTripRaw === undefined) {
             totalTime = '';
             finalPenalty = '';
         } else if (typeof startTripRaw === 'number' && typeof endTripRaw === 'number') {
             if (endTripRaw < startTripRaw) {
                 totalTime = 'Time Error';
                 finalPenalty = 'Time Error';
             } else {
                 const diffDays = endTripRaw - startTripRaw;
                 const diffHours = diffDays * 24;
                 totalTime = diffHours;
                 
                 if (diffHours > penaltyHours) {
                     const extraHours = Math.ceil(diffHours - penaltyHours);
                     finalPenalty = extraHours * 2000;
         } else {
                     finalPenalty = 0;
                 }
             }
         } else {
            const dStart = new Date(startTripStr);
            const dEnd = new Date(endTripStr);
            if (!isNaN(dStart.getTime()) && !isNaN(dEnd.getTime())) {
                if (dEnd < dStart) {
                   totalTime = 'Time Error';
                   finalPenalty = 'Time Error';
        } else {
                   const diffHours = (dEnd.getTime() - dStart.getTime()) / (1000 * 60 * 60);
                   totalTime = diffHours;
                   if (diffHours > penaltyHours) {
                       const extraHours = Math.ceil(diffHours - penaltyHours);
                       finalPenalty = extraHours * 2000;
           } else {
                       finalPenalty = 0;
                   }
                }
            } else {
                totalTime = 'Data Error';
                finalPenalty = 'Data Error';
            }
         }

         processed.push({ ...row, ...extractDynamicColumns(row),
           refNo: refNoStr,
           penaltyHours: penaltyHours,
           startTripStr: startTripStr,
           endTripStr: endTripStr,
           dcNo: currentDcNo,
           totalTime: totalTime,
           finalPenalty: finalPenalty,
           isSubtotal: false,
           district: 'Penalty Data',
           sortKey: refNoStr
         });
         return;
      }

      if (activeReport === 'ro-allocation-dsm') {
         if (rowContainsCancel(row)) return;
         const roIdVal = getVal(row, 'RO ID');
         const roNumVal = getVal(row, 'RO Number');
         if (!roIdVal && !roNumVal) return;

         const _roDist = getVal(row, 'district_name') || getVal(row, 'District') || '';
         if (_roDist) uniqueDistricts.add(String(_roDist).trim());
         const dateRaw = getVal(row, 'TP date', 'TP Date') || getVal(row, 'Created At') || getVal(row, 'Pick Up Date') || getVal(row, 'Lifting Target Date') || getVal(row, 'RO date');
         if (dateRaw) {
             const dtStr = formatExcelDate(dateRaw);
             if (dtStr) uniqueTpDates.add(dtStr);
         }
         
         processed.push({
            ...row,
            district: getVal(row, 'district_name') || getVal(row, 'District') || '',
            roId: getVal(row, 'RO ID') || '',
            roNumber: getVal(row, 'RO Number') || '',
            refNo: getVal(row, 'Reference Number') || getVal(row, 'Reference No') || '',
            destLoc: getVal(row, 'Destination Godown') || '',
            targetQty: getVal(row, 'Lifting Target Qty Allocated') || 0,
            finalQty: getVal(row, 'final_quan_allocated_obj') || 0,
            tpDate: formatExcelDate(dateRaw),
            createDate: formatExcelDate(dateRaw),
            createMonth: formatExcelDate(dateRaw) ? (function(d){ return d.toLocaleString('default', { month: 'short' }) + ' ' + d.getFullYear() })(new Date(formatExcelDate(dateRaw))) : '',
            isSubtotal: false
         });
         return;
      }

      if (activeReport === 'first-mile-epod') {
         const refNoStr = fmRefKey && row[fmRefKey] !== undefined ? String(row[fmRefKey]).trim() : '';
         if (refNoStr.toLowerCase().includes('_cancel') || rowContainsCancel(row)) return;
         
         const tpDateRaw = fmTpDateKey ? row[fmTpDateKey] : undefined;
         if (tpDateRaw === undefined || tpDateRaw === null || String(tpDateRaw).trim() === '') return;
         
         const dtStr = formatExcelDate(tpDateRaw);
         if (dtStr) uniqueTpDates.add(dtStr);

         const district = (fmDistrictKey && row[fmDistrictKey] !== undefined ? String(row[fmDistrictKey]).trim() : '') || 'Unknown';
         if (district) uniqueDistricts.add(district);

         const epodDateRaw = fmEpodDateKey ? row[fmEpodDateKey] : undefined;
         const epodStatusVal = fmEpodStatusKey && row[fmEpodStatusKey] !== undefined ? String(row[fmEpodStatusKey]).toUpperCase().trim() : '';
         const isCompleted = (epodDateRaw !== undefined && epodDateRaw !== null && String(epodDateRaw).trim() !== '') || epodStatusVal === 'COMPLETED' || epodStatusVal === 'DELIVERED';

         const destLoc = fmDestLocKey && row[fmDestLocKey] !== undefined ? String(row[fmDestLocKey]).trim() : '';
         const transporter = fmTransporterKey && row[fmTransporterKey] !== undefined ? String(row[fmTransporterKey]).trim() : '';

         processed.push({ ...row, ...extractDynamicColumns(row),
           district: district,
           destLoc: destLoc,
           transporter: transporter,
           transporterName: transporter,
           tpDate: dtStr,
           status: isCompleted ? 'Completed' : 'Pending',
           epodComplete: isCompleted ? 1 : 0,
           epodPending: isCompleted ? 0 : 1,
           trips: isCompleted ? 0 : 1,
           totalTps: 1,
           _ref: refNoStr
         });
         return;
      }

      if (false && activeReport === 'first-mile-epod') {
         const refNoStr = String(getVal(row, 'Reference No') || getVal(row, 'Reference Number') || '');
         if (refNoStr.toLowerCase().includes('_cancel') || rowContainsCancel(row)) return;
         
         if (getVal(row, 'TP date') === undefined || getVal(row, 'TP date') === null || String(getVal(row, 'TP date')).trim() === '') return;
         
         const tpDateRaw = getVal(row, 'TP date');
         if (tpDateRaw) {
             const dtStr = formatExcelDate(tpDateRaw);
             if (dtStr) uniqueTpDates.add(dtStr);
         }

         const epodDateRaw = getVal(row, 'EPOD Date');
         const epodStatusVal = String(getVal(row, 'EPOD status') || '').toUpperCase().trim();
         const isCompleted = (epodDateRaw !== undefined && epodDateRaw !== null && String(epodDateRaw).trim() !== '') || epodStatusVal === 'COMPLETED' || epodStatusVal === 'DELIVERED';

         processed.push({ ...row, ...extractDynamicColumns(row),
           district: getVal(row, 'District') || '',
           destLoc: getVal(row, 'Destination Godown') || '',
           transporter: getVal(row, 'Transporter Name', 'Transporter', 'DSD Transporter Name') || '',
           transporterName: getVal(row, 'Transporter Name', 'Transporter', 'DSD Transporter Name') || '',
           tpDate: formatExcelDate(getVal(row, 'TP date')),
           status: isCompleted ? 'Completed' : 'Pending',
           epodComplete: isCompleted ? 1 : 0,
           epodPending: isCompleted ? 0 : 1,
           trips: isCompleted ? 0 : 1,
           totalTps: 1,
           _ref: refNoStr
         });
         return;
      }

      if (activeReport === 'last-mile-epod') {
         let district = (lmDistrictKey && row[lmDistrictKey] !== undefined ? String(row[lmDistrictKey]).trim() : '') || 'Unknown';
         if (!district) return;

         const godownName = lmGodownKey && row[lmGodownKey] !== undefined ? String(row[lmGodownKey]).trim() : '';

         // Precise normalization: Never mix Ahmedabad and Ahmedabad City
         const cleanDist = district.toLowerCase().replace(/[^a-z0-9]/g, '');
         const cleanGodown = godownName.toLowerCase().replace(/[^a-z0-9]/g, '');
         if (cleanGodown.startsWith('ahmedabadcity') || cleanDist === 'ahmedabadcity') {
            district = 'AHMEDABAD CITY';
         } else if (cleanDist === 'ahmedabad') {
            district = 'AHMEDABAD';
         }

         const refNo = lmRefNoKey && row[lmRefNoKey] !== undefined ? String(row[lmRefNoKey]).trim() : '';
         const hasRef = refNo.length > 0;

         const statusRaw = lmEpodStatusKey && row[lmEpodStatusKey] !== undefined ? String(row[lmEpodStatusKey]).trim() : '(blank)';
         const epodStatus = statusRaw.toUpperCase();
         const isComplete = epodStatus === 'DELIVERED' || epodStatus === 'COMPLETED';
         const lrNo = lmLrNoKey && row[lmLrNoKey] !== undefined ? String(row[lmLrNoKey]).trim() : '';

         let dcMonth = lmDcMonthKey && row[lmDcMonthKey] !== undefined ? String(row[lmDcMonthKey]).trim() : '';
         const dcDate = lmDcDateKey && row[lmDcDateKey] !== undefined ? formatExcelDate(row[lmDcDateKey]) : '';
         if (!dcMonth && dcDate && dcDate.length >= 7) {
            dcMonth = dcDate.substring(0, 7);
         }

         if (dcMonth) uniqueDcMonths.add(dcMonth);
         if (dcDate) uniqueDcDates.add(dcDate);
         uniqueEpodStatuses.add(statusRaw || '(blank)');
         uniqueDistricts.add(district);

         if (lrNo && lrNo !== 'null' && lrNo !== 'undefined' && lrNo !== '-' && lrNo !== '0' && lrNo.toLowerCase() !== '(blank)') {
            uniqueLrNumbers.add(lrNo);
         }
         const transporter = lmTransporterKey && row[lmTransporterKey] !== undefined ? String(row[lmTransporterKey]).trim() : '';

         const rawTripStatus = lmTripStatusKey && row[lmTripStatusKey] !== undefined ? String(row[lmTripStatusKey]).trim() : '';
         const cleanTripStatus = rawTripStatus.toLowerCase();

         const rawTripEndTime = lmTripEndTimeKey ? row[lmTripEndTimeKey] : undefined;
         let hasTripEndTime = false;
         if (rawTripEndTime !== undefined && rawTripEndTime !== null) {
            const strEndTime = String(rawTripEndTime).trim().toLowerCase();
            if (strEndTime !== '' && strEndTime !== 'nat' && strEndTime !== 'null' && strEndTime !== '(blank)' && strEndTime !== '-' && strEndTime !== 'none' && strEndTime !== 'undefined') {
               hasTripEndTime = true;
            }
         }

         let isActiveTrip = 0;
         let isClosedTrip = 0;

         if (fileHasTripEndCol) {
            if (hasTripEndTime) {
               isClosedTrip = 1;
            } else {
               isActiveTrip = 1;
            }
         } else if (cleanTripStatus.includes('transit') || cleanTripStatus.includes('lm-transp') || cleanTripStatus.startsWith('start') || cleanTripStatus === 'active' || cleanTripStatus === 'running' || cleanTripStatus === 'open') {
            isActiveTrip = 1;
         } else if (cleanTripStatus.startsWith('end') || cleanTripStatus.includes('clos') || cleanTripStatus.includes('deliver') || cleanTripStatus.includes('complet')) {
            isClosedTrip = 1;
         } else if (isComplete) {
            isClosedTrip = 1;
         } else {
            isActiveTrip = 1;
         }

         processed.push({ ...row, ...extractDynamicColumns(row),
           district: district,
           godown: godownName,
           godownName: godownName,
           transporter: transporter,
           transporterName: transporter,
           deliveryChallan: hasRef ? 1 : 0,
           lrNo: lrNo,
           lrNumber: lrNo,
           tripStatus: rawTripStatus || (isClosedTrip ? 'Closed' : 'Active'),
           isActiveTrip: isActiveTrip,
           isClosedTrip: isClosedTrip,
           totalTripCount: 1,
           epodComplete: (hasRef && isComplete) ? 1 : 0,
           epodPending: (hasRef && !isComplete) ? 1 : 0,
           dcMonth: dcMonth,
           dcCreationDate: dcDate,
           epodStatusRaw: statusRaw || '(blank)'
         });
         return;
      }

      if (false && activeReport === 'last-mile-epod') {
         const district = String(getVal(row, 'District', 'TP District', 'Godown District', 'district_name', 'district') || '').trim() || 'Unknown';
         if (!district) return;

         const refNo = String(getVal(row, 'Reference Number') || getVal(row, 'Reference No') || getVal(row, 'Ref No') || '').trim();
         // if (refNo.toLowerCase().includes('_cancel')) return;
         const hasRef = refNo.length > 0;

         const epodStatus = String(getVal(row, 'EPOD Status') || '').toUpperCase().trim();
         const isComplete = epodStatus === 'DELIVERED' || epodStatus === 'COMPLETED';
          const lrNo = String(getVal(row, 'LR Number', 'LR No', 'LR No.', 'lr_number', 'lr_no', 'LR', 'LR NO', 'LR NO.', 'lr', 'LR#', 'trip_id', 'trip_no', 'Trip ID', 'Trip No', 'Trip Number', 'trip_number', 'LR_Number', 'LR_No', 'lr_num') || '').trim();
         
         let dcMonth = getVal(row, 'DC Month') !== undefined ? String(getVal(row, 'DC Month')).trim() : '';
         const dcDate = getVal(row, 'DC Creation Date') !== undefined ? formatExcelDate(getVal(row, 'DC Creation Date')) : '';
          if (!dcMonth && dcDate && dcDate.length >= 7) {
             dcMonth = dcDate.substring(0, 7);
          }
         const statusRaw = String(getVal(row, 'EPOD Status') || '(blank)').trim() || '(blank)';

         if (dcMonth) uniqueDcMonths.add(dcMonth);

         const godownName = String(getVal(row, 'GSCSCL Godown', 'Godown Name', 'Godown', 'Destination Godown', 'Lifting Location Name', 'godown_name', 'godown', 'Taluka Godown') || '').trim();

         const rawTripStatus = String(
            getVal(row, 'Trip Status', 'Current Status', 'Driver Status', 'Trip State', 'Stage', 'Delivery Status', 'Trip Current Status') || ''
         ).trim();
         
         const cleanTripStatus = rawTripStatus.toLowerCase();
          const rawTripEndTime = getVal(row, 'trip_end_datetime', 'Trip End Datetime', 'Trip End Date Time', 'trip_end_date_time', 'end_trip_datetime', 'End Trip Date Time', 'End Trip Date', 'Trip End Time', 'end_trip_time', 'End Date Time', 'Trip End');
          let hasTripEndTime = false;
          let isTripEndTimePresent = false;
          if (rawTripEndTime !== undefined && rawTripEndTime !== null) {
             const strEndTime = String(rawTripEndTime).trim().toLowerCase();
             isTripEndTimePresent = true;
             if (strEndTime !== '' && strEndTime !== 'nat' && strEndTime !== 'null' && strEndTime !== '(blank)' && strEndTime !== '-' && strEndTime !== 'none' && strEndTime !== 'undefined') {
                hasTripEndTime = true;
             }
          }
         let isActiveTrip = 0;
         let isClosedTrip = 0;

         if (fileHasTripEndCol) {
             if (hasTripEndTime) {
                isClosedTrip = 1;
             } else {
                isActiveTrip = 1;
             }
          } else if (cleanTripStatus.includes('transit') || cleanTripStatus.includes('lm-transp') || cleanTripStatus.startsWith('start') || cleanTripStatus === 'active' || cleanTripStatus === 'running' || cleanTripStatus === 'open') {
            isActiveTrip = 1;
         } else if (cleanTripStatus.startsWith('end') || cleanTripStatus.includes('clos') || cleanTripStatus.includes('deliver') || cleanTripStatus.includes('complet')) {
            isClosedTrip = 1;
         } else {
            for (const key in row) {
               const valStr = String(row[key] || '').trim().toLowerCase();
               if (valStr === 'end' || valStr.startsWith('end trip') || valStr.startsWith('trip closu') || valStr === 'closed' || valStr === 'completed') {
                  isClosedTrip = 1;
                  break;
               } else if (valStr.startsWith('lm-transp') || valStr.includes('in-transit') || valStr.includes('in transit')) {
                  isActiveTrip = 1;
                  break;
               }
            }
            if (!isActiveTrip && !isClosedTrip) {
               if (isComplete) {
                  isClosedTrip = 1;
       } else {
                  isActiveTrip = 1;
               }
            }
         }
         if (dcDate) uniqueDcDates.add(dcDate);
         uniqueEpodStatuses.add(statusRaw);

         processed.push({ ...row, ...extractDynamicColumns(row),
           district: getVal(row, 'District') || '',
           godown: godownName,
           godownName: godownName,
           transporter: getVal(row, 'Transporter Name', 'Transporter', 'DSD Transporter Name') || '',
           transporterName: getVal(row, 'Transporter Name', 'Transporter', 'DSD Transporter Name') || '',
           deliveryChallan: hasRef ? 1 : 0,
            lrNo: lrNo,
            lrNumber: lrNo,
           tripStatus: rawTripStatus || (isClosedTrip ? 'Closed' : 'Active'),
           isActiveTrip: isActiveTrip,
           isClosedTrip: isClosedTrip,
           totalTripCount: 1,
           epodComplete: (hasRef && isComplete) ? 1 : 0,
           epodPending: (hasRef && !isComplete) ? 1 : 0,
           dcMonth: dcMonth,
           dcCreationDate: dcDate,
           epodStatusRaw: statusRaw
         });
         return;
      }
      
      if (activeReport === 'last-mile-commodity') {
         let district = String(getVal(row, 'District') || '').trim();
         let refNo = String(getVal(row, 'Reference Number') || '').trim();
         
         const commodity = String(getVal(row, 'Commodity') || '').trim();
         const schemeName = String(getVal(row, 'Scheme name') || getVal(row, 'Scheme Name') || getVal(row, 'Scheme key/Name') || '').trim();
         
         if (!district && !refNo && !commodity && !schemeName) {
             return; 
         }
         
         const isFirstRowOfDC = Boolean(refNo);
         
         if (district) lmDist = district; else district = lmDist;
         if (refNo) lmRefNo = refNo; else refNo = lmRefNo;
         
         let lrNo = String(getVal(row, 'LR Number') || '').trim();
         const isFirstRowOfLR = Boolean(lrNo);
         if (lrNo) lmLrNo = lrNo; else lrNo = lmLrNo;
         
         let fpsAreaId = String(getVal(row, 'FPS Area ID') || '').trim();
         if (fpsAreaId) lmFpsArea = fpsAreaId; else fpsAreaId = lmFpsArea;
         
         let fpsId = String(getVal(row, 'FPS id') || '').trim();
         if (fpsId) lmFpsId = fpsId; else fpsId = lmFpsId;
         
         let fpsName = String(getVal(row, 'FPS Name') || '').trim();
         if (fpsName) lmFpsName = fpsName; else fpsName = lmFpsName;
         
         let transporterName = String(getVal(row, 'Transporter Name') || '').trim();
         if (transporterName) lmTransporter = transporterName; else transporterName = lmTransporter;
         
         const qtyRaw = getVal(row, 'Quantity') || 0;
         const qty = Number(qtyRaw) || 0;
         
         let distance = 0;
         if (distanceMap && lrNo && distanceMap[lrNo.toLowerCase()] !== undefined) {
             distance = distanceMap[lrNo.toLowerCase()];
         }
         
         row['District'] = district;
         row['Reference Number'] = refNo;
         row['LR Number'] = lrNo;
         row['FPS Area ID'] = fpsAreaId;
         row['FPS id'] = fpsId;
         row['FPS Name'] = fpsName;
         row['Transporter Name'] = transporterName;

         processed.push({ ...row, ...extractDynamicColumns(row),
           district: getVal(row, 'District') || '',
           refNo: refNo,
           lrNo: lrNo,
           fpsAreaId: fpsAreaId,
           fpsId: fpsId,
           fpsName: fpsName,
           transporterName: transporterName,
           commodity: commodity,
           quantity: qty,
           tripCount: lrNo ? 1 : 0,
           distance: distance
         });
         return;
      }
      
       if (activeReport === 'gps-analysis') {
          const vehicleNo = String(getVal(row, 'vehicle_no') || '').trim();
          const imei = String(getVal(row, 'imei') || '').trim();
          if (!vehicleNo && !imei) return;
          
          const timestampRaw = getVal(row, 'ist_timestamp');
          let timestamp = timestampRaw;
          if (typeof timestampRaw === 'number') {
             const date = new Date(Math.round((timestampRaw - 25569) * 86400 * 1000));
             timestamp = date.toISOString();
          } else if (timestampRaw) {
             timestamp = String(timestampRaw);
          }
          
          const lat = getVal(row, 'latitude');
          const lng = getVal(row, 'longitude');
          const extraData = String(getVal(row, 'extra_data') || '').toLowerCase();
          const isTampered = extraData.includes('"tampering": true') || extraData.includes('"tampering":true');
          
          processed.push({
             vehicleNo: vehicleNo || imei,
             imei: imei,
             timestamp: timestamp,
             lat: lat,
             lng: lng,
             isTampered: isTampered,
             extraData: extraData
          });
          return;
       }
       
      if (activeReport === 'last-mile-imei') {
         const district = String(getVal(row, 'District', 'TP District', 'Godown District') || '').trim();
         if (!district) return;
         
         const refNo = String(getVal(row, 'Reference Number', 'Delivery Challan Number', 'DC No', 'Reference No') || '').trim();
         // if (refNo.toLowerCase().includes('_cancel')) return;
         const hasRef = refNo.length > 0;
         if (!hasRef) return;
         
         const startIMEI = String(getVal(row, 'IMEI At Start', 'Start IMEI', 'IMEI_Start') || '').trim();
         const endIMEI = String(getVal(row, 'IMEI At End', 'End IMEI', 'IMEI_End') || '').trim();
         
         const rawDcDate = getVal(row, 'DC Creation Date', 'DC Date', 'Creation Date');
         const dcDate = formatExcelDate(rawDcDate) || '';
         
         let statusRaw = String(getVal(row, 'EPOD Status', 'Status') || '').trim();
         if (!statusRaw || statusRaw.toLowerCase() === '(blank)' || statusRaw.toLowerCase() === 'blank') {
            statusRaw = 'PENDING';
         } else if (statusRaw.toLowerCase() === 'delivered') {
            statusRaw = 'DELIVERED';
         }
         uniqueEpodStatuses.add(statusRaw);
         
         let imeiStatus = 'Missing Both IMEIs';
         let matched = 0, mismatched = 0, missing = 0;
         
         if (!startIMEI && !endIMEI) {
            imeiStatus = 'Missing Both IMEIs';
            missing = 1;
         } else if (!startIMEI) {
            imeiStatus = 'Missing Start IMEI';
            missing = 1;
         } else if (!endIMEI) {
            imeiStatus = 'Missing End IMEI';
            missing = 1;
         } else if (startIMEI === endIMEI) {
            imeiStatus = 'IMEI Matched';
            matched = 1;
         } else {
            imeiStatus = 'IMEI Mismatched';
            mismatched = 1;
         }
         
         uniqueImeiStatuses.add(imeiStatus);
         
         processed.push({ ...row, ...extractDynamicColumns(row),
            district,
            godown: getVal(row, 'GSCSCL Godown', 'Godown') || '',
            transporter: getVal(row, 'Transporter Name', 'Transporter', 'DSD Transporter Name') || '',
            vehicleNo: getVal(row, 'Vehicle Number User', 'Vehicle Number', 'Vehicle No') || '',
            refNo,
            dcCreationDate: dcDate,
            epodStatusRaw: statusRaw,
            startIMEI,
            endIMEI,
            imeiStatus,
            totalTrips: 1,
            matched,
            mismatched,
            missing
         });
         return;
      }
      
      if (activeReport === 'weighbridge-report') {
         if (rowContainsCancel(row)) return;
         const tpDateRaw = getVal(row, 'TP date', 'TP Date', 'tp_date', 'tp date', 'tp date ', 'Created At', 'Date');
         const tpDate = formatExcelDate(tpDateRaw);
         if (tpDate) uniqueTpDates.add(tpDate);
         if (!tpDate) return;
         
         const district = getVal(row, 'District', 'district', 'TP District', 'Godown District') || '';
         const destGodown = getVal(row, 'Destination Godown', 'destination_godown', 'destination godown', 'Destination', 'GSCSCL Godown', 'Godown') || '';
         const weighbridgeId = String(getVal(row, 'Weighbridge ID', 'weighbridge_id', 'weighbridge id', 'Weigh Bridge ID', 'Weigh Bridge Id', 'Weighbridge Id', 'WB ID', 'wb_id') || '').trim();
         const grossWeight = String(getVal(row, 'Weigh Bridge Gross Weight') || '').trim();
         const tareWeight = String(getVal(row, 'Weigh Bridge Tare Weight') || '').trim();
         
         let weighbridgeName = getVal(row, 'weighbridge_name', 'vendor name', 'weighbridge vendor') || '';
         
         if (weighbridgeId && weighbridgeVendors) {
             const parts = weighbridgeId.split('_');
             if (parts.length > 0) {
                 const vendorCode = parts[parts.length - 1];
                 const matchedVendor = weighbridgeVendors.find(v => v.id === vendorCode);
                 if (matchedVendor) weighbridgeName = matchedVendor.name;
             }
         }
         
         if (!weighbridgeName) weighbridgeName = 'Unknown Vendor';
         
         if (tpDate.toLowerCase().includes('cancel') || district.toLowerCase().includes('cancel') || destGodown.toLowerCase().includes('cancel') || weighbridgeName.toLowerCase().includes('cancel') || weighbridgeId.toLowerCase().includes('cancel')) {
            return;
         }

         const isWbIdValid = (weighbridgeId !== '' && weighbridgeId !== '0' && weighbridgeId !== 'null' && weighbridgeId !== 'undefined' && weighbridgeId !== 'NaN');
         const isGrossValid = (grossWeight !== '' && grossWeight !== '0' && grossWeight !== 'null' && grossWeight !== 'undefined' && grossWeight !== 'NaN');
         const isTareValid = (tareWeight !== '' && tareWeight !== '0' && tareWeight !== 'null' && tareWeight !== 'undefined' && tareWeight !== 'NaN');

         if (district) uniqueDistricts.add(district);
         if (isWbIdValid) uniqueWbIds.add(weighbridgeId); else uniqueWbIds.add('(Blank)');

         let wbUsed = 0;
         if (isWbIdValid && (isGrossValid || isTareValid)) {
            wbUsed = 1;
         }

         let epodCount = 0;
         const epodVal = getVal(row, 'EPOD Status');
         if (typeof epodVal === 'number') {
            epodCount = epodVal;
         } else if (typeof epodVal === 'string') {
            if (epodVal.toLowerCase().includes('deliver')) {
               epodCount = 1;
            }
         }

         processed.push({ ...row, ...extractDynamicColumns(row),
            tpDate: (function(){ const d = formatExcelDate(tpDateRaw) || tpDate; if (d) uniqueTpDates.add(d); return d; })(),
            district: district,
            destGodown: destGodown,
            weighbridgeVendor: weighbridgeName,
            weighbridgeId: weighbridgeId,
            epodStatus: epodCount,
            weighbridgeUsed: wbUsed
         });
         return;
      }
      
      if (activeReport === 'vehicle-assigned') {
         const refNoStr = String(getVal(row, 'Reference Number') || '');
         if (refNoStr.toLowerCase().includes('_cancel') || rowContainsCancel(row)) return;

         let district = getVal(row, 'District');
         const tpDate = formatExcelDate(getVal(row, 'TP date') || getVal(row, 'TP Date') || getVal(row, 'tp date') || getVal(row, 'Created At'));
         if (district) uniqueDistricts.add(String(district).trim());
         if (tpDate) uniqueTpDates.add(tpDate);

         processed.push({ ...row, ...extractDynamicColumns(row),
            refNo: refNoStr,
            district: district || '',
            tpDate: tpDate || '',
            vehicleNo: getVal(row, 'Vehicle Number') || getVal(row, 'Vehicle No.') || getVal(row, 'Truck Number') || '',
            destGodown: getVal(row, 'Destination Godown') || '',
            transporter: getVal(row, 'Transporter Name') || ''
         });
         return;
      }
      
      if (activeReport === 'last-mile-vehicle-assigned') {
         const refNoStr = String(getVal(row, 'Reference Number') || '');
         const lrNoStr = String(getVal(row, 'LR Number') || '');
         
         const rawQty = getVal(row, 'Total DC Qty(Kg)');
         let qtyKg = 0;
         let qtyMt = 0;
         if (rawQty) {
             const parsed = parseFloat(rawQty);
             if (!isNaN(parsed)) {
                 qtyKg = parsed;
                 qtyMt = parseFloat((parsed / 1000).toFixed(3));
             }
         }

         let epodStatus = getVal(row, 'EPOD Status') || '(Blanks)';
         var district = getVal(row, 'District', 'TP District', 'Godown District') || '';
         const dcDateVal = formatExcelDate(getVal(row, 'DC Creation Date') || '');
         if (district) uniqueDistricts.add(String(district).trim());
         if (dcDateVal) uniqueDcDates.add(dcDateVal);
         if (epodStatus) uniqueEpodStatuses.add(epodStatus);
         if (lrNoStr && lrNoStr !== '0' && lrNoStr !== '-' && !lrNoStr.toLowerCase().includes('blank')) {
            uniqueLrNumbers.add(lrNoStr);
         }

         processed.push({ ...row, ...extractDynamicColumns(row),
            refNo: refNoStr,
            dcCreationDate: dcDateVal,
            createdAt: getVal(row, 'Created At') || '',
            district: district,
            lrNumber: lrNoStr,
            fpsName: getVal(row, 'FPS Name') || '',
            areaIdFpsName: getVal(row, 'Area ID/FPS Name') || '',
            gscsclGodown: getVal(row, 'GSCSCL Godown') || '',
            transporterName: getVal(row, 'Transporter Name') || '',
            vehicleNumberUser: getVal(row, 'Vehicle Number User') || '',
            epodStatus: epodStatus,
            qtyKg: qtyKg,
            qtyMt: qtyMt,
            timeOfStartTrip: getVal(row, 'time_of_start_trip') || '',
            timeOfDelivery: getVal(row, 'Time of Delivery') || '',
            updateDeliverDateTime: getVal(row, 'update_deliver_date_time1') || ''
         });
         return;
      }

      district = '';
      let sourceLoc = '';
      let destLoc = '';
      
      if (activeReport === 'godown-to-miller') {
         district = getVal(row, 'TP District') || '';
         sourceLoc = getVal(row, 'Lifting Location Name') || '';
         destLoc = getVal(row, 'TP Destination Name') || '';
      } else if (activeReport === 'miller-to-godown') {
         district = getVal(row, 'District') || '';
         sourceLoc = getVal(row, 'GP Source Name') || '';
         destLoc = getVal(row, 'GP Destination Name') || '';
      }
      const createdAt = getVal(row, 'Created At');

      const rawStartDate = formatExcelDate(getVal(row, 'Start Trip Date'));
      const rawStartTime = formatExcelTime(getVal(row, 'Start Trip Time'));
      const startDate = rawStartDate ? (rawStartDate + ' ' + rawStartTime).trim() : '';

      const rawEndDate = formatExcelDate(getVal(row, 'End Trip Date'));
      const rawEndTime = formatExcelTime(getVal(row, 'End Trip Time'));
      const endDate = rawEndDate ? (rawEndDate + ' ' + rawEndTime).trim() : '';
      
      const refNo = getVal(row, 'Reference Number');

      if ((!district && !sourceLoc && !destLoc) || rowContainsCancel(row)) return;
      const gmTpDate = formatExcelDate(getVal(row, 'TP date', 'TP Date', 'tp_date', 'Created At', 'Date')) || '';
      if (district) uniqueDistricts.add(String(district).trim());
      if (gmTpDate) uniqueTpDates.add(gmTpDate);

      let isStartPending = !startDate || startDate === 'NaT';
      let isEndPending = !endDate || endDate === 'NaT';

      let formattedStartDate = isStartPending ? 'PENDING' : startDate;
      let formattedEndDate = isEndPending ? 'PENDING' : endDate;
      
      let formattedCreatedAt = '';
      if (createdAt) {
         if (typeof createdAt === 'number') {
            const parsed = XLSX.SSF.parse_date_code(createdAt);
            formattedCreatedAt = parsed.y + '-' + String(parsed.m).padStart(2, '0') + '-' + String(parsed.d).padStart(2, '0') + ' ' + String(parsed.H).padStart(2, '0') + ':' + String(parsed.M).padStart(2, '0');
         } else {
            formattedCreatedAt = String(createdAt);
         }
      }
      
      let pendingDays = '';
      if (isStartPending || isEndPending) {
         pendingDays = calculatePendingDays(formattedCreatedAt);
      }

      let status = 'Unknown';
      const rawDriverStatus = getVal(row, 'Driver Status', 'Driver status', 'Trip Status');
      if (rawDriverStatus !== undefined && String(rawDriverStatus).trim() !== '') {
         const strDriver = String(rawDriverStatus).trim();
         if (/start.*pending/i.test(strDriver)) {
            status = 'Start Trip Pending';
         } else if (/end.*pending|transit/i.test(strDriver)) {
            status = 'End Trip Pending';
         } else if (/complete|deliver|done/i.test(strDriver)) {
            status = 'Completed';
         } else {
            status = strDriver;
         }
      } else {
         if (isStartPending) {
            status = 'Start Trip Pending';
         } else if (isEndPending) {
            status = 'End Trip Pending';
         } else {
            status = 'Completed';
         }
      }

      let epodStatus = 'Pending EPOD';
      const rawEpodVal = getVal(row, 'Godown EPOD Status', 'EPOD Status', 'EPOD status');
      if (rawEpodVal !== undefined) {
         const strVal = String(rawEpodVal).trim().toLowerCase();
         if (strVal === 'deliver' || strVal.includes('deliver') || strVal === 'completed' || strVal === 'complete') {
            epodStatus = 'EPOD Completed';
         } else {
            // (Blanks), check_location1, PENDING, etc. are all Pending EPOD
            epodStatus = 'Pending EPOD';
         }
      } else {
         if (!isEndPending && endDate && endDate !== 'PENDING') {
            epodStatus = 'EPOD Completed';
         } else {
            epodStatus = 'Pending EPOD';
         }
      }

      let createMonth = '';
      let createDate = '';
      if (formattedCreatedAt && formattedCreatedAt.length >= 10) {
         createDate = formattedCreatedAt.substring(0, 10);
         createMonth = formattedCreatedAt.substring(0, 7);
         uniqueDcMonths.add(createMonth);
         uniqueDcDates.add(createDate);
      }

      processed.push({ ...row, ...extractDynamicColumns(row),
        district,
        sourceLoc,
        destLoc,
        transporter: getVal(row, 'Transporter') || '',
        tpDate: gmTpDate,
        createdAt: formattedCreatedAt,
        createDate: createDate,
        createMonth: createMonth,
        startDate: formattedStartDate,
        endDate: formattedEndDate,
        pendingDays,
        status,
        epodStatus,
        isStartPending,
        isEndPending,
        trips: 1,
        _ref: refNo
      });
    });

    }

    if (processed.length === 0) {
      self.postMessage({ type: 'error', message: 'Data Not Match or no valid records found for this report.' });
      return;
    }

    self.postMessage({ type: 'progress', percent: 90, message: 'Finalizing ' + processed.length + ' records...' });

    self.postMessage({ 
      type: 'success', 
      data: processed,
      filters: { 
        uniqueDcMonths: Array.from(uniqueDcMonths), 
        uniqueDcDates: Array.from(uniqueDcDates), 
        uniqueEpodStatuses: Array.from(uniqueEpodStatuses),
        uniqueImeiStatuses: Array.from(uniqueImeiStatuses),
        uniqueDistricts: Array.from(uniqueDistricts).sort(),
        uniqueTpDates: Array.from(uniqueTpDates).sort(),
        uniqueLrNumbers: Array.from(uniqueLrNumbers),
        uniqueWbIds: Array.from(uniqueWbIds)
      }
    });
  } catch (error) {
    self.postMessage({ type: 'error', message: error.message || 'Error processing file' });
  }
};

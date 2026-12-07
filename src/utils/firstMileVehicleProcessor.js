import * as XLSX from 'xlsx';

export const normalizeHeaderKey = (h) => String(h || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');

export const normalizeVehicleCode = (v) => String(v || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

export const normalizeTextName = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');

export const normalizeDistrictKey = (s) => String(s || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');

const formatExcelDate = (dateVal) => {
  if (dateVal === undefined || dateVal === null || dateVal === '' || dateVal === 'NaT') return '';
  let numVal = typeof dateVal === 'number' ? dateVal : NaN;
  if (isNaN(numVal) && typeof dateVal === 'string' && /^\d+(\.\d+)?$/.test(dateVal.trim())) {
    const parsedNum = Number(dateVal.trim());
    if (parsedNum > 20000 && parsedNum < 80000) numVal = parsedNum;
  }
  if (!isNaN(numVal)) {
    const utcDays = Math.floor(numVal - 25569);
    const dt = new Date(utcDays * 86400 * 1000);
    if (isNaN(dt.getTime())) return '';
    return dt.toISOString().slice(0, 10);
  }
  return String(dateVal).trim().split(' ')[0];
};

const parseWorkbookRowsWithHints = (buffer, hints = []) => {
  const wb = XLSX.read(buffer, {
    type: 'array',
    dense: true,
    cellFormula: false,
    cellHTML: false,
    cellText: false
  });
  let bestRows = [];
  let bestScore = -1;

  for (const wsname of wb.SheetNames) {
    const cleanWs = String(wsname || '').trim().toLowerCase();
    if (cleanWs.includes('pivot') || cleanWs.includes('summary')) continue;
    const ws = wb.Sheets[wsname];
    if (!ws) continue;
    const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
    if (!aoa || aoa.length === 0) continue;

    let headerRowIdx = 0;
    let maxHeaderScore = -1;
    const scanLimit = Math.min(15, aoa.length);
    for (let i = 0; i < scanLimit; i++) {
      const row = aoa[i] || [];
      const nonEmpty = row.filter(c => String(c || '').trim() !== '').length;
      if (nonEmpty === 0) continue;
      let score = 0;
      const rowKeys = row.map(c => normalizeHeaderKey(c));
      hints.forEach(h => {
        if (rowKeys.some(k => k.includes(h))) score += 10;
      });
      score += Math.min(nonEmpty, 20) * 0.1;
      if (score > maxHeaderScore) {
        maxHeaderScore = score;
        headerRowIdx = i;
      }
    }

    const totalScore = maxHeaderScore * 100 + aoa.length * 0.001;
    if (totalScore > bestScore) {
      bestScore = totalScore;
      const rawHeaders = aoa[headerRowIdx] || [];
      const headers = rawHeaders.map((h, idx) => {
        const trimmed = String(h || '').trim();
        return trimmed || `__col_${idx}`;
      });
      const objs = [];
      for (let r = headerRowIdx + 1; r < aoa.length; r++) {
        const rowArr = aoa[r];
        if (!rowArr || rowArr.every(c => String(c || '').trim() === '')) continue;
        const obj = {};
        for (let c = 0; c < headers.length; c++) {
          obj[headers[c]] = rowArr[c] !== undefined && rowArr[c] !== null ? rowArr[c] : '';
        }
        objs.push(obj);
      }
      bestRows = objs;
    }
  }
  return bestRows;
};

const buildNormKeyMap = (rows) => {
  const map = new Map();
  if (!rows || rows.length === 0) return map;
  Object.keys(rows[0]).forEach(k => {
    const nk = normalizeHeaderKey(k);
    if (nk && !map.has(nk)) map.set(nk, k);
  });
  return map;
};

const getRowField = (row, normKeyMap, aliases) => {
  for (const alias of aliases) {
    const exact = row[alias];
    if (exact !== undefined && exact !== null && String(exact).trim() !== '') {
      return String(exact).trim();
    }
    const normAlias = normalizeHeaderKey(alias);
    const actualKey = normKeyMap.get(normAlias);
    if (actualKey && row[actualKey] !== undefined && row[actualKey] !== null && String(row[actualKey]).trim() !== '') {
      return String(row[actualKey]).trim();
    }
  }
  return '';
};

export const processFirstMileVehicleRegisteredData = ({
  vehicleMasterData,
  transporterMasterData,
  ro4Data = null,
  onProgress = () => {}
}) => {
  if (!vehicleMasterData || !transporterMasterData) {
    throw new Error('Please upload both required files: FM Vehicle Master and FM Transporter Master.');
  }

  const hasRo4 = Boolean(ro4Data);

  onProgress(15, 'Reading FM Transporter Master...');
  const tmRows = parseWorkbookRowsWithHints(transporterMasterData, ['transporter', 'district', 'transid']);
  const tmKeyMap = buildNormKeyMap(tmRows);

  onProgress(35, 'Reading FM Vehicle Master...');
  const vmRows = parseWorkbookRowsWithHints(vehicleMasterData, ['trucknumber', 'usermapping', 'transportername']);
  const vmKeyMap = buildNormKeyMap(vmRows);

  let ro4Rows = [];
  let ro4KeyMap = new Map();
  if (hasRo4) {
    onProgress(55, 'Reading RO4 Raw Data...');
    ro4Rows = parseWorkbookRowsWithHints(ro4Data, ['vehiclenumber', 'referencenumber', 'district', 'transporterid']);
    ro4KeyMap = buildNormKeyMap(ro4Rows);
  } else {
    onProgress(55, 'RO4 not provided — processing Vehicle & Transporter Masters...');
  }

  if (tmRows.length === 0 || vmRows.length === 0) {
    throw new Error('FM Vehicle Master or FM Transporter Master appears empty or invalid.');
  }

  onProgress(75, hasRo4 ? 'Mapping Vehicles, Transporters & Checking RO4 Usage...' : 'Mapping Vehicles & Transporters District-Wise...');

  // 1. Build Transporter Master lookup keyed by 'fm' + trans ID and District code
  const transporterByBranch = new Map();
  tmRows.forEach(row => {
    const district = getRowField(row, tmKeyMap, ['District']);
    const districtCode = getRowField(row, tmKeyMap, ['District code', 'district_code', 'DistrictCode']);
    const transporterId = getRowField(row, tmKeyMap, ['Transporter ID', 'transporter_id', 'TransporterID']);
    const transporterName = getRowField(row, tmKeyMap, ['Transporter Name', 'TransporterName']);
    const tenderYear = getRowField(row, tmKeyMap, ['Tender Year', 'TenderYear']);
    const employeeCode = getRowField(row, tmKeyMap, ['Employee Code', 'EmployeeCode']);
    const contactNo = getRowField(row, tmKeyMap, ['Transporter Contact Number', 'Contact Number']);
    const transDistCode = getRowField(row, tmKeyMap, ['trans ID and District code', 'transIDandDistrictcode']);

    let branchKey = '';
    if (transDistCode) {
      branchKey = transDistCode.toLowerCase().startsWith('fm') ? transDistCode.toLowerCase() : `fm${transDistCode.toLowerCase()}`;
    } else if (transporterId && districtCode) {
      branchKey = `fm${transporterId.toLowerCase()}_${districtCode.toLowerCase()}`;
    }

    const entry = {
      district: district || 'Unknown',
      districtCode,
      transporterId,
      transporterName: transporterName || 'Unknown',
      tenderYear,
      employeeCode,
      contactNo,
      branchKey
    };

    if (branchKey) transporterByBranch.set(branchKey, entry);
    if (employeeCode) transporterByBranch.set(employeeCode.toLowerCase(), entry);
  });

  // 2. Group RO4 rows by normalized Vehicle Number
  const rowHasCancel = (row) => {
    if (!row || typeof row !== 'object') return false;
    for (const k in row) {
      const v = row[k];
      if (v !== undefined && v !== null && String(v).toLowerCase().includes('_cancel')) {
        return true;
      }
    }
    return false;
  };

  const ro4ByVehicle = new Map();
  const ro4TpDateSet = new Set();
  ro4Rows.forEach(row => {
    if (rowHasCancel(row)) return;
    const rawVeh = getRowField(row, ro4KeyMap, ['Vehicle Number', 'Old Vehicle No.', 'Vehicle Number.1', 'Vehicle No']);
    const vehNorm = normalizeVehicleCode(rawVeh);
    if (!vehNorm) return;

    const district = getRowField(row, ro4KeyMap, ['District']) || 'Unknown';
    const districtCode = getRowField(row, ro4KeyMap, ['district_code', 'District Code']);
    const transporterName = getRowField(row, ro4KeyMap, ['Transporter Name']) || 'Unknown';
    const transporterId = getRowField(row, ro4KeyMap, ['transporter_id', 'Transporter ID']);
    const tpDate = formatExcelDate(getRowField(row, ro4KeyMap, ['TP date', 'TP Date']));

    let roBranchKey = '';
    if (transporterId && districtCode) {
      roBranchKey = `fm${transporterId.toLowerCase()}_${districtCode.toLowerCase()}`;
    }

    if (!ro4ByVehicle.has(vehNorm)) {
      ro4ByVehicle.set(vehNorm, {
        vehDisplay: rawVeh.trim().toUpperCase(),
        totalTrips: 0,
        byBranch: new Map(),
        byDistrict: new Map(),
        byTransporter: new Map(),
        tpDates: new Set(),
        lastTpDate: ''
      });
    }
    const stats = ro4ByVehicle.get(vehNorm);
    stats.totalTrips += 1;

    if (roBranchKey) {
      if (!stats.byBranch.has(roBranchKey)) {
        stats.byBranch.set(roBranchKey, { branchKey: roBranchKey, district, transporterName, trips: 0 });
      }
      stats.byBranch.get(roBranchKey).trips += 1;
    }

    stats.byDistrict.set(district, (stats.byDistrict.get(district) || 0) + 1);
    stats.byTransporter.set(transporterName, (stats.byTransporter.get(transporterName) || 0) + 1);
    if (tpDate) {
      stats.tpDates.add(tpDate);
      ro4TpDateSet.add(tpDate);
      if (!stats.lastTpDate || tpDate > stats.lastTpDate) {
        stats.lastTpDate = tpDate;
      }
    }
  });

  // 3. Parse Vehicle Master carefully (carry forward parent vehicle on FarEye continuation User Mapping sub-rows, split multi-branch tokens, deduplicate exact pairs)
  let blankTruckRowsSkipped = 0;
  let continuationMappingRows = 0;
  let duplicateMappingRows = 0;
  const rawMappings = [];
  const vehicleToBranches = new Map();
  const seenVehBranch = new Set();
  let lastParent = null;

  vmRows.forEach(row => {
    const rawTruck = getRowField(row, vmKeyMap, ['Truck Number', 'Vehicle Number', 'Truck No']);
    const vehicleNorm = normalizeVehicleCode(rawTruck);
    const rawBranchStr = getRowField(row, vmKeyMap, ['User Mapping$Branch', 'User Mapping Branch', 'Branch']);

    let parentInfo = null;
    let isContinuationSubRow = false;

    if (vehicleNorm) {
      parentInfo = {
        vehicleNo: rawTruck.trim().toUpperCase(),
        vehicleNorm,
        vmTransporterName: getRowField(row, vmKeyMap, ['Transporter Name']),
        capacityMt: getRowField(row, vmKeyMap, ['Capacity(MT)', 'Capacity']),
        truckType: getRowField(row, vmKeyMap, ['Truck Type']),
        ownership: getRowField(row, vmKeyMap, ['Ownership (Owned / Leased)', 'Ownership']),
        gpsVendor: getRowField(row, vmKeyMap, ['GPS Vendor']),
        gpsImei: getRowField(row, vmKeyMap, ['GPS IMEI']),
        loginStatus: getRowField(row, vmKeyMap, ['Login Status']),
        vehicleAvailable: getRowField(row, vmKeyMap, ['Vehicle Available?']),
        createdAt: formatExcelDate(getRowField(row, vmKeyMap, ['Created At'])),
        driverOrYear: getRowField(row, vmKeyMap, ['Driver name', 'Driver Name'])
      };
      lastParent = parentInfo;
    } else if (rawBranchStr && lastParent) {
      // FarEye multi-mapping continuation sub-row (blank Truck Number, carries User Mapping$Branch for parent vehicle)
      parentInfo = lastParent;
      isContinuationSubRow = true;
      continuationMappingRows += 1;
    } else {
      blankTruckRowsSkipped += 1;
      return;
    }

    const branchTokens = rawBranchStr
      ? rawBranchStr.split(/[,;|\n]+/).map(b => b.trim()).filter(Boolean)
      : ['(UNMAPPED)'];

    branchTokens.forEach(branchToken => {
      const branchKeyLower = branchToken.toLowerCase();
      if (!vehicleToBranches.has(parentInfo.vehicleNorm)) {
        vehicleToBranches.set(parentInfo.vehicleNorm, new Set());
      }
      vehicleToBranches.get(parentInfo.vehicleNorm).add(branchKeyLower);

      const dedupKey = `${parentInfo.vehicleNorm}|||${branchKeyLower}`;
      if (seenVehBranch.has(dedupKey)) {
        duplicateMappingRows += 1;
        return;
      }
      seenVehBranch.add(dedupKey);

      rawMappings.push({
        ...parentInfo,
        branchKey: branchToken,
        branchKeyLower,
        isContinuationSubRow
      });
    });
  });

  // 4. Join Vehicle Master mappings with Transporter Master & RO4 usage
  const records = [];
  const masterVehicleSet = new Set();
  const multiMappedVehicleSet = new Set();
  const districtSet = new Set();
  const vehicleSet = new Set();

  rawMappings.forEach(item => {
    masterVehicleSet.add(item.vehicleNorm);
    const tm = transporterByBranch.get(item.branchKeyLower) || null;

    const district = tm ? tm.district : '(Unmapped District)';
    const transporterName = tm ? tm.transporterName : (item.vmTransporterName || '(Unmapped Transporter)');
    const tenderYear = (tm && tm.tenderYear) ? tm.tenderYear : (/^\d{4}-\d{4}$/.test(item.driverOrYear) ? item.driverOrYear : '');
    const hasUnmatchedBranch = !tm;
    const hasNameMismatch = Boolean(
      tm &&
      item.vmTransporterName &&
      normalizeTextName(item.vmTransporterName) !== normalizeTextName(tm.transporterName)
    );

    const branchSetForVeh = vehicleToBranches.get(item.vehicleNorm) || new Set();
    const isMultiMapped = branchSetForVeh.size > 1;
    const mappedBranchCount = branchSetForVeh.size;
    if (isMultiMapped) multiMappedVehicleSet.add(item.vehicleNorm);

    const allMappedDistricts = Array.from(branchSetForVeh)
      .map(bk => {
        const mappedTm = transporterByBranch.get(bk);
        return mappedTm ? `${mappedTm.district} (${bk})` : bk;
      })
      .join(', ');

    const ro4Usage = ro4ByVehicle.get(item.vehicleNorm);
    const isUsedInRo4 = Boolean(ro4Usage && ro4Usage.totalTrips > 0);
    const ro4TotalTrips = ro4Usage ? ro4Usage.totalTrips : 0;

    let ro4OwnBranchTrips = 0;
    if (ro4Usage && ro4Usage.byBranch.has(item.branchKeyLower)) {
      ro4OwnBranchTrips = ro4Usage.byBranch.get(item.branchKeyLower).trips;
    } else if (ro4Usage && tm) {
      const distNorm = normalizeDistrictKey(tm.district);
      const transNorm = normalizeTextName(tm.transporterName);
      ro4Usage.byBranch.forEach(b => {
        if (normalizeDistrictKey(b.district) === distNorm && normalizeTextName(b.transporterName) === transNorm) {
          ro4OwnBranchTrips += b.trips;
        }
      });
    }

    const ro4OtherBranchTrips = Math.max(0, ro4TotalTrips - ro4OwnBranchTrips);
    const isUsedInOwnBranch = ro4OwnBranchTrips > 0;
    const isCrossDistrictUsed = ro4OtherBranchTrips > 0;

    const ro4DistrictSummary = ro4Usage
      ? Array.from(ro4Usage.byDistrict.entries())
          .sort((a, b) => b[1] - a[1])
          .map(([d, c]) => `${d} (${c})`)
          .join(', ')
      : '';

    const ro4TransporterSummary = ro4Usage
      ? Array.from(ro4Usage.byTransporter.entries())
          .sort((a, b) => b[1] - a[1])
          .map(([t, c]) => `${t} (${c})`)
          .join(', ')
      : '';

    let usageStatus = hasRo4 ? 'Unused in RO4' : 'RO4 Not Uploaded';
    if (hasRo4 && isUsedInRo4) {
      if (ro4OwnBranchTrips === 0 && ro4OtherBranchTrips > 0) {
        usageStatus = 'Used in Other District';
      } else if (ro4OtherBranchTrips > 0) {
        usageStatus = 'Multi-District Used';
      } else {
        usageStatus = 'Used in RO4';
      }
    }

    const remarkParts = [];
    if (hasUnmatchedBranch) remarkParts.push('Unmapped Branch');
    if (isMultiMapped) remarkParts.push(`Multi-Mapped (${mappedBranchCount} districts: ${allMappedDistricts})`);
    if (hasNameMismatch) remarkParts.push('VM-TM Name Mismatch');
    if (hasRo4 && isCrossDistrictUsed) remarkParts.push('Used in Other District/Transporter');
    if (hasRo4 && !isUsedInRo4) remarkParts.push('Unused in RO4');
    const remarks = remarkParts.length > 0 ? remarkParts.join(' | ') : 'OK';

    districtSet.add(district);
    vehicleSet.add(item.vehicleNo);

    records.push({
      vehicleNo: item.vehicleNo,
      vehicleNorm: item.vehicleNorm,
      district,
      districtCode: tm ? tm.districtCode : '',
      transporterName,
      vmTransporterName: item.vmTransporterName || '',
      transporterId: tm ? tm.transporterId : '',
      branchKey: item.branchKey,
      tenderYear,
      capacityMt: item.capacityMt,
      truckType: item.truckType,
      ownership: item.ownership,
      gpsVendor: item.gpsVendor,
      gpsImei: item.gpsImei,
      loginStatus: item.loginStatus,
      vehicleAvailable: item.vehicleAvailable,
      createdAt: item.createdAt,
      isContinuationSubRow: item.isContinuationSubRow,
      isMultiMapped,
      mappedBranchCount,
      allMappedBranches: Array.from(branchSetForVeh),
      allMappedDistricts,
      hasNameMismatch,
      hasUnmatchedBranch,
      isUsedInRo4,
      isUsedInOwnBranch,
      ro4TotalTrips,
      ro4OwnBranchTrips,
      ro4OtherBranchTrips,
      isCrossDistrictUsed,
      ro4DistrictSummary,
      ro4TransporterSummary,
      ro4LastTpDate: ro4Usage ? ro4Usage.lastTpDate : '',
      ro4TpDates: ro4Usage ? Array.from(ro4Usage.tpDates) : [],
      usageStatus,
      remarks,
      isSubtotal: false
    });
  });

  records.sort((a, b) =>
    a.district.localeCompare(b.district) ||
    a.transporterName.localeCompare(b.transporterName) ||
    a.vehicleNo.localeCompare(b.vehicleNo)
  );

  const unregisteredRo4Vehicles = [];
  ro4ByVehicle.forEach((stats, vehNorm) => {
    if (!masterVehicleSet.has(vehNorm)) {
      unregisteredRo4Vehicles.push({
        vehicleNo: stats.vehDisplay,
        trips: stats.totalTrips,
        districts: Array.from(stats.byDistrict.keys()).join(', '),
        transporters: Array.from(stats.byTransporter.keys()).join(', ')
      });
    }
  });

  const stats = {
    hasRo4,
    totalVmRows: vmRows.length,
    blankTruckRowsSkipped,
    continuationMappingRows,
    duplicateMappingRows,
    uniqueMasterVehicles: masterVehicleSet.size,
    multiMappedVehiclesCount: multiMappedVehicleSet.size,
    totalMappings: records.length,
    totalTmRows: tmRows.length,
    totalRo4Rows: ro4Rows.length,
    uniqueRo4Vehicles: ro4ByVehicle.size,
    unregisteredRo4Count: unregisteredRo4Vehicles.length,
    unregisteredRo4Vehicles: unregisteredRo4Vehicles.slice(0, 100)
  };

  return {
    records,
    filters: {
      uniqueDistricts: Array.from(districtSet).sort(),
      uniqueVehicles: Array.from(vehicleSet).sort(),
      uniqueTpDates: Array.from(ro4TpDateSet).sort(),
      stats
    }
  };
};

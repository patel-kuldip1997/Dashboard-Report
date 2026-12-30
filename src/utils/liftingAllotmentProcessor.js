// Processor & Aggregation Utilities for Lifting Against Allotment (First Mile)
// Handles post-filter deduplication of Total RO Quantity(MT) per unique RO ID
// while summing Final Quantity Allocated across valid cleaned TP rows.

export const roundQty = (val, decimals = 3) => {
  const num = Number(val);
  if (!Number.isFinite(num)) return 0;
  const factor = Math.pow(10, decimals);
  return Math.round(num * factor) / factor;
};

export const formatQty = (val, decimals = 3) => {
  const num = Number(val);
  if (!Number.isFinite(num)) return '0';
  return num.toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals
  });
};

export const extractCleaningMeta = (rows = []) => {
  if (Array.isArray(rows) && rows.length > 0 && rows[0]?._cleanMeta) {
    return rows[0]._cleanMeta;
  }
  return {
    totalRawRows: Array.isArray(rows) ? rows.length : 0,
    cancelRemoved: 0,
    blankTpDateRemoved: 0,
    validRows: Array.isArray(rows) ? rows.length : 0
  };
};

export const getRoDedupeKey = (row) => {
  const roId = String(row?.roId || '').trim();
  if (roId && roId !== 'N/A' && roId !== '-') {
    return `RO_ID::${roId}`;
  }
  const roNo = String(row?.roNumber || row?.refNo || '').trim();
  const dist = String(row?.district || '').trim();
  const comm = String(row?.commodity || '').trim();
  return `RO_FALLBACK::${roNo}||${dist}||${comm}`;
};

export const isEpodDone = (status) => {
  const s = String(status || '').trim().toLowerCase();
  if (!s || s === 'n/a' || s === 'pending' || s === 'not done') return false;
  return s.includes('done') || s.includes('deliver') || s.includes('complet') || s.includes('verified') || s === 'yes';
};

export const getFilterOptions = (rows = []) => {
  const tpDateSet = new Set();
  const roMonthSet = new Set();
  const districtSet = new Set();
  const commoditySet = new Set();

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (r.tpDate && r.tpDate !== 'N/A') tpDateSet.add(r.tpDate);
    if (r.roMonth && r.roMonth !== 'N/A') roMonthSet.add(String(r.roMonth).trim());
    if (r.district && r.district !== 'N/A') districtSet.add(r.district);
    if (r.commodity && r.commodity !== 'N/A') commoditySet.add(r.commodity);
  }

  const tpDates = Array.from(tpDateSet).sort((a, b) => b.localeCompare(a));
  const roMonths = Array.from(roMonthSet).sort((a, b) => {
    const na = Number(a);
    const nb = Number(b);
    if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
    return a.localeCompare(b);
  });
  const districts = Array.from(districtSet).sort((a, b) => a.localeCompare(b));
  const commodities = Array.from(commoditySet).sort((a, b) => a.localeCompare(b));

  return { tpDates, roMonths, districts, commodities };
};

export const filterLiftingAllotmentRows = (rows = [], filters = {}) => {
  const {
    tpDate = 'All',
    tpDates = [],
    roMonth = 'All',
    district = 'All',
    commodities = [],
    search = ''
  } = filters || {};

  const tpDateSet = Array.isArray(tpDates) && tpDates.length > 0 ? new Set(tpDates) : null;
  const commoditySet = Array.isArray(commodities) && commodities.length > 0 ? new Set(commodities) : null;
  const q = String(search || '').trim().toLowerCase();

  return rows.filter((r) => {
    if (tpDateSet) {
      if (!tpDateSet.has(r.tpDate)) return false;
    } else if (tpDate && tpDate !== 'All') {
      if (r.tpDate !== tpDate) return false;
    }

    if (roMonth && roMonth !== 'All') {
      if (String(r.roMonth).trim() !== String(roMonth).trim()) return false;
    }

    if (district && district !== 'All') {
      if (r.district !== district) return false;
    }

    if (commoditySet) {
      if (!commoditySet.has(r.commodity)) return false;
    }

    if (q) {
      const hay = `${r.roId} ${r.roNumber} ${r.refNo} ${r.tpNumber} ${r.district} ${r.commodity} ${r.sourceGodown} ${r.destinationGodown} ${r.transporterName} ${r.vehicleNumber}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }

    return true;
  });
};

export const computeLiftingAllotmentMetrics = (filteredRows = []) => {
  // 1. Deduplicate ROs globally (after filter)
  const roMap = new Map();
  // 2. Group by District (deduplicating Total RO Qty by roKey within each district)
  const districtMap = new Map();
  // 3. Group by Commodity (deduplicating Total RO Qty by roKey within each commodity)
  const commodityMap = new Map();
  // 4. Daily TP lifting trend
  const dailyMap = new Map();

  const distinctDistricts = new Set();
  const distinctCommodities = new Set();
  const distinctVehicles = new Set();
  const distinctTransporters = new Set();

  let totalLiftedQty = 0;
  let totalNetWeight = 0;
  let totalIndentQty = 0;
  let totalBags = 0;
  let epodDoneCount = 0;

  for (let i = 0; i < filteredRows.length; i++) {
    const r = filteredRows[i];
    const roKey = getRoDedupeKey(r);
    const roQty = Number(r.totalRoQty) || 0;
    const liftedQty = Number(r.finalQtyAllocated) || 0;
    const netWt = Number(r.netWeight) || 0;
    const indentWt = Number(r.indentQtyAllocated) || 0;
    const bags = Number(r.bagsCount) || 0;
    const epodOk = isEpodDone(r.epodStatus);

    totalLiftedQty += liftedQty;
    totalNetWeight += netWt;
    totalIndentQty += indentWt;
    totalBags += bags;
    if (epodOk) epodDoneCount++;

    if (r.district && r.district !== 'N/A') distinctDistricts.add(r.district);
    if (r.commodity && r.commodity !== 'N/A') distinctCommodities.add(r.commodity);
    if (r.vehicleNumber && r.vehicleNumber !== 'N/A') distinctVehicles.add(r.vehicleNumber);
    if (r.transporterName && r.transporterName !== 'N/A') distinctTransporters.add(r.transporterName);

    // Global RO map
    let roEntry = roMap.get(roKey);
    if (!roEntry) {
      roEntry = {
        roKey,
        roId: r.roId || 'N/A',
        roNumber: r.roNumber || 'N/A',
        roDate: r.roDate || 'N/A',
        roMonth: r.roMonth || 'N/A',
        roYear: r.roYear || 'N/A',
        district: r.district || 'Unknown',
        commodity: r.commodity || 'Unknown',
        sourceGodown: r.sourceGodown || 'N/A',
        destinationGodowns: new Set(),
        transporters: new Set(),
        totalRoQty: roQty,
        roQtyLeft: Number(r.roQtyLeft) || 0,
        totalLiftedQty: 0,
        totalNetWeight: 0,
        totalBags: 0,
        tpCount: 0,
        epodDoneCount: 0,
        tpRows: []
      };
      roMap.set(roKey, roEntry);
    } else {
      // Keep the canonical non-zero RO quantity once per unique RO ID
      if (roQty > roEntry.totalRoQty) roEntry.totalRoQty = roQty;
      if ((Number(r.roQtyLeft) || 0) < roEntry.roQtyLeft && Number(r.roQtyLeft) > 0) {
        roEntry.roQtyLeft = Number(r.roQtyLeft);
      }
    }
    if (r.destinationGodown && r.destinationGodown !== 'N/A') roEntry.destinationGodowns.add(r.destinationGodown);
    if (r.transporterName && r.transporterName !== 'N/A') roEntry.transporters.add(r.transporterName);
    roEntry.totalLiftedQty += liftedQty;
    roEntry.totalNetWeight += netWt;
    roEntry.totalBags += bags;
    roEntry.tpCount += 1;
    if (epodOk) roEntry.epodDoneCount += 1;
    roEntry.tpRows.push(r);

    // District aggregation
    const distName = r.district || 'Unknown';
    let distEntry = districtMap.get(distName);
    if (!distEntry) {
      distEntry = {
        district: distName,
        roQtyMap: new Map(),
        commodities: new Set(),
        tpCount: 0,
        totalLiftedQty: 0,
        totalNetWeight: 0,
        totalBags: 0,
        epodDoneCount: 0
      };
      districtMap.set(distName, distEntry);
    }
    const prevDistRo = distEntry.roQtyMap.get(roKey) || 0;
    if (roQty > prevDistRo || !distEntry.roQtyMap.has(roKey)) {
      distEntry.roQtyMap.set(roKey, Math.max(prevDistRo, roQty));
    }
    if (r.commodity && r.commodity !== 'N/A') distEntry.commodities.add(r.commodity);
    distEntry.tpCount += 1;
    distEntry.totalLiftedQty += liftedQty;
    distEntry.totalNetWeight += netWt;
    distEntry.totalBags += bags;
    if (epodOk) distEntry.epodDoneCount += 1;

    // Commodity aggregation
    const commName = r.commodity || 'Unknown';
    let commEntry = commodityMap.get(commName);
    if (!commEntry) {
      commEntry = {
        commodity: commName,
        roQtyMap: new Map(),
        districts: new Set(),
        tpCount: 0,
        totalLiftedQty: 0,
        totalNetWeight: 0,
        totalBags: 0,
        epodDoneCount: 0
      };
      commodityMap.set(commName, commEntry);
    }
    const prevCommRo = commEntry.roQtyMap.get(roKey) || 0;
    if (roQty > prevCommRo || !commEntry.roQtyMap.has(roKey)) {
      commEntry.roQtyMap.set(roKey, Math.max(prevCommRo, roQty));
    }
    if (r.district && r.district !== 'N/A') commEntry.districts.add(r.district);
    commEntry.tpCount += 1;
    commEntry.totalLiftedQty += liftedQty;
    commEntry.totalNetWeight += netWt;
    commEntry.totalBags += bags;
    if (epodOk) commEntry.epodDoneCount += 1;

    // Daily trend
    const tpD = r.tpDate || 'Unknown';
    let dEntry = dailyMap.get(tpD);
    if (!dEntry) {
      dEntry = { tpDate: tpD, roSet: new Set(), tpCount: 0, liftedQty: 0, bagsCount: 0 };
      dailyMap.set(tpD, dEntry);
    }
    dEntry.roSet.add(roKey);
    dEntry.tpCount += 1;
    dEntry.liftedQty += liftedQty;
    dEntry.bagsCount += bags;
  }

  let uniqueRoQtyTotal = 0;
  const roSummary = Array.from(roMap.values()).map((ro) => {
    uniqueRoQtyTotal += ro.totalRoQty;
    const balanceQty = roundQty(ro.totalRoQty - ro.totalLiftedQty, 5);
    const liftingPct = ro.totalRoQty > 0 ? roundQty((ro.totalLiftedQty / ro.totalRoQty) * 100, 2) : 0;
    return {
      roKey: ro.roKey,
      roId: ro.roId,
      roNumber: ro.roNumber,
      roDate: ro.roDate,
      roMonth: ro.roMonth,
      roYear: ro.roYear,
      district: ro.district,
      commodity: ro.commodity,
      sourceGodown: ro.sourceGodown,
      destinationCount: ro.destinationGodowns.size,
      destinationsPreview: Array.from(ro.destinationGodowns).slice(0, 3).join(', '),
      transporter: Array.from(ro.transporters).join(', ') || 'N/A',
      totalRoQty: roundQty(ro.totalRoQty, 5),
      roQtyLeft: roundQty(ro.roQtyLeft, 5),
      totalLiftedQty: roundQty(ro.totalLiftedQty, 5),
      totalNetWeight: roundQty(ro.totalNetWeight, 5),
      totalBags: ro.totalBags,
      balanceQty,
      liftingPct,
      tpCount: ro.tpCount,
      epodDoneCount: ro.epodDoneCount,
      tpRows: ro.tpRows
    };
  }).sort((a, b) => b.totalRoQty - a.totalRoQty || b.totalLiftedQty - a.totalLiftedQty);

  const districtSummary = Array.from(districtMap.values()).map((d) => {
    let uniqueRoQty = 0;
    d.roQtyMap.forEach((v) => { uniqueRoQty += v; });
    const balanceQty = roundQty(uniqueRoQty - d.totalLiftedQty, 5);
    const liftingPct = uniqueRoQty > 0 ? roundQty((d.totalLiftedQty / uniqueRoQty) * 100, 2) : 0;
    return {
      district: d.district,
      uniqueRoCount: d.roQtyMap.size,
      commodityCount: d.commodities.size,
      tpCount: d.tpCount,
      uniqueRoQty: roundQty(uniqueRoQty, 5),
      totalLiftedQty: roundQty(d.totalLiftedQty, 5),
      balanceQty,
      liftingPct,
      totalNetWeight: roundQty(d.totalNetWeight, 5),
      totalBags: d.totalBags,
      epodDoneCount: d.epodDoneCount
    };
  }).sort((a, b) => b.uniqueRoQty - a.uniqueRoQty || b.totalLiftedQty - a.totalLiftedQty);

  const commoditySummary = Array.from(commodityMap.values()).map((c) => {
    let uniqueRoQty = 0;
    c.roQtyMap.forEach((v) => { uniqueRoQty += v; });
    const balanceQty = roundQty(uniqueRoQty - c.totalLiftedQty, 5);
    const liftingPct = uniqueRoQty > 0 ? roundQty((c.totalLiftedQty / uniqueRoQty) * 100, 2) : 0;
    return {
      commodity: c.commodity,
      uniqueRoCount: c.roQtyMap.size,
      districtCount: c.districts.size,
      tpCount: c.tpCount,
      uniqueRoQty: roundQty(uniqueRoQty, 5),
      totalLiftedQty: roundQty(c.totalLiftedQty, 5),
      balanceQty,
      liftingPct,
      totalNetWeight: roundQty(c.totalNetWeight, 5),
      totalBags: c.totalBags,
      epodDoneCount: c.epodDoneCount
    };
  }).sort((a, b) => b.uniqueRoQty - a.uniqueRoQty || b.totalLiftedQty - a.totalLiftedQty);

  const dailyTrend = Array.from(dailyMap.values())
    .map((d) => ({
      tpDate: d.tpDate,
      uniqueRoCount: d.roSet.size,
      tpCount: d.tpCount,
      liftedQty: roundQty(d.liftedQty, 5),
      bagsCount: d.bagsCount
    }))
    .sort((a, b) => a.tpDate.localeCompare(b.tpDate));

  const overallBalanceQty = roundQty(uniqueRoQtyTotal - totalLiftedQty, 5);
  const overallLiftingPct = uniqueRoQtyTotal > 0 ? roundQty((totalLiftedQty / uniqueRoQtyTotal) * 100, 2) : 0;

  return {
    kpi: {
      uniqueRoCount: roMap.size,
      totalTpCount: filteredRows.length,
      uniqueRoQty: roundQty(uniqueRoQtyTotal, 5),
      totalLiftedQty: roundQty(totalLiftedQty, 5),
      balanceQty: overallBalanceQty,
      liftingPct: overallLiftingPct,
      totalNetWeight: roundQty(totalNetWeight, 5),
      totalIndentQty: roundQty(totalIndentQty, 5),
      totalBags,
      epodDoneCount,
      epodPct: filteredRows.length > 0 ? roundQty((epodDoneCount / filteredRows.length) * 100, 1) : 0,
      districtCount: distinctDistricts.size,
      commodityCount: distinctCommodities.size,
      vehicleCount: distinctVehicles.size,
      transporterCount: distinctTransporters.size
    },
    districtSummary,
    commoditySummary,
    roSummary,
    dailyTrend
  };
};

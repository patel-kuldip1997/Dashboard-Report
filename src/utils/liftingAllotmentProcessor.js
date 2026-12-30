// Processor & Aggregation Utilities for Lifting Against Allotment (Wheat & Rice)
// Handles post-filter deduplication of Total RO Quantity(MT) per unique RO ID,
// splits cleanly into Wheat vs Rice reports, and computes Total Lifting(MT),
// Balance Qty(MT), and Unlifted Qty(MT) per District.

export const roundQty = (val, decimals = 4) => {
  const num = Number(val);
  if (!Number.isFinite(num)) return 0;
  const factor = Math.pow(10, decimals);
  return Math.round(num * factor) / factor;
};

export const formatQty = (val, decimals = 4) => {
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

export const getGrainCategory = (commodity = '') => {
  const s = String(commodity || '').toLowerCase();
  if (s.includes('wheat')) return 'wheat';
  if (s.includes('rice')) return 'rice';
  return 'other';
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

export const getFilterOptions = (rows = [], grain = 'all') => {
  const tpDateSet = new Set();
  const roMonthSet = new Set();
  const districtSet = new Set();
  const commoditySet = new Set();

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (r.tpDate && r.tpDate !== 'N/A') tpDateSet.add(r.tpDate);
    if (r.roMonth && r.roMonth !== 'N/A') roMonthSet.add(String(r.roMonth).trim());
    if (r.district && r.district !== 'N/A') districtSet.add(r.district);

    const rowGrain = r.grainGroup || getGrainCategory(r.commodity);
    if (grain === 'all' || rowGrain === grain) {
      if (r.commodity && r.commodity !== 'N/A') commoditySet.add(r.commodity);
    }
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

// MultiSelect semantics matching App.jsx:
// selected === null => All selected; Array => only listed items selected ([] => none selected)
export const filterLiftingAllotmentRows = (rows = [], filters = {}) => {
  const {
    grain = 'all',
    districts = null,
    commodities = null,
    roMonths = null,
    tpDates = null,
    search = ''
  } = filters || {};

  if (Array.isArray(districts) && districts.length === 0) return [];
  if (Array.isArray(commodities) && commodities.length === 0) return [];
  if (Array.isArray(roMonths) && roMonths.length === 0) return [];
  if (Array.isArray(tpDates) && tpDates.length === 0) return [];

  const distSet = Array.isArray(districts) ? new Set(districts) : null;
  const commSet = Array.isArray(commodities) ? new Set(commodities) : null;
  const monthSet = Array.isArray(roMonths) ? new Set(roMonths.map((m) => String(m).trim())) : null;
  const dateSet = Array.isArray(tpDates) ? new Set(tpDates) : null;
  const q = String(search || '').trim().toLowerCase();

  return rows.filter((r) => {
    if (grain && grain !== 'all') {
      const rowGrain = r.grainGroup || getGrainCategory(r.commodity);
      if (rowGrain !== grain) return false;
    }

    if (distSet && !distSet.has(r.district)) return false;
    if (commSet && !commSet.has(r.commodity)) return false;
    if (monthSet && !monthSet.has(String(r.roMonth).trim())) return false;
    if (dateSet && !dateSet.has(r.tpDate)) return false;

    if (q) {
      const hay = `${r.district} ${r.commodity} ${r.roId} ${r.roNumber} ${r.refNo} ${r.tpNumber} ${r.roMonth} ${r.tpDate}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }

    return true;
  });
};

export const computeLiftingAllotmentMetrics = (filteredRows = []) => {
  const roMap = new Map();
  const districtMap = new Map();

  let totalLiftedQty = 0;
  let totalEpodDeliveredQty = 0;
  let totalBags = 0;
  let epodDoneCount = 0;

  for (let i = 0; i < filteredRows.length; i++) {
    const r = filteredRows[i];
    const roKey = getRoDedupeKey(r);
    const roQty = Number(r.totalRoQty) || 0;
    const liftedQty = Number(r.finalQtyAllocated) || 0;
    const epodOk = isEpodDone(r.epodStatus);
    const deliveredQty = epodOk ? liftedQty : 0;
    const bags = Number(r.bagsCount) || 0;

    totalLiftedQty += liftedQty;
    totalEpodDeliveredQty += deliveredQty;
    totalBags += bags;
    if (epodOk) epodDoneCount++;

    // Unique RO deduplication globally
    let roEntry = roMap.get(roKey);
    if (!roEntry) {
      roEntry = { totalRoQty: roQty };
      roMap.set(roKey, roEntry);
    } else if (roQty > roEntry.totalRoQty) {
      roEntry.totalRoQty = roQty;
    }

    // District grouping (deduplicating Total RO Qty per unique RO ID within district)
    const distName = r.district || 'Unknown';
    let dEntry = districtMap.get(distName);
    if (!dEntry) {
      dEntry = {
        district: distName,
        roQtyMap: new Map(),
        tpCount: 0,
        totalLiftedQty: 0,
        epodDeliveredQty: 0,
        totalBags: 0
      };
      districtMap.set(distName, dEntry);
    }
    const prevRo = dEntry.roQtyMap.get(roKey) || 0;
    if (!dEntry.roQtyMap.has(roKey) || roQty > prevRo) {
      dEntry.roQtyMap.set(roKey, Math.max(prevRo, roQty));
    }
    dEntry.tpCount += 1;
    dEntry.totalLiftedQty += liftedQty;
    dEntry.epodDeliveredQty += deliveredQty;
    dEntry.totalBags += bags;
  }

  let uniqueRoQtyTotal = 0;
  roMap.forEach((v) => { uniqueRoQtyTotal += v.totalRoQty; });

  const districtSummary = Array.from(districtMap.values())
    .map((d) => {
      let uniqueRoQty = 0;
      d.roQtyMap.forEach((v) => { uniqueRoQty += v; });
      const totalLifted = roundQty(d.totalLiftedQty, 4);
      const balanceQty = roundQty(Math.max(0, uniqueRoQty - d.totalLiftedQty), 4);
      const epodDeliveredQty = roundQty(d.epodDeliveredQty, 4);
      const pendingEpodQty = roundQty(Math.max(0, d.totalLiftedQty - d.epodDeliveredQty), 4);
      const unliftedQty = roundQty(Math.max(0, uniqueRoQty - d.epodDeliveredQty), 4);
      const liftingPct = uniqueRoQty > 0 ? roundQty((d.totalLiftedQty / uniqueRoQty) * 100, 2) : 0;

      return {
        district: d.district,
        uniqueRoCount: d.roQtyMap.size,
        tpCount: d.tpCount,
        uniqueRoQty: roundQty(uniqueRoQty, 4),
        totalLiftedQty: totalLifted,
        balanceQty,
        unliftedQty,
        epodDeliveredQty,
        pendingEpodQty,
        liftingPct,
        totalBags: d.totalBags
      };
    })
    .sort((a, b) => a.district.localeCompare(b.district));

  const overallBalanceQty = roundQty(Math.max(0, uniqueRoQtyTotal - totalLiftedQty), 4);
  const overallPendingEpodQty = roundQty(Math.max(0, totalLiftedQty - totalEpodDeliveredQty), 4);
  const overallUnliftedQty = roundQty(Math.max(0, uniqueRoQtyTotal - totalEpodDeliveredQty), 4);
  const overallLiftingPct = uniqueRoQtyTotal > 0 ? roundQty((totalLiftedQty / uniqueRoQtyTotal) * 100, 2) : 0;

  return {
    kpi: {
      uniqueRoCount: roMap.size,
      totalTpCount: filteredRows.length,
      uniqueRoQty: roundQty(uniqueRoQtyTotal, 4),
      totalLiftedQty: roundQty(totalLiftedQty, 4),
      balanceQty: overallBalanceQty,
      unliftedQty: overallUnliftedQty,
      epodDeliveredQty: roundQty(totalEpodDeliveredQty, 4),
      pendingEpodQty: overallPendingEpodQty,
      liftingPct: overallLiftingPct,
      totalBags,
      epodDoneCount
    },
    districtSummary
  };
};

export const filterDistrictRowsByUnlifted = (districtRows = [], unliftedFilter = {}) => {
  const { mode = 'all', min = '', max = '' } = unliftedFilter || {};

  const filtered = districtRows.filter((row) => {
    const val = Number(row.unliftedQty) || 0;
    if (mode === 'gt0') return val > 0.0001;
    if (mode === 'eq0') return val <= 0.0001;
    if (mode === 'gt100') return val >= 100;
    if (mode === 'gt500') return val >= 500;
    if (mode === 'gt1000') return val >= 1000;
    if (mode === 'custom') {
      const minVal = min !== '' && !isNaN(Number(min)) ? Number(min) : null;
      const maxVal = max !== '' && !isNaN(Number(max)) ? Number(max) : null;
      if (minVal !== null && val < minVal) return false;
      if (maxVal !== null && val > maxVal) return false;
    }
    return true;
  });

  const totals = filtered.reduce(
    (acc, r) => {
      acc.uniqueRoCount += r.uniqueRoCount;
      acc.tpCount += r.tpCount;
      acc.uniqueRoQty += r.uniqueRoQty;
      acc.totalLiftedQty += r.totalLiftedQty;
      acc.balanceQty += r.balanceQty;
      acc.unliftedQty += r.unliftedQty;
      acc.epodDeliveredQty += r.epodDeliveredQty;
      acc.pendingEpodQty += r.pendingEpodQty;
      return acc;
    },
    {
      uniqueRoCount: 0,
      tpCount: 0,
      uniqueRoQty: 0,
      totalLiftedQty: 0,
      balanceQty: 0,
      unliftedQty: 0,
      epodDeliveredQty: 0,
      pendingEpodQty: 0
    }
  );

  totals.uniqueRoQty = roundQty(totals.uniqueRoQty, 4);
  totals.totalLiftedQty = roundQty(totals.totalLiftedQty, 4);
  totals.balanceQty = roundQty(totals.balanceQty, 4);
  totals.unliftedQty = roundQty(totals.unliftedQty, 4);
  totals.epodDeliveredQty = roundQty(totals.epodDeliveredQty, 4);
  totals.pendingEpodQty = roundQty(totals.pendingEpodQty, 4);
  totals.liftingPct = totals.uniqueRoQty > 0 ? roundQty((totals.totalLiftedQty / totals.uniqueRoQty) * 100, 2) : 0;

  return { rows: filtered, totals };
};

const EMPTY_GRAIN_METRICS = {
  uniqueRoCount: 0,
  tpCount: 0,
  uniqueRoQty: 0,
  totalLiftedQty: 0,
  balanceQty: 0,
  unliftedQty: 0,
  epodDeliveredQty: 0,
  pendingEpodQty: 0,
  liftingPct: 0,
  totalBags: 0
};

export const computeCombinedWheatRiceRows = (rawRows = [], filters = {}, unliftedFilter = {}) => {
  const wheatFiltered = filterLiftingAllotmentRows(rawRows, { ...filters, grain: 'wheat' });
  const riceFiltered = filterLiftingAllotmentRows(rawRows, { ...filters, grain: 'rice' });

  const wheatMetrics = computeLiftingAllotmentMetrics(wheatFiltered);
  const riceMetrics = computeLiftingAllotmentMetrics(riceFiltered);

  const wheatByDist = new Map(wheatMetrics.districtSummary.map((r) => [r.district, r]));
  const riceByDist = new Map(riceMetrics.districtSummary.map((r) => [r.district, r]));

  const allDistricts = Array.from(new Set([...wheatByDist.keys(), ...riceByDist.keys()])).sort((a, b) =>
    a.localeCompare(b)
  );

  const merged = allDistricts.map((district) => {
    const w = wheatByDist.get(district) || { district, ...EMPTY_GRAIN_METRICS };
    const r = riceByDist.get(district) || { district, ...EMPTY_GRAIN_METRICS };
    return {
      district,
      wheat: w,
      rice: r,
      unliftedQty: roundQty((w.unliftedQty || 0) + (r.unliftedQty || 0), 4)
    };
  });

  const { mode = 'all', min = '', max = '' } = unliftedFilter || {};
  const filtered = merged.filter((item) => {
    const val = Number(item.unliftedQty) || 0;
    if (mode === 'gt0') return val > 0.0001;
    if (mode === 'eq0') return val <= 0.0001;
    if (mode === 'gt100') return val >= 100;
    if (mode === 'gt500') return val >= 500;
    if (mode === 'gt1000') return val >= 1000;
    if (mode === 'custom') {
      const minVal = min !== '' && !isNaN(Number(min)) ? Number(min) : null;
      const maxVal = max !== '' && !isNaN(Number(max)) ? Number(max) : null;
      if (minVal !== null && val < minVal) return false;
      if (maxVal !== null && val > maxVal) return false;
    }
    return true;
  });

  const sumBucket = (key) => {
    const acc = { ...EMPTY_GRAIN_METRICS };
    filtered.forEach((row) => {
      const g = row[key];
      acc.uniqueRoCount += g.uniqueRoCount;
      acc.tpCount += g.tpCount;
      acc.uniqueRoQty += g.uniqueRoQty;
      acc.totalLiftedQty += g.totalLiftedQty;
      acc.balanceQty += g.balanceQty;
      acc.unliftedQty += g.unliftedQty;
      acc.epodDeliveredQty += g.epodDeliveredQty;
      acc.pendingEpodQty += g.pendingEpodQty;
      acc.totalBags += g.totalBags;
    });
    acc.uniqueRoQty = roundQty(acc.uniqueRoQty, 4);
    acc.totalLiftedQty = roundQty(acc.totalLiftedQty, 4);
    acc.balanceQty = roundQty(acc.balanceQty, 4);
    acc.unliftedQty = roundQty(acc.unliftedQty, 4);
    acc.epodDeliveredQty = roundQty(acc.epodDeliveredQty, 4);
    acc.pendingEpodQty = roundQty(acc.pendingEpodQty, 4);
    acc.liftingPct = acc.uniqueRoQty > 0 ? roundQty((acc.totalLiftedQty / acc.uniqueRoQty) * 100, 2) : 0;
    return acc;
  };

  return {
    rows: filtered,
    totals: {
      wheat: sumBucket('wheat'),
      rice: sumBucket('rice')
    }
  };
};


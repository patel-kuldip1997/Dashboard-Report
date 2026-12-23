/**
 * Aggregation and filtering utilities for GSCSCL Last Mile Insight Command Center.
 */

export const MODULE_TITLES = {
  pie: 'Last Mile DC & EPOD (%)',
  funnel: 'Delivery Stage Summary',
  aadhaar_district: 'Aadhaar Verified EPOD (District-wise)',
  godown_epod: 'Last Mile EPOD % (District & Godown)',
  pending_alerts: 'Pending & Delay Alerts',
  geofence_audit: 'Geofence Radius & Aadhaar Verification Audit',
  lr_assignment: 'Last Mile DC Assignment Against LR Number',
  transporter_sla: 'Transporter Performance & SLA Scorecard',
  scheme_summary: 'Scheme-wise Allocation Summary (PDS / ICDS / MDM)',
  commodity_stock: 'Commodity-wise Bags & Metric Ton (MT) Dispatch',
  master_register: 'Master Last Mile DC Register'
};

export function filterLastMileInsightDcs(dcs = [], filters = {}) {
  const { search = '', district = 'ALL', transporter = 'ALL', scheme = 'ALL', stage = 'ALL' } = filters;
  const q = search.trim().toLowerCase();

  return dcs.filter(d => {
    if (district !== 'ALL' && d.district !== district) return false;
    if (transporter !== 'ALL' && d.transporter !== transporter) return false;
    if (scheme !== 'ALL' && !(d.schemes || []).includes(scheme)) return false;

    if (stage === 'DELIVERED' && d.stage !== 'DELIVERED') return false;
    if (stage === 'IN_TRANSIT' && d.stage !== 'IN_TRANSIT') return false;
    if (stage === 'AT_FPS_GEOFENCE' && d.stage !== 'AT_FPS_GEOFENCE') return false;
    if (stage === 'START_PENDING' && d.stage !== 'START_PENDING') return false;
    if (stage === 'UNASSIGNED' && d.stage !== 'UNASSIGNED') return false;
    if (stage === 'TRIP_CLOSURE' && d.flow !== 'Trip Closure') return false;
    if (stage === 'GEOFENCE_VIOLATION' && d.godownGeo !== 'OUTSIDE' && d.fpsGeo !== 'OUTSIDE') return false;
    if (stage === 'ALERTS' && (!d.flags || d.flags.length === 0)) return false;

    if (q) {
      const hay = `${d.refNo} ${d.district} ${d.godown} ${d.fpsName} ${d.fpsId} ${d.areaId} ${d.transporter} ${d.driverPhone} ${d.fpsPhone} ${d.vehicle} ${d.lrNumber} ${d.itemsSummary}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function computeDistrictAadhaarRows(dcs = [], search = '', sort = { key: 'total', dir: 'desc' }) {
  const map = new Map();
  dcs.forEach(d => {
    const key = d.district || 'UNKNOWN';
    if (!map.has(key)) {
      map.set(key, { name: key, total: 0, deliv: 0, verifiedDcs: 0, mem: 0, mt: 0, fpsOut: 0 });
    }
    const x = map.get(key);
    x.total++;
    x.mt += d.qtyMt || 0;
    if (d.stage === 'DELIVERED') x.deliv++;
    if ((d.verifiedMembers || 0) > 0) x.verifiedDcs++;
    x.mem += d.verifiedMembers || 0;
    if (d.fpsGeo === 'OUTSIDE') x.fpsOut++;
  });

  const allRows = Array.from(map.values());
  const maxes = {
    total: Math.max(1, ...allRows.map(x => x.total)),
    deliv: Math.max(1, ...allRows.map(x => x.deliv)),
    verifiedDcs: Math.max(1, ...allRows.map(x => x.verifiedDcs)),
    mem: Math.max(1, ...allRows.map(x => x.mem))
  };

  const q = search.trim().toLowerCase();
  const filtered = allRows
    .filter(x => !q || x.name.toLowerCase().includes(q))
    .sort((a, b) => {
      const mul = sort.dir === 'asc' ? 1 : -1;
      if (sort.key === 'name') return mul * a.name.localeCompare(b.name);
      return mul * ((a[sort.key] || 0) - (b[sort.key] || 0));
    });

  const totals = filtered.reduce(
    (s, r) => ({
      total: s.total + r.total,
      deliv: s.deliv + r.deliv,
      verifiedDcs: s.verifiedDcs + r.verifiedDcs,
      mem: s.mem + r.mem,
      mt: s.mt + r.mt
    }),
    { total: 0, deliv: 0, verifiedDcs: 0, mem: 0, mt: 0 }
  );

  return { allCount: allRows.length, rows: filtered, maxes, totals };
}

export function computeGodownEpodRows(dcs = [], search = '', sort = { key: 'total', dir: 'desc' }) {
  const map = new Map();
  dcs.forEach(d => {
    const key = `${d.district || 'UNKNOWN'}||${d.godown || '-'}`;
    if (!map.has(key)) {
      map.set(key, {
        district: d.district || 'UNKNOWN',
        godown: d.godown || '-',
        total: 0,
        deliv: 0,
        pend: 0,
        pendPct: 0,
        mem: 0,
        mt: 0
      });
    }
    const x = map.get(key);
    x.total++;
    x.mt += d.qtyMt || 0;
    x.mem += d.verifiedMembers || 0;
    if (d.stage === 'DELIVERED') x.deliv++;
    else x.pend++;
  });

  const allRows = Array.from(map.values()).map(x => ({
    ...x,
    pendPct: x.total ? Math.round((x.pend / x.total) * 100) : 0
  }));

  const q = search.trim().toLowerCase();
  const filtered = allRows
    .filter(x => !q || `${x.district} ${x.godown}`.toLowerCase().includes(q))
    .sort((a, b) => {
      const mul = sort.dir === 'asc' ? 1 : -1;
      if (sort.key === 'district') return mul * a.district.localeCompare(b.district);
      if (sort.key === 'godown') return mul * a.godown.localeCompare(b.godown);
      return mul * ((a[sort.key] || 0) - (b[sort.key] || 0));
    });

  const totals = filtered.reduce(
    (s, r) => ({ total: s.total + r.total, deliv: s.deliv + r.deliv, pend: s.pend + r.pend, mem: s.mem + r.mem }),
    { total: 0, deliv: 0, pend: 0, mem: 0 }
  );
  totals.pendPct = totals.total ? Math.round((totals.pend / totals.total) * 100) : 0;

  return { allCount: allRows.length, rows: filtered, totals };
}

export function computeStageFunnel(dcs = []) {
  const unass = dcs.filter(d => d.stage === 'UNASSIGNED').length;
  const startPend = dcs.filter(d => d.stage === 'START_PENDING').length;
  const onRoad = dcs.filter(d => d.stage === 'IN_TRANSIT').length;
  const atFps = dcs.filter(d => d.stage === 'AT_FPS_GEOFENCE').length;
  const delivPendClose = dcs.filter(d => d.stage === 'DELIVERED' && d.flow === 'Trip Closure').length;
  const delivClosed = dcs.filter(d => d.stage === 'DELIVERED' && d.flow !== 'Trip Closure').length;
  const total = Math.max(dcs.length, 1);

  return [
    { key: 'UNASSIGNED', label: '1. Vehicle Unassigned (LM-Transporter / No LR)', val: unass, pct: Number(((unass / total) * 100).toFixed(1)), color: '#EF4444' },
    { key: 'START_PENDING', label: '2. Assigned - Trip Start Pending at Godown', val: startPend, pct: Number(((startPend / total) * 100).toFixed(1)), color: '#F97316' },
    { key: 'IN_TRANSIT', label: '3. En-Route / Start Trip Active (start_trip)', val: onRoad, pct: Number(((onRoad / total) * 100).toFixed(1)), color: '#0284C7' },
    { key: 'AT_FPS_GEOFENCE', label: '4. At FPS Geofence Check (del3 / del5 / del6)', val: atFps, pct: Number(((atFps / total) * 100).toFixed(1)), color: '#D97706' },
    { key: 'TRIP_CLOSURE', label: '5a. EPOD Delivered - Awaiting End-Trip Closure', val: delivPendClose, pct: Number(((delivPendClose / total) * 100).toFixed(1)), color: '#7C3AED' },
    { key: 'CLOSED', label: '5b. Fully Closed & Verified (End / Subprocess)', val: delivClosed, pct: Number(((delivClosed / total) * 100).toFixed(1)), color: '#15803D' }
  ];
}

export function computeLrGroups(dcs = []) {
  const lrMap = new Map();
  let noLrUnassigned = 0;
  let noLrStartPend = 0;

  dcs.forEach(d => {
    if (!d.lrNumber) {
      if (d.stage === 'UNASSIGNED') noLrUnassigned++;
      else noLrStartPend++;
      return;
    }
    if (!lrMap.has(d.lrNumber)) {
      lrMap.set(d.lrNumber, {
        lrNumber: d.lrNumber,
        district: d.district,
        godown: d.godown,
        transporter: d.transporter,
        vehicle: d.vehicle,
        driverPhone: d.driverPhone,
        dcList: [],
        totalMt: 0,
        delivCount: 0,
        pendCount: 0,
        verifiedMembers: 0,
        fpsOutCount: 0
      });
    }
    const g = lrMap.get(d.lrNumber);
    g.dcList.push(d);
    g.totalMt += d.qtyMt || 0;
    if (d.stage === 'DELIVERED') g.delivCount++;
    else g.pendCount++;
    g.verifiedMembers += d.verifiedMembers || 0;
    if (d.fpsGeo === 'OUTSIDE') g.fpsOutCount++;
  });

  const list = Array.from(lrMap.values()).sort((a, b) => b.dcList.length - a.dcList.length || b.totalMt - a.totalMt);
  return { list, noLrUnassigned, noLrStartPend };
}

export function computeTransporterRows(dcs = []) {
  const tMap = new Map();
  dcs.forEach(d => {
    const key = d.transporter || 'UNASSIGNED';
    if (!tMap.has(key)) {
      tMap.set(key, {
        name: key,
        dcs: 0,
        deliv: 0,
        unass: 0,
        mt: 0,
        transits: [],
        assignLags: [],
        vehs: new Set(),
        lrs: new Set(),
        fpsOut: 0,
        noLogin: 0
      });
    }
    const x = tMap.get(key);
    x.dcs++;
    x.mt += d.qtyMt || 0;
    if (d.vehicle) x.vehs.add(d.vehicle);
    if (d.lrNumber) x.lrs.add(d.lrNumber);
    if (d.stage === 'DELIVERED') x.deliv++;
    if (d.stage === 'UNASSIGNED') x.unass++;
    if (d.fpsGeo === 'OUTSIDE') x.fpsOut++;
    if (d.vehicle && !d.loginOk) x.noLogin++;
    if (d.transitMins !== null && d.transitMins !== undefined) x.transits.push(d.transitMins);
    if (d.assignLagMins !== null && d.assignLagMins !== undefined) x.assignLags.push(d.assignLagMins);
  });

  return Array.from(tMap.values())
    .map(t => ({
      name: t.name,
      dcs: t.dcs,
      deliv: t.deliv,
      delivPct: t.dcs ? Math.round((t.deliv / t.dcs) * 100) : 0,
      lrCount: t.lrs.size,
      vehCount: t.vehs.size,
      fpsOut: t.fpsOut,
      noLogin: t.noLogin,
      avgLagMins: t.assignLags.length ? Math.round(t.assignLags.reduce((s, v) => s + v, 0) / t.assignLags.length) : null,
      avgTransitMins: t.transits.length ? Math.round(t.transits.reduce((s, v) => s + v, 0) / t.transits.length) : null,
      mt: t.mt
    }))
    .sort((a, b) => b.dcs - a.dcs);
}

export function computeSchemeAndCommodityRows(dcs = []) {
  const schemeStats = {
    PDS: { dcs: 0, mt: 0, deliv: 0 },
    ICDS: { dcs: 0, mt: 0, deliv: 0 },
    MDM: { dcs: 0, mt: 0, deliv: 0 }
  };
  let multiCount = 0;
  const commMap = new Map();

  dcs.forEach(d => {
    const schemes = d.schemes || [];
    if (schemes.length > 1) multiCount++;
    const sMt = d.schemeMt || [0, 0, 0];
    if (schemes.includes('PDS')) {
      schemeStats.PDS.dcs++;
      schemeStats.PDS.mt += sMt[0] || 0;
      if (d.stage === 'DELIVERED') schemeStats.PDS.deliv++;
    }
    if (schemes.includes('ICDS')) {
      schemeStats.ICDS.dcs++;
      schemeStats.ICDS.mt += sMt[1] || 0;
      if (d.stage === 'DELIVERED') schemeStats.ICDS.deliv++;
    }
    if (schemes.includes('MDM')) {
      schemeStats.MDM.dcs++;
      schemeStats.MDM.mt += sMt[2] || 0;
      if (d.stage === 'DELIVERED') schemeStats.MDM.deliv++;
    }

    (d.commodities || []).forEach(c => {
      const k = `${c.scheme || 'OTHER'}||${c.name}`;
      if (!commMap.has(k)) {
        commMap.set(k, { name: c.name, scheme: c.scheme || 'OTHER', dcCount: 0, bags: 0, kg: 0 });
      }
      const agg = commMap.get(k);
      agg.dcCount++;
      agg.bags += c.bags || 0;
      agg.kg += c.kg || 0;
    });
  });

  const commodities = Array.from(commMap.values()).sort((a, b) => b.kg - a.kg);
  return { schemeStats, multiCount, commodities };
}

export function computeGeofenceSummary(dcs = []) {
  const gdPass = dcs.filter(d => d.godownGeo === 'PASS').length;
  const gdOut = dcs.filter(d => d.godownGeo === 'OUTSIDE').length;
  const gdPend = dcs.filter(d => d.godownGeo === 'PENDING' || d.godownGeo === 'NO_GPS').length;

  const fpsPass = dcs.filter(d => d.fpsGeo === 'PASS').length;
  const fpsOut = dcs.filter(d => d.fpsGeo === 'OUTSIDE').length;
  const fpsPend = dcs.filter(d => d.fpsGeo === 'PENDING').length;

  const wideFps = dcs.filter(d => d.fpsRadiusKm !== null && d.fpsRadiusKm > 0.5).length;
  const wideGd = dcs.filter(d => d.godownRadiusKm !== null && d.godownRadiusKm > 0.5).length;

  const deliv = dcs.filter(d => d.stage === 'DELIVERED');
  const totalMem = dcs.reduce((s, d) => s + (d.verifiedMembers || 0), 0);
  const mem2 = deliv.filter(d => d.verifiedMembers === 2).length;
  const mem3Plus = deliv.filter(d => d.verifiedMembers >= 3).length;
  const mem0Deliv = deliv.filter(d => (d.verifiedMembers || 0) === 0).length;

  const loginNo = dcs.filter(d => d.vehicle && !d.loginOk).length;
  const imeiMatch = dcs.filter(d => d.imeiOk).length;
  const fullProof3 = deliv.filter(d => d.proofCount === 3).length;

  return {
    gdPass,
    gdOut,
    gdPend,
    fpsPass,
    fpsOut,
    fpsPend,
    wideFps,
    wideGd,
    totalDeliv: deliv.length,
    totalMem,
    mem2,
    mem3Plus,
    mem0Deliv,
    loginNo,
    imeiMatch,
    fullProof3
  };
}

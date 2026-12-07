import React, { useState, useMemo, useEffect } from 'react';
import {
  Truck,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Building2,
  Info
} from 'lucide-react';

export const DEFAULT_FM_VEHICLE_SUMMARY_CONFIG = [
  { id: 'srNo', label: 'Sr. No.', visible: true },
  { id: 'district', label: 'District', visible: true },
  { id: 'transporterName', label: 'Transporter Name', visible: true },
  { id: 'registeredCount', label: 'Registered Vehicles', visible: true },
  { id: 'usedCount', label: 'Used Vehicle', visible: true },
  { id: 'unusedCount', label: 'Unused Vehicle', visible: true },
  { id: 'usagePercent', label: 'Used %', visible: true },
  { id: 'usedVehiclesWithCount', label: 'Used Vehicles (Trips)', visible: true },
  { id: 'unusedVehiclesList', label: 'Unused Vehicles', visible: true }
];

export const DEFAULT_FM_VEHICLE_COUNT_SUMMARY_CONFIG = [
  { id: 'srNo', label: 'Sr. No.', visible: true },
  { id: 'district', label: 'District', visible: true },
  { id: 'transporterName', label: 'Transporter Name', visible: true },
  { id: 'registeredCount', label: 'Registered Vehicles', visible: true },
  { id: 'usedCount', label: 'Used Vehicle', visible: true },
  { id: 'unusedCount', label: 'Unused Vehicle', visible: true },
  { id: 'usagePercent', label: 'Used %', visible: true }
];

export const DEFAULT_FM_VEHICLE_DETAIL_CONFIG = [
  { id: 'srNo', label: 'Sr. No.', visible: true },
  { id: 'district', label: 'District', visible: true },
  { id: 'transporterName', label: 'Transporter Name', visible: true },
  { id: 'branchKey', label: 'Mapping ID', visible: true },
  { id: 'vehicleNo', label: 'Vehicle Number', visible: true },
  { id: 'allMappedDistricts', label: 'Mapped Districts', visible: true },
  { id: 'capacityMt', label: 'Capacity (MT)', visible: true },
  { id: 'vmTransporterName', label: 'VM Transporter Name', visible: false },
  { id: 'truckType', label: 'Truck Type', visible: false },
  { id: 'loginStatus', label: 'Login Status', visible: false },
  { id: 'vehicleAvailable', label: 'Available?', visible: false },
  { id: 'usageStatus', label: 'RO4 Status', visible: false },
  { id: 'ro4OwnBranchTrips', label: 'Branch Trips (RO4)', visible: false },
  { id: 'ro4TotalTrips', label: 'Total RO4 Trips', visible: false },
  { id: 'ro4DistrictSummary', label: 'RO4 Districts (Trips)', visible: false },
  { id: 'remarks', label: 'Mapping Remarks', visible: false }
];

export const buildFmVehicleDetailGroupedRows = (records = []) => {
  const byDistrict = new Map();
  (records || []).forEach(r => {
    if (!r || r.isSubtotal || r.isGrandTotal) return;
    const dist = r.district || '(Unmapped District)';
    if (!byDistrict.has(dist)) byDistrict.set(dist, []);
    byDistrict.get(dist).push(r);
  });

  const sortedDistricts = Array.from(byDistrict.keys()).sort((a, b) => a.localeCompare(b));
  const rows = [];
  const uniqueVehiclesSet = new Set();
  let totalVehicles = 0;

  sortedDistricts.forEach(dist => {
    const list = byDistrict.get(dist);
    const distUniqueVeh = new Set();
    let distSr = 1;
    list.forEach(r => {
      const vehKey = r.vehicleNorm || r.vehicleNo;
      if (vehKey) {
        distUniqueVeh.add(vehKey);
        uniqueVehiclesSet.add(vehKey);
      }
      rows.push({
        ...r,
        srNo: distSr++,
        isSubtotal: false,
        isGrandTotal: false
      });
    });
    totalVehicles += list.length;
    rows.push({
      key: `${dist}___DETAIL_SUBTOTAL`,
      district: `${dist} Total`,
      vehicleCount: distUniqueVeh.size || list.length,
      vehicleCountLabel: `${list.length} ${list.length === 1 ? 'Vehicle' : 'Vehicles'}`,
      isSubtotal: true,
      isGrandTotal: false
    });
  });

  if (rows.length > 0) {
    const uniqueCount = uniqueVehiclesSet.size || totalVehicles;
    rows.push({
      key: 'DETAIL_GRAND_TOTAL',
      district: uniqueCount !== totalVehicles ? 'Grand Total (Unique)' : 'Grand Total',
      vehicleCount: uniqueCount,
      vehicleCountLabel: uniqueCount !== totalVehicles
        ? `${uniqueCount} Unique Vehicles (${totalVehicles} Mappings)`
        : `${totalVehicles} ${totalVehicles === 1 ? 'Vehicle' : 'Vehicles'}`,
      isSubtotal: true,
      isGrandTotal: true
    });
  }

  return rows;
};

export const calculateFmVehicleRegisteredSummary = (records = []) => {
  const groupsMap = new Map();
  const globalUniqueVeh = new Set();
  const globalUsedVeh = new Set();
  const globalUnusedVeh = new Set();

  (records || []).forEach(r => {
    if (!r || r.isSubtotal || r.isGrandTotal) return;
    const dist = r.district || '(Unmapped District)';
    const trans = r.transporterName || '(Unmapped Transporter)';
    const branch = r.branchKey || '(UNMAPPED)';
    const key = `${dist}|||${trans}|||${branch}`;

    if (!groupsMap.has(key)) {
      groupsMap.set(key, {
        key,
        district: dist,
        transporterName: trans,
        branchKey: branch,
        tenderYear: r.tenderYear || '',
        vehiclesMap: new Map(),
        multiMappedCount: 0,
        alertCount: 0
      });
    }
    const g = groupsMap.get(key);
    if (!g.tenderYear && r.tenderYear) g.tenderYear = r.tenderYear;

    const vehKey = r.vehicleNorm || r.vehicleNo;
    if (!g.vehiclesMap.has(vehKey)) {
      const ownTrips = Number(r.ro4OwnBranchTrips) || 0;
      const totalTrips = Number(r.ro4TotalTrips) || 0;
      g.vehiclesMap.set(vehKey, {
        vehicleNo: r.vehicleNo,
        vehicleNorm: vehKey,
        isUsedInRo4: Boolean(r.isUsedInRo4),
        isUsedInBranch: ownTrips > 0,
        trips: ownTrips,
        totalTrips,
        otherTrips: Number(r.ro4OtherBranchTrips) || 0,
        isCrossDistrictUsed: Boolean(r.isCrossDistrictUsed),
        hasNameMismatch: Boolean(r.hasNameMismatch),
        isMultiMapped: Boolean(r.isMultiMapped),
        allMappedDistricts: r.allMappedDistricts || '',
        ro4DistrictSummary: r.ro4DistrictSummary || ''
      });
      if (r.isMultiMapped) g.multiMappedCount += 1;
    }

    if (r.hasNameMismatch || r.isMultiMapped || r.isCrossDistrictUsed || r.hasUnmatchedBranch) {
      g.alertCount += 1;
    }

    globalUniqueVeh.add(vehKey);
    if (r.isUsedInRo4) globalUsedVeh.add(vehKey);
    else globalUnusedVeh.add(vehKey);
  });

  const byDistrict = new Map();
  groupsMap.forEach(g => {
    if (!byDistrict.has(g.district)) byDistrict.set(g.district, []);
    byDistrict.get(g.district).push(g);
  });

  const sortedDistricts = Array.from(byDistrict.keys()).sort((a, b) => a.localeCompare(b));
  const rows = [];

  let gtRegistered = 0;
  let gtUsed = 0;
  let gtUnused = 0;
  let gtRo4Trips = 0;
  let transporterCount = 0;

  sortedDistricts.forEach((dist, distIdx) => {
    const districtSr = distIdx + 1;
    const list = byDistrict.get(dist).sort((a, b) => a.transporterName.localeCompare(b.transporterName));
    let distReg = 0;
    let distUsed = 0;
    let distUnused = 0;
    let distTrips = 0;

    list.forEach((g, idx) => {
      transporterCount += 1;
      const allVehs = Array.from(g.vehiclesMap.values());
      const usedVehs = allVehs.filter(v => v.isUsedInBranch).sort((a, b) => b.trips - a.trips || a.vehicleNo.localeCompare(b.vehicleNo));
      const unusedVehs = allVehs.filter(v => !v.isUsedInBranch).sort((a, b) => a.vehicleNo.localeCompare(b.vehicleNo));

      const registeredCount = allVehs.length;
      const usedCount = usedVehs.length;
      const unusedCount = unusedVehs.length;
      const ro4Trips = usedVehs.reduce((sum, v) => sum + v.trips, 0);
      const usagePercent = registeredCount > 0 ? `${((usedCount / registeredCount) * 100).toFixed(1)}%` : '0.0%';

      const usedVehiclesWithCount = usedVehs
        .map(v => `${v.vehicleNo} (${v.trips})`)
        .join(', ');
      const unusedVehiclesList = unusedVehs
        .map(v => (v.totalTrips > 0 ? `${v.vehicleNo} [Other: ${v.totalTrips}]` : v.vehicleNo))
        .join(', ');

      distReg += registeredCount;
      distUsed += usedCount;
      distUnused += unusedCount;
      distTrips += ro4Trips;

      gtRegistered += registeredCount;
      gtUsed += usedCount;
      gtUnused += unusedCount;
      gtRo4Trips += ro4Trips;

      rows.push({
        key: g.key,
        districtSr,
        isFirstInDistrict: idx === 0,
        isLastInDistrict: idx === list.length - 1,
        districtRowSpan: list.length,
        district: g.district,
        transporterName: g.transporterName,
        branchKey: g.branchKey,
        tenderYear: g.tenderYear,
        registeredCount,
        usedCount,
        unusedCount,
        usagePercent,
        ro4Trips,
        usedVehiclesWithCount,
        unusedVehiclesList,
        usedVehiclesDetail: usedVehs,
        unusedVehiclesDetail: unusedVehs,
        multiMappedCount: g.multiMappedCount,
        alertCount: g.alertCount,
        isSubtotal: false,
        isGrandTotal: false
      });
    });

    if (list.length >= 1) {
      rows.push({
        key: `${dist}___SUBTOTAL`,
        district: `${dist} Total`,
        transporterName: `${list.length} Transporter${list.length > 1 ? 's' : ''}`,
        branchKey: '',
        tenderYear: '',
        registeredCount: distReg,
        usedCount: distUsed,
        unusedCount: distUnused,
        usagePercent: distReg > 0 ? `${((distUsed / distReg) * 100).toFixed(1)}%` : '0.0%',
        ro4Trips: distTrips,
        usedVehiclesWithCount: '',
        unusedVehiclesList: '',
        isSubtotal: true,
        isGrandTotal: false
      });
    }
  });

  const uniqueRegCount = globalUniqueVeh.size;
  const uniqueUsedCount = globalUsedVeh.size;
  const uniqueUnusedCount = globalUnusedVeh.size;
  const uniqueUsagePercent = uniqueRegCount > 0 ? `${((uniqueUsedCount / uniqueRegCount) * 100).toFixed(1)}%` : '0.0%';

  const grandTotal = {
    key: 'GRAND_TOTAL',
    district: uniqueRegCount !== gtRegistered ? 'Grand Total (Unique)' : 'Grand Total',
    transporterName: `${transporterCount} Transporters${gtRegistered !== uniqueRegCount ? ` · ${gtRegistered.toLocaleString()} District Mappings` : ''}`,
    branchKey: '',
    tenderYear: '',
    registeredCount: uniqueRegCount,
    usedCount: uniqueUsedCount,
    unusedCount: uniqueUnusedCount,
    usagePercent: uniqueUsagePercent,
    ro4Trips: gtRo4Trips,
    usedVehiclesWithCount: '',
    unusedVehiclesList: '',
    uniqueVehicleCount: uniqueRegCount,
    uniqueUsedCount,
    uniqueUnusedCount,
    mappingRegisteredCount: gtRegistered,
    mappingUsedCount: gtUsed,
    mappingUnusedCount: gtUnused,
    isSubtotal: true,
    isGrandTotal: true
  };

  if (rows.length > 0) {
    rows.push(grandTotal);
  }

  return {
    rows,
    grandTotal,
    districtCount: sortedDistricts.length,
    transporterCount
  };
};

export const buildFmVehicleVerticalSummaryRows = (summaryRows = []) => {
  const expanded = [];
  let distBuffer = [];
  let groupSr = 1;

  const flushDistBuffer = () => {
    if (distBuffer.length === 0) return;
    const distTotalRows = distBuffer.length;
    distBuffer.forEach((item, idx) => {
      expanded.push({
        ...item,
        isFirstInDistrict: idx === 0,
        isLastInDistrict: idx === distTotalRows - 1,
        districtRowSpan: distTotalRows
      });
    });
    distBuffer = [];
  };

  (summaryRows || []).forEach(r => {
    if (r.isSubtotal) {
      flushDistBuffer();
      expanded.push({ ...r, isFirstInDistrict: true, isFirstInTransporter: true });
      return;
    }
    const currentSr = groupSr++;
    const usedList = r.usedVehiclesDetail || [];
    const unusedList = r.unusedVehiclesDetail || [];
    const rowCount = Math.max(1, usedList.length, unusedList.length);
    for (let i = 0; i < rowCount; i++) {
      const u = usedList[i] || null;
      const un = unusedList[i] || null;
      const usedText = u ? `${u.vehicleNo} (${u.trips})` : '';
      const unusedText = un
        ? (un.totalTrips > 0 ? `${un.vehicleNo} [Other: ${un.totalTrips}]` : un.vehicleNo)
        : '';
      distBuffer.push({
        ...r,
        key: `${r.key}_v_${i}`,
        groupKey: r.key,
        groupSr: currentSr,
        isFirstInGroup: i === 0,
        isFirstInTransporter: i === 0,
        isLastInTransporter: i === rowCount - 1,
        transporterRowSpan: rowCount,
        usedVehiclesWithCount: usedText,
        unusedVehiclesList: unusedText,
        usedVehicleItem: u,
        unusedVehicleItem: un
      });
    }
  });

  flushDistBuffer();
  return expanded;
};

export default function FirstMileVehicleRegistered({
  records = [],
  stats = null,
  activeTab,
  setActiveTab,
  statusFilter,
  setStatusFilter,
  visibleColumns
}) {
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(50);

  useEffect(() => {
    setCurrentPage(1);
  }, [records.length, activeTab, statusFilter, itemsPerPage]);

  const kpiMetrics = useMemo(() => {
    const uniqueVeh = new Set();
    const usedVeh = new Set();
    const unusedVeh = new Set();
    const multiMappedVeh = new Set();
    const alertVeh = new Set();
    let totalRo4Trips = 0;
    let branchUsedCount = 0;
    let branchUnusedCount = 0;
    let unusedRowCount = 0;
    let multiMappedRows = 0;
    let alertRowCount = 0;
    let nameMismatchCount = 0;
    let crossDistrictCount = 0;
    const countedTripsVeh = new Set();

    records.forEach(r => {
      const k = r.vehicleNorm || r.vehicleNo;
      uniqueVeh.add(k);
      if (r.isUsedInRo4) {
        usedVeh.add(k);
        if (!countedTripsVeh.has(k)) {
          countedTripsVeh.add(k);
          totalRo4Trips += (Number(r.ro4TotalTrips) || 0);
        }
      } else {
        unusedVeh.add(k);
        unusedRowCount += 1;
      }

      if ((Number(r.ro4OwnBranchTrips) || 0) > 0) {
        branchUsedCount += 1;
      } else {
        branchUnusedCount += 1;
      }

      if (r.isMultiMapped) {
        multiMappedVeh.add(k);
        multiMappedRows += 1;
      }
      if (r.hasNameMismatch) nameMismatchCount += 1;
      if (r.isCrossDistrictUsed) crossDistrictCount += 1;
      if (r.hasNameMismatch || r.isCrossDistrictUsed || r.isMultiMapped || r.hasUnmatchedBranch) {
        alertVeh.add(k);
        alertRowCount += 1;
      }
    });

    const regCount = uniqueVeh.size;
    const usedCount = usedVeh.size;
    const unusedCount = unusedVeh.size;
    const usedPct = regCount > 0 ? ((usedCount / regCount) * 100).toFixed(1) : '0.0';
    const unusedPct = regCount > 0 ? ((unusedCount / regCount) * 100).toFixed(1) : '0.0';

    return {
      totalMappings: records.length,
      regCount,
      usedCount,
      unusedCount,
      unusedRowCount,
      branchUsedCount,
      branchUnusedCount,
      usedPct,
      unusedPct,
      totalRo4Trips,
      multiMappedVehCount: multiMappedVeh.size,
      multiMappedRows,
      alertCount: alertVeh.size,
      alertRowCount,
      nameMismatchCount,
      crossDistrictCount
    };
  }, [records]);

  const statusFilteredRecords = useMemo(() => {
    if (!statusFilter || statusFilter === 'all') return records;
    if (statusFilter === 'unused') return records.filter(r => !r.isUsedInRo4);
    if (statusFilter === 'branch_unused') return records.filter(r => (Number(r.ro4OwnBranchTrips) || 0) === 0);
    if (statusFilter === 'used') return records.filter(r => (Number(r.ro4OwnBranchTrips) || 0) > 0);
    if (statusFilter === 'multi_mapped') return records.filter(r => r.isMultiMapped);
    if (statusFilter === 'alerts') {
      return records.filter(r => r.hasNameMismatch || r.isCrossDistrictUsed || r.isMultiMapped || r.hasUnmatchedBranch);
    }
    return records;
  }, [records, statusFilter]);

  const { rows: summaryRows, districtCount, transporterCount } = useMemo(() => {
    const source = (statusFilter === 'alerts' || statusFilter === 'multi_mapped') ? statusFilteredRecords : records;
    return calculateFmVehicleRegisteredSummary(source);
  }, [records, statusFilteredRecords, statusFilter]);

  const summaryCols = useMemo(() => {
    if (visibleColumns && visibleColumns.length > 0 && (activeTab === 'summary' || activeTab === 'count-summary')) {
      return visibleColumns;
    }
    return activeTab === 'count-summary' ? DEFAULT_FM_VEHICLE_COUNT_SUMMARY_CONFIG : DEFAULT_FM_VEHICLE_SUMMARY_CONFIG;
  }, [visibleColumns, activeTab]);

  const detailCols = useMemo(() => {
    if (visibleColumns && visibleColumns.length > 0 && activeTab === 'vehicles') {
      return visibleColumns;
    }
    return DEFAULT_FM_VEHICLE_DETAIL_CONFIG.filter(c => c.visible !== false);
  }, [visibleColumns, activeTab]);

  const verticalSummaryRows = useMemo(() => {
    if (activeTab === 'count-summary') return summaryRows;
    return buildFmVehicleVerticalSummaryRows(summaryRows);
  }, [summaryRows, activeTab]);

  const activeSummaryRows = activeTab === 'count-summary' ? summaryRows : verticalSummaryRows;

  const groupedDetailRows = useMemo(() => {
    return buildFmVehicleDetailGroupedRows(statusFilteredRecords);
  }, [statusFilteredRecords]);

  const uniqueStatusVehCount = useMemo(() => {
    return new Set(statusFilteredRecords.map(r => r.vehicleNorm || r.vehicleNo)).size;
  }, [statusFilteredRecords]);

  const totalDetailPages = Math.max(1, Math.ceil(groupedDetailRows.length / itemsPerPage));
  const paginatedDetailRows = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return groupedDetailRows.slice(start, start + itemsPerPage);
  }, [groupedDetailRows, currentPage, itemsPerPage]);

  const numericSummaryCols = ['registeredCount', 'usedCount', 'unusedCount', 'usagePercent', 'ro4Trips'];
  const firstMetricIdx = summaryCols.findIndex(c => numericSummaryCols.includes(c.id));
  const summaryLeadingSpan = firstMetricIdx > 0 ? firstMetricIdx : 1;

  return (
    <div style={{ marginTop: '8px' }}>
      {/* KPI Cards */}
      <div className="dashboard-grid" style={{ marginBottom: '18px', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))' }}>
        <div
          className="kpi-card total"
          onClick={() => setStatusFilter('all')}
          style={{ padding: '16px 20px', borderRadius: '10px', cursor: 'pointer', borderLeft: '4px solid #3b82f6' }}
          title="Click to show all registered vehicle mappings"
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <div className="kpi-title" style={{ fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Unique Vehicles Registered</div>
              <div className="kpi-value" style={{ fontSize: '1.9rem', fontWeight: '700', marginTop: '4px' }}>
                {kpiMetrics.regCount.toLocaleString()}
              </div>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                {kpiMetrics.totalMappings.toLocaleString()} District Mappings · {districtCount} Districts
              </div>
            </div>
            <div style={{ padding: '10px', borderRadius: '50%', background: 'rgba(59, 130, 246, 0.12)', color: '#3b82f6' }}>
              <Truck size={24} />
            </div>
          </div>
        </div>

        <div
          className="kpi-card"
          onClick={() => { setStatusFilter('used'); setActiveTab('vehicles'); }}
          style={{ padding: '16px 20px', borderRadius: '10px', cursor: 'pointer', borderLeft: '4px solid #10b981', background: 'var(--bg-panel)' }}
          title="Click to view Vehicles used in RO4"
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <div className="kpi-title" style={{ color: '#10b981', fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Used in RO4</div>
              <div className="kpi-value" style={{ color: '#10b981', fontSize: '1.9rem', fontWeight: '700', marginTop: '4px' }}>
                {kpiMetrics.usedCount.toLocaleString()}
                <span style={{ fontSize: '0.9rem', fontWeight: '600', marginLeft: '6px', opacity: 0.85 }}>({kpiMetrics.usedPct}%)</span>
              </div>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                {kpiMetrics.totalRo4Trips.toLocaleString()} Total RO4 Trips
              </div>
            </div>
            <div style={{ padding: '10px', borderRadius: '50%', background: 'rgba(16, 185, 129, 0.12)', color: '#10b981' }}>
              <CheckCircle2 size={24} />
            </div>
          </div>
        </div>

        <div
          className="kpi-card"
          onClick={() => { setStatusFilter('unused'); setActiveTab('vehicles'); }}
          style={{ padding: '16px 20px', borderRadius: '10px', cursor: 'pointer', borderLeft: '4px solid #ef4444', background: 'var(--bg-panel)' }}
          title="Click to view Unused Registered Vehicles (0 trips anywhere in RO4)"
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <div className="kpi-title" style={{ color: '#ef4444', fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Unused in RO4 (0 Trips)</div>
              <div className="kpi-value" style={{ color: '#ef4444', fontSize: '1.9rem', fontWeight: '700', marginTop: '4px' }}>
                {kpiMetrics.unusedCount.toLocaleString()}
                <span style={{ fontSize: '0.9rem', fontWeight: '600', marginLeft: '6px', opacity: 0.85 }}>({kpiMetrics.unusedPct}%)</span>
              </div>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                Branch-level 0 trips: {kpiMetrics.branchUnusedCount.toLocaleString()}
              </div>
            </div>
            <div style={{ padding: '10px', borderRadius: '50%', background: 'rgba(239, 68, 68, 0.12)', color: '#ef4444' }}>
              <AlertTriangle size={24} />
            </div>
          </div>
        </div>

        <div
          className="kpi-card"
          onClick={() => { setStatusFilter('multi_mapped'); setActiveTab('vehicles'); }}
          style={{ padding: '16px 20px', borderRadius: '10px', cursor: 'pointer', borderLeft: '4px solid #f59e0b', background: 'var(--bg-panel)' }}
          title="Click to view Multi-District Mapped Vehicles (e.g. mapped to 2 branches)"
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <div className="kpi-title" style={{ color: '#f59e0b', fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Multi-Mapped Vehicles</div>
              <div className="kpi-value" style={{ color: '#f59e0b', fontSize: '1.9rem', fontWeight: '700', marginTop: '4px' }}>
                {kpiMetrics.multiMappedVehCount.toLocaleString()}
              </div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                {kpiMetrics.multiMappedRows} Mappings · Mismatch: {kpiMetrics.nameMismatchCount}
              </div>
            </div>
            <div style={{ padding: '10px', borderRadius: '50%', background: 'rgba(245, 158, 11, 0.12)', color: '#f59e0b' }}>
              <AlertCircle size={24} />
            </div>
          </div>
        </div>
      </div>

      {/* Data Audit Info Strip */}
      {stats && (
        <div style={{
          marginBottom: '14px',
          padding: '10px 14px',
          borderRadius: '8px',
          background: 'rgba(59, 130, 246, 0.08)',
          border: '1px solid rgba(59, 130, 246, 0.22)',
          display: 'flex',
          flexWrap: 'wrap',
          gap: '14px',
          alignItems: 'center',
          fontSize: '0.82rem',
          color: 'var(--text-main)'
        }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: '600', color: '#3b82f6' }}>
            <Info size={15} /> {stats.hasRo4 === false ? 'Master Audit:' : 'Master & RO4 Audit:'}
          </span>
          <span>VM Rows: <strong>{stats.totalVmRows?.toLocaleString()}</strong></span>
          {stats.continuationMappingRows > 0 && (
            <span style={{ color: '#f59e0b' }}>Multi-Mapping Sub-Rows Linked: <strong>{stats.continuationMappingRows}</strong> ({stats.multiMappedVehiclesCount} vehicles)</span>
          )}
          {stats.blankTruckRowsSkipped > 0 && (
            <span>Empty Rows Skipped: <strong>{stats.blankTruckRowsSkipped}</strong></span>
          )}
          {stats.duplicateMappingRows > 0 && (
            <span>Duplicate Rows Deduplicated: <strong>{stats.duplicateMappingRows}</strong></span>
          )}
          {stats.hasRo4 === false ? (
            <span style={{ color: 'var(--text-muted)' }}>RO4: <strong>Not Uploaded (Masters Only)</strong></span>
          ) : (
            <span>RO4 Trips: <strong>{stats.totalRo4Rows?.toLocaleString()}</strong> ({stats.uniqueRo4Vehicles?.toLocaleString()} unique vehicles)</span>
          )}
          {stats.unregisteredRo4Count > 0 && (
            <span style={{ color: '#ef4444' }}>RO4 Vehicles Missing in Master: <strong>{stats.unregisteredRo4Count}</strong></span>
          )}
        </div>
      )}

      {/* Sub-Tabs + Status Filter Strip */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '12px',
        marginBottom: '16px',
        borderBottom: '1px solid var(--border-color)',
        paddingBottom: '6px'
      }}>
        <div className="report-tabs" style={{ display: 'flex', gap: '10px' }}>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'summary' ? 'active' : ''}`}
            onClick={() => setActiveTab('summary')}
            style={{
              padding: '10px 18px',
              background: 'none',
              border: 'none',
              borderBottom: activeTab === 'summary' ? '2px solid var(--accent-primary, #3b82f6)' : '2px solid transparent',
              color: activeTab === 'summary' ? 'var(--accent-primary, #3b82f6)' : 'var(--text-muted)',
              fontWeight: activeTab === 'summary' ? '600' : 'normal',
              cursor: 'pointer',
              fontSize: '0.98rem',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <Building2 size={16} />
            District - Transporter Summary ({transporterCount})
          </button>

          <button
            type="button"
            className={`tab-btn ${activeTab === 'count-summary' ? 'active' : ''}`}
            onClick={() => setActiveTab('count-summary')}
            style={{
              padding: '10px 18px',
              background: 'none',
              border: 'none',
              borderBottom: activeTab === 'count-summary' ? '2px solid var(--accent-primary, #3b82f6)' : '2px solid transparent',
              color: activeTab === 'count-summary' ? 'var(--accent-primary, #3b82f6)' : 'var(--text-muted)',
              fontWeight: activeTab === 'count-summary' ? '600' : 'normal',
              cursor: 'pointer',
              fontSize: '0.98rem',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <Building2 size={16} />
            Count Only Summary ({transporterCount})
          </button>

          <button
            type="button"
            className={`tab-btn ${activeTab === 'vehicles' ? 'active' : ''}`}
            onClick={() => setActiveTab('vehicles')}
            style={{
              padding: '10px 18px',
              background: 'none',
              border: 'none',
              borderBottom: activeTab === 'vehicles' ? '2px solid var(--accent-primary, #3b82f6)' : '2px solid transparent',
              color: activeTab === 'vehicles' ? 'var(--accent-primary, #3b82f6)' : 'var(--text-muted)',
              fontWeight: activeTab === 'vehicles' ? '600' : 'normal',
              cursor: 'pointer',
              fontSize: '0.98rem',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <Truck size={16} />
            Vehicle-Wise Detail ({uniqueStatusVehCount === statusFilteredRecords.length ? statusFilteredRecords.length : `${uniqueStatusVehCount} Unique · ${statusFilteredRecords.length}`})
          </button>
        </div>

        {/* Status Pills */}
        <div style={{ display: 'flex', gap: '6px', background: 'rgba(0,0,0,0.15)', padding: '4px', borderRadius: '8px', flexWrap: 'wrap' }}>
          {[
            { id: 'all', label: `All (${kpiMetrics.totalMappings})`, color: 'var(--accent-primary, #3b82f6)' },
            { id: 'unused', label: `Unused 0 Trips (${kpiMetrics.unusedRowCount})`, color: '#ef4444' },
            { id: 'branch_unused', label: `0 Trips in Branch (${kpiMetrics.branchUnusedCount})`, color: '#dc2626' },
            { id: 'used', label: `Used in Branch (${kpiMetrics.branchUsedCount})`, color: '#10b981' },
            { id: 'multi_mapped', label: `Multi-Mapped (${kpiMetrics.multiMappedRows})`, color: '#f59e0b' },
            { id: 'alerts', label: `Alerts (${kpiMetrics.alertRowCount})`, color: '#d97706' }
          ].map(pill => {
            const isActive = (statusFilter || 'all') === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => {
                  setStatusFilter(pill.id);
                  if (pill.id !== 'all' && pill.id !== 'alerts' && pill.id !== 'multi_mapped' && activeTab === 'summary') {
                    setActiveTab('vehicles');
                  }
                }}
                style={{
                  padding: '5px 10px',
                  fontSize: '0.78rem',
                  fontWeight: '600',
                  borderRadius: '6px',
                  border: 'none',
                  cursor: 'pointer',
                  background: isActive ? pill.color : 'transparent',
                  color: isActive ? '#fff' : 'var(--text-muted)',
                  transition: 'all 0.2s ease'
                }}
              >
                {pill.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: District - Transporter Summary & Count Only Summary */}
      {(activeTab === 'summary' || activeTab === 'count-summary') && (
        <div className="table-container" style={{ marginTop: 0 }}>
          <div className="table-scroll-hint">
            <span>
              {activeTab === 'summary'
                ? 'Grouped by District & Transporter · 1 vehicle per row vertically · Swipe horizontally for all columns'
                : 'Grouped by District with individual Transporter-wise counts · Swipe horizontally for all columns'}
            </span>
          </div>
          <table>
            <thead>
              <tr>
                {summaryCols.map(col => (
                  <th key={col.id} style={{ textAlign: numericSummaryCols.includes(col.id) || col.id === 'srNo' ? 'center' : 'left' }}>
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {activeSummaryRows.length === 0 ? (
                <tr>
                  <td colSpan={summaryCols.length} style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                    No records match the selected District / Vehicle filters.
                  </td>
                </tr>
              ) : (
                activeSummaryRows.map((row) => {
                  if (row.isSubtotal) {
                    return (
                      <tr key={row.key} className={row.isGrandTotal ? 'subtotal-row grand-total-row' : 'subtotal-row'}>
                        {summaryCols.map((col, idx) => {
                          if (idx === 0) {
                            return (
                              <td key={col.id} colSpan={summaryLeadingSpan} style={{ fontWeight: '700', fontSize: row.isGrandTotal ? '1.05rem' : '0.96rem' }}>
                                {row.district}
                                {row.transporterName ? (
                                  <span style={{ fontWeight: '500', fontSize: '0.82rem', marginLeft: '10px', opacity: 0.85 }}>
                                    ({row.transporterName})
                                  </span>
                                ) : null}
                              </td>
                            );
                          }
                          if (idx < firstMetricIdx) return null;
                          if (numericSummaryCols.includes(col.id)) {
                            return (
                              <td key={col.id} style={{ textAlign: 'center', fontWeight: '700', fontSize: row.isGrandTotal ? '1.05rem' : '0.96rem' }}>
                                {typeof row[col.id] === 'number' ? row[col.id].toLocaleString() : row[col.id]}
                              </td>
                            );
                          }
                          return <td key={col.id}></td>;
                        })}
                      </tr>
                    );
                  }

                  const isVerticalMode = activeTab === 'summary';
                  const isFirstTransporter = isVerticalMode ? Boolean(row.isFirstInTransporter) : true;
                  const transporterSpan = isVerticalMode ? (row.transporterRowSpan || 1) : 1;
                  const distSpan = row.districtRowSpan || 1;

                  const renderSingleVehicleBadge = (item, type) => {
                    if (!item) return <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>—</span>;
                    const usedElsewhere = type === 'unused' && item.totalTrips > 0;
                    const label = type === 'unused'
                      ? (usedElsewhere ? `${item.vehicleNo} [Other: ${item.totalTrips}]` : item.vehicleNo)
                      : `${item.vehicleNo} (${item.trips})`;
                    const isOther = type === 'used' && item.isCrossDistrictUsed;
                    const bg = type === 'unused'
                      ? (usedElsewhere ? 'rgba(245, 158, 11, 0.16)' : 'rgba(239, 68, 68, 0.14)')
                      : (isOther ? 'rgba(245, 158, 11, 0.16)' : 'rgba(16, 185, 129, 0.14)');
                    const color = type === 'unused'
                      ? (usedElsewhere ? '#f59e0b' : '#ef4444')
                      : (isOther ? '#f59e0b' : '#10b981');
                    return (
                      <span
                        title={usedElsewhere ? `0 trips in this branch; used in: ${item.ro4DistrictSummary}` : ''}
                        style={{
                          fontSize: '0.78rem',
                          fontWeight: '600',
                          padding: '2px 8px',
                          borderRadius: '4px',
                          background: bg,
                          color,
                          whiteSpace: 'nowrap',
                          display: 'inline-block'
                        }}
                      >
                        {label}
                      </span>
                    );
                  };

                  return (
                    <tr key={row.key} className="data-row">
                      {summaryCols.map(col => {
                        if (col.id === 'srNo') {
                          if (!row.isFirstInDistrict) return null;
                          return (
                            <td key={col.id} rowSpan={distSpan} style={{ textAlign: 'center', verticalAlign: 'middle', fontWeight: '600', whiteSpace: 'nowrap' }}>
                              {row.districtSr}
                            </td>
                          );
                        }
                        if (col.id === 'district') {
                          if (!row.isFirstInDistrict) return null;
                          return (
                            <td key={col.id} rowSpan={distSpan} style={{ fontWeight: '600', verticalAlign: 'middle' }}>
                              {row.district}
                            </td>
                          );
                        }
                        if (col.id === 'usedVehiclesWithCount') {
                          return (
                            <td key={col.id}>
                              {renderSingleVehicleBadge(row.usedVehicleItem, 'used')}
                            </td>
                          );
                        }
                        if (col.id === 'unusedVehiclesList') {
                          return (
                            <td key={col.id}>
                              {renderSingleVehicleBadge(row.unusedVehicleItem, 'unused')}
                            </td>
                          );
                        }

                        if (!isFirstTransporter) return null;

                        switch (col.id) {
                          case 'transporterName':
                            return (
                              <td key={col.id} rowSpan={transporterSpan} style={{ verticalAlign: 'middle' }}>
                                <div style={{ fontWeight: '500' }}>{row.transporterName}</div>
                                {row.multiMappedCount > 0 && (
                                  <span style={{ fontSize: '0.72rem', color: '#f59e0b', fontWeight: '600' }}>
                                    ⇄ {row.multiMappedCount} multi-district vehicle{row.multiMappedCount > 1 ? 's' : ''}
                                  </span>
                                )}
                              </td>
                            );
                          case 'branchKey':
                            return (
                              <td key={col.id} rowSpan={transporterSpan} style={{ verticalAlign: 'middle' }}>
                                <code style={{ fontSize: '0.8rem', padding: '2px 6px', borderRadius: '4px', background: 'rgba(255,255,255,0.06)' }}>
                                  {row.branchKey}
                                </code>
                              </td>
                            );
                          case 'tenderYear':
                            return <td key={col.id} rowSpan={transporterSpan} style={{ verticalAlign: 'middle' }}>{row.tenderYear || '—'}</td>;
                          case 'registeredCount':
                            return (
                              <td key={col.id} rowSpan={transporterSpan} style={{ textAlign: 'center', fontWeight: '700', verticalAlign: 'middle' }}>
                                <span style={{ padding: '3px 10px', borderRadius: '12px', background: 'rgba(59, 130, 246, 0.14)', color: '#3b82f6' }}>
                                  {row.registeredCount}
                                </span>
                              </td>
                            );
                          case 'usedCount':
                            return (
                              <td key={col.id} rowSpan={transporterSpan} style={{ textAlign: 'center', fontWeight: '700', verticalAlign: 'middle' }}>
                                <span style={{ padding: '3px 10px', borderRadius: '12px', background: 'rgba(16, 185, 129, 0.14)', color: '#10b981' }}>
                                  {row.usedCount}
                                </span>
                              </td>
                            );
                          case 'unusedCount':
                            return (
                              <td key={col.id} rowSpan={transporterSpan} style={{ textAlign: 'center', fontWeight: '700', verticalAlign: 'middle' }}>
                                <span style={{
                                  padding: '3px 10px',
                                  borderRadius: '12px',
                                  background: row.unusedCount > 0 ? 'rgba(239, 68, 68, 0.16)' : 'rgba(16, 185, 129, 0.1)',
                                  color: row.unusedCount > 0 ? '#ef4444' : '#10b981'
                                }}>
                                  {row.unusedCount}
                                </span>
                              </td>
                            );
                          case 'usagePercent':
                            return <td key={col.id} rowSpan={transporterSpan} style={{ textAlign: 'center', fontWeight: '600', verticalAlign: 'middle' }}>{row.usagePercent}</td>;
                          case 'ro4Trips':
                            return <td key={col.id} rowSpan={transporterSpan} style={{ textAlign: 'center', fontWeight: '600', verticalAlign: 'middle' }}>{row.ro4Trips.toLocaleString()}</td>;
                          default:
                            return <td key={col.id} rowSpan={transporterSpan} style={{ verticalAlign: 'middle' }}>{row[col.id] ?? ''}</td>;
                        }
                      })}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 2: Vehicle-Wise Detail */}
      {activeTab === 'vehicles' && (
        <>
          <div className="table-container" style={{ marginTop: 0 }}>
            <div className="table-scroll-hint">
              <span>← Swipe horizontally to see all vehicle mapping &amp; RO4 trip count columns →</span>
            </div>
            <table>
              <thead>
                <tr>
                  {detailCols.map(col => (
                    <th key={col.id} style={{ textAlign: ['srNo', 'ro4OwnBranchTrips', 'ro4TotalTrips', 'capacityMt'].includes(col.id) ? 'center' : 'left' }}>
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {paginatedDetailRows.length === 0 ? (
                  <tr>
                    <td colSpan={detailCols.length} style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                      No vehicles found for the selected filter.
                    </td>
                  </tr>
                ) : (
                  paginatedDetailRows.map((row, idx) => {
                    if (row.isSubtotal) {
                      const colSpanLeft = Math.max(1, detailCols.length - 1);
                      return (
                        <tr key={row.key || `sub_${idx}`} className={row.isGrandTotal ? 'subtotal-row grand-total-row' : 'subtotal-row'}>
                          {detailCols.length > 1 ? (
                            <>
                              <td colSpan={colSpanLeft} style={{ fontWeight: '700', fontSize: row.isGrandTotal ? '1.05rem' : '0.96rem', textAlign: row.isGrandTotal ? 'center' : 'left' }}>
                                {row.district}
                              </td>
                              <td style={{ textAlign: 'center', fontWeight: '700', fontSize: row.isGrandTotal ? '1.05rem' : '0.96rem' }}>
                                {row.vehicleCountLabel}
                              </td>
                            </>
                          ) : (
                            <td style={{ fontWeight: '700' }}>
                              {row.district} ({row.vehicleCountLabel})
                            </td>
                          )}
                        </tr>
                      );
                    }

                    const sr = row.srNo;
                    let badgeClass = 'status-error';
                    if (row.usageStatus === 'Used in RO4') badgeClass = 'status-success';
                    else if (row.usageStatus === 'Used in Other District' || row.usageStatus === 'Multi-District Used') badgeClass = 'status-warning';

                    return (
                      <tr key={`${row.vehicleNorm}_${row.branchKey}_${idx}`} className="data-row">
                        {detailCols.map(col => {
                          switch (col.id) {
                            case 'srNo':
                              return <td key={col.id} style={{ textAlign: 'center' }}>{sr}</td>;
                            case 'district':
                              return <td key={col.id} style={{ fontWeight: '600' }}>{row.district}</td>;
                            case 'transporterName':
                              return <td key={col.id}>{row.transporterName}</td>;
                            case 'vmTransporterName':
                              return (
                                <td key={col.id} style={{ color: row.hasNameMismatch ? '#f59e0b' : 'var(--text-main)', fontWeight: row.hasNameMismatch ? '600' : 'normal' }}>
                                  {row.vmTransporterName || '—'}
                                </td>
                              );
                            case 'branchKey':
                              return (
                                <td key={col.id}>
                                  <code style={{ fontSize: '0.8rem', padding: '2px 6px', borderRadius: '4px', background: 'rgba(255,255,255,0.06)' }}>
                                    {row.branchKey}
                                  </code>
                                </td>
                              );
                            case 'vehicleNo':
                              return (
                                <td key={col.id} style={{ fontWeight: '700', color: 'var(--accent)', whiteSpace: 'nowrap' }}>
                                  {row.vehicleNo}
                                  {row.isMultiMapped && (
                                    <span style={{ marginLeft: '6px', fontSize: '0.7rem', padding: '1px 5px', borderRadius: '4px', background: 'rgba(245, 158, 11, 0.16)', color: '#f59e0b' }}>
                                      {row.mappedBranchCount}x
                                    </span>
                                  )}
                                </td>
                              );
                            case 'allMappedDistricts':
                              return (
                                <td key={col.id} style={{ fontSize: '0.82rem', color: row.isMultiMapped ? '#f59e0b' : 'var(--text-muted)', fontWeight: row.isMultiMapped ? '600' : 'normal' }}>
                                  {row.allMappedDistricts || row.district}
                                </td>
                              );
                            case 'capacityMt':
                              return <td key={col.id} style={{ textAlign: 'center' }}>{row.capacityMt || '—'}</td>;
                            case 'usageStatus':
                              return (
                                <td key={col.id}>
                                  <span className={`status-badge ${badgeClass}`}>{row.usageStatus}</span>
                                </td>
                              );
                            case 'ro4OwnBranchTrips':
                              return (
                                <td key={col.id} style={{ textAlign: 'center', fontWeight: '700', color: row.ro4OwnBranchTrips > 0 ? '#10b981' : '#ef4444' }}>
                                  {row.ro4OwnBranchTrips ?? 0}
                                </td>
                              );
                            case 'ro4TotalTrips':
                              return (
                                <td key={col.id} style={{ textAlign: 'center', fontWeight: '700', color: row.ro4TotalTrips > 0 ? '#10b981' : '#ef4444' }}>
                                  {row.ro4TotalTrips}
                                </td>
                              );
                            case 'ro4DistrictSummary':
                              return <td key={col.id}>{row.ro4DistrictSummary || '—'}</td>;
                            case 'remarks':
                              return (
                                <td key={col.id}>
                                  <span style={{
                                    fontSize: '0.8rem',
                                    fontWeight: row.remarks !== 'OK' ? '600' : 'normal',
                                    color: row.remarks === 'OK' ? '#10b981' : (row.remarks === 'Unused in RO4' ? '#ef4444' : '#f59e0b')
                                  }}>
                                    {row.remarks}
                                  </span>
                                </td>
                              );
                            default:
                              return <td key={col.id}>{row[col.id] || '—'}</td>;
                          }
                        })}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {statusFilteredRecords.length > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', flexWrap: 'wrap', gap: '12px', padding: '0 4px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                  Showing {((currentPage - 1) * itemsPerPage) + 1} to {Math.min(currentPage * itemsPerPage, statusFilteredRecords.length)} of {statusFilteredRecords.length} mappings
                </span>
                <select
                  value={itemsPerPage}
                  onChange={(e) => { setItemsPerPage(Number(e.target.value)); setCurrentPage(1); }}
                  style={{ padding: '6px', borderRadius: '4px', border: '1px solid var(--border-color)', background: 'var(--bg-main)', color: 'var(--text-main)', outline: 'none' }}
                >
                  <option value={50}>50 per page</option>
                  <option value={100}>100 per page</option>
                  <option value={500}>500 per page</option>
                  <option value={1000}>1000 per page</option>
                </select>
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <button
                  className="btn-secondary"
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  style={{ padding: '6px 12px', opacity: currentPage === 1 ? 0.5 : 1 }}
                >
                  Previous
                </button>
                <span style={{ margin: '0 8px', color: 'var(--text-main)', fontSize: '0.95rem', fontWeight: '500' }}>
                  Page {currentPage} of {totalDetailPages}
                </span>
                <button
                  className="btn-secondary"
                  disabled={currentPage === totalDetailPages}
                  onClick={() => setCurrentPage(p => Math.min(totalDetailPages, p + 1))}
                  style={{ padding: '6px 12px', opacity: currentPage === totalDetailPages ? 0.5 : 1 }}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

import React, { useMemo, useState, useEffect, useCallback, useRef } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, Legend,
  ResponsiveContainer, PieChart, Pie, Cell, AreaChart, Area
} from 'recharts';
import {
  AlertTriangle, CheckCircle, Truck, MapPin, ShieldAlert,
  Award, Package, FileText, Sparkles, Calendar, Activity, Download, FileDown,
  History, Layers, ArrowUpRight, Filter, RefreshCw, Building2, CheckCircle2,
  ChevronDown, X
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { getHistoryReports } from '../db.js';

const PIE_COLORS = ['#10B981', '#F59E0B', '#EF4444', '#3B82F6', '#8B5CF6'];

const FM_SOURCE_OPTIONS = [
  { id: 'auto', label: 'Auto (Best Available)' },
  { id: 'lifting-report', label: 'Lifting Report' },
  { id: 'first-mile-epod', label: 'First Mile EPOD' },
  { id: 'ro-allocation-dsm', label: 'RO Allocation (DSM)' },
  { id: 'first-mile-vehicle-registered', label: 'FM Vehicle Registered' },
  { id: 'vehicle-assigned', label: 'FM Vehicle Assigned' },
  { id: 'godown-to-miller', label: 'Godown to Miller' },
  { id: 'miller-to-godown', label: 'Miller to GSCSCL' }
];

const parseFlexibleDate = (raw) => {
  if (raw === undefined || raw === null) return null;
  const str = String(raw).trim();
  if (!str || str === '-' || str.toLowerCase() === 'null' || str.toLowerCase() === 'nat') return null;

  const datePart = str.split(' ')[0].split('T')[0];

  // YYYY-MM-DD or YYYY/MM/DD
  let m = datePart.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    if (y >= 2000 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      const mm = String(mo).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      return {
        ts: Date.UTC(y, mo - 1, d),
        isoDate: `${y}-${mm}-${dd}`,
        displayDate: `${dd}-${mm}-${y}`,
        monthKey: `${y}-${mm}`
      };
    }
  }

  // DD-MM-YYYY or DD/MM/YYYY
  m = datePart.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (m) {
    const d = Number(m[1]);
    const mo = Number(m[2]);
    const y = Number(m[3]);
    if (y >= 2000 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      const mm = String(mo).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      return {
        ts: Date.UTC(y, mo - 1, d),
        isoDate: `${y}-${mm}-${dd}`,
        displayDate: `${dd}-${mm}-${y}`,
        monthKey: `${y}-${mm}`
      };
    }
  }

  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime()) && parsed.getFullYear() >= 2000) {
    const y = parsed.getFullYear();
    const mo = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return {
      ts: Date.UTC(y, parsed.getMonth(), parsed.getDate()),
      isoDate: `${y}-${mo}-${d}`,
      displayDate: `${d}-${mo}-${y}`,
      monthKey: `${y}-${mo}`
    };
  }
  return null;
};

const formatMonthLabel = (monthKey) => {
  if (!monthKey) return '';
  const m = String(monthKey).match(/^(\d{4})-(\d{2})$/);
  if (!m) return monthKey;
  const dt = new Date(Number(m[1]), Number(m[2]) - 1, 1);
  return dt.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
};

const extractRowMonth = (row) => {
  if (row?.dcMonth && /^\d{4}-\d{2}/.test(String(row.dcMonth).trim())) {
    return String(row.dcMonth).trim().substring(0, 7);
  }
  const dt = parseFlexibleDate(row?.dcCreationDate || row?.tpDate || row?.createDate || row?.['TP Date'] || row?.['TP date'] || row?.['DC Creation Date']);
  return dt ? dt.monthKey : '';
};

const normalizeDistName = (raw) => {
  if (!raw) return '';
  const s = String(raw).trim();
  if (!s || s.toLowerCase() === 'grand total' || s.toLowerCase().endsWith(' total')) return '';
  return s;
};

const extractRowTpDateIso = (row) => {
  const dt = parseFlexibleDate(row?.tpDate || row?.['TP Date'] || row?.['TP date'] || row?.dcCreationDate || row?.createDate || row?.['DC Creation Date']);
  return dt ? dt.isoDate : '';
};

const getRowEpodStatusBucket = (row, sourceType) => {
  if (!row) return 'Pending';
  if (sourceType === 'lifting-report') {
    if ((Number(row.epodManager) || 0) > 0) return 'Completed (Manager)';
    if ((Number(row.epodDriver) || 0) > 0) return 'Pending Manager (Driver Done)';
    return 'Pending';
  }
  if (sourceType === 'first-mile-vehicle-registered') {
    return row.isUsedInRo4 ? 'Used in RO4' : 'Unused in RO4';
  }
  if (sourceType === 'first-mile-epod' || sourceType === 'last-mile-epod') {
    if ((Number(row.epodComplete) || 0) > 0 || String(row.status || '').toLowerCase() === 'completed') {
      return 'Completed';
    }
    return 'Pending';
  }
  const st = String(row.status || row.epodStatus || '').toUpperCase();
  if (st.includes('COMPLET') || st.includes('DELIVER') || (Number(row.epodComplete) || 0) > 0) {
    return 'Completed';
  }
  return 'Pending';
};

function OverviewMultiSelect({ placeholder, options = [], selected, onChange }) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const ref = useRef(null);

  useEffect(() => {
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setIsOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return options;
    return options.filter(o => String(o).toLowerCase().includes(q));
  }, [options, search]);

  const activeSelected = selected === null ? options : selected;
  const isAll = selected === null || (options.length > 0 && selected.length === options.length);

  const labelText = selected === null
    ? `${placeholder}: All (${options.length})`
    : selected.length === 0
      ? `${placeholder}: None`
      : selected.length === 1
        ? `${placeholder}: ${selected[0]}`
        : `${placeholder}: ${selected.length} selected`;

  return (
    <div ref={ref} style={{ position: 'relative', display: 'inline-block' }}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '7px',
          padding: '8px 12px',
          borderRadius: '10px',
          border: `1px solid ${selected !== null ? 'var(--accent-primary)' : 'var(--border-color)'}`,
          background: selected !== null ? 'rgba(255, 91, 0, 0.08)' : 'var(--bg-input)',
          color: selected !== null ? 'var(--accent-primary)' : 'var(--text-main)',
          fontSize: '0.84rem',
          fontWeight: selected !== null ? '600' : '500',
          cursor: 'pointer',
          whiteSpace: 'nowrap'
        }}
      >
        <span>{labelText}</span>
        <ChevronDown size={14} />
      </button>

      {isOpen && (
        <div style={{
          position: 'absolute',
          top: 'calc(100% + 6px)',
          right: 0,
          minWidth: '235px',
          maxWidth: '90vw',
          background: '#FFFFFF',
          border: '1px solid var(--border-color)',
          borderRadius: '12px',
          boxShadow: 'var(--shadow-xl)',
          padding: '10px',
          zIndex: 120
        }}>
          {options.length > 5 && (
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${placeholder}...`}
              style={{
                width: '100%',
                padding: '6px 10px',
                borderRadius: '8px',
                border: '1px solid var(--border-color)',
                fontSize: '0.82rem',
                marginBottom: '8px',
                outline: 'none'
              }}
            />
          )}
          <div style={{ maxHeight: '220px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '3px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '5px 6px', fontSize: '0.82rem', fontWeight: '600', cursor: 'pointer', borderBottom: '1px solid var(--border-subtle)' }}>
              <input
                type="checkbox"
                checked={isAll}
                onChange={() => onChange(isAll ? [] : null)}
              />
              <span>(Select All)</span>
            </label>
            {filtered.slice(0, 150).map(opt => {
              const checked = activeSelected.includes(opt);
              return (
                <label key={opt} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '4px 6px', fontSize: '0.82rem', cursor: 'pointer', borderRadius: '6px' }}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => {
                      const next = checked ? activeSelected.filter(v => v !== opt) : [...activeSelected, opt];
                      onChange(next.length === options.length ? null : next);
                    }}
                  />
                  <span>{opt}</span>
                </label>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default function MonthlyOverview({ reportData = {}, onNavigateReport }) {
  const [activeView, setActiveView] = useState('combined');
  const [fmSourcePref, setFmSourcePref] = useState('auto');
  const [selectedMonth, setSelectedMonth] = useState('all');
  const [selectedDistrict, setSelectedDistrict] = useState('all');
  const [selectedTpDates, setSelectedTpDates] = useState(null);
  const [selectedEpodStatuses, setSelectedEpodStatuses] = useState(null);
  const [historySnapshots, setHistorySnapshots] = useState({});
  const [historyMeta, setHistoryMeta] = useState({});
  const [historyLoading, setHistoryLoading] = useState(false);

  // Auto-load latest history snapshot per report type from IndexedDB as fallback
  const loadSavedSnapshots = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const allHistory = await getHistoryReports();
      const latestByType = {};
      const metaByType = {};
      (allHistory || []).forEach(item => {
        if (item?.type && Array.isArray(item.rawData) && item.rawData.length > 0 && !latestByType[item.type]) {
          latestByType[item.type] = item.rawData;
          metaByType[item.type] = { title: item.title || item.type, timestamp: item.timestamp };
        }
      });
      setHistorySnapshots(latestByType);
      setHistoryMeta(metaByType);
    } catch {
      // Silently ignore IndexedDB unavailable
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSavedSnapshots();
  }, [loadSavedSnapshots]);

  // Unified data pool: Live memory first, History fallback if memory is empty
  const effectivePool = useMemo(() => {
    const keys = [
      'lifting-report',
      'first-mile-epod',
      'ro-allocation-dsm',
      'first-mile-vehicle-registered',
      'vehicle-assigned',
      'godown-to-miller',
      'miller-to-godown',
      'weighbridge-report',
      'last-mile-epod',
      'last-mile-commodity',
      'penalty-epod',
      'last-mile-vehicle-assigned',
      'last-mile-imei'
    ];
    const pool = {};
    const sourceOrigin = {};
    keys.forEach(k => {
      const live = reportData?.[k];
      if (Array.isArray(live) && live.length > 0) {
        pool[k] = live;
        sourceOrigin[k] = 'Live Workspace';
      } else if (Array.isArray(historySnapshots?.[k]) && historySnapshots[k].length > 0) {
        pool[k] = historySnapshots[k];
        sourceOrigin[k] = `History (${historyMeta[k]?.title || 'Saved'})`;
      } else {
        pool[k] = [];
        sourceOrigin[k] = null;
      }
    });
    return { pool, sourceOrigin };
  }, [reportData, historySnapshots, historyMeta]);

  const { pool, sourceOrigin } = effectivePool;

  // Determine active First Mile source
  const activeFmSource = useMemo(() => {
    const priority = [
      'lifting-report',
      'first-mile-epod',
      'ro-allocation-dsm',
      'first-mile-vehicle-registered',
      'vehicle-assigned',
      'godown-to-miller',
      'miller-to-godown'
    ];
    if (fmSourcePref !== 'auto' && pool[fmSourcePref]?.length > 0) {
      return fmSourcePref;
    }
    return priority.find(k => pool[k]?.length > 0) || 'lifting-report';
  }, [fmSourcePref, pool]);

  const fmRawRows = useMemo(() => pool[activeFmSource] || [], [pool, activeFmSource]);
  const fmFleetRows = useMemo(() => pool['first-mile-vehicle-registered'] || [], [pool]);
  const lmRawRows = useMemo(() => pool['last-mile-epod'] || [], [pool]);
  const penaltyRows = useMemo(() => pool['penalty-epod'] || [], [pool]);

  const hasFmData = fmRawRows.length > 0;
  const hasLmData = lmRawRows.length > 0;
  const hasAnyData = hasFmData || hasLmData || penaltyRows.length > 0;

  // Auto-select tab when only one domain has data on first mount or switch
  useEffect(() => {
    if (!hasFmData && hasLmData && activeView === 'first-mile') {
      setActiveView('last-mile');
    } else if (hasFmData && !hasLmData && activeView === 'last-mile') {
      setActiveView('first-mile');
    }
  }, [hasFmData, hasLmData, activeView]);

  // Extract available Months, Districts, TP Dates, and EPOD Statuses for unified filters
  const { availableMonths, availableDistricts, availableTpDates, availableEpodStatuses } = useMemo(() => {
    const monthSet = new Set();
    const distSet = new Set();
    const tpDateSet = new Set();
    const statusSet = new Set();

    const addStatusesFromRows = (rows, sourceType) => {
      rows.forEach(r => {
        if (!r || r.isSubtotal || r.isGrandTotal) return;
        if (selectedMonth !== 'all' && extractRowMonth(r) !== selectedMonth) return;
        statusSet.add(getRowEpodStatusBucket(r, sourceType));
      });
    };

    [...fmRawRows, ...lmRawRows, ...fmFleetRows].forEach(r => {
      if (!r || r.isSubtotal || r.isGrandTotal) return;
      const d = normalizeDistName(r.district);
      if (d) distSet.add(d);
      const m = extractRowMonth(r);
      if (m) monthSet.add(m);
      if (selectedMonth === 'all' || m === selectedMonth) {
        const dtIso = extractRowTpDateIso(r);
        if (dtIso) tpDateSet.add(dtIso);
        if (Array.isArray(r.ro4TpDates)) {
          r.ro4TpDates.forEach(dStr => {
            if (dStr && (selectedMonth === 'all' || dStr.startsWith(selectedMonth))) tpDateSet.add(dStr);
          });
        }
      }
    });

    if (activeView === 'first-mile' || activeView === 'combined') {
      addStatusesFromRows(fmRawRows, activeFmSource);
    }
    if (activeView === 'last-mile' || activeView === 'combined') {
      addStatusesFromRows(lmRawRows, 'last-mile-epod');
    }

    return {
      availableMonths: Array.from(monthSet).sort().reverse(),
      availableDistricts: Array.from(distSet).sort((a, b) => a.localeCompare(b)),
      availableTpDates: Array.from(tpDateSet).sort().reverse(),
      availableEpodStatuses: Array.from(statusSet)
    };
  }, [fmRawRows, lmRawRows, fmFleetRows, selectedMonth, activeView, activeFmSource]);

  // Filter helper (Domain-aware for EPOD Status & TP Date accuracy)
  const rowMatchesFilters = useCallback((row, sourceType) => {
    if (!row || row.isSubtotal || row.isGrandTotal) return false;
    if (selectedDistrict !== 'all') {
      const d = normalizeDistName(row.district);
      if (d !== selectedDistrict) return false;
    }
    if (selectedMonth !== 'all') {
      const m = extractRowMonth(row);
      if (!m || m !== selectedMonth) return false;
    }
    if (selectedTpDates !== null) {
      const dtIso = extractRowTpDateIso(row);
      const hasRo4Match = Array.isArray(row.ro4TpDates) && row.ro4TpDates.some(d => selectedTpDates.includes(d));
      if (!hasRo4Match && (!dtIso || !selectedTpDates.includes(dtIso))) return false;
    }
    if (selectedEpodStatuses !== null) {
      const statusBucket = getRowEpodStatusBucket(row, sourceType);
      if (!selectedEpodStatuses.includes(statusBucket)) return false;
    }
    return true;
  }, [selectedDistrict, selectedMonth, selectedTpDates, selectedEpodStatuses]);

  // ==================== FIRST MILE ANALYTICS ====================
  const fmStats = useMemo(() => {
    if (!hasFmData) return null;

    let totalRecords = 0;
    let totalLiftedMt = 0;
    let totalTargetMt = 0;
    let dosCount = 0;
    let manualCount = 0;
    let epodComplete = 0;
    let epodPending = 0;
    let epodDriverCount = 0;
    let trackedCount = 0;
    let untrackedCount = 0;
    let startPhotoCount = 0;
    let endPhotoCount = 0;

    const districtMap = new Map();
    const dailyMap = new Map();
    const commodityMap = new Map();
    const transporterMap = new Map();
    const uniqueVehicles = new Set();
    const usedVehicles = new Set();

    fmRawRows.forEach(row => {
      if (!rowMatchesFilters(row, activeFmSource)) return;
      const dist = normalizeDistName(row.district) || 'Unknown';
      totalRecords += 1;

      if (!districtMap.has(dist)) {
        districtMap.set(dist, {
          name: dist,
          tps: 0,
          volume: 0,
          complete: 0,
          pending: 0,
          untracked: 0,
          dos: 0,
          manual: 0
        });
      }
      const dObj = districtMap.get(dist);

      let rowTps = 1;
      let rowVol = 0;
      let rowComp = 0;
      let rowPend = 0;
      let rowUntracked = 0;

      if (activeFmSource === 'lifting-report') {
        rowTps = Number(row.tpsGenerated) || 1;
        rowVol = Number(row.liftedQty) || 0;
        // Official GSCSCL Lifting Report measures EPOD Compliance using Godown Manager EPOD
        const isMgrComp = (Number(row.epodManager) || 0) > 0;
        const isDrvComp = (Number(row.epodDriver) || 0) > 0;
        if (isDrvComp) epodDriverCount += rowTps;
        rowComp = isMgrComp ? rowTps : 0;
        rowPend = isMgrComp ? 0 : rowTps;
        rowUntracked = Number(row.untracked) || 0;
        if (row.dosTpCreated) { dosCount += 1; dObj.dos += 1; }
        if (row.manualTpCreated) { manualCount += 1; dObj.manual += 1; }
        if (Number(row.tripsTracked) > 0) trackedCount += 1;
        if (rowUntracked > 0) untrackedCount += rowUntracked;
        if (row.hasStartPhoto) startPhotoCount += 1;
        if (row.hasEndPhoto) endPhotoCount += 1;
        if (row.commodity) {
          const cName = String(row.commodity).trim();
          commodityMap.set(cName, (commodityMap.get(cName) || 0) + rowVol);
        }
        if (row.vehicleAssignedRaw) uniqueVehicles.add(String(row.vehicleAssignedRaw).trim().toUpperCase());
      } else if (activeFmSource === 'first-mile-epod') {
        rowTps = Number(row.totalTps) || 1;
        rowComp = Number(row.epodComplete) || 0;
        rowPend = Number(row.epodPending) || (rowComp === 0 ? 1 : 0);
      } else if (activeFmSource === 'ro-allocation-dsm') {
        rowTps = 1;
        totalTargetMt += Number(row.targetQty) || 0;
        rowVol = Number(row.finalQty) || 0;
        rowComp = rowVol > 0 ? 1 : 0;
        rowPend = rowVol > 0 ? 0 : 1;
      } else if (activeFmSource === 'first-mile-vehicle-registered') {
        rowTps = Number(row.ro4OwnBranchTrips) || 0;
        rowComp = (Number(row.ro4OwnBranchTrips) || 0) > 0 ? 1 : 0;
        rowPend = rowComp === 0 ? 1 : 0;
        if (row.vehicleNorm || row.vehicleNo) {
          const vk = row.vehicleNorm || row.vehicleNo;
          uniqueVehicles.add(vk);
          if (row.isUsedInRo4) usedVehicles.add(vk);
        }
      } else {
        // vehicle-assigned, godown-to-miller, miller-to-godown
        rowTps = Number(row.totalTps) || Number(row.trips) || Number(row.tripCount) || 1;
        rowVol = Number(row.liftedQty) || Number(row.netWeight) || 0;
        const st = String(row.status || row.epodStatus || '').toUpperCase();
        const isComp = st.includes('COMPLET') || st.includes('DELIVER') || (Number(row.epodComplete) || 0) > 0;
        rowComp = isComp ? 1 : 0;
        rowPend = isComp ? 0 : 1;
      }

      totalLiftedMt += rowVol;
      epodComplete += rowComp;
      epodPending += rowPend;

      dObj.tps += rowTps;
      dObj.volume += rowVol;
      dObj.complete += rowComp;
      dObj.pending += rowPend;
      dObj.untracked += rowUntracked;

      const tName = String(row.transporterName || row.transporter || '').trim();
      if (tName) {
        if (!transporterMap.has(tName)) {
          transporterMap.set(tName, { name: tName, districts: new Set(), total: 0, complete: 0, pending: 0, volume: 0 });
        }
        const tObj = transporterMap.get(tName);
        tObj.districts.add(dist);
        tObj.total += 1;
        tObj.complete += rowComp;
        tObj.pending += rowPend;
        tObj.volume += rowVol;
      }

      const dt = parseFlexibleDate(row.tpDate || row.createDate || row['TP Date'] || row['TP date']);
      if (dt) {
        if (!dailyMap.has(dt.isoDate)) {
          dailyMap.set(dt.isoDate, { isoDate: dt.isoDate, ts: dt.ts, date: dt.displayDate, volume: 0, tps: 0, complete: 0, pending: 0 });
        }
        const dayObj = dailyMap.get(dt.isoDate);
        dayObj.volume += rowVol;
        dayObj.tps += rowTps;
        dayObj.complete += rowComp;
        dayObj.pending += rowPend;
      }
    });

    // Fleet metrics enrichment from first-mile-vehicle-registered if loaded
    const fleetRegSet = new Set();
    const fleetUsedSet = new Set();
    fmFleetRows.forEach(r => {
      if (!r || r.isSubtotal || r.isGrandTotal) return;
      if (selectedDistrict !== 'all' && normalizeDistName(r.district) !== selectedDistrict) return;
      const vk = r.vehicleNorm || r.vehicleNo;
      if (vk) {
        fleetRegSet.add(vk);
        if (r.isUsedInRo4) fleetUsedSet.add(vk);
      }
    });

    const epodTotal = epodComplete + epodPending;
    const compliancePct = epodTotal > 0 ? Number(((epodComplete / epodTotal) * 100).toFixed(1)) : 0;

    const districts = Array.from(districtMap.values())
      .map(d => {
        const tot = d.complete + d.pending;
        const pct = tot > 0 ? Number(((d.complete / tot) * 100).toFixed(1)) : 0;
        return {
          ...d,
          volume: Number(d.volume.toFixed(2)),
          compliancePct: pct
        };
      })
      .sort((a, b) => (b.volume || b.tps) - (a.volume || a.tps));

    const topBacklogDistricts = [...districts]
      .filter(d => d.pending > 0 || d.untracked > 0)
      .sort((a, b) => (b.pending + b.untracked) - (a.pending + a.untracked))
      .slice(0, 8);

    const dailyTrend = Array.from(dailyMap.values())
      .map(d => ({ ...d, volume: Number(d.volume.toFixed(2)) }))
      .sort((a, b) => a.ts - b.ts);

    const commodities = Array.from(commodityMap.entries())
      .map(([name, qty]) => ({ name, qty: Number(qty.toFixed(2)) }))
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 8);

    const transporters = Array.from(transporterMap.values())
      .map(t => {
        const tot = t.complete + t.pending;
        return {
          name: t.name,
          districtCount: t.districts.size,
          total: t.total,
          complete: t.complete,
          pending: t.pending,
          volume: Number(t.volume.toFixed(2)),
          compliancePct: tot > 0 ? Number(((t.complete / tot) * 100).toFixed(1)) : 0
        };
      })
      .sort((a, b) => b.total - a.total);

    const insights = [];
    if (districts.length > 0) {
      const top = districts[0];
      insights.push(
        top.volume > 0
          ? `🏆 ${top.name} leads First Mile with ${top.volume.toLocaleString()} MT across ${top.tps.toLocaleString()} TPs (${top.compliancePct}% EPOD).`
          : `🏆 ${top.name} leads First Mile activity with ${top.tps.toLocaleString()} records (${top.compliancePct}% completion).`
      );
    }
    if (topBacklogDistricts.length > 0) {
      const worst = topBacklogDistricts[0];
      insights.push(`⚠️ Highest First Mile backlog is in ${worst.name} with ${worst.pending.toLocaleString()} pending approvals${worst.untracked > 0 ? ` and ${worst.untracked} untracked trips` : ''}.`);
    } else if (totalRecords > 0) {
      insights.push(`✅ Zero pending First Mile EPODs detected across ${districts.length} districts.`);
    }
    if (dosCount + manualCount > 0) {
      const dosPct = Math.round((dosCount / (dosCount + manualCount)) * 100);
      insights.push(`📋 TP Generation Split: ${dosPct}% Anna Darpan Auto (${dosCount.toLocaleString()}) vs ${100 - dosPct}% Manual (${manualCount.toLocaleString()}).`);
    }
    if (fleetRegSet.size > 0) {
      const fleetPct = Math.round((fleetUsedSet.size / fleetRegSet.size) * 100);
      insights.push(`🚛 Fleet Master Audit: ${fleetUsedSet.size.toLocaleString()} of ${fleetRegSet.size.toLocaleString()} registered vehicles (${fleetPct}%) utilized in RO4.`);
    }

    return {
      totalRecords,
      totalLiftedMt: Number(totalLiftedMt.toFixed(2)),
      totalTargetMt: Number(totalTargetMt.toFixed(2)),
      dosCount,
      manualCount,
      epodComplete,
      epodPending,
      epodDriverCount,
      epodTotal,
      compliancePct,
      trackedCount,
      untrackedCount,
      startPhotoCount,
      endPhotoCount,
      assignedVehiclesCount: uniqueVehicles.size,
      fleetRegistered: fleetRegSet.size,
      fleetUsed: fleetUsedSet.size,
      districts,
      topBacklogDistricts,
      dailyTrend,
      commodities,
      transporters,
      insights
    };
  }, [hasFmData, fmRawRows, fmFleetRows, activeFmSource, rowMatchesFilters, selectedDistrict]);

  // ==================== LAST MILE ANALYTICS ====================
  const lmStats = useMemo(() => {
    if (!hasLmData) return null;

    let totalRows = 0;
    let totalChallans = 0;
    let epodComplete = 0;
    let epodPending = 0;
    let activeTripsCount = 0;
    let closedTripsCount = 0;

    const uniqueLrs = new Set();
    const uniqueGodowns = new Set();
    const districtMap = new Map();
    const transporterMap = new Map();
    const dailyMap = new Map();
    const statusMap = new Map();

    lmRawRows.forEach(row => {
      if (!rowMatchesFilters(row, 'last-mile-epod')) return;
      const dist = normalizeDistName(row.district) || 'Unknown';
      totalRows += 1;

      const dc = Number(row.deliveryChallan) || 0;
      const comp = Number(row.epodComplete) || 0;
      const pend = Number(row.epodPending) || 0;
      const isActive = Number(row.isActiveTrip) || 0;
      const isClosed = Number(row.isClosedTrip) || 0;

      totalChallans += dc;
      epodComplete += comp;
      epodPending += pend;
      activeTripsCount += isActive;
      closedTripsCount += isClosed;

      const lr = String(row.lrNo || row.lrNumber || '').trim();
      if (lr && lr !== '-' && lr !== '0' && lr.toLowerCase() !== '(blank)') {
        uniqueLrs.add(lr);
      }
      const gName = String(row.godownName || row.godown || '').trim();
      if (gName) uniqueGodowns.add(`${dist}:::${gName}`);

      const stRaw = String(row.epodStatusRaw || '(blank)').trim();
      statusMap.set(stRaw, (statusMap.get(stRaw) || 0) + 1);

      if (!districtMap.has(dist)) {
        districtMap.set(dist, {
          name: dist,
          challans: 0,
          complete: 0,
          pending: 0,
          activeTrips: 0,
          closedTrips: 0,
          lrSet: new Set(),
          godownSet: new Set()
        });
      }
      const dObj = districtMap.get(dist);
      dObj.challans += dc;
      dObj.complete += comp;
      dObj.pending += pend;
      dObj.activeTrips += isActive;
      dObj.closedTrips += isClosed;
      if (lr && lr !== '-' && lr !== '0') dObj.lrSet.add(lr);
      if (gName) dObj.godownSet.add(gName);

      const tName = String(row.transporterName || row.transporter || '').trim();
      if (tName) {
        if (!transporterMap.has(tName)) {
          transporterMap.set(tName, { name: tName, districts: new Set(), challans: 0, complete: 0, pending: 0, lrSet: new Set() });
        }
        const tObj = transporterMap.get(tName);
        tObj.districts.add(dist);
        tObj.challans += dc;
        tObj.complete += comp;
        tObj.pending += pend;
        if (lr && lr !== '-' && lr !== '0') tObj.lrSet.add(lr);
      }

      const dt = parseFlexibleDate(row.dcCreationDate || row.tpDate);
      if (dt) {
        if (!dailyMap.has(dt.isoDate)) {
          dailyMap.set(dt.isoDate, { isoDate: dt.isoDate, ts: dt.ts, date: dt.displayDate, challans: 0, complete: 0, pending: 0 });
        }
        const dayObj = dailyMap.get(dt.isoDate);
        dayObj.challans += dc;
        dayObj.complete += comp;
        dayObj.pending += pend;
      }
    });

    // Optional Penalty enrichment
    let penaltyCount = 0;
    let totalPenaltyAmt = 0;
    penaltyRows.forEach(row => {
      if (!rowMatchesFilters(row, 'penalty-epod')) return;
      penaltyCount += 1;
      totalPenaltyAmt += Number(row.penaltyAmount || row.penalty || 0);
    });

    const epodTotal = epodComplete + epodPending;
    const compliancePct = epodTotal > 0 ? Number(((epodComplete / epodTotal) * 100).toFixed(1)) : 0;

    const districts = Array.from(districtMap.values())
      .map(d => {
        const tot = d.complete + d.pending;
        const pct = tot > 0 ? Number(((d.complete / tot) * 100).toFixed(1)) : 0;
        return {
          name: d.name,
          challans: d.challans,
          trips: d.lrSet.size || (d.activeTrips + d.closedTrips),
          godowns: d.godownSet.size,
          complete: d.complete,
          pending: d.pending,
          activeTrips: d.activeTrips,
          closedTrips: d.closedTrips,
          compliancePct: pct
        };
      })
      .sort((a, b) => b.challans - a.challans);

    const topBacklogDistricts = [...districts]
      .filter(d => d.pending > 0 || d.activeTrips > 0)
      .sort((a, b) => b.pending - a.pending)
      .slice(0, 8);

    const transporters = Array.from(transporterMap.values())
      .map(t => {
        const tot = t.complete + t.pending;
        return {
          name: t.name,
          districtCount: t.districts.size,
          challans: t.challans,
          trips: t.lrSet.size,
          complete: t.complete,
          pending: t.pending,
          compliancePct: tot > 0 ? Number(((t.complete / tot) * 100).toFixed(1)) : 0
        };
      })
      .sort((a, b) => b.challans - a.challans);

    const dailyTrend = Array.from(dailyMap.values()).sort((a, b) => a.ts - b.ts);
    const statusBreakdown = Array.from(statusMap.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);

    const insights = [];
    if (districts.length > 0) {
      const top = districts[0];
      insights.push(`🏆 ${top.name} leads Last Mile volume with ${top.challans.toLocaleString()} Delivery Challans across ${top.trips.toLocaleString()} trips (${top.compliancePct}% EPOD).`);
    }
    if (topBacklogDistricts.length > 0 && topBacklogDistricts[0].pending > 0) {
      const worst = topBacklogDistricts[0];
      insights.push(`⚠️ ${worst.name} carries the highest EPOD pending backlog (${worst.pending.toLocaleString()} pending DCs · ${worst.activeTrips} active in-transit rows).`);
    } else if (totalRows > 0) {
      insights.push(`✅ All Last Mile delivery challans show zero EPOD backlog!`);
    }
    insights.push(
      `🚛 Trip Lifecycle: ${closedTripsCount.toLocaleString()} Closed vs ${activeTripsCount.toLocaleString()} Active In-Transit rows spanning ${uniqueGodowns.size.toLocaleString()} Godowns.`
    );
    if (compliancePct >= 95) {
      insights.push(`⭐ Strong Last Mile compliance at ${compliancePct}% across ${uniqueLrs.size.toLocaleString()} unique LRs.`);
    } else if (epodTotal > 0) {
      insights.push(`📉 Last Mile EPOD compliance is at ${compliancePct}% — prioritizing pending follow-up in top ${Math.min(5, topBacklogDistricts.length)} backlog districts will boost SLA.`);
    }

    return {
      totalRows,
      totalChallans,
      totalTrips: uniqueLrs.size || totalRows,
      uniqueGodowns: uniqueGodowns.size,
      epodComplete,
      epodPending,
      epodTotal,
      compliancePct,
      activeTripsCount,
      closedTripsCount,
      penaltyCount,
      totalPenaltyAmt,
      districts,
      topBacklogDistricts,
      transporters,
      dailyTrend,
      statusBreakdown,
      insights
    };
  }, [hasLmData, lmRawRows, penaltyRows, rowMatchesFilters]);

  // ==================== COMBINED DISTRICT MATRIX ====================
  const combinedDistricts = useMemo(() => {
    const map = new Map();
    if (fmStats?.districts) {
      fmStats.districts.forEach(d => {
        map.set(d.name, {
          name: d.name,
          fmTps: d.tps,
          fmVol: d.volume,
          fmPending: d.pending,
          fmPct: d.compliancePct,
          lmChallans: 0,
          lmTrips: 0,
          lmPending: 0,
          lmPct: null
        });
      });
    }
    if (lmStats?.districts) {
      lmStats.districts.forEach(d => {
        if (!map.has(d.name)) {
          map.set(d.name, {
            name: d.name,
            fmTps: 0,
            fmVol: 0,
            fmPending: 0,
            fmPct: null,
            lmChallans: 0,
            lmTrips: 0,
            lmPending: 0,
            lmPct: null
          });
        }
        const obj = map.get(d.name);
        obj.lmChallans = d.challans;
        obj.lmTrips = d.trips;
        obj.lmPending = d.pending;
        obj.lmPct = d.compliancePct;
      });
    }
    return Array.from(map.values())
      .map(d => {
        const scores = [d.fmPct, d.lmPct].filter(v => v !== null);
        const healthPct = scores.length > 0 ? Number((scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1)) : 0;
        return {
          ...d,
          totalPending: d.fmPending + d.lmPending,
          healthPct
        };
      })
      .sort((a, b) => (b.fmTps + b.lmChallans) - (a.fmTps + a.lmChallans));
  }, [fmStats, lmStats]);

  // ==================== EXPORT HANDLERS ====================
  const handleExportExcel = () => {
    if (!hasAnyData) return;
    const wb = XLSX.utils.book_new();

    if (combinedDistricts.length > 0) {
      const combinedSheetData = [
        ['GSCSCL Executive Monthly Overview — Combined First Mile & Last Mile'],
        [`Generated: ${new Date().toLocaleDateString('en-GB')} | Month: ${selectedMonth === 'all' ? 'All Months' : formatMonthLabel(selectedMonth)} | District: ${selectedDistrict === 'all' ? 'All' : selectedDistrict} | TP Date: ${selectedTpDates === null ? 'All' : selectedTpDates.join(', ')} | EPOD Status: ${selectedEpodStatuses === null ? 'All' : selectedEpodStatuses.join(', ')}`],
        [],
        ['Rank', 'District', 'FM TPs/Rows', 'FM Volume (MT)', 'FM EPOD %', 'FM Pending', 'LM Challans', 'LM Trips', 'LM EPOD %', 'LM Pending', 'Combined Health %']
      ];
      combinedDistricts.forEach((d, idx) => {
        combinedSheetData.push([
          idx + 1,
          d.name,
          d.fmTps,
          d.fmVol,
          d.fmPct !== null ? `${d.fmPct}%` : '-',
          d.fmPending,
          d.lmChallans,
          d.lmTrips,
          d.lmPct !== null ? `${d.lmPct}%` : '-',
          d.lmPending,
          `${d.healthPct}%`
        ]);
      });
      const ws = XLSX.utils.aoa_to_sheet(combinedSheetData);
      ws['!cols'] = [{ wch: 7 }, { wch: 22 }, { wch: 14 }, { wch: 15 }, { wch: 12 }, { wch: 12 }, { wch: 14 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 18 }];
      XLSX.utils.book_append_sheet(wb, ws, 'Executive Summary');
    }

    if (fmStats?.districts?.length > 0) {
      const fmSheetData = [['Rank', 'District', 'Total TPs/Rows', 'Volume (MT)', 'EPOD Complete', 'Pending', 'Untracked', 'Compliance %']];
      fmStats.districts.forEach((d, i) => fmSheetData.push([i + 1, d.name, d.tps, d.volume, d.complete, d.pending, d.untracked, `${d.compliancePct}%`]));
      const wsFm = XLSX.utils.aoa_to_sheet(fmSheetData);
      wsFm['!cols'] = [{ wch: 7 }, { wch: 22 }, { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 12 }, { wch: 12 }, { wch: 14 }];
      XLSX.utils.book_append_sheet(wb, wsFm, 'First Mile Overview');
    }

    if (lmStats?.districts?.length > 0) {
      const lmSheetData = [['Rank', 'District', 'Delivery Challans', 'Unique Trips', 'Godowns', 'EPOD Complete', 'Pending', 'Active Trips', 'Closed Trips', 'Compliance %']];
      lmStats.districts.forEach((d, i) => lmSheetData.push([i + 1, d.name, d.challans, d.trips, d.godowns, d.complete, d.pending, d.activeTrips, d.closedTrips, `${d.compliancePct}%`]));
      const wsLm = XLSX.utils.aoa_to_sheet(lmSheetData);
      wsLm['!cols'] = [{ wch: 7 }, { wch: 22 }, { wch: 16 }, { wch: 14 }, { wch: 12 }, { wch: 14 }, { wch: 12 }, { wch: 14 }, { wch: 14 }, { wch: 14 }];
      XLSX.utils.book_append_sheet(wb, wsLm, 'Last Mile Overview');
    }

    XLSX.writeFile(wb, `GSCSCL_Monthly_Overview_${selectedMonth === 'all' ? 'All' : selectedMonth}.xlsx`);
  };

  const handleExportPdf = () => {
    if (!hasAnyData) return;
    const doc = new jsPDF({ orientation: 'landscape', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const companyTitleStr = localStorage.getItem('companyTitle');
    const finalCompanyTitle = companyTitleStr === null ? 'FarEye Technologies Pvt. Ltd.' : companyTitleStr;
    const defaultWatermark = companyTitleStr === null ? 'FarEye' : (companyTitleStr ? companyTitleStr.split(' ')[0] : '');

    if (finalCompanyTitle.trim() !== '') {
      doc.setTextColor(0, 0, 0);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(20);
      doc.text(finalCompanyTitle, pageWidth / 2, 16, { align: 'center' });
    }

    const titleStr = 'GSCSCL Executive Monthly Overview';
    const titleY = finalCompanyTitle.trim() !== '' ? 19 : 11;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    const titleW = doc.getTextWidth(titleStr);
    doc.setFillColor(240, 240, 240);
    doc.rect((pageWidth - (titleW + 10)) / 2, titleY, titleW + 10, 8, 'F');
    doc.setTextColor(0, 0, 0);
    doc.text(titleStr, pageWidth / 2, titleY + 5.7, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `Scope: ${activeView.toUpperCase()} | Month: ${selectedMonth === 'all' ? 'All Months' : formatMonthLabel(selectedMonth)} | District: ${selectedDistrict === 'all' ? 'All Districts' : selectedDistrict} | TP Date: ${selectedTpDates === null ? 'All' : `${selectedTpDates.length} selected`} | EPOD Status: ${selectedEpodStatuses === null ? 'All' : selectedEpodStatuses.join(', ')}`,
      pageWidth / 2,
      titleY + 12,
      { align: 'center' }
    );

    let head = [];
    let body = [];
    if (activeView === 'first-mile' && fmStats) {
      head = [['Rank', 'District', 'TPs/Rows', 'Lifted (MT)', 'Completed', 'Pending', 'Untracked', 'Compliance %']];
      body = fmStats.districts.map((d, i) => [i + 1, d.name, d.tps, d.volume.toLocaleString(), d.complete, d.pending, d.untracked, `${d.compliancePct}%`]);
    } else if (activeView === 'last-mile' && lmStats) {
      head = [['Rank', 'District', 'Challans', 'Trips', 'Godowns', 'EPOD Done', 'Pending', 'Active Trips', 'Compliance %']];
      body = lmStats.districts.map((d, i) => [i + 1, d.name, d.challans, d.trips, d.godowns, d.complete, d.pending, d.activeTrips, `${d.compliancePct}%`]);
    } else {
      head = [['Rank', 'District', 'FM TPs', 'FM MT', 'FM EPOD %', 'LM DCs', 'LM Trips', 'LM EPOD %', 'Total Pending', 'Health %']];
      body = combinedDistricts.map((d, i) => [
        i + 1,
        d.name,
        d.fmTps,
        d.fmVol.toLocaleString(),
        d.fmPct !== null ? `${d.fmPct}%` : '-',
        d.lmChallans,
        d.lmTrips,
        d.lmPct !== null ? `${d.lmPct}%` : '-',
        d.totalPending,
        `${d.healthPct}%`
      ]);
    }

    autoTable(doc, {
      head,
      body,
      startY: finalCompanyTitle.trim() !== '' ? 35 : 27,
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 2.2, textColor: [15, 23, 42] },
      headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' },
      margin: { left: 10, right: 10, top: 10, bottom: 16 }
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
      doc.line(10, pageHeight - 13, pageWidth - 10, pageHeight - 13);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(100, 100, 100);
      doc.text(`Page ${p} of ${totalPages}`, pageWidth - 10, pageHeight - 7.5, { align: 'right' });
    }

    doc.save(`GSCSCL_Monthly_Overview_${activeView}.pdf`);
  };

  const renderComplianceBar = (pct) => {
    const color = pct >= 90 ? '#10B981' : pct >= 70 ? '#F59E0B' : '#EF4444';
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: '115px' }}>
        <div style={{ flex: 1, height: '7px', background: '#E2E8F0', borderRadius: '99px', overflow: 'hidden' }}>
          <div style={{ width: `${Math.min(100, Math.max(0, pct))}%`, height: '100%', background: color, borderRadius: '99px' }} />
        </div>
        <span style={{ fontSize: '0.78rem', fontWeight: '700', color, minWidth: '42px', textAlign: 'right' }}>{pct}%</span>
      </div>
    );
  };

  const renderTransporterTable = (rows, type) => (
    <div className="glass-panel" style={{ padding: '20px', display: 'flex', flexDirection: 'column', minWidth: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
        <h3 style={{ fontSize: '1.12rem', fontWeight: '700', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Truck size={20} color="var(--accent-primary)" />
          {type === 'fm' ? 'First Mile Transporter Performance' : 'Last Mile Transporter SLA Leaderboard'}
        </h3>
        <span className="status-badge" style={{ background: '#F1F5F9', color: 'var(--text-muted)' }}>
          Top {Math.min(20, rows.length)} of {rows.length}
        </span>
      </div>
      <div className="table-container" style={{ marginTop: 0, maxHeight: '360px' }}>
        <table>
          <thead>
            <tr>
              <th style={{ textAlign: 'center', width: '56px' }}>Rank</th>
              <th>Transporter Name</th>
              <th style={{ textAlign: 'center' }}>Districts</th>
              <th style={{ textAlign: 'center' }}>{type === 'fm' ? 'Records' : 'Challans'}</th>
              <th style={{ textAlign: 'center' }}>Done</th>
              <th style={{ textAlign: 'center' }}>Pending</th>
              <th>SLA Compliance</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 20).map((t, i) => (
              <tr key={t.name + i} className="data-row">
                <td style={{ textAlign: 'center', fontWeight: '800', color: i < 3 ? 'var(--accent-primary)' : 'var(--text-dim)' }}>#{i + 1}</td>
                <td style={{ fontWeight: '600' }}>{t.name}</td>
                <td style={{ textAlign: 'center' }}>{t.districtCount}</td>
                <td style={{ textAlign: 'center', fontWeight: '700' }}>{(type === 'fm' ? t.total : t.challans).toLocaleString()}</td>
                <td style={{ textAlign: 'center', color: '#059669', fontWeight: '700' }}>{t.complete.toLocaleString()}</td>
                <td style={{ textAlign: 'center', color: t.pending > 0 ? '#DC2626' : '#059669', fontWeight: '700' }}>{t.pending.toLocaleString()}</td>
                <td>{renderComplianceBar(t.compliancePct)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <div style={{ maxWidth: '1440px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '20px', animation: 'studioFadeUp 0.3s ease' }}>
      {/* Executive Studio Header */}
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <h2 className="page-title" style={{ margin: 0 }}>Monthly &amp; Executive Overview</h2>
            <span className="status-badge status-success" style={{ gap: '5px' }}>
              <Sparkles size={12} /> Multi-Source Intelligence
            </span>
          </div>
          <p className="page-subtitle">
            Unified First Mile &amp; Last Mile executive analytics — automatically pulls Live workspace reports and saved IndexedDB History snapshots.
          </p>
        </div>

        <div className="header-action-toolbar">
          <button
            type="button"
            className="btn-secondary"
            onClick={loadSavedSnapshots}
            disabled={historyLoading}
            title="Refresh Saved History Snapshots"
          >
            <RefreshCw size={15} className={historyLoading ? 'spin' : ''} />
            <span>Sync History</span>
          </button>
          {hasAnyData && (
            <>
              <button type="button" className="btn-secondary" onClick={handleExportPdf}>
                <FileDown size={15} />
                <span>PDF</span>
              </button>
              <button type="button" className="btn-primary" onClick={handleExportExcel}>
                <Download size={15} />
                <span>Export Excel</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Sub-Tabs + Filters + Data Source Bar */}
      <div className="filter-bar" style={{ marginBottom: 0 }}>
        <div style={{ display: 'flex', gap: '6px', background: '#F1F5F9', padding: '5px', borderRadius: '12px', flexWrap: 'wrap' }}>
          {[
            { id: 'combined', label: 'Combined (FM + LM)', icon: Layers },
            { id: 'first-mile', label: `First Mile${fmStats ? ` (${fmStats.totalRecords.toLocaleString()})` : ''}`, icon: Truck },
            { id: 'last-mile', label: `Last Mile${lmStats ? ` (${lmStats.totalChallans.toLocaleString()} DCs)` : ''}`, icon: Package }
          ].map(tab => {
            const Icon = tab.icon;
            const active = activeView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveView(tab.id)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '7px',
                  padding: '8px 16px',
                  borderRadius: '9px',
                  border: 'none',
                  cursor: 'pointer',
                  fontWeight: '600',
                  fontSize: '0.86rem',
                  transition: 'all 0.2s ease',
                  background: active ? '#0F172A' : 'transparent',
                  color: active ? '#FFFFFF' : 'var(--text-muted)',
                  boxShadow: active ? '0 4px 12px rgba(15, 23, 42, 0.22)' : 'none'
                }}
              >
                <Icon size={16} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <Filter size={14} color="var(--text-dim)" />
            <select value={fmSourcePref} onChange={(e) => setFmSourcePref(e.target.value)} title="First Mile Data Source">
              {FM_SOURCE_OPTIONS.map(opt => (
                <option key={opt.id} value={opt.id}>
                  FM: {opt.label}{opt.id !== 'auto' && pool[opt.id]?.length ? ` (${pool[opt.id].length})` : ''}
                </option>
              ))}
            </select>
          </div>

          <select value={selectedMonth} onChange={(e) => { setSelectedMonth(e.target.value); setSelectedTpDates(null); }} title="Filter by Month">
            <option value="all">All Months ({availableMonths.length || 0})</option>
            {availableMonths.map(m => (
              <option key={m} value={m}>{formatMonthLabel(m)} ({m})</option>
            ))}
          </select>

          <OverviewMultiSelect
            placeholder="TP Date"
            options={availableTpDates}
            selected={selectedTpDates}
            onChange={setSelectedTpDates}
          />

          <OverviewMultiSelect
            placeholder="EPOD Status"
            options={availableEpodStatuses}
            selected={selectedEpodStatuses}
            onChange={setSelectedEpodStatuses}
          />

          <select value={selectedDistrict} onChange={(e) => setSelectedDistrict(e.target.value)} title="Filter by District">
            <option value="all">All Districts ({availableDistricts.length})</option>
            {availableDistricts.map(d => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>

          {(selectedMonth !== 'all' || selectedDistrict !== 'all' || selectedTpDates !== null || selectedEpodStatuses !== null) && (
            <button
              type="button"
              className="btn-secondary btn-danger-subtle"
              onClick={() => {
                setSelectedMonth('all');
                setSelectedDistrict('all');
                setSelectedTpDates(null);
                setSelectedEpodStatuses(null);
              }}
              style={{ padding: '7px 11px', fontSize: '0.8rem' }}
              title="Reset All Overview Filters"
            >
              <X size={14} /> Reset
            </button>
          )}
        </div>
      </div>

      {/* Active Data Sources Status Strip */}
      <div className="glass-panel" style={{ padding: '12px 18px', display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', justifyContent: 'space-between', minWidth: 0 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', fontSize: '0.8rem', minWidth: 0, maxWidth: '100%' }}>
          <span style={{ fontWeight: '700', color: 'var(--text-main)' }}>Active Feeds:</span>
          <span className={`status-badge ${hasFmData ? 'status-success' : 'status-pending'}`} style={{ whiteSpace: 'normal', maxWidth: '100%', wordBreak: 'break-word', lineHeight: 1.35 }}>
            First Mile ({activeFmSource.replace(/-/g, ' ')}): {hasFmData ? `${fmRawRows.length.toLocaleString()} rows · ${sourceOrigin[activeFmSource]}` : 'Not Loaded'}
          </span>
          <span className={`status-badge ${hasLmData ? 'status-success' : 'status-pending'}`} style={{ whiteSpace: 'normal', maxWidth: '100%', wordBreak: 'break-word', lineHeight: 1.35 }}>
            Last Mile EPOD: {hasLmData ? `${lmRawRows.length.toLocaleString()} rows · ${sourceOrigin['last-mile-epod']}` : 'Not Loaded'}
          </span>
          {fmFleetRows.length > 0 && (
            <span className="status-badge" style={{ background: 'rgba(59,130,246,0.12)', color: '#1D4ED8', border: '1px solid rgba(59,130,246,0.28)', whiteSpace: 'normal', maxWidth: '100%', wordBreak: 'break-word', lineHeight: 1.35 }}>
              Fleet Master: {fmFleetRows.length.toLocaleString()} mappings linked
            </span>
          )}
        </div>
        {onNavigateReport && (
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {!hasFmData && (
              <button type="button" className="btn-secondary" onClick={() => onNavigateReport('lifting-report')} style={{ padding: '5px 11px', fontSize: '0.78rem' }}>
                Upload Lifting / FM <ArrowUpRight size={13} />
              </button>
            )}
            {!hasLmData && (
              <button type="button" className="btn-secondary" onClick={() => onNavigateReport('last-mile-epod')} style={{ padding: '5px 11px', fontSize: '0.78rem' }}>
                Upload Last Mile <ArrowUpRight size={13} />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Empty State with Interactive Direct Launchers */}
      {!hasAnyData && (
        <div className="glass-panel" style={{ padding: '48px 28px', textAlign: 'center' }}>
          <div style={{
            width: '72px', height: '72px', margin: '0 auto 18px auto', borderRadius: '20px',
            background: 'linear-gradient(135deg, rgba(255,91,0,0.12), rgba(59,130,246,0.12))',
            display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent-primary)'
          }}>
            <FileText size={34} />
          </div>
          <h3 style={{ fontSize: '1.45rem', fontWeight: '800', marginBottom: '8px' }}>No Operational Data Loaded Yet</h3>
          <p style={{ color: 'var(--text-muted)', maxWidth: '620px', margin: '0 auto 24px auto', fontSize: '0.92rem' }}>
            Upload a First Mile (Lifting Report, First Mile EPOD, RO Allocation, or Vehicle Registered) or Last Mile EPOD file, or restore a saved report from History. Monthly Overview automatically aggregates both live sessions and saved History snapshots.
          </p>
          {onNavigateReport && (
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
              <button type="button" className="btn-primary" onClick={() => onNavigateReport('lifting-report')}>
                <Truck size={16} /> Upload Lifting Report
              </button>
              <button type="button" className="btn-secondary" onClick={() => onNavigateReport('first-mile-epod')}>
                <FileText size={16} /> Upload First Mile EPOD
              </button>
              <button type="button" className="btn-secondary" onClick={() => onNavigateReport('first-mile-vehicle-registered')}>
                <Building2 size={16} /> First Mile Vehicle Registered
              </button>
              <button type="button" className="btn-secondary" onClick={() => onNavigateReport('last-mile-epod')}>
                <MapPin size={16} /> Upload Last Mile EPOD
              </button>
              <button type="button" className="btn-secondary" onClick={() => onNavigateReport('history')}>
                <History size={16} /> Open History Vault
              </button>
            </div>
          )}
        </div>
      )}

      {/* ==================== COMBINED OVERVIEW (FM + LM) ==================== */}
      {hasAnyData && activeView === 'combined' && (
        <>
          {/* Dual Executive Pillar Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: '18px' }}>
            {/* First Mile Pillar */}
            <div className="glass-panel" style={{ padding: '22px', borderTop: '4px solid #FF5B00', minWidth: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span style={{ padding: '9px', borderRadius: '12px', background: 'rgba(255,91,0,0.12)', color: '#FF5B00' }}>
                    <Truck size={22} />
                  </span>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.18rem', fontWeight: '800' }}>First Mile Operations</h3>
                    <span style={{ fontSize: '0.76rem', color: 'var(--text-dim)' }}>Source: {activeFmSource.replace(/-/g, ' ')}</span>
                  </div>
                </div>
                <button type="button" className="btn-secondary" onClick={() => setActiveView('first-mile')} style={{ padding: '5px 11px', fontSize: '0.78rem' }}>
                  Deep Dive <ArrowUpRight size={13} />
                </button>
              </div>

              {fmStats ? (
                <div className="responsive-pillar-stats">
                  <div style={{ padding: '12px 14px', borderRadius: '12px', background: '#F8FAFC', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ fontSize: '0.72rem', fontWeight: '700', color: 'var(--text-dim)', textTransform: 'uppercase' }}>
                      {fmStats.totalLiftedMt > 0 ? 'Volume Lifted' : 'Total TPs / Rows'}
                    </div>
                    <div style={{ fontSize: '1.45rem', fontWeight: '800', fontFamily: 'Outfit, sans-serif' }}>
                      {fmStats.totalLiftedMt > 0 ? `${fmStats.totalLiftedMt.toLocaleString()} MT` : fmStats.totalRecords.toLocaleString()}
                    </div>
                  </div>
                  <div style={{ padding: '12px 14px', borderRadius: '12px', background: '#F8FAFC', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ fontSize: '0.72rem', fontWeight: '700', color: 'var(--text-dim)', textTransform: 'uppercase' }}>FM EPOD Compliance</div>
                    <div style={{ fontSize: '1.45rem', fontWeight: '800', color: fmStats.compliancePct >= 85 ? '#059669' : '#D97706', fontFamily: 'Outfit, sans-serif' }}>
                      {fmStats.compliancePct}%
                    </div>
                  </div>
                  <div style={{ padding: '12px 14px', borderRadius: '12px', background: '#F8FAFC', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ fontSize: '0.72rem', fontWeight: '700', color: 'var(--text-dim)', textTransform: 'uppercase' }}>Completed / Pending</div>
                    <div style={{ fontSize: '1.05rem', fontWeight: '700' }}>
                      <span style={{ color: '#059669' }}>{fmStats.epodComplete.toLocaleString()}</span>
                      <span style={{ color: 'var(--text-dim)', margin: '0 6px' }}>/</span>
                      <span style={{ color: fmStats.epodPending > 0 ? '#DC2626' : '#059669' }}>{fmStats.epodPending.toLocaleString()}</span>
                    </div>
                  </div>
                  <div style={{ padding: '12px 14px', borderRadius: '12px', background: '#F8FAFC', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ fontSize: '0.72rem', fontWeight: '700', color: 'var(--text-dim)', textTransform: 'uppercase' }}>Districts / Vehicles</div>
                    <div style={{ fontSize: '1.05rem', fontWeight: '700' }}>
                      {fmStats.districts.length} Dist {fmStats.fleetRegistered > 0 ? `· ${fmStats.fleetRegistered.toLocaleString()} Veh` : ''}
                    </div>
                  </div>
                </div>
              ) : (
                <div style={{ padding: '26px', textAlign: 'center', background: '#F8FAFC', borderRadius: '12px', border: '1px dashed #CBD5E1' }}>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginBottom: '10px' }}>Upload Lifting Report, First Mile EPOD, or FM Vehicle Registered to populate First Mile KPIs.</div>
                  {onNavigateReport && (
                    <button type="button" className="btn-secondary" onClick={() => onNavigateReport('lifting-report')}>
                      Upload First Mile Data
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Last Mile Pillar */}
            <div className="glass-panel" style={{ padding: '22px', borderTop: '4px solid #3B82F6', minWidth: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span style={{ padding: '9px', borderRadius: '12px', background: 'rgba(59,130,246,0.12)', color: '#2563EB' }}>
                    <Package size={22} />
                  </span>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.18rem', fontWeight: '800' }}>Last Mile Delivery</h3>
                    <span style={{ fontSize: '0.76rem', color: 'var(--text-dim)' }}>Source: Last Mile EPOD &amp; Trips</span>
                  </div>
                </div>
                <button type="button" className="btn-secondary" onClick={() => setActiveView('last-mile')} style={{ padding: '5px 11px', fontSize: '0.78rem' }}>
                  Deep Dive <ArrowUpRight size={13} />
                </button>
              </div>

              {lmStats ? (
                <div className="responsive-pillar-stats">
                  <div style={{ padding: '12px 14px', borderRadius: '12px', background: '#F8FAFC', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ fontSize: '0.72rem', fontWeight: '700', color: 'var(--text-dim)', textTransform: 'uppercase' }}>Delivery Challans</div>
                    <div style={{ fontSize: '1.45rem', fontWeight: '800', fontFamily: 'Outfit, sans-serif' }}>
                      {lmStats.totalChallans.toLocaleString()}
                    </div>
                  </div>
                  <div style={{ padding: '12px 14px', borderRadius: '12px', background: '#F8FAFC', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ fontSize: '0.72rem', fontWeight: '700', color: 'var(--text-dim)', textTransform: 'uppercase' }}>LM EPOD Compliance</div>
                    <div style={{ fontSize: '1.45rem', fontWeight: '800', color: lmStats.compliancePct >= 85 ? '#059669' : '#D97706', fontFamily: 'Outfit, sans-serif' }}>
                      {lmStats.compliancePct}%
                    </div>
                  </div>
                  <div style={{ padding: '12px 14px', borderRadius: '12px', background: '#F8FAFC', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ fontSize: '0.72rem', fontWeight: '700', color: 'var(--text-dim)', textTransform: 'uppercase' }}>Unique LRs / Godowns</div>
                    <div style={{ fontSize: '1.05rem', fontWeight: '700' }}>
                      {lmStats.totalTrips.toLocaleString()} LRs · {lmStats.uniqueGodowns.toLocaleString()} Godowns
                    </div>
                  </div>
                  <div style={{ padding: '12px 14px', borderRadius: '12px', background: '#F8FAFC', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ fontSize: '0.72rem', fontWeight: '700', color: 'var(--text-dim)', textTransform: 'uppercase' }}>Closed / Active Trips</div>
                    <div style={{ fontSize: '1.05rem', fontWeight: '700' }}>
                      <span style={{ color: '#059669' }}>{lmStats.closedTripsCount.toLocaleString()}</span>
                      <span style={{ color: 'var(--text-dim)', margin: '0 6px' }}>/</span>
                      <span style={{ color: '#D97706' }}>{lmStats.activeTripsCount.toLocaleString()}</span>
                    </div>
                  </div>
                </div>
              ) : (
                <div style={{ padding: '26px', textAlign: 'center', background: '#F8FAFC', borderRadius: '12px', border: '1px dashed #CBD5E1' }}>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginBottom: '10px' }}>Upload Last Mile EPOD data to compare Last Mile delivery efficiency side-by-side.</div>
                  {onNavigateReport && (
                    <button type="button" className="btn-secondary" onClick={() => onNavigateReport('last-mile-epod')}>
                      Upload Last Mile Data
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Combined District Compliance Comparison Bar Chart */}
          {combinedDistricts.length > 0 && (
            <div className="glass-panel" style={{ padding: '22px', minWidth: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '8px' }}>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Activity size={20} color="var(--accent-primary)" />
                  District EPOD Compliance Comparison (Top 15 Active Districts)
                </h3>
              </div>
              <div style={{ height: '310px', width: '100%' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={combinedDistricts.slice(0, 15)} margin={{ top: 10, right: 16, left: 0, bottom: 26 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 10.5, fill: '#475569' }}
                      interval={0}
                      angle={-32}
                      textAnchor="end"
                      height={68}
                      tickFormatter={(v) => (String(v).length > 13 ? `${String(v).slice(0, 12)}…` : v)}
                    />
                    <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#475569' }} />
                    <RechartsTooltip wrapperStyle={{ zIndex: 60, pointerEvents: 'none' }} contentStyle={{ borderRadius: '10px', border: 'none', boxShadow: '0 8px 24px rgba(15,23,42,0.12)' }} />
                    <Legend />
                    {fmStats && <Bar dataKey="fmPct" name="First Mile EPOD %" fill="#FF5B00" radius={[5, 5, 0, 0]} maxBarSize={24} />}
                    {lmStats && <Bar dataKey="lmPct" name="Last Mile EPOD %" fill="#3B82F6" radius={[5, 5, 0, 0]} maxBarSize={24} />}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Combined District Leaderboard Table */}
          <div className="glass-panel" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Award size={20} color="var(--accent-primary)" />
                Combined District Executive Matrix ({combinedDistricts.length} Districts)
              </h3>
            </div>
            <div className="table-container" style={{ marginTop: 0, maxHeight: '440px' }}>
              <table>
                <thead>
                  <tr>
                    <th style={{ textAlign: 'center', width: '58px' }}>Rank</th>
                    <th>District</th>
                    <th style={{ textAlign: 'center' }}>FM Records</th>
                    <th style={{ textAlign: 'center' }}>FM Volume (MT)</th>
                    <th style={{ textAlign: 'center' }}>FM EPOD %</th>
                    <th style={{ textAlign: 'center' }}>LM Challans</th>
                    <th style={{ textAlign: 'center' }}>LM Trips</th>
                    <th style={{ textAlign: 'center' }}>LM EPOD %</th>
                    <th style={{ textAlign: 'center' }}>Pending Backlog</th>
                    <th>Overall Health</th>
                  </tr>
                </thead>
                <tbody>
                  {combinedDistricts.map((d, idx) => (
                    <tr key={d.name} className="data-row">
                      <td style={{ textAlign: 'center', fontWeight: '800', color: idx < 3 ? 'var(--accent-primary)' : 'var(--text-dim)' }}>#{idx + 1}</td>
                      <td style={{ fontWeight: '700' }}>{d.name}</td>
                      <td style={{ textAlign: 'center' }}>{d.fmTps.toLocaleString()}</td>
                      <td style={{ textAlign: 'center', fontWeight: '600' }}>{d.fmVol > 0 ? d.fmVol.toLocaleString() : '—'}</td>
                      <td style={{ textAlign: 'center', fontWeight: '700', color: d.fmPct === null ? 'var(--text-dim)' : (d.fmPct >= 85 ? '#059669' : '#D97706') }}>
                        {d.fmPct !== null ? `${d.fmPct}%` : '—'}
                      </td>
                      <td style={{ textAlign: 'center' }}>{d.lmChallans.toLocaleString()}</td>
                      <td style={{ textAlign: 'center' }}>{d.lmTrips.toLocaleString()}</td>
                      <td style={{ textAlign: 'center', fontWeight: '700', color: d.lmPct === null ? 'var(--text-dim)' : (d.lmPct >= 85 ? '#059669' : '#D97706') }}>
                        {d.lmPct !== null ? `${d.lmPct}%` : '—'}
                      </td>
                      <td style={{ textAlign: 'center', fontWeight: '700', color: d.totalPending > 0 ? '#DC2626' : '#059669' }}>
                        {d.totalPending.toLocaleString()}
                      </td>
                      <td>{renderComplianceBar(d.healthPct)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ==================== FIRST MILE DETAILED VIEW ==================== */}
      {activeView === 'first-mile' && (
        !fmStats ? (
          <div className="glass-panel" style={{ padding: '44px 24px', textAlign: 'center' }}>
            <Truck size={44} style={{ color: 'var(--accent-primary)', opacity: 0.7, marginBottom: '12px' }} />
            <h3 style={{ marginBottom: '8px' }}>No First Mile Data Loaded</h3>
            <p style={{ color: 'var(--text-muted)', marginBottom: '20px' }}>
              Upload a Lifting Report, First Mile EPOD, RO Allocation, or First Mile Vehicle Registered report to inspect First Mile analytics.
            </p>
            {onNavigateReport && (
              <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
                <button type="button" className="btn-primary" onClick={() => onNavigateReport('lifting-report')}>Upload Lifting Report</button>
                <button type="button" className="btn-secondary" onClick={() => onNavigateReport('first-mile-epod')}>Upload First Mile EPOD</button>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* AI Executive Insights Banner */}
            <div style={{
              background: 'radial-gradient(circle at 85% 20%, rgba(255,91,0,0.22), transparent 50%), linear-gradient(135deg, #090E1A 0%, #1E293B 100%)',
              borderRadius: '18px', padding: '22px', color: '#FFFFFF', boxShadow: 'var(--shadow-lg)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#FF9A62', fontWeight: '700', marginBottom: '14px', fontSize: '1.05rem' }}>
                <Sparkles size={20} /> First Mile Automated Intelligence ({activeFmSource.replace(/-/g, ' ')})
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: '12px' }}>
                {fmStats.insights.map((txt, idx) => (
                  <div key={idx} style={{ background: 'rgba(255,255,255,0.06)', padding: '13px 15px', borderRadius: '12px', borderLeft: '3px solid #FF5B00', fontSize: '0.9rem', lineHeight: '1.48' }}>
                    {txt}
                  </div>
                ))}
              </div>
            </div>

            {/* 5 KPI Cards */}
            <div className="dashboard-grid" style={{ marginBottom: 0 }}>
              <div className="kpi-card total">
                <div className="kpi-title">{fmStats.totalLiftedMt > 0 ? 'Total Volume Lifted' : 'Total Dispatches'}</div>
                <div className="kpi-value">{fmStats.totalLiftedMt > 0 ? fmStats.totalLiftedMt.toLocaleString() : fmStats.totalRecords.toLocaleString()}</div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-dim)', marginTop: '6px' }}>
                  {fmStats.totalLiftedMt > 0 ? `MT across ${fmStats.totalRecords.toLocaleString()} TPs` : `${fmStats.districts.length} Districts Covered`}
                </div>
              </div>

              <div className="kpi-card matched">
                <div className="kpi-title">FM EPOD Compliance</div>
                <div className="kpi-value" style={{ color: '#059669' }}>{fmStats.compliancePct}%</div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-dim)', marginTop: '6px' }}>
                  {fmStats.epodComplete.toLocaleString()} Manager Done · {fmStats.epodPending.toLocaleString()} Pending
                  {fmStats.epodDriverCount > 0 ? ` (Driver: ${fmStats.epodDriverCount.toLocaleString()})` : ''}
                </div>
              </div>

              <div className="kpi-card missing">
                <div className="kpi-title">TP Creation Split</div>
                <div className="kpi-value" style={{ color: '#D97706' }}>{fmStats.dosCount + fmStats.manualCount > 0 ? fmStats.dosCount.toLocaleString() : fmStats.epodPending.toLocaleString()}</div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-dim)', marginTop: '6px' }}>
                  {fmStats.dosCount + fmStats.manualCount > 0 ? `DOS Auto · ${fmStats.manualCount.toLocaleString()} Manual` : 'Pending EPOD Count'}
                </div>
              </div>

              <div className="kpi-card rate">
                <div className="kpi-title">
                  {fmStats.fleetRegistered > 0 ? 'Fleet Used (RO4)' : 'Tracked / Active Vehicles'}
                </div>
                <div className="kpi-value" style={{ color: '#7C3AED' }}>
                  {fmStats.fleetRegistered > 0
                    ? fmStats.fleetUsed.toLocaleString()
                    : (fmStats.trackedCount > 0 ? fmStats.trackedCount.toLocaleString() : fmStats.assignedVehiclesCount.toLocaleString())}
                </div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-dim)', marginTop: '6px' }}>
                  {fmStats.fleetRegistered > 0
                    ? `Of ${fmStats.fleetRegistered.toLocaleString()} Master Vehicles`
                    : `Untracked: ${fmStats.untrackedCount.toLocaleString()} · Vehicles: ${fmStats.assignedVehiclesCount.toLocaleString()}`}
                </div>
              </div>
            </div>

            {/* Charts Row 1 */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: '18px' }}>
              <div className="glass-panel" style={{ padding: '22px', minWidth: 0 }}>
                <h3 style={{ fontSize: '1.12rem', fontWeight: '700', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Calendar size={20} color="#FF5B00" />
                  Daily First Mile Trend ({fmStats.dailyTrend.length} Days)
                </h3>
                <div style={{ height: '290px', width: '100%' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={fmStats.dailyTrend} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="fmAreaGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#FF5B00" stopOpacity={0.55} />
                          <stop offset="95%" stopColor="#FF5B00" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#475569' }} minTickGap={20} />
                      <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                      <RechartsTooltip contentStyle={{ borderRadius: '10px', border: 'none', boxShadow: '0 8px 24px rgba(15,23,42,0.12)' }} />
                      <Area
                        type="monotone"
                        dataKey={fmStats.totalLiftedMt > 0 ? 'volume' : 'tps'}
                        name={fmStats.totalLiftedMt > 0 ? 'Volume (MT)' : 'TPs'}
                        stroke="#FF5B00"
                        strokeWidth={2.5}
                        fill="url(#fmAreaGrad)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="glass-panel" style={{ padding: '22px' }}>
                <h3 style={{ fontSize: '1.12rem', fontWeight: '700', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px', color: '#DC2626' }}>
                  <Activity size={20} />
                  Top Pending &amp; Untracked Districts
                </h3>
                <div style={{ height: '290px', width: '100%' }}>
                  {fmStats.topBacklogDistricts.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={fmStats.topBacklogDistricts} layout="vertical" margin={{ top: 5, right: 20, left: 20, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" horizontal vertical={false} stroke="#E2E8F0" />
                        <XAxis type="number" tick={{ fontSize: 11, fill: '#475569' }} />
                        <YAxis dataKey="name" type="category" width={105} tick={{ fontSize: 11, fontWeight: 600, fill: '#0F172A' }} />
                        <RechartsTooltip contentStyle={{ borderRadius: '10px', border: 'none', boxShadow: '0 8px 24px rgba(15,23,42,0.12)' }} />
                        <Legend />
                        <Bar dataKey="pending" name="Pending EPOD" stackId="a" fill="#0F172A" barSize={18} />
                        <Bar dataKey="untracked" name="Untracked" stackId="a" fill="#EF4444" radius={[0, 5, 5, 0]} barSize={18} />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#059669' }}>
                      <CheckCircle2 size={42} style={{ marginBottom: '8px' }} />
                      <strong>Zero First Mile Backlog!</strong>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Charts Row 2: Compliance Pie + Commodity/Volume Breakdown */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: '18px' }}>
              <div className="glass-panel" style={{ padding: '22px', minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px', flexWrap: 'wrap' }}>
                  <h3 style={{ fontSize: '1.12rem', fontWeight: '700', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <CheckCircle size={20} color="#10B981" />
                    First Mile Completion Mix
                  </h3>
                  <span className="status-badge status-success">{fmStats.compliancePct}% Completed</span>
                </div>
                {(() => {
                  const fmPieData = [
                    { name: 'Completed', value: fmStats.epodComplete, color: '#10B981' },
                    { name: 'Pending EPOD', value: fmStats.epodPending, color: '#F59E0B' },
                    ...(fmStats.untrackedCount > 0 ? [{ name: 'Untracked GPS', value: fmStats.untrackedCount, color: '#EF4444' }] : [])
                  ].filter(d => d.value > 0);
                  return (
                    <>
                      <div style={{ height: '215px', width: '100%' }}>
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={fmPieData}
                              cx="50%"
                              cy="50%"
                              innerRadius={56}
                              outerRadius={88}
                              paddingAngle={4}
                              dataKey="value"
                            >
                              {fmPieData.map((entry, idx) => <Cell key={idx} fill={entry.color} />)}
                            </Pie>
                            <RechartsTooltip wrapperStyle={{ zIndex: 60, pointerEvents: 'none' }} contentStyle={{ borderRadius: '10px', border: 'none', boxShadow: '0 8px 24px rgba(15,23,42,0.12)' }} />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', justifyContent: 'center', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)' }}>
                        {fmPieData.map(item => (
                          <span key={item.name} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', fontWeight: '600', color: 'var(--text-main)' }}>
                            <span style={{ width: '9px', height: '9px', borderRadius: '50%', background: item.color }} />
                            <span>{item.name}:</span>
                            <strong>{item.value.toLocaleString()}</strong>
                          </span>
                        ))}
                      </div>
                    </>
                  );
                })()}
              </div>

              <div className="glass-panel" style={{ padding: '22px', minWidth: 0 }}>
                <h3 style={{ fontSize: '1.12rem', fontWeight: '700', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Package size={20} color="#3B82F6" />
                  {fmStats.commodities.length > 0 ? 'Top Commodities Lifted (MT)' : 'Top Districts by TP Volume'}
                </h3>
                <div style={{ height: '270px', width: '100%' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={fmStats.commodities.length > 0 ? fmStats.commodities : fmStats.districts.slice(0, 8).map(d => ({ name: d.name, qty: d.volume || d.tps }))}
                      margin={{ top: 10, right: 16, left: 0, bottom: 24 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                      <XAxis
                        dataKey="name"
                        tick={{ fontSize: 10.5, fill: '#475569' }}
                        interval={0}
                        angle={-28}
                        textAnchor="end"
                        height={62}
                        tickFormatter={(v) => (String(v).length > 13 ? `${String(v).slice(0, 12)}…` : v)}
                      />
                      <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                      <RechartsTooltip wrapperStyle={{ zIndex: 60, pointerEvents: 'none' }} contentStyle={{ borderRadius: '10px', border: 'none', boxShadow: '0 8px 24px rgba(15,23,42,0.12)' }} />
                      <Bar dataKey="qty" name={fmStats.commodities.length > 0 ? 'Quantity (MT)' : 'Volume / TPs'} fill="#3B82F6" radius={[6, 6, 0, 0]} maxBarSize={32} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* District Leaderboard + Transporter Table */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 400px), 1fr))', gap: '18px' }}>
              <div className="glass-panel" style={{ padding: '20px', display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                  <h3 style={{ fontSize: '1.12rem', fontWeight: '700', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Award size={20} color="var(--accent-primary)" />
                    First Mile District Leaderboard
                  </h3>
                  <span className="status-badge" style={{ background: '#F1F5F9', color: 'var(--text-muted)' }}>
                    {fmStats.districts.length} Districts
                  </span>
                </div>
                <div className="table-container" style={{ marginTop: 0, maxHeight: '360px' }}>
                  <table>
                    <thead>
                      <tr>
                        <th style={{ textAlign: 'center', width: '56px' }}>Rank</th>
                        <th>District</th>
                        <th style={{ textAlign: 'center' }}>TPs</th>
                        <th style={{ textAlign: 'center' }}>Volume (MT)</th>
                        <th style={{ textAlign: 'center' }}>Pending</th>
                        <th>Compliance</th>
                      </tr>
                    </thead>
                    <tbody>
                      {fmStats.districts.map((d, idx) => (
                        <tr key={d.name} className="data-row">
                          <td style={{ textAlign: 'center', fontWeight: '800', color: idx < 3 ? 'var(--accent-primary)' : 'var(--text-dim)' }}>#{idx + 1}</td>
                          <td style={{ fontWeight: '600' }}>{d.name}</td>
                          <td style={{ textAlign: 'center' }}>{d.tps.toLocaleString()}</td>
                          <td style={{ textAlign: 'center', fontWeight: '600' }}>{d.volume.toLocaleString()}</td>
                          <td style={{ textAlign: 'center', fontWeight: '700', color: d.pending > 0 ? '#DC2626' : '#059669' }}>{d.pending.toLocaleString()}</td>
                          <td>{renderComplianceBar(d.compliancePct)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {fmStats.transporters.length > 0 && renderTransporterTable(fmStats.transporters, 'fm')}
            </div>
          </>
        )
      )}

      {/* ==================== LAST MILE DETAILED VIEW ==================== */}
      {activeView === 'last-mile' && (
        !lmStats ? (
          <div className="glass-panel" style={{ padding: '44px 24px', textAlign: 'center' }}>
            <Package size={44} style={{ color: '#2563EB', opacity: 0.7, marginBottom: '12px' }} />
            <h3 style={{ marginBottom: '8px' }}>No Last Mile EPOD Data Loaded</h3>
            <p style={{ color: 'var(--text-muted)', marginBottom: '20px' }}>
              Upload a Last Mile EPOD Excel/CSV report (or restore one from History) to inspect delivery challans, trips, godown coverage, and transporter SLAs.
            </p>
            {onNavigateReport && (
              <button type="button" className="btn-primary" onClick={() => onNavigateReport('last-mile-epod')}>
                Upload Last Mile EPOD
              </button>
            )}
          </div>
        ) : (
          <>
            {/* AI Insights Banner */}
            <div style={{
              background: 'radial-gradient(circle at 85% 20%, rgba(59,130,246,0.28), transparent 52%), linear-gradient(135deg, #090E1A 0%, #1E293B 100%)',
              borderRadius: '18px', padding: '22px', color: '#FFFFFF', boxShadow: 'var(--shadow-lg)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#60A5FA', fontWeight: '700', marginBottom: '14px', fontSize: '1.05rem' }}>
                <Sparkles size={20} /> Last Mile Automated Delivery Intelligence
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: '12px' }}>
                {lmStats.insights.map((txt, idx) => (
                  <div key={idx} style={{ background: 'rgba(255,255,255,0.06)', padding: '13px 15px', borderRadius: '12px', borderLeft: '3px solid #3B82F6', fontSize: '0.9rem', lineHeight: '1.48' }}>
                    {txt}
                  </div>
                ))}
              </div>
            </div>

            {/* KPI Cards */}
            <div className="dashboard-grid" style={{ marginBottom: 0 }}>
              <div className="kpi-card total">
                <div className="kpi-title">Delivery Challans</div>
                <div className="kpi-value">{lmStats.totalChallans.toLocaleString()}</div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-dim)', marginTop: '6px' }}>
                  {lmStats.districts.length} Districts · {lmStats.uniqueGodowns.toLocaleString()} Godowns
                </div>
              </div>

              <div className="kpi-card matched">
                <div className="kpi-title">LM EPOD Compliance</div>
                <div className="kpi-value" style={{ color: '#059669' }}>{lmStats.compliancePct}%</div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-dim)', marginTop: '6px' }}>
                  {lmStats.epodComplete.toLocaleString()} Delivered · {lmStats.epodPending.toLocaleString()} Pending
                </div>
              </div>

              <div className="kpi-card rate">
                <div className="kpi-title">Unique Trips (LRs)</div>
                <div className="kpi-value" style={{ color: '#7C3AED' }}>{lmStats.totalTrips.toLocaleString()}</div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-dim)', marginTop: '6px' }}>
                  Closed: {lmStats.closedTripsCount.toLocaleString()} · Active: {lmStats.activeTripsCount.toLocaleString()}
                </div>
              </div>

              <div className="kpi-card mismatched">
                <div className="kpi-title">Pending Action</div>
                <div className="kpi-value" style={{ color: lmStats.epodPending > 0 ? '#DC2626' : '#059669' }}>
                  {lmStats.epodPending.toLocaleString()}
                </div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-dim)', marginTop: '6px' }}>
                  Active In-Transit Rows: {lmStats.activeTripsCount.toLocaleString()}
                </div>
              </div>
            </div>

            {/* Charts Row 1 */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: '18px' }}>
              <div className="glass-panel" style={{ padding: '22px', minWidth: 0 }}>
                <h3 style={{ fontSize: '1.12rem', fontWeight: '700', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Calendar size={20} color="#2563EB" />
                  Daily Delivery Challan &amp; EPOD Trend ({lmStats.dailyTrend.length} Days)
                </h3>
                <div style={{ height: '290px', width: '100%' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={lmStats.dailyTrend} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="lmTotalGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.5} />
                          <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="lmDoneGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10B981" stopOpacity={0.45} />
                          <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#475569' }} minTickGap={20} />
                      <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                      <RechartsTooltip contentStyle={{ borderRadius: '10px', border: 'none', boxShadow: '0 8px 24px rgba(15,23,42,0.12)' }} />
                      <Legend />
                      <Area type="monotone" dataKey="challans" name="Total Challans" stroke="#3B82F6" strokeWidth={2.5} fill="url(#lmTotalGrad)" />
                      <Area type="monotone" dataKey="complete" name="EPOD Completed" stroke="#10B981" strokeWidth={2} fill="url(#lmDoneGrad)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="glass-panel" style={{ padding: '22px' }}>
                <h3 style={{ fontSize: '1.12rem', fontWeight: '700', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px', color: '#DC2626' }}>
                  <AlertTriangle size={20} />
                  Highest Backlog Districts (Pending DCs vs Active Trips)
                </h3>
                <div style={{ height: '290px', width: '100%' }}>
                  {lmStats.topBacklogDistricts.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={lmStats.topBacklogDistricts} layout="vertical" margin={{ top: 5, right: 20, left: 20, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" horizontal vertical={false} stroke="#E2E8F0" />
                        <XAxis type="number" tick={{ fontSize: 11, fill: '#475569' }} />
                        <YAxis dataKey="name" type="category" width={110} tick={{ fontSize: 11, fontWeight: 600, fill: '#0F172A' }} />
                        <RechartsTooltip contentStyle={{ borderRadius: '10px', border: 'none', boxShadow: '0 8px 24px rgba(15,23,42,0.12)' }} />
                        <Legend />
                        <Bar dataKey="pending" name="Pending EPOD" fill="#EF4444" radius={[0, 4, 4, 0]} barSize={14} />
                        <Bar dataKey="activeTrips" name="Active Trips" fill="#F59E0B" radius={[0, 4, 4, 0]} barSize={14} />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#059669' }}>
                      <CheckCircle2 size={42} style={{ marginBottom: '8px' }} />
                      <strong>All EPODs Delivered!</strong>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Charts Row 2: EPOD Status Donut + Top Districts Volume Bar */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: '18px' }}>
              <div className="glass-panel" style={{ padding: '22px', minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px', flexWrap: 'wrap' }}>
                  <h3 style={{ fontSize: '1.12rem', fontWeight: '700', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <CheckCircle size={20} color="#10B981" />
                    Last Mile EPOD Status Breakdown
                  </h3>
                  <span className="status-badge status-success">{lmStats.compliancePct}% Delivered</span>
                </div>
                {(() => {
                  const lmPieData = lmStats.statusBreakdown.map((entry, idx) => {
                    const up = entry.name.toUpperCase();
                    const color = (up === 'DELIVERED' || up === 'COMPLETED') ? '#10B981' : PIE_COLORS[(idx + 1) % PIE_COLORS.length];
                    return { ...entry, color };
                  });
                  return (
                    <>
                      <div style={{ height: '215px', width: '100%' }}>
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={lmPieData}
                              cx="50%"
                              cy="50%"
                              innerRadius={56}
                              outerRadius={88}
                              paddingAngle={4}
                              dataKey="value"
                            >
                              {lmPieData.map((entry, idx) => <Cell key={idx} fill={entry.color} />)}
                            </Pie>
                            <RechartsTooltip wrapperStyle={{ zIndex: 60, pointerEvents: 'none' }} contentStyle={{ borderRadius: '10px', border: 'none', boxShadow: '0 8px 24px rgba(15,23,42,0.12)' }} />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', justifyContent: 'center', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)' }}>
                        {lmPieData.map(item => (
                          <span key={item.name} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', fontWeight: '600', color: 'var(--text-main)' }}>
                            <span style={{ width: '9px', height: '9px', borderRadius: '50%', background: item.color }} />
                            <span>{item.name}:</span>
                            <strong>{item.value.toLocaleString()}</strong>
                          </span>
                        ))}
                      </div>
                    </>
                  );
                })()}
              </div>

              <div className="glass-panel" style={{ padding: '22px', minWidth: 0 }}>
                <h3 style={{ fontSize: '1.12rem', fontWeight: '700', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <ShieldAlert size={20} color="#3B82F6" />
                  Top Districts: Delivered vs Pending Challans
                </h3>
                <div style={{ height: '270px', width: '100%' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={lmStats.districts.slice(0, 10)} margin={{ top: 10, right: 16, left: 0, bottom: 24 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                      <XAxis
                        dataKey="name"
                        tick={{ fontSize: 10.5, fill: '#475569' }}
                        interval={0}
                        angle={-28}
                        textAnchor="end"
                        height={62}
                        tickFormatter={(v) => (String(v).length > 13 ? `${String(v).slice(0, 12)}…` : v)}
                      />
                      <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                      <RechartsTooltip wrapperStyle={{ zIndex: 60, pointerEvents: 'none' }} contentStyle={{ borderRadius: '10px', border: 'none', boxShadow: '0 8px 24px rgba(15,23,42,0.12)' }} />
                      <Legend />
                      <Bar dataKey="complete" name="Completed" stackId="dc" fill="#10B981" maxBarSize={28} />
                      <Bar dataKey="pending" name="Pending" stackId="dc" fill="#EF4444" radius={[4, 4, 0, 0]} maxBarSize={28} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* District Leaderboard + Transporter SLA Table */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 400px), 1fr))', gap: '18px' }}>
              <div className="glass-panel" style={{ padding: '20px', display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                  <h3 style={{ fontSize: '1.12rem', fontWeight: '700', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Award size={20} color="#2563EB" />
                    Last Mile District Leaderboard
                  </h3>
                  <span className="status-badge" style={{ background: '#F1F5F9', color: 'var(--text-muted)' }}>
                    {lmStats.districts.length} Districts
                  </span>
                </div>
                <div className="table-container" style={{ marginTop: 0, maxHeight: '360px' }}>
                  <table>
                    <thead>
                      <tr>
                        <th style={{ textAlign: 'center', width: '56px' }}>Rank</th>
                        <th>District</th>
                        <th style={{ textAlign: 'center' }}>Challans</th>
                        <th style={{ textAlign: 'center' }}>Trips</th>
                        <th style={{ textAlign: 'center' }}>Active</th>
                        <th style={{ textAlign: 'center' }}>Pending</th>
                        <th>Compliance</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lmStats.districts.map((d, idx) => (
                        <tr key={d.name} className="data-row">
                          <td style={{ textAlign: 'center', fontWeight: '800', color: idx < 3 ? '#2563EB' : 'var(--text-dim)' }}>#{idx + 1}</td>
                          <td style={{ fontWeight: '600' }}>{d.name}</td>
                          <td style={{ textAlign: 'center', fontWeight: '700' }}>{d.challans.toLocaleString()}</td>
                          <td style={{ textAlign: 'center' }}>{d.trips.toLocaleString()}</td>
                          <td style={{ textAlign: 'center', color: '#D97706', fontWeight: '600' }}>{d.activeTrips.toLocaleString()}</td>
                          <td style={{ textAlign: 'center', fontWeight: '700', color: d.pending > 0 ? '#DC2626' : '#059669' }}>{d.pending.toLocaleString()}</td>
                          <td>{renderComplianceBar(d.compliancePct)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {lmStats.transporters.length > 0 && renderTransporterTable(lmStats.transporters, 'lm')}
            </div>
          </>
        )
      )}
    </div>
  );
}

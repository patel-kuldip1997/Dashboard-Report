import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Search,
  RotateCcw,
  MoreVertical,
  Download,
  FileText,
  Maximize2,
  X,
  Phone,
  ShieldCheck,
  Layers,
  Package,
  AlertTriangle,
  MapPin,
  Users,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, Legend } from 'recharts';
import {
  MODULE_TITLES,
  filterLastMileInsightDcs,
  computeDistrictAadhaarRows,
  computeGodownEpodRows,
  computeStageFunnel,
  computeLrGroups,
  computeTransporterRows,
  computeSchemeAndCommodityRows,
  computeGeofenceSummary
} from '../utils/lastMileInsightProcessor';
import {
  exportLastMileInsightModuleExcel,
  exportLastMileInsightModulePDF,
  exportLastMileInsightAllExcel,
  exportLastMileInsightFullPDF
} from '../utils/lastMileInsightExports';

const TABS = [
  { id: 'overview', label: '1. EPOD Overview' },
  { id: 'action', label: '2. Pending & Delay Alerts' },
  { id: 'audit', label: '3. Geofence & Aadhaar Audit' },
  { id: 'lr_fleet', label: '4. LR-wise DC & Transporter' },
  { id: 'schemes', label: '5. Scheme & Commodity Stock' },
  { id: 'register', label: '6. Master DC Register' }
];

const badgeStyle = (tone) => {
  if (tone === 'ok') return { background: 'rgba(21,128,61,0.13)', color: '#15803d', border: '1px solid rgba(21,128,61,0.3)' };
  if (tone === 'warn') return { background: 'rgba(217,119,6,0.13)', color: '#b45309', border: '1px solid rgba(217,119,6,0.32)' };
  if (tone === 'err') return { background: 'rgba(220,38,38,0.13)', color: '#b91c1c', border: '1px solid rgba(220,38,38,0.32)' };
  if (tone === 'purple') return { background: 'rgba(124,58,237,0.13)', color: '#6d28d9', border: '1px solid rgba(124,58,237,0.3)' };
  return { background: 'rgba(29,78,216,0.11)', color: '#1d4ed8', border: '1px solid rgba(29,78,216,0.28)' };
};

const Pill = ({ tone = 'info', children, style = {} }) => (
  <span
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: '4px',
      padding: '2px 8px',
      borderRadius: '9999px',
      fontSize: '0.7rem',
      fontWeight: 700,
      whiteSpace: 'nowrap',
      ...badgeStyle(tone),
      ...style
    }}
  >
    {children}
  </span>
);

const PagerBar = ({ page, totalItems, pageSize, onPage }) => {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const end = Math.min(totalItems, safePage * pageSize);
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px', paddingTop: '12px', borderTop: '1px solid var(--border-color)', fontSize: '0.78rem' }}>
      <span style={{ color: 'var(--text-muted)' }}>
        Showing <strong>{start}-{end}</strong> of <strong>{totalItems.toLocaleString()}</strong> rows (Page {safePage}/{totalPages})
      </span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
        <button type="button" className="btn-secondary" disabled={safePage <= 1} onClick={() => onPage(1)} style={{ padding: '4px 10px', fontSize: '0.75rem' }}>First</button>
        <button type="button" className="btn-secondary" disabled={safePage <= 1} onClick={() => onPage(safePage - 1)} style={{ padding: '4px 8px', fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: '2px' }}><ChevronLeft size={13} />Prev</button>
        <button type="button" className="btn-secondary" disabled={safePage >= totalPages} onClick={() => onPage(safePage + 1)} style={{ padding: '4px 8px', fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: '2px' }}>Next<ChevronRight size={13} /></button>
        <button type="button" className="btn-secondary" disabled={safePage >= totalPages} onClick={() => onPage(totalPages)} style={{ padding: '4px 10px', fontSize: '0.75rem' }}>Last</button>
      </div>
    </div>
  );
};

export default function LastMileInsightDashboard({ data = [], reportTitle = 'GSCSCL Last Mile Insight Command Center' }) {
  const [activeTab, setActiveTab] = useState('overview');
  const [search, setSearch] = useState('');
  const [districtFilter, setDistrictFilter] = useState('ALL');
  const [transporterFilter, setTransporterFilter] = useState('ALL');
  const [schemeFilter, setSchemeFilter] = useState('ALL');
  const [stageFilter, setStageFilter] = useState('ALL');

  const [aadhaarSearch, setAadhaarSearch] = useState('');
  const [aadhaarSort, setAadhaarSort] = useState({ key: 'total', dir: 'desc' });
  const [godownSearch, setGodownSearch] = useState('');
  const [godownSort, setGodownSort] = useState({ key: 'total', dir: 'desc' });

  const [actionMode, setActionMode] = useState('ALL');
  const [actionPage, setActionPage] = useState(1);

  const [auditMode, setAuditMode] = useState('VIOLATIONS_OR_WIDE');
  const [auditPage, setAuditPage] = useState(1);

  const [lrMode, setLrMode] = useState('ALL');
  const [lrPage, setLrPage] = useState(1);

  const [regPage, setRegPage] = useState(1);
  const [regPageSize, setRegPageSize] = useState(25);

  const [openMenuKey, setOpenMenuKey] = useState(null);
  const [selectedDc, setSelectedDc] = useState(null);
  const [maximizeKey, setMaximizeKey] = useState(null);

  useEffect(() => {
    const closeMenu = () => setOpenMenuKey(null);
    window.addEventListener('click', closeMenu);
    return () => window.removeEventListener('click', closeMenu);
  }, []);

  useEffect(() => {
    if (!selectedDc && !maximizeKey) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setSelectedDc(null);
        setMaximizeKey(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedDc, maximizeKey]);

  const filterOptions = useMemo(() => {
    const districts = Array.from(new Set(data.map(d => d.district).filter(Boolean))).sort();
    const transporters = Array.from(new Set(data.map(d => d.transporter).filter(Boolean))).sort();
    return { districts, transporters };
  }, [data]);

  const filteredDcs = useMemo(
    () => filterLastMileInsightDcs(data, { search, district: districtFilter, transporter: transporterFilter, scheme: schemeFilter, stage: stageFilter }),
    [data, search, districtFilter, transporterFilter, schemeFilter, stageFilter]
  );

  const filterNote = useMemo(() => {
    const parts = [];
    if (districtFilter !== 'ALL') parts.push(`District: ${districtFilter}`);
    if (transporterFilter !== 'ALL') parts.push(`Transporter: ${transporterFilter}`);
    if (schemeFilter !== 'ALL') parts.push(`Scheme: ${schemeFilter}`);
    if (stageFilter !== 'ALL') parts.push(`Stage: ${stageFilter}`);
    if (search.trim()) parts.push(`Search: "${search.trim()}"`);
    return parts.join(' | ');
  }, [districtFilter, transporterFilter, schemeFilter, stageFilter, search]);

  const districtAadhaar = useMemo(
    () => computeDistrictAadhaarRows(filteredDcs, aadhaarSearch, aadhaarSort),
    [filteredDcs, aadhaarSearch, aadhaarSort]
  );

  const godownEpod = useMemo(
    () => computeGodownEpodRows(filteredDcs, godownSearch, godownSort),
    [filteredDcs, godownSearch, godownSort]
  );

  const stageFunnel = useMemo(() => computeStageFunnel(filteredDcs), [filteredDcs]);
  const lrGroups = useMemo(() => computeLrGroups(filteredDcs), [filteredDcs]);
  const transporterRows = useMemo(() => computeTransporterRows(filteredDcs), [filteredDcs]);
  const schemeAndComm = useMemo(() => computeSchemeAndCommodityRows(filteredDcs), [filteredDcs]);
  const geoSummary = useMemo(() => computeGeofenceSummary(filteredDcs), [filteredDcs]);

  const kpis = useMemo(() => {
    const total = filteredDcs.length;
    const delivRows = filteredDcs.filter(d => d.stage === 'DELIVERED');
    const deliv = delivRows.length;
    const delivMt = delivRows.reduce((s, d) => s + (d.qtyMt || 0), 0);
    const totalMt = filteredDcs.reduce((s, d) => s + (d.qtyMt || 0), 0);
    const unassigned = filteredDcs.filter(d => d.stage === 'UNASSIGNED').length;
    const startPend = filteredDcs.filter(d => d.stage === 'START_PENDING').length;
    const validTransits = filteredDcs.map(d => d.transitMins).filter(x => x !== null && x !== undefined);
    const avgTransit = validTransits.length ? Math.round(validTransits.reduce((s, x) => s + x, 0) / validTransits.length) : 0;
    const validLags = filteredDcs.map(d => d.assignLagMins).filter(x => x !== null && x !== undefined);
    const avgLag = validLags.length ? Math.round(validLags.reduce((s, x) => s + x, 0) / validLags.length) : 0;
    return {
      total,
      districtsCount: new Set(filteredDcs.map(d => d.district)).size,
      deliv,
      delivPct: total ? ((deliv / total) * 100).toFixed(1) : '0.0',
      delivMt,
      totalMt,
      unassigned,
      startPend,
      avgTransit,
      avgLag,
      verifiedMembers: geoSummary.totalMem,
      avgMem: deliv ? (geoSummary.totalMem / deliv).toFixed(2) : '0.00'
    };
  }, [filteredDcs, geoSummary]);

  const actionSubsets = useMemo(() => ({
    ALL: filteredDcs.filter(d => d.flags && d.flags.length > 0),
    GEOFENCE: filteredDcs.filter(d => d.godownGeo === 'OUTSIDE' || d.fpsGeo === 'OUTSIDE'),
    UNASSIGNED: filteredDcs.filter(d => d.stage === 'UNASSIGNED'),
    START_PENDING: filteredDcs.filter(d => d.stage === 'START_PENDING'),
    AT_FPS: filteredDcs.filter(d => d.stage === 'AT_FPS_GEOFENCE'),
    CLOSURE: filteredDcs.filter(d => d.flow === 'Trip Closure' && !d.endTime),
    NO_LOGIN: filteredDcs.filter(d => d.vehicle && !d.loginOk)
  }), [filteredDcs]);

  const currentActionList = actionSubsets[actionMode] || actionSubsets.ALL;

  const auditSubsets = useMemo(() => {
    const deliv = filteredDcs.filter(d => d.stage === 'DELIVERED');
    return {
      VIOLATIONS_OR_WIDE: filteredDcs.filter(d => d.godownGeo === 'OUTSIDE' || d.fpsGeo === 'OUTSIDE' || d.wideRadius || (d.vehicle && !d.loginOk) || (d.stage === 'DELIVERED' && (d.verifiedMembers || 0) === 0)),
      FPS_OUTSIDE: filteredDcs.filter(d => d.fpsGeo === 'OUTSIDE' || d.godownGeo === 'OUTSIDE'),
      WIDE_RADIUS: filteredDcs.filter(d => d.wideRadius),
      NO_LOGIN: filteredDcs.filter(d => d.vehicle && !d.loginOk),
      VERIFIED_MEMBERS: deliv,
      ALL: filteredDcs
    };
  }, [filteredDcs]);

  const currentAuditList = auditSubsets[auditMode] || auditSubsets.VIOLATIONS_OR_WIDE;

  const filteredLrs = useMemo(() => {
    if (lrMode === 'MULTI') return lrGroups.list.filter(g => g.dcList.length > 1);
    if (lrMode === 'SINGLE') return lrGroups.list.filter(g => g.dcList.length === 1);
    if (lrMode === 'PENDING') return lrGroups.list.filter(g => g.pendCount > 0);
    return lrGroups.list;
  }, [lrGroups.list, lrMode]);

  const exportCtx = useMemo(() => ({
    aadhaarSearch,
    aadhaarSort,
    godownSearch,
    godownSort,
    actionRows: currentActionList,
    auditRows: currentAuditList
  }), [aadhaarSearch, aadhaarSort, godownSearch, godownSort, currentActionList, currentAuditList]);

  const resetAllFilters = () => {
    setSearch('');
    setDistrictFilter('ALL');
    setTransporterFilter('ALL');
    setSchemeFilter('ALL');
    setStageFilter('ALL');
    setRegPage(1);
    setLrPage(1);
    setActionPage(1);
    setAuditPage(1);
  };

  const pieData = useMemo(() => {
    const deliv = kpis.deliv;
    const pend = Math.max(0, kpis.total - deliv);
    return [
      { name: 'DELIVERED', value: deliv, color: '#189cba' },
      { name: 'PENDING', value: pend, color: '#424d78' }
    ];
  }, [kpis]);

  const renderModuleMenu = (modKey, allowMaximize = true) => {
    const isOpen = openMenuKey === modKey;
    return (
      <div style={{ position: 'relative', flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          onClick={() => setOpenMenuKey(isOpen ? null : modKey)}
          title="Export Excel / Download PDF / Maximize"
          style={{
            width: '30px',
            height: '30px',
            borderRadius: '9999px',
            border: '1px solid var(--border-color)',
            background: 'var(--bg-input)',
            color: 'var(--text-main)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer'
          }}
        >
          <MoreVertical size={15} />
        </button>
        {isOpen && (
          <div
            className="glass-panel"
            style={{
              position: 'absolute',
              right: 0,
              top: '34px',
              width: '215px',
              zIndex: 60,
              padding: '6px',
              boxShadow: 'var(--shadow-xl)',
              background: 'var(--bg-panel-solid)'
            }}
          >
            <button
              type="button"
              onClick={() => { setOpenMenuKey(null); exportLastMileInsightModuleExcel(modKey, filteredDcs, filterNote, exportCtx); }}
              style={{ width: '100%', textAlign: 'left', padding: '8px 10px', borderRadius: '7px', border: 'none', background: 'transparent', color: 'var(--text-main)', fontSize: '0.78rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}
            >
              <Download size={14} color="#15803d" />
              <span>Export Module Excel (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={() => { setOpenMenuKey(null); exportLastMileInsightModulePDF(modKey, filteredDcs, filterNote, exportCtx); }}
              style={{ width: '100%', textAlign: 'left', padding: '8px 10px', borderRadius: '7px', border: 'none', background: 'transparent', color: 'var(--text-main)', fontSize: '0.78rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}
            >
              <FileText size={14} color="#dc2626" />
              <span>Download Module PDF</span>
            </button>
            {allowMaximize && (
              <button
                type="button"
                onClick={() => { setOpenMenuKey(null); setMaximizeKey(modKey); }}
                style={{ width: '100%', textAlign: 'left', padding: '8px 10px', borderRadius: '7px', border: 'none', borderTop: '1px solid var(--border-color)', background: 'transparent', color: 'var(--text-main)', fontSize: '0.78rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', marginTop: '2px' }}
              >
                <Maximize2 size={14} color="#1d4ed8" />
                <span>Maximize Full View</span>
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  const toggleSort = (cur, setFn, key) => {
    setFn({ key, dir: cur.key === key && cur.dir === 'desc' ? 'asc' : 'desc' });
  };

  const sortArrow = (cur, key) => (cur.key === key ? (cur.dir === 'asc' ? ' ▲' : ' ▼') : ' ↕');

  const renderDataBarCell = (val, maxVal, color) => {
    const pct = Math.min(100, Math.round((val / Math.max(1, maxVal)) * 100));
    return (
      <div style={{ position: 'relative', borderRadius: '6px', padding: '4px 8px', textAlign: 'right', fontWeight: 600, overflow: 'hidden', background: 'var(--bg-input)', border: '1px solid var(--border-color)' }}>
        <div style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: `${pct}%`, background: color, opacity: 0.16 }} />
        <span style={{ position: 'relative', zIndex: 1 }}>{val.toLocaleString()}</span>
      </div>
    );
  };

  const renderAadhaarDistrictTable = (maxHeight = '380px') => (
    <div style={{ overflowX: 'auto', maxHeight, overflowY: 'auto' }}>
      <table className="report-table" style={{ width: '100%', fontSize: '0.78rem', borderCollapse: 'collapse' }}>
        <thead style={{ position: 'sticky', top: 0, zIndex: 2, background: 'var(--bg-input)' }}>
          <tr>
            <th style={{ cursor: 'pointer', textAlign: 'left', padding: '8px' }} onClick={() => toggleSort(aadhaarSort, setAadhaarSort, 'name')}>District{sortArrow(aadhaarSort, 'name')}</th>
            <th style={{ cursor: 'pointer', textAlign: 'right', padding: '8px' }} onClick={() => toggleSort(aadhaarSort, setAadhaarSort, 'total')}>Total DC Generated{sortArrow(aadhaarSort, 'total')}</th>
            <th style={{ cursor: 'pointer', textAlign: 'right', padding: '8px' }} onClick={() => toggleSort(aadhaarSort, setAadhaarSort, 'deliv')}>Total DC Delivered{sortArrow(aadhaarSort, 'deliv')}</th>
            <th style={{ cursor: 'pointer', textAlign: 'right', padding: '8px' }} onClick={() => toggleSort(aadhaarSort, setAadhaarSort, 'verifiedDcs')}>Total DC Verified{sortArrow(aadhaarSort, 'verifiedDcs')}</th>
            <th style={{ cursor: 'pointer', textAlign: 'right', padding: '8px' }} onClick={() => toggleSort(aadhaarSort, setAadhaarSort, 'mem')}>Total Verified Member{sortArrow(aadhaarSort, 'mem')}</th>
          </tr>
        </thead>
        <tbody>
          {districtAadhaar.rows.map(d => (
            <tr key={d.name}>
              <td style={{ padding: '6px 8px', fontWeight: 600 }}>{d.name}</td>
              <td style={{ padding: '5px 6px', minWidth: '120px' }}>{renderDataBarCell(d.total, districtAadhaar.maxes.total, '#64748b')}</td>
              <td style={{ padding: '5px 6px', minWidth: '120px' }}>{renderDataBarCell(d.deliv, districtAadhaar.maxes.deliv, '#15803d')}</td>
              <td style={{ padding: '5px 6px', minWidth: '120px' }}>{renderDataBarCell(d.verifiedDcs, districtAadhaar.maxes.verifiedDcs, '#1d4ed8')}</td>
              <td style={{ padding: '5px 6px', minWidth: '130px' }}>{renderDataBarCell(d.mem, districtAadhaar.maxes.mem, '#7c3aed')}</td>
            </tr>
          ))}
        </tbody>
        <tfoot style={{ position: 'sticky', bottom: 0, zIndex: 2, background: 'var(--bg-input)', fontWeight: 700, borderTop: '2px solid var(--border-color)' }}>
          <tr>
            <td style={{ padding: '8px' }}>Totals ({districtAadhaar.rows.length} Districts)</td>
            <td style={{ padding: '8px', textAlign: 'right' }}>{districtAadhaar.totals.total.toLocaleString()}</td>
            <td style={{ padding: '8px', textAlign: 'right' }}>{districtAadhaar.totals.deliv.toLocaleString()}</td>
            <td style={{ padding: '8px', textAlign: 'right' }}>{districtAadhaar.totals.verifiedDcs.toLocaleString()}</td>
            <td style={{ padding: '8px', textAlign: 'right', color: '#6d28d9' }}>{districtAadhaar.totals.mem.toLocaleString()}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );

  const renderGodownEpodTable = (maxHeight = '380px') => (
    <div style={{ overflowX: 'auto', maxHeight, overflowY: 'auto' }}>
      <table className="report-table" style={{ width: '100%', fontSize: '0.78rem', borderCollapse: 'collapse' }}>
        <thead style={{ position: 'sticky', top: 0, zIndex: 2, background: 'var(--bg-input)' }}>
          <tr>
            <th style={{ cursor: 'pointer', textAlign: 'left', padding: '8px' }} onClick={() => toggleSort(godownSort, setGodownSort, 'district')}>District{sortArrow(godownSort, 'district')}</th>
            <th style={{ cursor: 'pointer', textAlign: 'left', padding: '8px' }} onClick={() => toggleSort(godownSort, setGodownSort, 'godown')}>Godown{sortArrow(godownSort, 'godown')}</th>
            <th style={{ cursor: 'pointer', textAlign: 'right', padding: '8px' }} onClick={() => toggleSort(godownSort, setGodownSort, 'total')}>Total DC{sortArrow(godownSort, 'total')}</th>
            <th style={{ cursor: 'pointer', textAlign: 'right', padding: '8px' }} onClick={() => toggleSort(godownSort, setGodownSort, 'deliv')}>Delivered DC{sortArrow(godownSort, 'deliv')}</th>
            <th style={{ cursor: 'pointer', textAlign: 'right', padding: '8px' }} onClick={() => toggleSort(godownSort, setGodownSort, 'pend')}>Pending DC{sortArrow(godownSort, 'pend')}</th>
            <th style={{ cursor: 'pointer', textAlign: 'right', padding: '8px' }} onClick={() => toggleSort(godownSort, setGodownSort, 'pendPct')}>Pending DC (%){sortArrow(godownSort, 'pendPct')}</th>
          </tr>
        </thead>
        <tbody>
          {godownEpod.rows.map(g => (
            <tr key={`${g.district}||${g.godown}`}>
              <td style={{ padding: '7px 8px' }}>{g.district}</td>
              <td style={{ padding: '7px 8px', fontWeight: 600 }}>{g.godown}</td>
              <td style={{ padding: '7px 8px', textAlign: 'right', fontWeight: 700 }}>{g.total}</td>
              <td style={{ padding: '7px 8px', textAlign: 'right', fontWeight: 600, color: '#15803d' }}>{g.deliv}</td>
              <td style={{ padding: '7px 8px', textAlign: 'right', fontWeight: 600, color: '#b45309' }}>{g.pend}</td>
              <td style={{ padding: '7px 8px', textAlign: 'right' }}>
                <Pill tone={g.pendPct === 0 ? 'ok' : (g.pendPct <= 35 ? 'info' : (g.pendPct <= 60 ? 'warn' : 'err'))}>{g.pendPct}%</Pill>
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot style={{ position: 'sticky', bottom: 0, zIndex: 2, background: 'var(--bg-input)', fontWeight: 700, borderTop: '2px solid var(--border-color)' }}>
          <tr>
            <td colSpan={2} style={{ padding: '8px' }}>Totals ({godownEpod.rows.length} Godowns)</td>
            <td style={{ padding: '8px', textAlign: 'right' }}>{godownEpod.totals.total.toLocaleString()}</td>
            <td style={{ padding: '8px', textAlign: 'right', color: '#15803d' }}>{godownEpod.totals.deliv.toLocaleString()}</td>
            <td style={{ padding: '8px', textAlign: 'right', color: '#b45309' }}>{godownEpod.totals.pend.toLocaleString()}</td>
            <td style={{ padding: '8px', textAlign: 'right' }}>{godownEpod.totals.pendPct}%</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );

  const renderMaximizeBody = () => {
    if (maximizeKey === 'aadhaar_district') return renderAadhaarDistrictTable('none');
    if (maximizeKey === 'godown_epod') return renderGodownEpodTable('none');
    if (maximizeKey === 'lr_assignment') {
      return (
        <div style={{ overflowX: 'auto' }}>
          <table className="report-table" style={{ width: '100%', fontSize: '0.78rem' }}>
            <thead>
              <tr>
                <th>LR Number</th><th>District / Godown</th><th>Transporter / Vehicle</th><th style={{ textAlign: 'center' }}>DC Count</th><th>Assigned DCs</th><th style={{ textAlign: 'right' }}>Qty (MT)</th><th style={{ textAlign: 'center' }}>Deliv / Pend</th><th style={{ textAlign: 'right' }}>Members</th>
              </tr>
            </thead>
            <tbody>
              {filteredLrs.map(g => (
                <tr key={g.lrNumber}>
                  <td style={{ fontFamily: 'JetBrains Mono, monospace', fontWeight: 600 }}>{g.lrNumber}</td>
                  <td>{g.district} • {g.godown}</td>
                  <td>{g.transporter} • {g.vehicle}</td>
                  <td style={{ textAlign: 'center' }}><Pill tone={g.dcList.length > 1 ? 'info' : 'ok'}>{g.dcList.length} DCs</Pill></td>
                  <td style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '0.72rem' }}>{g.dcList.map(x => `#${x.refNo}`).join(', ')}</td>
                  <td style={{ textAlign: 'right', fontWeight: 700 }}>{g.totalMt.toFixed(2)}</td>
                  <td style={{ textAlign: 'center' }}>{g.delivCount} / {g.pendCount}</td>
                  <td style={{ textAlign: 'right', fontWeight: 700 }}>{g.verifiedMembers}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    if (maximizeKey === 'transporter_sla') {
      return (
        <div style={{ overflowX: 'auto' }}>
          <table className="report-table" style={{ width: '100%', fontSize: '0.78rem' }}>
            <thead><tr><th>Transporter</th><th style={{ textAlign: 'right' }}>DCs</th><th style={{ textAlign: 'right' }}>LRs / Veh</th><th style={{ textAlign: 'right' }}>Delivered %</th><th style={{ textAlign: 'right' }}>FPS Out / Login NO</th><th style={{ textAlign: 'right' }}>Avg Assign Lag</th><th style={{ textAlign: 'right' }}>Avg Transit</th><th style={{ textAlign: 'right' }}>Qty (MT)</th></tr></thead>
            <tbody>
              {transporterRows.map(t => (
                <tr key={t.name}>
                  <td style={{ fontWeight: 600 }}>{t.name}</td>
                  <td style={{ textAlign: 'right' }}>{t.dcs}</td>
                  <td style={{ textAlign: 'right' }}>{t.lrCount} / {t.vehCount}</td>
                  <td style={{ textAlign: 'right' }}>{t.deliv} ({t.delivPct}%)</td>
                  <td style={{ textAlign: 'right' }}>{t.fpsOut} / {t.noLogin}</td>
                  <td style={{ textAlign: 'right' }}>{t.avgLagMins ?? '—'}{t.avgLagMins !== null ? 'm' : ''}</td>
                  <td style={{ textAlign: 'right' }}>{t.avgTransitMins ?? '—'}{t.avgTransitMins !== null ? 'm' : ''}</td>
                  <td style={{ textAlign: 'right', fontWeight: 700 }}>{t.mt.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    if (maximizeKey === 'commodity_stock') {
      return (
        <div style={{ overflowX: 'auto' }}>
          <table className="report-table" style={{ width: '100%', fontSize: '0.78rem' }}>
            <thead><tr><th>Scheme</th><th>Commodity Name</th><th style={{ textAlign: 'right' }}>DC Allocations</th><th style={{ textAlign: 'right' }}>Total Bags</th><th style={{ textAlign: 'right' }}>Qty (MT)</th></tr></thead>
            <tbody>
              {schemeAndComm.commodities.map(c => (
                <tr key={`${c.scheme}||${c.name}`}>
                  <td><Pill tone={c.scheme === 'PDS' ? 'info' : (c.scheme === 'ICDS' ? 'ok' : 'warn')}>{c.scheme}</Pill></td>
                  <td style={{ fontWeight: 600 }}>{c.name}</td>
                  <td style={{ textAlign: 'right' }}>{c.dcCount.toLocaleString()}</td>
                  <td style={{ textAlign: 'right' }}>{c.bags.toLocaleString()}</td>
                  <td style={{ textAlign: 'right', fontWeight: 700 }}>{(c.kg / 1000).toFixed(3)} MT</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    // Generic DC table for pending_alerts, geofence_audit, master_register
    const rowsToShow = maximizeKey === 'pending_alerts' ? currentActionList : (maximizeKey === 'geofence_audit' ? currentAuditList : filteredDcs);
    return (
      <div style={{ overflowX: 'auto' }}>
        <table className="report-table" style={{ width: '100%', fontSize: '0.76rem' }}>
          <thead>
            <tr><th>DC No</th><th>District / Godown</th><th>FPS ID / Area</th><th>FPS Name</th><th>Transporter / Phone</th><th>Vehicle / LR</th><th style={{ textAlign: 'right' }}>Qty (MT)</th><th style={{ textAlign: 'center' }}>Members</th><th>Geofence</th><th>EPOD Status</th></tr>
          </thead>
          <tbody>
            {rowsToShow.slice(0, 500).map(d => (
              <tr key={d.refNo} style={{ cursor: 'pointer' }} onClick={() => setSelectedDc(d)}>
                <td style={{ fontFamily: 'JetBrains Mono, monospace', fontWeight: 700, color: '#1d4ed8' }}>#{d.refNo}</td>
                <td>{d.district} • {d.godown}</td>
                <td>{d.fpsId} / {d.areaId || '-'}</td>
                <td>{d.fpsName}</td>
                <td>{d.transporter || 'UNASSIGNED'} ({d.driverPhone || '-'})</td>
                <td style={{ fontFamily: 'JetBrains Mono, monospace' }}>{d.vehicle || 'UNASSIGNED'} / {d.lrNumber || '-'}</td>
                <td style={{ textAlign: 'right' }}>{(d.qtyMt || 0).toFixed(2)}</td>
                <td style={{ textAlign: 'center' }}>{d.verifiedMembers}</td>
                <td>GD: {d.godownGeo} | FPS: {d.fpsGeo}</td>
                <td>{d.epodStatus}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  const pagedAction = currentActionList.slice((actionPage - 1) * 25, actionPage * 25);
  const pagedAudit = currentAuditList.slice((auditPage - 1) * 25, auditPage * 25);
  const pagedLrs = filteredLrs.slice((lrPage - 1) * 25, lrPage * 25);
  const pagedReg = filteredDcs.slice((regPage - 1) * regPageSize, regPage * regPageSize);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '100%', maxWidth: '100%' }}>
      {/* Executive Brand Banner & Export Strip */}
      <div className="glass-panel" style={{ padding: '16px 20px', borderLeft: '4px solid #1d4ed8' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#1d4ed8', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Government of Gujarat • Food, Civil Supplies &amp; Consumer Affairs Dept. (GSCSCL)
            </div>
            <h2 style={{ fontSize: '1.2rem', fontWeight: 800, marginTop: '2px' }}>{reportTitle || 'GSCSCL Last Mile Insight Command Center'}</h2>
            <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>
              {data.length.toLocaleString()} DCs • {filterOptions.districts.length} Districts • {lrGroups.list.length} Active LRs • Use <strong>⋮ Menu</strong> on any module card for per-module Excel / PDF export
            </p>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            <button type="button" className="btn-secondary" onClick={() => exportLastMileInsightAllExcel(filteredDcs, reportTitle, filterNote, exportCtx)} style={{ fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Download size={14} color="#15803d" />
              <span>Export Full Excel (.xlsx)</span>
            </button>
            <button type="button" className="btn-primary" onClick={() => exportLastMileInsightFullPDF(filteredDcs, reportTitle, filterNote, exportCtx)} style={{ fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <FileText size={14} />
              <span>Download Full PDF</span>
            </button>
          </div>
        </div>
      </div>

      {/* Live Search & Filter Toolbar */}
      <div className="glass-panel" style={{ padding: '14px 16px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
          <span style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-dim)' }}>Live Filters &amp; Global Search</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              Showing <strong>{filteredDcs.length.toLocaleString()}</strong> of <strong>{data.length.toLocaleString()}</strong> DCs
            </span>
            {(search || districtFilter !== 'ALL' || transporterFilter !== 'ALL' || schemeFilter !== 'ALL' || stageFilter !== 'ALL') && (
              <button type="button" className="btn-secondary" onClick={resetAllFilters} style={{ padding: '4px 10px', fontSize: '0.75rem', color: '#dc2626', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <RotateCcw size={12} />Reset
              </button>
            )}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '10px' }}>
          <div style={{ position: 'relative' }}>
            <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)' }} />
            <input
              type="text"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setRegPage(1); setLrPage(1); setActionPage(1); setAuditPage(1); }}
              placeholder="Search DC, LR, Vehicle, FPS, Phone..."
              style={{ width: '100%', padding: '7px 10px 7px 30px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-main)', fontSize: '0.8rem' }}
            />
          </div>

          <select value={districtFilter} onChange={(e) => { setDistrictFilter(e.target.value); setRegPage(1); setLrPage(1); setActionPage(1); setAuditPage(1); }} style={{ width: '100%', padding: '7px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-main)', fontSize: '0.8rem' }}>
            <option value="ALL">All Districts ({filterOptions.districts.length})</option>
            {filterOptions.districts.map(d => <option key={d} value={d}>{d}</option>)}
          </select>

          <select value={transporterFilter} onChange={(e) => { setTransporterFilter(e.target.value); setRegPage(1); setLrPage(1); setActionPage(1); setAuditPage(1); }} style={{ width: '100%', padding: '7px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-main)', fontSize: '0.8rem' }}>
            <option value="ALL">All Transporters ({filterOptions.transporters.length})</option>
            {filterOptions.transporters.map(t => <option key={t} value={t}>{t}</option>)}
          </select>

          <select value={schemeFilter} onChange={(e) => { setSchemeFilter(e.target.value); setRegPage(1); setLrPage(1); setActionPage(1); setAuditPage(1); }} style={{ width: '100%', padding: '7px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-main)', fontSize: '0.8rem' }}>
            <option value="ALL">All Schemes (PDS/ICDS/MDM)</option>
            <option value="PDS">PDS (NFSA Wheat/Rice/Dal)</option>
            <option value="ICDS">ICDS (Chana/Dal/Oil)</option>
            <option value="MDM">PM Poshan (MDM)</option>
          </select>

          <select value={stageFilter} onChange={(e) => { setStageFilter(e.target.value); setRegPage(1); setLrPage(1); setActionPage(1); setAuditPage(1); }} style={{ width: '100%', padding: '7px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-main)', fontSize: '0.8rem' }}>
            <option value="ALL">All Delivery &amp; Geofence Stages</option>
            <option value="DELIVERED">Delivered (EPOD Done)</option>
            <option value="IN_TRANSIT">In-Transit / On Road</option>
            <option value="AT_FPS_GEOFENCE">At FPS Geofence (del3/5/6)</option>
            <option value="START_PENDING">Trip Start Pending (at Godown)</option>
            <option value="UNASSIGNED">Vehicle Unassigned (No LR)</option>
            <option value="TRIP_CLOSURE">Trip Closure Pending</option>
            <option value="GEOFENCE_VIOLATION">Outside Godown / FPS Radius</option>
            <option value="ALERTS">All Flagged Alerts Only</option>
          </select>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '4px', borderBottom: '1px solid var(--border-color)' }}>
        {TABS.map(t => {
          const isAct = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              style={{
                padding: '8px 14px',
                borderRadius: '10px 10px 0 0',
                fontSize: '0.78rem',
                fontWeight: 700,
                whiteSpace: 'nowrap',
                cursor: 'pointer',
                border: '1px solid var(--border-color)',
                borderBottom: 'none',
                background: isAct ? '#1d4ed8' : 'var(--bg-input)',
                color: isAct ? '#ffffff' : 'var(--text-muted)'
              }}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Top 6 KPI Strip */}
      <div className="dashboard-grid" style={{ marginBottom: 0 }}>
        <div className="glass-panel" style={{ padding: '16px', borderLeft: '4px solid #1d4ed8', cursor: 'pointer' }} onClick={() => setActiveTab('register')}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase' }}>
            <span>Total Challans (DCs)</span><Layers size={15} color="#1d4ed8" />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, fontFamily: 'Outfit, sans-serif', marginTop: '4px' }}>{kpis.total.toLocaleString()}</div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px' }}>{kpis.districtsCount} Districts • {lrGroups.list.length} Active LRs</div>
        </div>

        <div className="glass-panel" style={{ padding: '16px', borderLeft: '4px solid #15803d', cursor: 'pointer' }} onClick={() => setActiveTab('overview')}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase' }}>
            <span>EPOD Delivered</span><ShieldCheck size={15} color="#15803d" />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, fontFamily: 'Outfit, sans-serif', color: '#15803d', marginTop: '4px' }}>{kpis.deliv.toLocaleString()} ({kpis.delivPct}%)</div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px' }}>{kpis.delivMt.toFixed(1)} MT Verified</div>
        </div>

        <div className="glass-panel" style={{ padding: '16px', borderLeft: '4px solid #7c3aed', cursor: 'pointer' }} onClick={() => setActiveTab('audit')}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase' }}>
            <span>Verified Members</span><Users size={15} color="#7c3aed" />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, fontFamily: 'Outfit, sans-serif', color: '#6d28d9', marginTop: '4px' }}>{kpis.verifiedMembers.toLocaleString()}</div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px' }}>Across {kpis.deliv.toLocaleString()} EPODs (Avg {kpis.avgMem}/DC)</div>
        </div>

        <div className="glass-panel" style={{ padding: '16px', borderLeft: `4px solid ${(geoSummary.gdOut + geoSummary.fpsOut) > 0 ? '#dc2626' : '#15803d'}`, cursor: 'pointer' }} onClick={() => setActiveTab('audit')}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase' }}>
            <span>Geofence Radius Health</span><MapPin size={15} color="#dc2626" />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, fontFamily: 'Outfit, sans-serif', color: (geoSummary.gdOut + geoSummary.fpsOut) > 0 ? '#dc2626' : '#15803d', marginTop: '4px' }}>{geoSummary.gdOut + geoSummary.fpsOut} Outside</div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px' }}>Godown OK: {geoSummary.gdPass} • FPS OK: {geoSummary.fpsPass} ({geoSummary.fpsOut} Out)</div>
        </div>

        <div className="glass-panel" style={{ padding: '16px', borderLeft: '4px solid #d97706', cursor: 'pointer' }} onClick={() => setActiveTab('action')}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase' }}>
            <span>Unassigned / Start Pend.</span><AlertTriangle size={15} color="#d97706" />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, fontFamily: 'Outfit, sans-serif', color: '#b45309', marginTop: '4px' }}>{kpis.unassigned} / {kpis.startPend}</div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px' }}>{kpis.unassigned} No Vehicle • {kpis.startPend} Godown Start Pend.</div>
        </div>

        <div className="glass-panel" style={{ padding: '16px', borderLeft: '4px solid #0d9488', cursor: 'pointer' }} onClick={() => setActiveTab('schemes')}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase' }}>
            <span>Ration Dispatched</span><Package size={15} color="#0d9488" />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, fontFamily: 'Outfit, sans-serif', marginTop: '4px' }}>{kpis.totalMt.toFixed(1)} MT</div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px' }}>Avg Transit: {kpis.avgTransit} mins</div>
        </div>
      </div>

      {/* TAB 1: EPOD OVERVIEW */}
      {activeTab === 'overview' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
            {/* Pie Chart Card */}
            <div className="glass-panel" style={{ padding: '18px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                <div>
                  <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>Last Mile DC &amp; EPOD (%)</h3>
                  <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Delivered vs Pending share ({kpis.total.toLocaleString()} DCs)</p>
                </div>
                {renderModuleMenu('pie', false)}
              </div>
              <div style={{ width: '100%', height: '250px', marginTop: '6px' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart margin={{ top: 8, right: 16, bottom: 8, left: 16 }}>
                    <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="56%" outerRadius={64} label={({ percent }) => `${(percent * 100).toFixed(1)}%`}>
                      {pieData.map(entry => <Cell key={entry.name} fill={entry.color} />)}
                    </Pie>
                    <Tooltip formatter={(val, name) => [`${Number(val).toLocaleString()} DCs`, name]} />
                    <Legend verticalAlign="top" height={32} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Delivery Stage Summary Funnel */}
            <div className="glass-panel" style={{ padding: '18px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', marginBottom: '10px' }}>
                <div>
                  <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>Delivery Stage Summary</h3>
                  <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Stage-by-stage progression across {kpis.total.toLocaleString()} DCs</p>
                </div>
                {renderModuleMenu('funnel', false)}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                {stageFunnel.map(f => (
                  <div key={f.key} style={{ padding: '10px 12px', borderRadius: '10px', background: 'var(--bg-input)', border: '1px solid var(--border-color)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', fontSize: '0.76rem', fontWeight: 600 }}>
                      <span>{f.label}</span>
                      <strong style={{ whiteSpace: 'nowrap' }}>{f.val} ({f.pct}%)</strong>
                    </div>
                    <div style={{ width: '100%', height: '7px', borderRadius: '4px', background: 'var(--border-color)', overflow: 'hidden', marginTop: '6px' }}>
                      <div style={{ height: '100%', width: `${f.pct}%`, background: f.color }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Aadhaar Verified EPOD (District-wise) */}
          <div className="glass-panel" style={{ padding: '18px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>Aadhaar Verified EPOD</h3>
                <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>District-wise Total DC Generated, Delivered, Verified &amp; Verified Member counts</p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input
                  type="text"
                  value={aadhaarSearch}
                  onChange={(e) => setAadhaarSearch(e.target.value)}
                  placeholder={`Search ${districtAadhaar.allCount} districts...`}
                  style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-main)', fontSize: '0.78rem', width: '180px' }}
                />
                {renderModuleMenu('aadhaar_district', true)}
              </div>
            </div>
            {renderAadhaarDistrictTable('380px')}
          </div>

          {/* Last Mile EPOD % (Godown-wise) */}
          <div className="glass-panel" style={{ padding: '18px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>Last Mile EPOD % (District &amp; Godown-wise)</h3>
                <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Godown-by-godown Total DC, Delivered DC, Pending DC &amp; Pending %</p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input
                  type="text"
                  value={godownSearch}
                  onChange={(e) => setGodownSearch(e.target.value)}
                  placeholder={`Search ${godownEpod.allCount} records...`}
                  style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-main)', fontSize: '0.78rem', width: '180px' }}
                />
                {renderModuleMenu('godown_epod', true)}
              </div>
            </div>
            {renderGodownEpodTable('380px')}
          </div>
        </div>
      )}

      {/* TAB 2: PENDING & DELAY ALERTS */}
      {activeTab === 'action' && (
        <div className="glass-panel" style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
            <div>
              <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>Pending &amp; Delay Alerts (Officer Action List)</h3>
              <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Includes FPS &amp; Driver contact numbers for direct field follow-up</p>
            </div>
            {renderModuleMenu('pending_alerts', true)}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {[
              { k: 'ALL', l: `All Flagged (${actionSubsets.ALL.length})` },
              { k: 'GEOFENCE', l: `Outside Radius (${actionSubsets.GEOFENCE.length})` },
              { k: 'UNASSIGNED', l: `No Vehicle/LR (${actionSubsets.UNASSIGNED.length})` },
              { k: 'START_PENDING', l: `Start Trip Pend. (${actionSubsets.START_PENDING.length})` },
              { k: 'AT_FPS', l: `At FPS Geofence (${actionSubsets.AT_FPS.length})` },
              { k: 'CLOSURE', l: `Trip Closure Pend. (${actionSubsets.CLOSURE.length})` },
              { k: 'NO_LOGIN', l: `Driver Login NO (${actionSubsets.NO_LOGIN.length})` }
            ].map(p => (
              <button
                key={p.k}
                type="button"
                onClick={() => { setActionMode(p.k); setActionPage(1); }}
                style={{
                  padding: '5px 12px',
                  borderRadius: '9999px',
                  fontSize: '0.73rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  border: '1px solid var(--border-color)',
                  background: actionMode === p.k ? '#1d4ed8' : 'var(--bg-input)',
                  color: actionMode === p.k ? '#ffffff' : 'var(--text-main)'
                }}
              >
                {p.l}
              </button>
            ))}
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table className="report-table" style={{ width: '100%', fontSize: '0.78rem' }}>
              <thead>
                <tr><th>DC No.</th><th>District / Godown</th><th>FPS Shop &amp; Phone</th><th>Transporter / Driver Ph. / LR</th><th style={{ textAlign: 'right' }}>Qty (MT)</th><th>Action Flags</th></tr>
              </thead>
              <tbody>
                {pagedAction.length === 0 ? (
                  <tr><td colSpan={6} style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>No pending or delay alerts for current filters.</td></tr>
                ) : pagedAction.map(d => (
                  <tr key={d.refNo} style={{ cursor: 'pointer' }} onClick={() => setSelectedDc(d)}>
                    <td style={{ fontFamily: 'JetBrains Mono, monospace', fontWeight: 700, color: '#1d4ed8' }}>#{d.refNo}</td>
                    <td><div style={{ fontWeight: 600 }}>{d.district}</div><div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{d.godown}</div></td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{d.fpsName}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>FPS {d.fpsId}{d.fpsPhone ? ` • Ph: ${d.fpsPhone}` : ''}</div>
                    </td>
                    <td>
                      <div>{d.transporter || 'UNASSIGNED'} {d.driverPhone ? <span style={{ color: '#1d4ed8', fontFamily: 'JetBrains Mono, monospace' }}>({d.driverPhone})</span> : ''}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontFamily: 'JetBrains Mono, monospace' }}>{d.vehicle || 'NO VEHICLE'}{d.lrNumber ? ` • ${d.lrNumber}` : ''}</div>
                    </td>
                    <td style={{ textAlign: 'right', fontWeight: 600 }}>{(d.qtyMt || 0).toFixed(2)}</td>
                    <td>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                        {(d.flags || []).map(f => <Pill key={f} tone={f.includes('Outside') || f.includes('No Vehicle') ? 'err' : 'warn'}>{f}</Pill>)}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PagerBar page={actionPage} totalItems={currentActionList.length} pageSize={25} onPage={setActionPage} />
        </div>
      )}

      {/* TAB 3: GEOFENCE & AADHAAR AUDIT */}
      {activeTab === 'audit' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '16px' }}>
            <div className="glass-panel" style={{ padding: '16px', borderLeft: '4px solid #0d9488' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px' }}>
                <div>
                  <h3 style={{ fontSize: '0.96rem', fontWeight: 700 }}>1. Godown Start Trip Geofence</h3>
                  <p style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Rule: <strong>Godown Aerial Distance ≤ System Godown Radius</strong></p>
                </div>
                <Pill tone={geoSummary.gdOut > 0 ? 'err' : 'ok'}>{geoSummary.gdOut} Outside</Pill>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', textAlign: 'center', fontSize: '0.74rem' }}>
                <div style={{ padding: '10px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#15803d' }}>{geoSummary.gdPass}</div>
                  <div style={{ color: 'var(--text-muted)' }}>Inside Radius</div>
                </div>
                <div style={{ padding: '10px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#dc2626' }}>{geoSummary.gdOut}</div>
                  <div style={{ color: 'var(--text-muted)' }}>Outside Radius</div>
                </div>
                <div style={{ padding: '10px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#d97706' }}>{geoSummary.gdPend}</div>
                  <div style={{ color: 'var(--text-muted)' }}>Start Pending</div>
                </div>
              </div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '8px' }}>Wide Godown Radius (&gt;0.5 km): <strong>{geoSummary.wideGd} DCs</strong></div>
            </div>

            <div className="glass-panel" style={{ padding: '16px', borderLeft: '4px solid #1d4ed8' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px' }}>
                <div>
                  <h3 style={{ fontSize: '0.96rem', fontWeight: 700 }}>2. FPS EPOD Delivery Geofence</h3>
                  <p style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Rule: <strong>Destination Aerial Distance ≤ System FPS Radius</strong></p>
                </div>
                <Pill tone={geoSummary.fpsOut > 0 ? 'err' : 'ok'}>{geoSummary.fpsOut} Outside</Pill>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', textAlign: 'center', fontSize: '0.74rem' }}>
                <div style={{ padding: '10px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#15803d' }}>{geoSummary.fpsPass}</div>
                  <div style={{ color: 'var(--text-muted)' }}>Inside FPS Rad</div>
                </div>
                <div style={{ padding: '10px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#dc2626' }}>{geoSummary.fpsOut}</div>
                  <div style={{ color: 'var(--text-muted)' }}>Outside Radius</div>
                </div>
                <div style={{ padding: '10px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-muted)' }}>{geoSummary.fpsPend}</div>
                  <div style={{ color: 'var(--text-muted)' }}>Not Near FPS</div>
                </div>
              </div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '8px' }}>Oversized System FPS Radius (&gt;0.5 km): <strong style={{ color: '#b45309' }}>{geoSummary.wideFps} DCs</strong></div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
            <div className="glass-panel" style={{ padding: '14px' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-dim)' }}>Verified Members (EPOD)</div>
              <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#6d28d9' }}>{geoSummary.totalMem.toLocaleString()}</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>2 Mem: {geoSummary.mem2} • 3+: {geoSummary.mem3Plus} • 0: {geoSummary.mem0Deliv}</div>
            </div>
            <div className="glass-panel" style={{ padding: '14px' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-dim)' }}>IMEI Verification</div>
              <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#15803d' }}>{geoSummary.imeiMatch.toLocaleString()}</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Start / End IMEI Matched</div>
            </div>
            <div className="glass-panel" style={{ padding: '14px' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-dim)' }}>Driver Login NO</div>
              <div style={{ fontSize: '1.45rem', fontWeight: 800, color: geoSummary.loginNo > 0 ? '#dc2626' : '#15803d' }}>{geoSummary.loginNo}</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Assigned Trucks Not Logged In</div>
            </div>
            <div className="glass-panel" style={{ padding: '14px' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-dim)' }}>3-Proof EPOD (Img + Sig)</div>
              <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#1d4ed8' }}>{geoSummary.fullProof3} / {geoSummary.totalDeliv}</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Start Img + EPOD Img + Sign</div>
            </div>
          </div>

          <div className="glass-panel" style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>Geofence Radius &amp; Verified Members Audit Log</h3>
                <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Actual aerial distance vs system-configured Godown &amp; FPS radii</p>
              </div>
              {renderModuleMenu('geofence_audit', true)}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {[
                { k: 'VIOLATIONS_OR_WIDE', l: `Audit Flags (${auditSubsets.VIOLATIONS_OR_WIDE.length})` },
                { k: 'FPS_OUTSIDE', l: `Outside Radius (${auditSubsets.FPS_OUTSIDE.length})` },
                { k: 'WIDE_RADIUS', l: `Wide Radius >0.5km (${auditSubsets.WIDE_RADIUS.length})` },
                { k: 'NO_LOGIN', l: `Driver Login NO (${auditSubsets.NO_LOGIN.length})` },
                { k: 'VERIFIED_MEMBERS', l: `Verified Members (${auditSubsets.VERIFIED_MEMBERS.length})` }
              ].map(p => (
                <button key={p.k} type="button" onClick={() => { setAuditMode(p.k); setAuditPage(1); }} style={{ padding: '5px 12px', borderRadius: '9999px', fontSize: '0.73rem', fontWeight: 700, cursor: 'pointer', border: '1px solid var(--border-color)', background: auditMode === p.k ? '#1d4ed8' : 'var(--bg-input)', color: auditMode === p.k ? '#ffffff' : 'var(--text-main)' }}>{p.l}</button>
              ))}
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table className="report-table" style={{ width: '100%', fontSize: '0.78rem' }}>
                <thead>
                  <tr><th>DC No.</th><th>District / FPS</th><th>Godown Start (Dist / Rad)</th><th>FPS Delivery (Dist / Rad)</th><th style={{ textAlign: 'center' }}>Verified Members</th><th>Login / IMEI</th></tr>
                </thead>
                <tbody>
                  {pagedAudit.map(d => (
                    <tr key={d.refNo} style={{ cursor: 'pointer' }} onClick={() => setSelectedDc(d)}>
                      <td style={{ fontFamily: 'JetBrains Mono, monospace', fontWeight: 700, color: '#1d4ed8' }}>#{d.refNo}</td>
                      <td><div style={{ fontWeight: 600 }}>{d.district}</div><div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{d.fpsName}</div></td>
                      <td>{d.godownKm !== null ? <Pill tone={d.godownGeo === 'PASS' ? 'ok' : 'err'}>{d.godownKm} / {d.godownRadiusKm} km ({d.godownGeo})</Pill> : <Pill tone="warn">Start Pending</Pill>}</td>
                      <td>{d.destKm !== null ? <Pill tone={d.fpsGeo === 'PASS' ? (d.fpsRadiusKm > 0.5 ? 'warn' : 'ok') : 'err'}>{d.destKm} / {d.fpsRadiusKm} km ({d.fpsGeo})</Pill> : <span style={{ color: 'var(--text-muted)' }}>Pending (Rad {d.fpsRadiusKm ?? '-'} km)</span>}</td>
                      <td style={{ textAlign: 'center' }}><Pill tone={d.verifiedMembers > 0 ? 'purple' : 'warn'}>{d.verifiedMembers} Members</Pill></td>
                      <td>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                          <Pill tone={d.loginOk ? 'ok' : 'err'}>Login: {d.loginOk ? 'Yes' : 'NO'}</Pill>
                          <Pill tone={d.imeiOk ? 'info' : 'warn'}>{d.imeiOk ? 'IMEI OK' : 'No IMEI'}</Pill>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PagerBar page={auditPage} totalItems={currentAuditList.length} pageSize={25} onPage={setAuditPage} />
          </div>
        </div>
      )}

      {/* TAB 4: LR-WISE DC & TRANSPORTER */}
      {activeTab === 'lr_fleet' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '12px' }}>
            <div className="glass-panel" style={{ padding: '14px', borderLeft: '4px solid #1d4ed8' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-dim)' }}>Active LR Numbers</div>
              <div style={{ fontSize: '1.45rem', fontWeight: 800 }}>{lrGroups.list.length.toLocaleString()}</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Covering {lrGroups.list.reduce((s, g) => s + g.dcList.length, 0).toLocaleString()} Assigned DCs</div>
            </div>
            <div className="glass-panel" style={{ padding: '14px', borderLeft: '4px solid #0d9488' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-dim)' }}>Clubbed LRs (2+ DCs)</div>
              <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#0d9488' }}>{lrGroups.list.filter(g => g.dcList.length > 1).length.toLocaleString()}</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Single-DC LRs: {lrGroups.list.filter(g => g.dcList.length === 1).length.toLocaleString()}</div>
            </div>
            <div className="glass-panel" style={{ padding: '14px', borderLeft: '4px solid #dc2626' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-dim)' }}>DCs Without LR</div>
              <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#dc2626' }}>{(lrGroups.noLrUnassigned + lrGroups.noLrStartPend).toLocaleString()}</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{lrGroups.noLrUnassigned} No Vehicle • {lrGroups.noLrStartPend} Start Pend.</div>
            </div>
            <div className="glass-panel" style={{ padding: '14px', borderLeft: '4px solid #7c3aed' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-dim)' }}>Avg Assignment Lag</div>
              <div style={{ fontSize: '1.45rem', fontWeight: 800 }}>{kpis.avgLag} mins</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>DC Creation → Vehicle Assign ({transporterRows.length} Transporters)</div>
            </div>
          </div>

          <div className="glass-panel" style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>Last Mile DC Assignment Against LR Number</h3>
                <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Tap any #DC chip inside an LR row to inspect details</p>
              </div>
              {renderModuleMenu('lr_assignment', true)}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {[
                { k: 'ALL', l: `All LRs (${lrGroups.list.length})` },
                { k: 'MULTI', l: `Clubbed 2+ DCs (${lrGroups.list.filter(g => g.dcList.length > 1).length})` },
                { k: 'SINGLE', l: `Single DC (${lrGroups.list.filter(g => g.dcList.length === 1).length})` },
                { k: 'PENDING', l: `With Pending DCs (${lrGroups.list.filter(g => g.pendCount > 0).length})` }
              ].map(p => (
                <button key={p.k} type="button" onClick={() => { setLrMode(p.k); setLrPage(1); }} style={{ padding: '5px 12px', borderRadius: '9999px', fontSize: '0.73rem', fontWeight: 700, cursor: 'pointer', border: '1px solid var(--border-color)', background: lrMode === p.k ? '#1d4ed8' : 'var(--bg-input)', color: lrMode === p.k ? '#ffffff' : 'var(--text-main)' }}>{p.l}</button>
              ))}
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table className="report-table" style={{ width: '100%', fontSize: '0.78rem' }}>
                <thead>
                  <tr><th>LR Number</th><th>District / Godown</th><th>Transporter / Vehicle</th><th style={{ textAlign: 'center' }}>DC Count</th><th>Assigned DCs</th><th style={{ textAlign: 'right' }}>Qty (MT)</th><th style={{ textAlign: 'center' }}>EPOD (Deliv/Pend)</th><th style={{ textAlign: 'right' }}>Members</th></tr>
                </thead>
                <tbody>
                  {pagedLrs.map(g => (
                    <tr key={g.lrNumber}>
                      <td style={{ fontFamily: 'JetBrains Mono, monospace', fontWeight: 600, color: '#1d4ed8', whiteSpace: 'nowrap' }}>{g.lrNumber}</td>
                      <td><div style={{ fontWeight: 600 }}>{g.district}</div><div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{g.godown}</div></td>
                      <td><div>{g.transporter}</div><div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '0.72rem', color: 'var(--text-muted)' }}>{g.vehicle}{g.driverPhone ? ` • ${g.driverPhone}` : ''}</div></td>
                      <td style={{ textAlign: 'center' }}><Pill tone={g.dcList.length > 1 ? 'info' : 'ok'}>{g.dcList.length} DCs</Pill></td>
                      <td>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', maxWidth: '280px' }}>
                          {g.dcList.map(dc => (
                            <button key={dc.refNo} type="button" onClick={() => setSelectedDc(dc)} style={{ padding: '2px 6px', borderRadius: '5px', fontSize: '0.68rem', fontFamily: 'JetBrains Mono, monospace', fontWeight: 700, cursor: 'pointer', background: 'var(--bg-input)', border: `1px solid ${dc.stage === 'DELIVERED' ? '#15803d' : (dc.fpsGeo === 'OUTSIDE' ? '#dc2626' : '#d97706')}`, color: dc.stage === 'DELIVERED' ? '#15803d' : (dc.fpsGeo === 'OUTSIDE' ? '#dc2626' : '#b45309') }}>#{dc.refNo}</button>
                          ))}
                        </div>
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 700 }}>{g.totalMt.toFixed(2)}</td>
                      <td style={{ textAlign: 'center' }}><Pill tone="ok">{g.delivCount}</Pill> / <Pill tone={g.pendCount > 0 ? 'warn' : 'ok'}>{g.pendCount}</Pill></td>
                      <td style={{ textAlign: 'right', fontWeight: 700, color: '#6d28d9' }}>{g.verifiedMembers}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PagerBar page={lrPage} totalItems={filteredLrs.length} pageSize={25} onPage={setLrPage} />
          </div>

          <div className="glass-panel" style={{ padding: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>Transporter Performance &amp; Turnaround SLA ({transporterRows.length})</h3>
                <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Delivery %, Avg Assign Lag, Avg Transit Time, &amp; Geofence/Login compliance</p>
              </div>
              {renderModuleMenu('transporter_sla', true)}
            </div>
            <div style={{ overflowX: 'auto', maxHeight: '360px', overflowY: 'auto' }}>
              <table className="report-table" style={{ width: '100%', fontSize: '0.78rem' }}>
                <thead style={{ position: 'sticky', top: 0, background: 'var(--bg-input)' }}>
                  <tr><th>Transporter</th><th style={{ textAlign: 'right' }}>DCs</th><th style={{ textAlign: 'right' }}>LRs / Veh</th><th style={{ textAlign: 'right' }}>Delivered %</th><th style={{ textAlign: 'right' }}>FPS Out / Login NO</th><th style={{ textAlign: 'right' }}>Assign Lag</th><th style={{ textAlign: 'right' }}>Avg Transit</th><th style={{ textAlign: 'right' }}>Qty (MT)</th></tr>
                </thead>
                <tbody>
                  {transporterRows.map(t => (
                    <tr key={t.name}>
                      <td style={{ fontWeight: 600 }}>{t.name}</td>
                      <td style={{ textAlign: 'right', fontWeight: 700 }}>{t.dcs}</td>
                      <td style={{ textAlign: 'right' }}>{t.lrCount} / {t.vehCount}</td>
                      <td style={{ textAlign: 'right' }}><Pill tone={t.delivPct >= 80 ? 'ok' : (t.delivPct >= 50 ? 'warn' : 'err')}>{t.deliv} ({t.delivPct}%)</Pill></td>
                      <td style={{ textAlign: 'right' }}>{(t.fpsOut + t.noLogin) > 0 ? <Pill tone="err">{t.fpsOut} / {t.noLogin}</Pill> : <Pill tone="ok">0 / 0</Pill>}</td>
                      <td style={{ textAlign: 'right', color: 'var(--text-muted)' }}>{t.avgLagMins !== null ? `${t.avgLagMins}m` : '—'}</td>
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>{t.avgTransitMins !== null ? `${t.avgTransitMins}m` : '—'}</td>
                      <td style={{ textAlign: 'right', fontWeight: 700 }}>{t.mt.toFixed(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: SCHEME & COMMODITY STOCK */}
      {activeTab === 'schemes' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px' }}>
            {[
              { key: 'PDS', title: 'PDS (NFSA Wheat, Fortified Rice, Sugar, Dal, Chana, Salt)', accent: '#1d4ed8' },
              { key: 'ICDS', title: 'ICDS (Anganwadi Chana, Tuver Dal, GNO, Fortified Rice)', accent: '#0d9488' },
              { key: 'MDM', title: 'PM Poshan / MDM (School Dal, Rice, Wheat, Oil, Salt)', accent: '#d97706' }
            ].map(c => {
              const st = schemeAndComm.schemeStats[c.key];
              const pct = st.dcs ? ((st.deliv / st.dcs) * 100).toFixed(1) : '0.0';
              return (
                <div key={c.key} className="glass-panel" style={{ padding: '16px', borderTop: `4px solid ${c.accent}` }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase' }}>{c.key} Scheme</div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 600, marginTop: '4px' }}>{c.title}</div>
                  <div style={{ fontSize: '1.65rem', fontWeight: 800, marginTop: '8px' }}>{st.mt.toFixed(2)} MT</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px' }}>{st.dcs.toLocaleString()} DCs • {st.deliv.toLocaleString()} Delivered ({pct}%)</div>
                </div>
              );
            })}
          </div>

          <div className="glass-panel" style={{ padding: '18px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>Commodity-wise Ration Dispatch Stock ({schemeAndComm.commodities.length} Commodities)</h3>
                <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Total Bags/Units &amp; Metric Ton (MT) • Multi-scheme consolidated DCs: <strong>{schemeAndComm.multiCount.toLocaleString()}</strong></p>
              </div>
              {renderModuleMenu('commodity_stock', true)}
            </div>
            <div style={{ overflowX: 'auto', maxHeight: '420px', overflowY: 'auto' }}>
              <table className="report-table" style={{ width: '100%', fontSize: '0.78rem' }}>
                <thead style={{ position: 'sticky', top: 0, background: 'var(--bg-input)' }}>
                  <tr><th>Scheme</th><th>Commodity Name</th><th style={{ textAlign: 'right' }}>DC Allocations</th><th style={{ textAlign: 'right' }}>Total Bags / Units</th><th style={{ textAlign: 'right' }}>Total Qty (MT)</th></tr>
                </thead>
                <tbody>
                  {schemeAndComm.commodities.map(c => (
                    <tr key={`${c.scheme}||${c.name}`}>
                      <td><Pill tone={c.scheme === 'PDS' ? 'info' : (c.scheme === 'ICDS' ? 'ok' : 'warn')}>{c.scheme}</Pill></td>
                      <td style={{ fontWeight: 600 }}>{c.name}</td>
                      <td style={{ textAlign: 'right' }}>{c.dcCount.toLocaleString()}</td>
                      <td style={{ textAlign: 'right', fontFamily: 'JetBrains Mono, monospace' }}>{c.bags.toLocaleString()}</td>
                      <td style={{ textAlign: 'right', fontWeight: 700 }}>{(c.kg / 1000).toFixed(3)} MT</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot style={{ position: 'sticky', bottom: 0, background: 'var(--bg-input)', fontWeight: 700, borderTop: '2px solid var(--border-color)' }}>
                  <tr>
                    <td colSpan={2} style={{ padding: '8px' }}>Totals ({schemeAndComm.commodities.length} Commodities)</td>
                    <td style={{ textAlign: 'right', padding: '8px' }}>—</td>
                    <td style={{ textAlign: 'right', padding: '8px', fontFamily: 'JetBrains Mono, monospace' }}>{schemeAndComm.commodities.reduce((s, c) => s + c.bags, 0).toLocaleString()}</td>
                    <td style={{ textAlign: 'right', padding: '8px' }}>{(schemeAndComm.commodities.reduce((s, c) => s + c.kg, 0) / 1000).toFixed(2)} MT</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: MASTER DC REGISTER */}
      {activeTab === 'register' && (
        <div className="glass-panel" style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
            <div>
              <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>Master Last Mile DC Register</h3>
              <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Includes FPS ID, Area ID, Transporter Contact, Month/Year &amp; Geofence • Click any row to inspect</p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <select value={regPageSize} onChange={(e) => { setRegPageSize(Number(e.target.value)); setRegPage(1); }} style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-main)', fontSize: '0.78rem' }}>
                <option value={25}>25 / page</option>
                <option value={50}>50 / page</option>
                <option value={100}>100 / page</option>
              </select>
              {renderModuleMenu('master_register', true)}
            </div>
          </div>

          <div className="lm-insight-desktop-table" style={{ overflowX: 'auto' }}>
            <table className="report-table" style={{ width: '100%', fontSize: '0.78rem' }}>
              <thead>
                <tr><th>DC No.</th><th>District / Godown</th><th>FPS ID / Area</th><th>FPS Shop</th><th>Transporter / Phone</th><th>Mo/Yr</th><th style={{ textAlign: 'right' }}>Qty (MT)</th><th style={{ textAlign: 'center' }}>Members</th><th>Geofence</th><th>EPOD Status</th></tr>
              </thead>
              <tbody>
                {pagedReg.map(d => (
                  <tr key={d.refNo} style={{ cursor: 'pointer' }} onClick={() => setSelectedDc(d)}>
                    <td style={{ fontFamily: 'JetBrains Mono, monospace', fontWeight: 700, color: '#1d4ed8' }}>#{d.refNo}</td>
                    <td><div style={{ fontWeight: 600 }}>{d.district}</div><div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{d.godown}</div></td>
                    <td style={{ fontFamily: 'JetBrains Mono, monospace' }}><div>{d.fpsId}</div><div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Area: {d.areaId || '—'}</div></td>
                    <td><div style={{ fontWeight: 500 }}>{d.fpsName}</div><div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontFamily: 'JetBrains Mono, monospace' }}>{d.fpsPhone}</div></td>
                    <td><div>{d.transporter || 'UNASSIGNED'}</div><div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontFamily: 'JetBrains Mono, monospace' }}>{d.driverPhone || d.vehicle || '—'}</div></td>
                    <td style={{ fontFamily: 'JetBrains Mono, monospace' }}>{d.monYr || '—'}</td>
                    <td style={{ textAlign: 'right', fontWeight: 600 }}>{(d.qtyMt || 0).toFixed(2)}</td>
                    <td style={{ textAlign: 'center' }}>{d.verifiedMembers > 0 ? <Pill tone="purple">{d.verifiedMembers}</Pill> : '—'}</td>
                    <td style={{ fontSize: '0.72rem' }}>
                      <div>GD: <strong style={{ color: d.godownGeo === 'PASS' ? '#15803d' : (d.godownGeo === 'OUTSIDE' ? '#dc2626' : '#b45309') }}>{d.godownKm !== null ? `${d.godownKm}/${d.godownRadiusKm}km` : d.godownGeo}</strong></div>
                      <div>FPS: <strong style={{ color: d.fpsGeo === 'PASS' ? '#15803d' : (d.fpsGeo === 'OUTSIDE' ? '#dc2626' : 'var(--text-muted)') }}>{d.destKm !== null ? `${d.destKm}/${d.fpsRadiusKm}km` : 'Pending'}</strong></div>
                    </td>
                    <td><Pill tone={d.stage === 'DELIVERED' ? 'ok' : (d.stage === 'UNASSIGNED' ? 'err' : 'warn')}>{d.epodStatus}</Pill></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <PagerBar page={regPage} totalItems={filteredDcs.length} pageSize={regPageSize} onPage={setRegPage} />
        </div>
      )}

      {/* DC Detail Inspection Modal */}
      {selectedDc && createPortal(
        <div className="modal-overlay" onClick={(e) => { if (e.target.className === 'modal-overlay') setSelectedDc(null); }}>
          <div className="modal-content" style={{ maxWidth: '720px', width: '95%', maxHeight: '88vh', overflowY: 'auto', padding: '20px', borderRadius: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', paddingBottom: '12px', borderBottom: '1px solid var(--border-color)' }}>
              <div>
                <Pill tone={selectedDc.stage === 'DELIVERED' ? 'ok' : (selectedDc.stage === 'UNASSIGNED' ? 'err' : 'warn')}>{selectedDc.epodStatus} • {selectedDc.flow} ({selectedDc.curStatus || 'UNASSIGNED'})</Pill>
                <h3 style={{ fontSize: '1.08rem', fontWeight: 700, marginTop: '6px' }}>DC #{selectedDc.refNo} — {selectedDc.fpsName} (FPS {selectedDc.fpsId} • Area {selectedDc.areaId || '-'})</h3>
                <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{selectedDc.district} District • Godown: {selectedDc.godown} • Cycle: {selectedDc.monYr || '—'}</p>
              </div>
              <button type="button" className="btn-secondary" onClick={() => setSelectedDc(null)} style={{ padding: '4px 10px' }}><X size={15} /></button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: '10px', marginTop: '14px', fontSize: '0.78rem' }}>
              <div style={{ padding: '10px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-color)' }}>
                <div style={{ color: 'var(--text-muted)' }}>Vehicle &amp; Driver Ph.</div>
                <div style={{ fontWeight: 700, marginTop: '3px' }}>{selectedDc.vehicle || 'UNASSIGNED'}</div>
                <div style={{ fontFamily: 'JetBrains Mono, monospace', color: '#1d4ed8', fontSize: '0.74rem' }}><Phone size={11} style={{ display: 'inline', marginRight: '4px' }} />{selectedDc.driverPhone || '—'}</div>
              </div>
              <div style={{ padding: '10px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-color)' }}>
                <div style={{ color: 'var(--text-muted)' }}>Quantity &amp; FPS Ph.</div>
                <div style={{ fontWeight: 700, marginTop: '3px' }}>{(selectedDc.qtyMt || 0).toFixed(3)} MT</div>
                <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '0.74rem' }}>{selectedDc.fpsPhone || '—'}</div>
              </div>
              <div style={{ padding: '10px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-color)' }}>
                <div style={{ color: 'var(--text-muted)' }}>Verified Members</div>
                <div style={{ fontWeight: 800, color: '#6d28d9', marginTop: '3px', fontSize: '1rem' }}>{selectedDc.verifiedMembers} Members</div>
              </div>
              <div style={{ padding: '10px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-color)' }}>
                <div style={{ color: 'var(--text-muted)' }}>App / IMEI Status</div>
                <div style={{ fontWeight: 700, marginTop: '3px' }}>{selectedDc.imeiOk ? 'IMEI Match' : 'No IMEI'} • Login: {selectedDc.loginOk ? 'Yes' : 'NO'}</div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px', marginTop: '12px', fontSize: '0.78rem' }}>
              <div style={{ padding: '12px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-color)' }}>
                <div style={{ fontWeight: 700 }}>Godown Start Trip Geofence</div>
                <div style={{ marginTop: '4px' }}>Aerial Dist: <strong>{selectedDc.godownKm !== null ? `${selectedDc.godownKm} km` : 'Pending'}</strong> vs Radius: <strong>{selectedDc.godownRadiusKm !== null ? `${selectedDc.godownRadiusKm} km` : '—'}</strong></div>
                <div style={{ marginTop: '6px' }}><Pill tone={selectedDc.godownGeo === 'PASS' ? 'ok' : (selectedDc.godownGeo === 'OUTSIDE' ? 'err' : 'warn')}>{selectedDc.godownGeo}</Pill></div>
              </div>
              <div style={{ padding: '12px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-color)' }}>
                <div style={{ fontWeight: 700 }}>FPS Delivery Geofence</div>
                <div style={{ marginTop: '4px' }}>Aerial Dist: <strong>{selectedDc.destKm !== null ? `${selectedDc.destKm} km` : 'Pending'}</strong> vs Radius: <strong>{selectedDc.fpsRadiusKm !== null ? `${selectedDc.fpsRadiusKm} km` : '—'}</strong></div>
                <div style={{ marginTop: '6px' }}><Pill tone={selectedDc.fpsGeo === 'PASS' ? 'ok' : (selectedDc.fpsGeo === 'OUTSIDE' ? 'err' : 'warn')}>{selectedDc.fpsGeo}</Pill></div>
              </div>
            </div>

            <div style={{ padding: '12px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-color)', marginTop: '12px', fontSize: '0.78rem' }}>
              <div style={{ fontWeight: 700, marginBottom: '4px' }}>Timeline &amp; LR Progression</div>
              <div>Created: <strong>{selectedDc.createdAt || '—'}</strong> → Assigned: <strong>{selectedDc.assignTime || 'Pending'}</strong> → Start: <strong>{selectedDc.startTime || 'Pending'}</strong> → Delivered: <strong>{selectedDc.deliveryTime || 'Pending'}</strong> → End: <strong>{selectedDc.endTime || 'Pending'}</strong></div>
              <div style={{ marginTop: '4px' }}>Transporter: <strong>{selectedDc.transporter || 'UNASSIGNED'}</strong> • LR: <span style={{ fontFamily: 'JetBrains Mono, monospace', fontWeight: 600 }}>{selectedDc.lrNumber || 'Not Assigned'}</span></div>
            </div>

            <div style={{ padding: '12px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-color)', marginTop: '12px', fontSize: '0.78rem' }}>
              <div style={{ fontWeight: 700, marginBottom: '6px' }}>Schemes &amp; Commodities</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginBottom: '6px' }}>
                {(selectedDc.schemes || []).map(s => <Pill key={s} tone="info">{s}</Pill>)}
              </div>
              <div>{selectedDc.itemsSummary || 'No commodity items'}</div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Maximize Full View Modal */}
      {maximizeKey && createPortal(
        <div className="modal-overlay" onClick={(e) => { if (e.target.className === 'modal-overlay') setMaximizeKey(null); }}>
          <div className="modal-content" style={{ maxWidth: '96vw', width: '1320px', height: '90vh', display: 'flex', flexDirection: 'column', padding: '18px', borderRadius: '14px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px', paddingBottom: '12px', borderBottom: '1px solid var(--border-color)', marginBottom: '12px' }}>
              <div>
                <h3 style={{ fontSize: '1.08rem', fontWeight: 700 }}>{MODULE_TITLES[maximizeKey] || 'Expanded View'}</h3>
                <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Full-screen table view {filterNote ? `• Filters: ${filterNote}` : ''}</p>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                <button type="button" className="btn-secondary" onClick={() => exportLastMileInsightModuleExcel(maximizeKey, filteredDcs, filterNote, exportCtx)} style={{ fontSize: '0.76rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <Download size={13} color="#15803d" /><span>Export Excel (.xlsx)</span>
                </button>
                <button type="button" className="btn-primary" onClick={() => exportLastMileInsightModulePDF(maximizeKey, filteredDcs, filterNote, exportCtx)} style={{ fontSize: '0.76rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <FileText size={13} /><span>Download PDF</span>
                </button>
                <button type="button" className="btn-secondary" onClick={() => setMaximizeKey(null)} style={{ padding: '4px 10px' }}><X size={15} /></button>
              </div>
            </div>
            <div style={{ flex: 1, overflow: 'auto' }}>{renderMaximizeBody()}</div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

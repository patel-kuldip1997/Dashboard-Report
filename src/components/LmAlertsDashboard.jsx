import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Bell,
  AlertTriangle,
  Clock,
  Zap,
  Building2,
  Truck,
  Search,
  RotateCcw,
  FileDown,
  Download,
  Copy,
  Check,
  ExternalLink,
  X,
  ChevronLeft,
  ChevronRight,
  Sliders,
  List,
  Layers,
  Activity,
  ArrowUpDown,
  Eye,
  Route,
  Briefcase,
  CheckCircle2
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts';
import { analyzeLmAlerts, formatMinsDuration, getAlertMeta } from '../utils/lmAlertsProcessor';
import { exportLmAlertsExcel, exportLmAlertsPDF, exportLmAlertsRoutePDF, exportLmAlertsClientPDF } from '../utils/lmAlertsExports';

const STATUS_BADGE = {
  'Chronic + Rapid Glitch': { bg: 'rgba(239, 68, 68, 0.14)', color: '#B91C1C', border: 'rgba(239, 68, 68, 0.35)' },
  'Rapid / Duplicate Glitch': { bg: 'rgba(249, 115, 22, 0.14)', color: '#C2410C', border: 'rgba(249, 115, 22, 0.35)' },
  'Chronic High-Repeat': { bg: 'rgba(245, 158, 11, 0.15)', color: '#B45309', border: 'rgba(245, 158, 11, 0.35)' },
  'Recurring': { bg: 'rgba(37, 99, 235, 0.12)', color: '#1D4ED8', border: 'rgba(37, 99, 235, 0.3)' },
  'Single Trigger': { bg: 'rgba(100, 116, 139, 0.12)', color: '#475569', border: 'rgba(100, 116, 139, 0.25)' }
};

const SEVERITY_BADGE = {
  Critical: { bg: 'rgba(239, 68, 68, 0.14)', color: '#B91C1C', border: 'rgba(239, 68, 68, 0.35)' },
  High: { bg: 'rgba(249, 115, 22, 0.14)', color: '#C2410C', border: 'rgba(249, 115, 22, 0.35)' },
  Moderate: { bg: 'rgba(245, 158, 11, 0.14)', color: '#B45309', border: 'rgba(245, 158, 11, 0.35)' },
  Low: { bg: 'rgba(100, 116, 139, 0.12)', color: '#475569', border: 'rgba(100, 116, 139, 0.25)' }
};

export default function LmAlertsDashboard({ data = [], reportTitle = 'LM Alerts Configuration & Event ID Analysis' }) {
  const [activeTab, setActiveTab] = useState('config');
  const [routeViewMode, setRouteViewMode] = useState('districtTop'); // 'districtTop' | 'routes' | 'godowns'
  const [selectedAlertType, setSelectedAlertType] = useState('ALL');
  const [selectedDistrict, setSelectedDistrict] = useState('ALL');
  const [dateFilter, setDateFilter] = useState('ALL');
  const [eventStatusFilter, setEventStatusFilter] = useState('ALL'); // ALL | RAPID | CHRONIC | RECURRING | SINGLE
  const [searchTerm, setSearchTerm] = useState('');

  const [eventSortField, setEventSortField] = useState('triggerCount');
  const [eventSortDir, setEventSortDir] = useState('desc');

  const [selectedEventModal, setSelectedEventModal] = useState(null);
  const [copiedBrief, setCopiedBrief] = useState(false);
  const [copiedClientUpdate, setCopiedClientUpdate] = useState(false);
  const [exportStatusMsg, setExportStatusMsg] = useState(null);

  const [transporterSearch, setTransporterSearch] = useState('');
  const [transporterRiskFilter, setTransporterRiskFilter] = useState('ALL');
  const [transporterDistrictFilter, setTransporterDistrictFilter] = useState('ALL');
  const [transporterPage, setTransporterPage] = useState(1);
  const [showAllTransporters, setShowAllTransporters] = useState(false);
  const TRANSPORTER_PAGE_SIZE = 25;

  const [eventPage, setEventPage] = useState(1);
  const [routePage, setRoutePage] = useState(1);
  const [rawPage, setRawPage] = useState(1);
  const PAGE_SIZE = 50;

  useEffect(() => {
    if (!selectedEventModal) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') setSelectedEventModal(null);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [selectedEventModal]);

  const filterOptions = useMemo(() => {
    const alertTypes = new Set();
    const districts = new Set();
    const dates = new Set();
    for (const r of data) {
      if (r.alertType) alertTypes.add(r.alertType);
      if (r.district && r.district !== 'Unknown') districts.add(r.district);
      if (r.date) dates.add(r.date);
    }
    return {
      alertTypes: Array.from(alertTypes).sort(),
      districts: Array.from(districts).sort(),
      dates: Array.from(dates).sort()
    };
  }, [data]);

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return data.filter(r => {
      if (selectedAlertType !== 'ALL' && r.alertType !== selectedAlertType) return false;
      if (selectedDistrict !== 'ALL' && r.district !== selectedDistrict) return false;
      if (dateFilter !== 'ALL' && r.date !== dateFilter) return false;
      if (q) {
        const hit =
          (r.eventId && String(r.eventId).toLowerCase().includes(q)) ||
          (r.refNo && String(r.refNo).toLowerCase().includes(q)) ||
          (r.vehicleNo && String(r.vehicleNo).toLowerCase().includes(q)) ||
          (r.district && String(r.district).toLowerCase().includes(q)) ||
          (r.godown && String(r.godown).toLowerCase().includes(q)) ||
          (r.origin && String(r.origin).toLowerCase().includes(q)) ||
          (r.destination && String(r.destination).toLowerCase().includes(q)) ||
          (r.landmark && String(r.landmark).toLowerCase().includes(q)) ||
          (r.imei && String(r.imei).toLowerCase().includes(q)) ||
          (r.transporter && String(r.transporter).toLowerCase().includes(q)) ||
          (r.alertType && String(r.alertType).toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });
  }, [data, selectedAlertType, selectedDistrict, dateFilter, searchTerm]);

  const analysis = useMemo(() => analyzeLmAlerts(filteredRows), [filteredRows]);

  const filteredEventGroups = useMemo(() => {
    let list = [...analysis.eventGroups];
    if (eventStatusFilter === 'RAPID') list = list.filter(e => e.rapidCount > 0);
    else if (eventStatusFilter === 'CHRONIC') list = list.filter(e => e.isChronic);
    else if (eventStatusFilter === 'RECURRING') list = list.filter(e => e.triggerCount > 1);
    else if (eventStatusFilter === 'SINGLE') list = list.filter(e => e.triggerCount === 1);

    list.sort((a, b) => {
      const av = a[eventSortField];
      const bv = b[eventSortField];
      if (typeof av === 'string' && typeof bv === 'string') {
        return eventSortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      const an = av ?? -1;
      const bn = bv ?? -1;
      return eventSortDir === 'asc' ? an - bn : bn - an;
    });
    return list;
  }, [analysis.eventGroups, eventStatusFilter, eventSortField, eventSortDir]);

  const totalEventPages = Math.max(1, Math.ceil(filteredEventGroups.length / PAGE_SIZE));
  const safeEventPage = Math.min(eventPage, totalEventPages);
  const pagedEvents = useMemo(() => {
    const start = (safeEventPage - 1) * PAGE_SIZE;
    return filteredEventGroups.slice(start, start + PAGE_SIZE);
  }, [filteredEventGroups, safeEventPage]);

  const totalRawPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const safeRawPage = Math.min(rawPage, totalRawPages);
  const pagedRawRows = useMemo(() => {
    const start = (safeRawPage - 1) * PAGE_SIZE;
    return filteredRows.slice(start, start + PAGE_SIZE);
  }, [filteredRows, safeRawPage]);

  const totalRoutePages = Math.max(1, Math.ceil((analysis.routeSummary?.length || 0) / PAGE_SIZE));
  const safeRoutePage = Math.min(routePage, totalRoutePages);
  const pagedRoutes = useMemo(() => {
    const start = (safeRoutePage - 1) * PAGE_SIZE;
    return (analysis.routeSummary || []).slice(start, start + PAGE_SIZE);
  }, [analysis.routeSummary, safeRoutePage]);

  const transporterDistrictOptions = useMemo(() => {
    const set = new Set();
    for (const t of analysis.transporterSummary || []) {
      for (const d of t.districtsList || []) {
        set.add(d);
      }
    }
    return Array.from(set).sort();
  }, [analysis.transporterSummary]);

  const filteredTransporters = useMemo(() => {
    const q = transporterSearch.trim().toLowerCase();
    return (analysis.transporterSummary || []).filter(t => {
      if (transporterRiskFilter !== 'ALL' && t.riskLevel !== transporterRiskFilter) return false;
      if (transporterDistrictFilter !== 'ALL' && !(t.districtsList || []).includes(transporterDistrictFilter)) return false;
      if (q) {
        const hit =
          (t.transporter && t.transporter.toLowerCase().includes(q)) ||
          (t.districts && t.districts.toLowerCase().includes(q)) ||
          (t.recommendedAction && t.recommendedAction.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });
  }, [analysis.transporterSummary, transporterSearch, transporterRiskFilter, transporterDistrictFilter]);

  const totalTransporterPages = Math.max(1, Math.ceil(filteredTransporters.length / TRANSPORTER_PAGE_SIZE));
  const safeTransporterPage = Math.min(transporterPage, totalTransporterPages);
  const pagedTransporters = useMemo(() => {
    if (showAllTransporters) return filteredTransporters;
    const start = (safeTransporterPage - 1) * TRANSPORTER_PAGE_SIZE;
    return filteredTransporters.slice(start, start + TRANSPORTER_PAGE_SIZE);
  }, [filteredTransporters, showAllTransporters, safeTransporterPage]);

  const filterNote = useMemo(() => {
    const parts = [];
    if (selectedAlertType !== 'ALL') parts.push(`Alert Type: ${getAlertMeta(selectedAlertType).label}`);
    if (selectedDistrict !== 'ALL') parts.push(`District: ${selectedDistrict}`);
    if (dateFilter !== 'ALL') parts.push(`Date: ${dateFilter}`);
    if (searchTerm.trim()) parts.push(`Search: "${searchTerm.trim()}"`);
    return parts.join(' | ');
  }, [selectedAlertType, selectedDistrict, dateFilter, searchTerm]);

  const handleResetFilters = () => {
    setSelectedAlertType('ALL');
    setSelectedDistrict('ALL');
    setDateFilter('ALL');
    setEventStatusFilter('ALL');
    setSearchTerm('');
    setTransporterSearch('');
    setTransporterRiskFilter('ALL');
    setTransporterDistrictFilter('ALL');
    setTransporterPage(1);
    setEventPage(1);
    setRoutePage(1);
    setRawPage(1);
  };

  const toggleEventSort = (field) => {
    if (eventSortField === field) {
      setEventSortDir(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setEventSortField(field);
      setEventSortDir(field === 'district' || field === 'vehicleNo' || field === 'eventId' ? 'asc' : 'desc');
    }
  };

  const handleCopyBrief = async () => {
    const { summary, alertTypeConfigs, insights } = analysis;
    const lines = [
      `LM ALERTS CONFIGURATION & EVENT ID ANALYSIS`,
      `Period: ${summary.displayStartDate} to ${summary.displayEndDate}`,
      `Total Alert Triggers: ${summary.totalTriggers.toLocaleString()} | Unique Event IDs: ${summary.uniqueEvents.toLocaleString()} (${summary.repeatRatio}x repeat ratio)`,
      `Rapid Glitches (<5m): ${summary.rapidAnomalyIntervals.toLocaleString()} across ${summary.rapidAnomalyEvents} Event IDs | Chronic Events: ${summary.chronicEvents}`,
      ``,
      `ALERT TYPE CONFIGURATIONS DETECTED:`,
      ...alertTypeConfigs.map(c => `- ${c.label} (Sub ${c.subscriptionIds}): ${c.totalTriggers.toLocaleString()} triggers / ${c.uniqueEvents.toLocaleString()} Event IDs (${c.repeatRatio}x) | Threshold: ${c.configuredThresholdMins !== null ? formatMinsDuration(c.configuredThresholdMins) : 'Instant'} | Cycle: ${c.isOneShot ? 'One-Shot' : `~${c.configuredIntervalMins}m`} | Rapid(<5m): ${c.rapidIntervals}`),
      ``,
      `KEY FINDINGS:`,
      ...insights.map((ins, i) => `${i + 1}. ${ins.title}: ${ins.text}`)
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedBrief(true);
      setTimeout(() => setCopiedBrief(false), 2500);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCopyClientUpdate = async () => {
    if (!analysis || analysis.isEmpty) return;
    const { summary, clientInsights = [], transporterSummary = [], districtTopRoutes = [], clientActionWatchlist = [] } = analysis;
    const criticalCount = clientActionWatchlist.filter(w => w.priority === 'Critical').length;
    const lines = [
      `*GSCSCL Fleet Monitoring — Client Executive Update*`,
      `Reporting Period: ${summary.displayStartDate} to ${summary.displayEndDate}`,
      ``,
      `*Key Operational Numbers:*`,
      `- Real Fleet Alert Incidents: ${summary.uniqueEvents.toLocaleString()} (consolidated from ${summary.totalTriggers.toLocaleString()} repeated system alerts)`,
      `- Vehicles Flagged: ${summary.uniqueVehicles} across ${summary.activeDistricts} districts & ${summary.uniqueRoutes.toLocaleString()} routes`,
      `- High-Priority Field Actions Needed: ${criticalCount} Critical cases`,
      ``,
      `*Executive Takeaways:*`,
      ...clientInsights.map((ins, i) => `${i + 1}. ${ins.title}: ${ins.text}`),
      ``,
      `*Top 5 Transporters Requiring Review:*`,
      ...transporterSummary.slice(0, 5).map((t, i) => `${i + 1}. ${t.transporter} [${t.riskLevel}] — ${t.uniqueEvents} incidents across ${t.vehiclesCount} vehicles (Max hold/gap: ${formatMinsDuration(t.maxDurationMins)})`),
      ``,
      `*Top 5 District #1 Problematic Routes:*`,
      ...districtTopRoutes.slice(0, 5).map((d, i) => `${i + 1}. ${d.district}: ${d.topRouteName} (${d.topRouteTriggers} alerts — ${d.topRouteReason})`)
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedClientUpdate(true);
      setTimeout(() => setCopiedClientUpdate(false), 2500);
    } catch {
      // Ignore clipboard failure
    }
  };

  const runSafeExport = (label, fn) => {
    if (!analysis || analysis.isEmpty) {
      setExportStatusMsg({ type: 'error', text: `Cannot generate ${label}: current filter has 0 records.` });
      return;
    }
    try {
      setExportStatusMsg(null);
      fn();
      setExportStatusMsg({ type: 'success', text: `${label} downloaded successfully!` });
      setTimeout(() => setExportStatusMsg(null), 3500);
    } catch (err) {
      console.error(`${label} generation failed:`, err);
      setExportStatusMsg({ type: 'error', text: `${label} failed: ${err?.message || 'Unexpected export error'}` });
    }
  };

  if (!data || data.length === 0) return null;

  const { summary } = analysis;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* Filter & Export Bar */}
      <div className="glass-panel" style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div className="lm-toolbar-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.76rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--accent-primary)', background: 'var(--accent-primary-light)', padding: '4px 10px', borderRadius: '999px' }}>
              LM Alert Event Id Engine
            </span>
            <span style={{ fontSize: '0.86rem', color: 'var(--text-muted)', fontWeight: '500' }}>
              Period: <strong>{summary.displayStartDate}</strong> to <strong>{summary.displayEndDate}</strong> • Showing <strong>{filteredRows.length.toLocaleString()}</strong> triggers ({summary.uniqueEvents.toLocaleString()} unique Event IDs)
            </span>
          </div>

          <div className="lm-toolbar-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={handleCopyBrief}
              style={{ padding: '7px 12px', fontSize: '0.82rem' }}
            >
              {copiedBrief ? <Check size={14} color="#10B981" /> : <Copy size={14} />}
              <span>{copiedBrief ? 'Copied!' : 'Copy Summary'}</span>
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={analysis.isEmpty}
              onClick={() => runSafeExport('LM Alerts PDF', () => exportLmAlertsPDF(analysis, reportTitle, { orientation: 'landscape', filterNote }))}
              style={{ padding: '7px 12px', fontSize: '0.82rem' }}
            >
              <FileDown size={14} />
              <span>Export PDF</span>
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={analysis.isEmpty}
              onClick={() => runSafeExport('Route Hotspots PDF', () => exportLmAlertsRoutePDF(analysis, reportTitle, { filterNote }))}
              style={{ padding: '7px 12px', fontSize: '0.82rem' }}
              title="Download District & Route-Wise Hotspot PDF for Government Officers"
            >
              <Route size={14} />
              <span>Route Hotspots PDF</span>
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={analysis.isEmpty}
              onClick={() => runSafeExport('Client Report PDF', () => exportLmAlertsClientPDF(analysis, reportTitle, { filterNote }))}
              style={{
                padding: '7px 12px',
                fontSize: '0.82rem',
                background: 'rgba(16, 185, 129, 0.12)',
                borderColor: 'rgba(16, 185, 129, 0.35)',
                color: '#047857',
                fontWeight: '700'
              }}
              title="Download Non-Technical Client Executive Report PDF (Transporter Scorecard, District Impact & Action Plan)"
            >
              <Briefcase size={14} />
              <span>Client Report PDF</span>
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={analysis.isEmpty}
              onClick={() => runSafeExport('Full Excel (10 Sheets)', () => exportLmAlertsExcel(analysis, filteredRows, reportTitle, filterNote))}
              style={{ padding: '7px 14px', fontSize: '0.82rem' }}
            >
              <Download size={14} />
              <span>Full Excel (10 Sheets)</span>
            </button>
          </div>
        </div>

        {exportStatusMsg && (
          <div style={{
            padding: '8px 12px',
            borderRadius: '8px',
            fontSize: '0.82rem',
            fontWeight: '600',
            background: exportStatusMsg.type === 'error' ? 'rgba(239, 68, 68, 0.1)' : 'rgba(16, 185, 129, 0.12)',
            color: exportStatusMsg.type === 'error' ? '#B91C1C' : '#047857',
            border: `1px solid ${exportStatusMsg.type === 'error' ? 'rgba(239, 68, 68, 0.3)' : 'rgba(16, 185, 129, 0.35)'}`
          }}>
            {exportStatusMsg.text}
          </div>
        )}

        {/* Filters */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)' }}>
          <div style={{ position: 'relative', minWidth: '220px', flex: '1 1 220px' }}>
            <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)' }} />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => { setSearchTerm(e.target.value); setEventPage(1); setRawPage(1); }}
              placeholder="Search Event ID, Vehicle, IMEI, District, Godown..."
              style={{ width: '100%', padding: '7px 10px 7px 32px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-main)', fontSize: '0.84rem', outline: 'none' }}
            />
          </div>

          <select
            value={selectedAlertType}
            onChange={(e) => { setSelectedAlertType(e.target.value); setEventPage(1); setRawPage(1); }}
            style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-main)', fontSize: '0.83rem' }}
          >
            <option value="ALL">All Alert Types ({filterOptions.alertTypes.length})</option>
            {filterOptions.alertTypes.map(t => (
              <option key={t} value={t}>{getAlertMeta(t).label} ({t})</option>
            ))}
          </select>

          <select
            value={selectedDistrict}
            onChange={(e) => { setSelectedDistrict(e.target.value); setEventPage(1); setRawPage(1); }}
            style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-main)', fontSize: '0.83rem' }}
          >
            <option value="ALL">All Districts ({filterOptions.districts.length})</option>
            {filterOptions.districts.map(d => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>

          <select
            value={dateFilter}
            onChange={(e) => { setDateFilter(e.target.value); setEventPage(1); setRawPage(1); }}
            style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-main)', fontSize: '0.83rem' }}
          >
            <option value="ALL">All Dates ({filterOptions.dates.length})</option>
            {filterOptions.dates.map(d => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>

          {(selectedAlertType !== 'ALL' || selectedDistrict !== 'ALL' || dateFilter !== 'ALL' || eventStatusFilter !== 'ALL' || searchTerm) && (
            <button
              type="button"
              className="btn-secondary"
              onClick={handleResetFilters}
              style={{ padding: '6px 10px', fontSize: '0.8rem', color: '#DC2626' }}
            >
              <RotateCcw size={13} />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: '14px' }}>
        <div className="glass-panel" style={{ padding: '18px', borderLeft: '4px solid #2563EB', cursor: 'pointer' }} onClick={() => setActiveTab('config')}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '0.73rem', fontWeight: '700', color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Total Alert Triggers</span>
            <Bell size={16} color="#2563EB" />
          </div>
          <div style={{ fontSize: '1.85rem', fontWeight: '700', fontFamily: 'Outfit, sans-serif', lineHeight: 1.1 }}>
            {summary.totalTriggers.toLocaleString()}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '6px' }}>
            {summary.repeatRatio}x avg triggers per Event ID
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '18px', borderLeft: '4px solid #10B981', cursor: 'pointer' }} onClick={() => { setEventStatusFilter('ALL'); setActiveTab('events'); }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '0.73rem', fontWeight: '700', color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Unique Event IDs</span>
            <Layers size={16} color="#10B981" />
          </div>
          <div style={{ fontSize: '1.85rem', fontWeight: '700', fontFamily: 'Outfit, sans-serif', color: '#047857', lineHeight: 1.1 }}>
            {summary.uniqueEvents.toLocaleString()}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '6px' }}>
            {summary.multiTriggerEvents.toLocaleString()} recurring (&gt;1 trigger)
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '18px', borderLeft: '4px solid #EF4444', cursor: 'pointer' }} onClick={() => { setEventStatusFilter('RAPID'); setActiveTab('events'); setEventPage(1); }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '0.73rem', fontWeight: '700', color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Rapid Glitch (&lt;5m)</span>
            <Zap size={16} color="#EF4444" />
          </div>
          <div style={{ fontSize: '1.85rem', fontWeight: '700', fontFamily: 'Outfit, sans-serif', color: '#B91C1C', lineHeight: 1.1 }}>
            {summary.rapidAnomalyIntervals.toLocaleString()}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '6px' }}>
            Across {summary.rapidAnomalyEvents.toLocaleString()} Event IDs
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '18px', borderLeft: '4px solid #F59E0B', cursor: 'pointer' }} onClick={() => { setEventStatusFilter('CHRONIC'); setActiveTab('events'); setEventPage(1); }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '0.73rem', fontWeight: '700', color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Chronic Events</span>
            <AlertTriangle size={16} color="#F59E0B" />
          </div>
          <div style={{ fontSize: '1.85rem', fontWeight: '700', fontFamily: 'Outfit, sans-serif', color: '#B45309', lineHeight: 1.1 }}>
            {summary.chronicEvents.toLocaleString()}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '6px' }}>
            &gt;=10 repeats or &gt;=24h duration
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '18px', borderLeft: '4px solid #0EA5E9', cursor: 'pointer' }} onClick={() => setActiveTab('districts')}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '0.73rem', fontWeight: '700', color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Districts</span>
            <Building2 size={16} color="#0EA5E9" />
          </div>
          <div style={{ fontSize: '1.85rem', fontWeight: '700', fontFamily: 'Outfit, sans-serif', lineHeight: 1.1 }}>
            {summary.activeDistricts}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '6px' }}>
            {summary.alertTypesCount} alert types active
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '18px', borderLeft: '4px solid #8B5CF6', cursor: 'pointer' }} onClick={() => setActiveTab('vehicles')}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '0.73rem', fontWeight: '700', color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Vehicles Affected</span>
            <Truck size={16} color="#8B5CF6" />
          </div>
          <div style={{ fontSize: '1.85rem', fontWeight: '700', fontFamily: 'Outfit, sans-serif', color: '#6D28D9', lineHeight: 1.1 }}>
            {summary.uniqueVehicles.toLocaleString()}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '6px' }}>
            Click to view top risk vehicles
          </div>
        </div>
      </div>

      {/* Executive Findings Box */}
      {analysis.insights.length > 0 && (
        <div className="glass-panel" style={{ padding: '16px 20px', background: 'linear-gradient(135deg, rgba(255,255,255,0.96) 0%, rgba(255,247,237,0.72) 100%)', borderColor: 'rgba(255, 91, 0, 0.22)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
            <Activity size={18} color="var(--accent-primary)" />
            <h3 style={{ fontSize: '1rem', fontWeight: '700', margin: 0 }}>What Was Identified in This LM Alerts Dump</h3>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '10px' }}>
            {analysis.insights.map(ins => (
              <div key={ins.id} style={{ padding: '10px 12px', borderRadius: '10px', background: 'rgba(255,255,255,0.88)', border: '1px solid var(--border-color)', fontSize: '0.82rem', lineHeight: 1.45 }}>
                <div style={{ fontWeight: '700', color: 'var(--text-main)', marginBottom: '3px' }}>{ins.title}</div>
                <div style={{ color: 'var(--text-muted)' }}>{ins.text}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="glass-panel lm-tab-strip">
        {[
          { id: 'config', label: `Alert Configs & Trends (${analysis.alertTypeConfigs.length})`, icon: Sliders },
          { id: 'client', label: `Client Executive Report (${(analysis.transporterSummary || []).length} Transporters)`, icon: Briefcase },
          { id: 'routes', label: `Route-Wise Analysis (${(analysis.routeSummary || []).length.toLocaleString()})`, icon: Route },
          { id: 'events', label: `LM Alert Event IDs (${filteredEventGroups.length.toLocaleString()})`, icon: Layers },
          { id: 'districts', label: `District Hotspots (${analysis.districtSummary.length})`, icon: Building2 },
          { id: 'vehicles', label: `Vehicle Risk (${analysis.vehicleSummary.length})`, icon: Truck },
          { id: 'raw', label: `Raw Alert Triggers (${filteredRows.length.toLocaleString()})`, icon: List }
        ].map(tab => {
          const IconComp = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                padding: '9px 15px',
                borderRadius: '9px',
                border: active ? '1px solid rgba(255, 91, 0, 0.35)' : '1px solid transparent',
                background: active ? 'var(--accent-primary-light)' : 'transparent',
                color: active ? 'var(--accent-primary)' : 'var(--text-muted)',
                fontWeight: active ? '700' : '600',
                fontSize: '0.85rem',
                cursor: 'pointer'
              }}
            >
              <IconComp size={15} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: ALERT CONFIGS & TRENDS */}
      {activeTab === 'config' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div className="glass-panel" style={{ padding: '20px' }}>
            <div style={{ marginBottom: '14px' }}>
              <h3 style={{ fontSize: '1.08rem', fontWeight: '700', margin: 0 }}>
                Auto-Detected Alert Configurations &amp; Repeat Trigger Cycles (by LM Alert Type / Subscription ID)
              </h3>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '3px' }}>
                Derived from each unique <strong>LM Alert Event Id</strong>&apos;s initial trigger duration, inter-trigger gap intervals, and repeat amplification. Click any Alert Type to filter Event IDs.
              </p>
            </div>

            <div className="table-container" style={{ marginTop: 0, overflow: 'auto' }}>
              <table>
                <thead>
                  <tr>
                    <th>Alert Type</th>
                    <th style={{ textAlign: 'center' }}>Subscription ID</th>
                    <th style={{ textAlign: 'right' }}>Total Alerts Triggered</th>
                    <th style={{ textAlign: 'right' }}>Unique Alert Events (Event IDs)</th>
                    <th style={{ textAlign: 'center' }}>Avg. Repeats / Event</th>
                    <th style={{ textAlign: 'center' }}>Configured Min. Duration (Threshold)</th>
                    <th style={{ textAlign: 'center' }}>Repeat Alert Interval (Config Time)</th>
                    <th>Observed Trigger Gap Breakdown (Gap : Count)</th>
                    <th style={{ textAlign: 'center' }}>Duplicate / Rapid Triggers (&lt;5 Min)</th>
                    <th style={{ textAlign: 'center' }}>Long / Chronic Events (&gt;=10x or &gt;=24h)</th>
                    <th style={{ textAlign: 'center' }}>Highest Repeats / Longest Duration</th>
                  </tr>
                </thead>
                <tbody>
                  {analysis.alertTypeConfigs.map(c => (
                    <tr
                      key={c.alertType}
                      className="table-row-hover"
                      style={{ cursor: 'pointer' }}
                      onClick={() => {
                        setSelectedAlertType(c.alertType);
                        setActiveTab('events');
                        setEventPage(1);
                      }}
                      title="Click to inspect all Event IDs for this Alert Type"
                    >
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ width: '10px', height: '10px', borderRadius: '999px', background: c.color, flexShrink: 0 }} />
                          <div>
                            <div style={{ fontWeight: '700', color: 'var(--text-main)' }}>{c.label}</div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', fontFamily: 'JetBrains Mono, monospace' }}>{c.alertType}</div>
                          </div>
                        </div>
                      </td>
                      <td style={{ textAlign: 'center', fontFamily: 'JetBrains Mono, monospace', fontSize: '0.8rem' }}>{c.subscriptionIds}</td>
                      <td style={{ textAlign: 'right', fontWeight: '700' }}>{c.totalTriggers.toLocaleString()}</td>
                      <td style={{ textAlign: 'right', fontWeight: '600' }}>{c.uniqueEvents.toLocaleString()}</td>
                      <td style={{ textAlign: 'center' }}>
                        <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '0.76rem', fontWeight: '700', background: c.bg, color: c.color }}>
                          {c.repeatRatio}x
                        </span>
                      </td>
                      <td style={{ textAlign: 'center', fontWeight: '700' }}>
                        {c.configuredThresholdMins !== null ? formatMinsDuration(c.configuredThresholdMins) : 'Instant'}
                      </td>
                      <td style={{ textAlign: 'center', fontWeight: '700', color: c.isOneShot ? 'var(--text-muted)' : '#1D4ED8' }}>
                        {c.isOneShot ? 'One-Shot (0 repeat)' : (c.configuredIntervalMins !== null ? `Every ~${c.configuredIntervalMins} min` : '-')}
                      </td>
                      <td style={{ fontSize: '0.76rem', fontFamily: 'JetBrains Mono, monospace', color: 'var(--text-muted)' }}>
                        {c.topGapBuckets.length > 0
                          ? c.topGapBuckets.map(b => `${b.min}m:${b.count}`).join(' | ')
                          : 'No repeat intervals'}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        {c.rapidIntervals > 0 ? (
                          <span style={{ padding: '2px 8px', borderRadius: '6px', background: 'rgba(239,68,68,0.14)', color: '#B91C1C', fontWeight: '700', fontSize: '0.78rem' }}>
                            {c.rapidIntervals.toLocaleString()} ({c.rapidEvents} IDs)
                          </span>
                        ) : (
                          <span style={{ color: '#047857', fontWeight: '600', fontSize: '0.78rem' }}>0</span>
                        )}
                      </td>
                      <td style={{ textAlign: 'center', fontWeight: '600' }}>{c.chronicEvents.toLocaleString()}</td>
                      <td style={{ textAlign: 'center', fontSize: '0.8rem' }}>
                        <strong>{c.maxRepeatsInEvent}x</strong> / {formatMinsDuration(c.maxDurationMins)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Charts */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '18px' }}>
            <div className="glass-panel" style={{ padding: '20px' }}>
              <h4 style={{ fontSize: '1rem', fontWeight: '700', marginBottom: '4px' }}>Hourly Alert Trigger Volume (24h)</h4>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '12px' }}>
                Distribution of Blackout, Idle, Disconnection &amp; POI triggers across hours of day
              </p>
              <div style={{ width: '100%', height: 280 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analysis.hourlyTrend} margin={{ top: 10, right: 12, left: -12, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" />
                    <XAxis dataKey="shortLabel" tick={{ fontSize: 11, fill: '#64748B' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                    <Tooltip contentStyle={{ background: '#0F172A', border: 'none', borderRadius: '8px', color: '#F8FAFC', fontSize: '12px' }} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="blackout" stackId="a" name="Blackout" fill="#EF4444" />
                    <Bar dataKey="idle" stackId="a" name="Idle / Halt" fill="#F59E0B" />
                    <Bar dataKey="disconnection" stackId="a" name="Disconnection" fill="#8B5CF6" />
                    <Bar dataKey="other" stackId="a" name="POI / Load" fill="#10B981" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-panel" style={{ padding: '20px' }}>
              <h4 style={{ fontSize: '1rem', fontWeight: '700', marginBottom: '4px' }}>Raw Triggers vs Unique Event IDs (By Alert Type)</h4>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '12px' }}>
                Shows how repeated firing of the same LM Alert Event Id amplifies alert counts
              </p>
              <div style={{ width: '100%', height: 280 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analysis.alertTypeConfigs} margin={{ top: 10, right: 12, left: -12, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" />
                    <XAxis dataKey="shortLabel" tick={{ fontSize: 11, fill: '#64748B' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                    <Tooltip contentStyle={{ background: '#0F172A', border: 'none', borderRadius: '8px', color: '#F8FAFC', fontSize: '12px' }} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="totalTriggers" name="Total Triggers" fill="#2563EB" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="uniqueEvents" name="Unique Event IDs" fill="#10B981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 1B: ROUTE-WISE ANALYSIS (WHICH ROUTE HAS ISSUES & WHY) */}
      {activeTab === 'routes' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {/* Top 10 High-Alert Routes BarChart */}
          <div className="glass-panel" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <h3 style={{ fontSize: '1.05rem', fontWeight: '700', margin: 0 }}>
                  Top 10 High-Alert Routes &amp; Issue Breakdown (Why Alerts Occurred)
                </h3>
                <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Shows which Origin Godown → FPS Destination routes generated the most alerts and whether the root cause is GPS Blackout, Idle/Halt, or Disconnection
                </p>
              </div>
              <button
                type="button"
                className="btn-primary"
                onClick={() => exportLmAlertsRoutePDF(analysis, reportTitle, { filterNote })}
                style={{ padding: '7px 14px', fontSize: '0.82rem' }}
              >
                <FileDown size={14} />
                <span>Download Route Hotspots PDF (Gov. Report)</span>
              </button>
            </div>
            <div style={{ width: '100%', height: 280 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={(analysis.routeSummary || []).slice(0, 10).map(r => ({
                    ...r,
                    shortRoute: `${r.district}: ${r.origin} → ${r.destination}`.slice(0, 30)
                  }))}
                  margin={{ top: 10, right: 12, left: -12, bottom: 25 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" />
                  <XAxis dataKey="shortRoute" tick={{ fontSize: 10, fill: '#64748B' }} interval={0} angle={-15} textAnchor="end" height={55} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip
                    contentStyle={{ background: '#0F172A', border: 'none', borderRadius: '8px', color: '#F8FAFC', fontSize: '12px' }}
                    labelFormatter={(_, payload) => {
                      const item = payload?.[0]?.payload;
                      return item ? `${item.district} | ${item.routeName} (${item.primaryIssueReason})` : '';
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="blackoutTriggers" stackId="r" name="GPS Blackout Alerts" fill="#EF4444" />
                  <Bar dataKey="idleTriggers" stackId="r" name="Idle / Halt Alerts" fill="#F59E0B" />
                  <Bar dataKey="disconnectionEvents" stackId="r" name="Disconnection Alerts" fill="#8B5CF6" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Route View Switcher & Data Table */}
          <div className="glass-panel" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {[
                  { id: 'districtTop', label: `District #1 Hotspot Routes — Gov. Officer Summary (${(analysis.districtTopRoutes || []).length})` },
                  { id: 'routes', label: `All Routes: Origin Godown → FPS (${(analysis.routeSummary || []).length.toLocaleString()})` },
                  { id: 'godowns', label: `Origin Godown Corridors (${(analysis.godownCorridorSummary || []).length})` }
                ].map(mode => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => { setRouteViewMode(mode.id); setRoutePage(1); }}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '999px',
                      border: routeViewMode === mode.id ? '1px solid var(--accent-primary)' : '1px solid var(--border-color)',
                      background: routeViewMode === mode.id ? 'var(--accent-primary-light)' : 'var(--bg-input)',
                      color: routeViewMode === mode.id ? 'var(--accent-primary)' : 'var(--text-muted)',
                      fontSize: '0.8rem',
                      fontWeight: '700',
                      cursor: 'pointer'
                    }}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Sub-View 1: District #1 Hotspot Routes (Officer Summary) */}
            {routeViewMode === 'districtTop' && (
              <div className="table-container" style={{ marginTop: 0, maxHeight: '600px', overflow: 'auto' }}>
                <table>
                  <thead>
                    <tr>
                      <th style={{ textAlign: 'center' }}>Sr. No.</th>
                      <th>District Name</th>
                      <th style={{ textAlign: 'right' }}>District Total Alerts</th>
                      <th style={{ textAlign: 'center' }}>Routes Affected</th>
                      <th>#1 Most Problematic Route (Godown → FPS)</th>
                      <th style={{ textAlign: 'right' }}>Alerts on Top Route</th>
                      <th style={{ textAlign: 'center' }}>% of District Alerts</th>
                      <th>Why Alerts Occurred (Root Cause)</th>
                      <th style={{ textAlign: 'center' }}>Longest Duration</th>
                      <th>Primary Vehicle &amp; Transporter</th>
                      <th>Primary Alert Location / Landmark</th>
                      <th>#2 Problem Route</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(analysis.districtTopRoutes || []).map((d, idx) => (
                      <tr
                        key={d.district}
                        className="table-row-hover"
                        style={{ cursor: 'pointer' }}
                        onClick={() => {
                          setSelectedDistrict(d.district);
                          setRouteViewMode('routes');
                          setRoutePage(1);
                        }}
                        title="Click to view all problematic routes in this District"
                      >
                        <td style={{ textAlign: 'center', color: 'var(--text-dim)' }}>{idx + 1}</td>
                        <td style={{ fontWeight: '800', color: 'var(--text-main)' }}>{d.district}</td>
                        <td style={{ textAlign: 'right', fontWeight: '700' }}>{d.districtTotalTriggers.toLocaleString()}</td>
                        <td style={{ textAlign: 'center', fontWeight: '600' }}>{d.totalRoutesWithAlerts}</td>
                        <td style={{ fontWeight: '700', color: '#1D4ED8' }}>{d.topRouteName}</td>
                        <td style={{ textAlign: 'right', fontWeight: '800', color: '#B91C1C' }}>{d.topRouteTriggers.toLocaleString()}</td>
                        <td style={{ textAlign: 'center' }}>
                          <span style={{ padding: '2px 7px', borderRadius: '999px', background: d.topRouteSharePct >= 30 ? 'rgba(239,68,68,0.14)' : 'rgba(37,99,235,0.12)', color: d.topRouteSharePct >= 30 ? '#B91C1C' : '#1D4ED8', fontWeight: '700', fontSize: '0.76rem' }}>
                            {d.topRouteSharePct}%
                          </span>
                        </td>
                        <td style={{ fontSize: '0.8rem', fontWeight: '600', color: '#9A3412' }}>{d.topRouteReason}</td>
                        <td style={{ textAlign: 'center', fontWeight: '700' }}>{formatMinsDuration(d.topRouteMaxDur)}</td>
                        <td style={{ fontSize: '0.78rem' }}>
                          <div style={{ fontFamily: 'JetBrains Mono, monospace', fontWeight: '700' }}>{d.topRouteVehicle}</div>
                          <div style={{ color: 'var(--text-dim)', fontSize: '0.72rem' }}>{d.topRouteTransporter}</div>
                        </td>
                        <td style={{ fontSize: '0.76rem', color: 'var(--text-muted)', maxWidth: '220px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={d.topRouteLandmark}>
                          {d.topRouteLandmark}
                        </td>
                        <td style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{d.secondRouteName}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Sub-View 2: All Exact Routes (Origin Godown -> FPS Destination) */}
            {routeViewMode === 'routes' && (
              <>
                <div className="table-container" style={{ marginTop: 0, maxHeight: '600px', overflow: 'auto' }}>
                  <table>
                    <thead>
                      <tr>
                        <th style={{ textAlign: 'center' }}>Sr. No.</th>
                        <th>District Name</th>
                        <th>Origin Godown</th>
                        <th>Destination (FPS / Consignee)</th>
                        <th style={{ textAlign: 'center' }}>Issue Severity</th>
                        <th style={{ textAlign: 'right' }}>Total Alerts Triggered</th>
                        <th style={{ textAlign: 'right' }}>Unique Alert Events</th>
                        <th style={{ textAlign: 'center' }}>Trips (LRs)</th>
                        <th style={{ textAlign: 'center' }}>Vehicles</th>
                        <th style={{ textAlign: 'right' }}>GPS Blackout</th>
                        <th style={{ textAlign: 'right' }}>Idle / Halt</th>
                        <th style={{ textAlign: 'right' }}>Disconn.</th>
                        <th style={{ textAlign: 'center' }}>Rapid (&lt;5m)</th>
                        <th style={{ textAlign: 'center' }}>Longest Duration</th>
                        <th>Why Alerts Occurred (Root Cause)</th>
                        <th>Top Alert Location / Landmark</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagedRoutes.map((r, idx) => {
                        const sev = SEVERITY_BADGE[r.issueSeverity] || SEVERITY_BADGE.Low;
                        return (
                          <tr
                            key={r.routeKey}
                            className="table-row-hover"
                            style={{ cursor: 'pointer' }}
                            onClick={() => {
                              setSelectedDistrict(r.district);
                              setSearchTerm(r.destination !== 'Unknown Destination' ? r.destination : r.origin);
                              setActiveTab('events');
                              setEventPage(1);
                            }}
                            title="Click to inspect all LM Alert Event IDs on this route"
                          >
                            <td style={{ textAlign: 'center', color: 'var(--text-dim)' }}>{(safeRoutePage - 1) * PAGE_SIZE + idx + 1}</td>
                            <td style={{ fontWeight: '700' }}>{r.district}</td>
                            <td style={{ fontWeight: '600', color: '#1D4ED8' }}>{r.origin}</td>
                            <td style={{ fontWeight: '600' }}>{r.destination}</td>
                            <td style={{ textAlign: 'center' }}>
                              <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '0.73rem', fontWeight: '700', background: sev.bg, color: sev.color, border: `1px solid ${sev.border}` }}>
                                {r.issueSeverity}
                              </span>
                            </td>
                            <td style={{ textAlign: 'right', fontWeight: '800' }}>{r.totalTriggers.toLocaleString()}</td>
                            <td style={{ textAlign: 'right', fontWeight: '600' }}>{r.uniqueEvents}</td>
                            <td style={{ textAlign: 'center' }}>{r.tripsCount}</td>
                            <td style={{ textAlign: 'center' }}>{r.vehiclesCount}</td>
                            <td style={{ textAlign: 'right', color: '#DC2626', fontWeight: '600' }}>{r.blackoutTriggers}</td>
                            <td style={{ textAlign: 'right', color: '#D97706', fontWeight: '600' }}>{r.idleTriggers}</td>
                            <td style={{ textAlign: 'right', color: '#7C3AED' }}>{r.disconnectionEvents}</td>
                            <td style={{ textAlign: 'center' }}>
                              {r.rapidIntervals > 0 ? (
                                <span style={{ padding: '2px 6px', borderRadius: '6px', background: 'rgba(239,68,68,0.14)', color: '#B91C1C', fontWeight: '700', fontSize: '0.75rem' }}>
                                  {r.rapidIntervals}
                                </span>
                              ) : '0'}
                            </td>
                            <td style={{ textAlign: 'center', fontWeight: '700' }}>{formatMinsDuration(r.maxDurationMins)}</td>
                            <td style={{ fontSize: '0.78rem', fontWeight: '600', color: '#9A3412', minWidth: '210px' }}>{r.primaryIssueReason}</td>
                            <td style={{ fontSize: '0.76rem', color: 'var(--text-muted)', maxWidth: '220px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={r.topLandmark}>
                              {r.topLandmark}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '14px' }}>
                  <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    Page {safeRoutePage} of {totalRoutePages} ({(analysis.routeSummary || []).length.toLocaleString()} Routes)
                  </span>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button type="button" className="btn-secondary" disabled={safeRoutePage <= 1} onClick={() => setRoutePage(p => Math.max(1, p - 1))} style={{ padding: '5px 10px' }}>
                      <ChevronLeft size={15} />
                    </button>
                    <button type="button" className="btn-secondary" disabled={safeRoutePage >= totalRoutePages} onClick={() => setRoutePage(p => Math.min(totalRoutePages, p + 1))} style={{ padding: '5px 10px' }}>
                      <ChevronRight size={15} />
                    </button>
                  </div>
                </div>
              </>
            )}

            {/* Sub-View 3: Origin Godown Corridors */}
            {routeViewMode === 'godowns' && (
              <div className="table-container" style={{ marginTop: 0, maxHeight: '600px', overflow: 'auto' }}>
                <table>
                  <thead>
                    <tr>
                      <th style={{ textAlign: 'center' }}>Sr. No.</th>
                      <th>District Name</th>
                      <th>Origin Godown</th>
                      <th style={{ textAlign: 'center' }}>FPS Routes Affected</th>
                      <th style={{ textAlign: 'right' }}>Total Alerts Triggered</th>
                      <th style={{ textAlign: 'right' }}>Unique Alert Events</th>
                      <th style={{ textAlign: 'center' }}>Vehicles</th>
                      <th style={{ textAlign: 'right' }}>GPS Blackout</th>
                      <th style={{ textAlign: 'right' }}>Idle / Halt</th>
                      <th style={{ textAlign: 'right' }}>Disconn.</th>
                      <th style={{ textAlign: 'center' }}>Longest Duration</th>
                      <th>Top Affected Destination (FPS)</th>
                      <th>Why Alerts Occurred (Root Cause)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(analysis.godownCorridorSummary || []).map((g, idx) => (
                      <tr
                        key={`${g.district}_${g.origin}`}
                        className="table-row-hover"
                        style={{ cursor: 'pointer' }}
                        onClick={() => {
                          setSelectedDistrict(g.district);
                          setSearchTerm(g.origin);
                          setRouteViewMode('routes');
                          setRoutePage(1);
                        }}
                      >
                        <td style={{ textAlign: 'center', color: 'var(--text-dim)' }}>{idx + 1}</td>
                        <td style={{ fontWeight: '700' }}>{g.district}</td>
                        <td style={{ fontWeight: '700', color: '#1D4ED8' }}>{g.origin}</td>
                        <td style={{ textAlign: 'center', fontWeight: '700' }}>{g.routesCount}</td>
                        <td style={{ textAlign: 'right', fontWeight: '800' }}>{g.totalTriggers.toLocaleString()}</td>
                        <td style={{ textAlign: 'right', fontWeight: '600' }}>{g.uniqueEvents}</td>
                        <td style={{ textAlign: 'center' }}>{g.vehiclesCount}</td>
                        <td style={{ textAlign: 'right', color: '#DC2626', fontWeight: '600' }}>{g.blackoutTriggers}</td>
                        <td style={{ textAlign: 'right', color: '#D97706', fontWeight: '600' }}>{g.idleTriggers}</td>
                        <td style={{ textAlign: 'right', color: '#7C3AED' }}>{g.disconnectionEvents}</td>
                        <td style={{ textAlign: 'center', fontWeight: '700' }}>{formatMinsDuration(g.maxDurationMins)}</td>
                        <td style={{ fontSize: '0.8rem', fontWeight: '600' }}>{g.topDestination}</td>
                        <td style={{ fontSize: '0.78rem', fontWeight: '600', color: '#9A3412' }}>{g.primaryIssueReason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: CLIENT EXECUTIVE REPORT (READY TO SHARE) */}
      {activeTab === 'client' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {/* Client Deliverable Hero & Quick Actions */}
          <div className="glass-panel" style={{ padding: '20px', borderLeft: '4px solid #10B981' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '14px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                  <Briefcase size={18} color="#059669" />
                  <h3 style={{ fontSize: '1.1rem', fontWeight: '800', margin: 0 }}>
                    Client-Ready Executive Summary &amp; Operational Action Plan
                  </h3>
                </div>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: 0 }}>
                  Clear, non-technical summary separating real vehicle incidents from repeated system notifications — ready to send directly to Client / Government Officers / Management.
                </p>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={handleCopyClientUpdate}
                  style={{ padding: '7px 12px', fontSize: '0.82rem' }}
                >
                  {copiedClientUpdate ? <Check size={14} color="#10B981" /> : <Copy size={14} />}
                  <span>{copiedClientUpdate ? 'Copied Client Brief!' : 'Copy Email / WhatsApp Update'}</span>
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={analysis.isEmpty}
                  onClick={() => runSafeExport('Client Executive PDF', () => exportLmAlertsClientPDF(analysis, reportTitle, { filterNote }))}
                  style={{ padding: '7px 14px', fontSize: '0.82rem', background: '#059669', borderColor: '#059669' }}
                >
                  <FileDown size={14} />
                  <span>Download Client Executive PDF</span>
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '12px' }}>
              {(analysis.clientInsights || []).map(ins => (
                <div
                  key={ins.id}
                  style={{
                    padding: '12px 14px',
                    borderRadius: '10px',
                    background: 'rgba(16, 185, 129, 0.06)',
                    border: '1px solid rgba(16, 185, 129, 0.22)'
                  }}
                >
                  <div style={{ fontSize: '0.84rem', fontWeight: '700', color: '#065F46', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <CheckCircle2 size={14} color="#059669" />
                    <span>{ins.title}</span>
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-main)', lineHeight: 1.5 }}>{ins.text}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Transporter Compliance Scorecard (With District Column & Fully Responsive Table/Cards) */}
          <div className="glass-panel" style={{ padding: '20px' }}>
            <div className="lm-scorecard-header">
              <div>
                <h3 style={{ fontSize: '1.05rem', fontWeight: '700', margin: 0 }}>
                  Transporter Compliance Scorecard ({filteredTransporters.length === (analysis.transporterSummary || []).length
                    ? `${(analysis.transporterSummary || []).length} Transporters`
                    : `${filteredTransporters.length} of ${(analysis.transporterSummary || []).length} Transporters`})
                </h3>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '2px', marginBottom: 0 }}>
                  Ranks fleet contractors by real vehicle incidents, districts covered, GPS blackouts, route holds &amp; max unresolved duration. Click any transporter to filter Event IDs.
                </p>
              </div>

              <div className="lm-scorecard-filters">
                <div className="lm-scorecard-search" style={{ position: 'relative', minWidth: '200px' }}>
                  <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)' }} />
                  <input
                    type="text"
                    value={transporterSearch}
                    onChange={(e) => { setTransporterSearch(e.target.value); setTransporterPage(1); }}
                    placeholder="Search transporter or district..."
                    style={{ width: '100%', padding: '7px 10px 7px 30px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-main)', fontSize: '0.81rem', outline: 'none' }}
                  />
                </div>
                <select
                  value={transporterDistrictFilter}
                  onChange={(e) => { setTransporterDistrictFilter(e.target.value); setTransporterPage(1); }}
                  style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-main)', fontSize: '0.81rem' }}
                >
                  <option value="ALL">All Districts ({transporterDistrictOptions.length})</option>
                  {transporterDistrictOptions.map(d => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
                <select
                  value={transporterRiskFilter}
                  onChange={(e) => { setTransporterRiskFilter(e.target.value); setTransporterPage(1); }}
                  style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-main)', fontSize: '0.81rem' }}
                >
                  <option value="ALL">All Risk Levels</option>
                  <option value="Critical">Critical</option>
                  <option value="High">High</option>
                  <option value="Moderate">Moderate</option>
                  <option value="Low">Low</option>
                </select>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => { setShowAllTransporters(prev => !prev); setTransporterPage(1); }}
                  style={{ padding: '7px 11px', fontSize: '0.8rem', whiteSpace: 'nowrap' }}
                >
                  {showAllTransporters ? 'Paginate (25)' : `View All (${filteredTransporters.length})`}
                </button>
              </div>
            </div>

            {filteredTransporters.length === 0 ? (
              <div style={{ padding: '28px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                No transporters match the current District / Risk / Search filter.
              </div>
            ) : (
              <>
                {/* Desktop / Wide Viewport Table */}
                <div className="lm-desktop-table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th style={{ width: '46px' }}>Sr.</th>
                        <th>Transporter Name</th>
                        <th style={{ minWidth: '170px' }}>District(s)</th>
                        <th style={{ textAlign: 'center' }}>Risk Level</th>
                        <th style={{ textAlign: 'center' }}>Vehicles</th>
                        <th style={{ textAlign: 'center' }}>Routes</th>
                        <th style={{ textAlign: 'right' }}>Real Incidents</th>
                        <th style={{ textAlign: 'right' }}>Total Alerts</th>
                        <th style={{ textAlign: 'right' }}>GPS Blackout</th>
                        <th style={{ textAlign: 'right' }}>Idle Hold</th>
                        <th style={{ textAlign: 'right' }}>Disconnect</th>
                        <th style={{ textAlign: 'center' }}>Max Issue Dur.</th>
                        <th style={{ minWidth: '210px' }}>Recommended Client Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagedTransporters.map((t, idx) => {
                        const riskBadge = SEVERITY_BADGE[t.riskLevel] || SEVERITY_BADGE.Low;
                        const srNo = showAllTransporters ? idx + 1 : ((safeTransporterPage - 1) * TRANSPORTER_PAGE_SIZE + idx + 1);
                        return (
                          <tr
                            key={t.transporter}
                            className="table-row-hover"
                            style={{ cursor: 'pointer' }}
                            onClick={() => {
                              setSearchTerm(t.transporter === 'Unassigned / Not Mapped' ? '' : t.transporter);
                              setActiveTab('events');
                              setEventPage(1);
                            }}
                          >
                            <td style={{ textAlign: 'center', color: 'var(--text-dim)' }}>{srNo}</td>
                            <td style={{ fontWeight: '700' }}>{t.transporter}</td>
                            <td>
                              <div className="lm-district-pills">
                                {(t.districtsList && t.districtsList.length > 0 ? t.districtsList : ['-']).map(d => (
                                  <span key={d} className="lm-district-pill">{d}</span>
                                ))}
                              </div>
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <span style={{
                                padding: '2px 8px',
                                borderRadius: '999px',
                                fontSize: '0.73rem',
                                fontWeight: '700',
                                background: riskBadge.bg,
                                color: riskBadge.color,
                                border: `1px solid ${riskBadge.border}`,
                                whiteSpace: 'nowrap'
                              }}>
                                {t.riskLevel}
                              </span>
                            </td>
                            <td style={{ textAlign: 'center', fontWeight: '700' }}>{t.vehiclesCount}</td>
                            <td style={{ textAlign: 'center' }}>{t.routesCount}</td>
                            <td style={{ textAlign: 'right', fontWeight: '800', color: '#1D4ED8' }}>{t.uniqueEvents.toLocaleString()}</td>
                            <td style={{ textAlign: 'right', fontWeight: '600' }}>{t.totalTriggers.toLocaleString()}</td>
                            <td style={{ textAlign: 'right', color: '#DC2626', fontWeight: '600' }}>{t.blackoutTriggers}</td>
                            <td style={{ textAlign: 'right', color: '#D97706', fontWeight: '600' }}>{t.idleTriggers}</td>
                            <td style={{ textAlign: 'right', color: '#7C3AED', fontWeight: '600' }}>{t.disconnectionEvents}</td>
                            <td style={{ textAlign: 'center', fontWeight: '700', whiteSpace: 'nowrap' }}>{formatMinsDuration(t.maxDurationMins)}</td>
                            <td style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{t.recommendedAction}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile & Portrait Tablet Responsive Scorecard Cards */}
                <div className="lm-mobile-cards">
                  {pagedTransporters.map((t, idx) => {
                    const riskBadge = SEVERITY_BADGE[t.riskLevel] || SEVERITY_BADGE.Low;
                    const srNo = showAllTransporters ? idx + 1 : ((safeTransporterPage - 1) * TRANSPORTER_PAGE_SIZE + idx + 1);
                    return (
                      <div
                        key={t.transporter}
                        onClick={() => {
                          setSearchTerm(t.transporter === 'Unassigned / Not Mapped' ? '' : t.transporter);
                          setActiveTab('events');
                          setEventPage(1);
                        }}
                        style={{
                          padding: '14px',
                          borderRadius: '12px',
                          border: '1px solid var(--border-color)',
                          background: 'var(--bg-card, rgba(255,255,255,0.92))',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '10px',
                          cursor: 'pointer'
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', fontWeight: '700' }}>#{srNo} TRANSPORTER</div>
                            <div style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--text-main)', wordBreak: 'break-word' }}>{t.transporter}</div>
                          </div>
                          <span style={{
                            padding: '3px 9px',
                            borderRadius: '999px',
                            fontSize: '0.72rem',
                            fontWeight: '700',
                            background: riskBadge.bg,
                            color: riskBadge.color,
                            border: `1px solid ${riskBadge.border}`,
                            flexShrink: 0
                          }}>
                            {t.riskLevel}
                          </span>
                        </div>

                        <div className="lm-district-pills">
                          {(t.districtsList && t.districtsList.length > 0 ? t.districtsList : ['-']).map(d => (
                            <span key={d} className="lm-district-pill">{d}</span>
                          ))}
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px', background: 'rgba(15, 23, 42, 0.03)', padding: '8px', borderRadius: '8px' }}>
                          <div>
                            <div style={{ fontSize: '0.67rem', color: 'var(--text-dim)', fontWeight: '600' }}>Incidents</div>
                            <div style={{ fontSize: '0.88rem', fontWeight: '800', color: '#1D4ED8' }}>{t.uniqueEvents}</div>
                          </div>
                          <div>
                            <div style={{ fontSize: '0.67rem', color: 'var(--text-dim)', fontWeight: '600' }}>Vehicles</div>
                            <div style={{ fontSize: '0.88rem', fontWeight: '700' }}>{t.vehiclesCount}</div>
                          </div>
                          <div>
                            <div style={{ fontSize: '0.67rem', color: 'var(--text-dim)', fontWeight: '600' }}>Blackout</div>
                            <div style={{ fontSize: '0.88rem', fontWeight: '700', color: '#DC2626' }}>{t.blackoutTriggers}</div>
                          </div>
                          <div>
                            <div style={{ fontSize: '0.67rem', color: 'var(--text-dim)', fontWeight: '600' }}>Max Dur.</div>
                            <div style={{ fontSize: '0.82rem', fontWeight: '700' }}>{formatMinsDuration(t.maxDurationMins)}</div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          <span>Alerts: <strong>{t.totalTriggers.toLocaleString()}</strong></span>
                          <span>Routes: <strong>{t.routesCount}</strong></span>
                          <span>Idle: <strong style={{ color: '#D97706' }}>{t.idleTriggers}</strong></span>
                          <span>Disconn: <strong style={{ color: '#7C3AED' }}>{t.disconnectionEvents}</strong></span>
                        </div>

                        <div style={{ fontSize: '0.77rem', color: '#9A3412', background: 'rgba(249, 115, 22, 0.08)', padding: '7px 9px', borderRadius: '7px', lineHeight: 1.4 }}>
                          <strong>Action:</strong> {t.recommendedAction}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Pagination Bar */}
                {!showAllTransporters && totalTransporterPages > 1 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginTop: '14px', paddingTop: '12px', borderTop: '1px solid var(--border-subtle)' }}>
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      Showing <strong>{((safeTransporterPage - 1) * TRANSPORTER_PAGE_SIZE) + 1}</strong>–<strong>{Math.min(safeTransporterPage * TRANSPORTER_PAGE_SIZE, filteredTransporters.length)}</strong> of <strong>{filteredTransporters.length}</strong> transporters
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={safeTransporterPage <= 1}
                        onClick={() => setTransporterPage(p => Math.max(1, p - 1))}
                        style={{ padding: '5px 10px', fontSize: '0.8rem' }}
                      >
                        <ChevronLeft size={14} /> Prev
                      </button>
                      <span style={{ fontSize: '0.8rem', fontWeight: '600', padding: '0 6px' }}>
                        Page {safeTransporterPage} / {totalTransporterPages}
                      </span>
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={safeTransporterPage >= totalTransporterPages}
                        onClick={() => setTransporterPage(p => Math.min(totalTransporterPages, p + 1))}
                        style={{ padding: '5px 10px', fontSize: '0.8rem' }}
                      >
                        Next <ChevronRight size={14} />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Client Immediate Action Watchlist (Responsive Desktop Table + Mobile Cards) */}
          <div className="glass-panel" style={{ padding: '20px' }}>
            <div style={{ marginBottom: '12px' }}>
              <h3 style={{ fontSize: '1.05rem', fontWeight: '700', margin: 0 }}>
                Immediate Field Action Watchlist (Top {(analysis.clientActionWatchlist || []).length} Priority Cases)
              </h3>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                Specific vehicles, routes, and transporters that operations teams should contact first, with exact landmark and live trip link.
              </p>
            </div>

            <div className="lm-desktop-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th style={{ width: '48px' }}>Sr.</th>
                    <th style={{ textAlign: 'center' }}>Priority</th>
                    <th>District</th>
                    <th>Transporter</th>
                    <th>Vehicle No.</th>
                    <th>Route (Godown &rarr; FPS)</th>
                    <th>Issue Type</th>
                    <th style={{ textAlign: 'right' }}>Repeats</th>
                    <th style={{ textAlign: 'center' }}>Duration</th>
                    <th>Last Reported Landmark</th>
                    <th>Recommended Field Action</th>
                    <th style={{ textAlign: 'center' }}>Live Trip</th>
                  </tr>
                </thead>
                <tbody>
                  {(analysis.clientActionWatchlist || []).map((w) => {
                    const pBadge = SEVERITY_BADGE[w.priority] || SEVERITY_BADGE.Moderate;
                    return (
                      <tr key={`${w.srNo}-${w.vehicleNo}-${w.routeName}`} className="table-row-hover">
                        <td style={{ textAlign: 'center', color: 'var(--text-dim)' }}>{w.srNo}</td>
                        <td style={{ textAlign: 'center' }}>
                          <span style={{
                            padding: '2px 8px',
                            borderRadius: '999px',
                            fontSize: '0.73rem',
                            fontWeight: '700',
                            background: pBadge.bg,
                            color: pBadge.color,
                            border: `1px solid ${pBadge.border}`
                          }}>
                            {w.priority}
                          </span>
                        </td>
                        <td style={{ fontWeight: '600' }}>{w.district}</td>
                        <td style={{ fontSize: '0.8rem', fontWeight: '600' }}>{w.transporter}</td>
                        <td style={{ fontWeight: '700', fontFamily: 'monospace' }}>{w.vehicleNo}</td>
                        <td style={{ fontSize: '0.8rem', fontWeight: '600', maxWidth: '240px' }}>{w.routeName}</td>
                        <td style={{ fontSize: '0.8rem' }}>{w.issueType}</td>
                        <td style={{ textAlign: 'right', fontWeight: '700' }}>{w.triggerCount}</td>
                        <td style={{ textAlign: 'center', fontWeight: '700', color: '#B91C1C' }}>{w.durationLabel}</td>
                        <td style={{ fontSize: '0.76rem', color: 'var(--text-muted)', maxWidth: '210px' }}>{w.landmark}</td>
                        <td style={{ fontSize: '0.78rem', color: '#9A3412', maxWidth: '240px' }}>{w.recommendedAction}</td>
                        <td style={{ textAlign: 'center' }}>
                          {w.tripLink ? (
                            <a
                              href={w.tripLink}
                              target="_blank"
                              rel="noreferrer"
                              className="btn-secondary"
                              style={{ padding: '4px 8px', fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                            >
                              <ExternalLink size={12} />
                              <span>Track</span>
                            </a>
                          ) : (
                            <span style={{ color: 'var(--text-dim)', fontSize: '0.75rem' }}>-</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="lm-mobile-cards">
              {(analysis.clientActionWatchlist || []).map((w) => {
                const pBadge = SEVERITY_BADGE[w.priority] || SEVERITY_BADGE.Moderate;
                return (
                  <div
                    key={`card-${w.srNo}-${w.vehicleNo}`}
                    style={{
                      padding: '14px',
                      borderRadius: '12px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--bg-card, rgba(255,255,255,0.92))',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontWeight: '800', fontFamily: 'monospace', fontSize: '0.92rem' }}>#{w.srNo} {w.vehicleNo}</span>
                        <span className="lm-district-pill">{w.district}</span>
                      </div>
                      <span style={{
                        padding: '2px 8px',
                        borderRadius: '999px',
                        fontSize: '0.72rem',
                        fontWeight: '700',
                        background: pBadge.bg,
                        color: pBadge.color,
                        border: `1px solid ${pBadge.border}`
                      }}>
                        {w.priority}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-main)' }}>{w.transporter}</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      <strong>Route:</strong> {w.routeName}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', fontSize: '0.78rem', background: 'rgba(185, 28, 28, 0.06)', padding: '6px 9px', borderRadius: '7px' }}>
                      <span>{w.issueType} ({w.triggerCount}x)</span>
                      <strong style={{ color: '#B91C1C' }}>{w.durationLabel}</strong>
                    </div>
                    {w.landmark && w.landmark !== '-' && (
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                        <strong>Landmark:</strong> {w.landmark}
                      </div>
                    )}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginTop: '2px' }}>
                      <span style={{ fontSize: '0.75rem', color: '#9A3412', flex: 1 }}>{w.recommendedAction}</span>
                      {w.tripLink && (
                        <a
                          href={w.tripLink}
                          target="_blank"
                          rel="noreferrer"
                          className="btn-secondary"
                          style={{ padding: '5px 10px', fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}
                        >
                          <ExternalLink size={12} />
                          <span>Track</span>
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: UNIQUE LM ALERT EVENT IDS */}
      {activeTab === 'events' && (
        <div className="glass-panel" style={{ padding: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <h3 style={{ fontSize: '1.08rem', fontWeight: '700', margin: 0 }}>
                Grouped by LM Alert Event Id ({filteredEventGroups.length.toLocaleString()} Events)
              </h3>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                Click any row to inspect the full trigger-by-trigger timeline, intervals, and duration progression for that Event ID
              </p>
            </div>

            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {[
                { id: 'ALL', label: `All (${analysis.eventGroups.length})` },
                { id: 'RAPID', label: `Rapid Glitches (${analysis.summary.rapidAnomalyEvents})` },
                { id: 'CHRONIC', label: `Chronic (${analysis.summary.chronicEvents})` },
                { id: 'RECURRING', label: `Recurring (${analysis.summary.multiTriggerEvents})` },
                { id: 'SINGLE', label: `Single (${analysis.eventGroups.length - analysis.summary.multiTriggerEvents})` }
              ].map(pill => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => { setEventStatusFilter(pill.id); setEventPage(1); }}
                  style={{
                    padding: '5px 11px',
                    borderRadius: '999px',
                    border: eventStatusFilter === pill.id ? '1px solid var(--accent-primary)' : '1px solid var(--border-color)',
                    background: eventStatusFilter === pill.id ? 'var(--accent-primary-light)' : 'var(--bg-input)',
                    color: eventStatusFilter === pill.id ? 'var(--accent-primary)' : 'var(--text-muted)',
                    fontSize: '0.78rem',
                    fontWeight: '700',
                    cursor: 'pointer'
                  }}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          <div className="table-container" style={{ marginTop: 0, maxHeight: '600px', overflow: 'auto' }}>
            <table>
              <thead>
                <tr>
                  <th style={{ textAlign: 'center' }}>Sr. No.</th>
                  <th onClick={() => toggleEventSort('eventId')} style={{ cursor: 'pointer' }}>
                    LM Alert Event ID <ArrowUpDown size={12} style={{ verticalAlign: 'middle' }} />
                  </th>
                  <th>Alert Type</th>
                  <th onClick={() => toggleEventSort('district')} style={{ cursor: 'pointer' }}>
                    District Name <ArrowUpDown size={12} style={{ verticalAlign: 'middle' }} />
                  </th>
                  <th onClick={() => toggleEventSort('vehicleNo')} style={{ cursor: 'pointer' }}>
                    Vehicle Number <ArrowUpDown size={12} style={{ verticalAlign: 'middle' }} />
                  </th>
                  <th onClick={() => toggleEventSort('triggerCount')} style={{ cursor: 'pointer', textAlign: 'right' }}>
                    Total Times Triggered <ArrowUpDown size={12} style={{ verticalAlign: 'middle' }} />
                  </th>
                  <th onClick={() => toggleEventSort('rapidCount')} style={{ cursor: 'pointer', textAlign: 'center' }}>
                    Rapid Re-Triggers (&lt;5 Min) <ArrowUpDown size={12} style={{ verticalAlign: 'middle' }} />
                  </th>
                  <th onClick={() => toggleEventSort('medianGapMins')} style={{ cursor: 'pointer', textAlign: 'center' }}>
                    Typical Repeat Gap <ArrowUpDown size={12} style={{ verticalAlign: 'middle' }} />
                  </th>
                  <th style={{ textAlign: 'center' }}>First Trigger Duration</th>
                  <th onClick={() => toggleEventSort('maxDurationMins')} style={{ cursor: 'pointer', textAlign: 'center' }}>
                    Longest Duration <ArrowUpDown size={12} style={{ verticalAlign: 'middle' }} />
                  </th>
                  <th>First Trigger Date &amp; Time</th>
                  <th>Last Trigger Date &amp; Time</th>
                  <th style={{ textAlign: 'center' }}>Alert Behavior Status</th>
                  <th style={{ textAlign: 'center' }}>View History</th>
                </tr>
              </thead>
              <tbody>
                {pagedEvents.map((e, idx) => {
                  const badge = STATUS_BADGE[e.statusFlag] || STATUS_BADGE['Single Trigger'];
                  return (
                    <tr
                      key={e.key}
                      className="table-row-hover"
                      style={{ cursor: 'pointer' }}
                      onClick={() => setSelectedEventModal(e)}
                    >
                      <td style={{ textAlign: 'center', color: 'var(--text-dim)' }}>{(safeEventPage - 1) * PAGE_SIZE + idx + 1}</td>
                      <td style={{ fontFamily: 'JetBrains Mono, monospace', fontWeight: '700', color: '#1D4ED8' }}>{e.eventId}</td>
                      <td>
                        <span style={{ fontSize: '0.78rem', fontWeight: '700', color: e.alertColor }}>{e.alertShort}</span>
                      </td>
                      <td style={{ fontWeight: '600' }}>{e.district}</td>
                      <td style={{ fontFamily: 'JetBrains Mono, monospace', fontWeight: '600', fontSize: '0.82rem' }}>{e.vehicleNo}</td>
                      <td style={{ textAlign: 'right', fontWeight: '800' }}>{e.triggerCount}</td>
                      <td style={{ textAlign: 'center' }}>
                        {e.rapidCount > 0 ? (
                          <span style={{ padding: '2px 7px', borderRadius: '6px', background: 'rgba(239,68,68,0.14)', color: '#B91C1C', fontWeight: '700', fontSize: '0.76rem' }}>
                            {e.rapidCount}
                          </span>
                        ) : (
                          <span style={{ color: 'var(--text-dim)' }}>0</span>
                        )}
                      </td>
                      <td style={{ textAlign: 'center', fontSize: '0.8rem' }}>{e.medianGapMins !== null ? `${e.medianGapMins}m` : '-'}</td>
                      <td style={{ textAlign: 'center', fontSize: '0.8rem' }}>{formatMinsDuration(e.firstDurationMins)}</td>
                      <td style={{ textAlign: 'center', fontWeight: '700', fontSize: '0.82rem' }}>{formatMinsDuration(e.maxDurationMins)}</td>
                      <td style={{ fontSize: '0.76rem', fontFamily: 'JetBrains Mono, monospace', color: 'var(--text-muted)' }}>{e.firstTriggerAt}</td>
                      <td style={{ fontSize: '0.76rem', fontFamily: 'JetBrains Mono, monospace', color: 'var(--text-muted)' }}>{e.lastTriggerAt}</td>
                      <td style={{ textAlign: 'center' }}>
                        <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '0.72rem', fontWeight: '700', background: badge.bg, color: badge.color, border: `1px solid ${badge.border}`, whiteSpace: 'nowrap' }}>
                          {e.statusFlag}
                        </span>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <button
                          type="button"
                          className="btn-secondary"
                          style={{ padding: '4px 8px', fontSize: '0.75rem' }}
                          onClick={(ev) => { ev.stopPropagation(); setSelectedEventModal(e); }}
                        >
                          <Eye size={13} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '14px' }}>
            <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Page {safeEventPage} of {totalEventPages} ({filteredEventGroups.length.toLocaleString()} Event IDs)
            </span>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button type="button" className="btn-secondary" disabled={safeEventPage <= 1} onClick={() => setEventPage(p => Math.max(1, p - 1))} style={{ padding: '5px 10px' }}>
                <ChevronLeft size={15} />
              </button>
              <button type="button" className="btn-secondary" disabled={safeEventPage >= totalEventPages} onClick={() => setEventPage(p => Math.min(totalEventPages, p + 1))} style={{ padding: '5px 10px' }}>
                <ChevronRight size={15} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: DISTRICT HOTSPOTS */}
      {activeTab === 'districts' && (
        <div className="glass-panel" style={{ padding: '20px' }}>
          <h3 style={{ fontSize: '1.08rem', fontWeight: '700', marginBottom: '4px' }}>District-Wise LM Alert Hotspots ({analysis.districtSummary.length})</h3>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '14px' }}>
            Click any district row to filter the entire report to that district
          </p>
          <div className="table-container" style={{ marginTop: 0, maxHeight: '600px', overflow: 'auto' }}>
            <table>
              <thead>
                <tr>
                  <th style={{ textAlign: 'center' }}>Sr. No.</th>
                  <th>District Name</th>
                  <th style={{ textAlign: 'right' }}>Total Alerts Triggered</th>
                  <th style={{ textAlign: 'right' }}>Unique Alert Events</th>
                  <th style={{ textAlign: 'center' }}>Avg. Repeats / Event</th>
                  <th style={{ textAlign: 'center' }}>Vehicles Affected</th>
                  <th style={{ textAlign: 'right' }}>GPS Blackout Alerts</th>
                  <th style={{ textAlign: 'right' }}>Idle / Halt Alerts</th>
                  <th style={{ textAlign: 'right' }}>GPS Disconnection Alerts</th>
                  <th style={{ textAlign: 'right' }}>POI &amp; Load Sensor Alerts</th>
                  <th style={{ textAlign: 'center' }}>Rapid Re-Triggers (&lt;5 Min)</th>
                  <th style={{ textAlign: 'center' }}>Chronic Events (&gt;=10x / &gt;=24h)</th>
                  <th style={{ textAlign: 'center' }}>Longest Alert Duration</th>
                </tr>
              </thead>
              <tbody>
                {analysis.districtSummary.map((d, idx) => (
                  <tr
                    key={d.district}
                    className="table-row-hover"
                    style={{ cursor: 'pointer' }}
                    onClick={() => { setSelectedDistrict(d.district); setActiveTab('events'); setEventPage(1); }}
                  >
                    <td style={{ textAlign: 'center', color: 'var(--text-dim)' }}>{idx + 1}</td>
                    <td style={{ fontWeight: '700' }}>{d.district}</td>
                    <td style={{ textAlign: 'right', fontWeight: '800' }}>{d.totalTriggers.toLocaleString()}</td>
                    <td style={{ textAlign: 'right', fontWeight: '600' }}>{d.uniqueEvents.toLocaleString()}</td>
                    <td style={{ textAlign: 'center', fontWeight: '700', color: '#1D4ED8' }}>{d.repeatRatio}x</td>
                    <td style={{ textAlign: 'center' }}>{d.vehiclesCount}</td>
                    <td style={{ textAlign: 'right', color: '#DC2626', fontWeight: '600' }}>{d.blackoutTriggers.toLocaleString()}</td>
                    <td style={{ textAlign: 'right', color: '#D97706', fontWeight: '600' }}>{d.idleTriggers.toLocaleString()}</td>
                    <td style={{ textAlign: 'right', color: '#7C3AED' }}>{d.disconnectionEvents}</td>
                    <td style={{ textAlign: 'right' }}>{d.poiEvents + d.loadSensorEvents}</td>
                    <td style={{ textAlign: 'center' }}>
                      {d.rapidIntervals > 0 ? (
                        <span style={{ padding: '2px 7px', borderRadius: '6px', background: 'rgba(239,68,68,0.14)', color: '#B91C1C', fontWeight: '700', fontSize: '0.76rem' }}>
                          {d.rapidIntervals}
                        </span>
                      ) : '0'}
                    </td>
                    <td style={{ textAlign: 'center', fontWeight: '600' }}>{d.chronicEvents}</td>
                    <td style={{ textAlign: 'center', fontWeight: '700' }}>{formatMinsDuration(d.maxDurationMins)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: VEHICLE RISK RANKING */}
      {activeTab === 'vehicles' && (
        <div className="glass-panel" style={{ padding: '20px' }}>
          <h3 style={{ fontSize: '1.08rem', fontWeight: '700', marginBottom: '4px' }}>Vehicle Alert Risk Ranking ({analysis.vehicleSummary.length} Vehicles)</h3>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '14px' }}>
            Vehicles ranked by total alert triggers; click any row to filter Event IDs for that vehicle
          </p>
          <div className="table-container" style={{ marginTop: 0, maxHeight: '600px', overflow: 'auto' }}>
            <table>
              <thead>
                <tr>
                  <th style={{ textAlign: 'center' }}>Sr. No.</th>
                  <th>Vehicle Number</th>
                  <th>GPS IMEI Number</th>
                  <th>District Name</th>
                  <th>Godown / Destination</th>
                  <th>Transporter Name</th>
                  <th style={{ textAlign: 'right' }}>Total Alerts Triggered</th>
                  <th style={{ textAlign: 'right' }}>Unique Alert Events</th>
                  <th style={{ textAlign: 'right' }}>GPS Blackout Alerts</th>
                  <th style={{ textAlign: 'right' }}>Idle / Halt Alerts</th>
                  <th style={{ textAlign: 'right' }}>Disconnection Alerts</th>
                  <th style={{ textAlign: 'center' }}>Longest Blackout</th>
                  <th style={{ textAlign: 'center' }}>Longest Idle / Halt</th>
                  <th style={{ textAlign: 'center' }}>Live Trip</th>
                </tr>
              </thead>
              <tbody>
                {analysis.vehicleSummary.slice(0, 300).map((v, idx) => (
                  <tr
                    key={v.vehicleNo}
                    className="table-row-hover"
                    style={{ cursor: 'pointer' }}
                    onClick={() => { setSearchTerm(v.vehicleNo); setActiveTab('events'); setEventPage(1); }}
                  >
                    <td style={{ textAlign: 'center', color: 'var(--text-dim)' }}>{idx + 1}</td>
                    <td style={{ fontFamily: 'JetBrains Mono, monospace', fontWeight: '700', color: '#1D4ED8' }}>{v.vehicleNo}</td>
                    <td style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '0.78rem' }}>{v.imei}</td>
                    <td style={{ fontWeight: '600' }}>{v.district}</td>
                    <td style={{ fontSize: '0.8rem' }}>{v.godown}</td>
                    <td style={{ fontSize: '0.78rem', color: 'var(--text-muted)', maxWidth: '180px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{v.transporter}</td>
                    <td style={{ textAlign: 'right', fontWeight: '800' }}>{v.totalTriggers.toLocaleString()}</td>
                    <td style={{ textAlign: 'right' }}>{v.uniqueEvents}</td>
                    <td style={{ textAlign: 'right', color: '#DC2626', fontWeight: '600' }}>{v.blackoutTriggers}</td>
                    <td style={{ textAlign: 'right', color: '#D97706', fontWeight: '600' }}>{v.idleTriggers}</td>
                    <td style={{ textAlign: 'right', color: '#7C3AED' }}>{v.disconnectionEvents}</td>
                    <td style={{ textAlign: 'center', fontWeight: '700' }}>{formatMinsDuration(v.maxBlackoutMins)}</td>
                    <td style={{ textAlign: 'center', fontWeight: '700' }}>{formatMinsDuration(v.maxIdleMins)}</td>
                    <td style={{ textAlign: 'center' }}>
                      {v.tripLink ? (
                        <a href={v.tripLink} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} style={{ color: '#2563EB' }} title="Open FarEye Trip">
                          <ExternalLink size={14} />
                        </a>
                      ) : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: RAW ALERT TRIGGERS */}
      {activeTab === 'raw' && (
        <div className="glass-panel" style={{ padding: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <h3 style={{ fontSize: '1.05rem', fontWeight: '700', margin: 0 }}>Cleaned Alert Trigger Rows ({filteredRows.length.toLocaleString()})</h3>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                Blank child notification rows collapsed and Excel formulas stripped automatically
              </p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button type="button" className="btn-secondary" disabled={safeRawPage <= 1} onClick={() => setRawPage(p => Math.max(1, p - 1))} style={{ padding: '5px 10px' }}>
                <ChevronLeft size={15} />
              </button>
              <span style={{ fontSize: '0.84rem', fontWeight: '600' }}>Page {safeRawPage} / {totalRawPages}</span>
              <button type="button" className="btn-secondary" disabled={safeRawPage >= totalRawPages} onClick={() => setRawPage(p => Math.min(totalRawPages, p + 1))} style={{ padding: '5px 10px' }}>
                <ChevronRight size={15} />
              </button>
            </div>
          </div>
          <div className="table-container" style={{ marginTop: 0, maxHeight: '580px', overflow: 'auto' }}>
            <table>
              <thead>
                <tr>
                  <th style={{ textAlign: 'center' }}>Sr. No.</th>
                  <th>Alert Reference Number</th>
                  <th>LM Alert Event ID</th>
                  <th>Alert Type</th>
                  <th>Subscription ID</th>
                  <th>Alert Trigger Date &amp; Time</th>
                  <th>District Name</th>
                  <th>Godown / Destination</th>
                  <th>Vehicle Number</th>
                  <th style={{ textAlign: 'center' }}>Alert Duration</th>
                  <th>Vehicle Location / Landmark</th>
                </tr>
              </thead>
              <tbody>
                {pagedRawRows.map((r, idx) => (
                  <tr key={r.id} className="table-row-hover">
                    <td style={{ textAlign: 'center', color: 'var(--text-dim)' }}>{(safeRawPage - 1) * PAGE_SIZE + idx + 1}</td>
                    <td style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '0.76rem' }}>{r.refNo}</td>
                    <td style={{ fontFamily: 'JetBrains Mono, monospace', fontWeight: '700', color: '#1D4ED8' }}>{r.eventId}</td>
                    <td style={{ fontWeight: '600', fontSize: '0.8rem', color: getAlertMeta(r.alertType).color }}>{getAlertMeta(r.alertType).shortLabel}</td>
                    <td style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '0.78rem' }}>{r.subscriptionId}</td>
                    <td style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '0.78rem' }}>{r.displayDateTime || r.createdAt}</td>
                    <td style={{ fontWeight: '600' }}>{r.district}</td>
                    <td style={{ fontSize: '0.8rem' }}>{r.godown}</td>
                    <td style={{ fontFamily: 'JetBrains Mono, monospace', fontWeight: '600', fontSize: '0.8rem' }}>{r.vehicleNo}</td>
                    <td style={{ textAlign: 'center', fontWeight: '700' }}>{formatMinsDuration(r.effectiveDurationMins)}</td>
                    <td style={{ fontSize: '0.76rem', color: 'var(--text-muted)', maxWidth: '240px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={r.landmark}>{r.landmark || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Event ID Trigger Timeline Modal (Portaled to document.body) */}
      {selectedEventModal && createPortal(
        <div
          onClick={() => setSelectedEventModal(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.72)',
            backdropFilter: 'blur(5px)',
            zIndex: 99990,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '18px'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: 'min(94vw, 980px)',
              maxHeight: '88vh',
              background: '#FFFFFF',
              borderRadius: '16px',
              border: '1px solid var(--border-color)',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.45)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden'
            }}
          >
            <div style={{ padding: '16px 22px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', background: '#F8FAFC' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: '800', padding: '3px 9px', borderRadius: '999px', background: getAlertMeta(selectedEventModal.alertType).bg, color: selectedEventModal.alertColor }}>
                    {selectedEventModal.alertLabel} (Sub {selectedEventModal.subscriptionId})
                  </span>
                  <span style={{ fontFamily: 'JetBrains Mono, monospace', fontWeight: '800', fontSize: '0.95rem', color: '#1D4ED8' }}>
                    Event ID: {selectedEventModal.eventId}
                  </span>
                  <span style={{ fontSize: '0.76rem', fontWeight: '700', padding: '2px 8px', borderRadius: '999px', ...(STATUS_BADGE[selectedEventModal.statusFlag] || STATUS_BADGE['Single Trigger']) }}>
                    {selectedEventModal.statusFlag}
                  </span>
                </div>
                <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: '6px' }}>
                  Vehicle: <strong>{selectedEventModal.vehicleNo}</strong> (IMEI: <code>{selectedEventModal.imei}</code>) • District: <strong>{selectedEventModal.district}</strong> • Godown: <strong>{selectedEventModal.godown}</strong>
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-dim)', marginTop: '2px' }}>
                  Transporter: {selectedEventModal.transporter} • Driver: {selectedEventModal.driverName} ({selectedEventModal.driverPhone})
                  {selectedEventModal.poiName ? ` • POI: ${selectedEventModal.poiName}` : ''}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
                {selectedEventModal.tripLink && (
                  <a
                    href={selectedEventModal.tripLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary"
                    style={{ fontSize: '0.8rem', padding: '6px 11px', textDecoration: 'none' }}
                  >
                    <ExternalLink size={13} /> Live Trip
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedEventModal(null)}
                  className="btn-secondary"
                  style={{ padding: '6px 9px' }}
                >
                  <X size={17} />
                </button>
              </div>
            </div>

            <div style={{ padding: '12px 22px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: '10px', borderBottom: '1px solid var(--border-subtle)' }}>
              <div style={{ padding: '8px 10px', borderRadius: '8px', background: '#F8FAFC' }}>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', fontWeight: '700' }}>TIMES TRIGGERED</div>
                <div style={{ fontSize: '1.2rem', fontWeight: '800' }}>{selectedEventModal.triggerCount}</div>
              </div>
              <div style={{ padding: '8px 10px', borderRadius: '8px', background: '#F8FAFC' }}>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', fontWeight: '700' }}>TOTAL ACTIVE SPAN</div>
                <div style={{ fontSize: '1.2rem', fontWeight: '800' }}>{formatMinsDuration(selectedEventModal.spanMins)}</div>
              </div>
              <div style={{ padding: '8px 10px', borderRadius: '8px', background: '#F8FAFC' }}>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', fontWeight: '700' }}>TYPICAL / SHORTEST GAP</div>
                <div style={{ fontSize: '1.2rem', fontWeight: '800' }}>
                  {selectedEventModal.medianGapMins !== null ? `${selectedEventModal.medianGapMins}m` : '-'} / {selectedEventModal.minGapMins !== null ? `${selectedEventModal.minGapMins}m` : '-'}
                </div>
              </div>
              <div style={{ padding: '8px 10px', borderRadius: '8px', background: '#F8FAFC' }}>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', fontWeight: '700' }}>FIRST → LONGEST DURATION</div>
                <div style={{ fontSize: '1.2rem', fontWeight: '800' }}>
                  {formatMinsDuration(selectedEventModal.firstDurationMins)} → {formatMinsDuration(selectedEventModal.maxDurationMins)}
                </div>
              </div>
              <div style={{ padding: '8px 10px', borderRadius: '8px', background: selectedEventModal.rapidCount > 0 ? 'rgba(239,68,68,0.08)' : '#F8FAFC' }}>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', fontWeight: '700' }}>RAPID RE-TRIGGERS (&lt;5M)</div>
                <div style={{ fontSize: '1.2rem', fontWeight: '800', color: selectedEventModal.rapidCount > 0 ? '#B91C1C' : '#047857' }}>
                  {selectedEventModal.rapidCount}
                </div>
              </div>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', padding: '14px 22px' }}>
              <div className="table-container" style={{ marginTop: 0 }}>
                <table>
                  <thead>
                    <tr>
                      <th style={{ textAlign: 'center' }}>Trigger #</th>
                      <th>Alert Reference Number</th>
                      <th>Triggered Date &amp; Time</th>
                      <th style={{ textAlign: 'center' }}>Time Gap Since Previous Trigger</th>
                      <th style={{ textAlign: 'center' }}>Reported Alert Duration</th>
                      <th>Vehicle Location / Landmark</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedEventModal.triggers.map((t, idx) => {
                      const isRapid = t.gapFromPrevMins !== null && t.gapFromPrevMins < 5;
                      return (
                        <tr key={`${t.refNo}_${idx}`}>
                          <td style={{ textAlign: 'center', fontWeight: '700', color: 'var(--text-dim)' }}>{idx + 1}</td>
                          <td style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '0.78rem' }}>{t.refNo}</td>
                          <td style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '0.8rem', fontWeight: '600' }}>{t.displayDateTime}</td>
                          <td style={{ textAlign: 'center' }}>
                            {t.gapFromPrevMins === null ? (
                              <span style={{ fontSize: '0.75rem', color: 'var(--text-dim)' }}>Initial</span>
                            ) : (
                              <span style={{
                                padding: '2px 7px',
                                borderRadius: '6px',
                                fontSize: '0.76rem',
                                fontWeight: '700',
                                background: isRapid ? 'rgba(239,68,68,0.14)' : 'rgba(16,185,129,0.12)',
                                color: isRapid ? '#B91C1C' : '#047857'
                              }}>
                                +{t.gapFromPrevMins}m {isRapid ? '(RAPID)' : ''}
                              </span>
                            )}
                          </td>
                          <td style={{ textAlign: 'center', fontWeight: '700' }}>{formatMinsDuration(t.durationMins)}</td>
                          <td style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{t.landmark || '-'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

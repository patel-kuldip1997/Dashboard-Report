import React, { useState, useMemo } from 'react';
import {
  Activity,
  Users,
  Building2,
  Calendar,
  Clock,
  ShieldAlert,
  FileDown,
  Download,
  Search,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Monitor,
  Smartphone,
  Globe,
  Copy,
  Check,
  ChevronLeft,
  ChevronRight,
  X,
  Eye,
  BarChart3,
  Grid,
  Shield,
  List,
  ArrowUpDown
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  BarChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  Cell,
  PieChart,
  Pie
} from 'recharts';
import { analyzeLoginActivity, formatDisplayDate } from '../utils/loginActivityProcessor';
import { exportLoginActivityExcel, exportLoginActivityPDF } from '../utils/loginActivityExports';

const TIER_STYLES = {
  Regular: { bg: 'rgba(16, 185, 129, 0.14)', color: '#047857', border: 'rgba(16, 185, 129, 0.35)' },
  Moderate: { bg: 'rgba(245, 158, 11, 0.14)', color: '#B45309', border: 'rgba(245, 158, 11, 0.35)' },
  Irregular: { bg: 'rgba(239, 68, 68, 0.14)', color: '#B91C1C', border: 'rgba(239, 68, 68, 0.35)' }
};

const OS_COLORS = ['#2563EB', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899', '#64748B'];

export default function LoginActivityDashboard({ data = [], reportTitle = 'Login Activity Report' }) {
  const [activeTab, setActiveTab] = useState('overview');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [selectedDistrict, setSelectedDistrict] = useState('ALL');
  const [complianceFilter, setComplianceFilter] = useState('ALL');
  const [activityFilter, setActivityFilter] = useState('ALL');
  const [osFilter, setOsFilter] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [matrixShowOnlyGaps, setMatrixShowOnlyGaps] = useState(false);

  const [sortField, setSortField] = useState('compliancePct');
  const [sortDir, setSortDir] = useState('desc');
  const [selectedDistrictModal, setSelectedDistrictModal] = useState(null);
  const [copiedBrief, setCopiedBrief] = useState(false);

  const [logPage, setLogPage] = useState(1);
  const LOGS_PER_PAGE = 50;

  // Unique options from raw data
  const filterOptions = useMemo(() => {
    const dists = new Set();
    const dates = new Set();
    for (const r of data) {
      if (r.district) dists.add(r.district);
      if (r.date && /^\d{4}-\d{2}-\d{2}$/.test(r.date)) dates.add(r.date);
    }
    const sortedDates = Array.from(dates).sort();
    return {
      districts: Array.from(dists).sort(),
      minDate: sortedDates[0] || '',
      maxDate: sortedDates[sortedDates.length - 1] || ''
    };
  }, [data]);

  // Base filtered rows (before compliance tier filter, because compliance tier is computed per district)
  const baseFilteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return data.filter(r => {
      if (dateFrom && r.date && r.date < dateFrom) return false;
      if (dateTo && r.date && r.date > dateTo) return false;
      if (selectedDistrict !== 'ALL' && r.district !== selectedDistrict) return false;
      if (activityFilter !== 'ALL' && r.activityType !== activityFilter) return false;
      if (osFilter === 'Mobile' && r.deviceType !== 'Mobile') return false;
      else if (osFilter !== 'ALL' && osFilter !== 'Mobile' && r.os !== osFilter) return false;
      if (q) {
        const hit =
          (r.district && r.district.toLowerCase().includes(q)) ||
          (r.fieldExecutive && r.fieldExecutive.toLowerCase().includes(q)) ||
          (r.ipAddress && r.ipAddress.toLowerCase().includes(q)) ||
          (r.branchCode && String(r.branchCode).toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });
  }, [data, dateFrom, dateTo, selectedDistrict, activityFilter, osFilter, searchTerm]);

  // Run analytics on baseFilteredRows
  const analysis = useMemo(() => {
    return analyzeLoginActivity(baseFilteredRows, {
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined
    });
  }, [baseFilteredRows, dateFrom, dateTo]);

  // Apply compliance tier filter to district list & matrix
  const filteredDistrictStats = useMemo(() => {
    let list = [...analysis.districtStats];
    if (complianceFilter !== 'ALL') {
      list = list.filter(d => d.complianceTier === complianceFilter);
    }
    list.sort((a, b) => {
      const av = a[sortField];
      const bv = b[sortField];
      if (typeof av === 'string' && typeof bv === 'string') {
        return sortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      const an = av ?? -1;
      const bn = bv ?? -1;
      return sortDir === 'asc' ? an - bn : bn - an;
    });
    return list;
  }, [analysis.districtStats, complianceFilter, sortField, sortDir]);

  const filteredMatrixRows = useMemo(() => {
    let rows = analysis.attendanceMatrix.rows;
    if (complianceFilter !== 'ALL') {
      rows = rows.filter(r => r.complianceTier === complianceFilter);
    }
    if (matrixShowOnlyGaps) {
      rows = rows.filter(r => r.missedDays > 0 && r.complianceTier !== 'Regular');
    }
    return rows;
  }, [analysis.attendanceMatrix.rows, complianceFilter, matrixShowOnlyGaps]);

  const legacyDistrictSummary = useMemo(() => {
    return analysis.districtStats
      .filter(d => d.legacyBrowserEvents > 0)
      .sort((a, b) => b.legacyBrowserEvents - a.legacyBrowserEvents);
  }, [analysis.districtStats]);

  const topBottomDistricts = useMemo(() => {
    const sorted = [...analysis.districtStats].sort((a, b) => b.compliancePct - a.compliancePct || b.loginCount - a.loginCount);
    return {
      top: sorted.slice(0, 8),
      bottom: [...sorted].reverse().slice(0, 8)
    };
  }, [analysis.districtStats]);

  // Drill-down details for selected district modal
  const districtModalDetails = useMemo(() => {
    if (!selectedDistrictModal) return null;
    const distRows = baseFilteredRows
      .filter(r => r.district === selectedDistrictModal.district)
      .sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0));
    const ipCounts = new Map();
    distRows.forEach(r => {
      if (r.ipAddress && r.ipAddress !== '-') {
        ipCounts.set(r.ipAddress, (ipCounts.get(r.ipAddress) || 0) + 1);
      }
    });
    const topIps = Array.from(ipCounts.entries())
      .map(([ip, count]) => ({ ip, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
    return { distRows, topIps };
  }, [selectedDistrictModal, baseFilteredRows]);

  // Paginated raw logs
  const totalLogPages = Math.max(1, Math.ceil(baseFilteredRows.length / LOGS_PER_PAGE));
  const safeLogPage = Math.min(logPage, totalLogPages);
  const paginatedLogs = useMemo(() => {
    const start = (safeLogPage - 1) * LOGS_PER_PAGE;
    return baseFilteredRows.slice(start, start + LOGS_PER_PAGE);
  }, [baseFilteredRows, safeLogPage]);

  const filterNote = useMemo(() => {
    const parts = [];
    if (dateFrom || dateTo) parts.push(`Dates: ${dateFrom || filterOptions.minDate} to ${dateTo || filterOptions.maxDate}`);
    if (selectedDistrict !== 'ALL') parts.push(`District: ${selectedDistrict}`);
    if (complianceFilter !== 'ALL') parts.push(`Compliance: ${complianceFilter}`);
    if (activityFilter !== 'ALL') parts.push(`Activity: ${activityFilter}`);
    if (osFilter !== 'ALL') parts.push(`OS: ${osFilter}`);
    if (searchTerm.trim()) parts.push(`Search: "${searchTerm.trim()}"`);
    return parts.join(' | ');
  }, [dateFrom, dateTo, selectedDistrict, complianceFilter, activityFilter, osFilter, searchTerm, filterOptions]);

  const handleResetFilters = () => {
    setDateFrom('');
    setDateTo('');
    setSelectedDistrict('ALL');
    setComplianceFilter('ALL');
    setActivityFilter('ALL');
    setOsFilter('ALL');
    setSearchTerm('');
    setLogPage(1);
  };

  const toggleSort = (field) => {
    if (sortField === field) {
      setSortDir(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'district' || field === 'branchCode' ? 'asc' : 'desc');
    }
  };

  const handleCopyBriefing = async () => {
    const { summary, insights, districtStats } = analysis;
    const irregularList = districtStats
      .filter(d => d.complianceTier === 'Irregular')
      .map(d => `- ${d.district}: ${d.activeDays}/${d.totalPeriodDays} days (${d.compliancePct}%), ${d.loginCount} logins`)
      .join('\n');

    const text = [
      `GSCSCL - DISTRICT LOGIN ACTIVITY BRIEFING`,
      `Period: ${summary.displayStartDate} to ${summary.displayEndDate} (${summary.totalPeriodDays} Days)`,
      `Total Logins: ${summary.totalLogins.toLocaleString()} | Logouts: ${summary.totalLogouts.toLocaleString()} (${summary.logoutRatioPct}%)`,
      `Active Districts: ${summary.activeDistricts} | Regular (>=75%): ${summary.regularDistricts} | Moderate (45-74%): ${summary.moderateDistricts} | Irregular (<45%): ${summary.irregularDistricts}`,
      ``,
      `KEY OBSERVATIONS:`,
      ...insights.map((ins, i) => `${i + 1}. ${ins.title}: ${ins.text}`),
      irregularList ? `\nDISTRICTS NEEDING FOLLOW-UP (<45% Active Days):\n${irregularList}` : ''
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopiedBrief(true);
      setTimeout(() => setCopiedBrief(false), 2500);
    } catch {
      // Fallback ignored
    }
  };

  if (!data || data.length === 0) return null;

  const { summary } = analysis;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* Officer Filter & Export Command Bar */}
      <div className="glass-panel" style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--accent-primary)', background: 'var(--accent-primary-light)', padding: '4px 10px', borderRadius: '999px' }}>
              Gov. of Gujarat Review Ready
            </span>
            <span style={{ fontSize: '0.88rem', color: 'var(--text-muted)', fontWeight: '500' }}>
              Period: <strong>{summary.displayStartDate}</strong> to <strong>{summary.displayEndDate}</strong> ({summary.totalPeriodDays} days) • Showing <strong>{baseFilteredRows.length.toLocaleString()}</strong> of {data.length.toLocaleString()} logs
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-secondary"
              onClick={handleCopyBriefing}
              style={{ padding: '7px 12px', fontSize: '0.82rem' }}
              title="Copy concise executive briefing text for WhatsApp / Email / Meeting Notes"
            >
              {copiedBrief ? <Check size={14} color="#10B981" /> : <Copy size={14} />}
              <span>{copiedBrief ? 'Brief Copied!' : 'Copy Brief'}</span>
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => exportLoginActivityPDF(analysis, reportTitle, { mode: 'executive', orientation: 'landscape', filterNote })}
              style={{ padding: '7px 12px', fontSize: '0.82rem' }}
              title="Download Official Executive Summary & District Compliance PDF"
            >
              <FileDown size={14} />
              <span>Gov. Brief PDF</span>
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => exportLoginActivityPDF(analysis, reportTitle, { mode: 'matrix', orientation: 'landscape', filterNote })}
              style={{ padding: '7px 12px', fontSize: '0.82rem' }}
              title="Download District x Date Attendance Matrix PDF"
            >
              <Grid size={14} />
              <span>Matrix PDF</span>
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => exportLoginActivityPDF(analysis, reportTitle, { mode: 'security', orientation: 'landscape', filterNote })}
              style={{ padding: '7px 12px', fontSize: '0.82rem' }}
              title="Download IT Security, Shared IP & Odd-Hours Audit PDF"
            >
              <ShieldAlert size={14} />
              <span>Security PDF</span>
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={() => exportLoginActivityExcel(analysis, baseFilteredRows, reportTitle, filterNote)}
              style={{ padding: '7px 14px', fontSize: '0.82rem' }}
              title="Export 6-Sheet Multi-Tab Excel Workbook"
            >
              <Download size={14} />
              <span>Full Excel (6 Sheets)</span>
            </button>
          </div>
        </div>

        {/* Filter Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)' }}>
          <div style={{ position: 'relative', minWidth: '200px', flex: '1 1 200px' }}>
            <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)' }} />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => { setSearchTerm(e.target.value); setLogPage(1); }}
              placeholder="Search district, executive, IP..."
              style={{ width: '100%', padding: '7px 10px 7px 32px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-main)', fontSize: '0.84rem', outline: 'none' }}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Calendar size={14} color="var(--text-dim)" />
            <input
              type="date"
              value={dateFrom}
              min={filterOptions.minDate}
              max={filterOptions.maxDate}
              onChange={(e) => { setDateFrom(e.target.value); setLogPage(1); }}
              style={{ padding: '6px 8px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-main)', fontSize: '0.82rem' }}
              title="From Date"
            />
            <span style={{ color: 'var(--text-dim)', fontSize: '0.8rem' }}>to</span>
            <input
              type="date"
              value={dateTo}
              min={filterOptions.minDate}
              max={filterOptions.maxDate}
              onChange={(e) => { setDateTo(e.target.value); setLogPage(1); }}
              style={{ padding: '6px 8px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-main)', fontSize: '0.82rem' }}
              title="To Date"
            />
          </div>

          <select
            value={selectedDistrict}
            onChange={(e) => { setSelectedDistrict(e.target.value); setLogPage(1); }}
            style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-main)', fontSize: '0.83rem' }}
          >
            <option value="ALL">All Districts ({filterOptions.districts.length})</option>
            {filterOptions.districts.map(d => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>

          <select
            value={complianceFilter}
            onChange={(e) => setComplianceFilter(e.target.value)}
            style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-main)', fontSize: '0.83rem' }}
          >
            <option value="ALL">All Attendance Tiers</option>
            <option value="Regular">Regular (&gt;=75% Days)</option>
            <option value="Moderate">Moderate (45–74% Days)</option>
            <option value="Irregular">Irregular (&lt;45% Days)</option>
          </select>

          <select
            value={activityFilter}
            onChange={(e) => { setActivityFilter(e.target.value); setLogPage(1); }}
            style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-main)', fontSize: '0.83rem' }}
          >
            <option value="ALL">All Events (Login + Logout)</option>
            <option value="LOGIN">LOGIN Only</option>
            <option value="LOGOUT">LOGOUT Only</option>
          </select>

          <select
            value={osFilter}
            onChange={(e) => { setOsFilter(e.target.value); setLogPage(1); }}
            style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-main)', fontSize: '0.83rem' }}
          >
            <option value="ALL">All Devices / OS</option>
            <option value="Windows">Windows</option>
            <option value="Linux">Linux</option>
            <option value="Mobile">Mobile (iOS + Android)</option>
            <option value="iOS">iOS Only</option>
            <option value="Android">Android Only</option>
          </select>

          {(dateFrom || dateTo || selectedDistrict !== 'ALL' || complianceFilter !== 'ALL' || activityFilter !== 'ALL' || osFilter !== 'ALL' || searchTerm) && (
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

      {/* Executive KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: '14px' }}>
        <div
          className="glass-panel"
          style={{ padding: '18px', borderLeft: '4px solid #2563EB', cursor: 'pointer' }}
          onClick={() => setActiveTab('overview')}
          title="View Overview & Trends"
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '0.74rem', fontWeight: '700', color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Total Logins</span>
            <Activity size={16} color="#2563EB" />
          </div>
          <div style={{ fontSize: '1.85rem', fontWeight: '700', fontFamily: 'Outfit, sans-serif', color: 'var(--text-main)', lineHeight: 1.1 }}>
            {summary.totalLogins.toLocaleString()}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '6px' }}>
            {summary.totalLogouts.toLocaleString()} logouts • {summary.avgDailyLogins}/day avg
          </div>
        </div>

        <div
          className="glass-panel"
          style={{ padding: '18px', borderLeft: '4px solid #0EA5E9', cursor: 'pointer' }}
          onClick={() => setActiveTab('compliance')}
          title="View All Districts Compliance"
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '0.74rem', fontWeight: '700', color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Active Districts</span>
            <Building2 size={16} color="#0EA5E9" />
          </div>
          <div style={{ fontSize: '1.85rem', fontWeight: '700', fontFamily: 'Outfit, sans-serif', color: 'var(--text-main)', lineHeight: 1.1 }}>
            {summary.activeDistricts}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '6px' }}>
            Avg Attendance: <strong>{summary.avgCompliancePct}%</strong> ({summary.activeUsers} users)
          </div>
        </div>

        <div
          className="glass-panel"
          style={{ padding: '18px', borderLeft: '4px solid #10B981', cursor: 'pointer' }}
          onClick={() => { setComplianceFilter(complianceFilter === 'Regular' ? 'ALL' : 'Regular'); setActiveTab('compliance'); }}
          title="Click to filter Regular districts (>=75% active days)"
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '0.74rem', fontWeight: '700', color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Regular (&gt;=75%)</span>
            <CheckCircle2 size={16} color="#10B981" />
          </div>
          <div style={{ fontSize: '1.85rem', fontWeight: '700', fontFamily: 'Outfit, sans-serif', color: '#047857', lineHeight: 1.1 }}>
            {summary.regularDistricts}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '6px' }}>
            {summary.moderateDistricts} Moderate (45–74%)
          </div>
        </div>

        <div
          className="glass-panel"
          style={{ padding: '18px', borderLeft: '4px solid #EF4444', cursor: 'pointer' }}
          onClick={() => { setComplianceFilter(complianceFilter === 'Irregular' ? 'ALL' : 'Irregular'); setActiveTab('compliance'); }}
          title="Click to filter Irregular / Low Activity districts (<45% active days)"
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '0.74rem', fontWeight: '700', color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Irregular (&lt;45%)</span>
            <AlertTriangle size={16} color="#EF4444" />
          </div>
          <div style={{ fontSize: '1.85rem', fontWeight: '700', fontFamily: 'Outfit, sans-serif', color: '#B91C1C', lineHeight: 1.1 }}>
            {summary.irregularDistricts}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '6px' }}>
            Districts needing review/follow-up
          </div>
        </div>

        <div
          className="glass-panel"
          style={{ padding: '18px', borderLeft: '4px solid #F59E0B', cursor: 'pointer' }}
          onClick={() => setActiveTab('overview')}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '0.74rem', fontWeight: '700', color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Avg Session</span>
            <Clock size={16} color="#F59E0B" />
          </div>
          <div style={{ fontSize: '1.85rem', fontWeight: '700', fontFamily: 'Outfit, sans-serif', color: 'var(--text-main)', lineHeight: 1.1 }}>
            {summary.avgSessionMins}m
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '6px' }}>
            Logout rate: {summary.logoutRatioPct}% • Peak {summary.peakHourLabel.split(' ')[0]}
          </div>
        </div>

        <div
          className="glass-panel"
          style={{ padding: '18px', borderLeft: '4px solid #8B5CF6', cursor: 'pointer' }}
          onClick={() => setActiveTab('security')}
          title="Click to inspect Shared IPs, After-Hours & Legacy Devices"
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '0.74rem', fontWeight: '700', color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Audit Signals</span>
            <ShieldAlert size={16} color="#8B5CF6" />
          </div>
          <div style={{ fontSize: '1.85rem', fontWeight: '700', fontFamily: 'Outfit, sans-serif', color: '#6D28D9', lineHeight: 1.1 }}>
            {summary.sharedIpsCount} IPs
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '6px' }}>
            {summary.afterHoursLogins} odd-hr • {summary.sundayLogins} Sun • {summary.legacyBrowserEvents} old Chrome
          </div>
        </div>
      </div>

      {/* Automated Executive Briefing Panel */}
      {analysis.insights.length > 0 && (
        <div className="glass-panel" style={{ padding: '16px 20px', background: 'linear-gradient(135deg, rgba(255,255,255,0.96) 0%, rgba(255,247,237,0.72) 100%)', borderColor: 'rgba(255, 91, 0, 0.22)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Users size={18} color="var(--accent-primary)" />
              <h3 style={{ fontSize: '1rem', fontWeight: '700', margin: 0 }}>Executive Briefing — Summary for Government Officers</h3>
            </div>
            <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)', fontWeight: '500' }}>
              Office Hours (09:00–20:00): <strong>{summary.officeHoursPct}%</strong> • Unique IPs: <strong>{summary.uniqueIps.toLocaleString()}</strong>
            </span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '10px' }}>
            {analysis.insights.map(ins => (
              <div
                key={ins.id}
                style={{
                  padding: '10px 12px',
                  borderRadius: '10px',
                  background: 'rgba(255, 255, 255, 0.85)',
                  border: '1px solid var(--border-color)',
                  fontSize: '0.82rem',
                  lineHeight: 1.45
                }}
              >
                <div style={{ fontWeight: '700', color: 'var(--text-main)', marginBottom: '3px' }}>{ins.title}</div>
                <div style={{ color: 'var(--text-muted)' }}>{ins.text}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sub-Navigation Tabs */}
      <div className="glass-panel" style={{ padding: '8px 12px', display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
        {[
          { id: 'overview', label: 'Overview & Trends', icon: BarChart3 },
          { id: 'compliance', label: `District Compliance (${filteredDistrictStats.length})`, icon: Building2 },
          { id: 'matrix', label: `Attendance Matrix (${analysis.attendanceMatrix.dates.length} Days)`, icon: Grid },
          { id: 'security', label: `IP & Security Audit (${analysis.sharedIps.length} Shared IPs)`, icon: Shield },
          { id: 'logs', label: `Activity Logs (${baseFilteredRows.length.toLocaleString()})`, icon: List }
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
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
            >
              <IconComp size={15} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW & TRENDS */}
      {activeTab === 'overview' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {/* Daily Trend + Hourly Pattern */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '18px' }}>
            <div className="glass-panel" style={{ padding: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <div>
                  <h4 style={{ fontSize: '1rem', fontWeight: '700', margin: 0 }}>Daily Logins & Active Districts Trend</h4>
                  <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                    Bars = Daily Logins / Logouts • Line = Districts Active That Day
                  </p>
                </div>
              </div>
              <div style={{ width: '100%', height: 290 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={analysis.dailyTrend} margin={{ top: 10, right: 12, left: -12, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" />
                    <XAxis dataKey="shortDate" tick={{ fontSize: 11, fill: '#64748B' }} interval="preserveStartEnd" />
                    <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#64748B' }} />
                    <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: '#10B981' }} />
                    <Tooltip
                      contentStyle={{ background: '#0F172A', border: 'none', borderRadius: '8px', color: '#F8FAFC', fontSize: '12px' }}
                      labelFormatter={(label, payload) => {
                        const item = payload?.[0]?.payload;
                        return item ? `${item.displayDate} (${item.dayName})` : label;
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar yAxisId="left" dataKey="logins" name="Logins" fill="#2563EB" radius={[3, 3, 0, 0]} />
                    <Bar yAxisId="left" dataKey="logouts" name="Logouts" fill="#94A3B8" radius={[3, 3, 0, 0]} />
                    <Line yAxisId="right" type="monotone" dataKey="activeDistricts" name="Active Districts" stroke="#10B981" strokeWidth={2.5} dot={{ r: 2.5 }} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-panel" style={{ padding: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <div>
                  <h4 style={{ fontSize: '1rem', fontWeight: '700', margin: 0 }}>Hourly Activity Distribution (24h)</h4>
                  <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                    Blue = Office Hours (09:00–20:00) • Amber = After-Hours (&lt;09:00 / &gt;=20:00)
                  </p>
                </div>
              </div>
              <div style={{ width: '100%', height: 290 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analysis.hourlyDistribution} margin={{ top: 10, right: 12, left: -12, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" />
                    <XAxis dataKey="shortLabel" tick={{ fontSize: 11, fill: '#64748B' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                    <Tooltip
                      contentStyle={{ background: '#0F172A', border: 'none', borderRadius: '8px', color: '#F8FAFC', fontSize: '12px' }}
                      formatter={(val, name) => [val, name]}
                      labelFormatter={(l, payload) => {
                        const item = payload?.[0]?.payload;
                        return item ? `${item.label} (${item.isOfficeHour ? 'Office Hours' : 'After Hours'})` : l;
                      }}
                    />
                    <Bar dataKey="logins" name="Logins" radius={[4, 4, 0, 0]}>
                      {analysis.hourlyDistribution.map((entry, index) => (
                        <Cell key={`hr-${index}`} fill={entry.isOfficeHour ? '#2563EB' : '#F59E0B'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Top 8 vs Bottom 8 Districts + OS/Browser Breakdown */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '18px' }}>
            <div className="glass-panel" style={{ padding: '20px' }}>
              <h4 style={{ fontSize: '0.96rem', fontWeight: '700', marginBottom: '12px', color: '#047857' }}>
                Top Performing Districts (Attendance %)
              </h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
                {topBottomDistricts.top.map((d, idx) => (
                  <div
                    key={d.district}
                    onClick={() => setSelectedDistrictModal(d)}
                    style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: '4px' }}
                    title="Click for district details"
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem' }}>
                      <span style={{ fontWeight: '600' }}>{idx + 1}. {d.district} <span style={{ color: 'var(--text-dim)', fontWeight: '400' }}>({d.activeDays}/{d.totalPeriodDays}d)</span></span>
                      <span style={{ fontWeight: '700', color: '#047857' }}>{d.compliancePct}% ({d.loginCount} logins)</span>
                    </div>
                    <div style={{ height: '7px', borderRadius: '999px', background: '#E2E8F0', overflow: 'hidden' }}>
                      <div style={{ width: `${Math.min(100, d.compliancePct)}%`, height: '100%', background: 'linear-gradient(90deg, #10B981, #059669)' }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="glass-panel" style={{ padding: '20px' }}>
              <h4 style={{ fontSize: '0.96rem', fontWeight: '700', marginBottom: '12px', color: '#B91C1C' }}>
                Lowest Attendance Districts (Needs Review)
              </h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
                {topBottomDistricts.bottom.map((d, idx) => (
                  <div
                    key={d.district}
                    onClick={() => setSelectedDistrictModal(d)}
                    style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: '4px' }}
                    title="Click for district details"
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem' }}>
                      <span style={{ fontWeight: '600' }}>{idx + 1}. {d.district} <span style={{ color: 'var(--text-dim)', fontWeight: '400' }}>({d.activeDays}/{d.totalPeriodDays}d)</span></span>
                      <span style={{ fontWeight: '700', color: d.complianceTier === 'Irregular' ? '#B91C1C' : '#B45309' }}>{d.compliancePct}% ({d.loginCount} logins)</span>
                    </div>
                    <div style={{ height: '7px', borderRadius: '999px', background: '#E2E8F0', overflow: 'hidden' }}>
                      <div style={{ width: `${Math.min(100, d.compliancePct)}%`, height: '100%', background: d.complianceTier === 'Irregular' ? '#EF4444' : '#F59E0B' }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="glass-panel" style={{ padding: '20px' }}>
              <h4 style={{ fontSize: '0.96rem', fontWeight: '700', marginBottom: '8px' }}>
                Device / OS &amp; Day-of-Week Mix
              </h4>
              <div style={{ width: '100%', height: 175 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={analysis.osBreakdown}
                      dataKey="count"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={40}
                      outerRadius={68}
                      paddingAngle={3}
                    >
                      {analysis.osBreakdown.map((_, idx) => (
                        <Cell key={idx} fill={OS_COLORS[idx % OS_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v, n) => [`${v.toLocaleString()} events`, n]} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px', marginTop: '8px', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)', fontSize: '0.78rem' }}>
                {analysis.dayOfWeekDistribution.map(dw => (
                  <div key={dw.dayName} style={{ textAlign: 'center', padding: '4px 7px', borderRadius: '6px', background: dw.isSunday ? 'rgba(239,68,68,0.08)' : 'var(--bg-input)', minWidth: '40px' }}>
                    <div style={{ fontWeight: '700', color: dw.isSunday ? '#B91C1C' : 'var(--text-main)' }}>{dw.dayName}</div>
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.74rem' }}>{dw.logins}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: DISTRICT COMPLIANCE TABLE */}
      {activeTab === 'compliance' && (
        <div className="glass-panel" style={{ padding: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <h3 style={{ fontSize: '1.08rem', fontWeight: '700', margin: 0 }}>District-Wise Login Compliance &amp; Discipline</h3>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                Click any column header to sort • Click any district row to inspect daily calendar, IPs &amp; detailed logs
              </p>
            </div>
            <div style={{ display: 'flex', gap: '8px', fontSize: '0.78rem' }}>
              <span style={{ padding: '4px 10px', borderRadius: '999px', ...TIER_STYLES.Regular, border: `1px solid ${TIER_STYLES.Regular.border}`, fontWeight: '600' }}>Regular &gt;=75%</span>
              <span style={{ padding: '4px 10px', borderRadius: '999px', ...TIER_STYLES.Moderate, border: `1px solid ${TIER_STYLES.Moderate.border}`, fontWeight: '600' }}>Moderate 45–74%</span>
              <span style={{ padding: '4px 10px', borderRadius: '999px', ...TIER_STYLES.Irregular, border: `1px solid ${TIER_STYLES.Irregular.border}`, fontWeight: '600' }}>Irregular &lt;45%</span>
            </div>
          </div>

          <div className="table-container" style={{ marginTop: 0, maxHeight: '620px', overflow: 'auto' }}>
            <table>
              <thead>
                <tr>
                  <th style={{ textAlign: 'center' }}>Sr.</th>
                  <th onClick={() => toggleSort('branchCode')} style={{ cursor: 'pointer', textAlign: 'center' }}>
                    Code <ArrowUpDown size={12} style={{ verticalAlign: 'middle' }} />
                  </th>
                  <th onClick={() => toggleSort('district')} style={{ cursor: 'pointer' }}>
                    District / Branch <ArrowUpDown size={12} style={{ verticalAlign: 'middle' }} />
                  </th>
                  <th>Field Executive</th>
                  <th onClick={() => toggleSort('compliancePct')} style={{ cursor: 'pointer' }}>
                    Attendance % <ArrowUpDown size={12} style={{ verticalAlign: 'middle' }} />
                  </th>
                  <th style={{ textAlign: 'center' }}>Status</th>
                  <th onClick={() => toggleSort('loginCount')} style={{ cursor: 'pointer', textAlign: 'right' }}>
                    Logins <ArrowUpDown size={12} style={{ verticalAlign: 'middle' }} />
                  </th>
                  <th onClick={() => toggleSort('logoutCount')} style={{ cursor: 'pointer', textAlign: 'right' }}>
                    Logouts <ArrowUpDown size={12} style={{ verticalAlign: 'middle' }} />
                  </th>
                  <th style={{ textAlign: 'center' }}>Avg 1st Login</th>
                  <th onClick={() => toggleSort('avgSessionMins')} style={{ cursor: 'pointer', textAlign: 'center' }}>
                    Avg Sess. <ArrowUpDown size={12} style={{ verticalAlign: 'middle' }} />
                  </th>
                  <th onClick={() => toggleSort('uniqueIpsCount')} style={{ cursor: 'pointer', textAlign: 'center' }}>
                    IPs <ArrowUpDown size={12} style={{ verticalAlign: 'middle' }} />
                  </th>
                  <th onClick={() => toggleSort('afterHoursLogins')} style={{ cursor: 'pointer', textAlign: 'center' }}>
                    Odd Hrs <ArrowUpDown size={12} style={{ verticalAlign: 'middle' }} />
                  </th>
                  <th style={{ textAlign: 'center' }}>OS</th>
                  <th style={{ textAlign: 'center' }}>Last Login</th>
                  <th style={{ textAlign: 'center' }}>Inspect</th>
                </tr>
              </thead>
              <tbody>
                {filteredDistrictStats.map((d, idx) => {
                  const ts = TIER_STYLES[d.complianceTier] || TIER_STYLES.Moderate;
                  return (
                    <tr
                      key={d.district}
                      className="table-row-hover"
                      onClick={() => setSelectedDistrictModal(d)}
                      style={{ cursor: 'pointer' }}
                    >
                      <td style={{ textAlign: 'center', color: 'var(--text-dim)' }}>{idx + 1}</td>
                      <td style={{ textAlign: 'center', fontFamily: 'JetBrains Mono, monospace', fontSize: '0.8rem' }}>{d.branchCode}</td>
                      <td style={{ fontWeight: '700', color: 'var(--text-main)' }}>{d.district}</td>
                      <td style={{ fontSize: '0.8rem', color: 'var(--text-muted)', maxWidth: '210px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={d.usersList.join(', ')}>
                        {d.primaryUser}{d.userCount > 1 ? ` (+${d.userCount - 1})` : ''}
                      </td>
                      <td style={{ minWidth: '140px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <div style={{ flex: 1, height: '7px', borderRadius: '999px', background: '#E2E8F0', overflow: 'hidden' }}>
                            <div style={{ width: `${Math.min(100, d.compliancePct)}%`, height: '100%', background: ts.color }} />
                          </div>
                          <span style={{ fontWeight: '700', fontSize: '0.82rem', minWidth: '42px', textAlign: 'right' }}>{d.compliancePct}%</span>
                        </div>
                        <div style={{ fontSize: '0.71rem', color: 'var(--text-dim)', marginTop: '2px' }}>
                          {d.activeDays} / {d.totalPeriodDays} days ({d.missedDays} missed)
                        </div>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <span style={{ padding: '3px 9px', borderRadius: '999px', fontSize: '0.75rem', fontWeight: '700', background: ts.bg, color: ts.color, border: `1px solid ${ts.border}` }}>
                          {d.complianceTier}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: '700' }}>{d.loginCount}</td>
                      <td style={{ textAlign: 'right', color: 'var(--text-muted)' }}>
                        {d.logoutCount} <span style={{ fontSize: '0.72rem' }}>({d.logoutRatioPct}%)</span>
                      </td>
                      <td style={{ textAlign: 'center', fontFamily: 'JetBrains Mono, monospace', fontSize: '0.8rem' }}>{d.avgFirstLoginTime}</td>
                      <td style={{ textAlign: 'center', fontSize: '0.82rem' }}>{d.avgSessionMins !== null ? `${d.avgSessionMins}m` : '-'}</td>
                      <td style={{ textAlign: 'center' }}>
                        <span style={{ fontWeight: '600' }}>{d.uniqueIpsCount}</span>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        {d.afterHoursLogins > 0 ? (
                          <span style={{ color: '#B45309', fontWeight: '700', background: 'rgba(245,158,11,0.12)', padding: '2px 7px', borderRadius: '6px', fontSize: '0.78rem' }}>
                            {d.afterHoursLogins}
                          </span>
                        ) : (
                          <span style={{ color: 'var(--text-dim)' }}>0</span>
                        )}
                      </td>
                      <td style={{ textAlign: 'center', fontSize: '0.8rem' }}>{d.primaryOs}</td>
                      <td style={{ textAlign: 'center', fontSize: '0.78rem' }}>
                        <div>{d.lastLoginDisplayDate}</div>
                        {d.daysSinceLastLogin > 3 && (
                          <div style={{ color: '#DC2626', fontSize: '0.7rem', fontWeight: '600' }}>{d.daysSinceLastLogin}d gap</div>
                        )}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <button
                          type="button"
                          className="btn-secondary"
                          style={{ padding: '4px 8px', fontSize: '0.76rem' }}
                          onClick={(e) => { e.stopPropagation(); setSelectedDistrictModal(d); }}
                        >
                          <Eye size={13} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filteredDistrictStats.length === 0 && (
                  <tr>
                    <td colSpan={15} style={{ textAlign: 'center', padding: '32px', color: 'var(--text-muted)' }}>
                      No districts match the current filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: DISTRICT x DATE ATTENDANCE MATRIX */}
      {activeTab === 'matrix' && (
        <div className="glass-panel" style={{ padding: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <h3 style={{ fontSize: '1.08rem', fontWeight: '700', margin: 0 }}>District &times; Date Daily Login Attendance Matrix</h3>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                Numbers show LOGIN count per day • <span style={{ color: '#B91C1C', fontWeight: '600' }}>0 = No Login</span> • <span style={{ color: '#1D4ED8', fontWeight: '600' }}>1–4 = Normal</span> • <span style={{ color: '#047857', fontWeight: '600' }}>5+ = High Activity</span>
              </p>
            </div>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', fontSize: '0.83rem', fontWeight: '600', cursor: 'pointer', padding: '6px 12px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-color)' }}>
              <input
                type="checkbox"
                checked={matrixShowOnlyGaps}
                onChange={(e) => setMatrixShowOnlyGaps(e.target.checked)}
              />
              <span>Focus on Moderate / Irregular Districts (&lt;75%)</span>
            </label>
          </div>

          <div style={{ overflowX: 'auto', maxHeight: '620px', border: '1px solid var(--border-color)', borderRadius: '10px' }}>
            <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: '0.76rem' }}>
              <thead>
                <tr style={{ background: '#0F172A', color: '#FFFFFF', position: 'sticky', top: 0, zIndex: 3 }}>
                  <th style={{ position: 'sticky', left: 0, zIndex: 4, background: '#0F172A', padding: '8px 10px', textAlign: 'left', minWidth: '150px', borderRight: '1px solid rgba(255,255,255,0.15)' }}>District / Branch</th>
                  <th style={{ padding: '8px 8px', textAlign: 'center', minWidth: '64px' }}>Days</th>
                  <th style={{ padding: '8px 8px', textAlign: 'center', minWidth: '58px', borderRight: '1px solid rgba(255,255,255,0.15)' }}>%</th>
                  {analysis.attendanceMatrix.dates.map(dt => (
                    <th
                      key={dt.date}
                      style={{
                        padding: '6px 4px',
                        textAlign: 'center',
                        minWidth: '38px',
                        background: dt.isSunday ? '#334155' : '#0F172A',
                        borderLeft: '1px solid rgba(255,255,255,0.08)'
                      }}
                      title={`${dt.displayDate} (${dt.dayName})`}
                    >
                      <div>{dt.dayNum}/{dt.monthNum}</div>
                      <div style={{ fontSize: '0.65rem', color: dt.isSunday ? '#FCA5A5' : '#94A3B8', fontWeight: '500' }}>{dt.dayName}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredMatrixRows.map((r) => {
                  const ts = TIER_STYLES[r.complianceTier] || TIER_STYLES.Moderate;
                  return (
                    <tr key={r.district} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td
                        style={{
                          position: 'sticky',
                          left: 0,
                          zIndex: 2,
                          background: '#FFFFFF',
                          padding: '7px 10px',
                          fontWeight: '700',
                          borderRight: '1px solid var(--border-color)',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {r.district}
                      </td>
                      <td style={{ padding: '7px 6px', textAlign: 'center', fontWeight: '600', background: '#F8FAFC' }}>
                        {r.activeDays}/{r.totalPeriodDays}
                      </td>
                      <td style={{ padding: '7px 6px', textAlign: 'center', fontWeight: '700', color: ts.color, background: ts.bg, borderRight: '1px solid var(--border-color)' }}>
                        {r.compliancePct}%
                      </td>
                      {analysis.attendanceMatrix.dates.map(dt => {
                        const cnt = r.cells[dt.date] || 0;
                        let bg = 'rgba(239, 68, 68, 0.08)';
                        let fg = '#DC2626';
                        if (cnt >= 5) {
                          bg = 'rgba(16, 185, 129, 0.22)';
                          fg = '#065F46';
                        } else if (cnt > 0) {
                          bg = 'rgba(59, 130, 246, 0.14)';
                          fg = '#1E40AF';
                        } else if (dt.isSunday) {
                          bg = 'rgba(148, 163, 184, 0.12)';
                          fg = '#94A3B8';
                        }
                        return (
                          <td
                            key={dt.date}
                            style={{
                              padding: '6px 4px',
                              textAlign: 'center',
                              background: bg,
                              color: fg,
                              fontWeight: cnt > 0 ? '700' : '500',
                              borderLeft: '1px solid rgba(15,23,42,0.04)'
                            }}
                            title={`${r.district} • ${dt.displayDate}: ${cnt} login(s)`}
                          >
                            {cnt}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: IP & SECURITY AUDIT */}
      {activeTab === 'security' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {/* Multi-District Shared IPs */}
          <div className="glass-panel" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <h3 style={{ fontSize: '1.05rem', fontWeight: '700', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Globe size={18} color="#7C3AED" />
                  Multi-District Shared IP Addresses ({analysis.sharedIps.length})
                </h3>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                  IP addresses observed across 2 or more distinct districts (can indicate HO/central support login, shared ISP NAT gateway, or VPN).
                </p>
              </div>
            </div>

            <div className="table-container" style={{ marginTop: 0, maxHeight: '340px', overflow: 'auto' }}>
              <table>
                <thead>
                  <tr>
                    <th style={{ textAlign: 'center' }}>Sr.</th>
                    <th>IP Address</th>
                    <th style={{ textAlign: 'center' }}>Districts</th>
                    <th>Districts / Branches Observed</th>
                    <th style={{ textAlign: 'right' }}>Total Events</th>
                    <th style={{ textAlign: 'right' }}>Logins</th>
                    <th style={{ textAlign: 'right' }}>Logouts</th>
                    <th style={{ textAlign: 'center' }}>First Seen</th>
                    <th style={{ textAlign: 'center' }}>Last Seen</th>
                  </tr>
                </thead>
                <tbody>
                  {analysis.sharedIps.map((ip, idx) => (
                    <tr key={ip.ipAddress} className="table-row-hover">
                      <td style={{ textAlign: 'center' }}>{idx + 1}</td>
                      <td style={{ fontFamily: 'JetBrains Mono, monospace', fontWeight: '700', color: '#6D28D9' }}>{ip.ipAddress}</td>
                      <td style={{ textAlign: 'center' }}>
                        <span style={{ padding: '2px 9px', borderRadius: '999px', background: ip.districtCount >= 4 ? 'rgba(239,68,68,0.14)' : 'rgba(124,58,237,0.12)', color: ip.districtCount >= 4 ? '#B91C1C' : '#6D28D9', fontWeight: '700', fontSize: '0.78rem' }}>
                          {ip.districtCount}
                        </span>
                      </td>
                      <td style={{ fontSize: '0.82rem' }}>{ip.districts.join(', ')}</td>
                      <td style={{ textAlign: 'right', fontWeight: '700' }}>{ip.totalEvents}</td>
                      <td style={{ textAlign: 'right' }}>{ip.loginCount}</td>
                      <td style={{ textAlign: 'right' }}>{ip.logoutCount}</td>
                      <td style={{ textAlign: 'center', fontSize: '0.8rem' }}>{formatDisplayDate(ip.firstSeen)}</td>
                      <td style={{ textAlign: 'center', fontSize: '0.8rem' }}>{formatDisplayDate(ip.lastSeen)}</td>
                    </tr>
                  ))}
                  {analysis.sharedIps.length === 0 && (
                    <tr>
                      <td colSpan={9} style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>
                        No multi-district shared IP addresses found in this dataset.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Legacy Browsers + After-Hours Events */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: '18px' }}>
            <div className="glass-panel" style={{ padding: '20px' }}>
              <h4 style={{ fontSize: '1rem', fontWeight: '700', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Monitor size={17} color="#DC2626" />
                Outdated / Legacy Browser Terminals (Chrome &lt; v120)
              </h4>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '12px' }}>
                Districts logging in from legacy systems (e.g. Chrome 109 on Windows 7/8) that IT support may need to upgrade.
              </p>
              <div className="table-container" style={{ marginTop: 0, maxHeight: '300px', overflow: 'auto' }}>
                <table>
                  <thead>
                    <tr>
                      <th>District</th>
                      <th>Field Executive</th>
                      <th style={{ textAlign: 'right' }}>Legacy Events</th>
                      <th style={{ textAlign: 'right' }}>% of District</th>
                    </tr>
                  </thead>
                  <tbody>
                    {legacyDistrictSummary.map(d => (
                      <tr key={d.district}>
                        <td style={{ fontWeight: '700' }}>{d.district}</td>
                        <td style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{d.primaryUser}</td>
                        <td style={{ textAlign: 'right', fontWeight: '700', color: '#B91C1C' }}>{d.legacyBrowserEvents}</td>
                        <td style={{ textAlign: 'right' }}>{((d.legacyBrowserEvents / d.totalEvents) * 100).toFixed(1)}%</td>
                      </tr>
                    ))}
                    {legacyDistrictSummary.length === 0 && (
                      <tr>
                        <td colSpan={4} style={{ textAlign: 'center', padding: '24px', color: '#047857', fontWeight: '600' }}>
                          All terminals are running modern browsers!
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="glass-panel" style={{ padding: '20px' }}>
              <h4 style={{ fontSize: '1rem', fontWeight: '700', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Clock size={17} color="#D97706" />
                After-Hours (&lt;09:00 / &gt;=20:00) &amp; Sunday Activity ({analysis.afterHoursEvents.length})
              </h4>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '12px' }}>
                Latest odd-hour and holiday activity records for vigilance/audit review.
              </p>
              <div className="table-container" style={{ marginTop: 0, maxHeight: '300px', overflow: 'auto' }}>
                <table>
                  <thead>
                    <tr>
                      <th>District</th>
                      <th>Date &amp; Time</th>
                      <th>Type</th>
                      <th>Flag</th>
                      <th>IP Address</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analysis.afterHoursEvents.slice(0, 150).map(ev => (
                      <tr key={ev.id}>
                        <td style={{ fontWeight: '600' }}>{ev.district}</td>
                        <td style={{ fontSize: '0.8rem', fontFamily: 'JetBrains Mono, monospace' }}>{ev.displayDate} {ev.time}</td>
                        <td>
                          <span style={{ fontSize: '0.73rem', fontWeight: '700', color: ev.activityType === 'LOGIN' ? '#1D4ED8' : '#64748B' }}>
                            {ev.activityType}
                          </span>
                        </td>
                        <td>
                          <span style={{ fontSize: '0.73rem', padding: '2px 7px', borderRadius: '6px', background: 'rgba(245,158,11,0.14)', color: '#B45309', fontWeight: '600' }}>
                            {ev.reason}
                          </span>
                        </td>
                        <td style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '0.78rem' }}>{ev.ipAddress}</td>
                      </tr>
                    ))}
                    {analysis.afterHoursEvents.length === 0 && (
                      <tr>
                        <td colSpan={5} style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>
                          No after-hours or Sunday events found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: DETAILED RAW ACTIVITY LOGS */}
      {activeTab === 'logs' && (
        <div className="glass-panel" style={{ padding: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <h3 style={{ fontSize: '1.05rem', fontWeight: '700', margin: 0 }}>Filtered Activity Logs</h3>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                Showing {((safeLogPage - 1) * LOGS_PER_PAGE + 1).toLocaleString()}–{Math.min(safeLogPage * LOGS_PER_PAGE, baseFilteredRows.length).toLocaleString()} of {baseFilteredRows.length.toLocaleString()} records
              </p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                className="btn-secondary"
                disabled={safeLogPage <= 1}
                onClick={() => setLogPage(p => Math.max(1, p - 1))}
                style={{ padding: '5px 10px' }}
              >
                <ChevronLeft size={15} />
              </button>
              <span style={{ fontSize: '0.84rem', fontWeight: '600' }}>Page {safeLogPage} / {totalLogPages}</span>
              <button
                type="button"
                className="btn-secondary"
                disabled={safeLogPage >= totalLogPages}
                onClick={() => setLogPage(p => Math.min(totalLogPages, p + 1))}
                style={{ padding: '5px 10px' }}
              >
                <ChevronRight size={15} />
              </button>
            </div>
          </div>

          <div className="table-container" style={{ marginTop: 0, maxHeight: '580px', overflow: 'auto' }}>
            <table>
              <thead>
                <tr>
                  <th style={{ textAlign: 'center' }}>Sr.</th>
                  <th style={{ textAlign: 'center' }}>Code</th>
                  <th>Branch / District</th>
                  <th>Field Executive</th>
                  <th style={{ textAlign: 'center' }}>Date</th>
                  <th style={{ textAlign: 'center' }}>Time</th>
                  <th style={{ textAlign: 'center' }}>Activity</th>
                  <th>IP Address</th>
                  <th>Device / OS</th>
                  <th>Browser</th>
                </tr>
              </thead>
              <tbody>
                {paginatedLogs.map((r, idx) => (
                  <tr key={r.id} className="table-row-hover">
                    <td style={{ textAlign: 'center', color: 'var(--text-dim)' }}>{(safeLogPage - 1) * LOGS_PER_PAGE + idx + 1}</td>
                    <td style={{ textAlign: 'center', fontFamily: 'JetBrains Mono, monospace', fontSize: '0.78rem' }}>{r.branchCode}</td>
                    <td style={{ fontWeight: '700' }}>{r.district}</td>
                    <td style={{ fontSize: '0.82rem' }}>{r.fieldExecutive}</td>
                    <td style={{ textAlign: 'center', fontSize: '0.82rem' }}>{r.displayDate}</td>
                    <td style={{ textAlign: 'center', fontFamily: 'JetBrains Mono, monospace', fontSize: '0.8rem' }}>
                      {r.time}
                      {r.isAfterHours && (
                        <span style={{ marginLeft: '5px', fontSize: '0.68rem', padding: '1px 5px', borderRadius: '4px', background: 'rgba(245,158,11,0.16)', color: '#B45309', fontWeight: '700' }}>ODD</span>
                      )}
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <span
                        style={{
                          padding: '2px 9px',
                          borderRadius: '999px',
                          fontSize: '0.74rem',
                          fontWeight: '700',
                          background: r.activityType === 'LOGIN' ? 'rgba(37, 99, 235, 0.12)' : 'rgba(100, 116, 139, 0.14)',
                          color: r.activityType === 'LOGIN' ? '#1D4ED8' : '#475569'
                        }}
                      >
                        {r.activityType}
                      </span>
                    </td>
                    <td style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '0.8rem' }}>{r.ipAddress}</td>
                    <td style={{ fontSize: '0.8rem' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        {r.deviceType === 'Mobile' ? <Smartphone size={13} color="#8B5CF6" /> : <Monitor size={13} color="#475569" />}
                        {r.os}
                      </span>
                    </td>
                    <td style={{ fontSize: '0.8rem' }}>
                      {r.browser}{r.chromeMajor ? ` v${r.chromeMajor}` : ''}
                      {r.isLegacyBrowser && (
                        <span style={{ marginLeft: '6px', fontSize: '0.68rem', padding: '1px 5px', borderRadius: '4px', background: 'rgba(239,68,68,0.12)', color: '#B91C1C', fontWeight: '700' }}>LEGACY</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* District Drill-Down Modal */}
      {selectedDistrictModal && districtModalDetails && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.58)',
            backdropFilter: 'blur(4px)',
            zIndex: 1200,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px'
          }}
          onClick={() => setSelectedDistrictModal(null)}
        >
          <div
            className="glass-panel"
            style={{
              width: '100%',
              maxWidth: '920px',
              maxHeight: '88vh',
              overflowY: 'auto',
              background: '#FFFFFF',
              padding: '24px',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', borderBottom: '1px solid var(--border-color)', paddingBottom: '12px' }}>
              <div>
                <div style={{ fontSize: '0.75rem', fontWeight: '700', color: 'var(--accent-primary)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  Branch Code: {selectedDistrictModal.branchCode} • District Audit View
                </div>
                <h3 style={{ fontSize: '1.35rem', fontWeight: '800', margin: '2px 0' }}>{selectedDistrictModal.district}</h3>
                <div style={{ fontSize: '0.83rem', color: 'var(--text-muted)' }}>
                  Executive(s): <strong>{selectedDistrictModal.usersList.join(', ')}</strong>
                </div>
              </div>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setSelectedDistrictModal(null)}
                style={{ padding: '6px 10px' }}
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px' }}>
              <div style={{ padding: '10px 12px', borderRadius: '10px', background: '#F8FAFC', border: '1px solid var(--border-color)' }}>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', fontWeight: '700' }}>ATTENDANCE</div>
                <div style={{ fontSize: '1.25rem', fontWeight: '800' }}>{selectedDistrictModal.compliancePct}%</div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{selectedDistrictModal.activeDays}/{selectedDistrictModal.totalPeriodDays} days</div>
              </div>
              <div style={{ padding: '10px 12px', borderRadius: '10px', background: '#F8FAFC', border: '1px solid var(--border-color)' }}>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', fontWeight: '700' }}>LOGINS / LOGOUTS</div>
                <div style={{ fontSize: '1.25rem', fontWeight: '800' }}>{selectedDistrictModal.loginCount} / {selectedDistrictModal.logoutCount}</div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{selectedDistrictModal.logoutRatioPct}% logout rate</div>
              </div>
              <div style={{ padding: '10px 12px', borderRadius: '10px', background: '#F8FAFC', border: '1px solid var(--border-color)' }}>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', fontWeight: '700' }}>TIMING</div>
                <div style={{ fontSize: '1.25rem', fontWeight: '800' }}>{selectedDistrictModal.avgFirstLoginTime}</div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Earliest {selectedDistrictModal.earliestLoginTime} • Latest {selectedDistrictModal.latestActivityTime}</div>
              </div>
              <div style={{ padding: '10px 12px', borderRadius: '10px', background: '#F8FAFC', border: '1px solid var(--border-color)' }}>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', fontWeight: '700' }}>IP &amp; DEVICE</div>
                <div style={{ fontSize: '1.25rem', fontWeight: '800' }}>{selectedDistrictModal.uniqueIpsCount} IPs</div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Primary: {selectedDistrictModal.primaryOs}</div>
              </div>
            </div>

            {/* Daily calendar strip */}
            <div>
              <div style={{ fontSize: '0.84rem', fontWeight: '700', marginBottom: '6px' }}>Daily Login Presence Strip</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                {analysis.attendanceMatrix.dates.map(dt => {
                  const cnt = selectedDistrictModal.dayLoginCounts[dt.date] || 0;
                  return (
                    <div
                      key={dt.date}
                      style={{
                        width: '44px',
                        padding: '4px 2px',
                        borderRadius: '6px',
                        textAlign: 'center',
                        fontSize: '0.7rem',
                        background: cnt > 0 ? 'rgba(16,185,129,0.16)' : (dt.isSunday ? 'rgba(148,163,184,0.15)' : 'rgba(239,68,68,0.12)'),
                        color: cnt > 0 ? '#065F46' : (dt.isSunday ? '#64748B' : '#B91C1C'),
                        border: '1px solid rgba(15,23,42,0.06)'
                      }}
                      title={`${dt.displayDate} (${dt.dayName}): ${cnt} login(s)`}
                    >
                      <div style={{ fontWeight: '600' }}>{dt.dayNum}/{dt.monthNum}</div>
                      <div style={{ fontWeight: '800' }}>{cnt}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Top IPs */}
            <div>
              <div style={{ fontSize: '0.84rem', fontWeight: '700', marginBottom: '6px' }}>Top IP Addresses Used ({districtModalDetails.topIps.length})</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {districtModalDetails.topIps.map(item => (
                  <span
                    key={item.ip}
                    style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '0.76rem', padding: '4px 9px', borderRadius: '999px', background: '#F1F5F9', border: '1px solid var(--border-color)' }}
                  >
                    {item.ip} <strong>({item.count})</strong>
                  </span>
                ))}
              </div>
            </div>

            {/* Recent events */}
            <div>
              <div style={{ fontSize: '0.84rem', fontWeight: '700', marginBottom: '6px' }}>Recent Activity Events (Latest 40)</div>
              <div className="table-container" style={{ marginTop: 0, maxHeight: '240px', overflow: 'auto' }}>
                <table>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Time</th>
                      <th>Activity</th>
                      <th>IP Address</th>
                      <th>OS / Browser</th>
                    </tr>
                  </thead>
                  <tbody>
                    {districtModalDetails.distRows.slice(0, 40).map(ev => (
                      <tr key={ev.id}>
                        <td>{ev.displayDate}</td>
                        <td style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '0.78rem' }}>{ev.time}</td>
                        <td style={{ fontWeight: '700', color: ev.activityType === 'LOGIN' ? '#1D4ED8' : '#64748B' }}>{ev.activityType}</td>
                        <td style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '0.78rem' }}>{ev.ipAddress}</td>
                        <td style={{ fontSize: '0.78rem' }}>{ev.os} / {ev.browser}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

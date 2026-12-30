import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Search,
  RotateCcw,
  Download,
  FileText,
  Check,
  ChevronDown,
  Filter,
  ArrowUpDown,
  AlertTriangle
} from 'lucide-react';
import {
  extractCleaningMeta,
  getFilterOptions,
  filterLiftingAllotmentRows,
  computeLiftingAllotmentMetrics,
  formatQty
} from '../utils/liftingAllotmentProcessor';
import {
  exportLiftingAllotmentExcel,
  exportLiftingAllotmentPDF
} from '../utils/liftingAllotmentExports';

const MONTH_NAMES = {
  '1': 'Jan', '01': 'Jan',
  '2': 'Feb', '02': 'Feb',
  '3': 'Mar', '03': 'Mar',
  '4': 'Apr', '04': 'Apr',
  '5': 'May', '05': 'May',
  '6': 'Jun', '06': 'Jun',
  '7': 'Jul', '07': 'Jul',
  '8': 'Aug', '08': 'Aug',
  '9': 'Sep', '09': 'Sep',
  '10': 'Oct',
  '11': 'Nov',
  '12': 'Dec'
};

const formatMonthLabel = (m) => {
  const s = String(m || '').trim();
  return MONTH_NAMES[s] ? `${s} (${MONTH_NAMES[s]})` : s;
};

const LiftingAgainstAllotmentDashboard = ({ data = [], reportTitle = 'Lifting Against Allotment' }) => {
  // 4 Requested Filters: District, Commodity (Multi-Select), ro_month, TP Date
  const [filterDistrict, setFilterDistrict] = useState('All');
  const [selectedCommodities, setSelectedCommodities] = useState([]);
  const [filterRoMonth, setFilterRoMonth] = useState('All');
  const [filterTpDate, setFilterTpDate] = useState('All');

  // Multi-select Commodity Dropdown UI state
  const [commDropdownOpen, setCommDropdownOpen] = useState(false);
  const [commSearch, setCommSearch] = useState('');
  const commRef = useRef(null);

  // Table sort state
  const [distSort, setDistSort] = useState({ key: 'district', dir: 'asc' });

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (commRef.current && !commRef.current.contains(e.target)) {
        setCommDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const cleanMeta = useMemo(() => extractCleaningMeta(data), [data]);
  const filterOptions = useMemo(() => getFilterOptions(data), [data]);

  const filteredRows = useMemo(
    () =>
      filterLiftingAllotmentRows(data, {
        tpDate: filterTpDate,
        roMonth: filterRoMonth,
        district: filterDistrict,
        commodities: selectedCommodities
      }),
    [data, filterTpDate, filterRoMonth, filterDistrict, selectedCommodities]
  );

  const metrics = useMemo(() => computeLiftingAllotmentMetrics(filteredRows), [filteredRows]);

  const activeFilterNote = useMemo(() => {
    const parts = [];
    if (filterDistrict !== 'All') parts.push(`District=${filterDistrict}`);
    if (selectedCommodities.length > 0) {
      parts.push(
        selectedCommodities.length <= 2
          ? `Commodity=${selectedCommodities.join(', ')}`
          : `Commodity=(Multiple Items: ${selectedCommodities.length})`
      );
    }
    if (filterRoMonth !== 'All') parts.push(`ro_month=${filterRoMonth}`);
    if (filterTpDate !== 'All') parts.push(`TP Date=${filterTpDate}`);
    return parts.join(' | ');
  }, [filterDistrict, selectedCommodities, filterRoMonth, filterTpDate]);

  const hasActiveFilters = Boolean(
    filterDistrict !== 'All' ||
      selectedCommodities.length > 0 ||
      filterRoMonth !== 'All' ||
      filterTpDate !== 'All'
  );

  const resetFilters = () => {
    setFilterDistrict('All');
    setSelectedCommodities([]);
    setFilterRoMonth('All');
    setFilterTpDate('All');
  };

  const toggleCommodity = (comm) => {
    setSelectedCommodities((prev) =>
      prev.includes(comm) ? prev.filter((c) => c !== comm) : [...prev, comm]
    );
  };

  const visibleCommodityChoices = useMemo(() => {
    const q = commSearch.trim().toLowerCase();
    if (!q) return filterOptions.commodities;
    return filterOptions.commodities.filter((c) => c.toLowerCase().includes(q));
  }, [filterOptions.commodities, commSearch]);

  const commodityButtonLabel = useMemo(() => {
    if (selectedCommodities.length === 0) return '(All)';
    if (selectedCommodities.length === 1) return selectedCommodities[0];
    return `(Multiple Items: ${selectedCommodities.length})`;
  }, [selectedCommodities]);

  const sortedDistrictRows = useMemo(() => {
    const list = [...metrics.districtSummary];
    const { key, dir } = distSort;
    list.sort((a, b) => {
      const av = a[key];
      const bv = b[key];
      if (typeof av === 'string' && typeof bv === 'string') {
        return dir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      return dir === 'asc' ? (Number(av) || 0) - (Number(bv) || 0) : (Number(bv) || 0) - (Number(av) || 0);
    });
    return list;
  }, [metrics.districtSummary, distSort]);

  const toggleSort = (key) => {
    setDistSort((prev) =>
      prev.key === key ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'district' ? 'asc' : 'desc' }
    );
  };

  const SortTh = ({ label, sortKey, align = 'left' }) => (
    <th
      onClick={() => toggleSort(sortKey)}
      style={{ cursor: 'pointer', textAlign: align, userSelect: 'none', whiteSpace: 'nowrap' }}
      title={`Sort by ${label}`}
    >
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', justifyContent: align === 'right' ? 'flex-end' : 'flex-start' }}>
        {label}
        <ArrowUpDown size={12} style={{ opacity: distSort.key === sortKey ? 1 : 0.4 }} />
      </span>
    </th>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '100%' }}>
      <style>{`
        .laa-pivot-table th {
          padding: 11px 14px;
          font-size: 0.78rem;
          font-weight: 700;
          color: var(--text-main);
          background: rgba(59, 130, 246, 0.12);
          border-bottom: 2px solid rgba(59, 130, 246, 0.35);
          white-space: nowrap;
        }
        .laa-pivot-table td {
          padding: 10px 14px;
          font-size: 0.86rem;
          color: var(--text-main);
          border-bottom: 1px solid var(--border-color);
          vertical-align: middle;
        }
        .laa-pivot-table tbody tr:hover {
          background: rgba(59, 130, 246, 0.05);
        }
        .laa-pivot-table tfoot td {
          padding: 12px 14px;
          font-size: 0.88rem;
          font-weight: 700;
          background: rgba(59, 130, 246, 0.14);
          border-top: 2px solid rgba(59, 130, 246, 0.35);
          color: var(--text-main);
        }
      `}</style>

      {/* Filters + Export Bar */}
      <div className="glass-panel" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px', position: 'relative', zIndex: 20 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <Filter size={16} style={{ color: 'var(--accent-primary)' }} />
            <strong style={{ fontSize: '0.92rem', color: 'var(--text-main)' }}>Report Filters</strong>
            <span
              style={{
                fontSize: '0.74rem',
                color: 'var(--text-muted)',
                padding: '2px 8px',
                borderRadius: '9999px',
                background: 'rgba(148,163,184,0.12)',
                border: '1px solid var(--border-color)'
              }}
            >
              Cleaned: {cleanMeta.validRows.toLocaleString()} valid TPs ({cleanMeta.cancelRemoved} _cancel &amp; {cleanMeta.blankTpDateRemoved} blank TP Date removed)
            </span>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            {hasActiveFilters && (
              <button
                type="button"
                className="btn-secondary"
                onClick={resetFilters}
                style={{ padding: '6px 12px', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              >
                <RotateCcw size={13} /> Reset
              </button>
            )}
            <button
              type="button"
              className="btn-secondary"
              onClick={() => exportLiftingAllotmentExcel(filteredRows, reportTitle, activeFilterNote, data)}
              style={{ padding: '6px 12px', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            >
              <Download size={13} /> Export Excel
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={() => exportLiftingAllotmentPDF(filteredRows, reportTitle, activeFilterNote, data)}
              style={{ padding: '6px 12px', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            >
              <FileText size={13} /> Export PDF
            </button>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))',
            gap: '10px',
            alignItems: 'end'
          }}
        >
          {/* 1. District */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <label style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              District
            </label>
            <select
              value={filterDistrict}
              onChange={(e) => setFilterDistrict(e.target.value)}
              style={{
                width: '100%',
                padding: '9px 10px',
                borderRadius: '8px',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-input)',
                color: 'var(--text-main)',
                fontSize: '0.84rem'
              }}
            >
              <option value="All">(All Districts)</option>
              {filterOptions.districts.map((dist) => (
                <option key={dist} value={dist}>{dist}</option>
              ))}
            </select>
          </div>

          {/* 2. Commodity (Multi-Select) */}
          <div ref={commRef} style={{ display: 'flex', flexDirection: 'column', gap: '4px', position: 'relative' }}>
            <label style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Commodity
            </label>
            <button
              type="button"
              onClick={() => setCommDropdownOpen((v) => !v)}
              style={{
                width: '100%',
                padding: '9px 10px',
                borderRadius: '8px',
                border: selectedCommodities.length > 0 ? '1px solid var(--accent-primary)' : '1px solid var(--border-color)',
                background: 'var(--bg-input)',
                color: 'var(--text-main)',
                fontSize: '0.84rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '6px',
                cursor: 'pointer',
                textAlign: 'left'
              }}
            >
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {commodityButtonLabel}
              </span>
              <ChevronDown size={14} style={{ flexShrink: 0, opacity: 0.75 }} />
            </button>

            {commDropdownOpen && (
              <div
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 4px)',
                  left: 0,
                  right: 0,
                  minWidth: '240px',
                  background: 'var(--bg-panel-solid)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '10px',
                  boxShadow: '0 14px 32px rgba(0,0,0,0.28)',
                  zIndex: 60,
                  padding: '8px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '4px 8px', borderRadius: '6px', background: 'var(--bg-input)', border: '1px solid var(--border-color)' }}>
                  <Search size={13} style={{ color: 'var(--text-muted)' }} />
                  <input
                    type="text"
                    value={commSearch}
                    onChange={(e) => setCommSearch(e.target.value)}
                    placeholder="Search commodity..."
                    style={{ width: '100%', background: 'transparent', border: 'none', color: 'var(--text-main)', fontSize: '0.8rem', outline: 'none' }}
                  />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px' }}>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ flex: 1, padding: '4px 8px', fontSize: '0.73rem' }}
                    onClick={() => setSelectedCommodities([])}
                  >
                    All (Clear)
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ flex: 1, padding: '4px 8px', fontSize: '0.73rem' }}
                    onClick={() => setSelectedCommodities([...filterOptions.commodities])}
                  >
                    Select All ({filterOptions.commodities.length})
                  </button>
                </div>
                <div style={{ maxHeight: '220px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '2px', paddingRight: '2px' }}>
                  {visibleCommodityChoices.map((comm) => {
                    const checked = selectedCommodities.includes(comm);
                    return (
                      <button
                        key={comm}
                        type="button"
                        onClick={() => toggleCommodity(comm)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          padding: '6px 8px',
                          borderRadius: '6px',
                          border: 'none',
                          background: checked ? 'rgba(59, 130, 246, 0.14)' : 'transparent',
                          color: 'var(--text-main)',
                          fontSize: '0.8rem',
                          cursor: 'pointer',
                          textAlign: 'left',
                          width: '100%'
                        }}
                      >
                        <span
                          style={{
                            width: '16px',
                            height: '16px',
                            borderRadius: '4px',
                            border: checked ? '1px solid var(--accent-primary)' : '1px solid var(--border-color)',
                            background: checked ? 'var(--accent-primary)' : 'transparent',
                            color: '#fff',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0
                          }}
                        >
                          {checked && <Check size={11} />}
                        </span>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{comm}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* 3. ro_month */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <label style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              ro_month
            </label>
            <select
              value={filterRoMonth}
              onChange={(e) => setFilterRoMonth(e.target.value)}
              style={{
                width: '100%',
                padding: '9px 10px',
                borderRadius: '8px',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-input)',
                color: 'var(--text-main)',
                fontSize: '0.84rem'
              }}
            >
              <option value="All">(All Months)</option>
              {filterOptions.roMonths.map((m) => (
                <option key={m} value={m}>{formatMonthLabel(m)}</option>
              ))}
            </select>
          </div>

          {/* 4. TP Date */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <label style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              TP Date
            </label>
            <select
              value={filterTpDate}
              onChange={(e) => setFilterTpDate(e.target.value)}
              style={{
                width: '100%',
                padding: '9px 10px',
                borderRadius: '8px',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-input)',
                color: 'var(--text-main)',
                fontSize: '0.84rem'
              }}
            >
              <option value="All">(All TP Dates)</option>
              {filterOptions.tpDates.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Single Clean Pivot Report Table matching exact user specification */}
      {filteredRows.length === 0 ? (
        <div className="glass-panel" style={{ padding: '32px 20px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
          <AlertTriangle size={26} style={{ color: '#f59e0b' }} />
          <strong style={{ fontSize: '1rem', color: 'var(--text-main)' }}>No valid records match the selected filters</strong>
          {hasActiveFilters && (
            <button type="button" className="btn-primary" onClick={resetFilters}>
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <div className="glass-panel" style={{ padding: '18px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '1rem', color: 'var(--text-main)' }}>
                Lifting Against Allotment Summary
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                Total RO Quantity(MT) counted once per unique RO ID ({metrics.kpi.uniqueRoCount.toLocaleString()} Unique ROs across {metrics.kpi.totalTpCount.toLocaleString()} valid TPs)
              </p>
            </div>
          </div>

          <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
            <table className="laa-pivot-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <SortTh label="Row Labels (District)" sortKey="district" />
                  <SortTh label="Unique ROs" sortKey="uniqueRoCount" align="right" />
                  <SortTh label="Sum of Total RO Quantity(MT)" sortKey="uniqueRoQty" align="right" />
                  <SortTh label="Sum of Final Quantity Allocated" sortKey="totalLiftedQty" align="right" />
                  <SortTh label="Balance Qty (MT)" sortKey="balanceQty" align="right" />
                  <SortTh label="Lifting %" sortKey="liftingPct" align="right" />
                </tr>
              </thead>
              <tbody>
                {sortedDistrictRows.map((row) => (
                  <tr key={row.district}>
                    <td style={{ fontWeight: 600 }}>{row.district}</td>
                    <td style={{ textAlign: 'right', fontFamily: "'JetBrains Mono', monospace", color: 'var(--text-muted)' }}>
                      {row.uniqueRoCount.toLocaleString()}
                    </td>
                    <td style={{ textAlign: 'right', fontWeight: 700, fontFamily: "'JetBrains Mono', monospace" }}>
                      {formatQty(row.uniqueRoQty, 4)}
                    </td>
                    <td style={{ textAlign: 'right', fontWeight: 700, fontFamily: "'JetBrains Mono', monospace", color: '#10b981' }}>
                      {formatQty(row.totalLiftedQty, 5)}
                    </td>
                    <td style={{ textAlign: 'right', fontFamily: "'JetBrains Mono', monospace", color: row.balanceQty > 0 ? '#f59e0b' : 'var(--text-muted)' }}>
                      {formatQty(row.balanceQty, 4)}
                    </td>
                    <td style={{ textAlign: 'right', fontWeight: 600, fontFamily: "'JetBrains Mono', monospace" }}>
                      {row.liftingPct.toFixed(2)}%
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>Grand Total</td>
                  <td style={{ textAlign: 'right', fontFamily: "'JetBrains Mono', monospace" }}>
                    {metrics.kpi.uniqueRoCount.toLocaleString()}
                  </td>
                  <td style={{ textAlign: 'right', fontFamily: "'JetBrains Mono', monospace" }}>
                    {formatQty(metrics.kpi.uniqueRoQty, 4)}
                  </td>
                  <td style={{ textAlign: 'right', fontFamily: "'JetBrains Mono', monospace", color: '#10b981' }}>
                    {formatQty(metrics.kpi.totalLiftedQty, 5)}
                  </td>
                  <td style={{ textAlign: 'right', fontFamily: "'JetBrains Mono', monospace" }}>
                    {formatQty(metrics.kpi.balanceQty, 4)}
                  </td>
                  <td style={{ textAlign: 'right', fontFamily: "'JetBrains Mono', monospace" }}>
                    {metrics.kpi.liftingPct.toFixed(2)}%
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default LiftingAgainstAllotmentDashboard;

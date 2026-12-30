import React, { useState, useMemo } from 'react';
import {
  FileSpreadsheet,
  Search,
  Filter,
  RotateCcw,
  ArrowUpDown,
  AlertTriangle,
  Download,
  FileDown
} from 'lucide-react';
import MultiSelectDropdown from './MultiSelectDropdown';
import {
  extractCleaningMeta,
  getFilterOptions,
  filterLiftingAllotmentRows,
  computeLiftingAllotmentMetrics,
  filterDistrictRowsByUnlifted,
  computeCombinedWheatRiceRows,
  formatQty
} from '../utils/liftingAllotmentProcessor';
import {
  exportLiftingAllotmentExcel,
  exportLiftingAllotmentPDF
} from '../utils/liftingAllotmentExports';

const DEFAULT_COLS = [
  { id: 'srNo', label: 'Sr. No.', visible: true },
  { id: 'district', label: 'District', visible: true },
  { id: 'uniqueRoQty', label: 'Total RO Quantity(MT)', visible: true },
  { id: 'totalLiftedQty', label: 'Total Lifting(MT)', visible: true },
  { id: 'balanceQty', label: 'Balance Qty(MT)', visible: true },
  { id: 'unliftedQty', label: 'Unlifted Qty(MT)', visible: true }
];

const NUMERIC_COLS = new Set([
  'uniqueRoQty',
  'totalLiftedQty',
  'balanceQty',
  'unliftedQty',
  'uniqueRoCount',
  'tpCount',
  'liftingPct',
  'epodDeliveredQty',
  'pendingEpodQty'
]);

export default function LiftingAgainstAllotmentDashboard({
  data = [],
  reportTitle = 'First Mile - Lifting Against Allotment',
  visibleColumns = null,
  activeTab = 'wheat',
  onTabChange,
  districtFilter = null,
  onDistrictFilterChange,
  commodityFilter = null,
  onCommodityFilterChange,
  roMonthFilter = null,
  onRoMonthFilterChange,
  tpDateFilter = null,
  onTpDateFilterChange,
  unliftedFilter = { mode: 'all', min: '', max: '' },
  onUnliftedFilterChange,
  searchTerm = '',
  onSearchTermChange,
  isMobile = false
}) {
  const [sortState, setSortState] = useState({ group: 'base', key: 'district', dir: 'asc' });

  const cleanMeta = useMemo(() => extractCleaningMeta(data), [data]);

  // Options for checkbox dropdowns (Commodity auto-reflects Wheat, Rice, or All for Combined tab!)
  const options = useMemo(
    () => getFilterOptions(data, activeTab === 'combined' ? 'all' : activeTab),
    [data, activeTab]
  );

  // Keep only commodities belonging to the active grain tab if user has a custom list selected
  const effectiveCommodityFilter = useMemo(() => {
    if (!Array.isArray(commodityFilter)) return null;
    const validSet = new Set(options.commodities);
    const matching = commodityFilter.filter((c) => validSet.has(c));
    // If previous selection was from the other grain tab, treat as All for this grain tab
    return matching.length === 0 && commodityFilter.length > 0 ? null : matching;
  }, [commodityFilter, options.commodities]);

  const effectiveGrain = activeTab === 'combined' ? 'all' : activeTab;
  const filteredGrainRows = useMemo(
    () =>
      filterLiftingAllotmentRows(data, {
        grain: effectiveGrain,
        districts: districtFilter,
        commodities: effectiveCommodityFilter,
        roMonths: roMonthFilter,
        tpDates: tpDateFilter,
        search: searchTerm
      }),
    [data, effectiveGrain, districtFilter, effectiveCommodityFilter, roMonthFilter, tpDateFilter, searchTerm]
  );

  // Also count rows for Wheat & Rice badges on tabs under shared filters (including Unlifted filter)
  const wheatCount = useMemo(
    () =>
      filterDistrictRowsByUnlifted(
        computeLiftingAllotmentMetrics(
          filterLiftingAllotmentRows(data, {
            grain: 'wheat',
            districts: districtFilter,
            roMonths: roMonthFilter,
            tpDates: tpDateFilter,
            search: searchTerm
          })
        ).districtSummary,
        unliftedFilter
      ).rows.length,
    [data, districtFilter, roMonthFilter, tpDateFilter, searchTerm, unliftedFilter]
  );

  const riceCount = useMemo(
    () =>
      filterDistrictRowsByUnlifted(
        computeLiftingAllotmentMetrics(
          filterLiftingAllotmentRows(data, {
            grain: 'rice',
            districts: districtFilter,
            roMonths: roMonthFilter,
            tpDates: tpDateFilter,
            search: searchTerm
          })
        ).districtSummary,
        unliftedFilter
      ).rows.length,
    [data, districtFilter, roMonthFilter, tpDateFilter, searchTerm, unliftedFilter]
  );

  const combinedData = useMemo(
    () =>
      computeCombinedWheatRiceRows(
        data,
        {
          districts: districtFilter,
          commodities: effectiveCommodityFilter,
          roMonths: roMonthFilter,
          tpDates: tpDateFilter,
          search: searchTerm
        },
        unliftedFilter
      ),
    [data, districtFilter, effectiveCommodityFilter, roMonthFilter, tpDateFilter, searchTerm, unliftedFilter]
  );

  const metrics = useMemo(() => computeLiftingAllotmentMetrics(filteredGrainRows), [filteredGrainRows]);

  const { rows: unliftedFilteredRows, totals } = useMemo(
    () => filterDistrictRowsByUnlifted(metrics.districtSummary, unliftedFilter),
    [metrics.districtSummary, unliftedFilter]
  );

  const sortedRows = useMemo(() => {
    const list = [...unliftedFilteredRows];
    const { key, dir } = sortState;
    list.sort((a, b) => {
      const av = a[key];
      const bv = b[key];
      if (typeof av === 'string' && typeof bv === 'string') {
        return dir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      return dir === 'asc' ? (Number(av) || 0) - (Number(bv) || 0) : (Number(bv) || 0) - (Number(av) || 0);
    });
    return list;
  }, [unliftedFilteredRows, sortState]);

  const sortedCombinedRows = useMemo(() => {
    const list = [...combinedData.rows];
    const { group, key, dir } = sortState;
    list.sort((a, b) => {
      if (key === 'district' || group === 'base') {
        return dir === 'asc' ? a.district.localeCompare(b.district) : b.district.localeCompare(a.district);
      }
      const av = Number(a?.[group]?.[key]) || 0;
      const bv = Number(b?.[group]?.[key]) || 0;
      return dir === 'asc' ? av - bv : bv - av;
    });
    return list;
  }, [combinedData.rows, sortState]);

  const activeColumns = useMemo(() => {
    if (Array.isArray(visibleColumns) && visibleColumns.length > 0) {
      const vis = visibleColumns.filter((c) => c.visible !== false);
      if (vis.length > 0) return vis;
    }
    return DEFAULT_COLS;
  }, [visibleColumns]);

  const hasSrNo = useMemo(
    () => activeColumns.some((c) => c.id === 'srNo'),
    [activeColumns]
  );

  const metricCols = useMemo(
    () => activeColumns.filter((c) => c.id !== 'district' && c.id !== 'srNo'),
    [activeColumns]
  );

  const toggleSort = (colId, group = 'base') => {
    setSortState((prev) =>
      prev.key === colId && prev.group === group
        ? { group, key: colId, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { group, key: colId, dir: colId === 'district' ? 'asc' : 'desc' }
    );
  };

  const hasAnyFilter = Boolean(
    districtFilter !== null ||
      effectiveCommodityFilter !== null ||
      roMonthFilter !== null ||
      tpDateFilter !== null ||
      (unliftedFilter && unliftedFilter.mode !== 'all') ||
      searchTerm.trim()
  );

  const handleReset = () => {
    onDistrictFilterChange?.(null);
    onCommodityFilterChange?.(null);
    onRoMonthFilterChange?.(null);
    onTpDateFilterChange?.(null);
    onUnliftedFilterChange?.({ mode: 'all', min: '', max: '' });
    onSearchTermChange?.('');
  };

  const renderCell = (row, colId, rowIdx = 0) => {
    if (colId === 'srNo') return <span style={{ color: 'var(--text-dim)', fontWeight: 500 }}>{rowIdx + 1}</span>;
    if (colId === 'district') return <span style={{ fontWeight: 600 }}>{row.district}</span>;
    if (colId === 'liftingPct') return `${Number(row.liftingPct || 0).toFixed(2)}%`;
    if (colId === 'uniqueRoCount' || colId === 'tpCount') return Number(row[colId] || 0).toLocaleString('en-IN');
    if (colId === 'balanceQty') {
      return (
        <span style={{ color: row.balanceQty > 0 ? '#d97706' : 'var(--text-muted)', fontWeight: 600 }}>
          {formatQty(row.balanceQty, 4)}
        </span>
      );
    }
    if (colId === 'unliftedQty') {
      return (
        <span style={{ color: row.unliftedQty > 0 ? '#dc2626' : '#15803d', fontWeight: 700 }}>
          {formatQty(row.unliftedQty, 4)}
        </span>
      );
    }
    if (colId === 'totalLiftedQty') {
      return <span style={{ color: '#059669', fontWeight: 700 }}>{formatQty(row.totalLiftedQty, 4)}</span>;
    }
    return <span style={{ fontWeight: 600 }}>{formatQty(row[colId], 4)}</span>;
  };

  const hasDistrictCol = useMemo(
    () => activeColumns.some((c) => c.id === 'district'),
    [activeColumns]
  );

  const renderTotalCell = (colId, idx) => {
    if (colId === 'srNo') return '';
    if (colId === 'district' || (!hasDistrictCol && idx === (hasSrNo ? 1 : 0))) {
      return `Grand Total (${sortedRows.length} Districts)`;
    }
    if (colId === 'liftingPct') return `${Number(totals.liftingPct || 0).toFixed(2)}%`;
    if (colId === 'uniqueRoCount' || colId === 'tpCount') return Number(totals[colId] || 0).toLocaleString('en-IN');
    return formatQty(totals[colId], 4);
  };

  return (
    <div className="glass-panel" style={{ padding: isMobile ? '12px' : '24px' }}>
      {/* Standard Filter Bar matching all other reports */}
      <div className="filter-bar">
        <h3 style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '1.15rem', fontWeight: '600', margin: 0 }}>
          <FileSpreadsheet size={20} className="logo-icon" />
          Report Preview
        </h3>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', width: isMobile ? '100%' : 'auto', flex: '1 1 auto', justifyContent: isMobile ? 'flex-start' : 'flex-end' }}>
          {/* Global Search */}
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center', width: isMobile ? '100%' : 'auto', flex: isMobile ? '1 1 100%' : '0 1 190px' }}>
            <Search size={16} style={{ position: 'absolute', left: '10px', color: 'var(--text-muted)' }} />
            <input
              type="text"
              placeholder="Search district / RO..."
              value={searchTerm}
              onChange={(e) => onSearchTermChange?.(e.target.value)}
              style={{
                padding: '8px 12px 8px 34px',
                borderRadius: '6px',
                border: '1px solid var(--border-color)',
                outline: 'none',
                background: 'var(--bg-panel)',
                color: 'var(--text-main)',
                fontSize: '0.88rem',
                width: '100%'
              }}
            />
          </div>

          <Filter size={18} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />

          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', flex: isMobile ? '1 1 100%' : '0 1 auto' }}>
            <MultiSelectDropdown
              placeholder="District"
              options={options.districts}
              selected={districtFilter}
              onChange={onDistrictFilterChange}
            />
            <MultiSelectDropdown
              placeholder="Commodity"
              options={options.commodities}
              selected={effectiveCommodityFilter}
              onChange={onCommodityFilterChange}
            />
            <MultiSelectDropdown
              placeholder="RO Month"
              options={options.roMonths}
              selected={roMonthFilter}
              onChange={onRoMonthFilterChange}
            />
            <MultiSelectDropdown
              placeholder="TP Date"
              options={options.tpDates}
              selected={tpDateFilter}
              onChange={onTpDateFilterChange}
            />

            {/* Unlifted Qty(MT) Filter */}
            <select
              value={unliftedFilter?.mode || 'all'}
              onChange={(e) =>
                onUnliftedFilterChange?.({
                  mode: e.target.value,
                  min: unliftedFilter?.min || '',
                  max: unliftedFilter?.max || ''
                })
              }
              title="Filter by Unlifted Qty (MT)"
              className="btn-secondary"
              style={{
                padding: '8px 10px',
                fontSize: '0.85rem',
                cursor: 'pointer',
                minWidth: '165px',
                flex: isMobile ? '1 1 100%' : '0 1 auto'
              }}
            >
              <option value="all">Unlifted Qty: All</option>
              <option value="gt0">Unlifted &gt; 0 MT</option>
              <option value="eq0">Unlifted = 0 MT</option>
              <option value="gt100">Unlifted &ge; 100 MT</option>
              <option value="gt500">Unlifted &ge; 500 MT</option>
              <option value="gt1000">Unlifted &ge; 1,000 MT</option>
              <option value="custom">Unlifted Custom Range</option>
            </select>

            {unliftedFilter?.mode === 'custom' && (
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  type="number"
                  placeholder="Min MT"
                  value={unliftedFilter.min ?? ''}
                  onChange={(e) => onUnliftedFilterChange?.({ ...unliftedFilter, min: e.target.value })}
                  style={{
                    width: '86px',
                    padding: '7px 8px',
                    borderRadius: '6px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-input)',
                    color: 'var(--text-main)',
                    fontSize: '0.84rem'
                  }}
                />
                <span style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>to</span>
                <input
                  type="number"
                  placeholder="Max MT"
                  value={unliftedFilter.max ?? ''}
                  onChange={(e) => onUnliftedFilterChange?.({ ...unliftedFilter, max: e.target.value })}
                  style={{
                    width: '86px',
                    padding: '7px 8px',
                    borderRadius: '6px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-input)',
                    color: 'var(--text-main)',
                    fontSize: '0.84rem'
                  }}
                />
              </div>
            )}

            {hasAnyFilter && (
              <button
                type="button"
                className="btn-secondary"
                onClick={handleReset}
                style={{ padding: '7px 11px', fontSize: '0.82rem', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                title="Reset all filters"
              >
                <RotateCcw size={14} /> Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Subtle Cleaning & Formula Strip */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '8px',
          marginBottom: '14px',
          padding: '8px 12px',
          borderRadius: '8px',
          background: 'rgba(148, 163, 184, 0.08)',
          border: '1px solid var(--border-color)',
          fontSize: '0.78rem',
          color: 'var(--text-muted)'
        }}
      >
        <span>
          Cleaned: <strong>{cleanMeta.validRows.toLocaleString()}</strong> valid TPs (Excluded{' '}
          <strong>{cleanMeta.cancelRemoved.toLocaleString()}</strong> <code>_cancel</code> &amp;{' '}
          <strong>{cleanMeta.blankTpDateRemoved.toLocaleString()}</strong> blank TP Date) ·{' '}
          <strong>Total RO Quantity(MT)</strong> counted once per unique RO ID ({metrics.kpi.uniqueRoCount.toLocaleString()} ROs)
        </span>
        <span>
          Balance = Total RO − Total Lifting · Unlifted = Total RO − EPOD Delivered
        </span>
      </div>

      {/* Standard 2 Report Tabs: Wheat Report & Rice Report */}
      <div className="report-tabs" style={{ display: 'flex', gap: '10px', marginBottom: '16px', borderBottom: '1px solid var(--border-color)', paddingBottom: '0', flexWrap: 'wrap' }}>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'wheat' ? 'active' : ''}`}
          onClick={() => onTabChange?.('wheat')}
          style={{
            padding: '10px 20px',
            background: 'none',
            border: 'none',
            borderBottom: activeTab === 'wheat' ? '2px solid var(--primary-color)' : '2px solid transparent',
            color: activeTab === 'wheat' ? 'var(--primary-color)' : 'var(--text-muted)',
            fontWeight: activeTab === 'wheat' ? '600' : 'normal',
            cursor: 'pointer',
            fontSize: '1rem'
          }}
        >
          Wheat Report ({wheatCount})
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'rice' ? 'active' : ''}`}
          onClick={() => onTabChange?.('rice')}
          style={{
            padding: '10px 20px',
            background: 'none',
            border: 'none',
            borderBottom: activeTab === 'rice' ? '2px solid var(--primary-color)' : '2px solid transparent',
            color: activeTab === 'rice' ? 'var(--primary-color)' : 'var(--text-muted)',
            fontWeight: activeTab === 'rice' ? '600' : 'normal',
            cursor: 'pointer',
            fontSize: '1rem'
          }}
        >
          Rice Report ({riceCount})
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'combined' ? 'active' : ''}`}
          onClick={() => onTabChange?.('combined')}
          style={{
            padding: '10px 20px',
            background: 'none',
            border: 'none',
            borderBottom: activeTab === 'combined' ? '2px solid var(--primary-color)' : '2px solid transparent',
            color: activeTab === 'combined' ? 'var(--primary-color)' : 'var(--text-muted)',
            fontWeight: activeTab === 'combined' ? '600' : 'normal',
            cursor: 'pointer',
            fontSize: '1rem'
          }}
        >
          Wheat &amp; Rice (Grouped) ({combinedData.rows.length})
        </button>

        {/* Individual Tab Excel / PDF & All-3 Export Controls */}
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', paddingBottom: '6px' }}>
          <button
            type="button"
            className="btn-secondary"
            style={{ padding: '6px 11px', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            title={`Download ${activeTab === 'wheat' ? 'Wheat Report' : activeTab === 'rice' ? 'Rice Report' : 'Wheat & Rice Grouped'} Excel`}
            onClick={() =>
              exportLiftingAllotmentExcel(
                data,
                reportTitle,
                {
                  districts: districtFilter,
                  commodities: effectiveCommodityFilter,
                  roMonths: roMonthFilter,
                  tpDates: tpDateFilter,
                  search: searchTerm
                },
                unliftedFilter,
                visibleColumns,
                '',
                { activeTab }
              )
            }
          >
            <Download size={13} />
            {activeTab === 'wheat' ? 'Wheat Excel' : activeTab === 'rice' ? 'Rice Excel' : 'Grouped Excel'}
          </button>
          <button
            type="button"
            className="btn-secondary"
            style={{ padding: '6px 11px', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            title={`Download ${activeTab === 'wheat' ? 'Wheat Report' : activeTab === 'rice' ? 'Rice Report' : 'Wheat & Rice Grouped'} PDF`}
            onClick={() =>
              exportLiftingAllotmentPDF(
                data,
                reportTitle,
                {
                  districts: districtFilter,
                  commodities: effectiveCommodityFilter,
                  roMonths: roMonthFilter,
                  tpDates: tpDateFilter,
                  search: searchTerm
                },
                unliftedFilter,
                visibleColumns,
                '',
                { activeTab, orientation: activeTab === 'combined' || activeColumns.length > 6 ? 'landscape' : 'portrait' }
              )
            }
          >
            <FileDown size={13} />
            {activeTab === 'wheat' ? 'Wheat PDF' : activeTab === 'rice' ? 'Rice PDF' : 'Grouped PDF'}
          </button>
          <button
            type="button"
            className="btn-secondary"
            style={{ padding: '6px 11px', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            title="Download All 3 Reports (Wheat + Rice + Grouped) in 1 Excel Workbook"
            onClick={() =>
              exportLiftingAllotmentExcel(
                data,
                reportTitle,
                {
                  districts: districtFilter,
                  commodities: effectiveCommodityFilter,
                  roMonths: roMonthFilter,
                  tpDates: tpDateFilter,
                  search: searchTerm
                },
                unliftedFilter,
                visibleColumns,
                '',
                { activeTab: 'all' }
              )
            }
          >
            <Download size={13} />
            All 3 Excel
          </button>
        </div>
      </div>

      {/* Standard Table Container matching all other reports */}
      {activeTab === 'combined' ? (
        sortedCombinedRows.length === 0 ? (
          <div style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
            <AlertTriangle size={26} style={{ color: '#f59e0b' }} />
            <div>No Wheat or Rice records match the selected filters.</div>
            {hasAnyFilter && (
              <button type="button" className="btn-secondary" onClick={handleReset}>
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <div className="table-container" style={{ marginTop: 0 }}>
            <style>{`
              .table-container table.laa-grouped-table thead tr:first-child th {
                position: sticky !important;
                top: 0 !important;
                z-index: 12 !important;
                height: 38px !important;
                box-sizing: border-box;
              }
              .table-container table.laa-grouped-table thead tr:nth-child(2) th {
                position: sticky !important;
                top: 38px !important;
                z-index: 11 !important;
              }
              .table-container table.laa-grouped-table th.laa-th-wheat {
                background: #fef3c7 !important;
                color: #92400e !important;
              }
              .table-container table.laa-grouped-table th.laa-th-rice {
                background: #d1fae5 !important;
                color: #065f46 !important;
              }
              .table-container table.laa-grouped-table th.laa-th-wheat-sub {
                background: #fffbeb !important;
                color: #78350f !important;
              }
              .table-container table.laa-grouped-table th.laa-th-rice-sub {
                background: #ecfdf5 !important;
                color: #065f46 !important;
              }
            `}</style>
            <div className="table-scroll-hint">
              <span>← Swipe horizontally to see Wheat &amp; Rice grouped columns →</span>
            </div>
            <table className="laa-grouped-table">
              <thead>
                <tr>
                  {hasSrNo && (
                    <th
                      rowSpan={2}
                      style={{
                        textAlign: 'center',
                        verticalAlign: 'middle',
                        userSelect: 'none',
                        width: '60px'
                      }}
                    >
                      Sr. No.
                    </th>
                  )}
                  <th
                    rowSpan={2}
                    onClick={() => toggleSort('district', 'base')}
                    style={{
                      cursor: 'pointer',
                      textAlign: 'left',
                      verticalAlign: 'middle',
                      userSelect: 'none',
                      borderRight: '2px solid var(--border-color)'
                    }}
                    title="Sort by District"
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      District
                      <ArrowUpDown size={12} style={{ opacity: sortState.key === 'district' ? 1 : 0.4 }} />
                    </span>
                  </th>
                  {metricCols.length > 0 && (
                    <>
                      <th
                        colSpan={metricCols.length}
                        className="laa-th-wheat"
                        style={{
                          textAlign: 'left',
                          paddingLeft: '14px',
                          fontWeight: 700,
                          letterSpacing: '0.05em',
                          borderRight: '2px solid var(--border-color)'
                        }}
                      >
                        WHEAT
                      </th>
                      <th
                        colSpan={metricCols.length}
                        className="laa-th-rice"
                        style={{
                          textAlign: 'left',
                          paddingLeft: '14px',
                          fontWeight: 700,
                          letterSpacing: '0.05em'
                        }}
                      >
                        RICE
                      </th>
                    </>
                  )}
                </tr>
                <tr>
                  {metricCols.map((col, i) => (
                    <th
                      key={`w-${col.id}`}
                      className="laa-th-wheat-sub"
                      onClick={() => toggleSort(col.id, 'wheat')}
                      style={{
                        cursor: 'pointer',
                        textAlign: 'right',
                        userSelect: 'none',
                        borderRight: i === metricCols.length - 1 ? '2px solid var(--border-color)' : undefined
                      }}
                      title={`Sort by Wheat ${col.label}`}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', justifyContent: 'flex-end' }}>
                        {col.label}
                        <ArrowUpDown size={11} style={{ opacity: sortState.group === 'wheat' && sortState.key === col.id ? 1 : 0.4 }} />
                      </span>
                    </th>
                  ))}
                  {metricCols.map((col) => (
                    <th
                      key={`r-${col.id}`}
                      className="laa-th-rice-sub"
                      onClick={() => toggleSort(col.id, 'rice')}
                      style={{
                        cursor: 'pointer',
                        textAlign: 'right',
                        userSelect: 'none'
                      }}
                      title={`Sort by Rice ${col.label}`}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', justifyContent: 'flex-end' }}>
                        {col.label}
                        <ArrowUpDown size={11} style={{ opacity: sortState.group === 'rice' && sortState.key === col.id ? 1 : 0.4 }} />
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sortedCombinedRows.map((row, rowIdx) => (
                  <tr key={row.district}>
                    {hasSrNo && (
                      <td style={{ textAlign: 'center', color: 'var(--text-dim)', fontWeight: 500 }}>
                        {rowIdx + 1}
                      </td>
                    )}
                    <td style={{ fontWeight: 600, borderRight: '2px solid var(--border-color)' }}>{row.district}</td>
                    {metricCols.map((col, i) => (
                      <td
                        key={`w-${row.district}-${col.id}`}
                        style={{
                          textAlign: 'right',
                          fontFamily: "'JetBrains Mono', monospace",
                          borderRight: i === metricCols.length - 1 ? '2px solid var(--border-color)' : undefined
                        }}
                      >
                        {renderCell(row.wheat, col.id)}
                      </td>
                    ))}
                    {metricCols.map((col) => (
                      <td
                        key={`r-${row.district}-${col.id}`}
                        style={{
                          textAlign: 'right',
                          fontFamily: "'JetBrains Mono', monospace"
                        }}
                      >
                        {renderCell(row.rice, col.id)}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr className="subtotal-row grand-total-row">
                  {hasSrNo && <td style={{ fontSize: '1.05rem', textAlign: 'center' }}></td>}
                  <td style={{ fontSize: '1.05rem', borderRight: '2px solid var(--border-color)' }}>
                    Grand Total ({sortedCombinedRows.length} Districts)
                  </td>
                  {metricCols.map((col, i) => (
                    <td
                      key={`wt-${col.id}`}
                      style={{
                        fontSize: '1.05rem',
                        textAlign: 'right',
                        fontFamily: "'JetBrains Mono', monospace",
                        borderRight: i === metricCols.length - 1 ? '2px solid var(--border-color)' : undefined
                      }}
                    >
                      {col.id === 'liftingPct'
                        ? `${Number(combinedData.totals.wheat.liftingPct || 0).toFixed(2)}%`
                        : col.id === 'uniqueRoCount' || col.id === 'tpCount'
                        ? Number(combinedData.totals.wheat[col.id] || 0).toLocaleString('en-IN')
                        : formatQty(combinedData.totals.wheat[col.id], 4)}
                    </td>
                  ))}
                  {metricCols.map((col) => (
                    <td
                      key={`rt-${col.id}`}
                      style={{
                        fontSize: '1.05rem',
                        textAlign: 'right',
                        fontFamily: "'JetBrains Mono', monospace"
                      }}
                    >
                      {col.id === 'liftingPct'
                        ? `${Number(combinedData.totals.rice.liftingPct || 0).toFixed(2)}%`
                        : col.id === 'uniqueRoCount' || col.id === 'tpCount'
                        ? Number(combinedData.totals.rice[col.id] || 0).toLocaleString('en-IN')
                        : formatQty(combinedData.totals.rice[col.id], 4)}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )
      ) : sortedRows.length === 0 ? (
        <div style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
          <AlertTriangle size={26} style={{ color: '#f59e0b' }} />
          <div>No {activeTab === 'wheat' ? 'Wheat' : 'Rice'} records match the selected filters.</div>
          {hasAnyFilter && (
            <button type="button" className="btn-secondary" onClick={handleReset}>
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <div className="table-container" style={{ marginTop: 0 }}>
          <div className="table-scroll-hint">
            <span>← Swipe horizontally to see all columns →</span>
          </div>
          <table>
            <thead>
              <tr>
                {activeColumns.map((col) => {
                  const isNum = NUMERIC_COLS.has(col.id);
                  const isSr = col.id === 'srNo';
                  return (
                    <th
                      key={col.id}
                      onClick={() => !isSr && toggleSort(col.id)}
                      style={{
                        cursor: isSr ? 'default' : 'pointer',
                        textAlign: isSr ? 'center' : (isNum ? 'right' : 'left'),
                        userSelect: 'none'
                      }}
                      title={isSr ? 'Serial Number' : `Sort by ${col.label}`}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', justifyContent: isSr ? 'center' : (isNum ? 'flex-end' : 'flex-start') }}>
                        {col.label}
                        {!isSr && <ArrowUpDown size={12} style={{ opacity: sortState.key === col.id ? 1 : 0.4 }} />}
                      </span>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {sortedRows.map((row, rowIdx) => (
                <tr key={row.district}>
                  {activeColumns.map((col) => {
                    const isNum = NUMERIC_COLS.has(col.id);
                    const isSr = col.id === 'srNo';
                    return (
                      <td
                        key={col.id}
                        style={{
                          textAlign: isSr ? 'center' : (isNum ? 'right' : 'left'),
                          fontFamily: isNum ? "'JetBrains Mono', monospace" : 'inherit'
                        }}
                      >
                        {renderCell(row, col.id, rowIdx)}
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr className="subtotal-row grand-total-row">
                {activeColumns.map((col, idx) => {
                  const isNum = NUMERIC_COLS.has(col.id);
                  return (
                    <td
                      key={col.id}
                      style={{
                        fontSize: '1.05rem',
                        textAlign: isNum && idx > 0 ? 'right' : 'left',
                        fontFamily: isNum && idx > 0 ? "'JetBrains Mono', monospace" : 'inherit'
                      }}
                    >
                      {renderTotalCell(col.id, idx)}
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

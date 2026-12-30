import React, { useState, useMemo } from 'react';
import {
  Truck,
  Building2,
  FileText,
  MapPin,
  Camera,
  Images,
  Repeat,
  AlertCircle,
  Settings,
  History,
  Layers,
  ShieldCheck,
  Sparkles,
  ArrowUpRight,
  Search,
  Database,
  CheckCircle2,
  FileSpreadsheet,
  Route,
  Cpu,
  Activity
} from 'lucide-react';
import { APP_VERSION, APP_NAME } from '../version';

/**
 * 3D-lit custom vector category icon badge for sidebar headers and studio cards.
 */
export function StudioCategoryIcon({ category = 'firstMile', size = 20 }) {
  const configs = {
    miller: {
      bg: 'linear-gradient(135deg, #F59E0B 0%, #D97706 100%)',
      shadow: 'rgba(245, 158, 11, 0.38)',
      path: (
        <>
          <path d="M3 20h18M5 20V9l7-4 7 4v11" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M9 20v-5h6v5M9 11h6" stroke="#FEF3C7" strokeWidth="1.6" strokeLinecap="round" />
        </>
      )
    },
    firstMile: {
      bg: 'linear-gradient(135deg, #FF5B00 0%, #EA580C 100%)',
      shadow: 'rgba(255, 91, 0, 0.4)',
      path: (
        <>
          <path d="M2 16V7a2 2 0 0 1 2-2h9v11H2ZM13 9h4.2l2.8 3.2V16h-7V9Z" stroke="#fff" strokeWidth="1.75" strokeLinejoin="round" />
          <circle cx="6.5" cy="17.5" r="2" fill="#FFF7ED" stroke="#fff" strokeWidth="1.4" />
          <circle cx="16.5" cy="17.5" r="2" fill="#FFF7ED" stroke="#fff" strokeWidth="1.4" />
        </>
      )
    },
    lastMile: {
      bg: 'linear-gradient(135deg, #3B82F6 0%, #1D4ED8 100%)',
      shadow: 'rgba(59, 130, 246, 0.38)',
      path: (
        <>
          <path d="M12 21s-6-5.2-6-10a6 6 0 1 1 12 0c0 4.8-6 10-6 10Z" stroke="#fff" strokeWidth="1.8" strokeLinejoin="round" />
          <circle cx="12" cy="11" r="2.2" fill="#DBEAFE" />
        </>
      )
    },
    penalty: {
      bg: 'linear-gradient(135deg, #EF4444 0%, #B91C1C 100%)',
      shadow: 'rgba(239, 68, 68, 0.38)',
      path: (
        <>
          <path d="M12 3 2.8 19a1.2 1.2 0 0 0 1.04 1.8h16.32A1.2 1.2 0 0 0 21.2 19L12 3Z" stroke="#fff" strokeWidth="1.75" strokeLinejoin="round" />
          <path d="M12 9.5v4.5M12 16.8h.01" stroke="#FEE2E2" strokeWidth="2" strokeLinecap="round" />
        </>
      )
    },
    analytics: {
      bg: 'linear-gradient(135deg, #10B981 0%, #047857 100%)',
      shadow: 'rgba(16, 185, 129, 0.38)',
      path: (
        <>
          <path d="M4 19V5M4 19h16" stroke="#D1FAE5" strokeWidth="1.6" strokeLinecap="round" />
          <path d="m7.5 14.5 3.5-4 3.2 2.4L19 7.5" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="19" cy="7.5" r="1.6" fill="#fff" />
        </>
      )
    },
    master: {
      bg: 'linear-gradient(135deg, #8B5CF6 0%, #6D28D9 100%)',
      shadow: 'rgba(139, 92, 246, 0.38)',
      path: (
        <>
          <ellipse cx="12" cy="6.5" rx="7" ry="2.6" stroke="#fff" strokeWidth="1.7" />
          <path d="M5 6.5v5c0 1.44 3.13 2.6 7 2.6s7-1.16 7-2.6v-5" stroke="#EDE9FE" strokeWidth="1.7" />
          <path d="M5 11.5v5c0 1.44 3.13 2.6 7 2.6s7-1.16 7-2.6v-5" stroke="#fff" strokeWidth="1.7" />
        </>
      )
    }
  };

  const cfg = configs[category] || configs.firstMile;

  return (
    <span
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: `${Math.round(size * 0.3)}px`,
        background: cfg.bg,
        boxShadow: `0 3px 10px ${cfg.shadow}, inset 0 1px 0 rgba(255,255,255,0.35)`,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0
      }}
    >
      <svg width={Math.round(size * 0.62)} height={Math.round(size * 0.62)} viewBox="0 0 24 24" fill="none">
        {cfg.path}
      </svg>
    </span>
  );
}

/**
 * Custom isometric supply-chain telemetry graphic rendered inside the Welcome Hero Banner.
 */
function SupplyChainHeroGraphic() {
  return (
    <svg
      viewBox="0 0 460 280"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{ width: '100%', maxWidth: '460px', height: 'auto', display: 'block' }}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="studioHeroGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FF5B00" stopOpacity="0.34" />
          <stop offset="55%" stopColor="#3B82F6" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#0B1120" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="routeArc1" x1="60" y1="200" x2="230" y2="95" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#FF5B00" />
        </linearGradient>
        <linearGradient id="routeArc2" x1="230" y1="95" x2="395" y2="180" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#10B981" />
        </linearGradient>
        <linearGradient id="glassCardFill" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1E293B" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#0F172A" stopOpacity="0.88" />
        </linearGradient>
      </defs>

      {/* Atmospheric glow */}
      <circle cx="235" cy="140" r="135" fill="url(#studioHeroGlow)" />

      {/* Subtle radar rings */}
      <circle cx="235" cy="140" r="112" stroke="rgba(148, 163, 184, 0.14)" strokeWidth="1" strokeDasharray="4 6" />
      <circle cx="235" cy="140" r="78" stroke="rgba(59, 130, 246, 0.2)" strokeWidth="1" strokeDasharray="3 5" />

      {/* Base isometric grid lines */}
      <path d="M40 220 L230 258 L420 220 L230 182 Z" fill="rgba(15, 23, 42, 0.65)" stroke="rgba(148, 163, 184, 0.18)" strokeWidth="1" />
      <path d="M135 201 L325 239 M325 201 L135 239" stroke="rgba(148, 163, 184, 0.1)" strokeWidth="1" />

      {/* Glowing Telemetry Paths */}
      <path
        d="M84 192 C125 128, 168 104, 230 96"
        stroke="url(#routeArc1)"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray="6 6"
      >
        <animate attributeName="stroke-dashoffset" values="24;0" dur="1.8s" repeatCount="indefinite" />
      </path>
      <path
        d="M230 96 C295 104, 342 130, 384 176"
        stroke="url(#routeArc2)"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray="6 6"
      >
        <animate attributeName="stroke-dashoffset" values="24;0" dur="1.8s" repeatCount="indefinite" />
      </path>

      {/* Node 1: Miller / Origin Card */}
      <g transform="translate(22, 148)">
        <rect width="128" height="62" rx="12" fill="url(#glassCardFill)" stroke="rgba(245, 158, 11, 0.45)" strokeWidth="1.2" />
        <circle cx="24" cy="31" r="14" fill="rgba(245, 158, 11, 0.18)" stroke="#F59E0B" strokeWidth="1.2" />
        <path d="M18 35v-6l6-3.5 6 3.5v6H18Z" stroke="#FBBF24" strokeWidth="1.5" strokeLinejoin="round" />
        <text x="46" y="27" fill="#F8FAFC" fontSize="10.5" fontWeight="700" fontFamily="Outfit, sans-serif">MILLER HUB</text>
        <text x="46" y="42" fill="#94A3B8" fontSize="9" fontFamily="Inter, sans-serif">Grain Dispatch</text>
      </g>

      {/* Node 2: Central First Mile Hub */}
      <g transform="translate(154, 42)">
        <rect width="152" height="72" rx="14" fill="url(#glassCardFill)" stroke="rgba(255, 91, 0, 0.55)" strokeWidth="1.4" />
        <circle cx="28" cy="36" r="16" fill="rgba(255, 91, 0, 0.2)" stroke="#FF5B00" strokeWidth="1.4" />
        <path d="M19 40V32h11v8H19Zm11-6h4l2.5 2.8V40H30v-6Z" stroke="#FB923C" strokeWidth="1.4" strokeLinejoin="round" />
        <circle cx="23" cy="41.5" r="1.8" fill="#FDBA74" />
        <circle cx="33" cy="41.5" r="1.8" fill="#FDBA74" />
        <text x="54" y="30" fill="#FFFFFF" fontSize="11" fontWeight="700" fontFamily="Outfit, sans-serif">FIRST MILE HUB</text>
        <text x="54" y="45" fill="#CBD5E1" fontSize="9" fontFamily="Inter, sans-serif">1,070 Master Vehicles</text>
        <rect x="54" y="51" width="62" height="6" rx="3" fill="rgba(16, 185, 129, 0.25)" />
        <rect x="54" y="51" width="44" height="6" rx="3" fill="#10B981" />
      </g>

      {/* Node 3: Last Mile Delivery Card */}
      <g transform="translate(308, 146)">
        <rect width="132" height="64" rx="12" fill="url(#glassCardFill)" stroke="rgba(16, 185, 129, 0.5)" strokeWidth="1.2" />
        <circle cx="24" cy="32" r="14" fill="rgba(16, 185, 129, 0.18)" stroke="#10B981" strokeWidth="1.2" />
        <path d="M24 39s-4.5-3.8-4.5-7.4a4.5 4.5 0 1 1 9 0c0 3.6-4.5 7.4-4.5 7.4Z" stroke="#34D399" strokeWidth="1.5" />
        <circle cx="24" cy="31.5" r="1.6" fill="#A7F3D0" />
        <text x="46" y="28" fill="#F8FAFC" fontSize="10.5" fontWeight="700" fontFamily="Outfit, sans-serif">LAST MILE</text>
        <text x="46" y="43" fill="#34D399" fontSize="9" fontFamily="Inter, sans-serif">EPOD · GPS · FPS</text>
      </g>

      {/* Moving telemetry beacons */}
      <circle cx="230" cy="96" r="4.5" fill="#FF5B00">
        <animate attributeName="r" values="3.5;6;3.5" dur="2s" repeatCount="indefinite" />
        <animate attributeName="opacity" values="1;0.45;1" dur="2s" repeatCount="indefinite" />
      </circle>
      <circle cx="84" cy="192" r="4" fill="#F59E0B" />
      <circle cx="384" cy="176" r="4" fill="#10B981" />
    </svg>
  );
}

const REPORT_MODULES = [
  {
    id: 'first-mile-vehicle-registered',
    title: 'First Mile Vehicle Registered',
    desc: 'District & Transporter-wise registered fleet audit, multi-mapping detection & RO4 trip usage.',
    category: 'firstMile',
    categoryLabel: 'First Mile',
    badge: 'NEW v4',
    icon: Truck
  },
  {
    id: 'first-mile-epod',
    title: 'First Mile EPOD',
    desc: 'End-to-end First Mile EPOD tracking, trip completion rates and godown dispatch verification.',
    category: 'firstMile',
    categoryLabel: 'First Mile',
    icon: FileText
  },
  {
    id: 'lifting-report',
    title: 'Lifting Report',
    desc: 'Commodity & miller-wise lifting quantities, TP creation breakdown & pending EPOD reconciliations.',
    category: 'firstMile',
    categoryLabel: 'First Mile',
    icon: Layers
  },
  {
    id: 'lifting-against-allotment',
    title: 'Lifting Against Allotment',
    desc: 'Auto-cleans _cancel & blank TP dates, deduplicates Total RO Quantity(MT) by unique RO ID, with TP Date, RO Month, District & Commodity filters.',
    category: 'firstMile',
    categoryLabel: 'First Mile',
    icon: Layers
  },
  {
    id: 'ro-allocation-dsm',
    title: 'RO Allocation (DSM)',
    desc: 'DSM release order allocations, target vs final lifted tonnage and route-wise variance checks.',
    category: 'firstMile',
    categoryLabel: 'First Mile',
    icon: Route
  },
  {
    id: 'vehicle-assigned',
    title: 'Vehicle Assigned (FM)',
    desc: 'Daily First Mile vehicle assignment counts paired with transporter and branch coverage.',
    category: 'firstMile',
    categoryLabel: 'First Mile',
    icon: Truck
  },
  {
    id: 'weighbridge-report',
    title: 'Weighbridge Report',
    desc: 'Gross, tare & net weight variance auditing across districts and registered weighbridge vendors.',
    category: 'firstMile',
    categoryLabel: 'First Mile',
    icon: ShieldCheck
  },
  {
    id: 'last-mile-epod',
    title: 'Last Mile EPOD',
    desc: 'FPS delivery tracking, missing godowns audit, DC-wise summaries and district SLA metrics.',
    category: 'lastMile',
    categoryLabel: 'Last Mile',
    icon: MapPin
  },
  {
    id: 'last-mile-vehicle-assigned',
    title: 'Last Mile Vehicle Assigned',
    desc: 'Last Mile fleet dispatch readiness, assigned truck rosters and district utilization checks.',
    category: 'lastMile',
    categoryLabel: 'Last Mile',
    icon: Truck
  },
  {
    id: 'last-mile-imei',
    title: 'Last Mile IMEI Report',
    desc: 'GPS device IMEI telemetry health, active ping status & remark-filtered compliance tracking.',
    category: 'lastMile',
    categoryLabel: 'Last Mile',
    icon: Cpu
  },
  {
    id: 'last-mile-commodity',
    title: 'Last Mile Commodity Wise',
    desc: 'Bag/tin/carton/pouch weight reconciliations and FPS-level commodity delivery breakdowns.',
    category: 'lastMile',
    categoryLabel: 'Last Mile',
    icon: FileSpreadsheet
  },
  {
    id: 'last-mile-insight',
    title: 'Last Mile Insight',
    desc: 'Executive EPOD %, Aadhaar Verified Members, Godown/FPS Geofence Radius & LR-wise DC Command Center.',
    category: 'lastMile',
    categoryLabel: 'Last Mile',
    icon: Activity
  },
  {
    id: 'godown-to-miller',
    title: 'Godown to Miller',
    desc: 'District dispatch monitoring from GSCSCL godowns to milling facilities with pending alerts.',
    category: 'miller',
    categoryLabel: 'Miller',
    icon: Truck
  },
  {
    id: 'miller-to-godown',
    title: 'Miller to GSCSCL',
    desc: 'Processed grain inbound tracking from millers back to destination GSCSCL godowns.',
    category: 'miller',
    categoryLabel: 'Miller',
    icon: Building2
  },
  {
    id: 'penalty-epod',
    title: 'Last Mile EPOD Penalty',
    desc: 'Automated SLA delay calculation & penalty slab breakdowns for pending Last Mile EPODs.',
    category: 'penalty',
    categoryLabel: 'Penalty',
    icon: AlertCircle
  },
  {
    id: 'gps-analysis',
    title: 'GPS Data Analysis',
    desc: 'Interactive Gujarat corridor plotting, distance anomalies and GPS route accuracy heatmaps.',
    category: 'analytics',
    categoryLabel: 'Analytics',
    icon: MapPin
  },
  {
    id: 'epod-photo-analysis',
    title: 'EPOD Photo Analysis',
    desc: 'AI-assisted proof-of-delivery photo inspection, blur/duplicate checks & verification gallery.',
    category: 'analytics',
    categoryLabel: 'Analytics',
    icon: Camera
  },
  {
    id: 'image-gallery',
    title: 'Image Gallery',
    desc: 'Unified gallery view of all RO4 & EPOD trip photos with lightbox navigation, zoom/rotate & grid PDF export.',
    category: 'analytics',
    categoryLabel: 'Analytics',
    badge: 'NEW',
    icon: Images
  },
  {
    id: 'login-activity',
    title: 'Login Activity Report',
    desc: 'District-wise portal attendance, compliance matrix, odd-hour & shared IP audit for Gov. of Gujarat.',
    category: 'analytics',
    categoryLabel: 'Analytics',
    badge: 'NEW',
    icon: ShieldCheck
  },
  {
    id: 'lm-alerts',
    title: 'LM Alerts Report',
    desc: 'LM Alert Event Id trigger cycles, per-alert configuration thresholds, rapid-glitch anomalies & vehicle hotspots.',
    category: 'analytics',
    categoryLabel: 'Analytics',
    badge: 'NEW',
    icon: AlertCircle
  },
  {
    id: 'multi-trip-analysis',
    title: 'Multi-Trip Analysis',
    desc: 'Detect overlapping or rapid multi-trip vehicle turnarounds across districts in seconds.',
    category: 'analytics',
    categoryLabel: 'Analytics',
    icon: Repeat
  },
  {
    id: 'eta-route',
    title: 'ETA Route Engine',
    desc: 'Truck & car corridor ETA matrix calculation powered by Google Routes with rest-stop modeling.',
    category: 'analytics',
    categoryLabel: 'Analytics',
    icon: Route
  },
  {
    id: 'monthly',
    title: 'Monthly Overview',
    desc: 'Executive monthly rollup across districts combining saved history snapshots and KPI trends.',
    category: 'analytics',
    categoryLabel: 'Analytics',
    icon: Layers
  },
  {
    id: 'history',
    title: 'Report History Vault',
    desc: 'Restore previously generated reports directly from local IndexedDB storage instantaneously.',
    category: 'analytics',
    categoryLabel: 'Analytics',
    icon: History
  },
  {
    id: 'customize-report',
    title: 'Customize Report',
    desc: 'Configure column alias mappings, PDF company title branding and watermark presets.',
    category: 'master',
    categoryLabel: 'Master Data',
    icon: Settings
  }
];

export default function WelcomeStudioDashboard({ reportData = {}, onSelectReport, onOpenVersionModal }) {
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const loadedCount = useMemo(() => {
    return Object.values(reportData || {}).filter(arr => Array.isArray(arr) && arr.length > 0).length;
  }, [reportData]);

  const totalLoadedRows = useMemo(() => {
    return Object.values(reportData || {}).reduce((sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0), 0);
  }, [reportData]);

  const filteredModules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return REPORT_MODULES.filter(m => {
      if (selectedCategory !== 'all' && m.category !== selectedCategory) return false;
      if (!q) return true;
      return m.title.toLowerCase().includes(q) || m.desc.toLowerCase().includes(q) || m.categoryLabel.toLowerCase().includes(q);
    });
  }, [selectedCategory, searchQuery]);

  const categories = [
    { id: 'all', label: `All Modules (${REPORT_MODULES.length})` },
    { id: 'firstMile', label: 'First Mile' },
    { id: 'lastMile', label: 'Last Mile' },
    { id: 'miller', label: 'Miller' },
    { id: 'analytics', label: 'Analytics & AI' },
    { id: 'penalty', label: 'Penalty' },
    { id: 'master', label: 'Master Data' }
  ];

  return (
    <div className="welcome-studio-wrapper">
      {/* Obsidian Command Hero Banner */}
      <section className="studio-hero-banner">
        <div className="studio-hero-bg-grid" />
        <div className="studio-hero-content">
          <div className="studio-hero-left">
            <div className="studio-hero-pills">
              <button type="button" className="studio-v4-chip" onClick={onOpenVersionModal}>
                <Sparkles size={13} />
                <span>{APP_NAME}</span>
                <strong>{APP_VERSION}</strong>
              </button>
              <span className="studio-live-chip">
                <span className="version-dot" />
                <span>Telemetry Engine Active</span>
              </span>
            </div>

            <h1 className="studio-hero-title">
              Supply Chain Command Center
              <span className="studio-hero-gradient-text"> Built for Operational Clarity.</span>
            </h1>

            <p className="studio-hero-subtitle">
              Process multi-thousand-row Excel &amp; CSV dispatches in parallel web workers, audit First Mile &amp; Last Mile operations in real time, and export print-ready PDFs and AutoFilter Excel workbooks.
            </p>

            <div className="studio-hero-actions">
              <button
                type="button"
                className="btn-primary studio-cta-btn"
                onClick={() => onSelectReport('first-mile-vehicle-registered')}
              >
                <Truck size={17} />
                <span>Open Vehicle Registered</span>
                <ArrowUpRight size={15} />
              </button>
              <button
                type="button"
                className="studio-ghost-btn"
                onClick={() => onSelectReport('last-mile-epod')}
              >
                <MapPin size={16} />
                <span>Last Mile EPOD</span>
              </button>
              <button
                type="button"
                className="studio-ghost-btn"
                onClick={() => onSelectReport('first-mile-epod')}
              >
                <FileText size={16} />
                <span>First Mile EPOD</span>
              </button>
            </div>

            <div className="studio-hero-metrics">
              <div className="studio-hero-metric">
                <span className="studio-metric-label">Modules Ready</span>
                <strong className="studio-metric-value">{REPORT_MODULES.length}</strong>
              </div>
              <div className="studio-metric-divider" />
              <div className="studio-hero-metric">
                <span className="studio-metric-label">Loaded Datasets</span>
                <strong className="studio-metric-value">{loadedCount}</strong>
              </div>
              <div className="studio-metric-divider" />
              <div className="studio-hero-metric">
                <span className="studio-metric-label">Rows in Memory</span>
                <strong className="studio-metric-value">{totalLoadedRows.toLocaleString()}</strong>
              </div>
              <div className="studio-metric-divider" />
              <div className="studio-hero-metric">
                <span className="studio-metric-label">Export Fidelity</span>
                <strong className="studio-metric-value">PDF + XLSX</strong>
              </div>
            </div>
          </div>

          <div className="studio-hero-right">
            <div className="studio-hero-visual-frame">
              <SupplyChainHeroGraphic />
            </div>
          </div>
        </div>
      </section>

      {/* Module Explorer Toolbar */}
      <div className="studio-explorer-bar glass-panel">
        <div className="studio-category-tabs">
          {categories.map(cat => (
            <button
              key={cat.id}
              type="button"
              className={`studio-cat-btn ${selectedCategory === cat.id ? 'active' : ''}`}
              onClick={() => setSelectedCategory(cat.id)}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="search-input-wrapper" style={{ minWidth: '240px' }}>
          <Search size={15} style={{ position: 'absolute', left: '12px', color: 'var(--text-dim)', pointerEvents: 'none' }} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Find a report module..."
            style={{ width: '100%' }}
          />
        </div>
      </div>

      {/* Realistic Module Launchpad Grid */}
      <div className="studio-modules-grid">
        {filteredModules.map(mod => {
          const loadedRows = Array.isArray(reportData?.[mod.id]) ? reportData[mod.id].length : 0;
          const IconComp = mod.icon;
          return (
            <button
              key={mod.id}
              type="button"
              className="studio-module-card"
              onClick={() => onSelectReport(mod.id)}
            >
              <div className="studio-card-top">
                <StudioCategoryIcon category={mod.category} size={40} />
                <div className="studio-card-badges">
                  {mod.badge && (
                    <span className="studio-badge-new">{mod.badge}</span>
                  )}
                  {loadedRows > 0 ? (
                    <span className="studio-badge-loaded">
                      <CheckCircle2 size={12} />
                      {loadedRows.toLocaleString()} rows
                    </span>
                  ) : (
                    <span className="studio-badge-cat">{mod.categoryLabel}</span>
                  )}
                </div>
              </div>

              <div className="studio-card-body">
                <h3 className="studio-card-title">{mod.title}</h3>
                <p className="studio-card-desc">{mod.desc}</p>
              </div>

              <div className="studio-card-footer">
                <span className="studio-card-meta">
                  <IconComp size={13} />
                  <span>{loadedRows > 0 ? 'Data Active' : 'Upload & Analyze'}</span>
                </span>
                <span className="studio-card-arrow">
                  <span>Open</span>
                  <ArrowUpRight size={14} />
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {filteredModules.length === 0 && (
        <div className="glass-panel" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
          <Database size={28} style={{ opacity: 0.4, marginBottom: '8px' }} />
          <div>No modules matched "{searchQuery}".</div>
        </div>
      )}
    </div>
  );
}

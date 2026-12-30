import React, { useState, useRef, useMemo, useEffect } from 'react';
import { Home, Layers, Route, UploadCloud, FileSpreadsheet, Download, Building2, Truck, FileText, Filter, AlertCircle, Database, Menu, X, ChevronDown, ChevronRight, FileDown, Settings, GripVertical, History, Trash2, FolderOpen, Search, CheckCircle, Repeat, MapPin, BarChart2, Camera, Image as ImageIcon, Images, Save, RotateCcw, ShieldCheck, Bell } from 'lucide-react';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import MonthlyOverview from './components/MonthlyOverview';
import { saveHistoryReport, getHistoryReports, deleteHistoryReport } from './db.js';
import SmsTemplate from './components/SmsTemplate';
import CustomizeReport from './components/CustomizeReport';
import PenaltyDashboard from './components/PenaltyDashboard';
import GpsAnalysisDashboard from './components/GpsAnalysisDashboard';
import EpodPhotoAnalysisDashboard from './components/EpodPhotoAnalysisDashboard';
import ImageGalleryDashboard from './components/ImageGalleryDashboard';
import LoginActivityDashboard from './components/LoginActivityDashboard';
import { analyzeLoginActivity } from './utils/loginActivityProcessor';
import { exportLoginActivityExcel, exportLoginActivityPDF } from './utils/loginActivityExports';
import LmAlertsDashboard from './components/LmAlertsDashboard';
import LastMileInsightDashboard from './components/LastMileInsightDashboard';
import { exportLastMileInsightAllExcel, exportLastMileInsightFullPDF } from './utils/lastMileInsightExports';
import LiftingAgainstAllotmentDashboard from './components/LiftingAgainstAllotmentDashboard';
import { exportLiftingAllotmentExcel, exportLiftingAllotmentPDF } from './utils/liftingAllotmentExports';
import { analyzeLmAlerts } from './utils/lmAlertsProcessor';
import { exportLmAlertsExcel, exportLmAlertsPDF } from './utils/lmAlertsExports';
import LastMileTripsSummary from './components/LastMileTripsSummary';
import LastMileDcSummary from './components/LastMileDcSummary';
import LastMileMissingGodowns, { findMasterMatch } from './components/LastMileMissingGodowns';
import { DEFAULT_GODOWN_MASTER } from './data/defaultGodownMaster';
import LiftingCommoditySummary from './components/LiftingCommoditySummary';
import FirstMileVehicleRegistered, {
  calculateFmVehicleRegisteredSummary,
  buildFmVehicleVerticalSummaryRows,
  buildFmVehicleDetailGroupedRows,
  DEFAULT_FM_VEHICLE_SUMMARY_CONFIG,
  DEFAULT_FM_VEHICLE_COUNT_SUMMARY_CONFIG,
  DEFAULT_FM_VEHICLE_DETAIL_CONFIG
} from './components/FirstMileVehicleRegistered';
import AmulDashboard from './components/amul/AmulDashboard';
import WelcomeStudioDashboard, { StudioCategoryIcon } from './components/StudioGraphics';
import { DEFAULT_REPORT_ATTRIBUTES } from './reportAttributes';
import { APP_VERSION, RELEASE_DATE, APP_NAME, RELEASE_NOTES } from './version.js';

const DEFAULT_GM_CONFIG = [
  { id: 'refNo', label: 'Ref. No', visible: true },
  { id: 'district', label: 'TP District', visible: true },
  { id: 'sourceLoc', label: 'TP Source Name', visible: true },
  { id: 'destLoc', label: 'TP Destination Name', visible: true },
  { id: 'createdAt', label: 'Created At', visible: true },
  { id: 'startDate', label: 'Start Trip Date', visible: true },
  { id: 'endDate', label: 'End Trip Date', visible: true },
  { id: 'pendingDays', label: 'Pending Days', visible: true },
  { id: 'status', label: 'Status', visible: true },
  { id: 'trips', label: 'Total Trips', visible: true }
];

const DEFAULT_EPOD_CONFIG = [
  { id: 'refNo', label: 'Reference No', visible: true },
  { id: 'district', label: 'District', visible: true },
  { id: 'destLoc', label: 'Destination Godown', visible: true },
  { id: 'transporter', label: 'Transporter Name', visible: true },
  { id: 'tpDate', label: 'TP Date', visible: true },
  { id: 'status', label: 'EPOD Status', visible: true },
  { id: 'trips', label: 'EPOD Pending Total', visible: true }
];

const DEFAULT_FIRST_MILE_EPOD_GROUPED_CONFIG = [
  { id: 'district', label: 'District', visible: true },
  { id: 'destLoc', label: 'GSCSCL Godown', visible: true },
  { id: 'transporter', label: 'Transporter Name', visible: true },
  { id: 'totalTps', label: 'No. of TP', visible: true },
  { id: 'epodComplete', label: 'No. of EPOD Completed', visible: true },
  { id: 'epodPending', label: 'No. of EPOD Pending', visible: true },
  { id: 'epodPendingPercent', label: 'EPOD Pending (%)', visible: true }
];

const DEFAULT_RO_ALLOCATION_CONFIG = [
  { id: 'district', label: 'District', visible: true },
  { id: 'roId', label: 'RO ID', visible: true },
  { id: 'roNumber', label: 'RO Number', visible: true },
  { id: 'refNo', label: 'Reference Number', visible: true },
  { id: 'destLoc', label: 'Destination Godown', visible: true },
  { id: 'targetQty', label: 'Lifting Target Qty Allocated(MT)', visible: true },
  { id: 'finalQty', label: 'Final_QTY_allocated_TP(MT)', visible: true }
];

const DEFAULT_MG_CONFIG = [
  { id: 'refNo', label: 'Ref. No', visible: true },
  { id: 'district', label: 'District', visible: true },
  { id: 'sourceLoc', label: 'GP Source Name', visible: true },
  { id: 'destLoc', label: 'GP Destination Name', visible: true },
  { id: 'createdAt', label: 'Created At', visible: true },
  { id: 'startDate', label: 'Start Trip Date', visible: true },
  { id: 'endDate', label: 'End Trip Date', visible: true },
  { id: 'pendingDays', label: 'Pending Days', visible: true },
  { id: 'epodStatus', label: 'Godown EPOD Status', visible: true },
  { id: 'status', label: 'Driver Status', visible: true },
  { id: 'trips', label: 'Total Trips', visible: true }
];

const DEFAULT_LAST_MILE_COMMODITY_CONFIG = [
  { id: 'district', label: 'District', visible: true },
  { id: 'lrNo', label: 'LR Number', visible: true },
  { id: 'refNo', label: 'Reference Number', visible: true },
  { id: 'transporterName', label: 'Transporter Name', visible: true },
  { id: 'fpsId', label: 'FPS id', visible: true },
  { id: 'fpsName', label: 'FPS Name', visible: true },
  { id: 'fpsAreaId', label: 'FPS Area ID', visible: true },
  { id: 'Scheme key/Name', label: 'Scheme key/Name', visible: true },
  { id: 'Scheme name', label: 'Scheme name', visible: true },
  { id: 'Scheme Master ID', label: 'Scheme Master ID', visible: true },
  { id: 'Scheme Master Name', label: 'Scheme Master Name', visible: true },
  { id: 'Issue Id', label: 'Issue Id', visible: true },
  { id: 'Issue Date', label: 'Issue Date', visible: true },
  { id: 'Commodity ID/Name', label: 'Commodity ID/Name', visible: true },
  { id: 'Commodity Name', label: 'Commodity Name', visible: true },
  { id: 'No. of Bags/ Tin/Carton/Pouch', label: 'No. of Bags/ Tin/Carton/Pouch', visible: true },
  { id: 'Bag/Tin/Carton/Pouch weight (in Kg)', label: 'Bag/Tin/Carton/Pouch weight (in Kg)', visible: true },
  { id: 'distance', label: 'Distance(Km)', visible: true }
];

const DEFAULT_LAST_MILE_TRIPS_SUMMARY_CONFIG = [
  { id: 'srNo', label: 'Sr. No.', visible: true },
  { id: 'district', label: 'District', visible: true },
  { id: 'godownName', label: 'Godown Name', visible: true },
  { id: 'totalTrips', label: 'Total Trips', visible: true },
  { id: 'activeTrips', label: 'Active Trips (In-transit)', visible: true },
  { id: 'closedTrips', label: 'Closed Trips', visible: true }
];

const DEFAULT_LAST_MILE_DC_SUMMARY_CONFIG = [
  { id: 'srNo', label: 'Sr. No.', visible: true },
  { id: 'district', label: 'District', visible: true },
  { id: 'godown', label: 'GSCSCL Godown', visible: true },
  { id: 'transporter', label: 'Transporter Name', visible: true },
  { id: 'tripCreated', label: 'Trip Created', visible: true },
  { id: 'dcNumber', label: 'DC Number', visible: true },
  { id: 'epod', label: 'EPOD', visible: true },
  { id: 'endTrip', label: 'End Trip', visible: true }
];

const DEFAULT_LAST_MILE_EPOD_CONFIG = [
  { id: 'district', label: 'District', visible: true },
  { id: 'godown', label: 'GSCSCL Godown', visible: true },
  { id: 'transporter', label: 'DSD Transporter Name', visible: true },
  { id: 'deliveryChallan', label: 'No. of Delivery Challan', visible: true },
  { id: 'epodComplete', label: 'No. of EPOD Complete', visible: true },
  { id: 'epodPending', label: 'No. of EPOD Pending', visible: true },
  { id: 'epodPendingPercent', label: 'EPOD Pending (%)', visible: true }
];

const DEFAULT_LIFTING_CONFIG = [
  { id: 'srNo', label: 'Sr. No.', visible: true },
  { id: 'district', label: 'District', visible: true },
  { id: 'vehicleAssigned', label: 'No. of Vehicle Assigned', visible: true },
  { id: 'dosTpCreated', label: 'Anna Darpan TP Created', visible: true },
  { id: 'manualTpCreated', label: 'Manual TP Created', visible: true },
  { id: 'tpsGenerated', label: 'No.of TPs Generated', visible: true },
  { id: 'liftedQty', label: 'Lifted Quantity', visible: true },
  { id: 'tripsTracked', label: 'No. of Trips Tracked', visible: true },
  { id: 'untracked', label: 'Untracked', visible: true },
  { id: 'epodDriver', label: 'No.of EPOD (Driver)', visible: true },
  { id: 'pendingEpodDriver', label: 'Pending EPOD (Driver)', visible: true },
  { id: 'percentEpodDriver', label: '% of EPOD (Driver)', visible: true },
  { id: 'epodManager', label: 'No.of EPOD (Godown Manager)', visible: true },
  { id: 'pendingEpodManager', label: 'Pending EPOD (Godown Manager)', visible: true },
  { id: 'percentEpodManager', label: '% of EPOD', visible: true }
];

const DEFAULT_LIFTING_COMMODITY_CONFIG = [
  { id: 'district', label: 'District', visible: true },
  { id: 'commodity', label: 'Commodity', visible: true },
  { id: 'refCount', label: 'Total No. of TP generated', visible: true },
  { id: 'sumQty', label: 'Lifted Quantity(MT)', visible: true },
  { id: 'startPhotoCount', label: 'No. of trip started', visible: true },
  { id: 'endPhotoCount', label: 'No. of trip ended', visible: true }
];

const DEFAULT_MULTI_TRIP_CONFIG = [
  { id: 'district', label: 'District', visible: true },
  { id: 'tpDate', label: 'TP date', visible: true },
  { id: 'hrs', label: 'Hrs', visible: true },
  { id: 'refNo', label: 'Reference Number', visible: true },
  { id: 'vehicle', label: 'Vehicle Number', visible: true },
  { id: 'source', label: 'Source', visible: true },
  { id: 'dest', label: 'Destination', visible: true },
  { id: 'tripCount', label: 'Count of Reference Number', visible: true },
  { id: 'netWeight', label: 'Net Weight (MT)', visible: true },
  { id: 'remarks', label: 'Remarks', visible: true }
];

const DEFAULT_ETA_ROUTE_CONFIG = [
  { id: 'routeCode', label: 'Route Code', visible: true },
  { id: 'origin', label: 'Origin Lat/Lng', visible: true },
  { id: 'destination', label: 'Destination Lat/Lng', visible: true },
  { id: 'actualTime', label: 'Actual Time (Mins)', visible: true },
  { id: 'googleEta', label: 'Calculated ETA (Mins)', visible: true },
  { id: 'distance', label: 'Google Distance (KM)', visible: true },
  { id: 'vehicleType', label: 'Vehicle Type', visible: true },
  { id: 'tripStatus', label: 'Trip Status', visible: true }
];

const DEFAULT_PENALTY_EPOD_CONFIG = [
  { id: 'Reference Number', label: 'Reference Number', visible: true },
  { id: 'Penalty Hours', label: 'Penalty Hours', visible: true },
  { id: 'Calculated Penalty', label: 'Calculated Penalty', visible: true },
  { id: 'Start_Trip', label: 'Start Trip', visible: true },
  { id: 'end_trip', label: 'End Trip', visible: true },
  { id: 'DC No.', label: 'DC No.', visible: true },
  { id: 'Total Time', label: 'Total Time', visible: true },
  { id: 'Final Penalty', label: 'Final Penalty', visible: true }
];

const DEFAULT_WEIGHBRIDGE_CONFIG = [
  { id: 'district', label: 'District', visible: true },
  { id: 'destGodown', label: 'Destination Godown', visible: true },
  { id: 'weighbridgeVendor', label: 'Weighbridge Vendor', visible: true },
  { id: 'epodStatus', label: 'Total EPOD', visible: true },
  { id: 'weighbridgeUsed', label: 'Total Weighbridge Used', visible: true }
];

const DEFAULT_VEHICLE_ASSIGNED_CONFIG = [
  { id: 'refNo', label: 'Reference Number', visible: true },
  { id: 'district', label: 'District', visible: true },
  { id: 'tpDate', label: 'TP Date', visible: true },
  { id: 'vehicleNo', label: 'Vehicle Number', visible: true },
  { id: 'destGodown', label: 'Destination Godown', visible: true },
  { id: 'transporter', label: 'Transporter Name', visible: true }
];

const DEFAULT_LAST_MILE_VEHICLE_ASSIGNED_CONFIG = [
  { id: 'lrNumber', label: 'LR Number', visible: true },
  { id: 'refNo', label: 'Reference Number', visible: true },
  { id: 'dcCreationDate', label: 'DC Creation Date', visible: true },
  { id: 'createdAt', label: 'Created At', visible: true },
  { id: 'district', label: 'District', visible: true },
  { id: 'fpsName', label: 'FPS Name', visible: true },
  { id: 'areaIdFpsName', label: 'Area ID/FPS Name', visible: true },
  { id: 'gscsclGodown', label: 'GSCSCL Godown', visible: true },
  { id: 'transporterName', label: 'Transporter Name', visible: true },
  { id: 'vehicleNumberUser', label: 'Vehicle Number User', visible: true },
  { id: 'epodStatus', label: 'EPOD Status', visible: true },
  { id: 'qtyKg', label: 'Qty (KG)', visible: true },
  { id: 'qtyMt', label: 'Qty (MT)', visible: true },
  { id: 'timeOfStartTrip', label: 'Time of Start Trip', visible: true },
  { id: 'timeOfDelivery', label: 'Time of Delivery', visible: true },
  { id: 'updateDeliverDateTime', label: 'Update Deliver Date Time 1', visible: true }
];

const DEFAULT_EPOD_PHOTO_ANALYSIS_CONFIG = [
  { id: 'vehicle', label: 'Vehicle Number', visible: true },
  { id: 'refNo', label: 'DC No / Reference Number', visible: true },
  { id: 'district', label: 'District Name', visible: true },
  { id: 'godown', label: 'Godown Name', visible: true },
  { id: 'startTripImage', label: 'Start Trip Image', visible: true },
  { id: 'endTripPhoto', label: 'End Trip Photo', visible: true },
  { id: 'epodImage', label: 'EPOD Image / Photo', visible: true }
];

const DEFAULT_LOGIN_ACTIVITY_CONFIG = [
  { id: 'branchCode', label: 'Branch Code', visible: true },
  { id: 'district', label: 'Branch / District', visible: true },
  { id: 'fieldExecutive', label: 'Field Executive', visible: true },
  { id: 'displayDate', label: 'Date', visible: true },
  { id: 'time', label: 'Time', visible: true },
  { id: 'activityType', label: 'Activity Type', visible: true },
  { id: 'ipAddress', label: 'IP Address', visible: true },
  { id: 'os', label: 'OS / Device', visible: true },
  { id: 'browser', label: 'Browser', visible: true }
];

const DEFAULT_LM_ALERTS_CONFIG = [
  { id: 'refNo', label: 'Reference Number', visible: true },
  { id: 'eventId', label: 'LM Alert Event Id', visible: true },
  { id: 'alertType', label: 'LM Alert Type', visible: true },
  { id: 'subscriptionId', label: 'Subscription ID', visible: true },
  { id: 'displayDateTime', label: 'Created At', visible: true },
  { id: 'district', label: 'District', visible: true },
  { id: 'godown', label: 'Godown', visible: true },
  { id: 'vehicleNo', label: 'Vehicle No', visible: true },
  { id: 'effectiveDurationMins', label: 'Duration (Mins)', visible: true }
];

const DEFAULT_LAST_MILE_INSIGHT_CONFIG = [
  { id: 'refNo', label: 'DC No', visible: true },
  { id: 'district', label: 'District', visible: true },
  { id: 'godown', label: 'GSCSCL Godown', visible: true },
  { id: 'fpsName', label: 'FPS Name', visible: true },
  { id: 'lrNumber', label: 'LR Number', visible: true },
  { id: 'epodStatus', label: 'EPOD Status', visible: true }
];

const DEFAULT_LIFTING_ALLOTMENT_CONFIG = [
  { id: 'roId', label: 'RO ID', visible: true },
  { id: 'roNumber', label: 'RO Number', visible: true },
  { id: 'roMonth', label: 'RO Month', visible: true },
  { id: 'tpDate', label: 'TP Date', visible: true },
  { id: 'district', label: 'District', visible: true },
  { id: 'commodity', label: 'Commodity', visible: true },
  { id: 'totalRoQty', label: 'Total RO Qty (MT)', visible: true },
  { id: 'finalQtyAllocated', label: 'Final Qty Allocated (MT)', visible: true }
];

const DEFAULT_LAST_MILE_IMEI_CONFIG = [
  { id: 'district', label: 'District', visible: true },
  { id: 'godown', label: 'GSCSCL Godown', visible: true },
  { id: 'transporter', label: 'DSD Transporter Name', visible: true },
  { id: 'vehicleNo', label: 'Vehicle Number', visible: true },
  { id: 'refNo', label: 'Reference Number', visible: true },
  { id: 'dcCreationDate', label: 'DC Creation Date', visible: true },
  { id: 'epodStatusRaw', label: 'EPOD Status', visible: true },
  { id: 'startIMEI', label: 'IMEI At Start', visible: true },
  { id: 'endIMEI', label: 'IMEI At End', visible: true },
  { id: 'imeiStatus', label: 'IMEI Status', visible: true },
  { id: 'totalTrips', label: 'Total Trips', visible: true },
  { id: 'matched', label: 'IMEI Matched', visible: true },
  { id: 'mismatched', label: 'IMEI Mismatched', visible: true },
  { id: 'missing', label: 'Missing IMEI', visible: true }
];

// Multi-Select Dropdown Component
function MultiSelectDropdown({ options, selected, onChange, placeholder }) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const dropdownRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filteredOptions = options.filter(opt => String(opt).toLowerCase().includes(search.toLowerCase()));
  
  // If selected is null, it means ALL are selected. If [], NONE are selected.
  const activeSelected = selected === null ? options : selected;
  const isAllSelected = activeSelected.length === options.length && options.length > 0;

  const handleToggleSelectAll = () => {
    if (isAllSelected) onChange([]); // Clear all
    else onChange(null); // Select all
  };

  const handleToggleOption = (opt) => {
    let newSelected;
    if (activeSelected.includes(opt)) {
      newSelected = activeSelected.filter(o => o !== opt);
    } else {
      newSelected = [...activeSelected, opt];
    }
    
    if (newSelected.length === options.length) onChange(null);
    else onChange(newSelected);
  };

  return (
    <div ref={dropdownRef} style={{ position: 'relative', display: 'inline-block', flex: '1 1 160px', minWidth: 0, maxWidth: '100%' }}>
      <div 
        className="btn-secondary"
        style={{ cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}
        onClick={() => setIsOpen(!isOpen)}
      >
        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '160px' }}>
          {placeholder}: {isAllSelected ? 'All' : `${activeSelected.length} Selected`}
        </span>
        <ChevronDown size={16} style={{ marginLeft: '8px', flexShrink: 0 }} />
      </div>
      
      {isOpen && (
        <div
          className="dropdown-popover-panel"
          style={{
            position: 'absolute', top: '100%', left: 0, marginTop: '4px', zIndex: 100,
            background: 'var(--bg-panel-solid, #ffffff)', border: '1px solid var(--border-color)',
            borderRadius: '8px', boxShadow: 'var(--shadow-lg)', width: '250px',
            padding: '8px', color: 'var(--text-main)'
          }}
        >
          <div style={{ position: 'relative', marginBottom: '8px' }}>
            <Search size={14} style={{ position: 'absolute', left: '8px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input 
              type="text" 
              placeholder="Search..." 
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{
                width: '100%', padding: '6px 8px 6px 28px', borderRadius: '4px',
                background: 'var(--bg-input, #f8fafc)', border: '1px solid var(--border-color)',
                color: 'var(--text-main)', outline: 'none'
              }}
            />
          </div>
          
          <div style={{ maxHeight: '200px', overflowY: 'auto' }}>
            <label style={{ display: 'flex', alignItems: 'center', padding: '6px', cursor: 'pointer', borderBottom: '1px solid var(--border-subtle)' }}>
              <input 
                type="checkbox" 
                checked={isAllSelected}
                onChange={handleToggleSelectAll}
                style={{ marginRight: '8px' }}
              />
              (Select All)
            </label>
            {filteredOptions.slice(0, 200).map(opt => (
              <label key={opt} style={{ display: 'flex', alignItems: 'center', padding: '6px', cursor: 'pointer' }}>
                  <input 
                    type="checkbox" 
                    checked={activeSelected.includes(opt)}
                    onChange={() => handleToggleOption(opt)}
                    style={{ marginRight: '8px' }}
                  />
                {opt}
              </label>
            ))}
            {filteredOptions.length > 200 && (
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textAlign: 'center', padding: '6px 4px' }}>
                Showing first 200 of {filteredOptions.length}. Search to narrow down.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const getRowLrValue = (row) => {
  if (!row) return '';
  const val = row.lrNo ?? row.lrNumber ?? row['LR Number'] ?? row['LR No'] ?? row['LR No.'] ?? row['lr_number'] ?? row['lr_no'] ?? row['LR'] ?? row['LR NO'] ?? row['LR NO.'] ?? row['lr'] ?? row['LR#'] ?? row.trip_id ?? row['trip_id'] ?? row['Trip ID'] ?? row['Trip No'] ?? row['Trip Number'] ?? row['trip_no'] ?? row['LR_Number'] ?? row['lr_num'] ?? row['LR_No'] ?? '';
  return String(val).replace(/\u00A0/g, ' ').trim();
};

const isRowHasValidLr = (row) => {
  const lr = getRowLrValue(row);
  if (!lr) return false;
  const lower = lr.toLowerCase();
  return lower !== 'null' && lower !== 'undefined' && lower !== '-' && lower !== '0' && lower !== '(blank)' && lower !== 'n/a' && lower !== 'na' && lower !== '#n/a' && lower !== 'none';
};

function LRFilterDropdown({ options = [], selected, onChange, lrMode = 'all', onModeChange }) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const dropdownRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const activeSelected = selected === null ? options : selected;
  const isAllSelected = selected === null || (options.length > 0 && activeSelected.length === options.length);

  const filteredOptions = useMemo(() => {
    if (!search.trim()) return options;
    const s = search.toLowerCase();
    return options.filter(opt => String(opt).toLowerCase().includes(s));
  }, [options, search]);

  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      onChange([]);
    } else {
      onChange(null);
    }
  };

  const handleToggleOption = (opt) => {
    let newSelected;
    if (activeSelected.includes(opt)) {
      newSelected = activeSelected.filter(o => o !== opt);
    } else {
      newSelected = [...activeSelected, opt];
    }
    if (newSelected.length === options.length) {
      onChange(null);
    } else {
      onChange(newSelected);
    }
  };

  const handleSetMode = (mode) => {
    if (onModeChange) onModeChange(mode);
    if (mode === 'without_lr') {
      onChange(null);
    }
  };

  let labelText = 'LR Number: All';
  let badgeColor = 'var(--text-main)';
  if (lrMode === 'with_lr') {
    if (!isAllSelected && selected && selected.length > 0) {
      labelText = `LR: ${selected.length} Selected`;
      badgeColor = '#10b981';
    } else {
      labelText = 'LR: With LR Only';
      badgeColor = '#10b981';
    }
  } else if (lrMode === 'without_lr') {
    labelText = 'LR: Without LR (Blank)';
    badgeColor = '#ef4444';
  } else {
    if (!isAllSelected && selected && selected.length > 0) {
      labelText = `LR: ${selected.length} Selected`;
      badgeColor = 'var(--accent-primary, #3b82f6)';
    } else {
      labelText = 'LR Number: All';
    }
  }

  const displayedOptions = filteredOptions.slice(0, 150);

  return (
    <div ref={dropdownRef} style={{ position: 'relative', display: 'inline-block', flex: '1 1 160px', minWidth: 0, maxWidth: '100%' }}>
      <div 
        className="btn-secondary"
        style={{ 
          cursor: 'pointer', 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center',
          width: '100%',
          borderColor: lrMode !== 'all' ? badgeColor : undefined
        }}
        onClick={() => setIsOpen(!isOpen)}
        title="Filter by LR Number or Exclude Blank LR"
      >
        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '160px', color: badgeColor, fontWeight: lrMode !== 'all' ? '600' : 'normal' }}>
          {labelText}
        </span>
        <ChevronDown size={16} style={{ marginLeft: '8px', flexShrink: 0 }} />
      </div>

      {isOpen && (
        <div
          className="dropdown-popover-panel"
          style={{
            position: 'absolute', top: '100%', left: 0, marginTop: '4px', zIndex: 110,
            background: 'var(--bg-panel-solid, #ffffff)', border: '1px solid var(--border-color)',
            borderRadius: '8px', boxShadow: 'var(--shadow-lg)', width: '280px',
            padding: '10px', color: 'var(--text-main)'
          }}
        >
          <div style={{ marginBottom: '10px' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '6px', textTransform: 'uppercase' }}>
              LR Filter Option
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', marginBottom: '4px' }}>
              <button
                type="button"
                onClick={() => handleSetMode('all')}
                style={{
                  padding: '5px 8px', fontSize: '0.75rem', borderRadius: '4px', border: '1px solid var(--border-color)',
                  cursor: 'pointer',
                  background: lrMode === 'all' ? 'var(--accent-primary, #3b82f6)' : 'transparent',
                  color: lrMode === 'all' ? '#fff' : 'var(--text-main)',
                  fontWeight: lrMode === 'all' ? '600' : 'normal'
                }}
              >
                All Data
              </button>
              <button
                type="button"
                onClick={() => handleSetMode('with_lr')}
                style={{
                  padding: '5px 8px', fontSize: '0.75rem', borderRadius: '4px', border: '1px solid var(--border-color)',
                  cursor: 'pointer',
                  background: lrMode === 'with_lr' ? '#10b981' : 'transparent',
                  color: lrMode === 'with_lr' ? '#fff' : 'var(--text-main)',
                  fontWeight: lrMode === 'with_lr' ? '600' : 'normal'
                }}
                title="Exclude rows where LR Number is missing or blank"
              >
                ✓ With LR Only
              </button>
            </div>
            <button
              type="button"
              onClick={() => handleSetMode('without_lr')}
              style={{
                width: '100%', padding: '5px 8px', fontSize: '0.75rem', borderRadius: '4px', border: '1px solid var(--border-color)',
                cursor: 'pointer',
                background: lrMode === 'without_lr' ? '#ef4444' : 'transparent',
                color: lrMode === 'without_lr' ? '#fff' : 'var(--text-main)',
                fontWeight: lrMode === 'without_lr' ? '600' : 'normal'
              }}
              title="Show only rows where LR Number is missing or blank"
            >
              Without LR (Blank)
            </button>
          </div>

          {lrMode === 'without_lr' ? (
            <div style={{ padding: '12px 8px', textAlign: 'center', fontSize: '0.8rem', color: '#ef4444', background: 'rgba(239, 68, 68, 0.1)', borderRadius: '6px' }}>
              Showing only records where LR Number is empty / blank.
            </div>
          ) : (
            <>
              <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '8px', marginBottom: '8px' }}>
                <div style={{ position: 'relative', marginBottom: '6px' }}>
                  <Search size={14} style={{ position: 'absolute', left: '8px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                  <input 
                    type="text" 
                    placeholder={`Search ${options.length} LRs...`} 
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    style={{
                      width: '100%', padding: '5px 8px 5px 28px', borderRadius: '4px',
                      background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.1)',
                      color: 'white', outline: 'none', fontSize: '0.8rem'
                    }}
                  />
                </div>
              </div>

              <div style={{ maxHeight: '180px', overflowY: 'auto' }}>
                <label style={{ display: 'flex', alignItems: 'center', padding: '5px 6px', cursor: 'pointer', borderBottom: '1px solid rgba(255,255,200,0.1)', fontSize: '0.8rem' }}>
                  <input 
                    type="checkbox" 
                    checked={isAllSelected}
                    onChange={handleToggleSelectAll}
                    style={{ marginRight: '8px' }}
                  />
                  <span>(Select All) - {options.length} Total</span>
                </label>
                {displayedOptions.map(opt => (
                  <label key={opt} style={{ display: 'flex', alignItems: 'center', padding: '4px 6px', cursor: 'pointer', fontSize: '0.8rem' }}>
                    <input 
                      type="checkbox" 
                      checked={activeSelected.includes(opt)}
                      onChange={() => handleToggleOption(opt)}
                      style={{ marginRight: '8px' }}
                    />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{opt}</span>
                  </label>
                ))}
                {filteredOptions.length > displayedOptions.length && (
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textAlign: 'center', padding: '6px 4px' }}>
                    Showing first {displayedOptions.length} of {filteredOptions.length}. Search to refine.
                  </div>
                )}
                {filteredOptions.length === 0 && (
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', textAlign: 'center', padding: '10px 4px' }}>
                    No matching LR numbers
                  </div>
                )}
              </div>
            </>
          )}

          <div style={{ marginTop: '8px', paddingTop: '6px', borderTop: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <button
              type="button"
              onClick={() => {
                handleSetMode('all');
                onChange(null);
                setSearch('');
              }}
              style={{
                background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '0.75rem', cursor: 'pointer', padding: '2px 4px'
              }}
            >
              Reset Filter
            </button>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="btn-primary"
              style={{ padding: '3px 10px', fontSize: '0.75rem' }}
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const ALL_DISTRICTS = [
  "Ahmedabad", "AhmedabadCity", "Amreli", "Anand", "Arvalli", "Banaskantha", "Baroda", "Bharuch", "Bhavanagar", "Botad", 
  "Chottaudepur", "Dahod", "Dang", "DevbhumiDwarka", "Gandhinagar", "GirSomnath", "Jamnagar", "Junagadh", "Kheda", "Kutch", 
  "Mahisagar", "Mehsana", "Morbi", "Narmada", "Navasari", "Panchmahal", "Patan", "Porbandar", "Rajkot", "Sabarkantha", 
  "Surat", "Surendranagar", "Tapi", "Valsad", "VavTharad"
];


function WeighbridgeVendors({ vendors, setVendors }) {
  const isAdmin = sessionStorage.getItem('isAdminAuth') === 'true';
  const [newId, setNewId] = useState('');
  const [newName, setNewName] = useState('');
  const [editIndex, setEditIndex] = useState(-1);
  const [editId, setEditId] = useState('');
  const [editName, setEditName] = useState('');

  const handleAdd = () => {
    if (!newId || !newName) return;
    setVendors([...vendors, { id: newId, name: newName }]);
    setNewId('');
    setNewName('');
  };

  const handleDelete = (index) => {
    const updated = [...vendors];
    updated.splice(index, 1);
    setVendors(updated);
  };

  const startEdit = (index, vendor) => {
    setEditIndex(index);
    setEditId(vendor.id);
    setEditName(vendor.name);
  };

  const saveEdit = () => {
    const updated = [...vendors];
    updated[editIndex] = { id: editId, name: editName };
    setVendors(updated);
    setEditIndex(-1);
  };

  return (
    <div className="report-container">
      <div className="report-header">
        <h2 className="report-title">
          <Settings size={28} className="logo-icon" />
          Weighbridge Vendors Configuration
        </h2>
      </div>
      <div style={{ padding: 'clamp(14px, 3vw, 24px)' }}>
        <p style={{ color: 'var(--text-muted)', marginBottom: '20px' }}>
          Map the trailing digit of a Weighbridge ID to the Vendor Name.
        </p>

        {isAdmin && (
          <div style={{ display: 'flex', gap: '12px', marginBottom: '24px', flexWrap: 'wrap' }}>
            <input type="text" placeholder="Vendor Code (e.g. 1)" value={newId} onChange={e => setNewId(e.target.value)} style={{ padding: '10px', borderRadius: '6px', border: '1px solid var(--border-color)', outline: 'none', background: 'var(--bg-main)', color: 'var(--text-main)', flex: '1 1 140px', minWidth: 'min(100%, 140px)' }} />
            <input type="text" placeholder="Vendor Name (e.g. APPLE WEIGHINFRA LIMITED)" value={newName} onChange={e => setNewName(e.target.value)} style={{ padding: '10px', borderRadius: '6px', border: '1px solid var(--border-color)', outline: 'none', background: 'var(--bg-main)', color: 'var(--text-main)', flex: '3 1 240px', minWidth: 'min(100%, 240px)' }} />
            <button className="btn-primary" onClick={handleAdd}>Add Vendor</button>
          </div>
        )}

        <div className="table-container" style={{ marginTop: 0 }}>
          <div className="table-scroll-hint">
            <span>← Swipe horizontally to view all columns →</span>
          </div>
          <table className="report-table">
            <thead>
              <tr>
                <th style={{ width: '150px' }}>Vendor Code</th>
                <th>Vendor Name</th>
                {isAdmin && <th style={{ width: '160px', textAlign: 'center' }}>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {vendors.map((v, i) => (
                <tr key={i} className="data-row">
                  {editIndex === i ? (
                    <>
                      <td><input type="text" value={editId} onChange={e => setEditId(e.target.value)} style={{ width: '100%', padding: '6px' }} /></td>
                      <td><input type="text" value={editName} onChange={e => setEditName(e.target.value)} style={{ width: '100%', padding: '6px' }} /></td>
                      <td style={{ textAlign: 'center' }}>
                        <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', flexWrap: 'wrap' }}>
                          <button className="btn-primary" onClick={saveEdit} style={{ padding: '6px 12px' }}>Save</button>
                          <button className="btn-secondary" onClick={() => setEditIndex(-1)} style={{ padding: '6px 12px' }}>Cancel</button>
                        </div>
                      </td>
                    </>
                  ) : (
                    <>
                      <td style={{ fontWeight: '600' }}>{v.id}</td>
                      <td>{v.name}</td>
                      {isAdmin && (
                        <td style={{ textAlign: 'center' }}>
                          <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', flexWrap: 'wrap' }}>
                            <button className="btn-secondary" onClick={() => startEdit(i, v)} style={{ padding: '6px 12px' }}>Edit</button>
                            <button className="btn-secondary" onClick={() => handleDelete(i)} style={{ padding: '6px 12px', color: '#ff4d4f', borderColor: '#ff4d4f' }}>Delete</button>
                          </div>
                        </td>
                      )}
                    </>
                  )}
                </tr>
              ))}
              {vendors.length === 0 && (
                 <tr><td colSpan={isAdmin ? "3" : "2"} style={{ textAlign: 'center', padding: '24px' }}>No vendors configured.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function App() {
  const checkIsAmulPath = () => {
    const p = window.location.pathname.toLowerCase();
    const h = window.location.hash.toLowerCase();
    const s = window.location.search.toLowerCase();
    return p.includes('/amul') || h.includes('/amul') || h === '#amul' || s.includes('portal=amul');
  };

  const [activeReport, setActiveReport] = useState(() => {
    const isAmul = checkIsAmulPath();
    if (isAmul) {
      const savedAmul = sessionStorage.getItem('amul_activeReportTab');
      return (savedAmul && (savedAmul === 'amul' || savedAmul.startsWith('amul-'))) ? savedAmul : 'amul-welcome';
    } else {
      const savedGscscl = sessionStorage.getItem('gscscl_activeReportTab');
      if (savedGscscl && !savedGscscl.startsWith('amul') && savedGscscl !== 'first-mile-vehicle-registered') {
        return savedGscscl;
      }
      return 'welcome';
    }
  });

  const isAmulPortal = checkIsAmulPath() || activeReport === 'amul' || activeReport.startsWith('amul-');

  useEffect(() => {
    if (activeReport.startsWith('amul-') || activeReport === 'amul') {
      sessionStorage.setItem('amul_activeReportTab', activeReport);
    } else {
      sessionStorage.setItem('gscscl_activeReportTab', activeReport);
    }
  }, [activeReport]);

  useEffect(() => {
    const handlePopState = () => {
      const isAmul = checkIsAmulPath();
      if (isAmul) {
        const savedAmul = sessionStorage.getItem('amul_activeReportTab');
        setActiveReport((savedAmul && (savedAmul === 'amul' || savedAmul.startsWith('amul-'))) ? savedAmul : 'amul-welcome');
      } else {
        const savedGscscl = sessionStorage.getItem('gscscl_activeReportTab');
        setActiveReport((savedGscscl && !savedGscscl.startsWith('amul') && savedGscscl !== 'first-mile-vehicle-registered') ? savedGscscl : 'welcome');
      }
    };
    window.addEventListener('popstate', handlePopState);
    window.addEventListener('hashchange', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('hashchange', handlePopState);
    };
  }, []);

  useEffect(() => {
    const companyTitleStr = localStorage.getItem('companyTitle');
    const finalTitle = companyTitleStr === null ? "FarEye Technologies Pvt. Ltd." : companyTitleStr;
    document.title = finalTitle.trim() === '' ? 'Report Dashboard' : finalTitle;
  }, []);
  const [reportData, setReportData] = useState({});
  const [reportFilters, setReportFilters] = useState({});
  const [epodPhotoTab, setEpodPhotoTab] = useState('first-mile');
  const epodPhotoDataKey = epodPhotoTab === 'first-mile' ? 'epod-photo-first-mile' : 'epod-photo-last-mile';
  const rawData = useMemo(() => (
    activeReport === 'epod-photo-analysis'
      ? (reportData[epodPhotoDataKey] || [])
      : (reportData[activeReport] || [])
  ), [activeReport, epodPhotoDataKey, reportData]);
  const [filterStatus, setFilterStatus] = useState('All');
  const [isDragging, setIsDragging] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [progress, setProgress] = useState({ percent: 0, message: '' });
  const [toastConfig, setToastConfig] = useState({ isOpen: false, message: '' });
  const toastTimeoutRef = useRef(null);

  const showToast = (message, type = 'success', duration = 4000) => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    setToastConfig({ isOpen: true, message, type });
    toastTimeoutRef.current = setTimeout(() => {
      setToastConfig({ isOpen: false, message: '', type: 'success' });
    }, duration);
  };
  const [historyList, setHistoryList] = useState([]);
  const fileInputRef = useRef(null);
  
  const [firstMileTab, setFirstMileTab] = useState('pending-list');
  const [pivotExportSelection, setPivotExportSelection] = useState('both');
  const [pivotState, setPivotState] = useState({});
  const [roTab, setRoTab] = useState('flat');
  const [lastMileEpodTab, setLastMileEpodTab] = useState('pending');
  const godownMasterUploadRef = useRef(null);
  const [godownMasterList, setGodownMasterList] = useState(() => {
    try {
      const saved = localStorage.getItem('gscscl_godown_master_custom');
      const customFileName = localStorage.getItem('gscscl_godown_master_filename');
      if (saved && customFileName) return JSON.parse(saved);
    } catch (e) {
      console.error(e);
    }
    return DEFAULT_GODOWN_MASTER;
  });
  const [godownMasterFileName, setGodownMasterFileName] = useState(() => {
    return localStorage.getItem('gscscl_godown_master_filename') || '';
  });

  const handleUploadGodownMaster = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const sheetName = wb.SheetNames[0];
        const rawJson = XLSX.utils.sheet_to_json(wb.Sheets[sheetName]);
        if (!rawJson || rawJson.length === 0) {
          showToast('Uploaded master file is empty.', 'error');
          return;
        }
        const cleanS = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        const parsed = rawJson.map((r, i) => {
          const gName = String(r['Destination Godown'] || r['GSCSCL Godown'] || r['Godown Name'] || r['Godown'] || r.godown || r.name || '').trim();
          const dist = String(r['District'] || r['district'] || r['TP District'] || '').trim();
          const id = String(r['gscscl_godown_id'] || r['godown_id'] || r['Godown ID'] || r.id || '').trim();
          let finalDist = dist;
          if (!finalDist || finalDist === 'Unknown') {
            const defMatch = DEFAULT_GODOWN_MASTER.find(d => cleanS(d.destinationGodown) === cleanS(gName));
            if (defMatch) finalDist = defMatch.district;
          }
          return {
            srNo: r['Sr. No.'] || r['SrNo'] || (i + 1),
            destinationGodown: gName,
            district: finalDist || 'Unknown',
            godownId: id
          };
        }).filter(r => r.destinationGodown !== '');

        if (parsed.length === 0) {
          showToast('No valid godown names found in file.', 'error');
          return;
        }

        setGodownMasterList(parsed);
        setGodownMasterFileName(file.name);
        localStorage.setItem('gscscl_godown_master_custom', JSON.stringify(parsed));
        localStorage.setItem('gscscl_godown_master_filename', file.name);
        showToast(`GSCSCL Godown Master loaded: ${parsed.length} godowns.`, 'success');
      } catch (err) {
        console.error('Error reading master file:', err);
        showToast('Failed to parse Godown Master file.', 'error');
      }
    };
    reader.readAsBinaryString(file);
  };

  const handleUpdateGodownMaster = (updatedList, label = 'Customized via Admin') => {
    const normalized = (updatedList || []).map((item, idx) => ({
      ...item,
      srNo: idx + 1,
      destinationGodown: String(item.destinationGodown || '').trim(),
      godownId: String(item.godownId || '').trim(),
      district: String(item.district || '').trim()
    })).filter(item => item.destinationGodown !== '');

    const activeLabel = godownMasterFileName || label;
    setGodownMasterList(normalized);
    setGodownMasterFileName(activeLabel);
    localStorage.setItem('gscscl_godown_master_custom', JSON.stringify(normalized));
    localStorage.setItem('gscscl_godown_master_filename', activeLabel);
  };

  const handleResetGodownMaster = () => {
    setGodownMasterList(DEFAULT_GODOWN_MASTER);
    setGodownMasterFileName('');
    localStorage.removeItem('gscscl_godown_master_custom');
    localStorage.removeItem('gscscl_godown_master_filename');
    showToast(`Restored default GSCSCL Godown Master list (${DEFAULT_GODOWN_MASTER.length} Godowns).`, 'success');
  };
  const [liftingTab, setLiftingTab] = useState('summary');
  const [vaStartDate, setVaStartDate] = useState('');
  const [vaEndDate, setVaEndDate] = useState('');
  
  // Lifting Report File States
  const [mainLiftingFile, setMainLiftingFile] = useState(null);
  const [trackLiftingFile, setTrackLiftingFile] = useState(null);
  const mainLiftingRef = useRef(null);
  const trackLiftingRef = useRef(null);

  // First Mile Vehicle Registered States & File Refs
  const [fmVehicleTab, setFmVehicleTab] = useState('summary');
  const [fmVehicleStatusFilter, setFmVehicleStatusFilter] = useState('all');
  const [fmVehicleMasterFile, setFmVehicleMasterFile] = useState(null);
  const [fmTransporterMasterFile, setFmTransporterMasterFile] = useState(null);
  const [fmRo4File, setFmRo4File] = useState(null);
  const fmVehicleMasterRef = useRef(null);
  const fmTransporterMasterRef = useRef(null);
  const fmRo4Ref = useRef(null);
  const fmAllFilesRef = useRef(null);

  // Column Configuration State
  const [columnConfig, setColumnConfig] = useState([]);
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [showPdfOrientationModal, setShowPdfOrientationModal] = useState(false);
  const [showVersionModal, setShowVersionModal] = useState(false);
  const [pdfOrientation, setPdfOrientation] = useState('landscape');
  const [draggedItemIndex, setDraggedItemIndex] = useState(null);
  const [reportTitle, setReportTitle] = useState('');
  
  const [weighbridgeVendors, setWeighbridgeVendors] = useState(() => {
    const saved = localStorage.getItem('weighbridge_vendors_list');
    if (saved) return JSON.parse(saved);
    return [
      { id: '1', name: 'APPLE WEIGHINFRA LIMITED' },
      { id: '2', name: 'EAGLE SCALE MANUFACTURING WORKS' },
      { id: '3', name: 'ENDEAVOUR INSTRUMENT PVT. LTD' },
      { id: '4', name: 'LEOTRONIC SCALES PVT. LTD' }
    ];
  });
  
  const handleSaveVendors = (newVendors) => {
     setWeighbridgeVendors(newVendors);
     localStorage.setItem('weighbridge_vendors_list', JSON.stringify(newVendors));
  };
  
  // Custom Alert Modal State
  const [alertConfig, setAlertConfig] = useState({ isOpen: false, title: '', message: '', type: 'error', isConfirm: false, onConfirm: null });

  // ETA Route Config
  const [etaApiKey, setEtaApiKey] = useState('');
  const [etaVehicleType, setEtaVehicleType] = useState('Truck');

  // Last Mile EPOD Filters (null means "All Selected")
  const [dcMonthFilter, setDcMonthFilter] = useState(null);
  const [dcDateFilter, setDcDateFilter] = useState(null);
  const [epodStatusFilter, setEpodStatusFilter] = useState(null);
  const [tpDateFilter, setTpDateFilter] = useState(null);
  const [wbIdFilter, setWbIdFilter] = useState(null);
  const [remarksFilter, setRemarksFilter] = useState(null);
  const [imeiStatusFilter, setImeiStatusFilter] = useState(null);
  const [districtFilter, setDistrictFilter] = useState(null);
  const [transporterFilter, setTransporterFilter] = useState(null);
  const [godownFilter, setGodownFilter] = useState(null);
  const [vehicleFilter, setVehicleFilter] = useState(null);
  const [lrFilterMode, setLrFilterMode] = useState('all'); // 'all' | 'with_lr' | 'without_lr'
  const [lrNumberFilter, setLrNumberFilter] = useState(null); // null means all, or Array of selected LR numbers
  const [topNLimit, setTopNLimit] = useState(10);
  const [lmVehicleMinDcs, setLmVehicleMinDcs] = useState(1);
  const [lrSummarySearch, setLrSummarySearch] = useState('');
  const [globalSearchTerm, setGlobalSearchTerm] = useState('');
  
  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(100);

  const getDefaultReportTitle = (reportKey, tab, dataList, dateFilter) => {
    if (reportKey === 'ro-allocation-dsm') {
      let dates = (dateFilter && dateFilter.length > 0) ? dateFilter : (dataList || []).map(r => r.tpDate).filter(Boolean);
      if (dates.length > 0) {
        const parsedDates = dates.map(d => {
          const parts = d.split('-');
          if (parts.length === 3) return new Date(parts[2], parts[1]-1, parts[0]);
          return new Date(d);
        }).filter(d => !isNaN(d.getTime())).sort((a, b) => a - b);
        if (parsedDates.length > 0) {
          const startD = parsedDates[0];
          const endD = parsedDates[parsedDates.length - 1];
          const monthName = startD.toLocaleString('default', { month: 'long' });
          const sDay = String(startD.getDate()).padStart(2, '0');
          const sMonth = String(startD.getMonth() + 1).padStart(2, '0');
          const sYear = startD.getFullYear();
          const eDay = String(endD.getDate()).padStart(2, '0');
          const eMonth = String(endD.getMonth() + 1).padStart(2, '0');
          const eYear = endD.getFullYear();
          return `RO Allocation Month of ${monthName} (${sDay}-${sMonth}-${sYear} to ${eDay}-${eMonth}-${eYear})`;
        }
      }
      return 'RO Allocation (DSM)';
    } else if (reportKey === 'first-mile-epod') {
      return "First Mile EPOD Pending Report of Till 29th August'25 ( 00:00-23:59)";
    } else if (reportKey === 'last-mile-epod') {
      if (tab === 'trips-summary') {
        return "Last Mile EPOD - Godown Wise Trip Summary";
      }
      if (tab === 'dc-summary') {
        return "Last Mile Report 21st October'26 ( 00:00-18:00)";
      }
      if (tab === 'missing-godowns') {
        return "GSCSCL – Missing Godowns from Last Mile Report";
      }
      return "Last Mile EPOD Pending Report of Till 30th July'26 ( 00:00-23:59)";
    } else if (reportKey === 'miller-to-godown') {
      return "Miller to Godown Trips";
    } else if (reportKey === 'lifting-report') {
      if (tab === 'commodity') {
        return "Lifting Report - Commodity Wise Summary";
      }
      return "Lifting Report";
    } else if (reportKey === 'multi-trip-analysis') {
      return "Multi-Trip Analysis";
    } else if (reportKey === 'gps-analysis') {
      return "GPS Data Analysis";
    } else if (reportKey === 'eta-route') {
      return "ETA Route Analytics";
    } else if (reportKey === 'vehicle-assigned') {
      return "First Mile - Vehicle Assignment Report";
    } else if (reportKey === 'weighbridge-report') {
      return "Weighbridge Report";
    } else if (reportKey === 'penalty-epod') {
      return "Last Mile EPOD Penalty";
    } else if (reportKey === 'sms-template') {
      return "SMS Templates";
    } else if (reportKey === 'last-mile-imei') {
      return "Last Mile IMEI Report";
    } else if (reportKey === 'last-mile-vehicle-assigned') {
      return "Last Mile Vehicle Assigned";
    } else if (reportKey === 'last-mile-commodity') {
      return "Last Mile Commodity Wise Report";
    } else if (reportKey === 'epod-photo-analysis') {
      return tab === 'first-mile' ? "First Mile (RO4) - EPOD Photo Analysis" : "Last Mile - EPOD Photo Analysis";
    } else if (reportKey === 'image-gallery') {
      return "Image Gallery (RO4 / EPOD Photos)";
    } else if (reportKey === 'login-activity') {
      return "District Login Activity & Portal Compliance Report";
    } else if (reportKey === 'lm-alerts') {
      return "LM Alerts Configuration & Event ID Analysis";
    } else if (reportKey === 'last-mile-insight') {
      return "GSCSCL Last Mile Insight Command Center";
    } else if (reportKey === 'lifting-against-allotment') {
      return "First Mile - Lifting Against Allotment";
    } else if (reportKey === 'first-mile-vehicle-registered') {
      if (tab === 'vehicles') return "First Mile - Vehicle Registered & RO4 Usage (Vehicle-Wise)";
      if (tab === 'count-summary') return "First Mile - Vehicle Registered & RO4 Usage (Count Summary)";
      return "First Mile - Vehicle Registered & RO4 Usage (District-Transporter Wise)";
    }
    return "Godown to Miller Trips";
  };

  const getLastMileTitleKey = () => { /*
    if (activeReport === 'last-mile-epod') {
       if (lrFilterMode && lrFilterMode !== 'all') {
          filtered = filtered.filter(row => {
             const hasValid = isRowHasValidLr(row);
             return lrFilterMode === 'with_lr' ? hasValid : !hasValid;
          });
       }
       if (lrNumberFilter !== null && lrNumberFilter.length > 0) {
          const lrSet = new Set(lrNumberFilter);
          filtered = filtered.filter(row => lrSet.has(getRowLrValue(row)));
       }
*/ if (activeReport === 'last-mile-epod') { if (lastMileEpodTab === 'trips-summary') return `custom_report_title_${activeReport}_trips-summary`;
      if (lastMileEpodTab === 'dc-summary') return `custom_report_title_${activeReport}_dc-summary`;
      if (lastMileEpodTab === 'missing-godowns') return `custom_report_title_${activeReport}_missing-godowns`;
    }
    if (activeReport === 'lifting-report') {
      if (liftingTab === 'commodity') return `custom_report_title_${activeReport}_commodity`;
    }
    if (activeReport === 'first-mile-vehicle-registered') {
      return `custom_report_title_${activeReport}_${fmVehicleTab}`;
    }
    if (activeReport === 'epod-photo-analysis') {
      return `custom_report_title_${activeReport}_${epodPhotoTab}`;
    }
    return `custom_report_title_${activeReport}`;
  };

  const handleSaveReportTitle = () => {
    if (!reportTitle || !reportTitle.trim()) return;
    const titleKey = getLastMileTitleKey();


    localStorage.setItem(titleKey, reportTitle.trim());
    showToast(`Title header saved! It will be remembered automatically.`, 'success');
  };

  const handleResetReportTitle = () => {
    const titleKey = getLastMileTitleKey();


    localStorage.removeItem(titleKey);
    const currentTab = activeReport === 'last-mile-epod' ? lastMileEpodTab : (activeReport === 'lifting-report' ? liftingTab : (activeReport === 'first-mile-vehicle-registered' ? fmVehicleTab : (activeReport === 'epod-photo-analysis' ? epodPhotoTab : firstMileTab)));
    const def = getDefaultReportTitle(activeReport, currentTab, rawData, tpDateFilter);
    setReportTitle(def);
    showToast('Title reset to default template.', 'info');
  };

  useEffect(() => {
    // Persist active tab
    localStorage.setItem('activeReportTab', activeReport);

    // Set title: If user saved a custom template title, load it; otherwise load default title
    const customTitleKey = getLastMileTitleKey();


    const savedCustomTitle = localStorage.getItem(customTitleKey);
    const currentTab = activeReport === 'last-mile-epod' ? lastMileEpodTab : (activeReport === 'lifting-report' ? liftingTab : (activeReport === 'first-mile-vehicle-registered' ? fmVehicleTab : (activeReport === 'epod-photo-analysis' ? epodPhotoTab : firstMileTab)));
    if (savedCustomTitle && savedCustomTitle.trim()) {
      setReportTitle(savedCustomTitle);
    } else {
      setReportTitle(getDefaultReportTitle(activeReport, currentTab, rawData, tpDateFilter));
    }

    let storageKey = `reportConfig_${activeReport}_v3`;
    if (activeReport === 'first-mile-epod' && firstMileTab === 'grouped') {
      storageKey = 'reportConfig_first-mile-epod-grouped_v3';
    } else if (activeReport === 'last-mile-epod' && lastMileEpodTab === 'trips-summary') {
      storageKey = 'reportConfig_last-mile-epod-trips-summary_v3';
    } else if (activeReport === 'last-mile-epod' && lastMileEpodTab === 'dc-summary') {
      storageKey = 'reportConfig_last-mile-epod-dc-summary_v3';
    } else if (activeReport === 'lifting-report' && liftingTab === 'commodity') {
      storageKey = 'reportConfig_lifting-commodity_v3';
    } else if (activeReport === 'first-mile-vehicle-registered') {
      storageKey = fmVehicleTab === 'vehicles' ? 'reportConfig_first-mile-vehicle-registered-vehicles_v5' : (fmVehicleTab === 'count-summary' ? 'reportConfig_first-mile-vehicle-registered-count-summary_v1' : 'reportConfig_first-mile-vehicle-registered-summary_v5');
    }
    const savedConfig = localStorage.getItem(storageKey);
    let defaultConf = [...DEFAULT_GM_CONFIG];
    if (activeReport === 'first-mile-epod') {
        defaultConf = firstMileTab === 'grouped' ? [...DEFAULT_FIRST_MILE_EPOD_GROUPED_CONFIG] : [...DEFAULT_EPOD_CONFIG];
    }
    else if (activeReport === 'ro-allocation-dsm') defaultConf = [...DEFAULT_RO_ALLOCATION_CONFIG];
    else if (activeReport === 'last-mile-epod') {
      defaultConf = lastMileEpodTab === 'dc-summary'
        ? [...DEFAULT_LAST_MILE_DC_SUMMARY_CONFIG]
        : lastMileEpodTab === 'trips-summary'
        ? [...DEFAULT_LAST_MILE_TRIPS_SUMMARY_CONFIG]
        : [...DEFAULT_LAST_MILE_EPOD_CONFIG];
    }
    else if (activeReport === 'last-mile-vehicle-assigned') defaultConf = [...DEFAULT_LAST_MILE_VEHICLE_ASSIGNED_CONFIG];
    else if (activeReport === 'last-mile-imei') defaultConf = [...DEFAULT_LAST_MILE_IMEI_CONFIG];
    else if (activeReport === 'last-mile-commodity') defaultConf = [...DEFAULT_LAST_MILE_COMMODITY_CONFIG];
    else if (activeReport === 'miller-to-godown') defaultConf = [...DEFAULT_MG_CONFIG];
    else if (activeReport === 'lifting-report') defaultConf = liftingTab === 'commodity' ? [...DEFAULT_LIFTING_COMMODITY_CONFIG] : [...DEFAULT_LIFTING_CONFIG];
    else if (activeReport === 'multi-trip-analysis') defaultConf = [...DEFAULT_MULTI_TRIP_CONFIG];
    else if (activeReport === 'eta-route') defaultConf = [...DEFAULT_ETA_ROUTE_CONFIG];
    else if (activeReport === 'penalty-epod') defaultConf = [...DEFAULT_PENALTY_EPOD_CONFIG];
    else if (activeReport === 'vehicle-assigned') defaultConf = [...DEFAULT_VEHICLE_ASSIGNED_CONFIG];
    else if (activeReport === 'weighbridge-report') defaultConf = [...DEFAULT_WEIGHBRIDGE_CONFIG];
    else if (activeReport === 'epod-photo-analysis' || activeReport === 'image-gallery') defaultConf = [...DEFAULT_EPOD_PHOTO_ANALYSIS_CONFIG];
    else if (activeReport === 'login-activity') defaultConf = [...DEFAULT_LOGIN_ACTIVITY_CONFIG];
    else if (activeReport === 'lm-alerts') defaultConf = [...DEFAULT_LM_ALERTS_CONFIG];
    else if (activeReport === 'last-mile-insight') defaultConf = [...DEFAULT_LAST_MILE_INSIGHT_CONFIG];
    else if (activeReport === 'lifting-against-allotment') defaultConf = [...DEFAULT_LIFTING_ALLOTMENT_CONFIG];
    else if (activeReport === 'first-mile-vehicle-registered') defaultConf = fmVehicleTab === 'vehicles' ? [...DEFAULT_FM_VEHICLE_DETAIL_CONFIG] : (fmVehicleTab === 'count-summary' ? [...DEFAULT_FM_VEHICLE_COUNT_SUMMARY_CONFIG] : [...DEFAULT_FM_VEHICLE_SUMMARY_CONFIG]);
    
    // Inject custom dynamic columns from localStorage configuration
    try {
      const savedConfigAttrs = localStorage.getItem('customReportAttributes_v3');
      if (savedConfigAttrs) {
         const parsedConfigAttrs = JSON.parse(savedConfigAttrs);
         if (parsedConfigAttrs[activeReport]) {
             const customKeys = Object.keys(parsedConfigAttrs[activeReport]);
             const standardKeys = DEFAULT_REPORT_ATTRIBUTES[activeReport] ? Object.keys(DEFAULT_REPORT_ATTRIBUTES[activeReport]) : [];
             customKeys.forEach(key => {
                 if (!standardKeys.includes(key)) {
                     // This is a completely new custom column!
                     // Check if it's already in defaultConf to avoid duplicates just in case
                     if (!defaultConf.find(c => c.id === key)) {
                         defaultConf.push({ id: key, label: key, visible: true, isCustom: true });
                     }
                 }
             });
         }
      }
    } catch(e) {
      console.error('Error injecting dynamic custom columns', e);
    }
    
    if (savedConfig && activeReport !== 'history') {
      const parsedConfig = JSON.parse(savedConfig);
      const finalConfig = [...parsedConfig];
      let modified = false;
      defaultConf.forEach(dc => {
         if (!finalConfig.find(c => c.id === dc.id)) {
            finalConfig.push(dc); // Add at the end instead of reverse-prepending
            modified = true;
         }
      });
      const cleanConfig = finalConfig.filter(c => defaultConf.find(dc => dc.id === c.id));
      if (cleanConfig.length !== finalConfig.length) modified = true;
      
      cleanConfig.forEach(c => {
         const dc = defaultConf.find(d => d.id === c.id);
         if (dc && !c.isCustom && c.label !== dc.label) {
            c.label = dc.label;
            modified = true;
         }
      });
      
      setColumnConfig(cleanConfig);
      if (modified) {
         localStorage.setItem(storageKey, JSON.stringify(cleanConfig));
      }
    } else {
      setColumnConfig([...defaultConf]);
    }
  }, [activeReport, firstMileTab, lastMileEpodTab, liftingTab, fmVehicleTab, epodPhotoTab]);

  const saveConfig = (newConfig) => {
    setColumnConfig(newConfig);
    let storageKey = `reportConfig_${activeReport}_v3`;
    if (activeReport === 'first-mile-epod' && firstMileTab === 'grouped') {
      storageKey = 'reportConfig_first-mile-epod-grouped_v3';
    } else if (activeReport === 'last-mile-epod' && lastMileEpodTab === 'trips-summary') {
      storageKey = 'reportConfig_last-mile-epod-trips-summary_v3';
    } else if (activeReport === 'last-mile-epod' && lastMileEpodTab === 'dc-summary') {
      storageKey = 'reportConfig_last-mile-epod-dc-summary_v3';
    } else if (activeReport === 'lifting-report' && liftingTab === 'commodity') {
      storageKey = 'reportConfig_lifting-commodity_v3';
    } else if (activeReport === 'first-mile-vehicle-registered') {
      storageKey = fmVehicleTab === 'vehicles' ? 'reportConfig_first-mile-vehicle-registered-vehicles_v5' : (fmVehicleTab === 'count-summary' ? 'reportConfig_first-mile-vehicle-registered-count-summary_v1' : 'reportConfig_first-mile-vehicle-registered-summary_v5');
    }
    localStorage.setItem(storageKey, JSON.stringify(newConfig));
  };

  const handleColDragStart = (e, index) => {
    setDraggedItemIndex(index);
    e.dataTransfer.effectAllowed = 'move';
    setTimeout(() => {
      e.target.style.opacity = '0.5';
    }, 0);
  };

  const handleColDragEnd = (e) => {
    e.target.style.opacity = '1';
    setDraggedItemIndex(null);
  };

  const handleColDragOver = (e, index) => {
    e.preventDefault();
    if (draggedItemIndex === null || draggedItemIndex === index) return;
    
    const newConfig = [...columnConfig];
    const draggedItem = newConfig[draggedItemIndex];
    newConfig.splice(draggedItemIndex, 1);
    newConfig.splice(index, 0, draggedItem);
    
    setDraggedItemIndex(index);
    saveConfig(newConfig);
  };

  const toggleColumnVisibility = (index) => {
    const newConfig = [...columnConfig];
    newConfig[index] = { ...newConfig[index], visible: !newConfig[index].visible };
    saveConfig(newConfig);
  };

  const visibleColumns = columnConfig.filter(c => c.visible);

  const filterCounts = useMemo(() => {
    let baseData = rawData;
    if (activeReport === 'godown-to-miller' || activeReport === 'miller-to-godown') {
       if (dcMonthFilter !== null) {
          baseData = baseData.filter(row => dcMonthFilter.includes(row.createMonth));
       }
       if (dcDateFilter !== null) {
          baseData = baseData.filter(row => dcDateFilter.includes(row.createDate));
       }
    }
    const counts = { all: baseData.length, startPending: 0, endPending: 0, completed: 0, epodPending: 0 };
    baseData.forEach(row => {
      if (row.epodStatus === 'EPOD Completed' || (row.epodStatus === undefined && row.status === 'Completed')) {
        counts.completed++;
      }
      if (row.isStartPending) counts.startPending++;
      if (row.isEndPending) counts.endPending++;
      if (row.epodStatus === 'Pending EPOD' || (row.epodStatus === undefined && row.isEndPending)) {
        counts.epodPending++;
      }
    });
    return counts;
  }, [rawData, dcMonthFilter, dcDateFilter, activeReport]);

  // Responsive Sidebar States
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth > 1024);
  const [millerMenuOpen, setMillerMenuOpen] = useState(true);
  const [firstMileMenuOpen, setFirstMileMenuOpen] = useState(true);
  const [lastMileMenuOpen, setLastMileMenuOpen] = useState(true);
  const [analyticsMenuOpen, setAnalyticsMenuOpen] = useState(true);
  const [epodPhotoMenuOpen, setEpodPhotoMenuOpen] = useState(true);
  const [templatesMenuOpen, setTemplatesMenuOpen] = useState(true);
  const [penaltyMenuOpen, setPenaltyMenuOpen] = useState(true);
  const [amulOperationsOpen, setAmulOperationsOpen] = useState(true);
  const [amulDataOpen, setAmulDataOpen] = useState(true);

  const [isMobile, setIsMobile] = useState(window.innerWidth <= 1024);

  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth <= 1024;
      setIsMobile(mobile);
      if (!mobile) {
        setSidebarOpen(true);
      } else {
        setSidebarOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (isMobile && sidebarOpen) {
      document.body.style.overflow = 'hidden';
      const handleKeyDown = (e) => {
        if (e.key === 'Escape') setSidebarOpen(false);
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => {
        document.body.style.overflow = '';
        window.removeEventListener('keydown', handleKeyDown);
      };
    }
    document.body.style.overflow = '';
    return undefined;
  }, [isMobile, sidebarOpen]);

  const calculatePendingDays = (dateString) => {
    if (!dateString) return '';
    
    let targetDate = new Date(dateString);
    if (isNaN(targetDate.getTime())) return '';

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    targetDate.setHours(0, 0, 0, 0);

    const diffTime = today.getTime() - targetDate.getTime();
    const diffDays = Math.max(0, Math.round(diffTime / (1000 * 60 * 60 * 24)));
    return `${diffDays} days`;
  };

  const handleFileUpload = (e) => {
    const files = Array.from(e.target.files);
    if (!files.length) return;
    
    processFile(files[0]);
  };

  const processFile = (file) => {
    setIsLoading(true);
    setProgress({ percent: 0, message: 'Reading File...' });
    
    const reader = new FileReader();
    reader.onload = (evt) => {
      showToast('Raw Data Uploaded Successfully', 'success', 3000);
      
      setProgress({ percent: 10, message: 'Parsing Data...' });
      const arrayBuffer = evt.target.result;
      
      const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      
      worker.onmessage = (e) => {
        if (e.data.type === 'progress') {
            setProgress({ percent: e.data.percent, message: e.data.message });
            return;
        }
        
        setIsLoading(false);
        setProgress({ percent: 100, message: 'Complete' });
        if (e.data.type === 'error' || e.data.error) {
          showToast(e.data.message || 'Error Processing File', 'error', 5000);
          if (fileInputRef.current) fileInputRef.current.value = '';
          const targetKey = activeReport === 'epod-photo-analysis' ? epodPhotoDataKey : activeReport;
          setReportData(prev => ({ ...prev, [targetKey]: [] }));
        } else if (e.data.type === 'success' || !e.data.error) {
          if (e.data.data.length === 0) {
            showToast('No valid data found for this report type. Please check your Excel file.', 'error', 5000);
            if (fileInputRef.current) fileInputRef.current.value = '';
            const targetKey = activeReport === 'epod-photo-analysis' ? epodPhotoDataKey : activeReport;
            setReportData(prev => ({ ...prev, [targetKey]: [] }));
          } else {
            if (e.data.filters) {
              setReportFilters(prev => ({ ...prev, [activeReport]: e.data.filters }));
            }
            if (activeReport === 'epod-photo-analysis') {
              const detectedMode = e.data.mileType === 'first-mile' ? 'first-mile' : 'last-mile';
              const targetKey = detectedMode === 'first-mile' ? 'epod-photo-first-mile' : 'epod-photo-last-mile';
              setReportData(prev => ({ ...prev, [targetKey]: e.data.data }));
              if (detectedMode !== epodPhotoTab) {
                setEpodPhotoTab(detectedMode);
                showToast(
                  detectedMode === 'first-mile'
                    ? 'First Mile (RO4 - 3 Photos) raw data detected & loaded!'
                    : 'Last Mile (2 Photos) raw data detected & loaded!',
                  'success',
                  3500
                );
              } else {
                showToast(
                  detectedMode === 'first-mile'
                    ? 'First Mile (RO4 - 3 Photos) Data Uploaded Successfully!'
                    : 'Last Mile (2 Photos) Data Uploaded Successfully!',
                  'success',
                  3000
                );
              }
            } else {
              setReportData(prev => ({ ...prev, [activeReport]: e.data.data }));
              showToast('Data Uploaded Successfully!', 'success', 3000);
            }
          }
        }
        worker.terminate();
      };

      worker.onerror = (err) => {
        setIsLoading(false);
        showToast('File format not supported or file is too large.', 'error', 5000);
        if (fileInputRef.current) fileInputRef.current.value = '';
        const targetKey = activeReport === 'epod-photo-analysis' ? epodPhotoDataKey : activeReport;
        setReportData(prev => ({ ...prev, [targetKey]: [] }));
        worker.terminate();
      };

      // Parse custom attributes to pass to worker
      let customAttrs = DEFAULT_REPORT_ATTRIBUTES;
      try {
        const saved = localStorage.getItem('customReportAttributes_v3');
        if (saved) {
           const parsed = JSON.parse(saved);
           const merged = JSON.parse(JSON.stringify(parsed));
           for (const reportKey in DEFAULT_REPORT_ATTRIBUTES) {
               if (!merged[reportKey]) {
                   merged[reportKey] = { ...DEFAULT_REPORT_ATTRIBUTES[reportKey] };
               } else {
                   for (const attrKey in DEFAULT_REPORT_ATTRIBUTES[reportKey]) {
                       if (!merged[reportKey][attrKey]) {
                           merged[reportKey][attrKey] = [...DEFAULT_REPORT_ATTRIBUTES[reportKey][attrKey]];
                       }
                   }
               }
           }
           customAttrs = merged;
        }
      } catch(e) {}

      worker.postMessage({ data: arrayBuffer, activeReport, etaApiKey, etaVehicleType, weighbridgeVendors, customAttributes: customAttrs, epodPhotoMode: epodPhotoTab }, [arrayBuffer]);
    };
    reader.readAsArrayBuffer(file);
  };

  const handleProcessLiftingFiles = () => {
    if (!mainLiftingFile) return;
    setIsLoading(true);
    setProgress({ percent: 0, message: 'Reading Files...' });
    
    setDcMonthFilter(null);
    setDcDateFilter(null);
    setEpodStatusFilter(null);
    setTpDateFilter(null);
    setLrFilterMode('all');
    setLrNumberFilter(null);
    setFilterStatus('All');
    
    const readAsArrayBuffer = (file) => new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = e => resolve(e.target.result);
      reader.onerror = e => reject(e);
      reader.readAsArrayBuffer(file);
    });

    Promise.all([
      readAsArrayBuffer(mainLiftingFile),
      trackLiftingFile ? readAsArrayBuffer(trackLiftingFile) : Promise.resolve(null)
    ]).then(([mainBuffer, trackBuffer]) => {
      showToast('Raw Data Uploaded Successfully', 'success', 3000);
      
      setProgress({ percent: 10, message: 'Parsing Data...' });
      const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      
      worker.onmessage = (e) => {
        if (e.data.type === 'progress') {
            setProgress({ percent: e.data.percent, message: e.data.message });
            return;
        }
        
        setIsLoading(false);
        setProgress({ percent: 100, message: 'Complete' });
        if (e.data.type === 'error' || e.data.error) {
          showToast(e.data.message || 'Error Processing Files', 'error', 5000);
          setReportData(prev => ({ ...prev, [activeReport]: [] }));
        } else if (e.data.type === 'success' || !e.data.error) {
          if (e.data.data.length === 0) {
            showToast('No valid data found for this report type. Please check your Excel file.', 'error', 5000);
            setReportData(prev => ({ ...prev, [activeReport]: [] }));
          } else {
            if (e.data.filters) {
              setReportFilters(prev => ({ ...prev, [activeReport]: e.data.filters }));
            }
            setReportData(prev => ({ ...prev, [activeReport]: e.data.data }));
            showToast('Data Uploaded Successfully!', 'success', 3000);
          }
        }
        worker.terminate();
      };
      worker.onerror = (err) => {
        setIsLoading(false);
        showToast('File format not supported or file is too large.', 'error', 5000);
        setReportData(prev => ({ ...prev, [activeReport]: [] }));
        worker.terminate();
      };

      // Parse custom attributes to pass to worker
      let customAttrs = JSON.parse(JSON.stringify(DEFAULT_REPORT_ATTRIBUTES));
      try {
        const saved = localStorage.getItem('customReportAttributes_v3');
        if (saved) {
           const parsed = JSON.parse(saved);
           // Merge saved custom attributes with default structure to ensure new standard attributes aren't lost
           for (const reportKey in DEFAULT_REPORT_ATTRIBUTES) {
               if (!parsed[reportKey]) {
                   parsed[reportKey] = { ...DEFAULT_REPORT_ATTRIBUTES[reportKey] };
               } else {
                   for (const attrKey in DEFAULT_REPORT_ATTRIBUTES[reportKey]) {
                       if (!parsed[reportKey][attrKey]) {
                           parsed[reportKey][attrKey] = [...DEFAULT_REPORT_ATTRIBUTES[reportKey][attrKey]];
                       }
                   }
               }
           }
           customAttrs = parsed;
        }
      } catch(e) {
         console.error('Failed to parse custom attributes in App.jsx', e);
      }

      const transferList = [mainBuffer];
      if (trackBuffer) transferList.push(trackBuffer);
      worker.postMessage({ data: mainBuffer, trackingData: trackBuffer, activeReport, customAttributes: customAttrs }, transferList);
    }).catch(err => {
      setIsLoading(false);
      showToast('Failed to read uploaded files.', 'error', 5000);
    });
  };

  const handleQuickAssignFmFiles = (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;
    let matchedCount = 0;
    files.forEach(file => {
      const name = String(file.name || '').toLowerCase();
      if (name.includes('vehicle') || name.includes('vehice')) {
        setFmVehicleMasterFile(file);
        matchedCount++;
      } else if (name.includes('transpoter') || name.includes('transporter')) {
        setFmTransporterMasterFile(file);
        matchedCount++;
      } else if (name.includes('ro4') || name.includes('ro_4')) {
        setFmRo4File(file);
        matchedCount++;
      }
    });
    if (matchedCount > 0) {
      showToast(`Matched ${matchedCount} file(s) automatically.`, 'success', 2500);
    } else {
      showToast('Could not auto-detect file roles by name. Please select each file in its box.', 'error', 4000);
    }
  };

  const handleProcessFmVehicleFiles = () => {
    if (!fmVehicleMasterFile || !fmTransporterMasterFile) {
      showToast('Please upload FM Vehicle Master and FM Transporter Master (RO4 is optional).', 'error', 4000);
      return;
    }
    setIsLoading(true);
    setProgress({ percent: 5, message: fmRo4File ? 'Reading 3 Uploaded Files...' : 'Reading 2 Master Files...' });
    setDistrictFilter(null);
    setVehicleFilter(null);
    setGlobalSearchTerm('');
    setFmVehicleStatusFilter('all');
    setFmVehicleTab('summary');

    const readAsArrayBuffer = (file) => new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = e => resolve(e.target.result);
      reader.onerror = e => reject(e);
      reader.readAsArrayBuffer(file);
    });

    Promise.all([
      readAsArrayBuffer(fmVehicleMasterFile),
      readAsArrayBuffer(fmTransporterMasterFile),
      fmRo4File ? readAsArrayBuffer(fmRo4File) : Promise.resolve(null)
    ]).then(([vmBuf, tmBuf, ro4Buf]) => {
      setProgress({ percent: 15, message: ro4Buf ? 'Processing Master Mappings & RO4 Usage...' : 'Processing District-Transporter Vehicle Mappings...' });
      const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });

      worker.onmessage = (e) => {
        if (e.data.type === 'progress') {
          setProgress({ percent: e.data.percent, message: e.data.message });
          return;
        }
        setIsLoading(false);
        setProgress({ percent: 100, message: 'Complete' });
        if (e.data.type === 'error' || e.data.error) {
          showToast(e.data.message || 'Error Processing Files', 'error', 5000);
          setReportData(prev => ({ ...prev, 'first-mile-vehicle-registered': [] }));
        } else {
          const rows = e.data.data || [];
          if (rows.length === 0) {
            showToast('No valid registered vehicle mappings found. Please check uploaded files.', 'error', 5000);
            setReportData(prev => ({ ...prev, 'first-mile-vehicle-registered': [] }));
          } else {
            if (e.data.filters) {
              setReportFilters(prev => ({ ...prev, 'first-mile-vehicle-registered': e.data.filters }));
            }
            setReportData(prev => ({ ...prev, 'first-mile-vehicle-registered': rows }));
            showToast(`Processed ${rows.length.toLocaleString()} vehicle mappings successfully!`, 'success', 3500);
          }
        }
        worker.terminate();
      };

      worker.onerror = () => {
        setIsLoading(false);
        showToast('Failed to process files. Please check file formats.', 'error', 5000);
        setReportData(prev => ({ ...prev, 'first-mile-vehicle-registered': [] }));
        worker.terminate();
      };

      const transferables = ro4Buf ? [vmBuf, tmBuf, ro4Buf] : [vmBuf, tmBuf];
      worker.postMessage(
        {
          activeReport: 'first-mile-vehicle-registered',
          vehicleMasterData: vmBuf,
          transporterMasterData: tmBuf,
          ro4Data: ro4Buf
        },
        transferables
      );
    }).catch(() => {
      setIsLoading(false);
      showToast('Failed to read uploaded files.', 'error', 5000);
    });
  };

  const handleSaveToHistory = async () => {
    if (rawData.length === 0) return;
    try {
      await saveHistoryReport({
        title: reportTitle,
        type: activeReport === 'epod-photo-analysis' ? epodPhotoDataKey : activeReport,
        rawData: rawData
      });
      showToast('Report saved to History successfully!', 'success', 3000);
    } catch (e) {
      showToast('Error saving to history: ' + e.message, 'error', 5000);
    }
  };

  const loadHistory = async () => {
    try {
      const reports = await getHistoryReports();
      setHistoryList(reports);
    } catch (e) {
      console.error('Failed to load history', e);
    }
  };

  useEffect(() => {
    if (activeReport === 'history') {
      loadHistory();
    }
  }, [activeReport]);

  const handleOpenHistoryItem = (report) => {
    setVehicleFilter(null);
    setFmVehicleTab('summary');
    setFmVehicleStatusFilter('all');
    setDistrictFilter(null);
    setFilterStatus('All');
    setDcMonthFilter(null);
    setDcDateFilter(null);
    setEpodStatusFilter(null);
    setTpDateFilter(null);
    setLrFilterMode('all');
    setLrNumberFilter(null);
    if (report.type === 'epod-photo-first-mile' || report.type === 'epod-photo-last-mile') {
      const mode = report.type === 'epod-photo-first-mile' ? 'first-mile' : 'last-mile';
      setActiveReport('epod-photo-analysis');
      setEpodPhotoTab(mode);
      setReportTitle(report.title);
      setReportData(prev => ({ ...prev, [report.type]: report.rawData }));
    } else if (report.type === 'epod-photo-analysis') {
      const firstRow = (report.rawData && report.rawData[0]) || {};
      const mode = (firstRow.mileType === 'first-mile' || firstRow.endTripPhoto) ? 'first-mile' : 'last-mile';
      const targetKey = mode === 'first-mile' ? 'epod-photo-first-mile' : 'epod-photo-last-mile';
      setActiveReport('epod-photo-analysis');
      setEpodPhotoTab(mode);
      setReportTitle(report.title);
      setReportData(prev => ({ ...prev, [targetKey]: report.rawData }));
    } else {
      setActiveReport(report.type);
      setReportTitle(report.title);
      setReportData(prev => ({ ...prev, [report.type]: report.rawData }));
    }
  };


  const calculateVehicleAssignedPivot = (data) => {
    const pivot = {};
    const datesSet = new Set();
    
    ALL_DISTRICTS.forEach(d => { pivot[d] = {}; });
    
    data.forEach(row => {
      if(row.isGrandTotal || row.isSubtotal) return;
      const district = row.district;
      const date = row.tpDate;
      if(!district || !date) return;
      
      datesSet.add(date);
      if(!pivot[district]) pivot[district] = {};
      pivot[district][date] = (pivot[district][date] || 0) + 1;
    });
    
    let dates = [];
    if (vaStartDate && vaEndDate) {
       let current = new Date(vaStartDate);
       const end = new Date(vaEndDate);
       while (current <= end) {
          dates.push(current.toISOString().split('T')[0]);
          current.setDate(current.getDate() + 1);
       }
    } else {
      const sortedDates = Array.from(datesSet).sort();
      if (sortedDates.length > 0) {
        let current = new Date(sortedDates[0]);
        const end = new Date(sortedDates[sortedDates.length - 1]);
        while (current <= end) {
           dates.push(current.toISOString().split('T')[0]);
           current.setDate(current.getDate() + 1);
        }
      }
    }
    
    // Calculate Grand Totals
    pivot['Grand Total'] = {};
    dates.forEach(date => {
      let colTotal = 0;
      Object.keys(pivot).forEach(district => {
         if(district !== 'Grand Total') {
            colTotal += (pivot[district][date] || 0);
         }
      });
      pivot['Grand Total'][date] = colTotal;
    });
    
    return { dates, pivot };
  };

  const calculateLastMileGodownTrips = (data) => {
    const distMap = {};
    const districtLRs = {};
    const allLRs = new Map();
    const grandTotal = { totalTrips: 0, activeTrips: 0, closedTrips: 0 };
    const validRows = data || [];

    validRows.forEach((row) => {
      if (row.isSubtotal) return;
      let rawLr = row.lrNo || row.lrNumber || row['LR Number'] || row['LR No'] || row['LR No.'] || row['lr_number'] || row['lr_no'] || row['LR'] || row['LR NO'] || row['LR NO.'] || row['lr'] || row['LR#'] || row.trip_id || row['trip_id'] || row['Trip ID'] || row['Trip No'] || row['Trip Number'] || row['trip_no'] || row['LR_Number'] || row['lr_num'] || row['LR_No'];
      if (false) {
        for (const k in row) {
          const cleanK = String(k).toLowerCase().replace(/[^a-z0-9]/g, '');
          if (cleanK.includes('lrno') || cleanK.includes('lrnum') || cleanK.includes('tripno') || cleanK.includes('tripid') || cleanK.includes('tripnum')) {
            if (row[k] !== undefined && row[k] !== null && String(row[k]).trim() !== '') {
              rawLr = row[k];
              break;
            }
          }
        }
      }
      // Skip blank / empty / null / undefined / '(blank)' LR numbers completely
      if (
        rawLr === undefined || 
        rawLr === null || 
        String(rawLr).trim() === '' || 
        String(rawLr).trim().toLowerCase() === '(blank)' || 
        String(rawLr).trim().toLowerCase() === 'null' || 
        String(rawLr).trim().toLowerCase() === 'undefined' || 
        String(rawLr).trim() === '-' || 
        String(rawLr).trim() === '0'
      ) {
        return; // Blank LR numbers must NOT be counted!
      }
      const lrKey = String(rawLr).trim();

      const dist = String(row.district || row.District || row['District'] || row['TP District'] || row['Godown District'] || row.district_name || 'Unknown').trim();
      const godown = String(row.godown || row.godownName || row['GSCSCL Godown'] || row['Godown Name'] || row['Godown'] || row['Destination Godown'] || 'Unknown').trim() || '(Blank Godown)';
      
      const isAct = Boolean(row.isActiveTrip);
      const isCls = Boolean(row.isClosedTrip);

      // Track at Godown level
      if (!distMap[dist]) distMap[dist] = {};
      if (!distMap[dist][godown]) {
        distMap[dist][godown] = { trips: new Map() };
      }
      const existingGodownTrip = distMap[dist][godown].trips.get(lrKey);
      if (!existingGodownTrip) {
        distMap[dist][godown].trips.set(lrKey, { isAct, isCls });
      } else {
        if (isCls) {
          existingGodownTrip.isCls = true;
          existingGodownTrip.isAct = false;
        } else if (isAct && !existingGodownTrip.isCls) {
          existingGodownTrip.isAct = true;
        }
      }

      // Track at District level for Distinct Count per District
      if (!districtLRs[dist]) districtLRs[dist] = new Map();
      const existingDistTrip = districtLRs[dist].get(lrKey);
      if (!existingDistTrip) {
        districtLRs[dist].set(lrKey, { isAct, isCls });
      } else {
        if (isCls) {
          existingDistTrip.isCls = true;
          existingDistTrip.isAct = false;
        } else if (isAct && !existingDistTrip.isCls) {
          existingDistTrip.isAct = true;
        }
      }

      // Track at State/Overall level for Grand Total Distinct Count
      const existingOverall = allLRs.get(lrKey);
      if (!existingOverall) {
        allLRs.set(lrKey, { isAct, isCls });
      } else {
        if (isCls) {
          existingOverall.isCls = true;
          existingOverall.isAct = false;
        } else if (isAct && !existingOverall.isCls) {
          existingOverall.isAct = true;
        }
      }
    });

    const rows = [];
    const sortedDistricts = Object.keys(distMap).sort((a, b) => a.localeCompare(b));

    sortedDistricts.forEach(dist => {
      const sortedGodowns = Object.keys(distMap[dist]).sort((a, b) => a.localeCompare(b));
      let distGodownSumTotal = 0;
      let distGodownSumActive = 0;
      let distGodownSumClosed = 0;

      sortedGodowns.forEach(godown => {
        const tripMap = distMap[dist][godown].trips;
        let gTotal = 0;
        let gActive = 0;
        let gClosed = 0;

        tripMap.forEach(t => {
          gTotal += 1;
          if (t.isCls) {
            gClosed += 1;
          } else {
            gActive += 1;
          }
        });

        distGodownSumTotal += gTotal;
        distGodownSumActive += gActive;
        distGodownSumClosed += gClosed;

        rows.push({
          district: dist,
          godownName: godown,
          totalTrips: gTotal,
          activeTrips: gActive,
          closedTrips: gClosed,
          isSubtotal: false
        });
      });

      // District Subtotal: computed directly from districtLRs (exact match with Excel Pivot)
      const distTripMap = districtLRs[dist] || new Map();
      let dTotal = 0;
      let dActive = 0;
      let dClosed = 0;
      distTripMap.forEach(t => {
        dTotal += 1;
        if (t.isCls) {
          dClosed += 1;
        } else {
          dActive += 1;
        }
      });

      rows.push({
        district: `${dist} Total`,
        godownName: '',
        totalTrips: dTotal,
        activeTrips: dActive,
        closedTrips: dClosed,
        godownSumTotal: distGodownSumTotal,
        godownSumActive: distGodownSumActive,
        godownSumClosed: distGodownSumClosed,
        isSubtotal: true,
        isGrandTotal: false
      });
    });

    // Grand Total: computed directly from allLRs (exact match with Excel Pivot Grand Total: 540 / 58 / 482)
    let gtTotal = 0;
    let gtActive = 0;
    let gtClosed = 0;
    allLRs.forEach(t => {
      gtTotal += 1;
      if (t.isCls) {
        gtClosed += 1;
      } else {
        gtActive += 1;
      }
    });

    grandTotal.totalTrips = gtTotal;
    grandTotal.activeTrips = gtActive;
    grandTotal.closedTrips = gtClosed;

    if (rows.length > 0) {
      rows.push({
        district: 'Grand Total',
        godownName: '',
        totalTrips: grandTotal.totalTrips,
        activeTrips: grandTotal.activeTrips,
        closedTrips: grandTotal.closedTrips,
        isSubtotal: true,
        isGrandTotal: true
      });
    }

    return { rows, grandTotal };
  };

  const calculateLastMileDcSummary = (data) => {
    const distMap = {};
    const grandTotal = { tripCreated: 0, dcNumber: 0, epod: 0, endTrip: 0 };
    const validRows = (data || []).filter(r => !r.isSubtotal && !r.isGrandTotal);

    validRows.forEach((row) => {
      if (row.isSubtotal) return;
      const dist = String(row.district || row.District || row['District'] || row['TP District'] || row['Godown District'] || row.district_name || 'Unknown').trim();
      const godown = String(row.godown || row.godownName || row['GSCSCL Godown'] || row['Godown Name'] || row['Godown'] || row['Destination Godown'] || 'Unknown').trim() || '(Blank Godown)';
      const transporter = String(row.transporter || row.transporterName || row['Transporter Name'] || row['Transporter'] || row['DSD Transporter Name'] || row.transporter_name || '').trim() || '(Blank Transporter)';

      if (!distMap[dist]) distMap[dist] = {};
      const gtKey = `${godown}|||${transporter}`;
      if (!distMap[dist][gtKey]) {
        distMap[dist][gtKey] = {
          godown,
          transporter,
          trips: new Set(),
          closedTrips: new Set(),
          dcCount: 0,
          epodCount: 0
        };
      }

      const group = distMap[dist][gtKey];

      // 1. Total DC Count
      group.dcCount += 1;

      // 2. EPOD Count: Delivered / Completed
      const epodStatus = String(row.epodStatusRaw || row.epodStatus || row['EPOD Status'] || '').toUpperCase().trim();
      const isEpodDone = (row.epodComplete === 1) || epodStatus === 'DELIVERED' || epodStatus === 'COMPLETED';
      if (isEpodDone) {
        group.epodCount += 1;
      }

      // 3. LR Extraction: Unique LR numbers; blank/empty LR becomes 0
      let rawLr = row.lrNo || row.lrNumber || row['LR Number'] || row['LR No'] || row['LR No.'] || row['lr_number'] || row['lr_no'] || row['LR'] || row['LR NO'] || row['LR NO.'] || row['lr'] || row['LR#'] || row.trip_id || row['trip_id'] || row['Trip ID'] || row['Trip No'] || row['Trip Number'] || row['trip_no'] || row['LR_Number'] || row['lr_num'] || row['LR_No'];
      if (false) {
        for (const k in row) {
          const cleanK = String(k).toLowerCase().replace(/[^a-z0-9]/g, '');
          if (cleanK.includes('lrno') || cleanK.includes('lrnum') || cleanK.includes('tripno') || cleanK.includes('tripid') || cleanK.includes('tripnum')) {
            if (row[k] !== undefined && row[k] !== null && String(row[k]).trim() !== '') {
              rawLr = row[k];
              break;
            }
          }
        }
      }

      const lrKey = (rawLr !== undefined && rawLr !== null) ? String(rawLr).replace(/\u00A0/g, ' ').trim() : '';
      const hasValidLr = lrKey && lrKey !== 'null' && lrKey !== 'undefined' && lrKey.toLowerCase() !== '(blank)' && lrKey !== '-' && lrKey !== '0';

      if (hasValidLr) {
        group.trips.add(lrKey);

        // 4. End Trip: Unique LR numbers that have ended trip
        const rawEndTime = row.trip_end_datetime || row['trip_end_datetime'] || row['Trip End Datetime'] || row['Trip End Date Time'] || row['trip_end_date_time'] || row['end_trip_datetime'] || row['End Trip Date Time'] || row['End Trip Date'] || row['Trip End Time'] || row['end_trip_time'];
        let isClosed = Boolean(row.isClosedTrip);
        if (!isClosed && rawEndTime !== undefined && rawEndTime !== null) {
          const strEndTime = String(rawEndTime).trim().toLowerCase();
          if (strEndTime !== '' && strEndTime !== 'nat' && strEndTime !== 'null' && strEndTime !== '(blank)' && strEndTime !== '-' && strEndTime !== 'none' && strEndTime !== 'undefined') {
            isClosed = true;
          }
        }

        if (isClosed) {
          group.closedTrips.add(lrKey);
        }
      }
    });

    const rows = [];
    const sortedDistricts = Object.keys(distMap).sort((a, b) => a.localeCompare(b));

    sortedDistricts.forEach(dist => {
      const sortedKeys = Object.keys(distMap[dist]).sort((a, b) => {
        const ga = distMap[dist][a].godown;
        const gb = distMap[dist][b].godown;
        const c = ga.localeCompare(gb);
        if (c !== 0) return c;
        return distMap[dist][a].transporter.localeCompare(distMap[dist][b].transporter);
      });

      let distTripCreated = 0;
      let distDcNumber = 0;
      let distEpod = 0;
      let distEndTrip = 0;

      sortedKeys.forEach(key => {
        const g = distMap[dist][key];
        const tripCreated = g.trips.size;
        const dcNumber = g.dcCount;
        const epod = g.epodCount;
        const endTrip = g.closedTrips.size;

        distTripCreated += tripCreated;
        distDcNumber += dcNumber;
        distEpod += epod;
        distEndTrip += endTrip;

        rows.push({
          district: dist,
          godown: g.godown,
          godownName: g.godown,
          transporter: g.transporter,
          transporterName: g.transporter,
          tripCreated: tripCreated,
          dcNumber: dcNumber,
          epod: epod,
          endTrip: endTrip,
          isSubtotal: false,
          isGrandTotal: false
        });
      });

      // District Subtotal Row
      rows.push({
        district: `${dist} Total`,
        godown: '',
        godownName: '',
        transporter: '',
        transporterName: '',
        tripCreated: distTripCreated,
        dcNumber: distDcNumber,
        epod: distEpod,
        endTrip: distEndTrip,
        isSubtotal: true,
        isGrandTotal: false
      });

      grandTotal.tripCreated += distTripCreated;
      grandTotal.dcNumber += distDcNumber;
      grandTotal.epod += distEpod;
      grandTotal.endTrip += distEndTrip;
    });

    if (rows.length > 0) {
      rows.push({
        district: 'Grand Total',
        godown: '',
        godownName: '',
        transporter: '',
        transporterName: '',
        tripCreated: grandTotal.tripCreated,
        dcNumber: grandTotal.dcNumber,
        epod: grandTotal.epod,
        endTrip: grandTotal.endTrip,
        isSubtotal: true,
        isGrandTotal: true
      });
    }

    return { rows, grandTotal };
  };

  const calculateLiftingCommoditySummary = (data) => {
    const distMap = {};
    const grandTotal = { refCount: 0, sumQty: 0, startPhotoCount: 0, endPhotoCount: 0 };
    const validRows = (data || []).filter(r => !r.isSubtotal && !r.isGrandTotal);

    validRows.forEach((row) => {
      if (row.isSubtotal) return;
      const dist = String(row.district || row.District || row['TP District'] || 'Unknown').trim();
      if (!dist) return;

      const commodity = String(row.commodity || row.Commodity || row['Commodity Name'] || row['Commodity ID/Name'] || row['Item Name'] || row.item || 'Unknown Commodity').trim();
      const qty = Number(row.liftedQty !== undefined ? row.liftedQty : (row['Final Quantity Allocated'] || row['TP Qty (MT)'] || row['TP Qty'] || row.qty || 0)) || 0;

      let hasStart = 0;
      if (row.hasStartPhoto !== undefined) {
        hasStart = Number(row.hasStartPhoto) || 0;
      } else {
        const val = String(row['Start Trip Photo'] || row['Start Trip Image'] || row['Start Photo'] || row.startTripImage || '').trim();
        hasStart = (val && !['n/a', 'na', 'null', 'undefined', '-', '#n/a', 'none', '0'].includes(val.toLowerCase())) ? 1 : 0;
      }

      let hasEnd = 0;
      if (row.hasEndPhoto !== undefined) {
        hasEnd = Number(row.hasEndPhoto) || 0;
      } else {
        const val = String(row['End Trip Photo'] || row['End Trip Image'] || row['EPOD Photo'] || row.epodImage || '').trim();
        hasEnd = (val && !['n/a', 'na', 'null', 'undefined', '-', '#n/a', 'none', '0'].includes(val.toLowerCase())) ? 1 : 0;
      }

      if (!distMap[dist]) distMap[dist] = {};
      if (!distMap[dist][commodity]) {
        distMap[dist][commodity] = {
          refCount: 0,
          sumQty: 0,
          startPhotoCount: 0,
          endPhotoCount: 0
        };
      }

      const item = distMap[dist][commodity];
      item.refCount += 1;
      item.sumQty += qty;
      item.startPhotoCount += hasStart;
      item.endPhotoCount += hasEnd;
    });

    const rows = [];
    const sortedDistricts = Object.keys(distMap).sort((a, b) => a.localeCompare(b));

    sortedDistricts.forEach((dist) => {
      const sortedCommodities = Object.keys(distMap[dist]).sort((a, b) => a.localeCompare(b));

      let distRefCount = 0;
      let distSumQty = 0;
      let distStartCount = 0;
      let distEndCount = 0;

      sortedCommodities.forEach((comm, commIdx) => {
        const stats = distMap[dist][comm];
        distRefCount += stats.refCount;
        distSumQty += stats.sumQty;
        distStartCount += stats.startPhotoCount;
        distEndCount += stats.endPhotoCount;

        rows.push({
          district: dist,
          displayDistrict: commIdx === 0 ? dist : '',
          commodity: comm,
          refCount: stats.refCount,
          sumQty: Number(stats.sumQty.toFixed(5)),
          startPhotoCount: stats.startPhotoCount,
          endPhotoCount: stats.endPhotoCount,
          isSubtotal: false,
          isGrandTotal: false
        });
      });

      rows.push({
        district: `${dist} Total`,
        displayDistrict: `${dist} Total`,
        commodity: '',
        refCount: distRefCount,
        sumQty: Number(distSumQty.toFixed(5)),
        startPhotoCount: distStartCount,
        endPhotoCount: distEndCount,
        isSubtotal: true,
        isGrandTotal: false
      });

      grandTotal.refCount += distRefCount;
      grandTotal.sumQty += distSumQty;
      grandTotal.startPhotoCount += distStartCount;
      grandTotal.endPhotoCount += distEndCount;
    });

    grandTotal.sumQty = Number(grandTotal.sumQty.toFixed(5));

    if (rows.length > 0) {
      rows.push({
        district: 'Grand Total',
        displayDistrict: 'Grand Total',
        commodity: '',
        refCount: grandTotal.refCount,
        sumQty: grandTotal.sumQty,
        startPhotoCount: grandTotal.startPhotoCount,
        endPhotoCount: grandTotal.endPhotoCount,
        isSubtotal: true,
        isGrandTotal: true
      });
    }

    return { rows, grandTotal };
  };

  const handleDeleteHistoryItem = (id) => {
    setAlertConfig({
      isOpen: true,
      title: 'Delete Report?',
      message: 'Are you sure you want to delete this saved report? This action cannot be undone.',
      type: 'error',
      isConfirm: true,
      onConfirm: () => {
        deleteHistoryReport(id).then(() => {
          loadHistory();
        });
      }
    });
  };

  const handleMenuClick = (reportType) => {
    setDistrictFilter(null);
    setTransporterFilter(null);
    setGodownFilter(null);
    setVehicleFilter(null);
    setWbIdFilter(null);
    setImeiStatusFilter(null);
    setLastMileEpodTab('pending');
    setLiftingTab('summary');
    setFmVehicleTab('summary');
    setFmVehicleStatusFilter('all');
    setFilterStatus('All');
    setDcMonthFilter(null);
    setDcDateFilter(null);
    setEpodStatusFilter(null);
    setTpDateFilter(null);
    setLrFilterMode('all');
    setLrNumberFilter(null);
    setTopNLimit(10);
    setLmVehicleMinDcs(1);
    setLrSummarySearch('');
    setRemarksFilter(null);
    setActiveReport(reportType);
    if (reportType === 'amul' || reportType.startsWith('amul-')) {
      if (!window.location.pathname.toLowerCase().includes('/amul')) {
        window.history.pushState(null, '', '/amul');
      }
    } else {
      if (window.location.pathname.toLowerCase().includes('/amul')) {
        window.history.pushState(null, '', '/');
      }
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (isMobile) setSidebarOpen(false);
  };

  const handleClearData = () => {
    if (activeReport === 'first-mile-vehicle-registered') {
      setFmVehicleMasterFile(null);
      setFmTransporterMasterFile(null);
      setFmRo4File(null);
      if (fmVehicleMasterRef.current) fmVehicleMasterRef.current.value = '';
      if (fmTransporterMasterRef.current) fmTransporterMasterRef.current.value = '';
      if (fmRo4Ref.current) fmRo4Ref.current.value = '';
      if (fmAllFilesRef.current) fmAllFilesRef.current.value = '';
    }
    setDistrictFilter(null);
    setTransporterFilter(null);
    setGodownFilter(null);
    setVehicleFilter(null);
    setWbIdFilter(null);
    setImeiStatusFilter(null);
    setLastMileEpodTab('pending');
    setLiftingTab('summary');
    setFmVehicleTab('summary');
    setFmVehicleStatusFilter('all');
    const clearKey = activeReport === 'epod-photo-analysis' ? epodPhotoDataKey : activeReport;
    setReportData(prev => ({ ...prev, [clearKey]: [] }));
    setDcMonthFilter(null);
    setDcDateFilter(null);
    setEpodStatusFilter(null);
    setTpDateFilter(null);
    setLrFilterMode('all');
    setLrNumberFilter(null);
    setTopNLimit(10);
    setLmVehicleMinDcs(1);
    setLrSummarySearch('');
    setRemarksFilter(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Extract unique filter options for Last Mile EPOD, Lifting Report, Multi-Trip, and Vehicle Assigned
  const { uniqueDcMonths, uniqueDcDates, uniqueEpodStatuses, uniqueTpDates, uniqueRemarks, uniqueWbIds, uniqueImeiStatuses, uniqueDistricts, uniqueTransporters, uniqueGodowns, uniqueVehicles, uniqueLrNumbers } = useMemo(() => {
    const cached = reportFilters[activeReport];
    const hasCachedOptions = activeReport !== 'last-mile-vehicle-assigned' && cached && (
      (cached.uniqueDcMonths && cached.uniqueDcMonths.length > 0) ||
      (cached.uniqueDistricts && cached.uniqueDistricts.length > 0) ||
      (cached.uniqueTpDates && cached.uniqueTpDates.length > 0) ||
      (cached.uniqueWbIds && cached.uniqueWbIds.length > 0) ||
      (cached.uniqueLrNumbers && cached.uniqueLrNumbers.length > 0) ||
      (cached.uniqueVehicles && cached.uniqueVehicles.length > 0)
    );
    if (hasCachedOptions) {
      return {
        uniqueDcMonths: cached.uniqueDcMonths || [],
        uniqueDcDates: cached.uniqueDcDates || [],
        uniqueEpodStatuses: cached.uniqueEpodStatuses || [],
        uniqueTpDates: cached.uniqueTpDates || [],
        uniqueRemarks: [],
        uniqueWbIds: cached.uniqueWbIds || [],
        uniqueImeiStatuses: cached.uniqueImeiStatuses || [],
        uniqueDistricts: cached.uniqueDistricts || [],
        uniqueTransporters: cached.uniqueTransporters || [],
        uniqueGodowns: cached.uniqueGodowns || [],
        uniqueVehicles: cached.uniqueVehicles || [],
        uniqueLrNumbers: cached.uniqueLrNumbers || []
      };
    }
    if (rawData.length === 0) {
        return { uniqueDcMonths: [], uniqueDcDates: [], uniqueEpodStatuses: [], uniqueTpDates: [], uniqueRemarks: [], uniqueWbIds: [], uniqueImeiStatuses: [], uniqueDistricts: [], uniqueTransporters: [], uniqueGodowns: [], uniqueVehicles: [], uniqueLrNumbers: [] };
    }
    const months = new Set();
    const dates = new Set();
    const epodStatuses = new Set();
    const tpDates = new Set();
    const remarks = new Set();
    const wbIds = new Set();
    const imeiStatuses = new Set();
    const districts = new Set();
    const transporters = new Set();
    const godowns = new Set();
    const vehicles = new Set();
    const lrNumbers = new Set();
    rawData.forEach(r => {
      if (r.dcMonth) months.add(r.dcMonth);
      if (r.createMonth) months.add(r.createMonth);
      if (r.dcCreationDate) dates.add(r.dcCreationDate);
      if (r.createDate) dates.add(r.createDate);
      if (r.epodStatusRaw) epodStatuses.add(r.epodStatusRaw);
      if (r.epodStatus) epodStatuses.add(r.epodStatus);
      if (r.tpDate && !r.isSubtotal) tpDates.add(r.tpDate);
      if (Array.isArray(r.ro4TpDates)) r.ro4TpDates.forEach(d => tpDates.add(d));
      if (r.remarks && r.isSubtotal) remarks.add(r.remarks);
      if (r.weighbridgeId && !r.isSubtotal) {
        const idStr = String(r.weighbridgeId).trim();
        if (idStr && idStr !== '0' && idStr.toLowerCase() !== 'null' && idStr.toLowerCase() !== 'undefined') {
          wbIds.add(idStr);
        } else if (activeReport === 'weighbridge-report') {
          wbIds.add('(Blank)');
        }
      } else if (activeReport === 'weighbridge-report' && !r.isSubtotal) {
        wbIds.add('(Blank)');
      }
      if (r.imeiStatus) imeiStatuses.add(r.imeiStatus);
      if (r.district) districts.add(r.district);
      const tName = r.transporterName || r.transporter;
      if (tName && !r.isSubtotal) transporters.add(String(tName).trim());
      const gName = r.gscsclGodown || r.godown;
      if (gName && !r.isSubtotal) godowns.add(String(gName).trim());
      const vehVal = r.vehicleNumberUser || r.vehicleNo;
      if (vehVal && !r.isSubtotal) vehicles.add(String(vehVal).trim());
      const lr = getRowLrValue(r);
      if (lr && isRowHasValidLr(r)) lrNumbers.add(lr);
    });
    return {
      uniqueDcMonths: Array.from(months).sort(),
      uniqueDcDates: Array.from(dates).sort(),
      uniqueEpodStatuses: Array.from(epodStatuses).sort(),
      uniqueTpDates: Array.from(tpDates).sort(),
      uniqueRemarks: Array.from(remarks).sort(),
      uniqueWbIds: Array.from(wbIds).sort(),
      uniqueImeiStatuses: Array.from(imeiStatuses).sort(),
      uniqueDistricts: Array.from(districts).sort(),
      uniqueTransporters: Array.from(transporters).sort(),
      uniqueGodowns: Array.from(godowns).sort(),
      uniqueVehicles: Array.from(vehicles).sort(),
      uniqueLrNumbers: Array.from(lrNumbers).sort()
    };
  }, [rawData, activeReport, reportFilters]);

  const filteredLastMileData = useMemo(() => {
    if (activeReport !== 'last-mile-epod' || rawData.length === 0) return [];
    const hasSearch = Boolean(globalSearchTerm);
    const hasDist = districtFilter && districtFilter.length > 0;
    const hasMonth = dcMonthFilter !== null;
    const hasDate = dcDateFilter !== null;
    const hasStatus = epodStatusFilter !== null;
    const hasLrMode = lrFilterMode && lrFilterMode !== 'all';
    const hasLrNums = lrNumberFilter !== null && lrNumberFilter.length > 0;

    if (!hasSearch && !hasDist && !hasMonth && !hasDate && !hasStatus && !hasLrMode && !hasLrNums) return rawData;

    const lowerSearch = hasSearch ? globalSearchTerm.toLowerCase() : '';
    const distSet = hasDist ? new Set(districtFilter) : null;
    const monthSet = hasMonth ? new Set(dcMonthFilter) : null;
    const dateSet = hasDate ? new Set(dcDateFilter) : null;
    const statusSet = hasStatus ? new Set(epodStatusFilter) : null;
    const lrSet = hasLrNums ? new Set(lrNumberFilter) : null;

    return rawData.filter(row => {
      if (hasLrMode) {
        const hasValid = isRowHasValidLr(row);
        if (lrFilterMode === 'with_lr' && !hasValid) return false;
        if (lrFilterMode === 'without_lr' && hasValid) return false;
      }
      if (lrSet) {
        const val = getRowLrValue(row);
        if (!lrSet.has(val)) return false;
      }
      if (distSet && !distSet.has(row.district)) return false;
      if (monthSet && !monthSet.has(row.dcMonth)) return false;
      if (dateSet && !dateSet.has(row.dcCreationDate)) return false;
      if (statusSet && !statusSet.has(row.epodStatusRaw)) return false;
      if (hasSearch) {
        const matches = (row.district && String(row.district).toLowerCase().includes(lowerSearch)) ||
                        (row.godown && String(row.godown).toLowerCase().includes(lowerSearch)) ||
                        (row.lrNo && String(row.lrNo).toLowerCase().includes(lowerSearch)) ||
                        (row.transporter && String(row.transporter).toLowerCase().includes(lowerSearch)) ||
                        (row.refNo && String(row.refNo).toLowerCase().includes(lowerSearch));
        if (!matches) return false;
      }
      return true;
    });
  }, [rawData, activeReport, globalSearchTerm, districtFilter, dcMonthFilter, dcDateFilter, epodStatusFilter, lrFilterMode, lrNumberFilter]);

  const _legacyFilteredLastMile = useMemo(() => {
    if (activeReport !== 'last-mile-epod' || rawData.length === 0) return [];
    let filtered = rawData;
    if (globalSearchTerm) {
      const lowerSearch = globalSearchTerm.toLowerCase();
      filtered = filtered.filter(row => 
        Object.values(row).some(val => 
          String(val).toLowerCase().includes(lowerSearch)
        )
      );
    }
    if (districtFilter && districtFilter.length > 0) {
      filtered = filtered.filter(row => districtFilter.includes(row.district));
    }
    if (dcMonthFilter !== null) {
      filtered = filtered.filter(row => dcMonthFilter.includes(row.dcMonth));
    }
    if (dcDateFilter !== null) {
      filtered = filtered.filter(row => dcDateFilter.includes(row.dcCreationDate));
    }
    if (epodStatusFilter !== null) {
      filtered = filtered.filter(row => epodStatusFilter.includes(row.epodStatusRaw));
    }
    return filtered;
  }, [rawData, activeReport, globalSearchTerm, districtFilter, dcMonthFilter, dcDateFilter, epodStatusFilter, lrFilterMode, lrNumberFilter]);

  const filteredLiftingData = useMemo(() => {
    if (activeReport !== 'lifting-report' || rawData.length === 0) return [];
    const hasDist = districtFilter && districtFilter.length > 0;
    const hasDate = tpDateFilter !== null;
    if (!hasDist && !hasDate) return rawData;
    const distSet = hasDist ? new Set(districtFilter) : null;
    const dateSet = hasDate ? new Set(tpDateFilter) : null;
    return rawData.filter(row => {
      if (distSet && !distSet.has(row.district)) return false;
      if (dateSet && !dateSet.has(row.tpDate)) return false;
      return true;
    });
  }, [rawData, activeReport, districtFilter, tpDateFilter]);

  const _legacyFilteredLifting = useMemo(() => {
    if (activeReport !== 'lifting-report' || rawData.length === 0) return [];
    let filtered = rawData;
    if (districtFilter && districtFilter.length > 0) {
      filtered = filtered.filter(row => districtFilter.includes(row.district));
    }
    if (tpDateFilter !== null) {
      filtered = filtered.filter(row => tpDateFilter.includes(row.tpDate));
    }
    return filtered;
  }, [rawData, activeReport, districtFilter, tpDateFilter]);

  // Filter and Group data dynamically
  const displayData = useMemo(() => {
    if (rawData.length === 0) return [];
    if (activeReport === 'last-mile-epod' && (lastMileEpodTab === 'trips-summary' || lastMileEpodTab === 'dc-summary')) {
       return [];
    }
    if (activeReport === 'lifting-report' && liftingTab === 'commodity') {
       return [];
    }
    
    let filtered = rawData;
    
    if (globalSearchTerm) {
      const lowerSearch = globalSearchTerm.toLowerCase();
      filtered = filtered.filter(row => 
         Object.values(row).some(val => 
            String(val).toLowerCase().includes(lowerSearch)
         )
      );
    }
    
    if (districtFilter && districtFilter.length > 0) {
       filtered = filtered.filter(row => districtFilter.includes(row.district));
    }
    
    if (activeReport === 'weighbridge-report') {
       if (tpDateFilter !== null) {
          filtered = filtered.filter(row => tpDateFilter.includes(row.tpDate));
       }
       if (wbIdFilter !== null) {
          filtered = filtered.filter(row => {
             const id = (row.weighbridgeId && row.weighbridgeId !== '0') ? row.weighbridgeId : '(Blank)';
             return wbIdFilter.includes(id) || wbIdFilter.includes(row.weighbridgeId);
          });
       }
       
       const pivot = {};
       filtered.forEach(row => {
          const dist = row.district || 'Unknown';
          const godown = row.destGodown || 'Unknown';
          const vendor = row.weighbridgeVendor || 'Unknown';
          
          if (!pivot[dist]) pivot[dist] = {};
          if (!pivot[dist][godown]) pivot[dist][godown] = {};
          if (!pivot[dist][godown][vendor]) {
             pivot[dist][godown][vendor] = { epodStatus: 0, weighbridgeUsed: 0, _rawTrips: 0 };
          }
          
          pivot[dist][godown][vendor].epodStatus += (row.epodStatus || 0);
          pivot[dist][godown][vendor].weighbridgeUsed += (row.weighbridgeUsed || 0);
          pivot[dist][godown][vendor]._rawTrips += 1;
       });

       const rows = [];
       let grandTotalEpod = 0;
       let grandTotalUsed = 0;
       
       Object.keys(pivot).sort().forEach(dist => {
          let distTotalEpod = 0;
          let distTotalUsed = 0;
          
          Object.keys(pivot[dist]).sort().forEach(godown => {
             Object.keys(pivot[dist][godown]).sort().forEach(vendor => {
                const stats = pivot[dist][godown][vendor];
                distTotalEpod += stats.epodStatus;
                distTotalUsed += stats.weighbridgeUsed;
                grandTotalEpod += stats.epodStatus;
                grandTotalUsed += stats.weighbridgeUsed;
                
                rows.push({
                   district: dist,
                   destGodown: godown,
                   weighbridgeVendor: vendor,
                   epodStatus: stats.epodStatus,
                   weighbridgeUsed: stats.weighbridgeUsed,
                   _rawTrips: stats._rawTrips,
                   isSubtotal: false
                });
             });
          });
          
          rows.push({
             district: dist + ' Total',
             destGodown: '',
             weighbridgeVendor: '',
             epodStatus: distTotalEpod,
             weighbridgeUsed: distTotalUsed,
             isSubtotal: true,
             isGrandTotal: false
          });
       });
       
       if (rows.length > 0) {
          rows.push({
             district: 'Grand Total',
             destGodown: '',
             weighbridgeVendor: '',
             epodStatus: grandTotalEpod,
             weighbridgeUsed: grandTotalUsed,
             isSubtotal: true,
             isGrandTotal: true
          });
       }
       return rows;
    }

    if (activeReport === 'multi-trip-analysis') {
       if (remarksFilter && remarksFilter.length > 0) {
           const validKeys = new Set();
           rawData.forEach(row => {
               if (row.isSubtotal && remarksFilter.includes(row.remarks)) {
                   validKeys.add(row.sortKey);
               }
           });
           filtered = rawData.filter(row => validKeys.has(row.sortKey));
       }
       return filtered;
    }

    if (activeReport === 'first-mile-vehicle-registered') {
       if (vehicleFilter !== null) {
          const vehSet = new Set(vehicleFilter);
          filtered = filtered.filter(row => vehSet.has(row.vehicleNo));
       }
       return filtered;
    }

    if (activeReport === 'eta-route' || activeReport === 'penalty-epod' || activeReport === 'epod-photo-analysis' || activeReport === 'image-gallery' || activeReport === 'login-activity' || activeReport === 'lm-alerts' || activeReport === 'last-mile-insight' || activeReport === 'lifting-against-allotment') {
       return filtered;
    }

    if (activeReport === 'last-mile-epod') {
       if (lrFilterMode && lrFilterMode !== 'all') {
          filtered = filtered.filter(row => {
             const hasValid = isRowHasValidLr(row);
             return lrFilterMode === 'with_lr' ? hasValid : !hasValid;
          });
       }
       if (lrNumberFilter !== null && lrNumberFilter.length > 0) {
          const lrSet = new Set(lrNumberFilter);
          filtered = filtered.filter(row => lrSet.has(getRowLrValue(row)));
       }
       if (dcMonthFilter !== null) {
          filtered = filtered.filter(row => dcMonthFilter.includes(row.dcMonth));
       }
       if (dcDateFilter !== null) {
          filtered = filtered.filter(row => dcDateFilter.includes(row.dcCreationDate));
       }
       if (epodStatusFilter !== null) {
          filtered = filtered.filter(row => epodStatusFilter.includes(row.epodStatusRaw));
       }
    } else if (activeReport === 'last-mile-imei') {
       if (imeiStatusFilter !== null) {
          filtered = filtered.filter(row => imeiStatusFilter.includes(row.imeiStatus));
       }
       if (epodStatusFilter !== null) {
          filtered = filtered.filter(row => epodStatusFilter.includes(row.epodStatusRaw));
       }
       if (dcDateFilter !== null) {
          filtered = filtered.filter(row => dcDateFilter.includes(row.dcCreationDate));
       }
    } else if (activeReport === 'last-mile-vehicle-assigned') {
       if (lrFilterMode && lrFilterMode !== 'all') {
          filtered = filtered.filter(row => {
             const hasValid = isRowHasValidLr(row);
             return lrFilterMode === 'with_lr' ? hasValid : !hasValid;
          });
       }
       if (lrNumberFilter !== null && lrNumberFilter.length > 0) {
          const lrSet = new Set(lrNumberFilter);
          filtered = filtered.filter(row => lrSet.has(getRowLrValue(row)));
       }
       if (transporterFilter !== null && transporterFilter.length > 0) {
          const transSet = new Set(transporterFilter);
          filtered = filtered.filter(row => transSet.has(String(row.transporterName || '').trim()));
       }
       if (godownFilter !== null && godownFilter.length > 0) {
          const godownSet = new Set(godownFilter);
          filtered = filtered.filter(row => godownSet.has(String(row.gscsclGodown || '').trim()));
       }
       if (vehicleFilter !== null && vehicleFilter.length > 0) {
          const vehSet = new Set(vehicleFilter);
          filtered = filtered.filter(row => vehSet.has(String(row.vehicleNumberUser || '').trim()));
       }
       if (dcDateFilter !== null) {
          filtered = filtered.filter(row => dcDateFilter.includes(row.dcCreationDate));
       }
       if (epodStatusFilter !== null) {
          filtered = filtered.filter(row => epodStatusFilter.includes(row.epodStatus));
       }
    } else if (activeReport === 'lifting-report' || activeReport === 'vehicle-assigned' || activeReport === 'first-mile-epod' || activeReport === 'ro-allocation-dsm') {
        if (tpDateFilter !== null) {
          filtered = filtered.filter(row => tpDateFilter.includes(row.tpDate));
       }
       if (activeReport === 'first-mile-epod' && firstMileTab === 'pending-list') {
          filtered = filtered.filter(row => row.status === 'Pending');
       }
       if (activeReport === 'ro-allocation-dsm') {
          if (dcMonthFilter !== null) filtered = filtered.filter(row => dcMonthFilter.includes(row.createMonth));
          if (dcDateFilter !== null) filtered = filtered.filter(row => dcDateFilter.includes(row.createDate));
       }
    } else if (activeReport === 'first-mile-vehicle-registered') {
       if (tpDateFilter !== null) {
          filtered = filtered.filter(row => Array.isArray(row.ro4TpDates) && row.ro4TpDates.some(d => tpDateFilter.includes(d)));
       }
    } else {
       if (tpDateFilter !== null) {
          filtered = filtered.filter(row => tpDateFilter.includes(row.tpDate));
       }
       if (dcMonthFilter !== null) {
          filtered = filtered.filter(row => dcMonthFilter.includes(row.createMonth));
       }
       if (dcDateFilter !== null) {
          filtered = filtered.filter(row => dcDateFilter.includes(row.createDate));
       }
       if (filterStatus === 'Start Trip Pending') {
         filtered = filtered.filter(row => row.isStartPending);
       } else if (filterStatus === 'End Trip Pending') {
         filtered = filtered.filter(row => row.isEndPending);
       } else if (filterStatus === 'EPOD Pending') {
         filtered = filtered.filter(row => row.epodStatus === 'Pending EPOD' || (row.epodStatus === undefined && row.isEndPending));
       } else if (filterStatus === 'Completed') {
         filtered = filtered.filter(row => row.epodStatus === 'EPOD Completed' || (row.epodStatus === undefined && row.status === 'Completed'));
       }
    }

    const groupedData = [];
    const distGroups = {};

    if (activeReport === 'lifting-report') {
       const GUJARAT_DISTRICTS = [
          'Ahmedabad', 'GirSomnath', 'Junagadh', 'VavTharad', 'Dang', 'Botad',
          'Chottaudepur', 'Surendranagar', 'Rajkot', 'Anand', 'Jamnagar', 
          'Gandhinagar', 'Porbandar', 'AhmedabadCity', 'Navasari', 'Tapi',
          'Morbi', 'Kutch', 'Bhavanagar', 'Arvalli', 'DevbhumiDwarka',
          'Mahisagar', 'Panchmahal', 'Sabarkantha', 'Narmada', 'Baroda',
          'Bharuch', 'Valsad', 'Amreli', 'Kheda', 'Patan', 'Banaskantha',
          'Mehsana', 'Surat', 'Dahod'
       ];
       GUJARAT_DISTRICTS.forEach(d => distGroups[d] = []);
       rawData.forEach(r => { if (r.district && !distGroups[r.district]) distGroups[r.district] = []; });
    }

    filtered.forEach(item => {
      if (!distGroups[item.district]) distGroups[item.district] = [];
      distGroups[item.district].push(item);
    });

    let grandTotalTrips = 0;
    
    let gtTrips = 0, gtChallan = 0, gtComplete = 0, gtTotalTps = 0;
    let gtTotalTrips = 0, gtMatched = 0, gtMismatched = 0, gtMissing = 0;
    
    const liftingNumerics = ['vehicleAssigned', 'dosTpCreated', 'manualTpCreated', 'tpsGenerated', 'liftedQty', 'tripsTracked', 'untracked', 'epodDriver', 'pendingEpodDriver', 'percentEpodDriver', 'epodManager', 'pendingEpodManager', 'percentEpodManager'];
    const baseNumericColumns = ['trips', 'deliveryChallan', 'epodComplete', 'epodPending', 'epodPendingPercent', 'totalTrips', 'totalTps', 'matched', 'mismatched', 'missing', 'quantity', 'No. of Bags/ Tin/Carton/Pouch', 'Bag/Tin/Carton/Pouch weight (in Kg)', 'distance', ...liftingNumerics];
    
    // Auto-detect numeric custom columns
    visibleColumns.forEach(col => {
        if (col.isCustom && !baseNumericColumns.includes(col.id)) {
            let numCount = 0;
            let totalCount = 0;
            for(let i=0; i<Math.min(rawData.length, 100); i++) {
                const val = rawData[i][col.id];
                if (val !== undefined && val !== '') {
                    totalCount++;
                    if (!isNaN(Number(val))) numCount++;
                }
            }
            if (totalCount > 0 && (numCount / totalCount) > 0.8) {
                baseNumericColumns.push(col.id);
            }
        }
    });

    Object.keys(distGroups).sort().forEach(dist => {
      const distRows = distGroups[dist];
      
      // Pivot Table Style Grouping
      const pivotGroups = {};
      const numericColumns = [...baseNumericColumns];
      const pivotKeys = visibleColumns.filter(c => !numericColumns.includes(c.id)).map(c => c.id);
      
      const distTotals = { trips: 0, deliveryChallan: 0, epodComplete: 0, epodPending: 0, totalTrips: 0, totalTps: 0, matched: 0, mismatched: 0, missing: 0, targetQty: 0, finalQty: 0 };
      let distSeenRefNo = new Set();
      
      if (activeReport === 'lifting-report' && distRows.length === 0) {
         const dummyRow = { district: dist };
         const getVal = (key) => dummyRow[key] || '';
         const groupKey = pivotKeys.map(key => getVal(key)).join('|||');
         
         pivotGroups[groupKey] = {
             district: dist,
             vehicleSet: new Set()
         };
         numericColumns.forEach(metric => pivotGroups[groupKey][metric] = 0);
      }
      let sortedDistRows = distRows;
      if (activeReport === 'last-mile-commodity') {
          sortedDistRows = [...distRows].sort((a, b) => {
              const lrA = String(a.lrNo || '');
              const lrB = String(b.lrNo || '');
              if (lrA !== lrB) return lrA.localeCompare(lrB);
              const refA = String(a.refNo || '');
              const refB = String(b.refNo || '');
              return refA.localeCompare(refB);
          });
      } else if (activeReport === 'ro-allocation-dsm') {
          sortedDistRows = [...distRows].sort((a, b) => {
              if (a.district !== b.district) return String(a.district || '').localeCompare(String(b.district || ''));
              if (a.roId !== b.roId) return String(a.roId || '').localeCompare(String(b.roId || ''));
              if (a.roNumber !== b.roNumber) return String(a.roNumber || '').localeCompare(String(b.roNumber || ''));
              return String(a.refNo || '').localeCompare(String(b.refNo || ''));
          });
      }

      sortedDistRows.forEach((row, idx) => {
        const getVal = (key) => key === 'refNo' ? (row._ref || row.refNo || '') : (row[key] || '');
        let groupKey = pivotKeys.map(key => getVal(key)).join('|||');
        if (activeReport === 'last-mile-commodity' || activeReport === 'ro-allocation-dsm') {
            groupKey += '|||' + idx;
        }
        
        if (!pivotGroups[groupKey]) {
          pivotGroups[groupKey] = {
             ...row,
             refNo: getVal('refNo'),
             vehicleSet: new Set(),
             _rawTrips: 0
          };
          numericColumns.forEach(metric => {
            pivotGroups[groupKey][metric] = 0;
          });
        }
        
        numericColumns.forEach(metric => {
          if (row[metric] !== undefined && !metric.toLowerCase().includes('percent')) {
             const val = Number(row[metric]) || 0;
             pivotGroups[groupKey][metric] += val;
          }
        });
        
        // Fallback for trips if not present but needed for legacy reports
        if (row.trips === undefined && row.deliveryChallan === undefined && activeReport !== 'last-mile-epod') {
           pivotGroups[groupKey].trips += 1;
        }

        if (activeReport === 'lifting-report' && row.vehicleAssignedRaw) {
           pivotGroups[groupKey].vehicleSet.add(row.vehicleAssignedRaw);
        }
        
        pivotGroups[groupKey]._rawTrips = (pivotGroups[groupKey]._rawTrips || 0) + 1;
      });

      // Explicitly apply user formulas for Pivot Groups
      Object.keys(pivotGroups).forEach(groupKey => {
        const group = pivotGroups[groupKey];
        if (activeReport === 'first-mile-epod' && firstMileTab === 'grouped') {
            group.epodPending = group.totalTps - group.epodComplete;
            if (group.totalTps > 0) {
               group.epodPendingPercent = ((group.epodPending / group.totalTps) * 100).toFixed(0) + '%';
            } else {
               group.epodPendingPercent = '0%';
            }
        } else {
            group.epodPending = group.deliveryChallan - group.epodComplete;
            if (group.deliveryChallan > 0) {
               group.epodPendingPercent = ((group.epodPending / group.deliveryChallan) * 100).toFixed(0) + '%';
            } else {
               group.epodPendingPercent = '0%';
            }
        }
        
        if (activeReport === 'lifting-report') {
           const tps = group.tpsGenerated || 0;
           group.pendingEpodDriver = Math.max(0, tps - group.epodDriver);
           group.percentEpodDriver = tps > 0 ? ((group.epodDriver / tps) * 100).toFixed(0) + '%' : '0%';
           
           group.pendingEpodManager = Math.max(0, tps - group.epodManager);
            group.percentEpodManager = tps > 0 ? ((group.epodManager / tps) * 100).toFixed(0) + '%' : '0%';
        }

    if (activeReport === 'lifting-report') {
            group.vehicleAssigned = group.vehicleSet.size;
         }

         distTotals.trips += group.trips || 0;
         distTotals.deliveryChallan += group.deliveryChallan || 0;
         distTotals.epodComplete += group.epodComplete || 0;
         distTotals.epodPending += group.epodPending || 0;
         distTotals.totalTrips += group.totalTrips || 0;
         distTotals.totalTps += group.totalTps || 0;
         distTotals.matched += group.matched || 0;
         distTotals.mismatched += group.mismatched || 0;
         distTotals.missing += group.missing || 0;
         
         if (activeReport === 'ro-allocation-dsm') {
             if (group.refNo && !distSeenRefNo.has(group.refNo)) {
                 distTotals.targetQty += (Number(group.targetQty) || 0);
                 distSeenRefNo.add(group.refNo);
             }
             distTotals.finalQty += (Number(group.finalQty) || 0);
         }
         
        groupedData.push(group);
      });

      if ((distTotals.trips > 0 || distTotals.deliveryChallan > 0 || distTotals.totalTps > 0 || activeReport === 'lifting-report') && activeReport !== 'lifting-report') {
        let percent = '';
        if (activeReport === 'last-mile-epod' && distTotals.deliveryChallan > 0) {
           percent = ((distTotals.epodPending / distTotals.deliveryChallan) * 100).toFixed(0) + '%';
        } else if (activeReport === 'first-mile-epod' && firstMileTab === 'grouped' && distTotals.totalTps > 0) {
           percent = ((distTotals.epodPending / distTotals.totalTps) * 100).toFixed(0) + '%';
        }
        groupedData.push({
          isSubtotal: true,
          district: `${dist} Total`,
          sourceLoc: '',
          destLoc: '',
          godown: '',
          transporter: '',
          tpDate: '',
          createdAt: '',
          startDate: '',
          endDate: '',
          pendingDays: '',
          status: '',
          refNo: '',
          trips: distTotals.trips,
          deliveryChallan: distTotals.deliveryChallan,
          epodComplete: distTotals.epodComplete,
          epodPending: distTotals.epodPending,
          epodPendingPercent: percent,
          totalTrips: distTotals.totalTrips,
          totalTps: distTotals.totalTps,
          matched: distTotals.matched,
          mismatched: distTotals.mismatched,
          missing: distTotals.missing,
          targetQty: distTotals.targetQty,
          finalQty: distTotals.finalQty
        });
      }
    });

    // Sort and add Sr. No for lifting-report
    if (activeReport === 'lifting-report') {
       groupedData.sort((a, b) => (a.liftedQty || 0) - (b.liftedQty || 0));
       let sr = 1;
       groupedData.forEach(r => {
          if (!r.isSubtotal) r.srNo = sr++;
       });
    }

    // Grand totals logic
    let gtLifting = {};

    if (activeReport === 'lifting-report') {
       liftingNumerics.forEach(m => gtLifting[m] = 0);
       groupedData.forEach(r => {
          if (!r.isSubtotal) {
             liftingNumerics.forEach(m => {
                if (!m.toLowerCase().includes('percent')) {
                   gtLifting[m] += (r[m] || 0);
                }
             });
          }
       });
    } else {
       groupedData.filter(r => r.isSubtotal && !r.isGrandTotal).forEach(r => {
          gtTrips += (r.trips || 0);
          gtChallan += (r.deliveryChallan || 0);
          gtComplete += (r.epodComplete || 0);
          gtTotalTrips += (r.totalTrips || 0);
          gtTotalTps += (r.totalTps || 0);
          gtMatched += (r.matched || 0);
          gtMismatched += (r.mismatched || 0);
          gtMissing += (r.missing || 0);
       });
    }

    
      // RO Allocation Subtotals by Reference Number
      if (activeReport === 'ro-allocation-dsm' && roTab === 'grouped') {
         let currentRefNo = null;
         let refTargetTotal = 0;
         let refFinalTotal = 0;

         const finalGrouped = [];
         
         groupedData.forEach((row, i) => {
             if (currentRefNo !== null && row.refNo !== currentRefNo) {
                 finalGrouped.push({
                     isSubtotal: true,
                     district: `${currentRefNo} Total`,
                     roId: '',
                     roNumber: '',
                     refNo: '',
                     targetQty: refTargetTotal,
                     finalQty: refFinalTotal
                 });
                 refTargetTotal = 0;
                 refFinalTotal = 0;
             }
             
             finalGrouped.push(row);
             
             // Target Qty is unique per Reference Number, so if it's a new Ref No, we add it.
             if (row.refNo !== currentRefNo) {
                 refTargetTotal += (Number(row.targetQty) || 0);
             }
             
             currentRefNo = row.refNo;
             refFinalTotal += (Number(row.finalQty) || 0);
             
             if (i === groupedData.length - 1) {
                 finalGrouped.push({
                     isSubtotal: true,
                     district: `${currentRefNo} Total`,
                     roId: '',
                     roNumber: '',
                     refNo: '',
                     targetQty: refTargetTotal,
                     finalQty: refFinalTotal
                 });
             }
         });
         
         groupedData.length = 0;
         finalGrouped.forEach(r => groupedData.push(r));
      }

      if (activeReport === 'ro-allocation-dsm') {
         let gtTarget = 0;
         let gtFinal = 0;
         let gtSeenRefNo = new Set();
         groupedData.filter(r => !r.isSubtotal).forEach(r => {
             if (r.refNo && !gtSeenRefNo.has(r.refNo)) {
                 gtTarget += (Number(r.targetQty) || 0);
                 gtSeenRefNo.add(r.refNo);
             }
             gtFinal += (Number(r.finalQty) || 0);
         });
         groupedData.push({
             isSubtotal: true,
             isGrandTotal: true,
             district: 'GRAND TOTAL',
             roId: 'GRAND TOTAL',
             targetQty: gtTarget,
             finalQty: gtFinal
         });
      } else
if (gtTrips > 0 || gtChallan > 0 || gtTotalTps > 0 || activeReport === 'lifting-report') {
      let gtPending = gtChallan - gtComplete;
      let gtPercent = '';
      if (activeReport === 'last-mile-epod' && gtChallan > 0) {
         gtPercent = ((gtPending / gtChallan) * 100).toFixed(0) + '%';
      } else if (activeReport === 'first-mile-epod' && firstMileTab === 'grouped') {
         gtPending = gtTotalTps - gtComplete;
         if (gtTotalTps > 0) gtPercent = ((gtPending / gtTotalTps) * 100).toFixed(0) + '%';
         else gtPercent = '0%';
      }
      
      let grandTotalRow = {
        isSubtotal: true,
        isGrandTotal: true,
        district: 'GRAND TOTAL',
        sourceLoc: '',
        destLoc: '',
        godown: '',
        transporter: '',
        tpDate: '',
        createdAt: '',
        startDate: '',
        endDate: '',
        pendingDays: '',
        status: '',
        refNo: '',
        trips: gtTrips,
        deliveryChallan: gtChallan,
        epodComplete: gtComplete,
        epodPending: gtPending,
        epodPendingPercent: gtPercent,
        totalTrips: gtTotalTrips,
        totalTps: gtTotalTps,
        matched: gtMatched,
        mismatched: gtMismatched,
        missing: gtMissing
      };

    if (activeReport === 'lifting-report') {
         const tps = gtLifting.tpsGenerated || 0;
         gtLifting.pendingEpodDriver = Math.max(0, tps - gtLifting.epodDriver);
         gtLifting.percentEpodDriver = tps > 0 ? ((gtLifting.epodDriver / tps) * 100).toFixed(0) + '%' : '0%';
         
         gtLifting.pendingEpodManager = Math.max(0, tps - gtLifting.epodManager);
         gtLifting.percentEpodManager = tps > 0 ? ((gtLifting.epodManager / tps) * 100).toFixed(0) + '%' : '0%';
         
         // Format liftedQty to fixed 4
         gtLifting.liftedQty = Number(gtLifting.liftedQty.toFixed(4));
         
         Object.assign(grandTotalRow, gtLifting);
      }
      
      groupedData.push(grandTotalRow);
    }
    return groupedData;
  }, [rawData, filterStatus, activeReport, dcMonthFilter, dcDateFilter, epodStatusFilter, visibleColumns, globalSearchTerm, tpDateFilter, wbIdFilter, remarksFilter, imeiStatusFilter, districtFilter, transporterFilter, godownFilter, vehicleFilter, firstMileTab, roTab, lastMileEpodTab, liftingTab, lrFilterMode, lrNumberFilter]);

  const lmVehicleSummaryStats = useMemo(() => {
    if (activeReport !== 'last-mile-vehicle-assigned' || displayData.length === 0) {
      return { allLRs: [], filteredLRs: [], visibleLRs: [], totalDcs: 0, totalMt: 0, totalKg: 0, uniqueVehicles: 0, multiDcLrs: 0 };
    }
    const validRows = displayData.filter(r => !r.isSubtotal);
    const summaryMap = {};
    const vehSet = new Set();
    let totalMt = 0;
    let totalKg = 0;

    validRows.forEach(row => {
      if (row.vehicleNumberUser) vehSet.add(String(row.vehicleNumberUser).trim());
      totalMt += (Number(row.qtyMt) || 0);
      totalKg += (Number(row.qtyKg) || 0);

      const lr = String(row.lrNumber || '').trim();
      if (!lr) return;
      if (!summaryMap[lr]) {
        summaryMap[lr] = {
          lrNumber: lr,
          district: row.district || '',
          transporter: row.transporterName || '',
          vehicle: row.vehicleNumberUser || '',
          godownsSet: new Set(),
          dcDatesSet: new Set(),
          epodCompleted: 0,
          epodPending: 0,
          totalDCs: 0,
          totalKg: 0,
          totalMt: 0
        };
      }
      const entry = summaryMap[lr];
      entry.totalDCs += 1;
      entry.totalKg += (Number(row.qtyKg) || 0);
      entry.totalMt += (Number(row.qtyMt) || 0);
      if (row.gscsclGodown) entry.godownsSet.add(String(row.gscsclGodown).trim());
      if (row.dcCreationDate) entry.dcDatesSet.add(String(row.dcCreationDate).trim());
      const stLower = String(row.epodStatus || '').toLowerCase();
      if (stLower.includes('deliver') || stLower.includes('complete')) entry.epodCompleted += 1;
      else entry.epodPending += 1;
    });

    const allLRs = Object.values(summaryMap)
      .map(entry => ({
        ...entry,
        godownsLabel: Array.from(entry.godownsSet).join(', ') || '—',
        dcDatesLabel: Array.from(entry.dcDatesSet).join(', ') || '—'
      }))
      .sort((a, b) => (b.totalDCs - a.totalDCs) || (b.totalMt - a.totalMt));

    const minDcsNum = Number(lmVehicleMinDcs) || 1;
    const q = lrSummarySearch.trim().toLowerCase();
    const filteredLRs = allLRs.filter(lr => {
      if (lr.totalDCs < minDcsNum) return false;
      if (!q) return true;
      return (
        lr.lrNumber.toLowerCase().includes(q) ||
        lr.district.toLowerCase().includes(q) ||
        lr.transporter.toLowerCase().includes(q) ||
        lr.vehicle.toLowerCase().includes(q) ||
        lr.godownsLabel.toLowerCase().includes(q)
      );
    });

    const visibleLRs = topNLimit === 'all' ? filteredLRs : filteredLRs.slice(0, Number(topNLimit) || 10);
    return {
      allLRs,
      filteredLRs,
      visibleLRs,
      totalDcs: validRows.length,
      totalMt,
      totalKg,
      uniqueVehicles: vehSet.size,
      multiDcLrs: allLRs.filter(x => x.totalDCs > 1).length
    };
  }, [activeReport, displayData, lmVehicleMinDcs, lrSummarySearch, topNLimit]);

  const buildLmVehicleSummaryExcelSheet = (summaryList) => {
    const summarySheetRows = summaryList.map((lr, idx) => ({
      'Sr. No.': idx + 1,
      'LR Number': lr.lrNumber,
      'District': lr.district,
      'Transporter': lr.transporter,
      'Vehicle Number': lr.vehicle,
      'GSCSCL Godown(s)': lr.godownsLabel,
      'DC Date(s)': lr.dcDatesLabel,
      'Assigned DCs': lr.totalDCs,
      'EPOD Delivered': lr.epodCompleted,
      'EPOD Pending': lr.epodPending,
      'Total Qty (KG)': Number(lr.totalKg.toFixed(2)),
      'Total Qty (MT)': Number(lr.totalMt.toFixed(3))
    }));
    if (summaryList.length > 0) {
      summarySheetRows.push({
        'Sr. No.': '',
        'LR Number': 'GRAND TOTAL',
        'District': '',
        'Transporter': '',
        'Vehicle Number': '',
        'GSCSCL Godown(s)': '',
        'DC Date(s)': `${summaryList.length} LRs`,
        'Assigned DCs': summaryList.reduce((s, r) => s + r.totalDCs, 0),
        'EPOD Delivered': summaryList.reduce((s, r) => s + r.epodCompleted, 0),
        'EPOD Pending': summaryList.reduce((s, r) => s + r.epodPending, 0),
        'Total Qty (KG)': Number(summaryList.reduce((s, r) => s + r.totalKg, 0).toFixed(2)),
        'Total Qty (MT)': Number(summaryList.reduce((s, r) => s + r.totalMt, 0).toFixed(3))
      });
    }
    const ws = XLSX.utils.json_to_sheet(summarySheetRows);
    ws['!cols'] = [
      { wch: 8 }, { wch: 28 }, { wch: 18 }, { wch: 28 }, { wch: 16 },
      { wch: 28 }, { wch: 16 }, { wch: 14 }, { wch: 15 }, { wch: 14 }, { wch: 15 }, { wch: 15 }
    ];
    if (ws['!ref']) ws['!autofilter'] = { ref: ws['!ref'] };
    return ws;
  };

  const getLmVehicleActiveFilterText = () => {
    const chips = [];
    if (districtFilter?.length) chips.push(`District: ${districtFilter.join(', ')}`);
    if (transporterFilter?.length) chips.push(`Transporter: ${transporterFilter.join(', ')}`);
    if (godownFilter?.length) chips.push(`Godown: ${godownFilter.join(', ')}`);
    if (vehicleFilter?.length) chips.push(`Vehicle: ${vehicleFilter.join(', ')}`);
    if (dcDateFilter?.length) chips.push(`DC Date: ${dcDateFilter.join(', ')}`);
    if (epodStatusFilter?.length) chips.push(`EPOD Status: ${epodStatusFilter.join(', ')}`);
    if (lrFilterMode && lrFilterMode !== 'all') chips.push(`LR Mode: ${lrFilterMode === 'with_lr' ? 'With LR' : 'Without LR'}`);
    if (lrNumberFilter?.length) chips.push(`LRs: ${lrNumberFilter.length} selected`);
    if (Number(lmVehicleMinDcs) > 1) chips.push(`Min DCs: ${lmVehicleMinDcs}+`);
    if (lrSummarySearch.trim()) chips.push(`LR Search: "${lrSummarySearch.trim()}"`);
    if (globalSearchTerm.trim()) chips.push(`Search: "${globalSearchTerm.trim()}"`);
    return chips.join('  •  ');
  };

  const drawLmVehicleSummaryPdfTable = (doc, summaryList, startY, isLandscape, drawPageDecor) => {
    const body = summaryList.map((lr, idx) => [
      idx + 1,
      lr.lrNumber,
      lr.district,
      lr.transporter,
      lr.vehicle,
      lr.godownsLabel,
      lr.totalDCs,
      lr.totalMt.toFixed(3)
    ]);
    if (body.length > 0) {
      body.push([
        { content: 'GRAND TOTAL', colSpan: 6, styles: { halign: 'center', fontStyle: 'bold', fillColor: [252, 213, 180], textColor: [0, 0, 0] } },
        { content: String(summaryList.reduce((s, r) => s + r.totalDCs, 0)), styles: { halign: 'center', fontStyle: 'bold', fillColor: [252, 213, 180], textColor: [0, 0, 0] } },
        { content: summaryList.reduce((s, r) => s + r.totalMt, 0).toFixed(3), styles: { halign: 'center', fontStyle: 'bold', fillColor: [252, 213, 180], textColor: [0, 0, 0] } }
      ]);
    }
    autoTable(doc, {
      head: [['Sr.', 'LR Number', 'District', 'Transporter', 'Vehicle', 'Godown(s)', 'Assigned DCs', 'Total Qty (MT)']],
      body,
      startY,
      theme: 'grid',
      styles: { fontSize: isLandscape ? 7.5 : 6.5, cellPadding: 1.5, textColor: [15, 23, 42], lineColor: [0, 0, 0], lineWidth: 0.1, overflow: 'linebreak' },
      headStyles: { fillColor: [180, 198, 231], textColor: [15, 23, 42], fontStyle: 'bold', halign: 'center', valign: 'middle' },
      columnStyles: {
        0: { halign: 'center', cellWidth: 10 },
        6: { halign: 'center', fontStyle: 'bold' },
        7: { halign: 'center' }
      },
      margin: { left: 8, right: 8, top: 10, bottom: 15 },
      didDrawPage: drawPageDecor
    });
  };

  // Reset pagination when data or filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [displayData.length, itemsPerPage, activeReport]);

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) processFile(file);
  };

  const exportExcel = () => {
    if (activeReport === 'last-mile-epod' && lastMileEpodTab === 'missing-godowns') {
      const dataToUse = (rawData && rawData.length > 0) ? rawData : (filteredLastMileData || []);
      const matchedMasterKeys = new Set();
      const uniqueRawGodowns = new Set();

      (dataToUse || []).forEach(row => {
        const gName = String(row.godown || row.godownName || row['GSCSCL Godown'] || row['Destination Godown'] || row['Godown Name'] || row.destLoc || '').trim();
        const dist = String(row.district || row.District || row['TP District'] || '').trim();
        const id = String(row.godownId || row.godown_id || row['gscscl_godown_id'] || '').trim();
        if (gName && gName !== 'Unknown' && gName !== '(Blank Godown)') {
          uniqueRawGodowns.add(`${dist}|||${gName}`);
          const match = findMasterMatch(gName, dist, id, godownMasterList);
          if (match) {
            matchedMasterKeys.add(`${match.district}|||${match.destinationGodown}`);
          }
        }
      });

      const missingRows = [];
      (godownMasterList || []).forEach(m => {
        const mKey = `${m.district}|||${m.destinationGodown}`;
        if (!matchedMasterKeys.has(mKey)) {
          missingRows.push({
            district: m.district || 'Unknown',
            destinationGodown: m.destinationGodown
          });
        }
      });

      missingRows.sort((a, b) => a.district.localeCompare(b.district) || a.destinationGodown.localeCompare(b.destinationGodown));

      const titleText = 'GSCSCL – Missing Godowns from Last Mile Report';
      const subtitleText = `Report generated on ${new Date().toLocaleDateString('en-GB')} compared with the ${godownMasterList.length} Active Godown Master List`;
      const summaryText = `Active master godowns: ${godownMasterList.length} | Godowns in report: ${uniqueRawGodowns.size} | Matched: ${godownMasterList.length - missingRows.length} | Missing: ${missingRows.length}`;

      const excelRows = missingRows.map((r, i) => ({
        'Sr. No.': i + 1,
        'District': r.district,
        'GSCSCL Godown': r.destinationGodown
      }));

      const ws = XLSX.utils.json_to_sheet(excelRows, { origin: 'A5' });
      XLSX.utils.sheet_add_aoa(ws, [
        [titleText],
        [subtitleText],
        [summaryText],
        []
      ], { origin: 'A1' });

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Missing Godowns');
      XLSX.writeFile(wb, `GSCSCL_Missing_Godowns_${new Date().toISOString().slice(0, 10)}.xlsx`);
      return;
    }
    if (activeReport === 'last-mile-epod' && (lastMileEpodTab === 'trips-summary' || lastMileEpodTab === 'dc-summary')) {
      if (activeReport !== 'lifting-report' && filteredLastMileData.length === 0) return;
    } else if (activeReport === 'lifting-report' && liftingTab === 'commodity') {
      if (filteredLiftingData.length === 0) return;
      if (activeReport !== 'lifting-report' && filteredLastMileData.length === 0) return;
    } else if (displayData.length === 0) return;

    if (activeReport === 'login-activity') {
      const loginAnalysis = analyzeLoginActivity(rawData);
      exportLoginActivityExcel(loginAnalysis, rawData, reportTitle);
      return;
    }

    if (activeReport === 'lm-alerts') {
      const lmAlertsAnalysis = analyzeLmAlerts(rawData);
      exportLmAlertsExcel(lmAlertsAnalysis, rawData, reportTitle);
      return;
    }

    if (activeReport === 'last-mile-insight') {
      exportLastMileInsightAllExcel(rawData, reportTitle);
      return;
    }

    if (activeReport === 'lifting-against-allotment') {
      exportLiftingAllotmentExcel(rawData, reportTitle, '', rawData);
      return;
    }

    const wb = XLSX.utils.book_new();

    if (activeReport === 'last-mile-vehicle-assigned' && lmVehicleSummaryStats.filteredLRs.length > 0) {
      XLSX.utils.book_append_sheet(wb, buildLmVehicleSummaryExcelSheet(lmVehicleSummaryStats.filteredLRs), 'LR Assignment Summary');
    }

    if (activeReport === 'first-mile-vehicle-registered') {
      const statusFiltered = fmVehicleStatusFilter === 'unused'
        ? displayData.filter(r => !r.isUsedInRo4)
        : fmVehicleStatusFilter === 'branch_unused'
          ? displayData.filter(r => (Number(r.ro4OwnBranchTrips) || 0) === 0)
          : fmVehicleStatusFilter === 'used'
            ? displayData.filter(r => (Number(r.ro4OwnBranchTrips) || 0) > 0)
            : fmVehicleStatusFilter === 'multi_mapped'
              ? displayData.filter(r => r.isMultiMapped)
              : fmVehicleStatusFilter === 'alerts'
                ? displayData.filter(r => r.hasNameMismatch || r.isCrossDistrictUsed || r.isMultiMapped || r.hasUnmatchedBranch)
                : displayData;

      const summarySource = (fmVehicleStatusFilter === 'alerts' || fmVehicleStatusFilter === 'multi_mapped') ? statusFiltered : displayData;
      const { rows: summaryRows } = calculateFmVehicleRegisteredSummary(summarySource);
      const verticalSumRows = buildFmVehicleVerticalSummaryRows(summaryRows);
      const sumCols = (fmVehicleTab === 'summary' && visibleColumns && visibleColumns.length > 0)
        ? visibleColumns
        : DEFAULT_FM_VEHICLE_SUMMARY_CONFIG;

      const uniqueFmVehCount = new Set(displayData.map(r => r.vehicleNorm || r.vehicleNo)).size;

      // Sheet 1: District Transporter Summary (Vertical: 1 vehicle per row so Excel AutoFilter filters any Used/Unused vehicle!)
      const sumWsData = [
        [reportTitle || 'First Mile - Vehicle Registered & RO4 Usage'],
        [`Generated on ${new Date().toLocaleDateString('en-GB')} | Unique Registered Vehicles: ${uniqueFmVehCount} | District Mappings: ${displayData.length}`],
        [],
        sumCols.map(c => c.label)
      ];
      verticalSumRows.forEach(r => {
        if (r.isSubtotal) {
          sumWsData.push(sumCols.map(c => {
            if (c.id === 'srNo') return '';
            if (c.id === 'district') return r.district;
            if (c.id === 'transporterName') return r.transporterName || '';
            if (['registeredCount', 'usedCount', 'unusedCount', 'usagePercent', 'ro4Trips'].includes(c.id)) return r[c.id];
            return '';
          }));
        } else {
          sumWsData.push(sumCols.map(c => {
            if (c.id === 'srNo') return r.districtSr;
            if (c.id === 'district' || c.id === 'transporterName') return r[c.id] ?? '';
            if (['registeredCount', 'usedCount', 'unusedCount', 'usagePercent', 'ro4Trips'].includes(c.id)) {
              return r.isFirstInGroup ? (r[c.id] ?? '') : '';
            }
            return r[c.id] ?? '';
          }));
        }
      });
      const wsSum = XLSX.utils.aoa_to_sheet(sumWsData);
      wsSum['!cols'] = sumCols.map(c => {
        if (c.id === 'srNo') return { wch: 8 };
        if (c.id === 'district') return { wch: 20 };
        if (c.id === 'transporterName') return { wch: 32 };
        if (c.id === 'usedVehiclesWithCount' || c.id === 'unusedVehiclesList') return { wch: 24 };
        return { wch: 18 };
      });
      if (sumWsData.length > 4 && sumCols.length > 0) {
        wsSum['!autofilter'] = {
          ref: XLSX.utils.encode_range({
            s: { r: 3, c: 0 },
            e: { r: sumWsData.length - 1, c: sumCols.length - 1 }
          })
        };
      }
      XLSX.utils.book_append_sheet(wb, wsSum, 'District Transporter Summary');

      // Sheet 2: Count Only Summary (1 row per District-Transporter with District Totals & Grand Total)
      const countCols = (fmVehicleTab === 'count-summary' && visibleColumns && visibleColumns.length > 0)
        ? visibleColumns
        : DEFAULT_FM_VEHICLE_COUNT_SUMMARY_CONFIG;
      const countWsData = [
        [`${reportTitle || 'First Mile - Vehicle Registered & RO4 Usage'} (Count Summary)`],
        [`Generated on ${new Date().toLocaleDateString('en-GB')} | Unique Registered Vehicles: ${uniqueFmVehCount} | District Mappings: ${displayData.length}`],
        [],
        countCols.map(c => c.label)
      ];
      const countMerges = [];
      const countSrColIdx = countCols.findIndex(c => c.id === 'srNo');
      const countDistColIdx = countCols.findIndex(c => c.id === 'district');
      summaryRows.forEach(r => {
        if (r.isSubtotal) {
          countWsData.push(countCols.map(c => {
            if (c.id === 'srNo') return '';
            if (c.id === 'district') return r.district;
            if (c.id === 'transporterName') return r.transporterName || '';
            if (['registeredCount', 'usedCount', 'unusedCount', 'usagePercent'].includes(c.id)) return r[c.id];
            return '';
          }));
        } else {
          const rowIdx = countWsData.length;
          if (r.isFirstInDistrict && (r.districtRowSpan || 1) > 1) {
            if (countSrColIdx !== -1) {
              countMerges.push({ s: { r: rowIdx, c: countSrColIdx }, e: { r: rowIdx + r.districtRowSpan - 1, c: countSrColIdx } });
            }
            if (countDistColIdx !== -1) {
              countMerges.push({ s: { r: rowIdx, c: countDistColIdx }, e: { r: rowIdx + r.districtRowSpan - 1, c: countDistColIdx } });
            }
          }
          countWsData.push(countCols.map(c => {
            if (c.id === 'srNo') return r.isFirstInDistrict ? r.districtSr : '';
            if (c.id === 'district') return r.isFirstInDistrict ? (r.district ?? '') : '';
            return r[c.id] ?? '';
          }));
        }
      });
      const wsCount = XLSX.utils.aoa_to_sheet(countWsData);
      if (countMerges.length > 0) {
        wsCount['!merges'] = countMerges;
      }
      wsCount['!cols'] = countCols.map(c => {
        if (c.id === 'srNo') return { wch: 8 };
        if (c.id === 'district') return { wch: 20 };
        if (c.id === 'transporterName') return { wch: 34 };
        return { wch: 18 };
      });
      if (countMerges.length === 0 && countWsData.length > 4 && countCols.length > 0) {
        wsCount['!autofilter'] = {
          ref: XLSX.utils.encode_range({
            s: { r: 3, c: 0 },
            e: { r: countWsData.length - 1, c: countCols.length - 1 }
          })
        };
      }
      XLSX.utils.book_append_sheet(wb, wsCount, 'Count Only Summary');

      // Sheet 2: Clean flat 1-vehicle-per-row sheet for effortless Excel AutoFilter (Used / Unused / Vehicle / District)
      const filterableHeaders = [
        'Sr. No.',
        'District',
        'Transporter Name',
        'Mapping ID',
        'Vehicle Number',
        'Status (Used/Unused)',
        'RO4 Usage Detail',
        'Branch Trips (RO4)',
        'Total RO4 Trips',
        'Mapped Districts',
        'Capacity (MT)'
      ];
      const filterableData = [filterableHeaders];
      statusFiltered.forEach((r, idx) => {
        const simpleStatus = (Number(r.ro4OwnBranchTrips) || 0) > 0 ? 'Used' : 'Unused';
        filterableData.push([
          idx + 1,
          r.district || '',
          r.transporterName || '',
          r.branchKey || '',
          r.vehicleNo || '',
          simpleStatus,
          r.usageStatus || '',
          r.ro4OwnBranchTrips ?? 0,
          r.ro4TotalTrips ?? 0,
          r.allMappedDistricts || r.district || '',
          r.capacityMt || ''
        ]);
      });
      const wsFilterable = XLSX.utils.aoa_to_sheet(filterableData);
      wsFilterable['!cols'] = [
        { wch: 8 },
        { wch: 18 },
        { wch: 32 },
        { wch: 14 },
        { wch: 16 },
        { wch: 18 },
        { wch: 22 },
        { wch: 16 },
        { wch: 15 },
        { wch: 34 },
        { wch: 14 }
      ];
      if (wsFilterable['!ref']) wsFilterable['!autofilter'] = { ref: wsFilterable['!ref'] };
      XLSX.utils.book_append_sheet(wb, wsFilterable, 'Vehicle Usage Filterable');

      // Sheet 3: Vehicle Wise Detail (grouped by District with District Totals & Grand Total)
      const detCols = (fmVehicleTab === 'vehicles' && visibleColumns && visibleColumns.length > 0)
        ? visibleColumns
        : DEFAULT_FM_VEHICLE_DETAIL_CONFIG.filter(c => c.visible !== false);
      const detWsData = [detCols.map(c => c.label)];
      const groupedDetailRows = buildFmVehicleDetailGroupedRows(statusFiltered);
      groupedDetailRows.forEach(r => {
        if (r.isSubtotal) {
          detWsData.push(detCols.map((c, idx) => {
            if (idx === 0) return r.district;
            if (idx === detCols.length - 1) return r.vehicleCountLabel;
            return '';
          }));
        } else {
          detWsData.push(detCols.map(c => (c.id === 'srNo' ? r.srNo : (r[c.id] ?? ''))));
        }
      });
      const wsDet = XLSX.utils.aoa_to_sheet(detWsData);
      wsDet['!cols'] = detCols.map(c => {
        if (c.id === 'srNo') return { wch: 8 };
        if (c.id === 'transporterName' || c.id === 'allMappedDistricts' || c.id === 'vmTransporterName' || c.id === 'ro4DistrictSummary' || c.id === 'remarks') return { wch: 30 };
        return { wch: 16 };
      });
      if (wsDet['!ref']) wsDet['!autofilter'] = { ref: wsDet['!ref'] };
      XLSX.utils.book_append_sheet(wb, wsDet, 'Vehicle Wise Detail');

      const safeTitle = (reportTitle || 'First_Mile_Vehicle_Registered').replace(/[^a-z0-9]/gi, '_');
      XLSX.writeFile(wb, `GSCSCL_${safeTitle}.xlsx`);
      return;
    }

    if (activeReport === 'lifting-report' && liftingTab === 'commodity') {
      const { rows } = calculateLiftingCommoditySummary(filteredLiftingData);
      const activeCols = visibleColumns && visibleColumns.length > 0 ? visibleColumns : DEFAULT_LIFTING_COMMODITY_CONFIG;
      const wsData = [activeCols.map(c => c.label)];
      rows.forEach(r => {
        if (r.isGrandTotal) {
          wsData.push(activeCols.map(c => {
            if (c.id === 'district') return "Grand Total";
            if (c.id === 'commodity') return "";
            if (c.id === 'refCount') return r.refCount;
            if (c.id === 'sumQty') return r.sumQty;
            if (c.id === 'startPhotoCount') return r.startPhotoCount ?? 0;
            if (c.id === 'endPhotoCount') return r.endPhotoCount ?? 0;
            return "";
          }));
        } else if (r.isSubtotal) {
          wsData.push(activeCols.map(c => {
            if (c.id === 'district') return r.district;
            if (c.id === 'commodity') return "";
            if (c.id === 'refCount') return r.refCount;
            if (c.id === 'sumQty') return r.sumQty;
            if (c.id === 'startPhotoCount') return r.startPhotoCount ?? 0;
            if (c.id === 'endPhotoCount') return r.endPhotoCount ?? 0;
            return "";
          }));
        } else {
          wsData.push(activeCols.map(c => {
            if (c.id === 'district') return r.displayDistrict || "";
            if (c.id === 'commodity') return r.commodity;
            if (c.id === 'refCount') return r.refCount;
            if (c.id === 'sumQty') return r.sumQty;
            if (c.id === 'startPhotoCount') return r.startPhotoCount ?? 0;
            if (c.id === 'endPhotoCount') return r.endPhotoCount ?? 0;
            return r[c.id] ?? "";
          }));
        }
      });
      const ws = XLSX.utils.aoa_to_sheet(wsData);
      XLSX.utils.book_append_sheet(wb, ws, "Commodity Lifting");
      XLSX.writeFile(wb, `GSCSCL_Lifting_Commodity_${new Date().toISOString().split('T')[0]}.xlsx`);
      return;
    }

    if (activeReport === 'last-mile-epod' && lastMileEpodTab === 'dc-summary') {
      const { rows } = calculateLastMileDcSummary(filteredLastMileData);
      const activeCols = visibleColumns && visibleColumns.length > 0 ? visibleColumns : DEFAULT_LAST_MILE_DC_SUMMARY_CONFIG;
      const wsData = [activeCols.map(c => c.label)];
      let sr = 1;
      rows.forEach(r => {
        if (r.isGrandTotal) {
          const rowData = activeCols.map(c => {
            if (c.id === 'district' || (c.id === 'srNo' && !activeCols.some(ac => ac.id === 'district'))) return "Grand Total";
            if (c.id === 'tripCreated') return r.tripCreated;
            if (c.id === 'dcNumber') return r.dcNumber;
            if (c.id === 'epod') return r.epod;
            if (c.id === 'endTrip') return r.endTrip;
            return "";
          });
          wsData.push(rowData);
        } else if (r.isSubtotal) {
          const rowData = activeCols.map(c => {
            if (c.id === 'district' || (c.id === 'srNo' && !activeCols.some(ac => ac.id === 'district'))) return r.district;
            if (c.id === 'tripCreated') return r.tripCreated;
            if (c.id === 'dcNumber') return r.dcNumber;
            if (c.id === 'epod') return r.epod;
            if (c.id === 'endTrip') return r.endTrip;
            return "";
          });
          wsData.push(rowData);
        } else {
          const currentSr = sr++;
          const rowData = activeCols.map(c => {
            if (c.id === 'srNo') return currentSr;
            if (c.id === 'district') return r.district;
            if (c.id === 'godown') return r.godown || r.godownName;
            if (c.id === 'transporter') return r.transporter || r.transporterName;
            if (c.id === 'tripCreated') return r.tripCreated;
            if (c.id === 'dcNumber') return r.dcNumber;
            if (c.id === 'epod') return r.epod;
            if (c.id === 'endTrip') return r.endTrip;
            return r[c.id] ?? "";
          });
          wsData.push(rowData);
        }
      });
      const ws = XLSX.utils.aoa_to_sheet(wsData);
      ws['!cols'] = activeCols.map(c => {
        if (c.id === 'srNo') return { wch: 8 };
        if (c.id === 'district') return { wch: 22 };
        if (c.id === 'godown') return { wch: 25 };
        if (c.id === 'transporter') return { wch: 30 };
        return { wch: 15 };
      });
      XLSX.utils.book_append_sheet(wb, ws, "DC Wise Summary");
      const safeTitle = (reportTitle || 'Last_Mile_DC_Wise_Summary').replace(/[^a-z0-9]/gi, '_');
      XLSX.writeFile(wb, `GSCSCL_${safeTitle}.xlsx`);
      return;
    }

    if (activeReport === 'last-mile-epod' && (lastMileEpodTab === 'trips-summary' || lastMileEpodTab === 'dc-summary')) {
      if (activeReport !== 'lifting-report' && filteredLastMileData.length === 0) return;
    } else if (activeReport === 'lifting-report' && liftingTab === 'commodity') {
      if (filteredLiftingData.length === 0) return;
    }
    if (activeReport === 'last-mile-epod' && lastMileEpodTab === 'trips-summary') {
      const { rows } = calculateLastMileGodownTrips(filteredLastMileData);
      const activeCols = visibleColumns && visibleColumns.length > 0 ? visibleColumns : DEFAULT_LAST_MILE_TRIPS_SUMMARY_CONFIG;
      const wsData = [activeCols.map(c => c.label)];
      let sr = 1;
      rows.forEach(r => {
        if (r.isGrandTotal) {
          const rowData = activeCols.map(c => {
            if (c.id === 'district' || (c.id === 'srNo' && !activeCols.some(ac => ac.id === 'district'))) return "Grand Total";
            if (c.id === 'totalTrips') return r.totalTrips;
            if (c.id === 'activeTrips') return r.activeTrips;
            if (c.id === 'closedTrips') return r.closedTrips;
            return "";
          });
          wsData.push(rowData);
        } else if (r.isSubtotal) {
          const subLabel = r.district + (r.godownSumTotal !== undefined && r.godownSumTotal !== r.totalTrips ? ` (Distinct: ${r.totalTrips} | Godowns Sum: ${r.godownSumTotal})` : '');
          const rowData = activeCols.map(c => {
            if (c.id === 'district' || (c.id === 'srNo' && !activeCols.some(ac => ac.id === 'district'))) return subLabel;
            if (c.id === 'totalTrips') return r.totalTrips;
            if (c.id === 'activeTrips') return r.activeTrips;
            if (c.id === 'closedTrips') return r.closedTrips;
            return "";
          });
          wsData.push(rowData);
        } else {
          const currentSr = sr++;
          const rowData = activeCols.map(c => {
            if (c.id === 'srNo') return currentSr;
            if (c.id === 'district') return r.district;
            if (c.id === 'godownName') return r.godownName;
            if (c.id === 'totalTrips') return r.totalTrips;
            if (c.id === 'activeTrips') return r.activeTrips;
            if (c.id === 'closedTrips') return r.closedTrips;
            return r[c.id] ?? "";
          });
          wsData.push(rowData);
        }
      });
      const ws = XLSX.utils.aoa_to_sheet(wsData);
      ws['!cols'] = activeCols.map(c => {
        if (c.id === 'srNo') return { wch: 10 };
        if (c.id === 'district') return { wch: 25 };
        if (c.id === 'godownName') return { wch: 30 };
        if (c.id === 'activeTrips') return { wch: 25 };
        return { wch: 15 };
      });
      XLSX.utils.book_append_sheet(wb, ws, "Trip Summary");
      const safeTitle = (reportTitle || 'Last_Mile_Godown_Trip_Summary').replace(/[^a-z0-9]/gi, '_');
      XLSX.writeFile(wb, `GSCSCL_${safeTitle}.xlsx`);
      return;
    }

    if (activeReport === 'vehicle-assigned') {
      const { dates, pivot } = calculateVehicleAssignedPivot(displayData);
      
      const wsData = [
         ["TP date", "(All)"],
         [],
         ["", "Count of Reference Number", "Column Labels"],
         ["Sr. No.", "District", ...dates, "Grand Total"]
      ];
      
      Object.keys(pivot).filter(d => d !== 'Grand Total').sort().forEach((district, index) => {
         const row = [index + 1, district];
         let districtTotal = 0;
         dates.forEach(date => {
            const val = pivot[district][date] || 0;
            row.push(val === 0 ? 0 : val);
            districtTotal += val;
         });
         row.push(districtTotal);
         wsData.push(row);
      });
      
      const grandTotalRow = ["", "Grand Total"];
      let absoluteTotal = 0;
      dates.forEach(date => {
         const colTotal = pivot['Grand Total'][date] || 0;
         grandTotalRow.push(colTotal);
         absoluteTotal += colTotal;
      });
      grandTotalRow.push(absoluteTotal);
      wsData.push(grandTotalRow);

      const wsPivot = XLSX.utils.aoa_to_sheet(wsData);
      
      const pivotColWidths = [];
      wsData.forEach(row => {
         row.forEach((cell, i) => {
             const len = cell ? String(cell).length : 0;
             if (!pivotColWidths[i]) pivotColWidths[i] = { wch: 10 };
             if (len > pivotColWidths[i].wch) {
                 pivotColWidths[i].wch = Math.min(len + 2, 30);
             }
         });
      });
      wsPivot['!cols'] = pivotColWidths;

      XLSX.utils.book_append_sheet(wb, wsPivot, "Pivot Summary");
    }

    const exportData = [];
    const merges = [];
    const lrMergeCols = ['district', 'lrNo', 'distance', 'tripCount'];
    const refMergeCols = ['refNo', 'transporterName', 'fpsAreaId', 'fpsId', 'fpsName'];
    const lrMergeColIndices = lrMergeCols.map(id => visibleColumns.findIndex(c => c.id === id)).filter(idx => idx !== -1);
    const refMergeColIndices = refMergeCols.map(id => visibleColumns.findIndex(c => c.id === id)).filter(idx => idx !== -1);
    
    // Filter out all subtotal and grand total rows from the export
    const rawExportData = displayData.filter(row => !row.isSubtotal);
    
    const parseIfNumber = (val) => {
        if (typeof val === 'number') return val;
        if (typeof val !== 'string') return val;
        const trimmed = val.trim();
        if (trimmed === '') return val;
        const num = Number(trimmed);
        if (!isNaN(num) && String(num) === trimmed) return num;
        return val;
    };
    
    let prevLrNo = null;
    let prevRefNo = null;
    let prevRoId = null;
    let prevRoNumber = null;

    rawExportData.forEach((row, i) => {
      const rowData = {};
                                  let sameRoDistrict = (activeReport === 'ro-allocation-dsm' && roTab === 'grouped' && row.district && row.district === prevDistrict);
        let sameRoId = (sameRoDistrict && row.roId === prevRoId);
        let sameRoNumber = (sameRoId && row.roNumber === prevRoNumber);
                            let sameRoRef = (activeReport === 'ro-allocation-dsm' && roTab === 'grouped' && row.refNo && row.refNo === prevRefNo && row.roNumber === prevRoNumber);
          let sameLr = (activeReport === 'last-mile-commodity' && row.lrNo && row.lrNo === prevLrNo);
      let sameRef = (sameLr && row.refNo && row.refNo === prevRefNo);
      
      visibleColumns.forEach((col, colIdx) => {
         if (activeReport === 'last-mile-commodity' || activeReport === 'ro-allocation-dsm') {
                                               if (row.isSubtotal) {
                                      if (col.id === 'district') return <td key={colIdx} style={{ padding: '10px 8px', fontWeight: 'bold', borderBottom: '1px solid var(--border-color)', backgroundColor: row.isGrandTotal ? 'var(--bg-panel)' : 'var(--card-bg)' }}>{row.district}</td>;
                                      if (col.id === 'roId') return <td key={colIdx} style={{ padding: '10px 8px', fontWeight: 'bold', borderBottom: '1px solid var(--border-color)', backgroundColor: row.isGrandTotal ? 'var(--bg-panel)' : 'var(--card-bg)' }}>{row.roId}</td>;
                                      if (col.id === 'refNo') return <td key={colIdx} style={{ padding: '10px 8px', fontWeight: 'bold', borderBottom: '1px solid var(--border-color)', backgroundColor: row.isGrandTotal ? 'var(--bg-panel)' : 'var(--card-bg)', color: 'var(--accent)' }}>{row.refNo}</td>;
                                      if (col.id === 'targetQty') return <td key={colIdx} style={{ padding: '10px 8px', fontWeight: 'bold', borderBottom: '1px solid var(--border-color)', backgroundColor: row.isGrandTotal ? 'var(--bg-panel)' : 'var(--card-bg)', textAlign: 'center' }}>{Number(row.targetQty).toFixed(4)}</td>;
                                      if (col.id === 'finalQty') return <td key={colIdx} style={{ padding: '10px 8px', fontWeight: 'bold', borderBottom: '1px solid var(--border-color)', backgroundColor: row.isGrandTotal ? 'var(--bg-panel)' : 'var(--card-bg)', textAlign: 'center' }}>{Number(row.finalQty).toFixed(4)}</td>;
                                      return <td key={colIdx} style={{ borderBottom: '1px solid var(--border-color)', backgroundColor: row.isGrandTotal ? 'var(--bg-panel)' : 'var(--card-bg)' }}></td>;
                                  }
                                  if (row.isSubtotal) {
                if (col.id === 'district') return row.district;
                if (col.id === 'roId') return row.roId;
                if (col.id === 'targetQty') return Number(row.targetQty).toFixed(4);
                if (col.id === 'finalQty') return Number(row.finalQty).toFixed(4);
                return '';
            }
            if (activeReport === 'ro-allocation-dsm') {
                                      if (col.id === 'district' && sameRoDistrict) return <td key={colIdx} style={{ padding: '8px', borderBottom: '1px solid var(--border-color)', backgroundColor: 'var(--card-bg)' }}></td>;
                                      if ((col.id === 'refNo' || col.id === 'destLoc' || col.id === 'targetQty') && sameRoRef) {
                                          return <td key={colIdx} style={{ padding: '8px', borderBottom: '1px solid var(--border-color)', backgroundColor: 'var(--card-bg)' }}></td>;
                                      }
                                  }
                                  if (sameLr && lrMergeColIndices.includes(colIdx)) {
                 rowData[col.label] = '';
             } else if (sameRef && refMergeColIndices.includes(colIdx)) {
                 rowData[col.label] = '';
             } else {
                 rowData[col.label] = row[col.id] !== undefined ? parseIfNumber(row[col.id]) : '';
             }
         } else {
             rowData[col.label] = row[col.id] !== undefined ? parseIfNumber(row[col.id]) : '';
         }
      });
      exportData.push(rowData);
      
      prevLrNo = row.lrNo;
      prevRefNo = row.refNo;
      prevRoId = row.roId;
      prevRoNumber = row.roNumber;
    });

    if (activeReport === 'last-mile-commodity' || activeReport === 'ro-allocation-dsm') {
        const createMergesForColumns = (indices, groupKeyFn) => {
            indices.forEach(colIdx => {
                let startR = 1; // +1 for header row (0-indexed in Excel)
                while (startR <= rawExportData.length) {
                    let endR = startR;
                    const key = groupKeyFn(rawExportData[startR - 1]);
                    if (key) {
                        while (endR < rawExportData.length && groupKeyFn(rawExportData[endR]) === key) {
                            endR++;
                        }
                    }
                    if (endR > startR) {
                        merges.push({ s: { r: startR, c: colIdx }, e: { r: endR, c: colIdx } });
                    }
                    startR = endR + 1;
                }
            });
        };
        createMergesForColumns(lrMergeColIndices, row => row.lrNo);
        createMergesForColumns(refMergeColIndices, row => row.lrNo ? (row.lrNo + '|||' + row.refNo) : null);
    }

    const wsRaw = XLSX.utils.json_to_sheet(exportData);
    if (merges.length > 0) {
        wsRaw['!merges'] = merges;
        
        // Also vertically align center for all cells in the worksheet
        // Note: xlsx library requires pro version or styles extension for full styling, 
        // but some viewers support basic alignment if we set it.
        for (const cell in wsRaw) {
            if (cell[0] === '!') continue;
            if (!wsRaw[cell].s) wsRaw[cell].s = {};
            wsRaw[cell].s.alignment = { vertical: 'center' };
        }
    }
    
    const colWidths = [];
    visibleColumns.forEach((col, i) => {
       let maxLen = col.label.length;
       exportData.forEach(row => {
          const val = row[col.label];
          if (val) {
             const len = String(val).length;
             if (len > maxLen) maxLen = len;
          }
       });
       colWidths[i] = { wch: Math.min(maxLen + 2, 50) };
    });
    wsRaw['!cols'] = colWidths;
    if (wsRaw['!ref']) {
        wsRaw['!autofilter'] = { ref: wsRaw['!ref'] };
    }

    XLSX.utils.book_append_sheet(wb, wsRaw, "Raw Data");

    const safeTitle = (reportTitle || activeReport || 'Report').replace(/[^a-z0-9]/gi, '_');
    XLSX.writeFile(wb, `GSCSCL_${safeTitle}.xlsx`);
  };

  const handleOpenPdfModal = () => {
    if (activeReport === 'last-mile-epod' && (lastMileEpodTab === 'trips-summary' || lastMileEpodTab === 'dc-summary')) {
      if (activeReport !== 'lifting-report' && filteredLastMileData.length === 0) return;
    } else if (activeReport === 'lifting-report' && liftingTab === 'commodity') {
      if (filteredLiftingData.length === 0) return;
      if (activeReport !== 'lifting-report' && filteredLastMileData.length === 0) return;
    } else if (displayData.length === 0) return;
    const defaultForReport = (activeReport === 'lifting-report' || activeReport === 'lifting-against-allotment' || activeReport === 'vehicle-assigned' || (activeReport === 'first-mile-vehicle-registered' && fmVehicleTab !== 'count-summary') || activeReport === 'multi-trip-analysis' || activeReport === 'last-mile-imei' || activeReport === 'last-mile-vehicle-assigned' || activeReport === 'last-mile-commodity' || activeReport === 'last-mile-insight' || activeReport === 'ro-allocation-dsm' || activeReport === 'login-activity' || activeReport === 'lm-alerts' || visibleColumns.length > 7) ? 'landscape' : 'portrait';
    setPdfOrientation(defaultForReport);
    setShowPdfOrientationModal(true);
  };

  const exportPDF = (selectedOrientation) => {
    if (activeReport === 'last-mile-epod' && lastMileEpodTab === 'missing-godowns') {
      const dataToUse = (rawData && rawData.length > 0) ? rawData : (filteredLastMileData || []);
      const matchedMasterKeys = new Set();
      const uniqueRawGodowns = new Set();

      (dataToUse || []).forEach(row => {
        const gName = String(row.godown || row.godownName || row['GSCSCL Godown'] || row['Destination Godown'] || row['Godown Name'] || row.destLoc || '').trim();
        const dist = String(row.district || row.District || row['TP District'] || '').trim();
        const id = String(row.godownId || row.godown_id || row['gscscl_godown_id'] || '').trim();
        if (gName && gName !== 'Unknown' && gName !== '(Blank Godown)') {
          uniqueRawGodowns.add(`${dist}|||${gName}`);
          const match = findMasterMatch(gName, dist, id, godownMasterList);
          if (match) {
            matchedMasterKeys.add(`${match.district}|||${match.destinationGodown}`);
          }
        }
      });

      const missingRows = [];
      (godownMasterList || []).forEach(m => {
        const mKey = `${m.district}|||${m.destinationGodown}`;
        if (!matchedMasterKeys.has(mKey)) {
          missingRows.push({
            district: m.district || 'Unknown',
            destinationGodown: m.destinationGodown
          });
        }
      });

      missingRows.sort((a, b) => a.district.localeCompare(b.district) || a.destinationGodown.localeCompare(b.destinationGodown));

      const doc = new jsPDF('p', 'mm', 'a4');
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const marginX = 8;
      const availableWidth = pageWidth - (marginX * 2);

      // 1. Company Header
      doc.setTextColor(0, 0, 0);
      doc.setFontSize(20);
      doc.setFont('helvetica', 'bold');
      const companyTitleStr = localStorage.getItem('companyTitle');
      const finalCompanyTitle = companyTitleStr === null ? 'FarEye Technologies Pvt. Ltd.' : companyTitleStr;
      if (finalCompanyTitle.trim() !== '') {
        doc.text(finalCompanyTitle, pageWidth / 2, 17, { align: 'center' });
      }

      // 2. Report Title inside Grey Pill Box
      const titleToUse = reportTitle && reportTitle.trim() ? reportTitle.trim() : 'GSCSCL \u2013 Missing Godowns from Last Mile Report';
      doc.setFontSize(13);
      doc.setFont('helvetica', 'bold');
      const titleWidth = doc.getTextWidth(titleToUse);
      const padding = 10;
      const boxHeight = 8;
      const boxX = (pageWidth - (titleWidth + padding)) / 2;
      const boxY = 20;

      doc.setFillColor(240, 240, 240);
      doc.rect(boxX, boxY, titleWidth + padding, boxHeight, 'F');
      doc.setTextColor(0, 0, 0);
      doc.text(titleToUse, pageWidth / 2, 26, { align: 'center' });

      doc.setLineWidth(0.5);
      doc.setDrawColor(200, 200, 200);
      doc.line(10, 31, pageWidth - 10, 31);

      // 3. Top Summary KPI Box (Responsive 4-column grid with dividers)
      const stripY = 33;
      const stripHeight = 8;
      const colW = availableWidth / 4;

      doc.setFillColor(245, 247, 250);
      doc.roundedRect(marginX, stripY, availableWidth, stripHeight, 1.2, 1.2, 'F');

      doc.setFillColor(254, 242, 242);
      doc.roundedRect(marginX + (colW * 3), stripY, colW, stripHeight, 1.2, 1.2, 'F');

      doc.setDrawColor(200, 210, 225);
      doc.setLineWidth(0.3);
      doc.roundedRect(marginX, stripY, availableWidth, stripHeight, 1.2, 1.2, 'S');

      doc.setDrawColor(215, 225, 235);
      doc.setLineWidth(0.25);
      doc.line(marginX + colW, stripY, marginX + colW, stripY + stripHeight);
      doc.line(marginX + (colW * 2), stripY, marginX + (colW * 2), stripY + stripHeight);
      doc.line(marginX + (colW * 3), stripY, marginX + (colW * 3), stripY + stripHeight);

      doc.setFontSize(8.5);
      doc.setFont('helvetica', 'bold');

      doc.setTextColor(30, 41, 59);
      doc.text(`Active Master Godowns: ${godownMasterList.length}`, marginX + (colW * 0.5), stripY + 5.2, { align: 'center' });

      doc.setTextColor(30, 41, 59);
      doc.text(`In Report: ${uniqueRawGodowns.size}`, marginX + (colW * 1.5), stripY + 5.2, { align: 'center' });

      doc.setTextColor(22, 101, 52);
      doc.text(`Matched: ${godownMasterList.length - missingRows.length}`, marginX + (colW * 2.5), stripY + 5.2, { align: 'center' });

      doc.setTextColor(220, 38, 38);
      doc.text(`Missing Godowns: ${missingRows.length}`, marginX + (colW * 3.5), stripY + 5.2, { align: 'center' });

      // 4. District Wise Subtotals Table
      const districtMap = new Map();
      missingRows.forEach(row => {
        const dist = row.district || 'Unknown';
        if (!districtMap.has(dist)) districtMap.set(dist, []);
        districtMap.get(dist).push(row);
      });

      let srNo = 1;
      const tableBody = [];
      districtMap.forEach((godowns, district) => {
        godowns.forEach(g => {
          tableBody.push([srNo++, district, g.destinationGodown]);
        });
        tableBody.push([
          {
            content: `${district} Total`,
            colSpan: 2,
            styles: { fontStyle: 'bold', fillColor: [217, 217, 217], textColor: [0, 0, 0], halign: 'left', cellPadding: 2.5 }
          },
          {
            content: `${godowns.length} Missing`,
            styles: { fontStyle: 'bold', fillColor: [217, 217, 217], textColor: [0, 0, 0], halign: 'right', cellPadding: 2.5 }
          }
        ]);
      });

      tableBody.push([
        {
          content: 'Grand Total',
          colSpan: 2,
          styles: { fontStyle: 'bold', fillColor: [252, 213, 180], textColor: [0, 0, 0], halign: 'center', cellPadding: 3 }
        },
        {
          content: `${missingRows.length} Missing Godowns`,
          styles: { fontStyle: 'bold', fillColor: [252, 213, 180], textColor: [0, 0, 0], halign: 'right', cellPadding: 3 }
        }
      ]);

      autoTable(doc, {
        startY: 43,
        head: [['Sr. No.', 'District', 'GSCSCL Godown']],
        body: tableBody,
        theme: 'grid',
        styles: { fontSize: 8, cellPadding: 2.2, textColor: [0, 0, 0], lineColor: [0, 0, 0], lineWidth: 0.1 },
        headStyles: { fillColor: [180, 198, 231], textColor: [15, 23, 42], fontStyle: 'bold', halign: 'center', valign: 'middle' },
        columnStyles: {
          0: { cellWidth: 18, halign: 'center' },
          1: { cellWidth: 52, halign: 'left' },
          2: { halign: 'left' }
        },
        margin: { left: marginX, right: marginX, top: 10, bottom: 15 },
        didDrawPage: (data) => {
          doc.setGState(new doc.GState({ opacity: 0.15 }));
          doc.setFontSize(80);
          doc.setTextColor(150, 150, 150);
          doc.setFont('helvetica', 'bold');
          const defaultWatermark = companyTitleStr === null ? 'FarEye' : (companyTitleStr ? companyTitleStr.split(' ')[0] : '');
          if (defaultWatermark.trim() !== '') {
            const textWidth = doc.getTextWidth(defaultWatermark);
            const x = (pageWidth - textWidth) / 2;
            const y = pageHeight / 2;
            doc.text(defaultWatermark, x, y);
          }
          doc.setGState(new doc.GState({ opacity: 1.0 }));

          doc.setLineWidth(0.5);
          doc.setDrawColor(200, 200, 200);
          doc.line(14, pageHeight - 15, pageWidth - 14, pageHeight - 15);
          doc.setFontSize(10);
          doc.setFont('helvetica', 'normal');
          doc.setTextColor(100, 100, 100);
          doc.text('Page ' + data.pageNumber, pageWidth - 14, pageHeight - 10, { align: 'right' });
        }
      });

      const safeTitle = (titleToUse).replace(/[^a-z0-9]/gi, '_');
      doc.save(`${safeTitle}.pdf`);
      return;
    }
    if (activeReport === 'last-mile-epod' && (lastMileEpodTab === 'trips-summary' || lastMileEpodTab === 'dc-summary')) {
      if (activeReport !== 'lifting-report' && filteredLastMileData.length === 0) return;
    } else if (activeReport === 'lifting-report' && liftingTab === 'commodity') {
      if (filteredLiftingData.length === 0) return;
      if (activeReport !== 'lifting-report' && filteredLastMileData.length === 0) return;
    } else if (displayData.length === 0) return;

    if (activeReport === 'login-activity') {
      const loginAnalysis = analyzeLoginActivity(rawData);
      exportLoginActivityPDF(loginAnalysis, reportTitle, {
        mode: 'executive',
        orientation: (selectedOrientation || pdfOrientation) === 'portrait' ? 'portrait' : 'landscape'
      });
      return;
    }

    if (activeReport === 'lm-alerts') {
      const lmAlertsAnalysis = analyzeLmAlerts(rawData);
      exportLmAlertsPDF(lmAlertsAnalysis, reportTitle, {
        orientation: (selectedOrientation || pdfOrientation) === 'portrait' ? 'portrait' : 'landscape'
      });
      return;
    }

    if (activeReport === 'last-mile-insight') {
      exportLastMileInsightFullPDF(rawData, reportTitle, '', {}, {
        orientation: (selectedOrientation || pdfOrientation) === 'portrait' ? 'portrait' : 'landscape'
      });
      return;
    }

    if (activeReport === 'lifting-against-allotment') {
      exportLiftingAllotmentPDF(rawData, reportTitle, '', rawData, {
        orientation: (selectedOrientation || pdfOrientation) === 'portrait' ? 'portrait' : 'landscape'
      });
      return;
    }

    const isLandscape = (selectedOrientation || pdfOrientation) === 'landscape';
    const orientation = isLandscape ? 'landscape' : 'portrait';
    const doc = new jsPDF({ orientation, format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    
    const drawHeader = () => {
      doc.setTextColor(0, 0, 0);
      doc.setFontSize(20);
      doc.setFont("helvetica", "bold");
      const companyTitle = localStorage.getItem('companyTitle');
      // Default to FarEye if null, but if it is empty string ('') that means user explicitly removed it.
      const finalTitle = companyTitle === null ? "FarEye Technologies Pvt. Ltd." : companyTitle;
      
      if (finalTitle.trim() !== '') {
          doc.text(finalTitle, pageWidth / 2, 17, { align: 'center' });
      }

      doc.setFontSize(13);
      doc.setFont("helvetica", "bold");
      const titleWidth = doc.getTextWidth(reportTitle);
      const padding = 10;
      const boxHeight = 8;
      const boxX = (pageWidth - (titleWidth + padding)) / 2;
      const boxY = 20;
      
      doc.setFillColor(240, 240, 240);
      doc.rect(boxX, boxY, titleWidth + padding, boxHeight, 'F');

      doc.setTextColor(0, 0, 0);
      doc.text(reportTitle, pageWidth / 2, 26, { align: 'center' });
      
      doc.setLineWidth(0.5);
      doc.setDrawColor(200, 200, 200);
      doc.line(10, 31, pageWidth - 10, 31);
    };

    drawHeader();

    if (activeReport === 'last-mile-vehicle-assigned') {
      const summaryRows = lmVehicleSummaryStats.filteredLRs;
      const filterText = getLmVehicleActiveFilterText();

      let curY = 36;
      doc.setFontSize(9);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(30, 41, 59);
      doc.text(
        `Total Assigned DCs: ${lmVehicleSummaryStats.totalDcs.toLocaleString()}   |   Unique LRs: ${summaryRows.length.toLocaleString()}   |   Vehicles: ${lmVehicleSummaryStats.uniqueVehicles.toLocaleString()}   |   Total Qty: ${lmVehicleSummaryStats.totalMt.toFixed(3)} MT`,
        10,
        curY
      );
      curY += 5;
      if (filterText) {
        doc.setFontSize(8);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(71, 85, 105);
        const wrappedFilterText = doc.splitTextToSize(`Filters: ${filterText}`, pageWidth - 20);
        doc.text(wrappedFilterText, 10, curY);
        curY += wrappedFilterText.length * 4 + 2;
      }

      doc.setFontSize(10.5);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(`LR Assignment Summary (${summaryRows.length} LRs)`, 10, curY + 2);

      const drawWatermarkAndFooter = (data) => {
        doc.setGState(new doc.GState({ opacity: 0.15 }));
        doc.setFontSize(80);
        doc.setTextColor(150, 150, 150);
        doc.setFont('helvetica', 'bold');
        const companyTitleStr = localStorage.getItem('companyTitle');
        const defaultWatermark = companyTitleStr === null ? 'FarEye' : (companyTitleStr ? companyTitleStr.split(' ')[0] : '');
        if (defaultWatermark.trim() !== '') {
          doc.text(defaultWatermark, (pageWidth - doc.getTextWidth(defaultWatermark)) / 2, pageHeight / 2);
        }
        doc.setGState(new doc.GState({ opacity: 1.0 }));
        doc.setLineWidth(0.5);
        doc.setDrawColor(200, 200, 200);
        doc.line(8, pageHeight - 12, pageWidth - 8, pageHeight - 12);
        doc.setFontSize(9);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(100, 100, 100);
        doc.text('Page ' + data.pageNumber, pageWidth - 8, pageHeight - 8, { align: 'right' });
      };

      drawLmVehicleSummaryPdfTable(doc, summaryRows, curY + 5, isLandscape, drawWatermarkAndFooter);

      const detailRows = displayData.filter(r => !r.isSubtotal);
      if (detailRows.length > 0 && visibleColumns.length > 0) {
        doc.addPage();
        drawHeader();
        doc.setFontSize(10.5);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(15, 23, 42);
        doc.text(`Detailed DC & Vehicle Assignment Records (${detailRows.length.toLocaleString()} Rows)`, 8, 37);

        autoTable(doc, {
          head: [visibleColumns.map(col => col.label)],
          body: detailRows.map(row => visibleColumns.map(col => (row[col.id] !== undefined && row[col.id] !== null ? String(row[col.id]) : ''))),
          startY: 40,
          theme: 'grid',
          styles: { fontSize: visibleColumns.length > 10 ? 5.5 : 7, cellPadding: visibleColumns.length > 10 ? 0.9 : 1.4, textColor: [30, 41, 59], lineColor: [0, 0, 0], lineWidth: 0.1, overflow: 'linebreak' },
          headStyles: { fillColor: [180, 198, 231], textColor: [15, 23, 42], fontStyle: 'bold', halign: 'center', valign: 'middle' },
          margin: { left: 6, right: 6, top: 10, bottom: 15 },
          didDrawPage: drawWatermarkAndFooter
        });
      }

      const safePdfTitle = (reportTitle || 'Last_Mile_Vehicle_Assigned').replace(/[^a-z0-9]/gi, '_');
      doc.save(`GSCSCL_${safePdfTitle}.pdf`);
      return;
    }

    if (activeReport === 'first-mile-vehicle-registered') {
      const statusFiltered = fmVehicleStatusFilter === 'unused'
        ? displayData.filter(r => !r.isUsedInRo4)
        : fmVehicleStatusFilter === 'branch_unused'
          ? displayData.filter(r => (Number(r.ro4OwnBranchTrips) || 0) === 0)
          : fmVehicleStatusFilter === 'used'
            ? displayData.filter(r => (Number(r.ro4OwnBranchTrips) || 0) > 0)
            : fmVehicleStatusFilter === 'multi_mapped'
              ? displayData.filter(r => r.isMultiMapped)
              : fmVehicleStatusFilter === 'alerts'
                ? displayData.filter(r => r.hasNameMismatch || r.isCrossDistrictUsed || r.isMultiMapped || r.hasUnmatchedBranch)
                : displayData;

      const drawWatermarkAndFooter = (data) => {
        doc.setGState(new doc.GState({ opacity: 0.15 }));
        doc.setFontSize(80);
        doc.setTextColor(150, 150, 150);
        doc.setFont("helvetica", "bold");
        const companyTitleStr = localStorage.getItem('companyTitle');
        const defaultWatermark = companyTitleStr === null ? "FarEye" : (companyTitleStr ? companyTitleStr.split(' ')[0] : "");
        if (defaultWatermark.trim() !== '') {
          const textWidth = doc.getTextWidth(defaultWatermark);
          doc.text(defaultWatermark, (pageWidth - textWidth) / 2, pageHeight / 2);
        }
        doc.setGState(new doc.GState({ opacity: 1.0 }));
        doc.setLineWidth(0.5);
        doc.setDrawColor(200, 200, 200);
        doc.line(14, pageHeight - 15, pageWidth - 14, pageHeight - 15);
        doc.setFontSize(10);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(100, 100, 100);
        doc.text("Page " + data.pageNumber, pageWidth - 14, pageHeight - 10, { align: 'right' });
      };

      if (fmVehicleTab === 'summary' || fmVehicleTab === 'count-summary') {
        const summarySource = (fmVehicleStatusFilter === 'alerts' || fmVehicleStatusFilter === 'multi_mapped') ? statusFiltered : displayData;
        const { rows: summaryRows } = calculateFmVehicleRegisteredSummary(summarySource);
        const rowsForPdf = fmVehicleTab === 'summary' ? buildFmVehicleVerticalSummaryRows(summaryRows) : summaryRows;
        const activeCols = (visibleColumns && visibleColumns.length > 0) ? visibleColumns : (fmVehicleTab === 'count-summary' ? DEFAULT_FM_VEHICLE_COUNT_SUMMARY_CONFIG : DEFAULT_FM_VEHICLE_SUMMARY_CONFIG);
        const numericCols = ['registeredCount', 'usedCount', 'unusedCount', 'usagePercent', 'ro4Trips'];
        const firstMetricIdx = activeCols.findIndex(c => numericCols.includes(c.id));
        const leadingSpan = firstMetricIdx > 0 ? firstMetricIdx : 1;
        const pdfBody = [];
        const MAX_SAFE_PDF_ROWSPAN = 14;

        rowsForPdf.forEach(r => {
          if (r.isGrandTotal) {
            if (firstMetricIdx > 0) {
              const cells = [{ content: r.district || 'Grand Total', colSpan: leadingSpan, styles: { halign: 'center', fontStyle: 'bold', fillColor: [252, 213, 180], textColor: [0, 0, 0] } }];
              activeCols.slice(firstMetricIdx).forEach(c => {
                cells.push({ content: numericCols.includes(c.id) ? String(r[c.id] ?? '') : '', styles: { halign: 'center', fontStyle: 'bold', fillColor: [252, 213, 180], textColor: [0, 0, 0] } });
              });
              pdfBody.push(cells);
            } else {
              pdfBody.push(activeCols.map(c => ({ content: c.id === 'district' ? (r.district || 'Grand Total') : (numericCols.includes(c.id) ? String(r[c.id] ?? '') : ''), styles: { halign: 'center', fontStyle: 'bold', fillColor: [252, 213, 180], textColor: [0, 0, 0] } })));
            }
          } else if (r.isSubtotal) {
            if (firstMetricIdx > 0) {
              const cells = [{ content: r.district, colSpan: leadingSpan, styles: { halign: 'left', fontStyle: 'bold', fillColor: [217, 217, 217], textColor: [0, 0, 0] } }];
              activeCols.slice(firstMetricIdx).forEach(c => {
                cells.push({ content: numericCols.includes(c.id) ? String(r[c.id] ?? '') : '', styles: { halign: 'center', fontStyle: 'bold', fillColor: [217, 217, 217], textColor: [0, 0, 0] } });
              });
              pdfBody.push(cells);
            } else {
              pdfBody.push(activeCols.map(c => ({ content: c.id === 'district' ? r.district : (numericCols.includes(c.id) ? String(r[c.id] ?? '') : ''), styles: { halign: 'center', fontStyle: 'bold', fillColor: [217, 217, 217], textColor: [0, 0, 0] } })));
            }
          } else {
            const isVerticalMode = fmVehicleTab === 'summary';
            const distSpan = r.districtRowSpan || 1;
            const transSpan = isVerticalMode ? (r.transporterRowSpan || 1) : 1;
            const isFirstTrans = isVerticalMode ? Boolean(r.isFirstInTransporter) : true;
            const isLastTrans = isVerticalMode ? Boolean(r.isLastInTransporter) : true;
            const rowCells = [];

            activeCols.forEach(c => {
              const isNum = numericCols.includes(c.id) || c.id === 'srNo';
              if (c.id === 'srNo' || c.id === 'district') {
                const textVal = c.id === 'srNo' ? String(r.districtSr ?? '') : String(r.district ?? '');
                if (distSpan > 1 && distSpan <= MAX_SAFE_PDF_ROWSPAN) {
                  if (!r.isFirstInDistrict) return;
                  rowCells.push({
                    content: textVal,
                    rowSpan: distSpan,
                    styles: { halign: isNum ? 'center' : 'left', valign: 'middle', fontStyle: 'bold' }
                  });
                } else if (distSpan > MAX_SAFE_PDF_ROWSPAN) {
                  rowCells.push({
                    content: r.isFirstInDistrict ? textVal : '',
                    styles: {
                      halign: isNum ? 'center' : 'left',
                      fontStyle: 'bold',
                      lineWidth: { top: r.isFirstInDistrict ? 0.1 : 0, bottom: r.isLastInDistrict ? 0.1 : 0, left: 0.1, right: 0.1 }
                    }
                  });
                } else {
                  rowCells.push({ content: textVal, styles: { halign: isNum ? 'center' : 'left', fontStyle: 'bold' } });
                }
                return;
              }

              if (c.id === 'usedVehiclesWithCount' || c.id === 'unusedVehiclesList') {
                rowCells.push({ content: String(r[c.id] ?? ''), styles: { halign: 'left' } });
                return;
              }

              if (transSpan > 1 && transSpan <= MAX_SAFE_PDF_ROWSPAN) {
                if (!isFirstTrans) return;
                rowCells.push({
                  content: String(r[c.id] ?? ''),
                  rowSpan: transSpan,
                  styles: { halign: isNum ? 'center' : 'left', valign: 'middle' }
                });
              } else if (transSpan > MAX_SAFE_PDF_ROWSPAN) {
                rowCells.push({
                  content: isFirstTrans ? String(r[c.id] ?? '') : '',
                  styles: {
                    halign: isNum ? 'center' : 'left',
                    lineWidth: { top: isFirstTrans ? 0.1 : 0, bottom: isLastTrans ? 0.1 : 0, left: 0.1, right: 0.1 }
                  }
                });
              } else {
                rowCells.push({ content: String(r[c.id] ?? ''), styles: { halign: isNum ? 'center' : 'left' } });
              }
            });
            pdfBody.push(rowCells);
          }
        });

        const colStyles = {};
        activeCols.forEach((c, idx) => {
          if (c.id === 'srNo') colStyles[idx] = { halign: 'center', cellWidth: 10 };
          else if (numericCols.includes(c.id)) colStyles[idx] = { halign: 'center' };
        });

        autoTable(doc, {
          head: [activeCols.map(c => c.label)],
          body: pdfBody,
          startY: 35,
          theme: 'grid',
          styles: { fontSize: fmVehicleTab === 'count-summary' ? 8 : 6.5, cellPadding: fmVehicleTab === 'count-summary' ? 2 : 1.5, textColor: [0, 0, 0], lineColor: [0, 0, 0], lineWidth: 0.1, overflow: 'linebreak' },
          headStyles: { fillColor: [180, 198, 231], textColor: [15, 23, 42], fontStyle: 'bold', halign: 'center', valign: 'middle' },
          columnStyles: colStyles,
          margin: { left: 6, right: 6, top: 10, bottom: 15 },
          didDrawPage: drawWatermarkAndFooter
        });
      } else {
        const activeCols = (visibleColumns && visibleColumns.length > 0) ? visibleColumns : DEFAULT_FM_VEHICLE_DETAIL_CONFIG.filter(c => c.visible !== false);
        const groupedDetailRows = buildFmVehicleDetailGroupedRows(statusFiltered);
        const pdfBody = [];
        groupedDetailRows.forEach(r => {
          if (r.isSubtotal) {
            const fillColor = r.isGrandTotal ? [252, 213, 180] : [217, 217, 217];
            if (activeCols.length > 1) {
              pdfBody.push([
                {
                  content: r.district,
                  colSpan: activeCols.length - 1,
                  styles: { halign: r.isGrandTotal ? 'center' : 'left', fontStyle: 'bold', fillColor, textColor: [0, 0, 0] }
                },
                {
                  content: r.vehicleCountLabel,
                  styles: { halign: 'center', fontStyle: 'bold', fillColor, textColor: [0, 0, 0] }
                }
              ]);
            } else {
              pdfBody.push([{ content: `${r.district} (${r.vehicleCountLabel})`, styles: { halign: 'left', fontStyle: 'bold', fillColor, textColor: [0, 0, 0] } }]);
            }
          } else {
            pdfBody.push(
              activeCols.map(c => {
                const val = c.id === 'srNo' ? String(r.srNo) : String(r[c.id] ?? '');
                const isCenter = ['srNo', 'ro4OwnBranchTrips', 'ro4TotalTrips', 'capacityMt'].includes(c.id);
                const cellStyle = { halign: isCenter ? 'center' : 'left' };
                if (c.id === 'usageStatus') {
                  cellStyle.textColor = r.usageStatus === 'Unused in RO4' ? [220, 38, 38] : (r.usageStatus === 'Used in RO4' ? [5, 150, 105] : [217, 119, 6]);
                  cellStyle.fontStyle = 'bold';
                }
                return { content: val, styles: cellStyle };
              })
            );
          }
        });

        autoTable(doc, {
          head: [activeCols.map(c => c.label)],
          body: pdfBody,
          startY: 35,
          theme: 'grid',
          styles: { fontSize: fmVehicleTab === 'count-summary' ? 8 : 6.5, cellPadding: fmVehicleTab === 'count-summary' ? 2 : 1.5, textColor: [0, 0, 0], lineColor: [0, 0, 0], lineWidth: 0.1, overflow: 'linebreak' },
          headStyles: { fillColor: [180, 198, 231], textColor: [15, 23, 42], fontStyle: 'bold', halign: 'center', valign: 'middle' },
          margin: { left: 6, right: 6, top: 10, bottom: 15 },
          didDrawPage: drawWatermarkAndFooter
        });
      }

      doc.save(`GSCSCL_${(reportTitle || 'First_Mile_Vehicle_Registered').replace(/[^a-z0-9]/gi, '_')}.pdf`);
      return;
    }

    if (activeReport === 'lifting-report' && liftingTab === 'commodity') {
      const { rows } = calculateLiftingCommoditySummary(filteredLiftingData);
      const activeCols = visibleColumns && visibleColumns.length > 0 ? visibleColumns : DEFAULT_LIFTING_COMMODITY_CONFIG;
      const pdfBody = [];
      rows.forEach(r => {
        if (r.isGrandTotal) {
          pdfBody.push(activeCols.map(c => ({
            content: c.id === 'district' ? 'Grand Total' : (c.id === 'commodity' ? '' : (c.id === 'sumQty' ? Number(r.sumQty).toFixed(4) : String(r[c.id] ?? 0))),
            styles: { halign: ['refCount', 'sumQty', 'startPhotoCount', 'endPhotoCount'].includes(c.id) ? 'center' : 'left', fontStyle: 'bold', fillColor: [252, 213, 180], textColor: [0, 0, 0] }
          })));
        } else if (r.isSubtotal) {
          pdfBody.push(activeCols.map(c => ({
            content: c.id === 'district' ? r.district : (c.id === 'commodity' ? '' : (c.id === 'sumQty' ? Number(r.sumQty).toFixed(4) : String(r[c.id] ?? 0))),
            styles: { halign: ['refCount', 'sumQty', 'startPhotoCount', 'endPhotoCount'].includes(c.id) ? 'center' : 'left', fontStyle: 'bold', fillColor: [217, 217, 217], textColor: [0, 0, 0] }
          })));
        } else {
          pdfBody.push(activeCols.map(c => ({
            content: c.id === 'district' ? (r.displayDistrict || '') : (c.id === 'commodity' ? r.commodity : (c.id === 'sumQty' ? Number(r.sumQty).toFixed(4) : String(r[c.id] ?? 0))),
            styles: { halign: ['refCount', 'sumQty', 'startPhotoCount', 'endPhotoCount'].includes(c.id) ? 'center' : 'left' }
          })));
        }
      });

      const colStyles = {};
      activeCols.forEach((c, idx) => {
        if (['refCount', 'sumQty', 'startPhotoCount', 'endPhotoCount'].includes(c.id)) {
          colStyles[idx] = { halign: 'center' };
        }
      });

      autoTable(doc, {
        head: [activeCols.map(c => c.label)],
        body: pdfBody,
        startY: 35,
        theme: 'grid',
        styles: { fontSize: 8, cellPadding: 2, textColor: [0, 0, 0], lineColor: [0, 0, 0], lineWidth: 0.1 },
        headStyles: { fillColor: [180, 198, 231], textColor: [15, 23, 42], fontStyle: 'bold', halign: 'center', valign: 'middle' },
        columnStyles: colStyles,
        margin: { left: 8, right: 8, top: 10, bottom: 15 },
        didDrawPage: function (data) {
          doc.setGState(new doc.GState({ opacity: 0.15 }));
          doc.setFontSize(80);
          doc.setTextColor(150, 150, 150);
          doc.setFont("helvetica", "bold");
          const companyTitleStr = localStorage.getItem('companyTitle');
          const defaultWatermark = companyTitleStr === null ? "FarEye" : (companyTitleStr ? companyTitleStr.split(' ')[0] : "");
          if (defaultWatermark.trim() !== '') {
            const textWidth = doc.getTextWidth(defaultWatermark);
            const x = (pageWidth - textWidth) / 2;
            const y = pageHeight / 2;
            doc.text(defaultWatermark, x, y);
          }
          doc.setGState(new doc.GState({ opacity: 1.0 }));

          doc.setLineWidth(0.5);
          doc.setDrawColor(200, 200, 200);
          doc.line(14, pageHeight - 15, pageWidth - 14, pageHeight - 15);
          doc.setFontSize(10);
          doc.setFont("helvetica", "normal");
          doc.setTextColor(100, 100, 100);
          doc.text("Page " + data.pageNumber, pageWidth - 14, pageHeight - 10, { align: 'right' });
        }
      });
      doc.save(`GSCSCL_${(reportTitle || 'Lifting_Report_Commodity_Wise_Summary').replace(/[^a-z0-9]/gi, '_')}.pdf`);
      return;
    }

    if (activeReport === 'last-mile-epod' && lastMileEpodTab === 'dc-summary') {
      const { rows } = calculateLastMileDcSummary(filteredLastMileData);
      const activeCols = visibleColumns && visibleColumns.length > 0 ? visibleColumns : DEFAULT_LAST_MILE_DC_SUMMARY_CONFIG;
      const pdfBody = [];
      const metricCols = ['tripCreated', 'dcNumber', 'epod', 'endTrip'];
      const firstMetricIndex = activeCols.findIndex(c => metricCols.includes(c.id));
      const leadingColSpan = firstMetricIndex > 0 ? firstMetricIndex : (firstMetricIndex === -1 ? activeCols.length : 1);

      let sr = 1;
      rows.forEach(r => {
        if (r.isGrandTotal) {
          if (firstMetricIndex > 0) {
            const cells = [
              { content: 'Grand Total', colSpan: leadingColSpan, styles: { halign: 'center', fontStyle: 'bold', fillColor: [252, 213, 180], textColor: [0, 0, 0] } }
            ];
            activeCols.slice(firstMetricIndex).forEach(c => {
              cells.push({ content: String(r[c.id] ?? ''), styles: { halign: 'center', fontStyle: 'bold', fillColor: [252, 213, 180], textColor: [0, 0, 0] } });
            });
            pdfBody.push(cells);
          } else {
            pdfBody.push(activeCols.map(c => ({
              content: c.id === 'district' ? 'Grand Total' : (metricCols.includes(c.id) ? String(r[c.id] ?? '') : ''),
              styles: { halign: 'center', fontStyle: 'bold', fillColor: [252, 213, 180], textColor: [0, 0, 0] }
            })));
          }
        } else if (r.isSubtotal) {
          if (firstMetricIndex > 0) {
            const cells = [
              { content: r.district, colSpan: leadingColSpan, styles: { halign: 'left', fontStyle: 'bold', fillColor: [217, 217, 217], textColor: [0, 0, 0] } }
            ];
            activeCols.slice(firstMetricIndex).forEach(c => {
              cells.push({ content: String(r[c.id] ?? ''), styles: { halign: 'center', fontStyle: 'bold', fillColor: [217, 217, 217], textColor: [0, 0, 0] } });
            });
            pdfBody.push(cells);
          } else {
            pdfBody.push(activeCols.map(c => ({
              content: c.id === 'district' ? r.district : (metricCols.includes(c.id) ? String(r[c.id] ?? '') : ''),
              styles: { halign: c.id === 'district' ? 'left' : 'center', fontStyle: 'bold', fillColor: [217, 217, 217], textColor: [0, 0, 0] }
            })));
          }
        } else {
          const currentSr = sr++;
          pdfBody.push(activeCols.map(c => {
            if (c.id === 'srNo') return String(currentSr);
            if (c.id === 'district') return r.district || '';
            if (c.id === 'godown') return r.godown || r.godownName || '';
            if (c.id === 'transporter') return r.transporter || r.transporterName || '';
            if (metricCols.includes(c.id)) return String(r[c.id] ?? 0);
            return String(r[c.id] ?? '');
          }));
        }
      });

      const colStyles = {};
      activeCols.forEach((c, idx) => {
        if (c.id === 'srNo') colStyles[idx] = { halign: 'center', cellWidth: 15 };
        else if (metricCols.includes(c.id)) colStyles[idx] = { halign: 'center' };
      });

      autoTable(doc, {
        head: [activeCols.map(c => c.label)],
        body: pdfBody,
        startY: 35,
        theme: 'grid',
        styles: { fontSize: 8, cellPadding: 2, textColor: [0, 0, 0], lineColor: [0, 0, 0], lineWidth: 0.1 },
        headStyles: { fillColor: [180, 198, 231], textColor: [15, 23, 42], fontStyle: 'bold', halign: 'center', valign: 'middle' },
        columnStyles: colStyles,
        margin: { left: 8, right: 8, top: 10, bottom: 15 },
        didDrawPage: function (data) {
          const pWidth = data.doc ? data.doc.internal.pageSize.getWidth() : pageWidth;
          const pHeight = data.doc ? data.doc.internal.pageSize.getHeight() : pageHeight;
          doc.setGState(new doc.GState({ opacity: 0.15 }));
          doc.setFontSize(80);
          doc.setTextColor(150, 150, 150);
          doc.setFont("helvetica", "bold");
          const companyTitleStr = localStorage.getItem('companyTitle');
          const defaultWatermark = companyTitleStr === null ? "FarEye" : (companyTitleStr ? companyTitleStr.split(' ')[0] : "");
          if (defaultWatermark.trim() !== '') {
            const textWidth = doc.getTextWidth(defaultWatermark);
            const x = (pWidth - textWidth) / 2;
            const y = pHeight / 2;
            doc.text(defaultWatermark, x, y);
          }
          doc.setGState(new doc.GState({ opacity: 1.0 }));

          doc.setLineWidth(0.5);
          doc.setDrawColor(200, 200, 200);
          doc.line(14, pHeight - 15, pWidth - 14, pHeight - 15);
          doc.setFontSize(10);
          doc.setFont("helvetica", "normal");
          doc.setTextColor(100, 100, 100);
          doc.text("Page " + data.pageNumber, pWidth - 14, pHeight - 10, { align: 'right' });
        }
      });

      const safeTitle = (reportTitle || 'Last_Mile_DC_Wise_Summary').replace(/[^a-z0-9]/gi, '_');
      doc.save(`GSCSCL_${safeTitle}.pdf`);
      return;
    }

    if (activeReport === 'last-mile-epod' && (lastMileEpodTab === 'trips-summary' || lastMileEpodTab === 'dc-summary')) {
      if (activeReport !== 'lifting-report' && filteredLastMileData.length === 0) return;
    } else if (activeReport === 'lifting-report' && liftingTab === 'commodity') {
      if (filteredLiftingData.length === 0) return;
    }
    if (activeReport === 'last-mile-epod' && lastMileEpodTab === 'trips-summary') {
      const { rows } = calculateLastMileGodownTrips(filteredLastMileData);
      const activeCols = visibleColumns && visibleColumns.length > 0 ? visibleColumns : DEFAULT_LAST_MILE_TRIPS_SUMMARY_CONFIG;
      const pdfBody = [];
      const metricCols = ['totalTrips', 'activeTrips', 'closedTrips'];
      const firstMetricIndex = activeCols.findIndex(c => metricCols.includes(c.id));
      const leadingColSpan = firstMetricIndex > 0 ? firstMetricIndex : (firstMetricIndex === -1 ? activeCols.length : 1);

      let sr = 1;
      rows.forEach(r => {
        if (r.isGrandTotal) {
          if (firstMetricIndex > 0) {
            const cells = [
              { content: 'Grand Total', colSpan: leadingColSpan, styles: { halign: 'center', fontStyle: 'bold', fillColor: [252, 213, 180], textColor: [0, 0, 0] } }
            ];
            activeCols.slice(firstMetricIndex).forEach(c => {
              cells.push({ content: String(r[c.id] ?? ''), styles: { halign: 'center', fontStyle: 'bold', fillColor: [252, 213, 180], textColor: [0, 0, 0] } });
            });
            pdfBody.push(cells);
          } else {
            pdfBody.push(activeCols.map(c => ({
              content: c.id === 'district' ? 'Grand Total' : (metricCols.includes(c.id) ? String(r[c.id] ?? '') : ''),
              styles: { halign: 'center', fontStyle: 'bold', fillColor: [252, 213, 180], textColor: [0, 0, 0] }
            })));
          }
        } else if (r.isSubtotal) {
          const subLabel = r.district + (r.godownSumTotal !== undefined && r.godownSumTotal !== r.totalTrips ? ` (Distinct: ${r.totalTrips} | Godowns Sum: ${r.godownSumTotal})` : '');
          if (firstMetricIndex > 0) {
            const cells = [
              { content: subLabel, colSpan: leadingColSpan, styles: { halign: 'left', fontStyle: 'bold', fillColor: [217, 217, 217], textColor: [0, 0, 0] } }
            ];
            activeCols.slice(firstMetricIndex).forEach(c => {
              cells.push({ content: String(r[c.id] ?? ''), styles: { halign: 'center', fontStyle: 'bold', fillColor: [217, 217, 217], textColor: [0, 0, 0] } });
            });
            pdfBody.push(cells);
          } else {
            pdfBody.push(activeCols.map(c => ({
              content: c.id === 'district' ? subLabel : (metricCols.includes(c.id) ? String(r[c.id] ?? '') : ''),
              styles: { halign: c.id === 'district' ? 'left' : 'center', fontStyle: 'bold', fillColor: [217, 217, 217], textColor: [0, 0, 0] }
            })));
          }
        } else {
          const currentSr = sr++;
          pdfBody.push(activeCols.map(c => {
            if (c.id === 'srNo') return String(currentSr);
            if (c.id === 'district') return r.district || '';
            if (c.id === 'godownName') return r.godownName || '';
            if (metricCols.includes(c.id)) return String(r[c.id] ?? 0);
            return String(r[c.id] ?? '');
          }));
        }
      });

      const colStyles = {};
      activeCols.forEach((c, idx) => {
        if (c.id === 'srNo') colStyles[idx] = { halign: 'center', cellWidth: 15 };
        else if (metricCols.includes(c.id)) colStyles[idx] = { halign: 'center' };
      });

      autoTable(doc, {
        head: [activeCols.map(c => c.label)],
        body: pdfBody,
        startY: 35,
        theme: 'grid',
        styles: { fontSize: 8, cellPadding: 2, textColor: [0, 0, 0], lineColor: [0, 0, 0], lineWidth: 0.1 },
        headStyles: { fillColor: [180, 198, 231], textColor: [15, 23, 42], fontStyle: 'bold', halign: 'center', valign: 'middle' },
        columnStyles: colStyles,
        margin: { left: 8, right: 8, top: 10, bottom: 15 },
        didDrawPage: function (data) {
          const pWidth = data.doc ? data.doc.internal.pageSize.getWidth() : pageWidth;
          const pHeight = data.doc ? data.doc.internal.pageSize.getHeight() : pageHeight;
          doc.setGState(new doc.GState({ opacity: 0.15 }));
          doc.setFontSize(80);
          doc.setTextColor(150, 150, 150);
          doc.setFont("helvetica", "bold");
          const companyTitleStr = localStorage.getItem('companyTitle');
          const defaultWatermark = companyTitleStr === null ? "FarEye" : (companyTitleStr ? companyTitleStr.split(' ')[0] : "");
          if (defaultWatermark.trim() !== '') {
            const textWidth = doc.getTextWidth(defaultWatermark);
            const x = (pWidth - textWidth) / 2;
            const y = pHeight / 2;
            doc.text(defaultWatermark, x, y);
          }
          doc.setGState(new doc.GState({ opacity: 1.0 }));

          doc.setLineWidth(0.5);
          doc.setDrawColor(200, 200, 200);
          doc.line(14, pHeight - 15, pWidth - 14, pHeight - 15);
          doc.setFontSize(10);
          doc.setFont("helvetica", "normal");
          doc.setTextColor(100, 100, 100);
          doc.text("Page " + data.pageNumber, pWidth - 14, pHeight - 10, { align: 'right' });
        }
      });

      const safeTitle = (reportTitle || 'Last_Mile_Godown_Trip_Summary').replace(/[^a-z0-9]/gi, '_');
      doc.save(`GSCSCL_${safeTitle}.pdf`);
      return;
    }

    let headConfig = [visibleColumns.map(col => col.label)];
    if (activeReport === 'weighbridge-report') {
       headConfig = [
          [
             { content: 'District', styles: { halign: 'center', fillColor: [180, 198, 231], textColor: [0,0,0], fontStyle: 'bold' } },
             { content: 'Destination Godown', styles: { halign: 'center', fillColor: [180, 198, 231], textColor: [0,0,0], fontStyle: 'bold' } },
             { content: 'Weighbridge Vendor', styles: { halign: 'center', fillColor: [180, 198, 231], textColor: [0,0,0], fontStyle: 'bold' } },
             { content: 'Total EPOD', styles: { halign: 'center', fillColor: [180, 198, 231], textColor: [0,0,0], fontStyle: 'bold' } },
             { content: 'Total Weighbridge Used', styles: { halign: 'center', fillColor: [180, 198, 231], textColor: [0,0,0], fontStyle: 'bold' } }
          ]
       ];
     }

    if (activeReport === 'lifting-report') {
      const unitsRow = visibleColumns.map(col => {
         if (['srNo', 'district'].includes(col.id)) return '';
         if (col.id === 'liftedQty') return 'Qty (MT)';
         if (col.id.toLowerCase().includes('percent')) return '%';
         return 'Nos.';
      });
      const lettersRow = visibleColumns.map((col, index) => {
         if (index === 0) return '';
         return String.fromCharCode(64 + index); // 1=A, 2=B
      });
      headConfig = [
        visibleColumns.map(col => col.label),
        unitsRow,
        lettersRow
      ];
    }

    const tableRows = [];
    const maxLifted = activeReport === 'lifting-report' ? Math.max(...displayData.filter(r => !r.isSubtotal).map(r => r.liftedQty || 0), 1) : 1;
    
    const pdfData = activeReport === 'last-mile-commodity' ? displayData.filter(row => !row.isSubtotal) : displayData;
    
    const lrMergeCols = ['district', 'lrNo', 'distance', 'tripCount'];
    const refMergeCols = ['refNo', 'transporterName', 'fpsAreaId', 'fpsId', 'fpsName'];
    const lrMergeColIndices = lrMergeCols.map(id => visibleColumns.findIndex(c => c.id === id)).filter(idx => idx !== -1);
    const refMergeColIndices = refMergeCols.map(id => visibleColumns.findIndex(c => c.id === id)).filter(idx => idx !== -1);

    let prevLrNo = null;
    let prevRefNo = null;
    let prevRoId = null;
    let prevRoNumber = null;

    let i = 0;
    while (i < pdfData.length) {
      const row = pdfData[i];
      if (row.isSubtotal) {
        let fillColor = row.isGrandTotal ? [252, 213, 180] : [217, 217, 217];
          if (activeReport === 'weighbridge-report' && row.isGrandTotal) {
             fillColor = [180, 198, 231]; // Light blue for grand total in weighbridge
          }
        const fontSize = row.isGrandTotal ? 11 : 9;
        
        const subtotalCols = ['trips', 'deliveryChallan', 'totalTps', 'epodComplete', 'epodPending', 'epodPendingPercent', 'vehicleAssigned', 'dosTpCreated', 'manualTpCreated', 'tpsGenerated', 'liftedQty', 'tripsTracked', 'untracked', 'epodDriver', 'pendingEpodDriver', 'percentEpodDriver', 'epodManager', 'pendingEpodManager', 'percentEpodManager', 'tripCount', 'netWeight', 'remarks', 'epodStatus', 'weighbridgeUsed', 'totalTrips', 'matched', 'mismatched', 'missing', 'quantity', 'No. of Bags/ Tin/Carton/Pouch', 'Bag/Tin/Carton/Pouch weight (in Kg)', 'distance', 'targetQty', 'finalQty'];
        const firstNumericIndex = visibleColumns.findIndex(c => subtotalCols.includes(c.id));
        const subtotalContent = [];

        if (firstNumericIndex === -1 || visibleColumns.length === 1) {
           subtotalContent.push({ 
              content: row.district, 
              colSpan: visibleColumns.length, 
              styles: { halign: 'left', fillColor: fillColor, textColor: [0, 0, 0], fontStyle: 'bold', fontSize: fontSize } 
           });
        } else {
           if (firstNumericIndex > 0) {
              subtotalContent.push({ 
                 content: row.district, 
                 colSpan: firstNumericIndex, 
                 styles: { halign: 'left', fillColor: fillColor, textColor: [0, 0, 0], fontStyle: 'bold', fontSize: fontSize } 
              });
           }
           
           for (let j = firstNumericIndex; j < visibleColumns.length; j++) {
             const col = visibleColumns[j];
             if (subtotalCols.includes(col.id)) {
               subtotalContent.push({ 
                 content: row[col.id] !== undefined ? String(row[col.id]) : '', 
                 styles: { halign: 'center', fillColor: fillColor, textColor: [0, 0, 0], fontStyle: 'bold', fontSize: fontSize + 1 } 
               });
             } else {
               subtotalContent.push({ 
                 content: '', 
                 styles: { fillColor: fillColor } 
               });
             }
           }
        }
        
        tableRows.push(subtotalContent);
        i++;
      } else {
        let sameRoDistrict = (activeReport === 'ro-allocation-dsm' && roTab === 'grouped' && row.district && row.district === prevDistrict);
        let sameRoId = (sameRoDistrict && row.roId === prevRoId);
        let sameRoNumber = (sameRoId && row.roNumber === prevRoNumber);
        let sameRoRef = (activeReport === 'ro-allocation-dsm' && roTab === 'grouped' && row.refNo && row.refNo === prevRefNo && row.roNumber === prevRoNumber);
        let sameLr = (activeReport === 'last-mile-commodity' && row.lrNo && row.lrNo === prevLrNo);
        let sameRef = (sameLr && row.refNo && row.refNo === prevRefNo);
        
        const rowData = visibleColumns.map((col, colIdx) => {
          if (activeReport === 'last-mile-commodity' || activeReport === 'ro-allocation-dsm') {
                          if (row.isSubtotal) {
                if (col.id === 'district') return row.district;
                if (col.id === 'roId') return row.roId;
                if (col.id === 'targetQty') return Number(row.targetQty).toFixed(4);
                if (col.id === 'finalQty') return Number(row.finalQty).toFixed(4);
                return '';
            }
            if (activeReport === 'ro-allocation-dsm') {
                if (col.id === 'district' && sameRoDistrict) return '';
                if ((col.id === 'refNo' || col.id === 'destLoc' || col.id === 'targetQty') && sameRoRef) return '';
            }
            if (sameLr && lrMergeColIndices.includes(colIdx)) return '';
              if (sameRef && refMergeColIndices.includes(colIdx)) return '';
          }
          
          let val = row[col.id];
          if (val === undefined || val === null) return '';
          if (col.id === 'liftedQty' && typeof val === 'number') {
            const ratio = val / maxLifted;
            const r = Math.round(248 + (99 - 248) * ratio);
            const g = Math.round(105 + (190 - 105) * ratio);
            const b = Math.round(107 + (123 - 107) * ratio);
            return {
               content: val.toFixed(2),
               styles: { fillColor: [r, g, b], textColor: [0, 0, 0], halign: 'center' }
            };
          }
          
          const numericColsList = ['trips', 'deliveryChallan', 'epodComplete', 'epodPending', 'epodPendingPercent', 'vehicleAssigned', 'dosTpCreated', 'manualTpCreated', 'tpsGenerated', 'totalTps', 'liftedQty', 'tripsTracked', 'untracked', 'epodDriver', 'pendingEpodDriver', 'percentEpodDriver', 'epodManager', 'pendingEpodManager', 'percentEpodManager', 'epodStatus', 'weighbridgeUsed', 'hrs', 'tripCount', 'netWeight'];
          
          if (numericColsList.includes(col.id)) {
              return {
                 content: String(val),
                 styles: { halign: 'center' }
              };
          }
          
          return String(val);
        });
        tableRows.push(rowData);
        
        prevLrNo = row.lrNo;
        prevRefNo = row.refNo;
      prevRoId = row.roId;
      prevRoNumber = row.roNumber;
        i++;
      }
    }

    const columnStyles = {};
    const numericColsList = ['trips', 'deliveryChallan', 'epodComplete', 'epodPending', 'epodPendingPercent', 'vehicleAssigned', 'dosTpCreated', 'manualTpCreated', 'tpsGenerated', 'totalTps', 'liftedQty', 'tripsTracked', 'untracked', 'epodDriver', 'pendingEpodDriver', 'percentEpodDriver', 'epodManager', 'pendingEpodManager', 'percentEpodManager', 'epodStatus', 'weighbridgeUsed', 'hrs', 'tripCount', 'netWeight'];
    visibleColumns.forEach((c, index) => {
      if (numericColsList.includes(c.id)) {
         columnStyles[index] = { halign: 'center' };
      }
    });

    // Dynamic responsive font and padding calculation
    const numCols = visibleColumns.length;
    let baseFontSize = 7.5;
    let basePadding = 1.5;
    if (orientation === 'portrait') {
      if (numCols > 10) {
        baseFontSize = 5.5;
        basePadding = 0.8;
      } else if (numCols > 7) {
        baseFontSize = 6.5;
        basePadding = 1.0;
      } else {
        baseFontSize = 7.5;
        basePadding = 1.5;
      }
    } else {
      if (numCols > 12) {
        baseFontSize = 6.5;
        basePadding = 1.0;
      } else if (numCols > 8) {
        baseFontSize = 7.5;
        basePadding = 1.5;
      } else {
        baseFontSize = 8.5;
        basePadding = 2.0;
      }
    }

    if (activeReport !== 'vehicle-assigned') {
      autoTable(doc, {
            head: headConfig,
            body: tableRows,
            startY: 34,
            styles: { fontSize: baseFontSize, cellPadding: basePadding, textColor: [50, 50, 50], lineColor: [0, 0, 0], lineWidth: 0.1, overflow: 'linebreak' },
            headStyles: { fillColor: [180, 198, 231], textColor: [15, 23, 42], fontStyle: 'bold', halign: 'center', valign: 'middle', fontSize: baseFontSize },
            columnStyles: columnStyles,
            margin: { left: 8, right: 8, top: 10, bottom: 15 },
            didDrawPage: function (data) {
              // Draw Watermark ON TOP of the table using opacity
              doc.setGState(new doc.GState({ opacity: 0.15 }));
              doc.setFontSize(80);
              doc.setTextColor(150, 150, 150);
              doc.setFont("helvetica", "bold");
              
              const companyTitleStr = localStorage.getItem('companyTitle');
              // Use first word of the title for watermark, or full title if it's short.
              const defaultWatermark = companyTitleStr === null ? "FarEye" : (companyTitleStr ? companyTitleStr.split(' ')[0] : "");
              
              if (defaultWatermark.trim() !== '') {
                  const textWidth = doc.getTextWidth(defaultWatermark);
                  const x = (pageWidth - textWidth) / 2;
                  const y = pageHeight / 2;
                  
                  doc.text(defaultWatermark, x, y);
              }
              doc.setGState(new doc.GState({ opacity: 1.0 })); // Reset opacity
              
              // Footer: Page Number
              doc.setLineWidth(0.5);
              doc.setDrawColor(200, 200, 200);
              doc.line(8, pageHeight - 12, pageWidth - 8, pageHeight - 12);
              
              doc.setFontSize(9);
              doc.setFont("helvetica", "normal");
              doc.setTextColor(100, 100, 100);
              const str = "Page " + data.pageNumber;
              doc.text(str, pageWidth - 8, pageHeight - 8, { align: 'right' });
            }
          });
    }

    if (activeReport === 'lifting-report') {
      const gt = displayData.find(r => r.isGrandTotal);
      if (gt) {
        const summaryData = [
          ["Vehicle Assign", gt.vehicleAssigned || 0, "Anna Darpan TP Created", gt.dosTpCreated || 0],
          ["Lifted Quantity (MT)", typeof gt.liftedQty === 'number' ? gt.liftedQty.toFixed(2) : (gt.liftedQty || 0), "Manual TP Created", gt.manualTpCreated || 0],
          ["Total TP Created", gt.tpsGenerated || 0, "EPOD Pending", gt.pendingEpodManager || 0]
        ];

        doc.setFontSize(11);
        doc.setTextColor(255, 0, 0);
        doc.setFont("helvetica", "bold");
        doc.text("Summary :-", 14, doc.lastAutoTable.finalY + 8);

        autoTable(doc, {
          body: summaryData,
          startY: doc.lastAutoTable.finalY + 10,
          styles: { fontSize: 9, cellPadding: 2, textColor: [0, 0, 0], lineColor: [255, 0, 0], lineWidth: 0.5, fillColor: [230, 230, 230] },
          columnStyles: {
            0: { fontStyle: 'bold', halign: 'left', cellWidth: 40 },
            1: { halign: 'center', fontStyle: 'bold', cellWidth: 20 },
            2: { fontStyle: 'bold', halign: 'left', cellWidth: 40 },
            3: { halign: 'center', fontStyle: 'bold', cellWidth: 20 }
          },
          margin: { left: 14 }
        });
      }
    }

    else if (activeReport === 'vehicle-assigned') {
      const { dates, pivot } = calculateVehicleAssignedPivot(displayData);
      
      const minDate = dates.length > 0 ? dates[0] : '';
      const maxDate = dates.length > 0 ? dates[dates.length - 1] : '';
      
      const mainTitleRow = [{
         content: `First Mile - Vehicle Assignment TP Report ${minDate} to ${maxDate}`,
         colSpan: dates.length + 3,
         styles: { halign: 'center', fillColor: [218, 238, 243], textColor: [0, 0, 0], fontStyle: 'bold', fontSize: 11 }
      }];
      
      const pivotHeaders = ["Sr. No.", "District", ...dates, "Grand Total"];
      const pivotBody = Object.keys(pivot).filter(d => d !== 'Grand Total').sort().map((district, index) => {
         const row = [index + 1, district];
         let districtTotal = 0;
         dates.forEach(date => {
            const val = pivot[district][date] || 0;
            row.push(val === 0 ? 0 : val);
            districtTotal += val;
         });
         row.push(districtTotal);
         return row;
      });
      
      const grandTotalRow = ["", "Grand Total"];
      let absoluteTotal = 0;
      dates.forEach(date => {
         const colTotal = pivot['Grand Total'][date] || 0;
         grandTotalRow.push(colTotal);
         absoluteTotal += colTotal;
      });
      grandTotalRow.push(absoluteTotal);
      
      const startYPivot = doc.lastAutoTable ? doc.lastAutoTable.finalY + 15 : 37;
      autoTable(doc, {
        head: [mainTitleRow, pivotHeaders],
        body: pivotBody,
        foot: [grandTotalRow],
        startY: startYPivot,
        theme: 'grid',
        styles: { 
           fontSize: 8, 
           textColor: [0, 0, 0], 
           lineColor: [0, 0, 0], 
           lineWidth: 0.1,
           halign: 'right'
        },
        headStyles: { 
           fillColor: [253, 233, 217], 
           textColor: [0, 0, 0], 
           fontStyle: 'bold', 
           halign: 'center' 
        },
        footStyles: { 
           fillColor: [253, 233, 217], 
           textColor: [0, 0, 0], 
           fontStyle: 'bold' 
        },
        columnStyles: {
           0: { fontStyle: 'bold', fillColor: [253, 233, 217], halign: 'left' }
        },
        didDrawPage: function (data) {
          doc.setGState(new doc.GState({ opacity: 0.15 }));
          doc.setFontSize(80);
          doc.setTextColor(150, 150, 150);
          doc.setFont("helvetica", "bold");
          
          const companyTitleStr = localStorage.getItem('companyTitle');
          const defaultWatermark = companyTitleStr === null ? "FarEye" : (companyTitleStr ? companyTitleStr.split(' ')[0] : "");
          
          if (defaultWatermark.trim() !== '') {
              const textWidth = doc.getTextWidth(defaultWatermark);
              const x = (doc.internal.pageSize.getWidth() - textWidth) / 2;
              const y = doc.internal.pageSize.getHeight() / 2;
              doc.text(defaultWatermark, x, y);
          }
          doc.setGState(new doc.GState({ opacity: 1.0 }));
          
          doc.setLineWidth(0.5);
          doc.setDrawColor(200, 200, 200);
          doc.line(14, doc.internal.pageSize.getHeight() - 15, doc.internal.pageSize.getWidth() - 14, doc.internal.pageSize.getHeight() - 15);
          
          doc.setFontSize(10);
          doc.setFont("helvetica", "normal");
          doc.setTextColor(100, 100, 100);
          doc.text("Page " + data.pageNumber, doc.internal.pageSize.getWidth() - 14, doc.internal.pageSize.getHeight() - 10, { align: 'right' });
        }
      });
    }

    doc.save(`GSCSCL_${activeReport}.pdf`);
  };

  let lastDist = null;
  let lastSource = null;
  let lastRoId = null;
  let lastRoNumber = null;
  let lastRefNo = null;

  const totalPages = Math.max(1, Math.ceil(displayData.length / itemsPerPage));
  const paginatedData = displayData.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  return (
    <div className="app-container">
      
      {/* Custom Alert Modal */}
      {alertConfig.isOpen && (
        <div className="modal-overlay" style={{ zIndex: 9999, animation: 'fadeIn 0.2s ease' }}>
          <div className="modal-content" style={{ maxWidth: '400px', textAlign: 'center', padding: '30px', animation: 'scaleUp 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275)' }}>
            <div style={{ marginBottom: '20px' }}>
               {alertConfig.type === 'error' ? (
                  <div style={{ width: '60px', height: '60px', borderRadius: '50%', background: 'rgba(255, 107, 107, 0.1)', color: '#ff6b6b', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto' }}>
                     <AlertCircle size={32} />
                  </div>
               ) : (
                  <div style={{ width: '60px', height: '60px', borderRadius: '50%', background: 'rgba(46, 213, 115, 0.1)', color: '#2ed573', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto' }}>
                     <CheckCircle size={32} />
                  </div>
               )}
            </div>
            <h2 style={{ fontSize: '1.4rem', marginBottom: '12px', color: 'var(--text-main)', fontWeight: '700' }}>{alertConfig.title}</h2>
            <p style={{ color: 'var(--text-muted)', marginBottom: '24px', lineHeight: '1.5', fontSize: '1rem' }}>{alertConfig.message}</p>
            {alertConfig.isConfirm ? (
              <div style={{ display: 'flex', gap: '12px' }}>
                <button 
                  className="btn-secondary" 
                  style={{ flex: 1, justifyContent: 'center', padding: '12px', fontSize: '1rem' }}
                  onClick={() => setAlertConfig({ ...alertConfig, isOpen: false })}
                >
                  Cancel
                </button>
                <button 
                  className="btn-primary" 
                  style={{ flex: 1, justifyContent: 'center', padding: '12px', fontSize: '1rem', background: 'var(--danger)' }}
                  onClick={() => {
                    if (alertConfig.onConfirm) alertConfig.onConfirm();
                    setAlertConfig({ ...alertConfig, isOpen: false });
                  }}
                >
                  Delete
                </button>
              </div>
            ) : (
              <button 
                className="btn-primary" 
                style={{ width: '100%', justifyContent: 'center', padding: '12px', fontSize: '1rem' }}
                onClick={() => setAlertConfig({ ...alertConfig, isOpen: false })}
              >
                OK
              </button>
            )}
          </div>
        </div>
      )}

      {/* Mobile Overlay */}
      {isMobile && sidebarOpen && (
        <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)}></div>
      )}

      {/* Premium Admin Sidebar */}
      <div className={`sidebar ${sidebarOpen ? 'open' : 'closed'}`}>
        {isAmulPortal ? (
          <div className="sidebar-header">
            <div className="sidebar-header-top">
              <div className="logo-container" onClick={() => handleMenuClick('amul-welcome')} style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span className="sidebar-logo-frame">
                  <img src="/amul-logo.svg" alt="Amul Logo" style={{ height: '30px', objectFit: 'contain' }} />
                </span>
              </div>
              <button className="close-btn" onClick={() => setSidebarOpen(false)} title="Close Sidebar">
                <Menu size={18} />
              </button>
            </div>
            <div style={{ marginTop: '12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.7rem', color: '#94A3B8', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.07em' }}>THR Analytics Studio</span>
              <div className="version-pill" onClick={() => setShowVersionModal(true)} title="Click to view release notes">
                <span className="version-dot"></span>
                {APP_VERSION}
              </div>
            </div>
          </div>
        ) : (
          <div className="sidebar-header">
            <div className="sidebar-header-top">
              <div className="logo-container" onClick={() => handleMenuClick('welcome')} style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '11px' }}>
                <span className="sidebar-logo-frame">
                  <img src="/gscscl-logo.png" alt="GSCSCL Logo" style={{ height: '30px', objectFit: 'contain' }} />
                </span>
                <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.1 }}>
                  <span className="logo-text">GSCSCL</span>
                  <span style={{ fontSize: '0.66rem', color: '#94A3B8', fontWeight: '600', letterSpacing: '0.08em', textTransform: 'uppercase' }}>Command UI</span>
                </div>
              </div>
              <button className="close-btn" onClick={() => setSidebarOpen(false)} title="Close Sidebar">
                <Menu size={18} />
              </button>
            </div>
            <div style={{ marginTop: '12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.7rem', color: '#94A3B8', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.07em' }}>Enterprise Analytics Engine</span>
              <div className="version-pill" onClick={() => setShowVersionModal(true)} title="Click to view release notes">
                <span className="version-dot"></span>
                {APP_VERSION}
              </div>
            </div>
          </div>
        )}
        
        <div className="nav-menu">
          {isAmulPortal ? (
            /* Dedicated Amul Portal Navigation - Exact same style and structure as GSCSCL */
            <>
              {/* Amul Welcome Dashboard Item */}
              <div className="nav-section">
                <div 
                  className={`nav-item ${(activeReport === 'amul' || activeReport === 'amul-welcome') ? 'active' : ''}`}
                  onClick={() => handleMenuClick('amul-welcome')}
                >
                  <Home className="nav-icon" size={16} />
                  <span>Welcome Dashboard</span>
                </div>
              </div>

              {/* Section: THR Operations */}
              <div className="nav-section" style={{ marginTop: '12px' }}>
                <div 
                  className="nav-section-header" 
                  onClick={() => setAmulOperationsOpen(!amulOperationsOpen)}
                >
                  <span className="nav-section-title">THR Operations</span>
                  {amulOperationsOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                </div>
                
                {amulOperationsOpen && (
                  <div className="nav-submenu">
                    <div 
                      className={`nav-item ${activeReport === 'amul-dashboard' ? 'active' : ''}`}
                      onClick={() => handleMenuClick('amul-dashboard')}
                    >
                      <Layers className="nav-icon" size={16} />
                      <span>Master KPI Dashboard</span>
                    </div>

                    <div 
                      className={`nav-item ${activeReport === 'amul-plants' ? 'active' : ''}`}
                      onClick={() => handleMenuClick('amul-plants')}
                    >
                      <Building2 className="nav-icon" size={16} />
                      <span>Plant Performance</span>
                    </div>

                    <div 
                      className={`nav-item ${activeReport === 'amul-transporters' ? 'active' : ''}`}
                      onClick={() => handleMenuClick('amul-transporters')}
                    >
                      <Truck className="nav-icon" size={16} />
                      <span>Transporter SLA Scorecard</span>
                    </div>

                    <div 
                      className={`nav-item ${activeReport === 'amul-districts' ? 'active' : ''}`}
                      onClick={() => handleMenuClick('amul-districts')}
                    >
                      <MapPin className="nav-icon" size={16} />
                      <span>District Matrix (40)</span>
                    </div>

                    <div 
                      className={`nav-item ${activeReport === 'amul-routes' ? 'active' : ''}`}
                      onClick={() => handleMenuClick('amul-routes')}
                    >
                      <Route className="nav-icon" size={16} />
                      <span>Route Register (382)</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Section: Settings */}
              <div className="nav-section" style={{ marginTop: '12px' }}>
                <div 
                  className="nav-section-header" 
                  onClick={() => setAmulDataOpen(!amulDataOpen)}
                >
                  <span className="nav-section-title">Settings</span>
                  {amulDataOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                </div>
                
                {amulDataOpen && (
                  <div className="nav-submenu">
                    <div 
                      className={`nav-item ${activeReport === 'amul-customize-columns' ? 'active' : ''}`}
                      onClick={() => handleMenuClick('amul-customize-columns')}
                    >
                      <Settings className="nav-icon" size={16} />
                      <span>Customize Columns</span>
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            /* GSCSCL Navigation Menu - 100% Pure GSCSCL, no Amul buttons */
            <>
              <div className="nav-section" style={{ marginBottom: '6px' }}>
                <div
                  className={`nav-item ${activeReport === 'welcome' ? 'active' : ''}`}
                  onClick={() => handleMenuClick('welcome')}
                >
                  <Home className="nav-icon" size={16} />
                  <span>Command Hub</span>
                </div>
              </div>

              {/* Section 1 */}
          <div className="nav-section">
            <div 
              className="nav-section-header" 
              onClick={() => setMillerMenuOpen(!millerMenuOpen)}
            >
              <span className="nav-section-title-group">
                <StudioCategoryIcon category="miller" size={20} />
                <span className="nav-section-title">Miller Reports</span>
              </span>
              {millerMenuOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
            </div>
            
            {millerMenuOpen && (
              <div className="nav-submenu">
                <div 
                  className={`nav-item ${activeReport === 'godown-to-miller' ? 'active' : ''}`}
                  onClick={() => handleMenuClick('godown-to-miller')}
                >
                  <Truck className="nav-icon" size={16} />
                  <span>Godown to Miller</span>
                </div>
                
                <div 
                  className={`nav-item ${activeReport === 'miller-to-godown' ? 'active' : ''}`}
                  onClick={() => handleMenuClick('miller-to-godown')}
                >
                  <Building2 className="nav-icon" size={16} />
                  <span>Miller to GSCSCL</span>
                </div>
              </div>
            )}
          </div>

          {/* Section: First Mile */}
          <div className="nav-section" style={{ marginTop: '12px' }}>
            <div 
              className="nav-section-header" 
              onClick={() => setFirstMileMenuOpen(!firstMileMenuOpen)}
            >
              <span className="nav-section-title-group">
                <StudioCategoryIcon category="firstMile" size={20} />
                <span className="nav-section-title">First Mile Reports</span>
              </span>
              {firstMileMenuOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
            </div>
            
            {firstMileMenuOpen && (
              <div className="nav-submenu">
                <div 
                  className={`nav-item ${activeReport === 'first-mile-epod' ? 'active' : ''}`}
                  onClick={() => handleMenuClick('first-mile-epod')}
                >
                  <FileText className="nav-icon" size={16} />
                  <span>First Mile EPOD</span>
                </div>
                
                <div 
                  className={`nav-item ${activeReport === 'lifting-report' ? 'active' : ''}`}
                  onClick={() => handleMenuClick('lifting-report')}
                >
                  <FileText className="nav-icon" size={16} />
                  <span>Lifting Report</span>
                </div>
                <div 
                  className={`nav-item ${activeReport === 'lifting-against-allotment' ? 'active' : ''}`}
                  onClick={() => handleMenuClick('lifting-against-allotment')}
                >
                  <Layers className="nav-icon" size={16} />
                  <span>Lifting Against Allotment</span>
                </div>
                <div 
                  className={`nav-item ${activeReport === 'ro-allocation-dsm' ? 'active' : ''}`}
                  onClick={() => handleMenuClick('ro-allocation-dsm')}
                >
                  <FileText className="nav-icon" size={16} />
                  <span>RO Allocation (DSM)</span>
                </div>
                <div
                  className={`nav-item ${activeReport === 'vehicle-assigned' ? 'active' : ''}`}
                  onClick={() => handleMenuClick('vehicle-assigned')}
                >
                  <FileText className="nav-icon" size={16} />
                  <span>Vehicle Assigned</span>
                </div>
                <div 
                  className={`nav-item ${activeReport === 'first-mile-vehicle-registered' ? 'active' : ''}`}
                  onClick={() => handleMenuClick('first-mile-vehicle-registered')}
                >
                  <Truck className="nav-icon" size={16} />
                  <span>First Mile Vehicle Registered</span>
                </div>
                <div 
                  className={`nav-item ${activeReport === 'weighbridge-report' ? 'active' : ''}`}
                  onClick={() => handleMenuClick('weighbridge-report')}
                >
                  <FileText className="nav-icon" size={16} />
                  <span>Weighbridge Report</span>
                </div>
              </div>
            )}
          </div>

          {/* Section: Last Mile */}
          <div className="nav-section" style={{ marginTop: '12px' }}>
            <div 
              className="nav-section-header" 
              onClick={() => setLastMileMenuOpen(!lastMileMenuOpen)}
            >
              <span className="nav-section-title-group">
                <StudioCategoryIcon category="lastMile" size={20} />
                <span className="nav-section-title">Last Mile Reports</span>
              </span>
              {lastMileMenuOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
            </div>
            
            {lastMileMenuOpen && (
              <div className="nav-submenu">
                <div 
                  className={`nav-item ${activeReport === 'last-mile-epod' ? 'active' : ''}`}
                  onClick={() => handleMenuClick('last-mile-epod')}
                >
                  <FileText className="nav-icon" size={16} />
                  <span>Last Mile EPOD</span>
                </div>
                <div 
                  className={`nav-item ${activeReport === 'last-mile-vehicle-assigned' ? 'active' : ''}`}
                  onClick={() => handleMenuClick('last-mile-vehicle-assigned')}
                >
                  <FileText className="nav-icon" size={16} />
                  <span>Last Mile Vehicle Assigned</span>
                </div>
                <div 
                  className={`nav-item ${activeReport === 'last-mile-imei' ? 'active' : ''}`}
                  onClick={() => handleMenuClick('last-mile-imei')}
                >
                  <FileText className="nav-icon" size={16} />
                  <span>Last Mile IMEI Report</span>
                </div>
                <div 
                  className={`nav-item ${activeReport === 'last-mile-commodity' ? 'active' : ''}`}
                  onClick={() => handleMenuClick('last-mile-commodity')}
                >
                  <FileText className="nav-icon" size={16} />
                  <span>Last Mile Commodity Wise</span>
                </div>
                <div 
                  className={`nav-item ${activeReport === 'last-mile-insight' ? 'active' : ''}`}
                  onClick={() => handleMenuClick('last-mile-insight')}
                >
                  <BarChart2 className="nav-icon" size={16} />
                  <span>Last Mile Insight</span>
                </div>
              </div>
            )}
          </div>
          
          {/* Section: Penalty Reports */}
          <div className="nav-section" style={{ marginTop: '12px' }}>
            <div 
              className="nav-section-header" 
              onClick={() => setPenaltyMenuOpen(!penaltyMenuOpen)}
            >
              <span className="nav-section-title-group">
                <StudioCategoryIcon category="penalty" size={20} />
                <span className="nav-section-title">Penalty Reports</span>
              </span>
              {penaltyMenuOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
            </div>
            
            {penaltyMenuOpen && (
              <div className="nav-submenu">
                <div 
                  className={`nav-item ${activeReport === 'penalty-epod' ? 'active' : ''}`}
                  onClick={() => handleMenuClick('penalty-epod')}
                >
                  <AlertCircle className="nav-icon" size={16} />
                  <span>Last Mile EPOD Penalty</span>
                </div>
              </div>
            )}
          </div>

          {/* Section 2 */}
          <div className="nav-section" style={{ marginTop: '12px' }}>
            <div 
              className="nav-section-header" 
              onClick={() => setAnalyticsMenuOpen(!analyticsMenuOpen)}
            >
              <span className="nav-section-title-group">
                <StudioCategoryIcon category="analytics" size={20} />
                <span className="nav-section-title">Analytics</span>
              </span>
              {analyticsMenuOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
            </div>
            
            {analyticsMenuOpen && (
              <div className="nav-submenu">
                <div 
                  className={`nav-item ${activeReport === 'multi-trip-analysis' ? 'active' : ''}`}
                  onClick={() => handleMenuClick('multi-trip-analysis')}
                >
                  <Repeat className="nav-icon" size={16} />
                  <span>Multi-Trip Analysis</span>
                </div>
                <div 
                  className={`nav-item ${activeReport === 'gps-analysis' ? 'active' : ''}`}
                  onClick={() => handleMenuClick('gps-analysis')}
                >
                  <MapPin className="nav-icon" size={16} />
                  <span>GPS Data Analysis</span>
                </div>
                <div 
                  className={`nav-item ${activeReport === 'eta-route' ? 'active' : ''}`}
                  onClick={() => handleMenuClick('eta-route')}
                >
                  <AlertCircle className="nav-icon" size={16} />
                  <span>ETA Route</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  <div
                    className={`nav-item ${(activeReport === 'epod-photo-analysis' || activeReport === 'image-gallery') && !epodPhotoMenuOpen ? 'active' : ''}`}
                    onClick={() => setEpodPhotoMenuOpen(prev => !prev)}
                    style={{
                      justifyContent: 'space-between',
                      color: (activeReport === 'epod-photo-analysis' || activeReport === 'image-gallery') ? '#FFFFFF' : undefined
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: '11px', minWidth: 0 }}>
                      <Camera className="nav-icon" size={16} />
                      <span>EPOD Photo Analysis</span>
                    </span>
                    {epodPhotoMenuOpen ? <ChevronDown size={14} style={{ opacity: 0.7 }} /> : <ChevronRight size={14} style={{ opacity: 0.7 }} />}
                  </div>

                  {epodPhotoMenuOpen && (
                    <div style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '3px',
                      marginLeft: '18px',
                      paddingLeft: '10px',
                      borderLeft: '1.5px solid rgba(255, 255, 255, 0.14)',
                      marginTop: '2px',
                      marginBottom: '2px'
                    }}>
                      <div
                        className={`nav-item ${activeReport === 'epod-photo-analysis' && epodPhotoTab === 'first-mile' ? 'active' : ''}`}
                        onClick={() => {
                          setEpodPhotoTab('first-mile');
                          handleMenuClick('epod-photo-analysis');
                        }}
                        style={{ padding: '7px 10px', fontSize: '0.82rem' }}
                      >
                        <Truck className="nav-icon" size={14} />
                        <span>First Mile (RO4)</span>
                      </div>

                      <div
                        className={`nav-item ${activeReport === 'epod-photo-analysis' && epodPhotoTab === 'last-mile' ? 'active' : ''}`}
                        onClick={() => {
                          setEpodPhotoTab('last-mile');
                          handleMenuClick('epod-photo-analysis');
                        }}
                        style={{ padding: '7px 10px', fontSize: '0.82rem' }}
                      >
                        <FileText className="nav-icon" size={14} />
                        <span>Last Mile</span>
                      </div>

                      <div
                        className={`nav-item ${activeReport === 'image-gallery' ? 'active' : ''}`}
                        onClick={() => handleMenuClick('image-gallery')}
                        style={{ padding: '7px 10px', fontSize: '0.82rem' }}
                      >
                        <Images className="nav-icon" size={14} />
                        <span>Image Gallery</span>
                      </div>
                    </div>
                  )}
                </div>
                <div 
                  className={`nav-item ${activeReport === 'login-activity' ? 'active' : ''}`}
                  onClick={() => handleMenuClick('login-activity')}
                >
                  <ShieldCheck className="nav-icon" size={16} />
                  <span>Login Activity Report</span>
                </div>
                <div 
                  className={`nav-item ${activeReport === 'lm-alerts' ? 'active' : ''}`}
                  onClick={() => handleMenuClick('lm-alerts')}
                >
                  <Bell className="nav-icon" size={16} />
                  <span>LM Alerts Report</span>
                </div>
                <div 
                  className={`nav-item ${activeReport === 'monthly' ? 'active' : ''}`}
                  onClick={() => handleMenuClick('monthly')}
                >
                  <FileText className="nav-icon" size={16} />
                  <span>Monthly Overview</span>
                </div>
                <div 
                  className={`nav-item ${activeReport === 'history' ? 'active' : ''}`}
                  onClick={() => handleMenuClick('history')}
                >
                  <History className="nav-icon" size={16} />
                  <span>History</span>
                </div>
              </div>
            )}
          </div>

          {/* Section: Master Data */}
          <div className="nav-section" style={{ marginTop: '12px' }}>
            <div 
              className="nav-section-header" 
              onClick={() => setTemplatesMenuOpen(!templatesMenuOpen)}
            >
              <span className="nav-section-title-group">
                <StudioCategoryIcon category="master" size={20} />
                <span className="nav-section-title">Master Data</span>
              </span>
              {templatesMenuOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
            </div>
            
            {templatesMenuOpen && (
              <div className="nav-submenu">
                <div 
                  className={`nav-item ${activeReport === 'sms-template' ? 'active' : ''}`}
                  onClick={() => handleMenuClick('sms-template')}
                >
                  <FileText className="nav-icon" size={16} />
                  <span>SMS TEMPLATE</span>
                </div>
                <div 
                  className={`nav-item ${activeReport === 'weighbridge-vendors' ? 'active' : ''}`}
                  onClick={() => handleMenuClick('weighbridge-vendors')}
                >
                  <Settings className="nav-icon" size={16} />
                  <span>Weighbridge Vendors</span>
                </div>
                <div 
                  className={`nav-item ${activeReport === 'customize-report' ? 'active' : ''}`}
                  onClick={() => handleMenuClick('customize-report')}
                >
                  <Settings className="nav-icon" size={16} />
                  <span>Customize Report</span>
                </div>
              </div>
            )}
          </div>
            </>
          )}
        </div>

        {/* Sidebar Modern Footer */}
        <div className="sidebar-footer">
          <div className="sidebar-footer-text">
            <span>{isAmulPortal ? 'Amul Engine' : 'GSCSCL Engine'}</span>
          </div>
          <div className="version-pill" onClick={() => setShowVersionModal(true)} title="Click for Release Info">
            <span className="version-dot"></span>
            {APP_VERSION}
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className={`main-content ${sidebarOpen && !isMobile ? 'sidebar-open' : 'sidebar-closed'}`}>
        
        {/* Modern Studio Persistent Top Command Bar */}
        <div className="top-header">
          <div className="top-header-left">
            <button
              className="menu-btn"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              title={sidebarOpen ? 'Collapse Sidebar' : 'Open Navigation Menu'}
            >
              <Menu size={18} />
            </button>
            <button
              className="btn-secondary"
              onClick={() => handleMenuClick(isAmulPortal ? 'amul-welcome' : 'welcome')}
              style={{ padding: '6px 11px', fontSize: '0.8rem', borderRadius: '8px' }}
              title="Back to Command Hub"
            >
              <Home size={14} />
              <span>Hub</span>
            </button>
            <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
              <span className="logo-text" onClick={() => handleMenuClick(isAmulPortal ? 'amul-welcome' : 'welcome')} style={{ fontSize: '1.02rem', cursor: 'pointer', lineHeight: '1.2' }}>
                {isAmulPortal ? 'Amul THR Reports' : 'GSCSCL Analytics Studio'}
              </span>
              <span className="breadcrumb-tag">
                {activeReport === 'welcome' ? 'Executive Command Hub' : (isAmulPortal ? 'Take Home Ration Portal' : (reportTitle || 'Report Workspace'))}
              </span>
            </div>
          </div>
          <div className="top-header-right">
            {rawData.length > 0 && activeReport !== 'welcome' && (
              <span className="studio-status-chip">
                <CheckCircle size={13} />
                <span>{rawData.length.toLocaleString()} Active Rows</span>
              </span>
            )}
            <div className="version-pill" onClick={() => setShowVersionModal(true)} title="Click for Release Info">
              <span className="version-dot"></span>
              {APP_VERSION}
            </div>
          </div>
        </div>
        
        {/* Render content based on active report */}
        {activeReport === 'welcome' && (
          <WelcomeStudioDashboard
            reportData={reportData}
            onSelectReport={handleMenuClick}
            onOpenVersionModal={() => setShowVersionModal(true)}
          />
        )}

          {activeReport === 'customize-report' && (
            <CustomizeReport
              godownMasterList={godownMasterList}
              godownMasterFileName={godownMasterFileName}
              onUpdateGodownMaster={handleUpdateGodownMaster}
              onResetGodownMaster={handleResetGodownMaster}
            />
          )}

        {/* Render content based on active report */}
        {(activeReport === 'godown-to-miller' || activeReport === 'miller-to-godown' || activeReport === 'first-mile-epod' || activeReport === 'first-mile-vehicle-registered' || activeReport === 'last-mile-epod' || activeReport === 'last-mile-imei' || activeReport === 'lifting-report' || activeReport === 'lifting-against-allotment' || activeReport === 'multi-trip-analysis' || activeReport === 'gps-analysis' || activeReport === 'eta-route' || activeReport === 'vehicle-assigned' || activeReport === 'last-mile-vehicle-assigned' || activeReport === 'weighbridge-report' || activeReport === 'penalty-epod' || activeReport === 'last-mile-commodity' || activeReport === 'last-mile-insight' || activeReport === 'ro-allocation-dsm' || activeReport === 'epod-photo-analysis' || activeReport === 'image-gallery' || activeReport === 'login-activity' || activeReport === 'lm-alerts') && (
          <>
            <div className="page-header">
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <div style={{ position: 'relative', flex: '1 1 220px', minWidth: 0 }}>
                    <input 
                      type="text" 
                      value={reportTitle} 
                      onChange={(e) => setReportTitle(e.target.value)}
                      style={{
                        fontSize: 'clamp(1.15rem, 3.6vw, 1.65rem)',
                        fontWeight: '700',
                        color: 'var(--text-main)',
                        background: 'transparent',
                        border: '1px dashed transparent',
                        borderBottom: '1px dashed rgba(15, 23, 42, 0.22)',
                        width: '100%',
                        padding: '4px 8px',
                        outline: 'none',
                        fontFamily: 'Outfit, sans-serif',
                        transition: 'all 0.2s ease'
                      }}
                      onFocus={(e) => { e.target.style.background = 'rgba(255, 91, 0, 0.04)'; e.target.style.borderBottom = '1px dashed var(--accent-primary)'; }}
                      onBlur={(e) => { e.target.style.background = 'transparent'; e.target.style.borderBottom = '1px dashed rgba(15, 23, 42, 0.22)'; }}
                      title="Click to edit report title"
                    />
                  </div>
                  <button 
                    className="btn-secondary" 
                    onClick={handleSaveReportTitle}
                    style={{ padding: '6px 12px', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '5px', borderRadius: '6px' }}
                    title="Save this customized title template permanently so you only need to change the date in future"
                  >
                    <Save size={14} />
                    Save Title
                  </button>
                  {localStorage.getItem(getLastMileTitleKey()) && (
                    <button 
                      className="btn-secondary" 
                      onClick={handleResetReportTitle}
                      style={{ padding: '6px 10px', fontSize: '0.82rem', color: 'var(--text-muted)', borderRadius: '6px' }}
                      title="Reset title back to default"
                    >
                      <RotateCcw size={14} />
                    </button>
                  )}
                </div>
                <p className="page-subtitle" style={{ paddingLeft: '8px', marginTop: '4px' }}>
                  Upload raw Excel data to generate and clean reports. Click <strong>Save Title</strong> to remember your customized header format.
                </p>
              </div>
              {rawData.length > 0 && (
                <div className="header-action-toolbar">
                  <button className="btn-secondary btn-danger-subtle" onClick={handleClearData} title="Clear Data for this report" style={{ fontWeight: '600' }}>
                    <Trash2 size={16} />
                    Clear Data
                  </button>
                  <button className="btn-secondary" onClick={() => setShowConfigModal(true)} title="Configure Columns">
                    <Settings size={16} />
                    Columns
                  </button>
                  <button className="btn-secondary" onClick={handleSaveToHistory} title="Save Report Data to History">
                    <History size={16} />
                    History
                  </button>
                  <button className="btn-secondary" onClick={handleOpenPdfModal} title="Download Report as PDF (Portrait / Landscape)">
                    <FileDown size={16} />
                    PDF
                  </button>
                  <button className="btn-primary" onClick={exportExcel} title="Export Report to Excel">
                    <Download size={16} />
                    Export Excel
                  </button>
                </div>
              )}
            </div>

            {activeReport === 'epod-photo-analysis' && (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                flexWrap: 'wrap',
                marginBottom: '18px',
                padding: '6px',
                borderRadius: '12px',
                backgroundColor: 'var(--bg-panel)',
                border: '1px solid var(--border-color)'
              }}>
                <button
                  type="button"
                  onClick={() => {
                    setEpodPhotoTab('first-mile');
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  style={{
                    flex: '1 1 240px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    padding: '10px 16px',
                    borderRadius: '8px',
                    border: epodPhotoTab === 'first-mile' ? '1.5px solid var(--accent-primary, #6366f1)' : '1px solid transparent',
                    background: epodPhotoTab === 'first-mile' ? 'rgba(99, 102, 241, 0.12)' : 'transparent',
                    color: epodPhotoTab === 'first-mile' ? 'var(--text-main)' : 'var(--text-muted)',
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.92rem', fontWeight: '700', color: epodPhotoTab === 'first-mile' ? 'var(--accent-primary, #6366f1)' : 'var(--text-main)' }}>
                      First Mile (RO4 — 3 Photos)
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                      start_trip_photo • end_trip_photo • Godown Manager EPOD
                    </div>
                  </div>
                  <span style={{
                    fontSize: '0.75rem',
                    fontWeight: '700',
                    padding: '3px 9px',
                    borderRadius: '999px',
                    background: (reportData['epod-photo-first-mile']?.length || 0) > 0 ? 'rgba(16, 185, 129, 0.15)' : 'rgba(148, 163, 184, 0.15)',
                    color: (reportData['epod-photo-first-mile']?.length || 0) > 0 ? '#10b981' : 'var(--text-muted)'
                  }}>
                    {(reportData['epod-photo-first-mile']?.length || 0) > 0
                      ? `${reportData['epod-photo-first-mile'].length.toLocaleString()} Trips`
                      : 'No Data'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setEpodPhotoTab('last-mile');
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  style={{
                    flex: '1 1 240px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    padding: '10px 16px',
                    borderRadius: '8px',
                    border: epodPhotoTab === 'last-mile' ? '1.5px solid var(--accent-primary, #6366f1)' : '1px solid transparent',
                    background: epodPhotoTab === 'last-mile' ? 'rgba(99, 102, 241, 0.12)' : 'transparent',
                    color: epodPhotoTab === 'last-mile' ? 'var(--text-main)' : 'var(--text-muted)',
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.92rem', fontWeight: '700', color: epodPhotoTab === 'last-mile' ? 'var(--accent-primary, #6366f1)' : 'var(--text-main)' }}>
                      Last Mile (2 Photos)
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                      Start Trip Image • EPOD Image
                    </div>
                  </div>
                  <span style={{
                    fontSize: '0.75rem',
                    fontWeight: '700',
                    padding: '3px 9px',
                    borderRadius: '999px',
                    background: (reportData['epod-photo-last-mile']?.length || 0) > 0 ? 'rgba(16, 185, 129, 0.15)' : 'rgba(148, 163, 184, 0.15)',
                    color: (reportData['epod-photo-last-mile']?.length || 0) > 0 ? '#10b981' : 'var(--text-muted)'
                  }}>
                    {(reportData['epod-photo-last-mile']?.length || 0) > 0
                      ? `${reportData['epod-photo-last-mile'].length.toLocaleString()} Trips`
                      : 'No Data'}
                  </span>
                </button>
              </div>
            )}

            {isLoading && (
              <div style={{ textAlign: 'center', marginTop: '3rem', marginBottom: '3rem', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <div className="c-wrap">
                  <svg width="350" height="306" viewBox="0 0 344 306" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <use id="infinite-background" href="#infinite" stroke="var(--border-color, #E2E8F0)" />
                    <g id="snake-body">
                      <use href="#infinite" stroke="var(--accent-primary-hover, #E85300)" strokeDasharray="150 773.1340942382812" strokeDashoffset="-150">
                        <animate 
                                 attributeName="stroke-dashoffset"
                                 values="1055.1340942382812; 980; 945; 900; 865; 825; 755; 745; 655; 565; 495; 450; 415; 360; 310; 240; 150; 130" 
                                 keyTimes="0; 0.0684; 0.1368; 0.2052; 0.2736; 0.342; 0.4104; 0.4275; 0.4788; 0.5472; 0.6156; 0.684; 0.7524; 0.8208; 0.8892; 0.9576; 0.9876; 1"
                                 calcMode="linear"
                                 dur="1.465s"
                                 repeatCount="indefinite"/>
                      </use>
                    </g>
                    <g id="snake-head">
                      <animateMotion
                                     keyPoints="0.025; 0.105; 0.145; 0.192; 0.231; 0.275; 0.35; 0.363; 0.46; 0.557; 0.632; 0.678; 0.717; 0.777; 0.83; 0.907; 1; 0; 0.025;" 
                                     keyTimes="0; 0.0684; 0.1368; 0.2052; 0.2736; 0.342; 0.4104; 0.4275; 0.4788; 0.5472; 0.6156; 0.684; 0.7524; 0.8208; 0.8892; 0.9576; 0.9876; 0.9876; 1" 
                                     calcMode="linear"
                                     dur="1.465s"
                                     repeatCount="indefinite"  
                                     rotate="auto">
                        <mpath href="#infinite"/>
                      </animateMotion>
                      <circle r="7" fill="var(--accent-primary, #FF5B00)"/>
                    </g>
                    <g id="ball" transform="translate(-24 -23)">
                      <g>
                        <path id="blue-half" d="M24 46C36.5355 46 46.7287 35.9717 46.9947 23.5H1.00533C1.27132 35.9717 11.4645 46 24 46Z" fill="var(--accent-primary-hover, #E85300)"/>
                        <path id="dark-blue-half" d="M24 0C36.5355 0 46.7287 10.4643 46.9947 23.4783H1.00533C1.27132 10.4643 11.4645 0 24 0Z" fill="var(--accent-primary, #FF5B00)">
                          <animate 
                                   attributeName="opacity"
                                   values="0; 0; 1; 1"
                                   keyTimes="0; 0.21375; 0.21375; 1;"
                                   calcMode="linear"
                                   dur="2.93s"
                                   repeatCount="indefinite" />
                        </path>      
                        <animateMotion
                                       keyPoints="0.0455; 0.081; 0.094; 0.105; 0.113; 0.131; 0.189; 0.213; 0.261; 0.324; 0.363; 0.374; 0.386; 0.412; 0.459; 0.509; 0.593; 0.625; 0.643; 0.661; 0.68; 0.705; 0.765; 0.832; 0.877; 0.896; 0.913; 0.949; 0.966; 0.979; 1; 0; 0.014; 0.0455"
                                       keyTimes="0; 0.0342; 0.0684; 0.1026; 0.1368; 0.171; 0.2052; 0.21375; 0.2394; 0.2736; 0.3078; 0.342; 0.3762; 0.4104; 0.4446; 0.4788; 0.513; 0.5472; 0.5814; 0.6156; 0.6498; 0.684; 0.7182; 0.7524; 0.7866; 0.8208; 0.855; 0.8892; 0.9234;  0.9576; 0.9776; 0.9776; 0.9918; 1"
                                       calcMode="linear"
                                       dur="2.93s"
                                       repeatCount="indefinite">
                          <mpath href="#track"/>
                        </animateMotion>
                        <animateTransform 
                                          attributeName="transform"
                                          type="rotate"
                                          values="-44 24 23; 8 24 23; 60 24 23; 130 24 23; 180 24 23; 233 24 23; 300 24 23; 320 24 23; 295 24 23; 240 24 23; 170 24 23; 120 24 23;  70 24 23; 25 24 23; 10 24 23; 20 24 23; 80 24 23; 154 24 23; 253 24 23; 415 24 23; 556 24 23; 702 24 23; 720 24 23; 630 24 23; 540 24 23; 415 24 23; 330 24 23; 470 24 23; 660 24 23; 805 24 23; 945 24 23; 1034 24 23; -44 24 23" 
                                          keyTimes="0; 0.0342; 0.0684; 0.1026; 0.1368; 0.171; 0.2052; 0.21375; 0.2394; 0.2736; 0.3078; 0.342; 0.3762; 0.4104; 0.4446; 0.4788; 0.513; 0.5472; 0.5814; 0.6156; 0.6498; 0.684; 0.7182; 0.7524; 0.7866; 0.8208; 0.855; 0.8892; 0.9234; 0.9576; 0.9918; 1; 1"
                                          calcMode="linear"
                                          dur="2.93s"
                                          repeatCount="indefinite" />
                      </g>
                      <path id="dark-blue-half--fantom" d="M24 0C36.5355 0 46.7287 10.4643 46.9947 23.4783H1.00533C1.27132 10.4643 11.4645 0 24 0Z" fill="var(--accent-primary, #FF5B00)">      
                        <animateMotion
                                       keyPoints="0.0425; 0.103; 0.121; 0.127; 0.14; 0.164; 0.238; 0.2659; 1" 
                                       keyTimes="0; 0.0342; 0.0684; 0.1026; 0.1368; 0.171; 0.2052; 0.21375; 1"
                                       calcMode="linear"
                                       dur="2.93s"
                                       repeatCount="indefinite">
                          <mpath href="#track-dark"/>
                        </animateMotion>
                        <animateTransform 
                                          attributeName="transform"
                                          type="rotate"
                                          values="-44 24 23; -93 24 23; -145 24 23; -215 24 23; -268 24 23; -320 24 23; -385 24 23; -400 24 23; 360 24 23"
                                          keyTimes="0; 0.0342; 0.0684; 0.1026; 0.1368; 0.171; 0.2052; 0.21375; 1"
                                          calcMode="linear"
                                          dur="2.93s"
                                          repeatCount="indefinite" />
                        <animate 
                                 attributeName="opacity"
                                 values="1; 1; 0; 0"
                                 keyTimes="0; 0.21375; 0.21375; 1;"
                                 calcMode="linear"
                                 dur="2.93s"
                                 repeatCount="indefinite" />
                      </path>
                    </g>
                    <defs>
                      <path id="infinite" d="M169.695 216.229C217.089 164.558 241.969 144.454 268.809 145C306.897 145 337.777 175.934 337.809 214.014C337.773 252.092 306.895 283.001 268.809 283.001C244.334 283.499 225.557 270.817 186.5 229.382C183.002 225.671 172.342 214.086 168.5 209.902C164.629 205.69 160.94 201.727 157.416 198C118.38 156.726 99.4583 144.517 75 145.014C36.9197 145.014 6.04431 175.93 6 214C6.05783 252.058 36.928 282.987 75 282.987C101.893 283.533 122.092 268.169 169.695 216.229Z" strokeWidth="2"/>
                      <path id="track" d="M183.418 103.5C186.015 110.503 188.89 118.045 191.69 125.891C198.018 143.618 203.97 162.894 205.5 181C230.5 148.5 257.5 111 276 111C282.011 111 286.565 115.952 290 124.029C301.974 152.185 300.343 218.313 299.384 245L299 256C297 302 258.5 284 202 240C193.805 233.295 177.56 201.95 162.159 171.675C156.889 161.315 151.717 151.08 147 142C142.09 132.548 137.25 122.372 132.228 112.942C127.993 105.006 123.504 97.377 118.856 91.3992C108.288 77.8057 96.2612 71.5541 81 83C66 94.5 51.1094 131.108 30 210C22 247 82.5 301.5 140 206L162.072 171.811L174.943 152.285L191 127C191.207 126.665 191.414 126.332 191.622 126C229.457 65.7104 273.806 65.8921 294.668 125L295 126C296 129 303.073 150.945 304 155C308.229 173.5 308.5 180 310 199C309.808 218.36 311.227 240.318 299.19 250.188C296.303 252.555 294 252.5 288 255C235.494 276.877 200.481 203.454 178.031 158C177.025 155.962 176.044 153.981 175.087 152.066C169.897 141.679 165.277 133.127 161.5 128.5C161.5 128.5 152 116 145.5 113C142.465 111.599 137.904 111.07 132.173 112.839C125.63 114.858 117.748 119.861 108.685 129.989C111.616 114.523 114.944 101.81 118.815 91.5105C128.951 64.6849 141.539 54.3499 152.5 54.864C163.057 55.3591 172.105 65.9179 176 81.5C177.718 87.8421 180.378 95.3016 183.418 103.5Z" stroke="rgba(255, 91, 0, 0.2)"/>
                      <path id="track-dark" d="M183.419 103.5C186.016 110.503 188.89 118.046 191.691 125.891C198.019 143.618 203.971 162.894 205.501 181C206.785 139.346 237.246 28.8464 238.785 26.3465C243.785 18.222 273.152 138.846 275.285 146.846C283.285 176.846 291.285 211.346 289.285 229.846C287.285 248.346 281.949 261.841 275.285 281.846C273.285 286.846 258.501 284 202.001 240C193.805 233.295 177.561 201.951 162.16 171.675C156.889 161.315 151.717 151.08 147.001 142C142.09 132.548 137.251 122.372 132.229 112.943C127.994 105.006 123.505 97.3772 118.857 91.3994C108.288 77.8059 96.2618 71.5543 81.0006 83.0001C66.0007 94.5001 51.1101 131.108 30.0007 210C22.0007 247 82.5007 301.5 140.001 206L162.072 171.811L174.944 152.285L191.001 127C191.208 126.665 191.415 126.332 191.623 126C229.458 65.7105 273.807 65.8923 294.668 125L295.001 126C296.001 129 303.074 150.945 304.001 155C308.229 173.5 308.501 180 310.001 199C309.808 218.36 311.227 240.318 299.19 250.188C296.304 252.555 294.001 252.5 288.001 255C235.494 276.877 200.482 203.454 178.032 158C177.026 155.962 176.044 153.981 175.088 152.067C169.898 141.679 165.278 133.127 161.501 128.5C161.501 128.5 152.001 116 145.501 113C142.466 111.599 137.905 111.071 132.174 112.839C125.631 114.858 117.748 119.861 108.686 129.99C111.617 114.523 114.945 101.81 118.815 91.5107C128.952 64.6851 141.54 54.3501 152.501 54.8642C163.057 55.3593 172.105 65.918 176.001 81.5001C177.718 87.8423 180.379 95.3018 183.419 103.5Z" stroke="rgba(255, 91, 0, 0.4)"/>
                    </defs>
                  </svg>
                </div>

                <div style={{ fontWeight: '600', marginBottom: '1rem', color: 'var(--accent-primary)', fontSize: '1.2rem', letterSpacing: '0.5px' }}>
                    {progress.message || 'Processing Data...'}
                </div>
                
                <div style={{ width: '100%', maxWidth: '350px', height: '8px', background: 'rgba(255, 90, 31, 0.1)', borderRadius: '10px', overflow: 'hidden', marginBottom: '0.75rem', boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.05)', position: 'relative' }}>
                  <div style={{ width: `${progress.percent}%`, height: '100%', background: 'linear-gradient(90deg, var(--accent-primary), #ff8a5c)', borderRadius: '10px', transition: 'width 0.6s cubic-bezier(0.4, 0, 0.2, 1)', boxShadow: '0 0 10px rgba(255, 90, 31, 0.4)', position: 'relative', overflow: 'hidden' }}>
                      <div className="progress-shimmer" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.4), transparent)', transform: 'translateX(-100%)', animation: 'shimmer 1.5s infinite' }}></div>
                  </div>
                </div>
                
                <div style={{ fontSize: '1rem', color: 'var(--text-muted)', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    {progress.percent}% Completed
                </div>
              </div>
            )}

            {!isLoading && rawData.length === 0 && activeReport === 'first-mile-vehicle-registered' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', width: '100%' }}>
                {/* Quick Drop / Multi-Select All 3 Files */}
                <div
                  className="glass-panel"
                  style={{
                    padding: '16px 20px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '12px',
                    border: '1px dashed rgba(59, 130, 246, 0.45)',
                    background: 'rgba(59, 130, 246, 0.05)'
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleQuickAssignFmFiles(e.dataTransfer.files);
                  }}
                >
                  <div>
                    <div style={{ fontWeight: '600', fontSize: '0.95rem', color: 'var(--text-main)' }}>
                      Quick Upload Files Together (Optional)
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                      Drag &amp; drop or select FM_Vehicle_Master, FM_Transpoter_Master (and optional RO4) together — auto-detected by filename.
                    </div>
                  </div>
                  <div>
                    <input
                      type="file"
                      multiple
                      ref={fmAllFilesRef}
                      onChange={(e) => handleQuickAssignFmFiles(e.target.files)}
                      accept=".xlsx, .xls, .csv"
                      style={{ display: 'none' }}
                    />
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => fmAllFilesRef.current?.click()}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                      <UploadCloud size={16} />
                      Select Files
                    </button>
                  </div>
                </div>

                {/* 3 Individual Upload Boxes */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '20px', width: '100%' }}>
                  <div
                    className="upload-area glass-panel"
                    style={{ cursor: 'pointer', borderColor: fmVehicleMasterFile ? 'rgba(16, 185, 129, 0.5)' : undefined }}
                    onClick={() => fmVehicleMasterRef.current?.click()}
                  >
                    <input
                      type="file"
                      ref={fmVehicleMasterRef}
                      onChange={(e) => { if (e.target.files?.[0]) setFmVehicleMasterFile(e.target.files[0]); }}
                      accept=".xlsx, .xls, .csv"
                      style={{ display: 'none' }}
                    />
                    <Truck className="upload-icon" style={{ color: fmVehicleMasterFile ? '#10b981' : undefined }} />
                    <h3 className="upload-title">1. FM Vehicle Master</h3>
                    <p className="upload-subtitle" style={{ color: fmVehicleMasterFile ? '#10b981' : 'var(--text-muted)', fontWeight: fmVehicleMasterFile ? '600' : 'normal' }}>
                      {fmVehicleMasterFile ? `✓ ${fmVehicleMasterFile.name}` : 'Upload FM_Vehicle_Master (.csv / .xlsx)'}
                    </p>
                  </div>

                  <div
                    className="upload-area glass-panel"
                    style={{ cursor: 'pointer', borderColor: fmTransporterMasterFile ? 'rgba(16, 185, 129, 0.5)' : undefined }}
                    onClick={() => fmTransporterMasterRef.current?.click()}
                  >
                    <input
                      type="file"
                      ref={fmTransporterMasterRef}
                      onChange={(e) => { if (e.target.files?.[0]) setFmTransporterMasterFile(e.target.files[0]); }}
                      accept=".xlsx, .xls, .csv"
                      style={{ display: 'none' }}
                    />
                    <Building2 className="upload-icon" style={{ color: fmTransporterMasterFile ? '#10b981' : undefined }} />
                    <h3 className="upload-title">2. FM Transporter Master</h3>
                    <p className="upload-subtitle" style={{ color: fmTransporterMasterFile ? '#10b981' : 'var(--text-muted)', fontWeight: fmTransporterMasterFile ? '600' : 'normal' }}>
                      {fmTransporterMasterFile ? `✓ ${fmTransporterMasterFile.name}` : 'Upload FM_Transpoter_Master (.csv / .xlsx)'}
                    </p>
                  </div>

                  <div
                    className="upload-area glass-panel"
                    style={{ cursor: 'pointer', borderColor: fmRo4File ? 'rgba(16, 185, 129, 0.5)' : undefined }}
                    onClick={() => fmRo4Ref.current?.click()}
                  >
                    <input
                      type="file"
                      ref={fmRo4Ref}
                      onChange={(e) => { if (e.target.files?.[0]) setFmRo4File(e.target.files[0]); }}
                      accept=".xlsx, .xls, .csv"
                      style={{ display: 'none' }}
                    />
                    <FileSpreadsheet className="upload-icon" style={{ color: fmRo4File ? '#10b981' : undefined }} />
                    <h3 className="upload-title">3. RO4 Raw Data (Optional)</h3>
                    <p className="upload-subtitle" style={{ color: fmRo4File ? '#10b981' : 'var(--text-muted)', fontWeight: fmRo4File ? '600' : 'normal' }}>
                      {fmRo4File ? `✓ ${fmRo4File.name}` : 'Optional: Upload RO4 (.xlsx / .csv) for usage'}
                    </p>
                  </div>
                </div>

                {(fmVehicleMasterFile || fmTransporterMasterFile || fmRo4File) && (
                  <div style={{ width: '100%', textAlign: 'center', marginTop: '8px' }}>
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={!fmVehicleMasterFile || !fmTransporterMasterFile}
                      onClick={handleProcessFmVehicleFiles}
                      style={{
                        padding: '14px 24px',
                        fontSize: 'clamp(0.95rem, 2.8vw, 1.1rem)',
                        maxWidth: '100%',
                        whiteSpace: 'normal',
                        opacity: (!fmVehicleMasterFile || !fmTransporterMasterFile) ? 0.5 : 1,
                        cursor: (!fmVehicleMasterFile || !fmTransporterMasterFile) ? 'not-allowed' : 'pointer'
                      }}
                    >
                      Generate Vehicle Registered Report
                    </button>
                  </div>
                )}
              </div>
            )}

            {!isLoading && rawData.length === 0 && activeReport !== 'lifting-report' && activeReport !== 'eta-route' && activeReport !== 'last-mile-commodity' && activeReport !== 'last-mile-epod' && activeReport !== 'first-mile-vehicle-registered' && (
              <div 
                className={`upload-area ${isDragging ? 'active' : ''} glass-panel`}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={(e) => handleDrop(e, { customConfig: activeReport })}
                onClick={() => fileInputRef.current?.click()}
              >
                <input 
                  type="file" multiple 
                  ref={fileInputRef} 
                  onChange={(e) => handleFileUpload(e, { customConfig: activeReport })} 
                  accept=".xlsx, .xls, .csv" 
                  style={{ display: 'none' }} 
                />
                <UploadCloud className="upload-icon" />
                <h3 className="upload-title">
                  {activeReport === 'login-activity'
                    ? 'Upload Login Activity Dump'
                    : activeReport === 'lm-alerts'
                      ? 'Upload LM Alerts Dump'
                      : activeReport === 'last-mile-insight'
                        ? 'Upload Last Mile Insight Raw Data'
                      : activeReport === 'lifting-against-allotment'
                        ? 'Upload First Mile Lifting vs Allotment Raw Data'
                      : activeReport === 'epod-photo-analysis'
                        ? (epodPhotoTab === 'first-mile'
                            ? 'Upload First Mile (RO4) Raw Data'
                            : 'Upload Last Mile Raw Data')
                        : activeReport === 'image-gallery'
                          ? 'Upload RO4 / Raw Data for Image Gallery'
                          : 'Upload Raw Data'}
                </h3>
                <p className="upload-subtitle">
                  {activeReport === 'login-activity'
                    ? 'Drag and drop your user_activity_report (.csv, .xlsx, .xls) dump here or click to browse'
                    : activeReport === 'lm-alerts'
                      ? 'Drag and drop your LM Alerts Report (.csv, .xlsx, .xls) dump here or click to browse'
                      : activeReport === 'last-mile-insight'
                        ? 'Drag and drop your FarEye Last Mile dispatch Excel (.xlsx, .xls, .csv) to analyze EPOD %, Aadhaar Verified Members, Geofence Radius & LR-wise DCs'
                      : activeReport === 'lifting-against-allotment'
                        ? 'Drag and drop your First Mile Excel (.xlsx, .xls, .csv) — automatically removes _cancel & blank TP Date rows and deduplicates Total RO Quantity(MT) by unique RO ID'
                      : activeReport === 'epod-photo-analysis'
                        ? (epodPhotoTab === 'first-mile'
                            ? 'Drag and drop First Mile RO4 (.csv, .xlsx, .xls) — shows 3 photos: start_trip_photo, end_trip_photo & Godown Manager EPOD'
                            : 'Drag and drop Last Mile (.csv, .xlsx, .xls) — shows 2 photos: Start Trip Image & EPOD Image')
                        : activeReport === 'image-gallery'
                          ? 'Drag and drop RO4 or Last Mile (.csv, .xlsx, .xls) here to view all trip photos in Gallery View'
                          : 'Drag and drop your Excel file here or click to browse'}
                </p>
              </div>
            )}
            {!isLoading && rawData.length === 0 && activeReport === 'last-mile-epod' && (
              <div className="responsive-upload-row">
                <div 
                  className={`upload-area ${isDragging ? 'active' : ''} glass-panel`}
                  style={{ cursor: 'pointer', marginBottom: 0 }}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={(e) => handleDrop(e, { customConfig: activeReport })}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <input 
                    type="file" multiple 
                    ref={fileInputRef} 
                    onChange={(e) => handleFileUpload(e, { customConfig: activeReport })} 
                    accept=".xlsx, .xls, .csv" 
                    style={{ display: 'none' }} 
                  />
                  <UploadCloud className="upload-icon" />
                  <h3 className="upload-title">1. Upload Last Mile Raw Data</h3>
                  <p className="upload-subtitle">Drag and drop your Last Mile EPOD Excel file here or click to browse</p>
                </div>

                <div 
                  className="upload-area glass-panel"
                  style={{ cursor: 'pointer', marginBottom: 0, borderColor: godownMasterFileName ? 'rgba(16, 185, 129, 0.4)' : undefined }}
                  onClick={() => godownMasterUploadRef.current?.click()}
                >
                  <input 
                    type="file" 
                    ref={godownMasterUploadRef} 
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        handleUploadGodownMaster(e.target.files[0]);
                      }
                    }} 
                    accept=".xlsx, .xls, .csv" 
                    style={{ display: 'none' }} 
                  />
                  <Building2 className="upload-icon" style={{ color: godownMasterFileName ? '#10b981' : 'var(--primary-color)' }} />
                  <h3 className="upload-title">2. GSCSCL Godown Master</h3>
                  <p className="upload-subtitle" style={{ color: godownMasterFileName ? '#10b981' : 'var(--text-muted)' }}>
                    {godownMasterFileName ? `Custom Master: ${godownMasterFileName} (${godownMasterList.length} Godowns)` : `Default Master: ${godownMasterList.length} Active Godowns Preloaded`}
                  </p>
                  <div style={{ marginTop: '10px', display: 'flex', gap: '8px', justifyContent: 'center' }}>
                    <span style={{ fontSize: '0.78rem', padding: '3px 10px', borderRadius: '12px', background: 'rgba(59, 130, 246, 0.15)', color: '#3b82f6', fontWeight: '500' }}>
                      Click to upload new Master
                    </span>
                    {godownMasterFileName && (
                      <button 
                        type="button" 
                        onClick={(e) => { e.stopPropagation(); handleResetGodownMaster(); }}
                        style={{ fontSize: '0.78rem', padding: '3px 8px', borderRadius: '12px', background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444', border: 'none', cursor: 'pointer' }}
                      >
                        Reset Default
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {!isLoading && rawData.length === 0 && activeReport === 'eta-route' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', width: '100%' }}>
                <div className="glass-panel" style={{ padding: '20px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
                    <h3 style={{ fontSize: '1.15rem', color: 'var(--text-main)', fontWeight: '600', margin: 0 }}>Google Maps Configuration</h3>
                    <a href="/ETA_Route_Template.xlsx" download className="btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '6px', textDecoration: 'none', padding: '6px 12px', fontSize: '0.9rem' }}>
                      <FileSpreadsheet size={16} />
                      Download Sample File
                    </a>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    <div>
                      <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)' }}>Google Maps API Key (Required)</label>
                      <input 
                        type="password" 
                        value={etaApiKey}
                        onChange={(e) => setEtaApiKey(e.target.value)}
                        placeholder="AIzaSy..." 
                        style={{ width: '100%', padding: '10px 14px', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-main)', color: 'var(--text-main)', outline: 'none' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)' }}>Vehicle Type</label>
                      <select 
                        value={etaVehicleType}
                        onChange={(e) => setEtaVehicleType(e.target.value)}
                        style={{ width: '100%', padding: '10px 14px', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-main)', color: 'var(--text-main)', outline: 'none' }}
                      >
                        <option value="Truck">Truck (Logistics Estimated ETA)</option>
                        <option value="Car">Car (Standard Google ETA)</option>
                      </select>
                      <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '8px', fontStyle: 'italic' }}>* Truck mode automatically adjusts time for slower speeds (+20%) and mandated rest breaks (1 hr per 5 hrs of driving).</p>
                    </div>
                  </div>
                </div>

                <div 
                  className={`upload-area ${isDragging ? 'active' : ''} glass-panel`}
                  style={{ opacity: etaApiKey ? 1 : 0.5, cursor: etaApiKey ? 'pointer' : 'not-allowed' }}
                  onDragOver={(e) => etaApiKey && handleDragOver(e)}
                  onDragLeave={(e) => etaApiKey && handleDragLeave(e)}
                  onDrop={(e) => etaApiKey && handleDrop(e, { customConfig: activeReport })}
                  onClick={() => etaApiKey && fileInputRef.current?.click()}
                >
                  <input 
                    type="file" multiple 
                    ref={fileInputRef} 
                    onChange={(e) => handleFileUpload(e, { customConfig: activeReport })} 
                    accept=".xlsx, .xls, .csv" 
                    style={{ display: 'none' }} 
                    disabled={!etaApiKey}
                  />
                  <UploadCloud className="upload-icon" />
                  <h3 className="upload-title">{etaApiKey ? "Upload ETA Excel File" : "Enter API Key First"}</h3>
                  <p className="upload-subtitle">Drag and drop your Excel file containing Origin/Dest coordinates.</p>
                </div>
              </div>
            )}
            
            {!isLoading && rawData.length === 0 && (activeReport === 'lifting-report' || activeReport === 'last-mile-commodity') && (
              <div className="responsive-upload-row">
                <div 
                  className="upload-area glass-panel"
                  style={{ marginBottom: 0 }}
                  onClick={() => mainLiftingRef.current?.click()}
                >
                  <input type="file" multiple ref={mainLiftingRef} onChange={e => setMainLiftingFile(e.target.files[0])} accept=".xlsx, .xls, .csv" style={{ display: 'none' }} />
                  <UploadCloud className="upload-icon" />
                  <h3 className="upload-title">1. Upload Main Data</h3>
                  <p className="upload-subtitle" style={{ color: mainLiftingFile ? '#2ed573' : 'var(--text-muted)' }}>
                    {mainLiftingFile ? mainLiftingFile.name : `Select ${activeReport === 'lifting-report' ? 'FM Report' : 'Main Report'} Excel`}
                  </p>
                </div>

                <div 
                  className="upload-area glass-panel"
                  style={{ marginBottom: 0 }}
                  onClick={() => trackLiftingRef.current?.click()}
                >
                  <input type="file" multiple ref={trackLiftingRef} onChange={e => setTrackLiftingFile(e.target.files[0])} accept=".xlsx, .xls, .csv" style={{ display: 'none' }} />
                  <UploadCloud className="upload-icon" />
                  <h3 className="upload-title">2. Upload {activeReport === 'last-mile-commodity' ? 'Trip Data (LM_TRIP_DC)' : 'Tracking Data'} (Optional)</h3>
                  <p className="upload-subtitle" style={{ color: trackLiftingFile ? '#2ed573' : 'var(--text-muted)' }}>
                    {trackLiftingFile ? trackLiftingFile.name : `Select ${activeReport === 'last-mile-commodity' ? 'LM_TRIP_DC' : 'Tracking Data'} Excel`}
                  </p>
                </div>
                
                {(mainLiftingFile) && (
                   <div style={{ gridColumn: '1 / -1', textAlign: 'center', marginTop: '8px' }}>
                      <button className="btn-primary" onClick={handleProcessLiftingFiles} style={{ padding: '14px 40px', fontSize: '1.1rem', maxWidth: '100%' }}>
                        Generate Report
                      </button>
                   </div>
                )}
              </div>
            )}

            {!isLoading && rawData.length > 0 && (
              <>
              {activeReport === 'lifting-report' && liftingTab === 'summary' && displayData.length > 0 && (
                <div className="dashboard-grid" style={{ marginBottom: '24px' }}>
                   {(() => {
                     const grandTotal = displayData.find(r => r.isGrandTotal) || {};
                     return (
                       <>
                         <div className="glass-panel" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '10px', borderLeft: '4px solid var(--accent-secondary)' }}>
                           <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: '600' }}>Total Lifted Qty</span>
                           <span style={{ fontSize: '2.2rem', fontWeight: '600', color: 'var(--text-main)', lineHeight: '1' }}>{grandTotal.liftedQty || 0}</span>
                         </div>
                         <div className="glass-panel" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '10px', borderLeft: '4px solid #3b82f6' }}>
                           <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: '600' }}>Total TPs Generated</span>
                           <span style={{ fontSize: '2.2rem', fontWeight: '600', color: 'var(--text-main)', lineHeight: '1' }}>{grandTotal.tpsGenerated || 0}</span>
                         </div>
                         <div className="glass-panel" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '10px', borderLeft: '4px solid #2ed573' }}>
                           <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: '600' }}>Total Tracked</span>
                           <span style={{ fontSize: '2.2rem', fontWeight: '600', color: 'var(--text-main)', lineHeight: '1' }}>{grandTotal.tripsTracked || 0}</span>
                         </div>
                         <div className="glass-panel" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '10px', borderLeft: '4px solid #ff6b6b' }}>
                           <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: '600' }}>Total Untracked</span>
                           <span style={{ fontSize: '2.2rem', fontWeight: '600', color: 'var(--text-main)', lineHeight: '1' }}>{grandTotal.untracked || 0}</span>
                         </div>
                       </>
                     );
                   })()}
                </div>
              )}
              
              {activeReport === 'multi-trip-analysis' && displayData.length > 0 && (
                <div className="dashboard-grid" style={{ marginBottom: '24px' }}>
                   {(() => {
                     const subtotalRows = displayData.filter(r => r.isSubtotal);
                     const totalVehicles = subtotalRows.length;
                     const totalTrips = subtotalRows.reduce((sum, r) => sum + (r.tripCount || 0), 0);
                     const totalWeight = subtotalRows.reduce((sum, r) => sum + (r.netWeight || 0), 0);
                     const greaterThan35 = subtotalRows.filter(r => r.remarks && r.remarks.includes('Greater')).length;
                     
                     return (
                       <>
                         <div className="glass-panel" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '10px', borderLeft: '4px solid var(--accent-secondary)' }}>
                           <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: '600' }}>Total Vehicles (&gt;1 Trip)</span>
                           <span style={{ fontSize: '2.2rem', fontWeight: '600', color: 'var(--text-main)', lineHeight: '1' }}>{totalVehicles}</span>
                         </div>
                         <div className="glass-panel" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '10px', borderLeft: '4px solid #3b82f6' }}>
                           <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: '600' }}>Total Trips</span>
                           <span style={{ fontSize: '2.2rem', fontWeight: '600', color: 'var(--text-main)', lineHeight: '1' }}>{totalTrips}</span>
                         </div>
                         <div className="glass-panel" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '10px', borderLeft: '4px solid #f59e0b' }}>
                           <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: '600' }}>Total Weight (MT)</span>
                           <span style={{ fontSize: '2.2rem', fontWeight: '600', color: 'var(--text-main)', lineHeight: '1' }}>{totalWeight.toFixed(2)}</span>
                         </div>
                         <div className="glass-panel" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '10px', borderLeft: '4px solid #ff6b6b' }}>
                           <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: '600' }}>Vehicles &gt; 35 MT</span>
                           <span style={{ fontSize: '2.2rem', fontWeight: '600', color: 'var(--text-main)', lineHeight: '1' }}>{greaterThan35}</span>
                         </div>
                       </>
                     );
                   })()}
                </div>
              )}
              
              {activeReport === 'last-mile-vehicle-assigned' && displayData.length > 0 && (
                <div className="dashboard-grid" style={{ marginBottom: '24px' }}>
                  <div className="kpi-card total">
                    <div className="kpi-title">Total Assigned DCs</div>
                    <div className="kpi-value">{lmVehicleSummaryStats.totalDcs.toLocaleString()}</div>
                  </div>
                  <div className="kpi-card matched">
                    <div className="kpi-title">Unique LRs (Trips)</div>
                    <div className="kpi-value">{lmVehicleSummaryStats.allLRs.length.toLocaleString()}</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-dim)', marginTop: '4px' }}>
                      Multi-DC LRs (&gt;1 DC): {lmVehicleSummaryStats.multiDcLrs.toLocaleString()}
                    </div>
                  </div>
                  <div className="kpi-card rate">
                    <div className="kpi-title">Active Vehicles</div>
                    <div className="kpi-value">{lmVehicleSummaryStats.uniqueVehicles.toLocaleString()}</div>
                  </div>
                  <div className="kpi-card">
                    <div className="kpi-title">Total Quantity (MT)</div>
                    <div className="kpi-value">{lmVehicleSummaryStats.totalMt.toFixed(3)}</div>
                  </div>
                </div>
              )}

              {(activeReport === 'godown-to-miller' || activeReport === 'miller-to-godown') && displayData.length > 0 && (
                <div className="dashboard-grid" style={{ marginBottom: '24px' }}>
                  <div className="glass-panel" onClick={() => setFilterStatus('All')} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '8px', borderLeft: '4px solid #3b82f6', cursor: 'pointer', transition: 'all 0.2s' }} title="Click to filter All Trips">
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: '600' }}>Total Trips Analyzed</span>
                    <span style={{ fontSize: '2rem', fontWeight: '600', color: 'var(--text-main)', lineHeight: '1' }}>{filterCounts.all}</span>
                  </div>
                  <div className="glass-panel" onClick={() => setFilterStatus('Start Trip Pending')} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '8px', borderLeft: '4px solid #f59e0b', cursor: 'pointer', transition: 'all 0.2s' }} title="Click to filter Start Trip Pending">
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: '600' }}>Start Trip Pending</span>
                    <span style={{ fontSize: '2rem', fontWeight: '600', color: 'var(--text-main)', lineHeight: '1' }}>{filterCounts.startPending}</span>
                  </div>
                  <div className="glass-panel" onClick={() => setFilterStatus('End Trip Pending')} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '8px', borderLeft: '4px solid #ff6b6b', cursor: 'pointer', transition: 'all 0.2s' }} title="Click to filter End Trip Pending">
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: '600' }}>End Trip Pending (In Transit)</span>
                    <span style={{ fontSize: '2rem', fontWeight: '600', color: 'var(--text-main)', lineHeight: '1' }}>{filterCounts.endPending}</span>
                  </div>
                  {activeReport === 'miller-to-godown' && (
                    <div className="glass-panel" onClick={() => setFilterStatus('EPOD Pending')} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '8px', borderLeft: '4px solid #ec4899', cursor: 'pointer', transition: 'all 0.2s' }} title="Click to filter EPOD Pending">
                      <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: '600' }}>EPOD Pending</span>
                      <span style={{ fontSize: '2rem', fontWeight: '600', color: 'var(--text-main)', lineHeight: '1' }}>{filterCounts.epodPending}</span>
                    </div>
                  )}
                  <div className="glass-panel" onClick={() => setFilterStatus('Completed')} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '8px', borderLeft: '4px solid #2ed573', cursor: 'pointer', transition: 'all 0.2s' }} title="Click to filter Trips Completed">
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: '600' }}>Trips Completed</span>
                    <span style={{ fontSize: '2rem', fontWeight: '600', color: 'var(--text-main)', lineHeight: '1' }}>{filterCounts.completed}</span>
                  </div>
                </div>
              )}
              
              {activeReport === 'login-activity' ? (
                <LoginActivityDashboard data={rawData} reportTitle={reportTitle} />
              ) : activeReport === 'lm-alerts' ? (
                <LmAlertsDashboard data={rawData} reportTitle={reportTitle} />
              ) : activeReport === 'last-mile-insight' ? (
                <LastMileInsightDashboard data={rawData} reportTitle={reportTitle} />
              ) : activeReport === 'lifting-against-allotment' ? (
                <LiftingAgainstAllotmentDashboard data={rawData} reportTitle={reportTitle} />
              ) : activeReport === 'image-gallery' ? (
                <ImageGalleryDashboard data={displayData} rawData={rawData} />
              ) : (
              <div className="glass-panel" style={{ padding: isMobile ? '12px' : '24px' }}>
                <div className="filter-bar">
                  <h3 style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '1.15rem', fontWeight: '600' }}>
                    <FileSpreadsheet size={20} className="logo-icon" />
                    Report Preview
                  </h3>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', width: isMobile ? '100%' : 'auto' }}>
                    
                    {/* Global Search Bar */}
                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center', width: isMobile ? '100%' : 'auto', flex: isMobile ? '1 1 100%' : '0 1 auto' }}>
                      <Search size={16} style={{ position: 'absolute', left: '10px', color: 'var(--text-muted)' }} />
                      <input 
                        type="text" 
                        placeholder="Search records..." 
                        value={globalSearchTerm}
                        onChange={(e) => setGlobalSearchTerm(e.target.value)}
                        style={{ 
                          padding: '8px 12px 8px 34px', 
                          borderRadius: '6px', 
                          border: '1px solid var(--border-color)', 
                          outline: 'none',
                          background: 'var(--bg-panel)',
                          color: 'var(--text-main)',
                          fontSize: '0.9rem',
                          width: isMobile ? '100%' : '200px',
                          transition: 'border-color 0.2s, box-shadow 0.2s'
                        }} 
                        onFocus={(e) => e.target.style.borderColor = 'var(--accent-primary)'}
                        onBlur={(e) => e.target.style.borderColor = 'var(--border-color)'}
                      />
                    </div>

                    <Filter size={18} style={{ color: 'var(--text-muted)' }} />
                    
                    {(activeReport === 'lifting-report' || activeReport === 'vehicle-assigned' || activeReport === 'first-mile-epod') ? (
                       <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
                        <MultiSelectDropdown 
                          placeholder="District" 
                          options={uniqueDistricts} 
                          selected={districtFilter} 
                          onChange={setDistrictFilter} 
                        />
                        <MultiSelectDropdown 
                          placeholder="TP Date" 
                          options={uniqueTpDates} 
                          selected={tpDateFilter} 
                          onChange={setTpDateFilter} 
                        />
                        {activeReport === 'vehicle-assigned' && (
                           <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', width: isMobile ? '100%' : 'auto' }}>
                              <input type="date" value={vaStartDate} onChange={e => setVaStartDate(e.target.value)} style={{ padding: '8px', borderRadius: '4px', border: '1px solid var(--border-color)', outline: 'none', background: 'var(--bg-main)', color: 'var(--text-main)', flex: isMobile ? '1 1 130px' : '0 0 auto' }} title="Start Date" />
                              <span style={{ color: 'var(--text-muted)' }}>to</span>
                              <input type="date" value={vaEndDate} onChange={e => setVaEndDate(e.target.value)} style={{ padding: '8px', borderRadius: '4px', border: '1px solid var(--border-color)', outline: 'none', background: 'var(--bg-main)', color: 'var(--text-main)', flex: isMobile ? '1 1 130px' : '0 0 auto' }} title="End Date" />
                           </div>
                        )}
                       </div>
                    ) : activeReport === 'weighbridge-report' ? (
                       <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
                        <MultiSelectDropdown 
                          placeholder="District" 
                          options={uniqueDistricts} 
                          selected={districtFilter} 
                          onChange={setDistrictFilter} 
                        />
                        <MultiSelectDropdown 
                          placeholder="TP Date" 
                          options={uniqueTpDates} 
                          selected={tpDateFilter} 
                          onChange={setTpDateFilter} 
                        />
                        <MultiSelectDropdown 
                          placeholder="Weighbridge ID" 
                          options={uniqueWbIds || []} 
                          selected={wbIdFilter} 
                          onChange={setWbIdFilter} 
                        />
                       </div>
                    ) : activeReport === 'multi-trip-analysis' ? (
                      <MultiSelectDropdown 
                        placeholder="Remarks" 
                        options={uniqueRemarks} 
                        selected={remarksFilter} 
                        onChange={setRemarksFilter} 
                      />
                    ) : activeReport === 'last-mile-epod' ? (
                      <>
                        <MultiSelectDropdown 
                          placeholder="District" 
                          options={uniqueDistricts} 
                          selected={districtFilter} 
                          onChange={setDistrictFilter} 
                        />
                        <LRFilterDropdown 
                          options={uniqueLrNumbers} 
                          selected={lrNumberFilter} 
                          onChange={setLrNumberFilter}
                          lrMode={lrFilterMode}
                          onModeChange={setLrFilterMode}
                        />
                        <MultiSelectDropdown 
                          placeholder="DC Creation Date" 
                          options={uniqueDcDates} 
                          selected={dcDateFilter} 
                          onChange={setDcDateFilter} 
                        />
                        <MultiSelectDropdown 
                          placeholder="DC Month" 
                          options={uniqueDcMonths} 
                          selected={dcMonthFilter} 
                          onChange={setDcMonthFilter} 
                        />
                        <MultiSelectDropdown 
                          placeholder="EPOD Status" 
                          options={uniqueEpodStatuses} 
                          selected={epodStatusFilter} 
                          onChange={setEpodStatusFilter} 
                        />
                      </>
                    ) : false ? (
                      <>
                        <MultiSelectDropdown 
                          placeholder="DC Month_Disabled" 
                          options={uniqueDcMonths} 
                          selected={dcMonthFilter} 
                          onChange={setDcMonthFilter} 
                        />
                        <MultiSelectDropdown 
                          placeholder="DC Date" 
                          options={uniqueDcDates} 
                          selected={dcDateFilter} 
                          onChange={setDcDateFilter} 
                        />
                        <MultiSelectDropdown 
                          placeholder="EPOD Status" 
                          options={uniqueEpodStatuses} 
                          selected={epodStatusFilter} 
                          onChange={setEpodStatusFilter} 
                        />
                      </>
                    ) : activeReport === 'last-mile-vehicle-assigned' ? (
                      <>
                        <MultiSelectDropdown 
                          placeholder="District" 
                          options={uniqueDistricts} 
                          selected={districtFilter} 
                          onChange={setDistrictFilter} 
                        />
                        <MultiSelectDropdown 
                          placeholder="Transporter" 
                          options={uniqueTransporters} 
                          selected={transporterFilter} 
                          onChange={setTransporterFilter} 
                        />
                        <MultiSelectDropdown 
                          placeholder="Godown" 
                          options={uniqueGodowns} 
                          selected={godownFilter} 
                          onChange={setGodownFilter} 
                        />
                        <MultiSelectDropdown 
                          placeholder="Vehicle" 
                          options={uniqueVehicles} 
                          selected={vehicleFilter} 
                          onChange={setVehicleFilter} 
                        />
                        <LRFilterDropdown 
                          options={uniqueLrNumbers} 
                          selected={lrNumberFilter} 
                          onChange={setLrNumberFilter}
                          lrFilterMode={lrFilterMode}
                          onModeChange={setLrFilterMode}
                        />
                        <MultiSelectDropdown 
                          placeholder="DC Date" 
                          options={uniqueDcDates} 
                          selected={dcDateFilter} 
                          onChange={setDcDateFilter} 
                        />
                        <MultiSelectDropdown 
                          placeholder="EPOD Status" 
                          options={uniqueEpodStatuses} 
                          selected={epodStatusFilter} 
                          onChange={setEpodStatusFilter} 
                        />
                        {(districtFilter || transporterFilter || godownFilter || vehicleFilter || dcDateFilter || epodStatusFilter || lrNumberFilter || lrFilterMode !== 'all' || globalSearchTerm || lrSummarySearch || lmVehicleMinDcs > 1) && (
                          <button
                            type="button"
                            className="btn-secondary"
                            onClick={() => {
                              setDistrictFilter(null);
                              setTransporterFilter(null);
                              setGodownFilter(null);
                              setVehicleFilter(null);
                              setDcDateFilter(null);
                              setEpodStatusFilter(null);
                              setLrNumberFilter(null);
                              setLrFilterMode('all');
                              setGlobalSearchTerm('');
                              setLrSummarySearch('');
                              setLmVehicleMinDcs(1);
                            }}
                            style={{ padding: '7px 12px', fontSize: '0.82rem', color: '#DC2626', borderColor: 'rgba(220,38,38,0.35)' }}
                            title="Clear all filters"
                          >
                            <RotateCcw size={14} /> Reset Filters
                          </button>
                        )}
                      </>
                    ) : activeReport === 'last-mile-imei' ? (
                      <>
                        <MultiSelectDropdown 
                          placeholder="DC Date" 
                          options={uniqueDcDates} 
                          selected={dcDateFilter} 
                          onChange={setDcDateFilter} 
                        />
                        <MultiSelectDropdown 
                          placeholder="EPOD Status" 
                          options={uniqueEpodStatuses} 
                          selected={epodStatusFilter} 
                          onChange={setEpodStatusFilter} 
                        />
                        <MultiSelectDropdown 
                          placeholder="IMEI Status" 
                          options={uniqueImeiStatuses} 
                          selected={imeiStatusFilter} 
                          onChange={setImeiStatusFilter} 
                        />
                      </>
                    ) : activeReport === 'first-mile-vehicle-registered' ? (<>
                      <MultiSelectDropdown 
                        placeholder="District" 
                        options={uniqueDistricts} 
                        selected={districtFilter} 
                        onChange={setDistrictFilter} 
                      />
                      <MultiSelectDropdown 
                        placeholder="Vehicle" 
                        options={uniqueVehicles} 
                        selected={vehicleFilter} 
                        onChange={setVehicleFilter} 
                      />
                      <MultiSelectDropdown 
                        placeholder="TP Date" 
                        options={uniqueTpDates} 
                        selected={tpDateFilter} 
                        onChange={setTpDateFilter} 
                      />
                    </>) : activeReport === 'last-mile-commodity' ? (<>
                      <MultiSelectDropdown 
                          placeholder="District" 
                          options={uniqueDistricts} 
                          selected={districtFilter} 
                          onChange={setDistrictFilter} 
                        />
                        <LRFilterDropdown 
                          options={uniqueLrNumbers} 
                          selected={lrNumberFilter} 
                          onChange={setLrNumberFilter}
                          lrMode={lrFilterMode}
                          onModeChange={setLrFilterMode}
                      />
                    </>) : (activeReport === 'godown-to-miller' || activeReport === 'miller-to-godown' || activeReport === 'ro-allocation-dsm') ? (
                      <>
                        <MultiSelectDropdown 
                          placeholder="Month" 
                          options={uniqueDcMonths} 
                          selected={dcMonthFilter} 
                          onChange={setDcMonthFilter} 
                        />
                        <MultiSelectDropdown 
                          placeholder="Date" 
                          options={uniqueDcDates} 
                          selected={dcDateFilter} 
                          onChange={setDcDateFilter} 
                        />
                        <MultiSelectDropdown 
                          placeholder="District" 
                          options={uniqueDistricts} 
                          selected={districtFilter} 
                          onChange={setDistrictFilter} 
                        />
                        <MultiSelectDropdown 
                          placeholder="TP Date" 
                          options={uniqueTpDates} 
                          selected={tpDateFilter} 
                          onChange={setTpDateFilter} 
                        />
                        {activeReport !== 'ro-allocation-dsm' && (
                          <select 
                            className="btn-secondary" 
                            value={filterStatus} 
                            onChange={(e) => setFilterStatus(e.target.value)}
                            style={{ outline: 'none', appearance: 'none', paddingRight: '16px', backgroundColor: 'var(--bg-panel)' }}
                          >
                            <option value="All">All Trips ({filterCounts.all})</option>
                            <option value="Start Trip Pending">Start Trip Pending ({filterCounts.startPending})</option>
                            <option value="End Trip Pending">End Trip Pending (In Transit) ({filterCounts.endPending})</option>
                            {activeReport === 'miller-to-godown' && (
                              <option value="EPOD Pending">EPOD Pending ({filterCounts.epodPending})</option>
                            )}
                            <option value="Completed">Completed ({filterCounts.completed})</option>
                          </select>
                        )}
                      </>
                    ) : null}
                  </div>
                </div>

                {activeReport === 'last-mile-imei' && displayData.length > 0 && (
                  (() => {
                    const totalTrips = displayData.filter(d => !d.isSubtotal).reduce((sum, row) => sum + (Number(row.totalTrips) || 0), 0);
                    const matched = displayData.filter(d => !d.isSubtotal).reduce((sum, row) => sum + (Number(row.matched) || 0), 0);
                    const mismatched = displayData.filter(d => !d.isSubtotal).reduce((sum, row) => sum + (Number(row.mismatched) || 0), 0);
                    const missing = displayData.filter(d => !d.isSubtotal).reduce((sum, row) => sum + (Number(row.missing) || 0), 0);
                    const rate = totalTrips > 0 ? ((matched / totalTrips) * 100).toFixed(1) : '0.0';
                    return (
                      <div className="dashboard-grid">
                        <div className="kpi-card total">
                          <div className="kpi-title">Total Trips Analyzed</div>
                          <div className="kpi-value">{totalTrips}</div>
                        </div>
                        <div className="kpi-card matched">
                          <div className="kpi-title">IMEI Matched</div>
                          <div className="kpi-value">{matched}</div>
                        </div>
                        <div className="kpi-card mismatched">
                          <div className="kpi-title">IMEI Mismatched</div>
                          <div className="kpi-value">{mismatched}</div>
                        </div>
                        <div className="kpi-card missing">
                          <div className="kpi-title">Missing IMEI</div>
                          <div className="kpi-value">{missing}</div>
                        </div>
                        <div className="kpi-card rate">
                          <div className="kpi-title">Match Rate</div>
                          <div className="kpi-value">{rate}%</div>
                        </div>
                      </div>
                    );
                  })()
                )}

                {(displayData.length === 0 && activeReport !== 'first-mile-vehicle-registered' && !(activeReport === 'last-mile-epod' && (lastMileEpodTab === 'trips-summary' || lastMileEpodTab === 'dc-summary' || lastMileEpodTab === 'missing-godowns') && filteredLastMileData.length > 0) && !(activeReport === 'lifting-report' && liftingTab === 'commodity' && filteredLiftingData.length > 0)) ? (
                  <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-muted)' }}>
                    <AlertCircle size={48} style={{ opacity: 0.3, margin: '0 auto 16px' }} />
                    <p style={{ fontSize: '1.1rem' }}>No trips found for the selected filter.</p>
                  </div>
                ) : activeReport === 'penalty-epod' ? (
                  <PenaltyDashboard data={displayData} />
                ) : activeReport === 'gps-analysis' ? (
                  <GpsAnalysisDashboard data={rawData} />
                ) : activeReport === 'epod-photo-analysis' ? (
                  <EpodPhotoAnalysisDashboard data={displayData} rawData={rawData} mileType={epodPhotoTab} />
                ) : activeReport === 'first-mile-vehicle-registered' ? (
                  <FirstMileVehicleRegistered
                    records={displayData}
                    stats={reportFilters['first-mile-vehicle-registered']?.stats || null}
                    activeTab={fmVehicleTab}
                    setActiveTab={setFmVehicleTab}
                    statusFilter={fmVehicleStatusFilter}
                    setStatusFilter={setFmVehicleStatusFilter}
                    visibleColumns={visibleColumns}
                    onQuickFilterSearch={(term) => setGlobalSearchTerm(term)}
                  />
                ) : activeReport === 'vehicle-assigned' ? (
                  <div className="table-container" style={{ marginTop: 0 }}>
                    <table>
                      <thead>
                        <tr>
                          <th style={{ padding: '10px' }}></th>
                          <th style={{ padding: '10px', textAlign: 'left', fontWeight: 'bold' }}>Count of Reference Number</th>
                          <th colSpan={(() => { const { dates } = calculateVehicleAssignedPivot(displayData); return Math.max(1, dates.length); })()} style={{ padding: '10px', textAlign: 'center', fontWeight: 'bold' }}>Column Labels</th>
                          <th></th>
                        </tr>
                        <tr style={{ background: 'var(--bg-panel-hover)', borderBottom: '2px solid var(--border-color)' }}>
                          <th style={{ padding: '10px', textAlign: 'center' }}>Sr. No.</th>
                          <th style={{ padding: '10px', textAlign: 'left' }}>District</th>
                          {(() => {
                             const { dates } = calculateVehicleAssignedPivot(displayData);
                             return dates.map(d => <th key={d} style={{ padding: '10px', textAlign: 'right' }}>{d}</th>);
                          })()}
                          <th style={{ padding: '10px', textAlign: 'right' }}>Grand Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(() => {
                           const { dates, pivot } = calculateVehicleAssignedPivot(displayData);
                           const rows = [];
                           Object.keys(pivot).filter(d => d !== 'Grand Total').sort().forEach((district, index) => {
                              let districtTotal = 0;
                              const rowCells = dates.map(date => {
                                 const val = pivot[district][date] || 0;
                                 districtTotal += val;
                                 return <td key={date} style={{ padding: '10px', textAlign: 'right' }}>{val === 0 ? 0 : val}</td>;
                              });
                              rows.push(
                                <tr key={district} className="table-row-hover">
                                  <td style={{ padding: '10px', textAlign: 'center' }}>{index + 1}</td>
                                  <td style={{ padding: '10px', textAlign: 'left', fontWeight: '500' }}>{district}</td>
                                  {rowCells}
                                  <td style={{ padding: '10px', textAlign: 'right', fontWeight: 'bold' }}>{districtTotal}</td>
                                </tr>
                              );
                           });
                           
                           let absoluteTotal = 0;
                           const gtCells = dates.map(date => {
                              const colTotal = pivot['Grand Total'][date] || 0;
                              absoluteTotal += colTotal;
                              return <td key={'gt-'+date} style={{ padding: '10px', textAlign: 'right', fontWeight: 'bold' }}>{colTotal === 0 ? 0 : colTotal}</td>;
                           });
                           rows.push(
                              <tr key="grand-total" className="subtotal-row grand-total-row">
                                <td colSpan={2} style={{ padding: '10px', textAlign: 'center', fontWeight: 'bold' }}>Grand Total</td>
                                {gtCells}
                                <td style={{ padding: '10px', textAlign: 'right', fontWeight: 'bold' }}>{absoluteTotal}</td>
                              </tr>
                           );
                           return rows;
                        })()}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <>
                    {activeReport === 'last-mile-vehicle-assigned' && (
                      <div className="summary-cards" style={{ marginBottom: '24px', backgroundColor: 'var(--bg-panel)', padding: 'clamp(12px, 2.5vw, 18px)', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '14px' }}>
                          <div>
                            <h3 style={{ margin: 0, fontSize: '1.08rem', color: 'var(--text-main)' }}>
                              LR Assignment Summary ({topNLimit === 'all' ? 'All LRs' : `Top ${topNLimit} LRs by DCs`})
                            </h3>
                            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                              Showing <strong>{lmVehicleSummaryStats.visibleLRs.length}</strong> of <strong>{lmVehicleSummaryStats.filteredLRs.length}</strong> filtered LRs ({lmVehicleSummaryStats.totalDcs.toLocaleString()} Assigned DCs · {lmVehicleSummaryStats.totalMt.toFixed(3)} MT)
                            </div>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <div style={{ position: 'relative', minWidth: 'min(100%, 200px)' }}>
                              <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                              <input
                                type="text"
                                placeholder="Filter LR / Transporter / Vehicle..."
                                value={lrSummarySearch}
                                onChange={(e) => setLrSummarySearch(e.target.value)}
                                style={{
                                  padding: '6px 10px 6px 30px',
                                  borderRadius: '6px',
                                  border: '1px solid var(--border-color)',
                                  background: 'var(--bg-main)',
                                  color: 'var(--text-main)',
                                  fontSize: '0.82rem',
                                  width: '100%'
                                }}
                              />
                            </div>

                            <select
                              value={lmVehicleMinDcs}
                              onChange={(e) => setLmVehicleMinDcs(Number(e.target.value))}
                              style={{ padding: '6px 10px', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-main)', color: 'var(--text-main)', fontSize: '0.82rem', width: 'auto' }}
                              title="Minimum Assigned DCs per LR"
                            >
                              <option value={1}>All DCs (1+)</option>
                              <option value={2}>2+ Assigned DCs</option>
                              <option value={3}>3+ Assigned DCs</option>
                              <option value={5}>5+ Assigned DCs</option>
                            </select>

                            <select
                              value={topNLimit}
                              onChange={(e) => setTopNLimit(e.target.value)}
                              style={{ padding: '6px 10px', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-main)', color: 'var(--text-main)', fontSize: '0.82rem', width: 'auto' }}
                              title="Number of LRs to show in preview"
                            >
                              <option value={10}>Top 10 LRs</option>
                              <option value={25}>Top 25 LRs</option>
                              <option value={50}>Top 50 LRs</option>
                              <option value="all">All LRs ({lmVehicleSummaryStats.filteredLRs.length})</option>
                            </select>

                            <button
                              type="button"
                              className="btn-secondary"
                              onClick={() => {
                                const rowsToExport = lmVehicleSummaryStats.visibleLRs;
                                if (rowsToExport.length === 0) return;
                                const wbSummary = XLSX.utils.book_new();
                                XLSX.utils.book_append_sheet(wbSummary, buildLmVehicleSummaryExcelSheet(rowsToExport), 'LR Assignment Summary');
                                XLSX.writeFile(wbSummary, `GSCSCL_LR_Assignment_Summary_${new Date().toISOString().slice(0, 10)}.xlsx`);
                              }}
                              disabled={lmVehicleSummaryStats.visibleLRs.length === 0}
                              style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                              title="Download LR Assignment Summary Excel"
                            >
                              <FileSpreadsheet size={14} /> Summary Excel
                            </button>

                            <button
                              type="button"
                              className="btn-primary"
                              onClick={() => {
                                const rowsToExport = lmVehicleSummaryStats.visibleLRs;
                                if (rowsToExport.length === 0) return;
                                const doc = new jsPDF({ orientation: 'landscape', format: 'a4' });
                                const pW = doc.internal.pageSize.getWidth();
                                const pH = doc.internal.pageSize.getHeight();
                                const cTitle = localStorage.getItem('companyTitle');
                                const fTitle = cTitle === null ? 'FarEye Technologies Pvt. Ltd.' : cTitle;
                                doc.setFontSize(18);
                                doc.setFont('helvetica', 'bold');
                                if (fTitle.trim()) doc.text(fTitle, pW / 2, 16, { align: 'center' });
                                doc.setFontSize(12);
                                doc.text(`LR Assignment Summary (${rowsToExport.length} LRs)`, pW / 2, 24, { align: 'center' });
                                const filterText = getLmVehicleActiveFilterText();
                                let startY = 32;
                                if (filterText) {
                                  doc.setFontSize(8);
                                  doc.setFont('helvetica', 'normal');
                                  doc.setTextColor(71, 85, 105);
                                  const wrapped = doc.splitTextToSize(`Filters: ${filterText}`, pW - 20);
                                  doc.text(wrapped, 10, 29);
                                  startY = 29 + wrapped.length * 4 + 2;
                                } else {
                                  doc.setLineWidth(0.5);
                                  doc.setDrawColor(200, 200, 200);
                                  doc.line(10, 28, pW - 10, 28);
                                }
                                drawLmVehicleSummaryPdfTable(doc, rowsToExport, startY, true, (d) => {
                                  doc.setFontSize(9);
                                  doc.setTextColor(100, 100, 100);
                                  doc.text(`Page ${d.pageNumber}`, pW - 10, pH - 8, { align: 'right' });
                                });
                                doc.save(`GSCSCL_LR_Assignment_Summary_${new Date().toISOString().slice(0, 10)}.pdf`);
                              }}
                              disabled={lmVehicleSummaryStats.visibleLRs.length === 0}
                              style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                              title="Download LR Assignment Summary PDF"
                            >
                              <FileDown size={14} /> Summary PDF
                            </button>
                          </div>
                        </div>

                        <div className="table-container" style={{ marginTop: 0 }}>
                          <div className="table-scroll-hint">
                            <span>← Swipe horizontally to view all columns →</span>
                          </div>
                          <table style={{ minWidth: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.9rem' }}>
                            <thead>
                              <tr style={{ borderBottom: '2px solid var(--border-color)' }}>
                                <th style={{ padding: '8px', color: 'var(--text-muted)', textAlign: 'center' }}>Sr.</th>
                                <th style={{ padding: '8px', color: 'var(--text-muted)' }}>LR Number</th>
                                <th style={{ padding: '8px', color: 'var(--text-muted)' }}>District</th>
                                <th style={{ padding: '8px', color: 'var(--text-muted)' }}>Transporter</th>
                                <th style={{ padding: '8px', color: 'var(--text-muted)' }}>Vehicle</th>
                                <th style={{ padding: '8px', color: 'var(--text-muted)' }}>GSCSCL Godown(s)</th>
                                <th style={{ padding: '8px', color: 'var(--text-muted)', textAlign: 'right' }}>Assigned DCs</th>
                                <th style={{ padding: '8px', color: 'var(--text-muted)', textAlign: 'right' }}>Total Qty (MT)</th>
                              </tr>
                            </thead>
                            <tbody>
                              {lmVehicleSummaryStats.visibleLRs.length === 0 ? (
                                <tr><td colSpan="8" style={{ padding: '14px', textAlign: 'center', color: 'var(--text-muted)' }}>No LR data matches current filters</td></tr>
                              ) : (
                                <>
                                  {lmVehicleSummaryStats.visibleLRs.map((lr, idx) => (
                                    <tr key={lr.lrNumber} style={{ borderBottom: '1px solid var(--border-color)' }}>
                                      <td style={{ padding: '8px', textAlign: 'center', color: 'var(--text-dim)' }}>{idx + 1}</td>
                                      <td style={{ padding: '8px', fontWeight: '600' }}>{lr.lrNumber}</td>
                                      <td style={{ padding: '8px' }}>{lr.district}</td>
                                      <td style={{ padding: '8px' }}>{lr.transporter}</td>
                                      <td style={{ padding: '8px' }}>{lr.vehicle}</td>
                                      <td style={{ padding: '8px', fontSize: '0.82rem', color: 'var(--text-muted)' }}>{lr.godownsLabel}</td>
                                      <td style={{ padding: '8px', textAlign: 'right', fontWeight: 'bold', color: 'var(--primary-color)' }}>{lr.totalDCs}</td>
                                      <td style={{ padding: '8px', textAlign: 'right' }}>{lr.totalMt.toFixed(3)}</td>
                                    </tr>
                                  ))}
                                  <tr style={{ backgroundColor: 'rgba(255, 91, 0, 0.08)', fontWeight: '700' }}>
                                    <td colSpan="6" style={{ padding: '8px 10px', textAlign: 'right' }}>Total ({lmVehicleSummaryStats.visibleLRs.length} LRs shown):</td>
                                    <td style={{ padding: '8px', textAlign: 'right', color: 'var(--primary-color)' }}>{lmVehicleSummaryStats.visibleLRs.reduce((s, r) => s + r.totalDCs, 0)}</td>
                                    <td style={{ padding: '8px', textAlign: 'right' }}>{lmVehicleSummaryStats.visibleLRs.reduce((s, r) => s + r.totalMt, 0).toFixed(3)}</td>
                                  </tr>
                                </>
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                    
            {activeReport === 'ro-allocation-dsm' && (
              <div className="tab-container" style={{ marginBottom: '20px', display: 'flex', gap: '20px', borderBottom: '1px solid var(--border-color)' }}>
                <button 
                  className={`tab-btn ${roTab === 'flat' ? 'active' : ''}`}
                  onClick={() => setRoTab('flat')}
                  style={{
                    padding: '10px 20px', background: 'none', border: 'none', borderBottom: roTab === 'flat' ? '2px solid var(--primary-color)' : '2px solid transparent',
                    color: roTab === 'flat' ? 'var(--primary-color)' : 'var(--text-muted)', fontWeight: roTab === 'flat' ? '600' : 'normal', cursor: 'pointer', fontSize: '1rem'
                  }}
                >
                  Flat View
                </button>
                <button 
                  className={`tab-btn ${roTab === 'grouped' ? 'active' : ''}`}
                  onClick={() => setRoTab('grouped')}
                  style={{
                    padding: '10px 20px', background: 'none', border: 'none', borderBottom: roTab === 'grouped' ? '2px solid var(--primary-color)' : '2px solid transparent',
                    color: roTab === 'grouped' ? 'var(--primary-color)' : 'var(--text-muted)', fontWeight: roTab === 'grouped' ? '600' : 'normal', cursor: 'pointer', fontSize: '1rem'
                  }}
                >
                  Grouped View (RO ID Totals)
                </button>
              </div>
            )}

            {activeReport === 'first-mile-epod' && (
                      <div className="report-tabs" style={{ display: 'flex', gap: '10px', marginBottom: '16px', borderBottom: '1px solid var(--border-color)', paddingBottom: '0' }}>
                        <button 
                          className={`tab-btn ${firstMileTab === 'pending-list' ? 'active' : ''}`}
                          onClick={() => setFirstMileTab('pending-list')}
                          style={{
                            padding: '10px 20px', background: 'none', border: 'none', borderBottom: firstMileTab === 'pending-list' ? '2px solid var(--primary-color)' : '2px solid transparent',
                            color: firstMileTab === 'pending-list' ? 'var(--primary-color)' : 'var(--text-muted)', fontWeight: firstMileTab === 'pending-list' ? '600' : 'normal', cursor: 'pointer', fontSize: '1rem'
                          }}
                        >
                          Detailed Report
                        </button>
                        <button 
                          className={`tab-btn ${firstMileTab === 'grouped' ? 'active' : ''}`}
                          onClick={() => setFirstMileTab('grouped')}
                          style={{
                            padding: '10px 20px', background: 'none', border: 'none', borderBottom: firstMileTab === 'grouped' ? '2px solid var(--primary-color)' : '2px solid transparent',
                            color: firstMileTab === 'grouped' ? 'var(--primary-color)' : 'var(--text-muted)', fontWeight: firstMileTab === 'grouped' ? '600' : 'normal', cursor: 'pointer', fontSize: '1rem'
                          }}
                        >
                          EPOD Pending and Percentage Report
                        </button>
                      </div>
                    )}
                    <>
                      {activeReport === 'last-mile-epod' && (
                          <div className="report-tabs" style={{ display: 'flex', gap: '10px', marginBottom: '16px', borderBottom: '1px solid var(--border-color)', paddingBottom: '0' }}>
                            <button 
                              className={`tab-btn ${lastMileEpodTab === 'pending' ? 'active' : ''}`}
                              onClick={() => setLastMileEpodTab('pending')}
                              style={{
                                padding: '10px 20px', background: 'none', border: 'none',
                                borderBottom: lastMileEpodTab === 'pending' ? '2px solid var(--primary-color)' : '2px solid transparent',
                                color: lastMileEpodTab === 'pending' ? 'var(--primary-color)' : 'var(--text-muted)',
                                fontWeight: lastMileEpodTab === 'pending' ? '600' : 'normal',
                                cursor: 'pointer', fontSize: '1rem'
                              }}
                            >
                              EPOD Pending Report
                            </button>
                            <button 
                              className={`tab-btn ${lastMileEpodTab === 'trips-summary' ? 'active' : ''}`}
                              onClick={() => setLastMileEpodTab('trips-summary')}
                              style={{
                                padding: '10px 20px', background: 'none', border: 'none',
                                borderBottom: lastMileEpodTab === 'trips-summary' ? '2px solid var(--primary-color)' : '2px solid transparent',
                                color: lastMileEpodTab === 'trips-summary' ? 'var(--primary-color)' : 'var(--text-muted)',
                                fontWeight: lastMileEpodTab === 'trips-summary' ? '600' : 'normal',
                                cursor: 'pointer', fontSize: '1rem'
                              }}
                            >
                              Trip Summary (Godown Wise)
                            </button>
                            <button 
                              className={`tab-btn ${lastMileEpodTab === 'dc-summary' ? 'active' : ''}`}
                              onClick={() => setLastMileEpodTab('dc-summary')}
                              style={{
                                padding: '10px 20px', background: 'none', border: 'none',
                                borderBottom: lastMileEpodTab === 'dc-summary' ? '2px solid var(--primary-color)' : '2px solid transparent',
                                color: lastMileEpodTab === 'dc-summary' ? 'var(--primary-color)' : 'var(--text-muted)',
                                fontWeight: lastMileEpodTab === 'dc-summary' ? '600' : 'normal',
                                cursor: 'pointer', fontSize: '1rem'
                              }}
                            >
                              Trip summary DC wise Report
                            </button>
                            <button 
                              className={`tab-btn ${lastMileEpodTab === 'missing-godowns' ? 'active' : ''}`}
                              onClick={() => setLastMileEpodTab('missing-godowns')}
                              style={{
                                padding: '10px 20px', background: 'none', border: 'none',
                                borderBottom: lastMileEpodTab === 'missing-godowns' ? '2px solid var(--primary-color)' : '2px solid transparent',
                                color: lastMileEpodTab === 'missing-godowns' ? 'var(--primary-color)' : 'var(--text-muted)',
                                fontWeight: lastMileEpodTab === 'missing-godowns' ? '600' : 'normal',
                                cursor: 'pointer', fontSize: '1rem'
                              }}
                            >
                              GSCSCL – Missing Godowns Report
                            </button>
                          </div>
                        )}

                        {activeReport === 'lifting-report' && (
                          <div className="report-tabs" style={{ display: 'flex', gap: '10px', marginBottom: '16px', borderBottom: '1px solid var(--border-color)', paddingBottom: '0' }}>
                            <button 
                              className={`tab-btn ${liftingTab === 'summary' ? 'active' : ''}`}
                              onClick={() => setLiftingTab('summary')}
                              style={{
                                padding: '10px 20px', background: 'none', border: 'none',
                                borderBottom: liftingTab === 'summary' ? '2px solid var(--primary-color)' : '2px solid transparent',
                                color: liftingTab === 'summary' ? 'var(--primary-color)' : 'var(--text-muted)',
                                fontWeight: liftingTab === 'summary' ? '600' : 'normal',
                                cursor: 'pointer', fontSize: '1rem'
                              }}
                            >
                              Lifting Analysis
                            </button>
                            <button 
                              className={`tab-btn ${liftingTab === 'commodity' ? 'active' : ''}`}
                              onClick={() => setLiftingTab('commodity')}
                              style={{
                                padding: '10px 20px', background: 'none', border: 'none',
                                borderBottom: liftingTab === 'commodity' ? '2px solid var(--primary-color)' : '2px solid transparent',
                                color: liftingTab === 'commodity' ? 'var(--primary-color)' : 'var(--text-muted)',
                                fontWeight: liftingTab === 'commodity' ? '600' : 'normal',
                                cursor: 'pointer', fontSize: '1rem'
                              }}
                            >
                              Commodity Wise Lifting Summary
                            </button>
                          </div>
                        )}

                        {activeReport === 'last-mile-epod' && lastMileEpodTab === 'missing-godowns' ? (
                          <LastMileMissingGodowns 
                            rawData={rawData}
                            filteredData={filteredLastMileData}
                            godownMasterList={godownMasterList}
                            onUploadMaster={handleUploadGodownMaster}
                            onResetMaster={handleResetGodownMaster}
                            masterFileName={godownMasterFileName}
                            reportTitle={reportTitle}
                          />
                        ) : activeReport === 'last-mile-epod' && lastMileEpodTab === 'trips-summary' ? (
                          <LastMileTripsSummary data={filteredLastMileData} calculateLastMileGodownTrips={calculateLastMileGodownTrips} visibleColumns={visibleColumns} lrFilterMode={lrFilterMode} setLrFilterMode={setLrFilterMode} />
                        ) : activeReport === 'last-mile-epod' && lastMileEpodTab === 'dc-summary' ? (
                          <LastMileDcSummary data={filteredLastMileData} calculateLastMileDcSummary={calculateLastMileDcSummary} visibleColumns={visibleColumns} lrFilterMode={lrFilterMode} setLrFilterMode={setLrFilterMode} />
                        ) : activeReport === 'lifting-report' && liftingTab === 'commodity' ? (
                          <LiftingCommoditySummary data={filteredLiftingData} calculateLiftingCommoditySummary={calculateLiftingCommoditySummary} visibleColumns={visibleColumns} />
                        ) : (
                          <div className="table-container" style={{ marginTop: 0 }}>
                            <div className="table-scroll-hint">
                              <span>← Swipe horizontally to see all columns →</span>
                            </div>
                            <table>
                        <thead>
                          <tr>
                            {visibleColumns.map(col => (
                              <th key={col.id}>{col.label}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {paginatedData.map((row, index) => {
                            if (row.isSubtotal) {
                              lastDist = null;
                              lastSource = null;
                              const subtotalCols = ['trips', 'deliveryChallan', 'totalTps', 'epodComplete', 'epodPending', 'epodPendingPercent', 'vehicleAssigned', 'dosTpCreated', 'manualTpCreated', 'tpsGenerated', 'liftedQty', 'tripsTracked', 'untracked', 'epodDriver', 'pendingEpodDriver', 'percentEpodDriver', 'epodManager', 'pendingEpodManager', 'percentEpodManager', 'tripCount', 'netWeight', 'remarks', 'epodStatus', 'weighbridgeUsed', 'totalTrips', 'matched', 'mismatched', 'missing', 'quantity', 'No. of Bags/ Tin/Carton/Pouch', 'Bag/Tin/Carton/Pouch weight (in Kg)', 'distance', 'targetQty', 'finalQty'];
                              const firstNumericIndex = visibleColumns.findIndex(c => subtotalCols.includes(c.id));
                              const colSpanBeforeNum = firstNumericIndex > 0 ? firstNumericIndex : visibleColumns.length;
                              const sizeStyle = row.isGrandTotal ? '1.15rem' : '1.05rem';
                              return (
                                <tr key={index} className={row.isGrandTotal ? "subtotal-row grand-total-row" : "subtotal-row"}>
                                  {visibleColumns.map((col, i) => {
                                    if (col.id === 'district') {
                                      return <td key={col.id} colSpan={colSpanBeforeNum} style={{ fontSize: sizeStyle }}>{row.district}</td>;
                                    } else if (subtotalCols.includes(col.id)) {
                                      if (col.id === 'remarks') {
                                         return <td key={col.id} style={{ fontSize: sizeStyle, textAlign: 'center' }}><span className={`status-badge ${row.remarks.includes('Greater') ? 'status-error' : 'status-success'}`}>{row.remarks}</span></td>;
                                      }
                                      const val = row[col.id];
                                      return <td key={col.id} style={{ fontSize: sizeStyle, textAlign: 'center' }}>{val === 0 ? 0 : val}</td>;
                                    } else if (i < firstNumericIndex || firstNumericIndex === -1) {
                                      return null; 
                                    } else {
                                      return <td key={col.id}></td>;
                                    }
                                  })}
                                </tr>
                              );
                            }
                            
                            const isDistSame = lastDist === row.district;
                            const isSourceSame = lastDist === row.district && lastSource === row.sourceLoc;
                            
                            lastDist = row.district;
                            lastSource = row.sourceLoc;

                            let statusClass = 'status-pending';
                            if (row.status === 'Completed') statusClass = 'status-success';
                            else if (row.status === 'End Trip Pending') statusClass = 'status-warning';
                            else if (row.status === 'Start Trip Pending') statusClass = 'status-error';

                            const displayDist = !isDistSame ? row.district : '';
                            const displaySource = !isSourceSame ? row.sourceLoc : '';

                            return (
                              <tr key={index} className="data-row">
                                {visibleColumns.map(col => {
                                  let content;
                                  switch(col.id) {
                                    case 'refNo': 
                                      content = <span style={{ fontWeight: '500', color: 'var(--accent)' }}>{row.refNo}</span>; 
                                      break;
                                    case 'district': 
                                      content = <span style={{ fontWeight: displayDist ? '700' : 'normal', color: displayDist ? 'var(--text-main)' : 'inherit' }}>{displayDist}</span>; 
                                      break;
                                    case 'sourceLoc': 
                                      content = <span style={{ fontWeight: displaySource ? '500' : 'normal' }}>{displaySource}</span>; 
                                      break;
                                    
                                    case 'transporter': content = row.transporter; break;
                                    case 'godown': content = row.godown; break;
                                    case 'tpDate': content = row.tpDate; break;
                                    case 'createdAt': content = row.createdAt; break;
                                    case 'startDate': 
                                      content = row.startDate === 'PENDING' ? <span className="status-badge status-error">PENDING</span> : row.startDate; 
                                      break;
                                    case 'endDate': 
                                      content = row.endDate === 'PENDING' ? <span className="status-badge status-warning">PENDING</span> : row.endDate; 
                                      break;
                                    case 'pendingDays': content = row.pendingDays; break;
                                    case 'epodStatus': {
                                      const isComp = String(row.epodStatus || '').toLowerCase().includes('complete');
                                      content = <span className={`status-badge ${isComp ? 'status-success' : 'status-warning'}`}>{row.epodStatus || 'Pending EPOD'}</span>;
                                      break;
                                    }
                                    case 'status': 
                                      content = <span className={`status-badge ${statusClass}`}>{row.status}</span>; 
                                      break;
                                    case 'remarks':
                                      content = <span className={`status-badge ${row.remarks.includes('Greater') ? 'status-error' : 'status-success'}`}>{row.remarks}</span>;
                                      break;
                                    case 'vehicle': content = row.vehicle; break;
                                    case 'source': content = row.source; break;
                                    case 'dest': content = row.dest; break;
                                    case 'hrs': 
                                    case 'tripCount':
                                    case 'netWeight':
                                    case 'trips': 
                                    case 'totalTps':
                                    case 'deliveryChallan': 
                                    case 'epodComplete': 
                                    case 'epodPending': 
                                    case 'epodPendingPercent': 
                                    case 'totalTrips':
                                    case 'matched':
                                    case 'mismatched':
                                    case 'missing': 
                                      content = <div style={{ textAlign: 'center' }}>{row[col.id] === 0 ? 0 : row[col.id]}</div>; 
                                      break;
                                    default: 
                                      if (row[col.id] !== undefined) {
                                        let val = row[col.id];
                                        if (col.id === 'liftedQty' && typeof val === 'number') {
                                            val = val.toFixed(2);
                                            const maxVal = Math.max(...displayData.filter(r => !r.isSubtotal).map(r => r.liftedQty || 0), 1);
                                            const ratio = row.liftedQty / maxVal;
                                            const r = Math.round(248 + (99 - 248) * ratio);
                                            const g = Math.round(105 + (190 - 105) * ratio);
                                            const b = Math.round(107 + (123 - 107) * ratio);
                                            content = <div style={{ textAlign: 'center', backgroundColor: `rgb(${r},${g},${b})`, color: '#000', fontWeight: '500', padding: '4px', borderRadius: '4px' }}>{val}</div>;
                                        } else {
                                            content = <div style={{ textAlign: 'center' }}>{val === 0 ? 0 : val}</div>;
                                        }
                                      } else {
                                        content = '';
                                      }
                                  }
                                  return <td key={col.id}>{content}</td>;
                                })}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                  )}

                    {/* Pagination Controls */}
                    {displayData.length > 0 && (activeReport !== 'last-mile-epod' || (lastMileEpodTab !== 'trips-summary' && lastMileEpodTab !== 'dc-summary')) && (activeReport !== 'lifting-report' || liftingTab !== 'commodity') && (
                      <div className="pagination-bar">
                         <div className="pagination-info">
                            <span>
                               Showing {((currentPage - 1) * itemsPerPage) + 1} to {Math.min(currentPage * itemsPerPage, displayData.length)} of {displayData.length} rows ({displayData.filter(d => !d.isSubtotal).reduce((sum, d) => sum + (d._rawTrips || 1), 0)} actual trips)
                            </span>
                            <select 
                              value={itemsPerPage} 
                              onChange={(e) => { setItemsPerPage(Number(e.target.value)); setCurrentPage(1); }}
                            >
                               <option value={50}>50 per page</option>
                               <option value={100}>100 per page</option>
                               <option value={500}>500 per page</option>
                               <option value={1000}>1000 per page</option>
                            </select>
                         </div>
                         
                         <div className="pagination-controls">
                            <button 
                               className="btn-secondary" 
                               disabled={currentPage === 1}
                               onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                               style={{ padding: '6px 12px', opacity: currentPage === 1 ? 0.5 : 1 }}
                            >
                               Previous
                            </button>
                            
                            <span className="pagination-page-label">
                               Page {currentPage} of {totalPages}
                            </span>
                            
                            <button 
                               className="btn-secondary" 
                               disabled={currentPage === totalPages}
                               onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                               style={{ padding: '6px 12px', opacity: currentPage === totalPages ? 0.5 : 1 }}
                            >
                               Next
                            </button>
                          </div>
                       </div>
                     )}
                     </>
                  </>
                )}
              </div>
              )}
              </>
            )}
          </>
        )}


        {/* Monthly Overview Dashboard */}
        {activeReport === 'monthly' && (
          <MonthlyOverview reportData={reportData} onNavigateReport={handleMenuClick} />
        )}

        {/* History View */}
        {activeReport === 'history' && (
          <div className="history-page-wrap">
            <div className="page-header" style={{ marginBottom: '20px' }}>
               <h2 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '12px', margin: 0 }}>
                 <History size={24} style={{ color: 'var(--accent-primary)' }} />
                 Saved Reports History
               </h2>
            </div>
            
            {historyList.length === 0 ? (
               <div className="coming-soon-container">
                 <FolderOpen className="coming-soon-icon" size={64} />
                 <h2 className="coming-soon-title">No Saved Reports</h2>
                 <p className="coming-soon-subtitle">Generate a report and click "Save to History" to view it here later.</p>
               </div>
            ) : (
               <div className="glass-panel" style={{ padding: '20px' }}>
                 <div className="table-responsive">
                   <table className="report-table">
                     <thead>
                       <tr>
                         <th>Report Title</th>
                         <th>Report Type</th>
                         <th>Saved Date & Time</th>
                         <th style={{ textAlign: 'right' }}>Actions</th>
                       </tr>
                     </thead>
                     <tbody>
                       {historyList.map(item => (
                         <tr key={item.id} className="table-row-hover">
                           <td style={{ fontWeight: '600', color: 'var(--text-main)' }}>{item.title}</td>
                           <td style={{ textTransform: 'capitalize', color: 'var(--text-muted)' }}>{String(item.type).replace(/-/g, ' ')}</td>
                           <td style={{ color: 'var(--text-muted)' }}>{new Date(item.timestamp).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
                           <td style={{ textAlign: 'right' }}>
                             <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                               <button className="btn-primary" onClick={() => handleOpenHistoryItem(item)} title="Open Report" style={{ padding: '6px 12px', fontSize: '0.9rem' }}>
                                 <FolderOpen size={16} /> Open
                               </button>
                               <button className="btn-secondary" style={{ color: '#ef4444', padding: '6px 12px', fontSize: '0.9rem' }} onClick={() => handleDeleteHistoryItem(item.id)} title="Delete Report">
                                 <Trash2 size={16} /> Delete
                               </button>
                             </div>
                           </td>
                         </tr>
                       ))}
                     </tbody>
                   </table>
                 </div>
               </div>
            )}
          </div>
        )}

        {/* Config Modal */}
        {showConfigModal && (
          <div className="modal-overlay" onClick={(e) => { if (e.target.className === 'modal-overlay') setShowConfigModal(false) }}>
            <div className="modal-content">
              <div className="modal-header">
                <h3>Configure Columns</h3>
                <button onClick={() => setShowConfigModal(false)} className="close-btn" style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={20} /></button>
              </div>
              <div className="modal-body" style={{ padding: '20px', maxHeight: '60vh', overflowY: 'auto' }}>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: 0, marginBottom: '16px' }}>Drag handles to reorder. Toggle checkbox to show/hide.</p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {columnConfig.map((col, index) => (
                    <div 
                      key={col.id} 
                      className="column-list-item"
                      draggable
                      onDragStart={(e) => handleColDragStart(e, index)}
                      onDragEnd={handleColDragEnd}
                      onDragOver={(e) => handleColDragOver(e, index)}
                    >
                      <GripVertical size={16} style={{ color: 'var(--text-dim)', cursor: 'grab' }} />
                      <input 
                        type="checkbox" 
                        checked={col.visible} 
                        onChange={() => toggleColumnVisibility(index)}
                        id={`col-${col.id}`}
                        style={{ cursor: 'pointer', width: '16px', height: '16px' }}
                      />
                      <label htmlFor={`col-${col.id}`} style={{ flex: 1, cursor: 'pointer', fontSize: '0.95rem', margin: 0, userSelect: 'none' }}>{col.label}</label>
                    </div>
                  ))}
                </div>
              </div>
              <div className="modal-footer" style={{ padding: '16px 20px', borderTop: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between' }}>
                <button className="btn-secondary" onClick={() => {
                    let defaultConf = DEFAULT_GM_CONFIG;
                    if (activeReport === 'first-mile-epod') {
                        defaultConf = firstMileTab === 'grouped' ? DEFAULT_FIRST_MILE_EPOD_GROUPED_CONFIG : DEFAULT_EPOD_CONFIG;
                    }
                    else if (activeReport === 'ro-allocation-dsm') defaultConf = DEFAULT_RO_ALLOCATION_CONFIG;
                    else if (activeReport === 'last-mile-epod') {
                        defaultConf = lastMileEpodTab === 'dc-summary'
        ? [...DEFAULT_LAST_MILE_DC_SUMMARY_CONFIG]
        : lastMileEpodTab === 'trips-summary' ? DEFAULT_LAST_MILE_TRIPS_SUMMARY_CONFIG : DEFAULT_LAST_MILE_EPOD_CONFIG;
                    }
                    else if (activeReport === 'last-mile-vehicle-assigned') defaultConf = DEFAULT_LAST_MILE_VEHICLE_ASSIGNED_CONFIG;
                    else if (activeReport === 'last-mile-imei') defaultConf = DEFAULT_LAST_MILE_IMEI_CONFIG;
                    else if (activeReport === 'last-mile-commodity') defaultConf = DEFAULT_LAST_MILE_COMMODITY_CONFIG;
                    else if (activeReport === 'miller-to-godown') defaultConf = DEFAULT_MG_CONFIG;
                    else if (activeReport === 'lifting-report') defaultConf = liftingTab === 'commodity' ? DEFAULT_LIFTING_COMMODITY_CONFIG : DEFAULT_LIFTING_CONFIG;
                    else if (activeReport === 'multi-trip-analysis') defaultConf = DEFAULT_MULTI_TRIP_CONFIG;
                    else if (activeReport === 'eta-route') defaultConf = DEFAULT_ETA_ROUTE_CONFIG;
                    else if (activeReport === 'vehicle-assigned') defaultConf = DEFAULT_VEHICLE_ASSIGNED_CONFIG;
                    else if (activeReport === 'weighbridge-report') defaultConf = DEFAULT_WEIGHBRIDGE_CONFIG;
                    else if (activeReport === 'epod-photo-analysis' || activeReport === 'image-gallery') defaultConf = DEFAULT_EPOD_PHOTO_ANALYSIS_CONFIG;
                    else if (activeReport === 'login-activity') defaultConf = DEFAULT_LOGIN_ACTIVITY_CONFIG;
                    else if (activeReport === 'lm-alerts') defaultConf = DEFAULT_LM_ALERTS_CONFIG;
                    else if (activeReport === 'last-mile-insight') defaultConf = DEFAULT_LAST_MILE_INSIGHT_CONFIG;
                    else if (activeReport === 'lifting-against-allotment') defaultConf = DEFAULT_LIFTING_ALLOTMENT_CONFIG;
                    else if (activeReport === 'first-mile-vehicle-registered') defaultConf = fmVehicleTab === 'vehicles' ? DEFAULT_FM_VEHICLE_DETAIL_CONFIG : (fmVehicleTab === 'count-summary' ? DEFAULT_FM_VEHICLE_COUNT_SUMMARY_CONFIG : DEFAULT_FM_VEHICLE_SUMMARY_CONFIG);
                    saveConfig(defaultConf.map(c => ({...c})));
                  }}>Reset</button>
                <button className="btn-primary" onClick={() => setShowConfigModal(false)}>Done</button>
              </div>
            </div>
          </div>
        )}

        {/* PDF Export Orientation Modal */}
        {showPdfOrientationModal && (
          <div className="modal-overlay" onClick={(e) => { if (e.target.className === 'modal-overlay') setShowPdfOrientationModal(false); }}>
            <div className="modal-content" style={{ maxWidth: '440px', padding: '24px', borderRadius: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <FileDown size={20} style={{ color: 'var(--accent-primary, #6366f1)' }} />
                  PDF Export Orientation
                </h3>
                <button onClick={() => setShowPdfOrientationModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}>
                  <X size={18} />
                </button>
              </div>
              
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '20px', lineHeight: '1.4' }}>
                તમારા રિપોર્ટ માટે યોગ્ય PDF ઓરિએન્ટેશન (Orientation) પસંદ કરો:
              </p>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '24px' }}>
                {/* Portrait Option */}
                <div 
                  onClick={() => setPdfOrientation('portrait')}
                  style={{
                    padding: '16px',
                    borderRadius: '12px',
                    border: pdfOrientation === 'portrait' ? '2px solid var(--accent-primary, #6366f1)' : '1px solid var(--border-color)',
                    backgroundColor: pdfOrientation === 'portrait' ? 'rgba(99, 102, 241, 0.08)' : 'var(--bg-panel)',
                    cursor: 'pointer',
                    textAlign: 'center',
                    transition: 'all 0.2s ease'
                  }}
                >
                  <div style={{
                    width: '36px',
                    height: '48px',
                    border: '2px solid',
                    borderColor: pdfOrientation === 'portrait' ? 'var(--accent-primary, #6366f1)' : 'var(--text-muted)',
                    borderRadius: '4px',
                    margin: '0 auto 10px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: pdfOrientation === 'portrait' ? 'rgba(99, 102, 241, 0.15)' : 'transparent'
                  }}>
                    <FileText size={18} style={{ color: pdfOrientation === 'portrait' ? 'var(--accent-primary, #6366f1)' : 'var(--text-muted)' }} />
                  </div>
                  <div style={{ fontSize: '0.92rem', fontWeight: '700', color: 'var(--text-main)' }}>
                    Portrait (ઊભી)
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                    Standard A4 Vertical
                  </div>
                </div>

                {/* Landscape Option */}
                <div 
                  onClick={() => setPdfOrientation('landscape')}
                  style={{
                    padding: '16px',
                    borderRadius: '12px',
                    border: pdfOrientation === 'landscape' ? '2px solid var(--accent-primary, #6366f1)' : '1px solid var(--border-color)',
                    backgroundColor: pdfOrientation === 'landscape' ? 'rgba(99, 102, 241, 0.08)' : 'var(--bg-panel)',
                    cursor: 'pointer',
                    textAlign: 'center',
                    transition: 'all 0.2s ease'
                  }}
                >
                  <div style={{
                    width: '50px',
                    height: '36px',
                    border: '2px solid',
                    borderColor: pdfOrientation === 'landscape' ? 'var(--accent-primary, #6366f1)' : 'var(--text-muted)',
                    borderRadius: '4px',
                    margin: '7px auto 17px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: pdfOrientation === 'landscape' ? 'rgba(99, 102, 241, 0.15)' : 'transparent'
                  }}>
                    <FileText size={18} style={{ color: pdfOrientation === 'landscape' ? 'var(--accent-primary, #6366f1)' : 'var(--text-muted)' }} />
                  </div>
                  <div style={{ fontSize: '0.92rem', fontWeight: '700', color: 'var(--text-main)' }}>
                    Landscape (આડી)
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                    Wide A4 Horizontal
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                <button 
                  className="btn-secondary"
                  onClick={() => setShowPdfOrientationModal(false)}
                  style={{ padding: '8px 16px', fontSize: '0.85rem' }}
                >
                  Cancel
                </button>
                <button 
                  className="btn-primary"
                  onClick={() => {
                    setShowPdfOrientationModal(false);
                    exportPDF(pdfOrientation);
                  }}
                  style={{
                    padding: '8px 20px',
                    fontSize: '0.85rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <FileDown size={15} />
                  Download {pdfOrientation === 'landscape' ? 'Landscape' : 'Portrait'} PDF
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Version Info & Release Notes Modal */}
        {showVersionModal && (
          <div className="modal-overlay" onClick={(e) => { if (e.target.className === 'modal-overlay') setShowVersionModal(false); }}>
            <div className="modal-content" style={{ maxWidth: '580px' }}>
              <div
                style={{
                  padding: '22px 24px',
                  background: 'radial-gradient(circle at 90% 15%, rgba(255,91,0,0.28), transparent 55%), linear-gradient(135deg, #090E1A 0%, #0F172A 100%)',
                  color: '#FFFFFF',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  borderBottom: '1px solid rgba(255,255,255,0.1)'
                }}
              >
                <div>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                    <span className="version-dot"></span>
                    <span style={{ fontSize: '0.75rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.08em', color: '#FF9A62' }}>
                      {APP_VERSION} · {RELEASE_DATE}
                    </span>
                  </div>
                  <h3 style={{ margin: 0, color: '#FFFFFF', fontSize: '1.22rem', fontWeight: '800' }}>{APP_NAME}</h3>
                </div>
                <button
                  onClick={() => setShowVersionModal(false)}
                  className="close-btn"
                  style={{ background: 'rgba(255,255,255,0.1)', borderColor: 'rgba(255,255,255,0.18)', color: '#FFFFFF' }}
                  title="Close"
                >
                  <X size={18} />
                </button>
              </div>
              <div style={{ padding: '20px 24px', maxHeight: '62vh', overflowY: 'auto', background: '#F8FAFC' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                  <span style={{ fontSize: '0.82rem', fontWeight: '700', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    What&apos;s New in {APP_VERSION}
                  </span>
                  <span className="status-badge status-success">Active Release</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {RELEASE_NOTES.map((item, idx) => (
                    <div
                      key={idx}
                      style={{
                        background: '#FFFFFF',
                        padding: '13px 15px',
                        borderRadius: '12px',
                        border: '1px solid rgba(15,23,42,0.08)',
                        boxShadow: '0 2px 6px rgba(15,23,42,0.04)',
                        display: 'flex',
                        gap: '12px',
                        alignItems: 'flex-start'
                      }}
                    >
                      <span
                        style={{
                          width: '24px',
                          height: '24px',
                          borderRadius: '7px',
                          background: 'linear-gradient(135deg, #FF5B00, #F59E0B)',
                          color: '#FFFFFF',
                          fontSize: '0.75rem',
                          fontWeight: '800',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                          marginTop: '1px'
                        }}
                      >
                        {idx + 1}
                      </span>
                      <div>
                        <div style={{ fontWeight: '700', fontSize: '0.9rem', color: 'var(--text-main)', marginBottom: '3px' }}>
                          {item.title}
                        </div>
                        <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', lineHeight: '1.48' }}>
                          {item.description}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="modal-footer" style={{ padding: '14px 24px', background: '#FFFFFF' }}>
                <button className="btn-primary" onClick={() => setShowVersionModal(false)} style={{ width: '100%' }}>
                  Continue to Dashboard
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Amul Multi-Portal Views (Persisted state across tabs) */}
        {(activeReport === 'amul' || activeReport.startsWith('amul-')) && (
          <AmulDashboard 
            showToast={showToast} 
            initialView={
              activeReport === 'amul' || activeReport === 'amul-welcome' ? 'welcome' :
              activeReport === 'amul-dashboard' ? 'all' :
              activeReport === 'amul-customize-columns' ? 'customize-columns' :
              activeReport.replace('amul-', '')
            }
            onTabChange={(targetView) => {
              const reportKey = targetView === 'welcome' ? 'amul-welcome' :
                                targetView === 'all' ? 'amul-dashboard' :
                                targetView === 'customize-columns' ? 'amul-customize-columns' :
                                'amul-' + targetView;
              if (activeReport !== reportKey) {
                handleMenuClick(reportKey);
              }
            }}
          />
        )}

        {activeReport === 'sms-template' && (
          <SmsTemplate />
        )}

        {activeReport === 'weighbridge-vendors' && (
          <WeighbridgeVendors vendors={weighbridgeVendors} setVendors={handleSaveVendors} />
        )}

      </div>
      
      {toastConfig.isOpen && (
        <div
          className="app-toast"
          style={{
            backgroundColor: toastConfig.type === 'error' ? '#ef4444' : '#10b981'
          }}
        >
          {toastConfig.type === 'error' ? <AlertCircle size={22} style={{ flexShrink: 0 }} /> : <CheckCircle size={22} style={{ flexShrink: 0 }} />}
          <span style={{ fontWeight: '600', fontSize: '0.95rem', letterSpacing: '0.2px' }}>{toastConfig.message}</span>
          <style>{`@keyframes butterflyIn { 0% { transform: translateY(100px) scale(0.8) rotate(5deg); opacity: 0; } 100% { transform: translateY(0) scale(1) rotate(0deg); opacity: 1; } }`}</style>
        </div>
      )}
    </div>
  );
}

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, info: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error("ErrorBoundary caught an error", error, info);
    this.setState({ info });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: '40px', color: 'red', fontFamily: 'sans-serif' }}>
          <h2>Something went wrong.</h2>
          <details style={{ whiteSpace: 'pre-wrap', background: '#f8f8f8', padding: '20px', borderRadius: '8px' }}>
            {this.state.error && this.state.error.toString()}
            <br />
            {this.state.info && this.state.info.componentStack}
          </details>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function AppWrapper() {
  return (
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
}

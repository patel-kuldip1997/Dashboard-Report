import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Images,
  Search,
  CheckSquare,
  Square,
  FileDown,
  Download,
  AlertTriangle,
  X,
  ZoomIn,
  ZoomOut,
  RotateCw,
  RefreshCw,
  Image as ImageIcon,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  MapPin,
  Building2,
  Copy,
  ExternalLink,
  Check,
  RotateCcw,
  Maximize2,
  Minimize2,
  LayoutGrid,
  Rows3,
  Play,
  Pause,
  Truck,
  Calendar,
  Sparkles,
  FileSpreadsheet
} from 'lucide-react';
import jsPDF from 'jspdf';
import * as XLSX from 'xlsx';

const cleanImageUrl = (raw) => {
  if (!raw || typeof raw !== 'string') return '';
  let str = raw.trim();
  const match = str.match(/HYPERLINK\s*\(\s*["']([^"']+)["']/i);
  if (match) str = match[1].trim();
  str = str.replace(/^["']|["']$/g, '').trim();
  const lower = str.toLowerCase();
  if (!str || lower === 'n/a' || lower === 'na' || lower === 'null' || lower === 'undefined' || lower === '-' || lower === '#n/a' || lower === 'none') {
    return '';
  }
  if (str.startsWith('data:image') || str.startsWith('blob:')) {
    return str;
  }
  const urlMatch = str.match(/https?:\/\/[^\s"'<>|,\r\n]+/i);
  if (urlMatch) {
    return urlMatch[0].trim();
  }
  return '';
};

const isImageResponseBlob = (res, blob) => {
  if (!blob || blob.size <= 100) return false;
  const resType = (res?.headers?.get('content-type') || '').toLowerCase();
  const blobType = (blob.type || '').toLowerCase();
  if (resType.includes('text/html') || blobType.includes('text/html') || resType.includes('application/json') || blobType.includes('application/json')) {
    return false;
  }
  if (!blobType || blobType.startsWith('image/') || blobType === 'application/octet-stream') {
    return true;
  }
  return false;
};

const buildImageCandidateUrls = (rawUrl) => {
  const cleanUrl = cleanImageUrl(rawUrl);
  if (!cleanUrl) return [];
  if (cleanUrl.startsWith('data:image') || cleanUrl.startsWith('blob:')) {
    return [cleanUrl];
  }
  const list = [cleanUrl];
  if (cleanUrl.startsWith('http://')) {
    list.push(cleanUrl.replace(/^http:\/\//i, 'https://'));
  }
  list.push(`/api/image-proxy?url=${encodeURIComponent(cleanUrl)}`);
  const noProtocolUrl = cleanUrl.replace(/^https?:\/\//i, '');
  list.push(`https://images.weserv.nl/?url=${encodeURIComponent(noProtocolUrl)}&output=jpg&q=85`);
  return Array.from(new Set(list));
};

function GalleryImage({ src, alt, className = '', style, loading = 'lazy', compact = false, showFallbackLink = true }) {
  const candidates = useMemo(() => buildImageCandidateUrls(src), [src]);
  const [attemptIdx, setAttemptIdx] = useState(0);
  const [isLoaded, setIsLoaded] = useState(false);
  const imgRef = useRef(null);

  useEffect(() => {
    setAttemptIdx(0);
    setIsLoaded(false);
  }, [src]);

  useEffect(() => {
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setIsLoaded(true);
    }
  }, [attemptIdx, src]);

  if (candidates.length === 0 || attemptIdx >= candidates.length) {
    if (compact) {
      return (
        <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(239,68,68,0.1)', color: '#ef4444', fontSize: '0.68rem', fontWeight: '700' }}>
          N/A
        </div>
      );
    }
    return (
      <div style={{ textAlign: 'center', padding: '16px', color: '#f87171', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
        <AlertTriangle size={26} style={{ opacity: 0.9 }} />
        <div style={{ fontSize: '0.78rem', fontWeight: '700' }}>Unable to preview image</div>
        {showFallbackLink && src && (
          <a
            href={cleanImageUrl(src) || src}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            style={{ fontSize: '0.74rem', color: '#38bdf8', display: 'inline-flex', alignItems: 'center', gap: '4px', textDecoration: 'underline' }}
          >
            <ExternalLink size={12} /> Open Original
          </a>
        )}
      </div>
    );
  }

  const activeSrc = candidates[attemptIdx];

  return (
    <>
      {!isLoaded && !compact && (
        <div className="ig-shimmer-loader" aria-hidden="true">
          <ImageIcon size={24} style={{ opacity: 0.35, color: '#94a3b8' }} />
        </div>
      )}
      <img
        ref={imgRef}
        src={activeSrc}
        alt={alt}
        className={className}
        loading={loading}
        referrerPolicy="no-referrer"
        style={{
          ...style,
          opacity: isLoaded ? 1 : 0,
          transition: 'opacity 0.25s ease, transform 0.35s cubic-bezier(0.22, 1, 0.36, 1)'
        }}
        onLoad={() => setIsLoaded(true)}
        onError={() => {
          setIsLoaded(false);
          setAttemptIdx(prev => prev + 1);
        }}
      />
    </>
  );
}

const blobToBase64 = (blob) => {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
};

const getBase64ImageFromUrl = async (imageUrl) => {
  const cleanUrl = cleanImageUrl(imageUrl);
  if (!cleanUrl || cleanUrl.length < 10) return null;

  try {
    const proxyUrl = `/api/image-proxy?url=${encodeURIComponent(cleanUrl)}`;
    const res = await fetch(proxyUrl);
    if (res.ok) {
      const blob = await res.blob();
      if (isImageResponseBlob(res, blob)) {
        const base64 = await blobToBase64(blob);
        if (base64) return base64;
      }
    }
  } catch {
    // Continue
  }

  try {
    const res = await fetch(cleanUrl, { mode: 'cors', referrerPolicy: 'no-referrer' });
    if (res.ok) {
      const blob = await res.blob();
      if (isImageResponseBlob(res, blob)) {
        const base64 = await blobToBase64(blob);
        if (base64) return base64;
      }
    }
  } catch {
    // Continue
  }

  try {
    const noProtocolUrl = cleanUrl.replace(/^https?:\/\//, '');
    const weservUrl = `https://images.weserv.nl/?url=${encodeURIComponent(noProtocolUrl)}&output=jpg&q=85`;
    const res = await fetch(weservUrl);
    if (res.ok) {
      const blob = await res.blob();
      if (isImageResponseBlob(res, blob)) {
        const base64 = await blobToBase64(blob);
        if (base64) return base64;
      }
    }
  } catch {
    // Continue
  }

  try {
    const corsProxyUrl = `https://corsproxy.io/?${encodeURIComponent(cleanUrl)}`;
    const res = await fetch(corsProxyUrl);
    if (res.ok) {
      const blob = await res.blob();
      if (isImageResponseBlob(res, blob)) {
        const base64 = await blobToBase64(blob);
        if (base64) return base64;
      }
    }
  } catch {
    // Continue
  }

  return null;
};

const PHOTO_TYPE_META = {
  start_trip_photo: {
    accent: '#2563EB',
    gradient: 'linear-gradient(135deg, #2563EB 0%, #3B82F6 100%)',
    softBg: 'rgba(37, 99, 235, 0.12)',
    text: '#1D4ED8'
  },
  end_trip_photo: {
    accent: '#F59E0B',
    gradient: 'linear-gradient(135deg, #D97706 0%, #F59E0B 100%)',
    softBg: 'rgba(245, 158, 11, 0.14)',
    text: '#B45309'
  },
  godown_manager_epod: {
    accent: '#10B981',
    gradient: 'linear-gradient(135deg, #059669 0%, #10B981 100%)',
    softBg: 'rgba(16, 185, 129, 0.12)',
    text: '#047857'
  },
  start_trip_image: {
    accent: '#2563EB',
    gradient: 'linear-gradient(135deg, #2563EB 0%, #3B82F6 100%)',
    softBg: 'rgba(37, 99, 235, 0.12)',
    text: '#1D4ED8'
  },
  epod_image: {
    accent: '#10B981',
    gradient: 'linear-gradient(135deg, #059669 0%, #10B981 100%)',
    softBg: 'rgba(16, 185, 129, 0.12)',
    text: '#047857'
  },
  signature: {
    accent: '#8B5CF6',
    gradient: 'linear-gradient(135deg, #7C3AED 0%, #8B5CF6 100%)',
    softBg: 'rgba(139, 92, 246, 0.12)',
    text: '#6D28D9'
  },
  not_delivered: {
    accent: '#EF4444',
    gradient: 'linear-gradient(135deg, #DC2626 0%, #EF4444 100%)',
    softBg: 'rgba(239, 68, 68, 0.12)',
    text: '#B91C1C'
  }
};

export default function ImageGalleryDashboard({ data, rawData }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [districtFilter, setDistrictFilter] = useState('All');
  const [godownFilter, setGodownFilter] = useState('All');
  const [dateFilter, setDateFilter] = useState('All');
  const [photoTypeFilter, setPhotoTypeFilter] = useState('All');
  const [includeSignatures, setIncludeSignatures] = useState(false);

  const [galleryMode, setGalleryMode] = useState('wall'); // 'wall' (all tiles) | 'trips' (grouped trip strips)
  const [fitMode, setFitMode] = useState('cover'); // 'cover' (edge-to-edge gallery) | 'contain' (full uncropped)
  const [gridDensity, setGridDensity] = useState('standard'); // 'compact' | 'standard' | 'large'
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [copiedText, setCopiedText] = useState('');

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(48);

  // Lightbox Gallery Viewer
  const [lightboxIndex, setLightboxIndex] = useState(null);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [isSlideshow, setIsSlideshow] = useState(false);
  const [isDownloadingImg, setIsDownloadingImg] = useState(false);

  // PDF Export Modal
  const [showPdfModal, setShowPdfModal] = useState(false);
  const [pdfOrientation, setPdfOrientation] = useState('landscape');
  const [pdfGridLayout, setPdfGridLayout] = useState('3x2');
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [pdfProgress, setPdfProgress] = useState(0);

  // Flatten trips into individual photo items AND preserve grouped trip records
  const { allPhotos, allTrips, totalTrips, hasSignatures, detectedMileType } = useMemo(() => {
    const rawList = data || rawData || [];
    const photos = [];
    const trips = [];
    let sigFound = false;
    let firstMileHits = 0;
    let lastMileHits = 0;

    for (let i = 0; i < rawList.length; i++) {
      const item = rawList[i];
      if (!item) continue;

      const isFmRow = item.mileType === 'first-mile' || Boolean(item.endTripPhoto || item['start_trip_photo'] || item['end_trip_photo'] || item['Photo']);
      if (isFmRow) firstMileHits++;
      else lastMileHits++;

      const vehicle = String(item.vehicle || item['Vehicle Number User'] || item['Vehicle Number'] || item['Vehicle'] || '').trim() || 'N/A';
      const refNo = String(item.refNo || item['Reference Number'] || item['Delivery Challan Number'] || item['DC Number'] || '').trim() || 'N/A';
      const district = String(item.district || item['District'] || item['District Name'] || '').trim() || 'N/A';
      const godown = String(item.godown || item['Destination Godown'] || item['GSCSCL Godown'] || item['Godown Name'] || '').trim() || 'N/A';
      const sourceGodown = String(item.sourceGodown || item['Source Godown'] || '').trim();
      const tpNumber = String(item.tpNumber || item['TP Number'] || '').trim();
      const roNumber = String(item.roNumber || item['RO Number'] || '').trim();
      const commodity = String(item.commodity || item['Commodity'] || '').trim();
      const transporter = String(item.transporter || item['Transporter Name'] || '').trim();
      const tripDate = String(item.tripDate || item['TP date'] || item['DC Creation Date'] || item['Created At'] || '').trim() || 'N/A';
      const baseUid = item.id ? String(item.id) : `row_${i + 1}`;

      const startUrl = cleanImageUrl(item.startTripImage || item['start_trip_photo'] || item['Start Trip Image'] || item['Start Trip Photo'] || '');
      const endUrl = cleanImageUrl(item.endTripPhoto || item['end_trip_photo'] || item['End Trip Photo'] || '');
      const epodUrl = isFmRow
        ? cleanImageUrl(item.epodImage || item['Photo'] || item['photo'] || '')
        : cleanImageUrl(item.epodImage || item['EPOD Image'] || item['Delivered Photo'] || '');
      const sigUrl = cleanImageUrl(item.signatureImage || item['Signature'] || item['EPOD Signature'] || '');
      const notDelivUrl = cleanImageUrl(item.notDeliveredImage || item['EPOD Not Delivered Image'] || '');

      const commonMeta = {
        rowIndex: i + 1,
        tripUid: baseUid,
        mileType: isFmRow ? 'first-mile' : 'last-mile',
        vehicle,
        refNo,
        district,
        godown,
        sourceGodown,
        tpNumber,
        roNumber,
        commodity,
        transporter,
        tripDate
      };

      const tripPhotos = [];

      if (startUrl) {
        const pObj = {
          ...commonMeta,
          _uid: `${baseUid}_start`,
          typeKey: isFmRow ? 'start_trip_photo' : 'start_trip_image',
          typeLabel: isFmRow ? 'start_trip_photo' : 'Start Trip Image',
          url: startUrl,
          isSignature: false
        };
        photos.push(pObj);
        tripPhotos.push(pObj);
      }

      if (endUrl) {
        const pObj = {
          ...commonMeta,
          _uid: `${baseUid}_end`,
          typeKey: 'end_trip_photo',
          typeLabel: 'end_trip_photo',
          url: endUrl,
          isSignature: false
        };
        photos.push(pObj);
        tripPhotos.push(pObj);
      }

      if (epodUrl) {
        const pObj = {
          ...commonMeta,
          _uid: `${baseUid}_epod`,
          typeKey: isFmRow ? 'godown_manager_epod' : 'epod_image',
          typeLabel: isFmRow ? 'Godown Manager EPOD' : 'EPOD Image',
          url: epodUrl,
          isSignature: false
        };
        photos.push(pObj);
        tripPhotos.push(pObj);
      }

      if (notDelivUrl) {
        const pObj = {
          ...commonMeta,
          _uid: `${baseUid}_notdeliv`,
          typeKey: 'not_delivered',
          typeLabel: 'Not Delivered Image',
          url: notDelivUrl,
          isSignature: false
        };
        photos.push(pObj);
        tripPhotos.push(pObj);
      }

      if (sigUrl) {
        sigFound = true;
        const pObj = {
          ...commonMeta,
          _uid: `${baseUid}_sig`,
          typeKey: 'signature',
          typeLabel: 'Signature',
          url: sigUrl,
          isSignature: true
        };
        photos.push(pObj);
        tripPhotos.push(pObj);
      }

      if (tripPhotos.length > 0) {
        trips.push({
          ...commonMeta,
          photos: tripPhotos
        });
      }
    }

    return {
      allPhotos: photos,
      allTrips: trips,
      totalTrips: rawList.length,
      hasSignatures: sigFound,
      detectedMileType: firstMileHits >= lastMileHits ? 'first-mile' : 'last-mile'
    };
  }, [data, rawData]);

  const visiblePool = useMemo(() => {
    if (includeSignatures) return allPhotos;
    return allPhotos.filter(p => !p.isSignature);
  }, [allPhotos, includeSignatures]);

  const { uniqueDistricts, uniqueGodowns, uniqueDates, typeStats } = useMemo(() => {
    const distSet = new Set();
    const godownSet = new Set();
    const dateSet = new Set();
    const counts = new Map();

    for (let i = 0; i < visiblePool.length; i++) {
      const p = visiblePool[i];
      if (p.district && p.district !== 'N/A') distSet.add(p.district);
      if (p.godown && p.godown !== 'N/A') godownSet.add(p.godown);
      if (p.tripDate && p.tripDate !== 'N/A') dateSet.add(p.tripDate);

      if (!counts.has(p.typeKey)) {
        counts.set(p.typeKey, { typeKey: p.typeKey, typeLabel: p.typeLabel, count: 0 });
      }
      counts.get(p.typeKey).count++;
    }

    return {
      uniqueDistricts: Array.from(distSet).sort(),
      uniqueGodowns: Array.from(godownSet).sort(),
      uniqueDates: Array.from(dateSet).sort().reverse(),
      typeStats: Array.from(counts.values())
    };
  }, [visiblePool]);

  const filteredPhotos = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    const hasSearch = term.length > 0;
    const hasDist = districtFilter !== 'All';
    const hasGodown = godownFilter !== 'All';
    const hasDate = dateFilter !== 'All';
    const hasType = photoTypeFilter !== 'All';

    if (!hasSearch && !hasDist && !hasGodown && !hasDate && !hasType) {
      return visiblePool;
    }

    return visiblePool.filter(p => {
      if (hasDist && p.district !== districtFilter) return false;
      if (hasGodown && p.godown !== godownFilter) return false;
      if (hasDate && p.tripDate !== dateFilter) return false;
      if (hasType && photoTypeFilter === 'Selected Only') {
        if (!selectedIds.has(p._uid)) return false;
      } else if (hasType && p.typeKey !== photoTypeFilter) {
        return false;
      }
      if (hasSearch) {
        const hay = `${p.vehicle} ${p.refNo} ${p.district} ${p.godown} ${p.sourceGodown} ${p.tpNumber} ${p.roNumber} ${p.commodity} ${p.transporter} ${p.tripDate} ${p.typeLabel}`.toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });
  }, [visiblePool, searchTerm, districtFilter, godownFilter, dateFilter, photoTypeFilter, selectedIds]);

  // Also map filtered photos back into grouped trips for 'trips' mode
  const filteredTrips = useMemo(() => {
    if (galleryMode !== 'trips') return [];
    const allowedSet = new Set(filteredPhotos.map(p => p._uid));
    const list = [];
    for (let i = 0; i < allTrips.length; i++) {
      const t = allTrips[i];
      const matched = t.photos.filter(p => allowedSet.has(p._uid));
      if (matched.length > 0) {
        list.push({ ...t, visiblePhotos: matched });
      }
    }
    return list;
  }, [galleryMode, allTrips, filteredPhotos]);

  // Map uid -> index in filteredPhotos so clicking any photo in Trip Strip opens exact Lightbox position
  const filteredIndexByUid = useMemo(() => {
    const map = new Map();
    filteredPhotos.forEach((p, idx) => map.set(p._uid, idx));
    return map;
  }, [filteredPhotos]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, districtFilter, godownFilter, dateFilter, photoTypeFilter, includeSignatures, pageSize, galleryMode]);

  const activeTotalCount = galleryMode === 'trips' ? filteredTrips.length : filteredPhotos.length;
  const totalPages = Math.max(1, Math.ceil(activeTotalCount / pageSize));
  const paginatedItems = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return galleryMode === 'trips'
      ? filteredTrips.slice(start, start + pageSize)
      : filteredPhotos.slice(start, start + pageSize);
  }, [galleryMode, filteredTrips, filteredPhotos, currentPage, pageSize]);

  // Slideshow timer inside Lightbox
  useEffect(() => {
    if (lightboxIndex === null || !isSlideshow) return undefined;
    const timer = setInterval(() => {
      setLightboxIndex(idx => {
        if (idx === null) return null;
        if (idx >= filteredPhotos.length - 1) {
          setIsSlideshow(false);
          return idx;
        }
        return idx + 1;
      });
      setZoomLevel(1);
      setRotationDeg(0);
    }, 3000);
    return () => clearInterval(timer);
  }, [lightboxIndex, isSlideshow, filteredPhotos.length]);

  // Keyboard navigation in Lightbox
  useEffect(() => {
    if (lightboxIndex === null) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsSlideshow(false);
        setLightboxIndex(null);
      } else if (e.key === 'ArrowRight') {
        setLightboxIndex(idx => (idx !== null && idx < filteredPhotos.length - 1 ? idx + 1 : idx));
        setZoomLevel(1);
        setRotationDeg(0);
      } else if (e.key === 'ArrowLeft') {
        setLightboxIndex(idx => (idx !== null && idx > 0 ? idx - 1 : idx));
        setZoomLevel(1);
        setRotationDeg(0);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [lightboxIndex, filteredPhotos.length]);

  const openLightboxAt = (globalIdx) => {
    if (globalIdx === undefined || globalIdx < 0 || globalIdx >= filteredPhotos.length) return;
    setZoomLevel(1);
    setRotationDeg(0);
    setLightboxIndex(globalIdx);
  };

  const toggleSelect = (uid) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(uid)) next.delete(uid);
      else next.add(uid);
      return next;
    });
  };

  const handleSelectPage = () => {
    const next = new Set(selectedIds);
    if (galleryMode === 'trips') {
      paginatedItems.forEach(t => t.visiblePhotos.forEach(p => next.add(p._uid)));
    } else {
      paginatedItems.forEach(p => next.add(p._uid));
    }
    setSelectedIds(next);
  };

  const handleSelectAllFiltered = () => {
    if (filteredPhotos.length > 5000) {
      if (!window.confirm(`Select all ${filteredPhotos.length.toLocaleString()} filtered photos?`)) return;
    }
    const next = new Set(selectedIds);
    filteredPhotos.forEach(p => next.add(p._uid));
    setSelectedIds(next);
  };

  const handleDeselectAll = () => setSelectedIds(new Set());

  const handleResetFilters = () => {
    setSearchTerm('');
    setDistrictFilter('All');
    setGodownFilter('All');
    setDateFilter('All');
    setPhotoTypeFilter('All');
  };

  const handleCopyText = (text, label) => {
    if (!text || text === 'N/A') return;
    navigator.clipboard.writeText(text);
    setCopiedText(`${label} copied: ${text}`);
    setTimeout(() => setCopiedText(''), 2500);
  };

  const handleDownloadSinglePhoto = async (photo) => {
    if (!photo?.url || isDownloadingImg) return;
    setIsDownloadingImg(true);
    try {
      const base64 = await getBase64ImageFromUrl(photo.url);
      if (base64) {
        const a = document.createElement('a');
        a.href = base64;
        const safeVeh = (photo.vehicle || 'photo').replace(/[^a-zA-Z0-9_-]/g, '_');
        const safeType = (photo.typeKey || 'img').replace(/[^a-zA-Z0-9_-]/g, '_');
        a.download = `${safeVeh}_${photo.refNo || ''}_${safeType}.jpg`;
        document.body.appendChild(a);
        a.click();
        a.remove();
      } else {
        window.open(photo.url, '_blank', 'noopener,noreferrer');
      }
    } finally {
      setIsDownloadingImg(false);
    }
  };

  const handleExportExcel = () => {
    const targets = selectedIds.size > 0
      ? visiblePool.filter(p => selectedIds.has(p._uid))
      : filteredPhotos;

    if (targets.length === 0) {
      alert('No photos to export.');
      return;
    }

    const rows = targets.map((p, idx) => ({
      'Sr. No.': idx + 1,
      'Photo Type': p.typeLabel,
      'Vehicle Number': p.vehicle,
      'Reference Number': p.refNo,
      'TP Number': p.tpNumber || '',
      'RO Number': p.roNumber || '',
      'District': p.district,
      'Source Godown': p.sourceGodown || '',
      'Destination / Godown': p.godown,
      'Trip Date': p.tripDate,
      'Photo Link': p.url
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 8 }, { wch: 22 }, { wch: 16 }, { wch: 20 }, { wch: 14 },
      { wch: 26 }, { wch: 18 }, { wch: 22 }, { wch: 22 }, { wch: 14 }, { wch: 55 }
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Image Gallery');
    const todayStr = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `Image_Gallery_${todayStr}.xlsx`);
  };

  const handleExportPdf = async () => {
    const targets = selectedIds.size > 0
      ? visiblePool.filter(p => selectedIds.has(p._uid))
      : filteredPhotos;

    if (targets.length === 0) {
      alert('No photos selected for PDF export.');
      return;
    }

    if (targets.length > 300) {
      const proceed = window.confirm(
        `You are exporting ${targets.length.toLocaleString()} photos into a Gallery PDF.\nDownloading images may take 1-3 minutes.\n\nRecommendation: Filter by District or Photo Type first for faster export.\n\nProceed with ${targets.length.toLocaleString()} photos?`
      );
      if (!proceed) {
        setShowPdfModal(false);
        return;
      }
    }

    setShowPdfModal(false);
    setIsExportingPdf(true);
    setPdfProgress(0);

    try {
      const doc = new jsPDF(pdfOrientation, 'mm', 'a4');
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();

      let cols = 3;
      let rowsPerPage = 2;
      if (pdfGridLayout === '2x2') { cols = 2; rowsPerPage = 2; }
      else if (pdfGridLayout === '3x3') { cols = 3; rowsPerPage = 3; }
      else if (pdfGridLayout === '1x1') { cols = 1; rowsPerPage = 1; }

      const perPage = cols * rowsPerPage;
      const totalPagesPdf = Math.ceil(targets.length / perPage);
      const marginX = 10;
      const headerH = 15;
      const footerH = 9;
      const gapX = cols === 1 ? 0 : 5;
      const gapY = rowsPerPage === 1 ? 0 : 5;

      const usableW = pageWidth - marginX * 2 - gapX * (cols - 1);
      const usableH = pageHeight - headerH - footerH - 4 - gapY * (rowsPerPage - 1);
      const cellW = usableW / cols;
      const cellH = usableH / rowsPerPage;
      const captionH = rowsPerPage === 3 ? 14 : 16;
      const imgH = Math.max(20, cellH - captionH);

      for (let pageIdx = 0; pageIdx < totalPagesPdf; pageIdx++) {
        if (pageIdx > 0) doc.addPage();

        doc.setFillColor(15, 23, 42);
        doc.rect(0, 0, pageWidth, 13, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(255, 255, 255);
        doc.text(
          `Image Gallery Report (${targets.length.toLocaleString()} Photos)`,
          pageWidth / 2,
          8.5,
          { align: 'center' }
        );

        const sliceStart = pageIdx * perPage;
        const pageItems = targets.slice(sliceStart, sliceStart + perPage);

        const base64List = await Promise.all(
          pageItems.map(p => getBase64ImageFromUrl(p.url))
        );

        setPdfProgress(Math.round(((pageIdx + 1) / totalPagesPdf) * 100));

        pageItems.forEach((p, idx) => {
          const r = Math.floor(idx / cols);
          const c = idx % cols;
          const x = marginX + c * (cellW + gapX);
          const y = headerH + r * (cellH + gapY);

          doc.setDrawColor(203, 213, 225);
          doc.setFillColor(255, 255, 255);
          doc.roundedRect(x, y, cellW, cellH, 1.5, 1.5, 'FD');

          doc.setFillColor(15, 23, 42);
          doc.rect(x + 1, y + 1, cellW - 2, imgH - 1, 'F');

          const imgBase64 = base64List[idx];
          if (imgBase64) {
            try {
              doc.addImage(imgBase64, 'JPEG', x + 1.5, y + 1.5, cellW - 3, imgH - 2, undefined, 'FAST');
            } catch {
              doc.setFontSize(8);
              doc.setTextColor(239, 68, 68);
              doc.text('Render Failed', x + cellW / 2, y + imgH / 2, { align: 'center' });
            }
          } else {
            doc.setFontSize(8);
            doc.setTextColor(148, 163, 184);
            doc.text('Image Unavailable', x + cellW / 2, y + imgH / 2, { align: 'center' });
          }

          const textY = y + imgH + 4.5;
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(cols === 3 ? 7.5 : 8.5);
          doc.setTextColor(30, 41, 59);
          doc.text(`${p.vehicle} | ${p.typeLabel}`, x + 2, textY, { maxWidth: cellW - 4 });

          doc.setFont('helvetica', 'normal');
          doc.setFontSize(cols === 3 ? 6.8 : 7.5);
          doc.setTextColor(71, 85, 105);
          doc.text(`Ref: ${p.refNo} | ${p.district} - ${p.godown}`, x + 2, textY + 4.2, { maxWidth: cellW - 4 });
          doc.text(`Date: ${p.tripDate}`, x + 2, textY + 8.2, { maxWidth: cellW - 4 });
        });

        doc.setFontSize(8);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(148, 163, 184);
        doc.text(`Page ${pageIdx + 1} of ${totalPagesPdf}`, pageWidth - marginX, pageHeight - 4, { align: 'right' });
      }

      const todayStr = new Date().toISOString().slice(0, 10);
      doc.save(`Image_Gallery_${pdfGridLayout}_${todayStr}.pdf`);
    } catch (err) {
      console.error('Gallery PDF error:', err);
      alert('Error generating PDF: ' + (err.message || 'Unknown error'));
    } finally {
      setIsExportingPdf(false);
      setPdfProgress(0);
    }
  };

  const minCardWidth = gridDensity === 'compact' ? '210px' : gridDensity === 'large' ? '340px' : '265px';
  const tileImgHeight = gridDensity === 'compact' ? '185px' : gridDensity === 'large' ? '290px' : '235px';
  const activeLightboxPhoto = lightboxIndex !== null ? filteredPhotos[lightboxIndex] : null;

  const renderPagination = (isBottom = false) => {
    if (activeTotalCount === 0) return null;
    const startIdx = (currentPage - 1) * pageSize + 1;
    const endIdx = Math.min(currentPage * pageSize, activeTotalCount);

    return (
      <div className="glass-panel" style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '12px',
        padding: '10px 18px',
        marginBottom: isBottom ? '24px' : '18px',
        marginTop: isBottom ? '22px' : '0'
      }}>
        <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
          Showing <strong style={{ color: 'var(--text-main)' }}>{startIdx.toLocaleString()}</strong> – <strong style={{ color: 'var(--text-main)' }}>{endIdx.toLocaleString()}</strong> of{' '}
          <strong style={{ color: 'var(--text-main)' }}>{activeTotalCount.toLocaleString()}</strong> {galleryMode === 'trips' ? 'trips' : 'photos'}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <button className="btn-secondary" onClick={() => setCurrentPage(1)} disabled={currentPage === 1} style={{ padding: '6px 10px', opacity: currentPage === 1 ? 0.4 : 1 }}>
            <ChevronsLeft size={15} />
          </button>
          <button className="btn-secondary" onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} style={{ padding: '6px 12px', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '4px', opacity: currentPage === 1 ? 0.4 : 1 }}>
            <ChevronLeft size={15} /> Prev
          </button>
          <span style={{ fontSize: '0.84rem', color: 'var(--text-main)', margin: '0 8px', fontWeight: '700' }}>
            Page {currentPage} of {totalPages}
          </span>
          <button className="btn-secondary" onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} style={{ padding: '6px 12px', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '4px', opacity: currentPage === totalPages ? 0.4 : 1 }}>
            Next <ChevronRight size={15} />
          </button>
          <button className="btn-secondary" onClick={() => setCurrentPage(totalPages)} disabled={currentPage === totalPages} style={{ padding: '6px 10px', opacity: currentPage === totalPages ? 0.4 : 1 }}>
            <ChevronsRight size={15} />
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: '600' }}>Per Page:</span>
            <select
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              style={{
                padding: '5px 9px',
                borderRadius: '8px',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-input)',
                color: 'var(--text-main)',
                fontSize: '0.82rem',
                fontWeight: '600',
                cursor: 'pointer'
              }}
            >
              <option value={24}>24</option>
              <option value={48}>48</option>
              <option value={96}>96</option>
              <option value={240}>240</option>
            </select>
          </div>

          {galleryMode === 'wall' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', borderLeft: '1px solid var(--border-color)', paddingLeft: '10px' }}>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: '600' }}>Grid:</span>
              {['compact', 'standard', 'large'].map((density, i) => (
                <button
                  key={density}
                  onClick={() => setGridDensity(density)}
                  style={{
                    padding: '4px 9px',
                    borderRadius: '6px',
                    fontSize: '0.75rem',
                    fontWeight: '700',
                    border: '1px solid',
                    borderColor: gridDensity === density ? 'var(--accent-primary)' : 'var(--border-color)',
                    background: gridDensity === density ? 'var(--accent-primary)' : 'transparent',
                    color: gridDensity === density ? '#ffffff' : 'var(--text-muted)',
                    cursor: 'pointer'
                  }}
                >
                  {['S', 'M', 'L'][i]}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="dashboard-content ig-root" style={{ padding: '0 4px', maxWidth: '100%' }}>
      <style>{`
        .ig-tile {
          background: var(--bg-card, #ffffff);
          border: 1px solid var(--border-color);
          border-radius: 16px;
          overflow: hidden;
          display: flex;
          flex-direction: column;
          box-shadow: var(--shadow-sm);
          transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.24s ease, border-color 0.24s ease;
        }
        .ig-tile:hover {
          transform: translateY(-4px);
          box-shadow: var(--shadow-lg);
          border-color: rgba(255, 91, 0, 0.35);
        }
        .ig-tile:hover .ig-tile-img {
          transform: scale(1.04);
        }
        .ig-tile .ig-hover-actions {
          opacity: 0;
          transform: translateY(6px);
          transition: opacity 0.2s ease, transform 0.2s ease;
        }
        .ig-tile:hover .ig-hover-actions {
          opacity: 1;
          transform: translateY(0);
        }
        .ig-tile.ig-selected {
          border: 2px solid var(--accent-primary, #FF5B00);
          box-shadow: 0 10px 26px rgba(255, 91, 0, 0.18);
        }
        .ig-kpi-card {
          background: var(--bg-panel);
          border-radius: 14px;
          padding: 15px 17px;
          border: 1px solid var(--border-color);
          box-shadow: var(--shadow-xs);
          cursor: pointer;
          transition: transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease;
          position: relative;
          overflow: hidden;
        }
        .ig-kpi-card:hover {
          transform: translateY(-2px);
          box-shadow: var(--shadow-md);
        }
        .ig-shimmer-loader {
          position: absolute;
          inset: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          background: linear-gradient(110deg, #0f172a 25%, #1e293b 50%, #0f172a 75%);
          background-size: 200% 100%;
          animation: igShimmer 1.5s infinite linear;
        }
        @keyframes igShimmer {
          0% { background-position: 200% 0; }
          100% { background-position: -200% 0; }
        }
        .ig-trip-strip-card {
          background: var(--bg-card, #ffffff);
          border: 1px solid var(--border-color);
          border-radius: 16px;
          padding: 16px;
          box-shadow: var(--shadow-sm);
          transition: box-shadow 0.2s ease, border-color 0.2s ease;
        }
        .ig-trip-strip-card:hover {
          box-shadow: var(--shadow-md);
          border-color: var(--border-hover);
        }
        .ig-strip-thumb {
          position: relative;
          border-radius: 12px;
          overflow: hidden;
          background: #0f172a;
          border: 1px solid rgba(15, 23, 42, 0.12);
          cursor: pointer;
          transition: transform 0.2s ease, box-shadow 0.2s ease;
        }
        .ig-strip-thumb:hover {
          transform: translateY(-2px);
          box-shadow: 0 8px 20px rgba(15, 23, 42, 0.18);
        }
      `}</style>

      {/* Toast */}
      {copiedText && (
        <div style={{
          position: 'fixed',
          bottom: '24px',
          right: '24px',
          backgroundColor: '#0F172A',
          color: '#FFFFFF',
          padding: '10px 18px',
          borderRadius: '10px',
          fontSize: '0.84rem',
          fontWeight: '600',
          boxShadow: 'var(--shadow-xl)',
          border: '1px solid rgba(255,255,255,0.1)',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          zIndex: 99999
        }}>
          <Check size={16} style={{ color: '#10B981' }} />
          {copiedText}
        </div>
      )}

      {/* Obsidian Studio Gallery Hero Banner */}
      <div style={{
        background: 'linear-gradient(135deg, #090E1A 0%, #131C31 55%, #1A2540 100%)',
        borderRadius: '18px',
        padding: '22px 24px',
        marginBottom: '18px',
        color: '#FFFFFF',
        position: 'relative',
        overflow: 'hidden',
        boxShadow: '0 14px 36px -8px rgba(9, 14, 26, 0.35)',
        border: '1px solid rgba(255, 255, 255, 0.08)'
      }}>
        {/* Subtle ambient studio glows */}
        <div style={{ position: 'absolute', top: '-60px', right: '-40px', width: '240px', height: '240px', borderRadius: '999px', background: 'radial-gradient(circle, rgba(255,91,0,0.22) 0%, transparent 70%)', pointerEvents: 'none' }} />
        <div style={{ position: 'absolute', bottom: '-70px', left: '25%', width: '220px', height: '220px', borderRadius: '999px', background: 'radial-gradient(circle, rgba(16,185,129,0.14) 0%, transparent 70%)', pointerEvents: 'none' }} />

        <div style={{ position: 'relative', zIndex: 1, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <div style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                background: 'linear-gradient(135deg, #FF6A1A 0%, #FF5B00 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 6px 16px rgba(255, 91, 0, 0.4)'
              }}>
                <Images size={20} color="#FFFFFF" />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <h2 style={{ margin: 0, fontSize: '1.45rem', fontWeight: '800', color: '#FFFFFF', letterSpacing: '-0.02em' }}>
                    Visual Photo Gallery
                  </h2>
                  <span style={{
                    fontSize: '0.72rem',
                    fontWeight: '700',
                    padding: '3px 10px',
                    borderRadius: '999px',
                    background: 'rgba(255, 91, 0, 0.2)',
                    border: '1px solid rgba(255, 91, 0, 0.45)',
                    color: '#FF9E66',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}>
                    <Sparkles size={11} />
                    {detectedMileType === 'first-mile' ? 'RO4 / First Mile' : 'Last Mile'}
                  </span>
                </div>
                <p style={{ margin: '3px 0 0', fontSize: '0.84rem', color: '#94A3B8' }}>
                  {visiblePool.length.toLocaleString()} photos across {totalTrips.toLocaleString()} trips & {uniqueDistricts.length} districts • Click any photo for Cinema Lightbox
                </p>
              </div>
            </div>
          </div>

          {/* Right Controls: Gallery Wall vs Trip Strip + Fit Mode */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {/* Gallery Mode Switcher */}
            <div style={{
              display: 'flex',
              background: 'rgba(255, 255, 255, 0.08)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              borderRadius: '10px',
              padding: '3px'
            }}>
              <button
                onClick={() => setGalleryMode('wall')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 13px',
                  border: 'none',
                  borderRadius: '7px',
                  fontSize: '0.8rem',
                  fontWeight: '700',
                  cursor: 'pointer',
                  background: galleryMode === 'wall' ? 'linear-gradient(135deg, #FF6A1A 0%, #FF5B00 100%)' : 'transparent',
                  color: galleryMode === 'wall' ? '#FFFFFF' : '#CBD5E1',
                  transition: 'all 0.15s ease'
                }}
              >
                <LayoutGrid size={14} /> Photo Wall
              </button>
              <button
                onClick={() => setGalleryMode('trips')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 13px',
                  border: 'none',
                  borderRadius: '7px',
                  fontSize: '0.8rem',
                  fontWeight: '700',
                  cursor: 'pointer',
                  background: galleryMode === 'trips' ? 'linear-gradient(135deg, #FF6A1A 0%, #FF5B00 100%)' : 'transparent',
                  color: galleryMode === 'trips' ? '#FFFFFF' : '#CBD5E1',
                  transition: 'all 0.15s ease'
                }}
              >
                <Rows3 size={14} /> Trip Filmstrip
              </button>
            </div>

            {/* Fit / Fill Toggle */}
            <div style={{
              display: 'flex',
              background: 'rgba(255, 255, 255, 0.08)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              borderRadius: '10px',
              padding: '3px'
            }}>
              <button
                onClick={() => setFitMode('cover')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '6px 11px',
                  border: 'none',
                  borderRadius: '7px',
                  fontSize: '0.78rem',
                  fontWeight: '600',
                  cursor: 'pointer',
                  background: fitMode === 'cover' ? 'rgba(255,255,255,0.18)' : 'transparent',
                  color: fitMode === 'cover' ? '#FFFFFF' : '#94A3B8'
                }}
                title="Fill tile edge-to-edge"
              >
                <Maximize2 size={13} /> Fill
              </button>
              <button
                onClick={() => setFitMode('contain')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '6px 11px',
                  border: 'none',
                  borderRadius: '7px',
                  fontSize: '0.78rem',
                  fontWeight: '600',
                  cursor: 'pointer',
                  background: fitMode === 'contain' ? 'rgba(255,255,255,0.18)' : 'transparent',
                  color: fitMode === 'contain' ? '#FFFFFF' : '#94A3B8'
                }}
                title="Show full uncropped photo"
              >
                <Minimize2 size={13} /> Full
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* KPI Cards Row */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
        gap: '12px',
        marginBottom: '16px'
      }}>
        <div
          className="ig-kpi-card"
          onClick={() => setPhotoTypeFilter('All')}
          style={{
            borderColor: photoTypeFilter === 'All' ? '#FF5B00' : undefined,
            borderTop: '3px solid #FF5B00'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              All Gallery Photos
            </span>
            <div style={{ width: '26px', height: '26px', borderRadius: '7px', background: 'rgba(255, 91, 0, 0.12)', color: '#FF5B00', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Images size={14} />
            </div>
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: '800', color: 'var(--text-main)', fontFamily: 'Outfit, sans-serif', lineHeight: 1.1 }}>
            {visiblePool.length.toLocaleString()}
          </div>
          <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: '4px' }}>
            Across {totalTrips.toLocaleString()} trips
          </div>
        </div>

        {typeStats.map((ts) => {
          const meta = PHOTO_TYPE_META[ts.typeKey] || { accent: '#3B82F6', softBg: 'rgba(59,130,246,0.12)', text: '#1D4ED8' };
          const active = photoTypeFilter === ts.typeKey;
          const pct = visiblePool.length > 0 ? Math.round((ts.count / visiblePool.length) * 100) : 0;

          return (
            <div
              key={ts.typeKey}
              className="ig-kpi-card"
              onClick={() => setPhotoTypeFilter(active ? 'All' : ts.typeKey)}
              style={{
                borderColor: active ? meta.accent : undefined,
                borderTop: `3px solid ${meta.accent}`
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: '700', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {ts.typeLabel}
                </span>
                <div style={{ width: '26px', height: '26px', borderRadius: '7px', background: meta.softBg, color: meta.accent, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <ImageIcon size={14} />
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
                <span style={{ fontSize: '1.65rem', fontWeight: '800', color: 'var(--text-main)', fontFamily: 'Outfit, sans-serif', lineHeight: 1.1 }}>
                  {ts.count.toLocaleString()}
                </span>
                <span style={{ fontSize: '0.74rem', fontWeight: '700', color: meta.text }}>
                  {pct}%
                </span>
              </div>
              <div style={{ marginTop: '6px', height: '4px', borderRadius: '999px', background: 'rgba(15, 23, 42, 0.06)', overflow: 'hidden' }}>
                <div style={{ width: `${pct}%`, height: '100%', background: meta.accent, borderRadius: '999px' }} />
              </div>
            </div>
          );
        })}

        <div
          className="ig-kpi-card"
          onClick={() => { if (selectedIds.size > 0) setPhotoTypeFilter('Selected Only'); }}
          style={{
            borderColor: photoTypeFilter === 'Selected Only' ? '#0F172A' : undefined,
            borderTop: '3px solid #0F172A',
            cursor: selectedIds.size > 0 ? 'pointer' : 'default'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Selected
            </span>
            <div style={{ width: '26px', height: '26px', borderRadius: '7px', background: 'rgba(15, 23, 42, 0.08)', color: '#0F172A', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <CheckSquare size={14} />
            </div>
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: '800', color: selectedIds.size > 0 ? '#FF5B00' : 'var(--text-main)', fontFamily: 'Outfit, sans-serif', lineHeight: 1.1 }}>
            {selectedIds.size.toLocaleString()}
          </div>
          <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: '4px' }}>
            {selectedIds.size > 0 ? 'Click to view selected' : 'Click tiles to select'}
          </div>
        </div>
      </div>

      {/* Filter & Export Glass Dock */}
      <div className="glass-panel" style={{ padding: '14px 18px', marginBottom: '16px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            {/* Search & Dropdowns */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '9px', flexWrap: 'wrap', flex: 1, minWidth: '280px' }}>
              <div style={{ position: 'relative', minWidth: '220px', flex: '1 1 220px' }}>
                <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)' }} />
                <input
                  type="text"
                  placeholder="Search Vehicle, Ref No, TP, RO, District, Godown..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 30px 8px 36px',
                    borderRadius: '10px',
                    border: '1px solid var(--border-color)',
                    outline: 'none',
                    background: 'var(--bg-input)',
                    color: 'var(--text-main)',
                    fontSize: '0.86rem'
                  }}
                />
                {searchTerm && (
                  <button onClick={() => setSearchTerm('')} style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'transparent', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: 0 }}>
                    <X size={14} />
                  </button>
                )}
              </div>

              <select
                className="btn-secondary"
                value={districtFilter}
                onChange={(e) => setDistrictFilter(e.target.value)}
                style={{ padding: '8px 12px', fontSize: '0.84rem', borderRadius: '10px' }}
              >
                <option value="All">All Districts ({uniqueDistricts.length})</option>
                {uniqueDistricts.map(d => <option key={d} value={d}>{d}</option>)}
              </select>

              <select
                className="btn-secondary"
                value={godownFilter}
                onChange={(e) => setGodownFilter(e.target.value)}
                style={{ padding: '8px 12px', fontSize: '0.84rem', borderRadius: '10px' }}
              >
                <option value="All">All Godowns ({uniqueGodowns.length})</option>
                {uniqueGodowns.map(g => <option key={g} value={g}>{g}</option>)}
              </select>

              <select
                className="btn-secondary"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                style={{ padding: '8px 12px', fontSize: '0.84rem', borderRadius: '10px' }}
              >
                <option value="All">All Dates ({uniqueDates.length})</option>
                {uniqueDates.map(dt => <option key={dt} value={dt}>{dt}</option>)}
              </select>

              {(searchTerm || districtFilter !== 'All' || godownFilter !== 'All' || dateFilter !== 'All' || photoTypeFilter !== 'All') && (
                <button className="btn-secondary" onClick={handleResetFilters} style={{ padding: '8px 12px', fontSize: '0.82rem', color: '#DC2626' }}>
                  <RotateCcw size={14} /> Reset
                </button>
              )}
            </div>

            {/* Action Buttons */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <button className="btn-secondary" onClick={handleSelectPage} style={{ fontSize: '0.8rem', padding: '8px 11px' }}>
                <CheckSquare size={14} /> Page
              </button>
              <button className="btn-secondary" onClick={handleSelectAllFiltered} style={{ fontSize: '0.8rem', padding: '8px 11px' }}>
                <CheckSquare size={14} /> All ({filteredPhotos.length.toLocaleString()})
              </button>
              {selectedIds.size > 0 && (
                <button className="btn-secondary" onClick={handleDeselectAll} style={{ fontSize: '0.8rem', padding: '8px 11px' }}>
                  <Square size={14} /> Clear ({selectedIds.size.toLocaleString()})
                </button>
              )}
              <button className="btn-secondary" onClick={handleExportExcel} style={{ fontSize: '0.83rem', padding: '8px 13px' }}>
                <FileSpreadsheet size={15} /> Excel
              </button>
              <button
                className="btn-primary"
                onClick={() => setShowPdfModal(true)}
                disabled={isExportingPdf || filteredPhotos.length === 0}
                style={{ fontSize: '0.83rem', padding: '8px 16px' }}
              >
                {isExportingPdf ? (
                  <>
                    <RefreshCw size={15} className="animate-spin" />
                    PDF ({pdfProgress}%)
                  </>
                ) : (
                  <>
                    <FileDown size={15} />
                    Gallery PDF ({selectedIds.size > 0 ? selectedIds.size.toLocaleString() : filteredPhotos.length.toLocaleString()})
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Photo Type Filter Chips */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '8px',
            paddingTop: '10px',
            borderTop: '1px solid var(--border-subtle)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.76rem', color: 'var(--text-dim)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Filter:</span>
              <button
                onClick={() => setPhotoTypeFilter('All')}
                style={{
                  padding: '5px 12px',
                  borderRadius: '999px',
                  fontSize: '0.78rem',
                  fontWeight: photoTypeFilter === 'All' ? '700' : '600',
                  border: '1px solid',
                  borderColor: photoTypeFilter === 'All' ? '#0F172A' : 'var(--border-color)',
                  background: photoTypeFilter === 'All' ? '#0F172A' : 'var(--bg-input)',
                  color: photoTypeFilter === 'All' ? '#FFFFFF' : 'var(--text-main)',
                  cursor: 'pointer'
                }}
              >
                All ({visiblePool.length.toLocaleString()})
              </button>

              {typeStats.map(ts => {
                const active = photoTypeFilter === ts.typeKey;
                const meta = PHOTO_TYPE_META[ts.typeKey] || { accent: '#2563EB' };
                return (
                  <button
                    key={ts.typeKey}
                    onClick={() => setPhotoTypeFilter(ts.typeKey)}
                    style={{
                      padding: '5px 12px',
                      borderRadius: '999px',
                      fontSize: '0.78rem',
                      fontWeight: active ? '700' : '600',
                      border: '1px solid',
                      borderColor: active ? meta.accent : 'var(--border-color)',
                      background: active ? meta.accent : 'var(--bg-input)',
                      color: active ? '#FFFFFF' : 'var(--text-main)',
                      cursor: 'pointer'
                    }}
                  >
                    {ts.typeLabel} ({ts.count.toLocaleString()})
                  </button>
                );
              })}

              {selectedIds.size > 0 && (
                <button
                  onClick={() => setPhotoTypeFilter('Selected Only')}
                  style={{
                    padding: '5px 12px',
                    borderRadius: '999px',
                    fontSize: '0.78rem',
                    fontWeight: '700',
                    border: '1px solid',
                    borderColor: photoTypeFilter === 'Selected Only' ? '#FF5B00' : 'var(--border-color)',
                    background: photoTypeFilter === 'Selected Only' ? '#FF5B00' : 'rgba(255,91,0,0.08)',
                    color: photoTypeFilter === 'Selected Only' ? '#FFFFFF' : '#FF5B00',
                    cursor: 'pointer'
                  }}
                >
                  Selected ({selectedIds.size.toLocaleString()})
                </button>
              )}
            </div>

            {hasSignatures && (
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: '600', cursor: 'pointer', margin: 0 }}>
                <input
                  type="checkbox"
                  checked={includeSignatures}
                  onChange={(e) => {
                    setIncludeSignatures(e.target.checked);
                    if (!e.target.checked && photoTypeFilter === 'signature') {
                      setPhotoTypeFilter('All');
                    }
                  }}
                  style={{ accentColor: '#FF5B00', cursor: 'pointer' }}
                />
                Include Signatures
              </label>
            )}
          </div>
        </div>
      </div>

      {/* Top Pagination */}
      {renderPagination(false)}

      {/* Empty State */}
      {activeTotalCount === 0 && (
        <div className="glass-panel" style={{ textAlign: 'center', padding: '70px 20px', color: 'var(--text-muted)' }}>
          <Images size={52} style={{ opacity: 0.25, margin: '0 auto 14px', color: '#FF5B00' }} />
          <h4 style={{ margin: '0 0 6px', fontSize: '1.15rem', color: 'var(--text-main)' }}>No Photos Found</h4>
          <p style={{ margin: 0, fontSize: '0.9rem' }}>
            {allPhotos.length === 0
              ? 'No valid image URLs were found in the uploaded file.'
              : 'Try adjusting your search or filter selections.'}
          </p>
          {allPhotos.length > 0 && (
            <button className="btn-secondary" onClick={handleResetFilters} style={{ marginTop: '16px', fontSize: '0.85rem' }}>
              Reset All Filters
            </button>
          )}
        </div>
      )}

      {/* MODE 1: PHOTO WALL GALLERY */}
      {galleryMode === 'wall' && filteredPhotos.length > 0 && (
        <div style={{
          display: 'grid',
          gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${minCardWidth}), 1fr))`,
          gap: '16px'
        }}>
          {paginatedItems.map((photo, localIdx) => {
            const globalIdx = (currentPage - 1) * pageSize + localIdx;
            const isSelected = selectedIds.has(photo._uid);
            const meta = PHOTO_TYPE_META[photo.typeKey] || { gradient: 'linear-gradient(135deg, #2563EB, #3B82F6)' };

            return (
              <div
                key={photo._uid}
                className={`ig-tile ${isSelected ? 'ig-selected' : ''}`}
              >
                {/* Photo Visual Stage */}
                <div
                  onClick={() => openLightboxAt(globalIdx)}
                  style={{
                    position: 'relative',
                    height: tileImgHeight,
                    backgroundColor: '#0B1120',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    overflow: 'hidden',
                    cursor: 'pointer'
                  }}
                >
                  <GalleryImage
                    src={photo.url}
                    alt={`${photo.vehicle} - ${photo.typeLabel}`}
                    className="ig-tile-img"
                    loading="lazy"
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: fitMode
                    }}
                  />

                  {/* Subtle top & bottom gradient scrim for readability */}
                  <div style={{
                    position: 'absolute',
                    inset: 0,
                    background: 'linear-gradient(to bottom, rgba(9,14,26,0.45) 0%, transparent 32%, transparent 62%, rgba(9,14,26,0.72) 100%)',
                    pointerEvents: 'none'
                  }} />

                  {/* Top-Left Checkbox */}
                  <div
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleSelect(photo._uid);
                    }}
                    style={{
                      position: 'absolute',
                      top: '10px',
                      left: '10px',
                      width: '26px',
                      height: '26px',
                      borderRadius: '8px',
                      backgroundColor: isSelected ? '#FF5B00' : 'rgba(9, 14, 26, 0.65)',
                      border: isSelected ? '1px solid #FF5B00' : '1px solid rgba(255,255,255,0.35)',
                      backdropFilter: 'blur(6px)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      color: '#FFFFFF'
                    }}
                    title="Select photo"
                  >
                    {isSelected ? <Check size={14} strokeWidth={3} /> : <span style={{ width: '11px', height: '11px', borderRadius: '3px', border: '1.5px solid rgba(255,255,255,0.75)' }} />}
                  </div>

                  {/* Top-Right Photo Type Pill */}
                  <span style={{
                    position: 'absolute',
                    top: '10px',
                    right: '10px',
                    padding: '4px 9px',
                    borderRadius: '999px',
                    fontSize: '0.69rem',
                    fontWeight: '700',
                    background: meta.gradient,
                    color: '#FFFFFF',
                    boxShadow: '0 4px 10px rgba(0,0,0,0.3)',
                    letterSpacing: '0.01em'
                  }}>
                    {photo.typeLabel}
                  </span>

                  {/* Bottom Scrim Overlay: Vehicle + Date + Hover Quick Actions */}
                  <div style={{
                    position: 'absolute',
                    left: '10px',
                    right: '10px',
                    bottom: '10px',
                    display: 'flex',
                    alignItems: 'flex-end',
                    justifyContent: 'space-between',
                    gap: '8px'
                  }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '3px 8px',
                        borderRadius: '6px',
                        backgroundColor: 'rgba(15, 23, 42, 0.78)',
                        backdropFilter: 'blur(6px)',
                        border: '1px solid rgba(255,255,255,0.16)',
                        color: '#FFFFFF',
                        fontFamily: 'JetBrains Mono, monospace',
                        fontSize: '0.78rem',
                        fontWeight: '700'
                      }}>
                        <Truck size={12} style={{ color: '#FF8A4C' }} />
                        {photo.vehicle}
                      </div>
                    </div>

                    <div className="ig-hover-actions" style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openLightboxAt(globalIdx);
                        }}
                        style={{
                          padding: '5px 9px',
                          backgroundColor: '#FF5B00',
                          color: '#FFFFFF',
                          borderRadius: '7px',
                          border: 'none',
                          fontSize: '0.72rem',
                          fontWeight: '700',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          boxShadow: '0 4px 12px rgba(255, 91, 0, 0.4)'
                        }}
                      >
                        <ZoomIn size={12} /> Open
                      </button>
                    </div>
                  </div>
                </div>

                {/* Clean Ceramic Card Footer */}
                <div style={{ padding: '11px 13px', display: 'flex', flexDirection: 'column', gap: '5px', background: 'var(--bg-card)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px', minWidth: 0 }}>
                      <span style={{ fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        Ref: <span style={{ fontFamily: 'JetBrains Mono, monospace' }}>{photo.refNo}</span>
                      </span>
                      {photo.refNo !== 'N/A' && (
                        <button
                          onClick={() => handleCopyText(photo.refNo, 'Ref No')}
                          style={{ background: 'transparent', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: '1px', flexShrink: 0 }}
                          title="Copy Reference Number"
                        >
                          <Copy size={11} />
                        </button>
                      )}
                    </div>
                    <span style={{ fontSize: '0.71rem', color: 'var(--text-dim)', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '3px', flexShrink: 0 }}>
                      <Calendar size={11} /> {photo.tripDate}
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', minWidth: 0 }}>
                      <MapPin size={12} style={{ color: '#FF5B00', flexShrink: 0 }} />
                      <span style={{ fontWeight: '600', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {photo.district}
                      </span>
                      <span style={{ color: 'var(--text-dim)' }}>•</span>
                      <Building2 size={12} style={{ color: '#0EA5E9', flexShrink: 0 }} />
                      <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {photo.godown}
                      </span>
                    </div>
                    {photo.tpNumber && (
                      <span style={{ fontSize: '0.69rem', padding: '1px 6px', borderRadius: '5px', background: 'var(--bg-panel-hover)', color: 'var(--text-muted)', fontWeight: '700', flexShrink: 0 }}>
                        TP {photo.tpNumber}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MODE 2: TRIP FILMSTRIP VIEW (All photos of each RO4 trip grouped side-by-side) */}
      {galleryMode === 'trips' && filteredTrips.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {paginatedItems.map((trip) => (
            <div key={trip.tripUid} className="ig-trip-strip-card">
              {/* Trip Metadata Header */}
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '10px',
                paddingBottom: '12px',
                marginBottom: '14px',
                borderBottom: '1px solid var(--border-subtle)'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <span style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '4px 10px',
                    borderRadius: '8px',
                    background: '#0F172A',
                    color: '#FFFFFF',
                    fontFamily: 'JetBrains Mono, monospace',
                    fontSize: '0.88rem',
                    fontWeight: '700'
                  }}>
                    <Truck size={14} style={{ color: '#FF6A1A' }} />
                    {trip.vehicle}
                  </span>

                  <span style={{ fontSize: '0.86rem', fontWeight: '700', color: 'var(--text-main)' }}>
                    Ref: <span style={{ fontFamily: 'JetBrains Mono, monospace' }}>{trip.refNo}</span>
                  </span>

                  {trip.tpNumber && (
                    <span style={{ fontSize: '0.76rem', padding: '3px 9px', borderRadius: '999px', background: 'rgba(37, 99, 235, 0.1)', color: '#1D4ED8', fontWeight: '700' }}>
                      TP #{trip.tpNumber}
                    </span>
                  )}

                  {trip.roNumber && (
                    <span style={{ fontSize: '0.75rem', padding: '3px 9px', borderRadius: '999px', background: 'var(--bg-panel-hover)', color: 'var(--text-muted)', fontWeight: '600' }}>
                      RO: {trip.roNumber}
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '0.8rem', color: 'var(--text-muted)', flexWrap: 'wrap' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: '600' }}>
                    <MapPin size={13} style={{ color: '#FF5B00' }} /> {trip.district}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: '600' }}>
                    <Building2 size={13} style={{ color: '#0EA5E9' }} />
                    {trip.sourceGodown ? `${trip.sourceGodown} → ${trip.godown}` : trip.godown}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: '600' }}>
                    <Calendar size={13} /> {trip.tripDate}
                  </span>
                </div>
              </div>

              {/* Filmstrip Photo Row */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, 240px), 1fr))`,
                gap: '14px'
              }}>
                {trip.visiblePhotos.map((p) => {
                  const globalIdx = filteredIndexByUid.get(p._uid);
                  const isSelected = selectedIds.has(p._uid);
                  const meta = PHOTO_TYPE_META[p.typeKey] || { gradient: 'linear-gradient(135deg, #2563EB, #3B82F6)' };

                  return (
                    <div
                      key={p._uid}
                      className="ig-strip-thumb"
                      onClick={() => openLightboxAt(globalIdx)}
                      style={{
                        height: '220px',
                        border: isSelected ? '2px solid #FF5B00' : '1px solid var(--border-color)'
                      }}
                    >
                      <GalleryImage
                        src={p.url}
                        alt={p.typeLabel}
                        loading="lazy"
                        style={{ width: '100%', height: '100%', objectFit: fitMode }}
                      />

                      <div style={{
                        position: 'absolute',
                        inset: 0,
                        background: 'linear-gradient(to bottom, rgba(9,14,26,0.4) 0%, transparent 35%, rgba(9,14,26,0.65) 100%)',
                        pointerEvents: 'none'
                      }} />

                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSelect(p._uid);
                        }}
                        style={{
                          position: 'absolute',
                          top: '8px',
                          left: '8px',
                          width: '24px',
                          height: '24px',
                          borderRadius: '7px',
                          backgroundColor: isSelected ? '#FF5B00' : 'rgba(9, 14, 26, 0.65)',
                          border: isSelected ? '1px solid #FF5B00' : '1px solid rgba(255,255,255,0.35)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: '#fff'
                        }}
                      >
                        {isSelected ? <Check size={13} strokeWidth={3} /> : <span style={{ width: '10px', height: '10px', borderRadius: '3px', border: '1.5px solid rgba(255,255,255,0.75)' }} />}
                      </div>

                      <span style={{
                        position: 'absolute',
                        bottom: '10px',
                        left: '10px',
                        padding: '4px 10px',
                        borderRadius: '999px',
                        fontSize: '0.72rem',
                        fontWeight: '700',
                        background: meta.gradient,
                        color: '#FFFFFF',
                        boxShadow: '0 4px 10px rgba(0,0,0,0.3)'
                      }}>
                        {p.typeLabel}
                      </span>

                      <span style={{
                        position: 'absolute',
                        bottom: '10px',
                        right: '10px',
                        padding: '4px 8px',
                        borderRadius: '6px',
                        backgroundColor: 'rgba(15, 23, 42, 0.78)',
                        color: '#FFFFFF',
                        fontSize: '0.72rem',
                        fontWeight: '600',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}>
                        <ZoomIn size={12} /> View
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Bottom Pagination */}
      {renderPagination(true)}

      {/* Cinema Lightbox Modal */}
      {activeLightboxPhoto && createPortal(
        <div
          onClick={() => {
            setIsSlideshow(false);
            setLightboxIndex(null);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(6, 10, 20, 0.94)',
            backdropFilter: 'blur(10px)',
            zIndex: 100000,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden'
          }}
        >
          {/* Top Cinema Bar */}
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: 'rgba(15, 23, 42, 0.92)',
              borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
              padding: '10px 18px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '10px',
              color: '#FFFFFF',
              flexShrink: 0
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <span style={{
                  fontSize: '0.74rem',
                  fontWeight: '700',
                  padding: '3px 10px',
                  borderRadius: '999px',
                  background: (PHOTO_TYPE_META[activeLightboxPhoto.typeKey] || { gradient: 'linear-gradient(135deg, #2563EB, #3B82F6)' }).gradient
                }}>
                  {activeLightboxPhoto.typeLabel}
                </span>
                <span style={{ fontSize: '1rem', fontWeight: '800', fontFamily: 'JetBrains Mono, monospace' }}>
                  {activeLightboxPhoto.vehicle}
                </span>
                <span style={{ fontSize: '0.84rem', color: '#CBD5E1' }}>
                  Ref: {activeLightboxPhoto.refNo}
                  {activeLightboxPhoto.tpNumber ? ` • TP: ${activeLightboxPhoto.tpNumber}` : ''}
                </span>
                <span style={{ fontSize: '0.78rem', padding: '2px 8px', borderRadius: '6px', background: 'rgba(255,255,255,0.08)', color: '#E2E8F0', fontWeight: '600' }}>
                  {(lightboxIndex + 1).toLocaleString()} / {filteredPhotos.length.toLocaleString()}
                </span>
              </div>
              <div style={{ fontSize: '0.77rem', color: '#94A3B8', display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <span>District: <strong style={{ color: '#F1F5F9' }}>{activeLightboxPhoto.district}</strong></span>
                <span>Godown: <strong style={{ color: '#F1F5F9' }}>{activeLightboxPhoto.sourceGodown ? `${activeLightboxPhoto.sourceGodown} → ${activeLightboxPhoto.godown}` : activeLightboxPhoto.godown}</strong></span>
                <span>Date: <strong style={{ color: '#F1F5F9' }}>{activeLightboxPhoto.tripDate}</strong></span>
                {activeLightboxPhoto.commodity && <span>Commodity: <strong style={{ color: '#F1F5F9' }}>{activeLightboxPhoto.commodity}</strong></span>}
                {activeLightboxPhoto.roNumber && <span>RO: <strong style={{ color: '#F1F5F9' }}>{activeLightboxPhoto.roNumber}</strong></span>}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
              <button
                onClick={() => toggleSelect(activeLightboxPhoto._uid)}
                style={{ padding: '6px 11px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.2)', background: selectedIds.has(activeLightboxPhoto._uid) ? '#FF5B00' : 'rgba(255,255,255,0.08)', color: '#fff', fontSize: '0.78rem', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px' }}
              >
                {selectedIds.has(activeLightboxPhoto._uid) ? <><Check size={14} /> Selected</> : <><CheckSquare size={14} /> Select</>}
              </button>

              <button
                onClick={() => setIsSlideshow(s => !s)}
                style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.2)', background: isSlideshow ? '#10B981' : 'rgba(255,255,255,0.08)', color: '#fff', fontSize: '0.78rem', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px' }}
                title="Auto-play Slideshow"
              >
                {isSlideshow ? <><Pause size={14} /> Pause</> : <><Play size={14} /> Slideshow</>}
              </button>

              <button
                onClick={() => setZoomLevel(z => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                style={{ padding: '6px 8px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.2)', background: 'rgba(255,255,255,0.08)', color: '#fff', cursor: 'pointer' }}
                title="Zoom Out"
              >
                <ZoomOut size={15} />
              </button>
              <button
                onClick={() => setZoomLevel(z => Math.min(3, Number((z + 0.25).toFixed(2))))}
                style={{ padding: '6px 8px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.2)', background: 'rgba(255,255,255,0.08)', color: '#fff', cursor: 'pointer' }}
                title="Zoom In"
              >
                <ZoomIn size={15} />
              </button>
              <button
                onClick={() => setRotationDeg(r => (r + 90) % 360)}
                style={{ padding: '6px 8px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.2)', background: 'rgba(255,255,255,0.08)', color: '#fff', cursor: 'pointer' }}
                title="Rotate 90°"
              >
                <RotateCw size={15} />
              </button>

              <button
                onClick={() => handleDownloadSinglePhoto(activeLightboxPhoto)}
                disabled={isDownloadingImg}
                style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.2)', background: 'rgba(255,255,255,0.08)', color: '#fff', fontSize: '0.78rem', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px' }}
                title="Download Photo"
              >
                <Download size={14} /> Save
              </button>

              <a
                href={activeLightboxPhoto.url}
                target="_blank"
                rel="noopener noreferrer"
                style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid rgba(56,189,248,0.4)', background: 'rgba(56,189,248,0.12)', color: '#38BDF8', fontSize: '0.78rem', fontWeight: '600', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '4px' }}
              >
                <ExternalLink size={14} /> Original
              </a>

              <button
                onClick={() => {
                  setIsSlideshow(false);
                  setLightboxIndex(null);
                }}
                style={{ padding: '6px 8px', borderRadius: '8px', border: 'none', background: 'rgba(239,68,68,0.25)', color: '#FCA5A5', cursor: 'pointer' }}
                title="Close (Esc)"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* Stage */}
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'relative',
              flex: 1,
              minHeight: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '18px 70px',
              overflow: 'auto'
            }}
          >
            <button
              onClick={() => openLightboxAt(Math.max(0, lightboxIndex - 1))}
              disabled={lightboxIndex === 0}
              style={{
                position: 'fixed',
                left: '16px',
                top: '50%',
                transform: 'translateY(-50%)',
                width: '46px',
                height: '46px',
                borderRadius: '999px',
                border: '1px solid rgba(255,255,255,0.25)',
                background: 'rgba(15, 23, 42, 0.85)',
                color: '#fff',
                cursor: lightboxIndex === 0 ? 'not-allowed' : 'pointer',
                opacity: lightboxIndex === 0 ? 0.3 : 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 5,
                boxShadow: '0 8px 20px rgba(0,0,0,0.4)'
              }}
              title="Previous (←)"
            >
              <ChevronLeft size={24} />
            </button>

            <GalleryImage
              src={activeLightboxPhoto.url}
              alt={activeLightboxPhoto.typeLabel}
              loading="eager"
              style={{
                maxWidth: zoomLevel === 1 ? '100%' : 'none',
                maxHeight: zoomLevel === 1 ? '100%' : 'none',
                transform: `scale(${zoomLevel}) rotate(${rotationDeg}deg)`,
                transition: 'transform 0.2s ease',
                objectFit: 'contain',
                borderRadius: '10px',
                boxShadow: '0 20px 60px rgba(0,0,0,0.6)'
              }}
            />

            <button
              onClick={() => openLightboxAt(Math.min(filteredPhotos.length - 1, lightboxIndex + 1))}
              disabled={lightboxIndex >= filteredPhotos.length - 1}
              style={{
                position: 'fixed',
                right: '16px',
                top: '50%',
                transform: 'translateY(-50%)',
                width: '46px',
                height: '46px',
                borderRadius: '999px',
                border: '1px solid rgba(255,255,255,0.25)',
                background: 'rgba(15, 23, 42, 0.85)',
                color: '#fff',
                cursor: lightboxIndex >= filteredPhotos.length - 1 ? 'not-allowed' : 'pointer',
                opacity: lightboxIndex >= filteredPhotos.length - 1 ? 0.3 : 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 5,
                boxShadow: '0 8px 20px rgba(0,0,0,0.4)'
              }}
              title="Next (→)"
            >
              <ChevronRight size={24} />
            </button>
          </div>

          {/* Bottom Filmstrip */}
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: 'rgba(15, 23, 42, 0.94)',
              borderTop: '1px solid rgba(255, 255, 255, 0.1)',
              padding: '9px 16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              overflowX: 'auto',
              flexShrink: 0
            }}
          >
            {filteredPhotos.slice(Math.max(0, lightboxIndex - 6), Math.min(filteredPhotos.length, lightboxIndex + 7)).map((thumb, offset) => {
              const actualIdx = Math.max(0, lightboxIndex - 6) + offset;
              const isCurrent = actualIdx === lightboxIndex;
              return (
                <div
                  key={thumb._uid}
                  onClick={() => openLightboxAt(actualIdx)}
                  style={{
                    width: '62px',
                    height: '58px',
                    borderRadius: '8px',
                    overflow: 'hidden',
                    border: isCurrent ? '2.5px solid #FF5B00' : '1px solid rgba(255,255,255,0.2)',
                    opacity: isCurrent ? 1 : 0.55,
                    transform: isCurrent ? 'scale(1.06)' : 'scale(1)',
                    transition: 'all 0.15s ease',
                    cursor: 'pointer',
                    flexShrink: 0,
                    backgroundColor: '#1E293B'
                  }}
                  title={`${thumb.vehicle} • ${thumb.typeLabel}`}
                >
                  <GalleryImage
                    src={thumb.url}
                    alt={thumb.typeLabel}
                    compact
                    showFallbackLink={false}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                </div>
              );
            })}
          </div>
        </div>,
        document.body
      )}

      {/* Gallery PDF Export Modal */}
      {showPdfModal && createPortal(
        <div
          onClick={() => setShowPdfModal(false)}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(9, 14, 26, 0.72)',
            zIndex: 100000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
            backdropFilter: 'blur(5px)'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: 'var(--bg-card)',
              borderRadius: '18px',
              maxWidth: '480px',
              width: '100%',
              padding: '24px',
              border: '1px solid var(--border-color)',
              boxShadow: 'var(--shadow-xl)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: '800', color: 'var(--text-main)' }}>
                Export Image Gallery PDF
              </h3>
              <button onClick={() => setShowPdfModal(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            <p style={{ margin: '0 0 18px', fontSize: '0.86rem', color: 'var(--text-muted)' }}>
              Exporting {selectedIds.size > 0 ? `${selectedIds.size.toLocaleString()} selected` : `${filteredPhotos.length.toLocaleString()} filtered`} photos. Choose grid & page orientation:
            </p>

            <div style={{ marginBottom: '16px' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-main)', marginBottom: '8px' }}>Photos Per Page</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' }}>
                {[
                  { id: '1x1', label: '1 Photo' },
                  { id: '2x2', label: '4 (2×2)' },
                  { id: '3x2', label: '6 (3×2)' },
                  { id: '3x3', label: '9 (3×3)' }
                ].map(opt => (
                  <button
                    key={opt.id}
                    onClick={() => setPdfGridLayout(opt.id)}
                    style={{
                      padding: '9px 6px',
                      borderRadius: '9px',
                      border: pdfGridLayout === opt.id ? '2px solid #FF5B00' : '1px solid var(--border-color)',
                      background: pdfGridLayout === opt.id ? 'rgba(255, 91, 0, 0.1)' : 'var(--bg-input)',
                      color: 'var(--text-main)',
                      fontSize: '0.8rem',
                      fontWeight: '700',
                      cursor: 'pointer'
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ marginBottom: '22px' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-main)', marginBottom: '8px' }}>Page Orientation</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <button
                  onClick={() => setPdfOrientation('portrait')}
                  style={{
                    padding: '10px',
                    borderRadius: '9px',
                    border: pdfOrientation === 'portrait' ? '2px solid #FF5B00' : '1px solid var(--border-color)',
                    background: pdfOrientation === 'portrait' ? 'rgba(255, 91, 0, 0.1)' : 'var(--bg-input)',
                    color: 'var(--text-main)',
                    fontWeight: '700',
                    cursor: 'pointer'
                  }}
                >
                  Portrait (ઊભી)
                </button>
                <button
                  onClick={() => setPdfOrientation('landscape')}
                  style={{
                    padding: '10px',
                    borderRadius: '9px',
                    border: pdfOrientation === 'landscape' ? '2px solid #FF5B00' : '1px solid var(--border-color)',
                    background: pdfOrientation === 'landscape' ? 'rgba(255, 91, 0, 0.1)' : 'var(--bg-input)',
                    color: 'var(--text-main)',
                    fontWeight: '700',
                    cursor: 'pointer'
                  }}
                >
                  Landscape (આડી)
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button className="btn-secondary" onClick={() => setShowPdfModal(false)}>
                Cancel
              </button>
              <button className="btn-primary" onClick={handleExportPdf}>
                <FileDown size={15} /> Generate Gallery PDF
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

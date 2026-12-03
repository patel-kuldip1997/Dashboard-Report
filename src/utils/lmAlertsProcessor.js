/**
 * Analytics Engine for LM Alerts Report (FarEye Last Mile Alerts).
 * Groups raw alert triggers by LM Alert Event Id, auto-detects per-alert-type
 * configuration thresholds & repeat trigger intervals, flags rapid/duplicate
 * trigger anomalies and chronic long-duration vehicles, and builds district/vehicle rollups.
 */

export const ALERT_TYPE_META = {
  BlackoutAlertSubscription: {
    label: 'GPS Blackout Alert',
    shortLabel: 'Blackout',
    color: '#EF4444',
    bg: 'rgba(239, 68, 68, 0.12)',
    durationSource: 'blackoutDurationMins',
    defaultThresholdLabel: '15 min blackout'
  },
  IdleAlertSubscription: {
    label: 'Vehicle Idle / Halt Alert',
    shortLabel: 'Idle / Halt',
    color: '#F59E0B',
    bg: 'rgba(245, 158, 11, 0.14)',
    durationSource: 'haltDurationMins',
    defaultThresholdLabel: '30 min halt'
  },
  DisconnectionAlertSubscription: {
    label: 'GPS Disconnection Alert',
    shortLabel: 'Disconnection',
    color: '#8B5CF6',
    bg: 'rgba(139, 92, 246, 0.12)',
    durationSource: null,
    defaultThresholdLabel: 'Instant event'
  },
  LoadsensorVariationAlertSubscription: {
    label: 'Load Sensor Variation',
    shortLabel: 'Load Sensor',
    color: '#EC4899',
    bg: 'rgba(236, 72, 153, 0.12)',
    durationSource: null,
    defaultThresholdLabel: 'Instant event'
  },
  PoiEntryAlertSubscription: {
    label: 'POI / Geofence Entry Alert',
    shortLabel: 'POI Entry',
    color: '#0EA5E9',
    bg: 'rgba(14, 165, 233, 0.12)',
    durationSource: 'lmDurationMins',
    defaultThresholdLabel: 'On entry (0 min)'
  },
  PoiDurationAlertSubscription: {
    label: 'POI Stoppage Duration Alert',
    shortLabel: 'POI Duration',
    color: '#10B981',
    bg: 'rgba(16, 185, 129, 0.12)',
    durationSource: 'lmDurationMins',
    defaultThresholdLabel: '6 min (0.1 hr)'
  }
};

export const getAlertMeta = (alertType) => {
  if (ALERT_TYPE_META[alertType]) return ALERT_TYPE_META[alertType];
  const clean = String(alertType || 'Other Alert').replace(/AlertSubscription$/i, '').replace(/([A-Z])/g, ' $1').trim();
  return {
    label: clean || 'Other Alert',
    shortLabel: clean || 'Other',
    color: '#64748B',
    bg: 'rgba(100, 116, 139, 0.12)',
    durationSource: 'effectiveDurationMins',
    defaultThresholdLabel: 'Auto-detected'
  };
};

export const formatMinsDuration = (mins) => {
  if (mins === null || mins === undefined || isNaN(mins)) return '-';
  const m = Number(mins);
  if (m < 1) return `${Math.round(m * 60)}s`;
  if (m < 60) return `${m.toFixed(1).replace(/\.0$/, '')}m`;
  const hrs = Math.floor(m / 60);
  const remMins = Math.round(m % 60);
  if (hrs < 24) return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
  const days = Math.floor(hrs / 24);
  const remHrs = hrs % 24;
  return remHrs > 0 ? `${days}d ${remHrs}h` : `${days}d`;
};

const percentile = (sortedArr, p) => {
  if (!sortedArr.length) return null;
  const idx = Math.min(sortedArr.length - 1, Math.max(0, Math.floor(sortedArr.length * p)));
  return sortedArr[idx];
};

const round1 = (n) => (n === null || n === undefined || isNaN(n) ? null : Math.round(n * 10) / 10);

export const analyzeLmAlerts = (rows = []) => {
  if (!Array.isArray(rows) || rows.length === 0) {
    return {
      isEmpty: true,
      summary: {
        totalTriggers: 0,
        uniqueEvents: 0,
        repeatRatio: 0,
        multiTriggerEvents: 0,
        rapidAnomalyEvents: 0,
        rapidAnomalyIntervals: 0,
        chronicEvents: 0,
        activeDistricts: 0,
        uniqueVehicles: 0,
        uniqueRoutes: 0,
        alertTypesCount: 0,
        topDistrict: '-',
        topDistrictCount: 0,
        startDate: '',
        endDate: '',
        displayStartDate: '-',
        displayEndDate: '-'
      },
      alertTypeConfigs: [],
      eventGroups: [],
      districtSummary: [],
      vehicleSummary: [],
      routeSummary: [],
      godownCorridorSummary: [],
      districtTopRoutes: [],
      transporterSummary: [],
      clientActionWatchlist: [],
      clientInsights: [],
      hourlyTrend: [],
      dailyTrend: [],
      insights: []
    };
  }

  // 1. Group all triggers by (alertType + eventId)
  const eventMap = new Map();
  const dateSet = new Set();
  const districtSet = new Set();
  const vehicleSet = new Set();

  const hourlyTrend = Array.from({ length: 24 }, (_, h) => ({
    hour: h,
    label: `${String(h).padStart(2, '0')}:00`,
    shortLabel: h === 0 ? '12a' : h < 12 ? `${h}a` : h === 12 ? '12p' : `${h - 12}p`,
    total: 0,
    blackout: 0,
    idle: 0,
    disconnection: 0,
    other: 0
  }));

  const dailyMap = new Map();

  for (const r of rows) {
    const alertType = r.alertType || 'Unknown';
    const eventId = r.eventId || r.refNo || r.id;
    const key = `${alertType}::${eventId}`;

    if (r.date) {
      dateSet.add(r.date);
      if (!dailyMap.has(r.date)) {
        dailyMap.set(r.date, {
          date: r.date,
          displayDate: r.displayDate || r.date,
          total: 0,
          uniqueEventsSet: new Set(),
          blackout: 0,
          idle: 0,
          disconnection: 0,
          other: 0
        });
      }
      const dEntry = dailyMap.get(r.date);
      dEntry.total++;
      dEntry.uniqueEventsSet.add(key);
      if (alertType === 'BlackoutAlertSubscription') dEntry.blackout++;
      else if (alertType === 'IdleAlertSubscription') dEntry.idle++;
      else if (alertType === 'DisconnectionAlertSubscription') dEntry.disconnection++;
      else dEntry.other++;
    }

    if (r.hour >= 0 && r.hour < 24) {
      const hEntry = hourlyTrend[r.hour];
      hEntry.total++;
      if (alertType === 'BlackoutAlertSubscription') hEntry.blackout++;
      else if (alertType === 'IdleAlertSubscription') hEntry.idle++;
      else if (alertType === 'DisconnectionAlertSubscription') hEntry.disconnection++;
      else hEntry.other++;
    }

    if (r.district && r.district !== '-' && r.district !== 'UNKNOWN') districtSet.add(r.district);
    if (r.vehicleNo && r.vehicleNo !== '-') vehicleSet.add(r.vehicleNo);

    if (!eventMap.has(key)) {
      const origin = r.origin || r.godown || 'Unknown Origin';
      const destination = r.destination || 'Unknown Destination';
      eventMap.set(key, {
        key,
        eventId,
        alertType,
        subscriptionId: r.subscriptionId || '-',
        district: r.district || 'Unknown',
        godown: r.godown || origin || '-',
        origin,
        destination,
        routeName: `${origin} → ${destination}`,
        vehicleNo: r.vehicleNo || '-',
        imei: r.imei || '-',
        transporter: r.transporter || '-',
        driverName: r.driverName || '-',
        driverPhone: r.driverPhone || '-',
        tripLink: r.tripLink || '',
        lrNumber: r.lrNumber || '-',
        poiName: r.poiName || '',
        poiType: r.poiType || '',
        triggers: []
      });
    }

    const ev = eventMap.get(key);
    if (ev.district === 'Unknown' && r.district) ev.district = r.district;
    if (ev.godown === '-' && r.godown) ev.godown = r.godown;
    if ((ev.origin === 'Unknown Origin' || ev.origin === '-') && (r.origin || r.godown)) ev.origin = r.origin || r.godown;
    if ((ev.destination === 'Unknown Destination' || ev.destination === '-') && r.destination) ev.destination = r.destination;
    ev.routeName = `${ev.origin} → ${ev.destination}`;
    if (ev.vehicleNo === '-' && r.vehicleNo) ev.vehicleNo = r.vehicleNo;
    if (!ev.poiName && r.poiName) ev.poiName = r.poiName;
    if (!ev.tripLink && r.tripLink) ev.tripLink = r.tripLink;

    ev.triggers.push({
      refNo: r.refNo,
      createdAt: r.createdAt,
      displayDateTime: r.displayDateTime || r.createdAt,
      timestampMs: r.timestampMs || 0,
      durationMins: r.effectiveDurationMins,
      recordedAt: r.recordedAt || '',
      landmark: r.landmark || '',
      state: r.vehicleState || ''
    });
  }

  // 2. First pass over event groups to collect per-AlertType interval distributions
  const typeGapPools = new Map();
  const typeFirstDurPools = new Map();

  for (const ev of eventMap.values()) {
    ev.triggers.sort((a, b) => a.timestampMs - b.timestampMs);
    if (!typeGapPools.has(ev.alertType)) typeGapPools.set(ev.alertType, []);
    if (!typeFirstDurPools.has(ev.alertType)) typeFirstDurPools.set(ev.alertType, []);

    const firstDur = ev.triggers[0]?.durationMins;
    if (firstDur !== null && firstDur !== undefined && !isNaN(firstDur)) {
      typeFirstDurPools.get(ev.alertType).push(firstDur);
    }

    for (let i = 1; i < ev.triggers.length; i++) {
      const prevTs = ev.triggers[i - 1].timestampMs;
      const curTs = ev.triggers[i].timestampMs;
      if (prevTs && curTs && curTs >= prevTs) {
        const gapMins = (curTs - prevTs) / 60000;
        ev.triggers[i].gapFromPrevMins = round1(gapMins);
        typeGapPools.get(ev.alertType).push(gapMins);
      } else {
        ev.triggers[i].gapFromPrevMins = null;
      }
    }
    if (ev.triggers[0]) ev.triggers[0].gapFromPrevMins = null;
  }

  // 3. Auto-detect Configuration Profile per Alert Type
  const detectedConfigByType = new Map();

  for (const [alertType, gaps] of typeGapPools.entries()) {
    const firstDurs = [...(typeFirstDurPools.get(alertType) || [])].sort((a, b) => a - b);
    const sortedGaps = [...gaps].sort((a, b) => a - b);

    // Find mode bucket (1-minute bucket) among gaps >= 4 mins if available, else all gaps
    const bucketCounts = new Map();
    for (const g of sortedGaps) {
      const b = Math.round(g);
      bucketCounts.set(b, (bucketCounts.get(b) || 0) + 1);
    }
    // Primary repeat cycle: look at dominant 1-min bucket >= 4 mins (or overall median if none)
    const cycleBuckets = Array.from(bucketCounts.entries())
      .filter(([b]) => b >= 4)
      .sort((a, b) => b[1] - a[1]);

    const allBuckets = Array.from(bucketCounts.entries()).sort((a, b) => b[1] - a[1]);
    const configuredIntervalMins = cycleBuckets.length > 0
      ? cycleBuckets[0][0]
      : (allBuckets.length > 0 ? allBuckets[0][0] : null);

    // Rapid anomaly threshold: if configured cycle >= 10 mins, any repeat < 5 mins is rapid/duplicate
    const rapidThresholdMins = (configuredIntervalMins !== null && configuredIntervalMins >= 10) ? 5 : null;

    const minFirstDur = percentile(firstDurs, 0);
    const p10FirstDur = percentile(firstDurs, 0.1);
    const medianFirstDur = percentile(firstDurs, 0.5);

    detectedConfigByType.set(alertType, {
      alertType,
      configuredThresholdMins: minFirstDur !== null ? round1(minFirstDur) : null,
      p10ThresholdMins: p10FirstDur !== null ? round1(p10FirstDur) : null,
      medianFirstDurMins: medianFirstDur !== null ? round1(medianFirstDur) : null,
      configuredIntervalMins,
      rapidThresholdMins,
      medianGapMins: sortedGaps.length ? round1(percentile(sortedGaps, 0.5)) : null,
      p90GapMins: sortedGaps.length ? round1(percentile(sortedGaps, 0.9)) : null,
      topGapBuckets: allBuckets.slice(0, 5).map(([min, count]) => ({ min, count }))
    });
  }

  // 4. Finalize Event Groups & Rollups by Alert Type, District, Vehicle
  const typeRollupMap = new Map();
  const districtMap = new Map();
  const vehicleMap = new Map();

  let totalRapidIntervals = 0;
  let rapidAnomalyEventsCount = 0;
  let chronicEventsCount = 0;
  let multiTriggerEventsCount = 0;

  const eventGroups = [];

  for (const ev of eventMap.values()) {
    const cfg = detectedConfigByType.get(ev.alertType) || {};
    const meta = getAlertMeta(ev.alertType);
    const count = ev.triggers.length;
    if (count > 1) multiTriggerEventsCount++;

    const first = ev.triggers[0];
    const last = ev.triggers[count - 1];
    const spanMins = (first?.timestampMs && last?.timestampMs && last.timestampMs >= first.timestampMs)
      ? round1((last.timestampMs - first.timestampMs) / 60000)
      : 0;

    const gaps = ev.triggers.slice(1).map(t => t.gapFromPrevMins).filter(g => g !== null && g !== undefined);
    const sortedEventGaps = [...gaps].sort((a, b) => a - b);
    const minGapMins = sortedEventGaps.length ? sortedEventGaps[0] : null;
    const medianGapMins = sortedEventGaps.length ? percentile(sortedEventGaps, 0.5) : null;
    const maxGapMins = sortedEventGaps.length ? sortedEventGaps[sortedEventGaps.length - 1] : null;

    const rapidCount = cfg.rapidThresholdMins !== null
      ? gaps.filter(g => g < cfg.rapidThresholdMins).length
      : 0;

    if (rapidCount > 0) {
      totalRapidIntervals += rapidCount;
      rapidAnomalyEventsCount++;
    }

    const durs = ev.triggers.map(t => t.durationMins).filter(d => d !== null && !isNaN(d));
    const firstDurationMins = first?.durationMins ?? null;
    const latestDurationMins = last?.durationMins ?? null;
    const maxDurationMins = durs.length ? Math.max(...durs) : null;

    const isChronic = count >= 10 || (maxDurationMins !== null && maxDurationMins >= 1440);
    if (isChronic) chronicEventsCount++;

    let statusFlag = 'Single Trigger';
    if (rapidCount > 0 && isChronic) statusFlag = 'Chronic + Rapid Glitch';
    else if (rapidCount > 0) statusFlag = 'Rapid / Duplicate Glitch';
    else if (isChronic) statusFlag = 'Chronic High-Repeat';
    else if (count > 1) statusFlag = 'Recurring';

    const finalizedEvent = {
      key: ev.key,
      eventId: ev.eventId,
      alertType: ev.alertType,
      alertLabel: meta.label,
      alertShort: meta.shortLabel,
      alertColor: meta.color,
      subscriptionId: ev.subscriptionId,
      district: ev.district,
      godown: ev.godown,
      origin: ev.origin,
      destination: ev.destination,
      routeName: ev.routeName,
      vehicleNo: ev.vehicleNo,
      imei: ev.imei,
      transporter: ev.transporter,
      driverName: ev.driverName,
      driverPhone: ev.driverPhone,
      tripLink: ev.tripLink,
      lrNumber: ev.lrNumber,
      poiName: ev.poiName,
      poiType: ev.poiType,
      triggerCount: count,
      firstTriggerAt: first?.displayDateTime || '-',
      lastTriggerAt: last?.displayDateTime || '-',
      firstTs: first?.timestampMs || 0,
      lastTs: last?.timestampMs || 0,
      spanMins,
      firstDurationMins: round1(firstDurationMins),
      latestDurationMins: round1(latestDurationMins),
      maxDurationMins: round1(maxDurationMins),
      minGapMins: round1(minGapMins),
      medianGapMins: round1(medianGapMins),
      maxGapMins: round1(maxGapMins),
      rapidCount,
      isChronic,
      statusFlag,
      triggers: ev.triggers
    };

    eventGroups.push(finalizedEvent);

    // Alert Type Rollup
    if (!typeRollupMap.has(ev.alertType)) {
      typeRollupMap.set(ev.alertType, {
        alertType: ev.alertType,
        label: meta.label,
        shortLabel: meta.shortLabel,
        color: meta.color,
        bg: meta.bg,
        subIds: new Set(),
        uniqueEvents: 0,
        totalTriggers: 0,
        multiTriggerEvents: 0,
        rapidEvents: 0,
        rapidIntervals: 0,
        onCycleIntervals: 0,
        totalIntervals: 0,
        chronicEvents: 0,
        maxRepeatsInEvent: 0,
        maxDurationMins: null,
        districtsSet: new Set(),
        vehiclesSet: new Set()
      });
    }
    const tr = typeRollupMap.get(ev.alertType);
    if (ev.subscriptionId && ev.subscriptionId !== '-') tr.subIds.add(ev.subscriptionId);
    tr.uniqueEvents++;
    tr.totalTriggers += count;
    if (count > 1) tr.multiTriggerEvents++;
    if (rapidCount > 0) tr.rapidEvents++;
    tr.rapidIntervals += rapidCount;
    tr.totalIntervals += gaps.length;
    if (cfg.rapidThresholdMins !== null) {
      tr.onCycleIntervals += gaps.filter(g => g >= cfg.rapidThresholdMins).length;
    } else {
      tr.onCycleIntervals += gaps.length;
    }
    if (isChronic) tr.chronicEvents++;
    if (count > tr.maxRepeatsInEvent) tr.maxRepeatsInEvent = count;
    if (maxDurationMins !== null && (tr.maxDurationMins === null || maxDurationMins > tr.maxDurationMins)) {
      tr.maxDurationMins = round1(maxDurationMins);
    }
    if (ev.district && ev.district !== 'Unknown') tr.districtsSet.add(ev.district);
    if (ev.vehicleNo && ev.vehicleNo !== '-') tr.vehiclesSet.add(ev.vehicleNo);

    // District Rollup
    if (!districtMap.has(ev.district)) {
      districtMap.set(ev.district, {
        district: ev.district,
        totalTriggers: 0,
        uniqueEvents: 0,
        blackoutTriggers: 0,
        blackoutEvents: 0,
        idleTriggers: 0,
        idleEvents: 0,
        disconnectionEvents: 0,
        poiEvents: 0,
        loadSensorEvents: 0,
        chronicEvents: 0,
        rapidEvents: 0,
        rapidIntervals: 0,
        vehiclesSet: new Set(),
        maxDurationMins: null
      });
    }
    const dr = districtMap.get(ev.district);
    dr.totalTriggers += count;
    dr.uniqueEvents++;
    if (ev.alertType === 'BlackoutAlertSubscription') { dr.blackoutTriggers += count; dr.blackoutEvents++; }
    else if (ev.alertType === 'IdleAlertSubscription') { dr.idleTriggers += count; dr.idleEvents++; }
    else if (ev.alertType === 'DisconnectionAlertSubscription') dr.disconnectionEvents += count;
    else if (ev.alertType.startsWith('Poi')) dr.poiEvents += count;
    else if (ev.alertType.startsWith('Loadsensor')) dr.loadSensorEvents += count;
    if (isChronic) dr.chronicEvents++;
    if (rapidCount > 0) { dr.rapidEvents++; dr.rapidIntervals += rapidCount; }
    if (ev.vehicleNo && ev.vehicleNo !== '-') dr.vehiclesSet.add(ev.vehicleNo);
    if (maxDurationMins !== null && (dr.maxDurationMins === null || maxDurationMins > dr.maxDurationMins)) {
      dr.maxDurationMins = round1(maxDurationMins);
    }

    // Vehicle Rollup
    if (ev.vehicleNo && ev.vehicleNo !== '-') {
      if (!vehicleMap.has(ev.vehicleNo)) {
        vehicleMap.set(ev.vehicleNo, {
          vehicleNo: ev.vehicleNo,
          imei: ev.imei,
          district: ev.district,
          godown: ev.godown,
          transporter: ev.transporter,
          driverName: ev.driverName,
          driverPhone: ev.driverPhone,
          tripLink: ev.tripLink,
          totalTriggers: 0,
          uniqueEvents: 0,
          blackoutTriggers: 0,
          idleTriggers: 0,
          disconnectionEvents: 0,
          poiEvents: 0,
          rapidIntervals: 0,
          chronicEvents: 0,
          maxBlackoutMins: null,
          maxIdleMins: null
        });
      }
      const vr = vehicleMap.get(ev.vehicleNo);
      vr.totalTriggers += count;
      vr.uniqueEvents++;
      if (ev.alertType === 'BlackoutAlertSubscription') {
        vr.blackoutTriggers += count;
        if (maxDurationMins !== null && (vr.maxBlackoutMins === null || maxDurationMins > vr.maxBlackoutMins)) {
          vr.maxBlackoutMins = round1(maxDurationMins);
        }
      } else if (ev.alertType === 'IdleAlertSubscription') {
        vr.idleTriggers += count;
        if (maxDurationMins !== null && (vr.maxIdleMins === null || maxDurationMins > vr.maxIdleMins)) {
          vr.maxIdleMins = round1(maxDurationMins);
        }
      } else if (ev.alertType === 'DisconnectionAlertSubscription') {
        vr.disconnectionEvents += count;
      } else if (ev.alertType.startsWith('Poi')) {
        vr.poiEvents += count;
      }
      vr.rapidIntervals += rapidCount;
      if (isChronic) vr.chronicEvents++;
    }
  }

  // 4b. Route-Wise & Godown Corridor Rollups (Why & Where Alerts Occur)
  const routeMap = new Map();
  const godownCorridorMap = new Map();

  const buildReasonLabel = (entry) => {
    const total = entry.totalTriggers || 1;
    const boPct = Math.round((entry.blackoutTriggers / total) * 100);
    const idPct = Math.round((entry.idleTriggers / total) * 100);
    const dcPct = Math.round((entry.disconnectionEvents / total) * 100);
    const poiPct = Math.round(((entry.poiEvents + entry.loadSensorEvents) / total) * 100);
    const rapidPct = Math.round((entry.rapidIntervals / total) * 100);

    const parts = [];
    if (entry.blackoutTriggers >= entry.idleTriggers && entry.blackoutTriggers >= entry.disconnectionEvents && entry.blackoutTriggers > 0) {
      parts.push(`GPS Blackout / No Signal (${boPct}%${entry.maxDurationMins ? `, max ${formatMinsDuration(entry.maxDurationMins)}` : ''})`);
    } else if (entry.idleTriggers >= entry.disconnectionEvents && entry.idleTriggers > 0) {
      parts.push(`Long Vehicle Halt / Idle (${idPct}%${entry.maxDurationMins ? `, max ${formatMinsDuration(entry.maxDurationMins)}` : ''})`);
    } else if (entry.disconnectionEvents > 0) {
      parts.push(`GPS Power Disconnection (${dcPct}%)`);
    } else if (poiPct > 0) {
      parts.push(`POI Stoppage / Load Variation (${poiPct}%)`);
    }

    if (entry.rapidIntervals >= 5 || rapidPct >= 15) {
      parts.push(`${entry.rapidIntervals} Rapid Glitches (<5m)`);
    } else if (entry.chronicEvents > 0 && entry.maxDurationMins >= 1440) {
      parts.push(`24h+ Unresolved Issue`);
    }
    return parts.join(' + ') || 'Mixed Alerts';
  };

  for (const ev of eventGroups) {
    const routeKey = `${ev.district}|||${ev.origin}|||${ev.destination}`;
    if (!routeMap.has(routeKey)) {
      routeMap.set(routeKey, {
        routeKey,
        district: ev.district,
        origin: ev.origin,
        destination: ev.destination,
        routeName: `${ev.origin} → ${ev.destination}`,
        totalTriggers: 0,
        uniqueEvents: 0,
        tripsSet: new Set(),
        vehiclesSet: new Set(),
        transportersSet: new Set(),
        blackoutTriggers: 0,
        idleTriggers: 0,
        disconnectionEvents: 0,
        poiEvents: 0,
        loadSensorEvents: 0,
        rapidIntervals: 0,
        chronicEvents: 0,
        maxDurationMins: null,
        landmarkCounts: new Map(),
        tripLink: ev.tripLink || ''
      });
    }
    const rm = routeMap.get(routeKey);
    rm.totalTriggers += ev.triggerCount;
    rm.uniqueEvents++;
    if (ev.lrNumber && ev.lrNumber !== '-') rm.tripsSet.add(ev.lrNumber);
    if (ev.vehicleNo && ev.vehicleNo !== '-') rm.vehiclesSet.add(ev.vehicleNo);
    if (ev.transporter && ev.transporter !== '-') rm.transportersSet.add(ev.transporter);
    if (!rm.tripLink && ev.tripLink) rm.tripLink = ev.tripLink;
    if (ev.alertType === 'BlackoutAlertSubscription') rm.blackoutTriggers += ev.triggerCount;
    else if (ev.alertType === 'IdleAlertSubscription') rm.idleTriggers += ev.triggerCount;
    else if (ev.alertType === 'DisconnectionAlertSubscription') rm.disconnectionEvents += ev.triggerCount;
    else if (ev.alertType.startsWith('Poi')) rm.poiEvents += ev.triggerCount;
    else if (ev.alertType.startsWith('Loadsensor')) rm.loadSensorEvents += ev.triggerCount;
    rm.rapidIntervals += ev.rapidCount;
    if (ev.isChronic) rm.chronicEvents++;
    if (ev.maxDurationMins !== null && (rm.maxDurationMins === null || ev.maxDurationMins > rm.maxDurationMins)) {
      rm.maxDurationMins = ev.maxDurationMins;
    }
    ev.triggers.forEach(t => {
      if (t.landmark) rm.landmarkCounts.set(t.landmark, (rm.landmarkCounts.get(t.landmark) || 0) + 1);
    });

    // Godown Corridor rollup
    const gKey = `${ev.district}|||${ev.origin}`;
    if (!godownCorridorMap.has(gKey)) {
      godownCorridorMap.set(gKey, {
        district: ev.district,
        origin: ev.origin,
        routesSet: new Set(),
        destCounts: new Map(),
        totalTriggers: 0,
        uniqueEvents: 0,
        vehiclesSet: new Set(),
        blackoutTriggers: 0,
        idleTriggers: 0,
        disconnectionEvents: 0,
        poiEvents: 0,
        loadSensorEvents: 0,
        rapidIntervals: 0,
        chronicEvents: 0,
        maxDurationMins: null,
        landmarkCounts: new Map()
      });
    }
    const gm = godownCorridorMap.get(gKey);
    gm.routesSet.add(ev.destination);
    gm.destCounts.set(ev.destination, (gm.destCounts.get(ev.destination) || 0) + ev.triggerCount);
    gm.totalTriggers += ev.triggerCount;
    gm.uniqueEvents++;
    if (ev.vehicleNo && ev.vehicleNo !== '-') gm.vehiclesSet.add(ev.vehicleNo);
    if (ev.alertType === 'BlackoutAlertSubscription') gm.blackoutTriggers += ev.triggerCount;
    else if (ev.alertType === 'IdleAlertSubscription') gm.idleTriggers += ev.triggerCount;
    else if (ev.alertType === 'DisconnectionAlertSubscription') gm.disconnectionEvents += ev.triggerCount;
    else if (ev.alertType.startsWith('Poi')) gm.poiEvents += ev.triggerCount;
    else if (ev.alertType.startsWith('Loadsensor')) gm.loadSensorEvents += ev.triggerCount;
    gm.rapidIntervals += ev.rapidCount;
    if (ev.isChronic) gm.chronicEvents++;
    if (ev.maxDurationMins !== null && (gm.maxDurationMins === null || ev.maxDurationMins > gm.maxDurationMins)) {
      gm.maxDurationMins = ev.maxDurationMins;
    }
    ev.triggers.forEach(t => {
      if (t.landmark) gm.landmarkCounts.set(t.landmark, (gm.landmarkCounts.get(t.landmark) || 0) + 1);
    });
  }

  const routeSummary = Array.from(routeMap.values())
    .map(rm => {
      const topLandmarkEntry = Array.from(rm.landmarkCounts.entries()).sort((a, b) => b[1] - a[1])[0];
      const primaryIssueReason = buildReasonLabel(rm);
      const issueSeverity = (rm.totalTriggers >= 100 || (rm.maxDurationMins || 0) >= 1440 || rm.chronicEvents >= 3)
        ? 'Critical'
        : (rm.totalTriggers >= 30 || rm.chronicEvents >= 1)
          ? 'High'
          : (rm.totalTriggers >= 10 ? 'Moderate' : 'Low');
      return {
        routeKey: rm.routeKey,
        district: rm.district,
        origin: rm.origin,
        destination: rm.destination,
        routeName: rm.routeName,
        totalTriggers: rm.totalTriggers,
        uniqueEvents: rm.uniqueEvents,
        repeatRatio: rm.uniqueEvents > 0 ? Number((rm.totalTriggers / rm.uniqueEvents).toFixed(2)) : 0,
        tripsCount: rm.tripsSet.size,
        vehiclesCount: rm.vehiclesSet.size,
        vehiclesList: Array.from(rm.vehiclesSet),
        primaryVehicle: Array.from(rm.vehiclesSet)[0] || '-',
        primaryTransporter: Array.from(rm.transportersSet)[0] || '-',
        blackoutTriggers: rm.blackoutTriggers,
        idleTriggers: rm.idleTriggers,
        disconnectionEvents: rm.disconnectionEvents,
        poiEvents: rm.poiEvents,
        loadSensorEvents: rm.loadSensorEvents,
        rapidIntervals: rm.rapidIntervals,
        chronicEvents: rm.chronicEvents,
        maxDurationMins: rm.maxDurationMins,
        topLandmark: topLandmarkEntry ? topLandmarkEntry[0] : '-',
        primaryIssueReason,
        issueSeverity,
        tripLink: rm.tripLink
      };
    })
    .sort((a, b) => b.totalTriggers - a.totalTriggers || b.chronicEvents - a.chronicEvents);

  const godownCorridorSummary = Array.from(godownCorridorMap.values())
    .map(gm => {
      const topDest = Array.from(gm.destCounts.entries()).sort((a, b) => b[1] - a[1])[0];
      const topLm = Array.from(gm.landmarkCounts.entries()).sort((a, b) => b[1] - a[1])[0];
      return {
        district: gm.district,
        origin: gm.origin,
        routesCount: gm.routesSet.size,
        topDestination: topDest ? `${topDest[0]} (${topDest[1]})` : '-',
        totalTriggers: gm.totalTriggers,
        uniqueEvents: gm.uniqueEvents,
        repeatRatio: gm.uniqueEvents > 0 ? Number((gm.totalTriggers / gm.uniqueEvents).toFixed(2)) : 0,
        vehiclesCount: gm.vehiclesSet.size,
        blackoutTriggers: gm.blackoutTriggers,
        idleTriggers: gm.idleTriggers,
        disconnectionEvents: gm.disconnectionEvents,
        poiEvents: gm.poiEvents,
        loadSensorEvents: gm.loadSensorEvents,
        rapidIntervals: gm.rapidIntervals,
        chronicEvents: gm.chronicEvents,
        maxDurationMins: gm.maxDurationMins,
        topLandmark: topLm ? topLm[0] : '-',
        primaryIssueReason: buildReasonLabel(gm)
      };
    })
    .sort((a, b) => b.totalTriggers - a.totalTriggers);

  // 5. Build Alert Type Configuration Table
  const alertTypeConfigs = Array.from(typeRollupMap.values())
    .map(tr => {
      const cfg = detectedConfigByType.get(tr.alertType) || {};
      const repeatRatio = tr.uniqueEvents > 0 ? Number((tr.totalTriggers / tr.uniqueEvents).toFixed(2)) : 0;
      const isOneShot = tr.multiTriggerEvents === 0;
      return {
        alertType: tr.alertType,
        label: tr.label,
        shortLabel: tr.shortLabel,
        color: tr.color,
        bg: tr.bg,
        subscriptionIds: Array.from(tr.subIds).join(', ') || '-',
        uniqueEvents: tr.uniqueEvents,
        totalTriggers: tr.totalTriggers,
        repeatRatio,
        multiTriggerEvents: tr.multiTriggerEvents,
        multiTriggerPct: tr.uniqueEvents > 0 ? Number(((tr.multiTriggerEvents / tr.uniqueEvents) * 100).toFixed(1)) : 0,
        isOneShot,
        configuredThresholdMins: cfg.configuredThresholdMins,
        p10ThresholdMins: cfg.p10ThresholdMins,
        medianFirstDurMins: cfg.medianFirstDurMins,
        configuredIntervalMins: isOneShot ? null : cfg.configuredIntervalMins,
        medianGapMins: cfg.medianGapMins,
        p90GapMins: cfg.p90GapMins,
        topGapBuckets: cfg.topGapBuckets || [],
        rapidEvents: tr.rapidEvents,
        rapidIntervals: tr.rapidIntervals,
        onCycleIntervals: tr.onCycleIntervals,
        totalIntervals: tr.totalIntervals,
        chronicEvents: tr.chronicEvents,
        maxRepeatsInEvent: tr.maxRepeatsInEvent,
        maxDurationMins: tr.maxDurationMins,
        districtsCount: tr.districtsSet.size,
        vehiclesCount: tr.vehiclesSet.size
      };
    })
    .sort((a, b) => b.totalTriggers - a.totalTriggers);

  // Sort eventGroups by triggerCount desc, then rapidCount desc, then maxDurationMins desc
  eventGroups.sort((a, b) => b.triggerCount - a.triggerCount || b.rapidCount - a.rapidCount || (b.maxDurationMins || 0) - (a.maxDurationMins || 0));

  const districtSummary = Array.from(districtMap.values())
    .map(d => ({
      ...d,
      vehiclesCount: d.vehiclesSet.size,
      repeatRatio: d.uniqueEvents > 0 ? Number((d.totalTriggers / d.uniqueEvents).toFixed(2)) : 0
    }))
    .sort((a, b) => b.totalTriggers - a.totalTriggers);

  const districtTopRoutes = districtSummary.map(d => {
    const dRoutes = routeSummary.filter(r => r.district === d.district);
    const top1 = dRoutes[0] || null;
    const top2 = dRoutes[1] || null;
    const top1SharePct = (top1 && d.totalTriggers > 0) ? Number(((top1.totalTriggers / d.totalTriggers) * 100).toFixed(1)) : 0;
    return {
      district: d.district,
      districtTotalTriggers: d.totalTriggers,
      totalRoutesWithAlerts: dRoutes.length,
      topRouteName: top1 ? top1.routeName : '-',
      topRouteOrigin: top1 ? top1.origin : '-',
      topRouteDest: top1 ? top1.destination : '-',
      topRouteTriggers: top1 ? top1.totalTriggers : 0,
      topRouteSharePct: top1SharePct,
      topRouteReason: top1 ? top1.primaryIssueReason : '-',
      topRouteVehicle: top1 ? top1.primaryVehicle : '-',
      topRouteTransporter: top1 ? top1.primaryTransporter : '-',
      topRouteMaxDur: top1 ? top1.maxDurationMins : null,
      topRouteLandmark: top1 ? top1.topLandmark : '-',
      secondRouteName: top2 ? `${top2.routeName} (${top2.totalTriggers})` : '-'
    };
  });

  const vehicleSummary = Array.from(vehicleMap.values())
    .map(v => ({
      ...v,
      repeatRatio: v.uniqueEvents > 0 ? Number((v.totalTriggers / v.uniqueEvents).toFixed(2)) : 0
    }))
    .sort((a, b) => b.totalTriggers - a.totalTriggers);

  // 4c. Transporter Scorecard & Client Action Watchlist
  const transporterMap = new Map();
  for (const ev of eventGroups) {
    const tName = (ev.transporter && ev.transporter !== '-') ? ev.transporter : 'Unknown Transporter';
    if (!transporterMap.has(tName)) {
      transporterMap.set(tName, {
        transporter: tName,
        districtsSet: new Set(),
        vehiclesSet: new Set(),
        routesSet: new Set(),
        totalTriggers: 0,
        uniqueEvents: 0,
        blackoutTriggers: 0,
        idleTriggers: 0,
        disconnectionEvents: 0,
        poiEvents: 0,
        loadSensorEvents: 0,
        chronicEvents: 0,
        maxDurationMins: null
      });
    }
    const tm = transporterMap.get(tName);
    if (ev.district && ev.district !== 'UNKNOWN') tm.districtsSet.add(ev.district);
    if (ev.vehicleNo && ev.vehicleNo !== '-') tm.vehiclesSet.add(ev.vehicleNo);
    if (ev.routeName) tm.routesSet.add(ev.routeName);
    tm.totalTriggers += ev.triggerCount;
    tm.uniqueEvents++;
    if (ev.alertType === 'BlackoutAlertSubscription') tm.blackoutTriggers += ev.triggerCount;
    else if (ev.alertType === 'IdleAlertSubscription') tm.idleTriggers += ev.triggerCount;
    else if (ev.alertType === 'DisconnectionAlertSubscription') tm.disconnectionEvents += ev.triggerCount;
    else if (ev.alertType.startsWith('Poi')) tm.poiEvents += ev.triggerCount;
    else if (ev.alertType.startsWith('Loadsensor')) tm.loadSensorEvents += ev.triggerCount;
    if (ev.isChronic) tm.chronicEvents++;
    if (ev.maxDurationMins !== null && (tm.maxDurationMins === null || ev.maxDurationMins > tm.maxDurationMins)) {
      tm.maxDurationMins = ev.maxDurationMins;
    }
  }

  const transporterSummary = Array.from(transporterMap.values())
    .map(tm => {
      const riskLevel = (tm.chronicEvents >= 5 || tm.disconnectionEvents >= 10 || (tm.maxDurationMins || 0) >= 1440)
        ? 'Critical'
        : (tm.chronicEvents >= 1 || tm.totalTriggers >= 100)
          ? 'High'
          : (tm.totalTriggers >= 25 ? 'Moderate' : 'Low');

      let recommendedAction = 'Routine monitoring';
      if (tm.disconnectionEvents >= 5) {
        recommendedAction = 'Inspect GPS power wiring & check for device tampering';
      } else if (tm.blackoutTriggers > tm.idleTriggers && (tm.maxDurationMins || 0) >= 720) {
        recommendedAction = 'Check SIM / GPS signal health on affected vehicles before next dispatch';
      } else if (tm.idleTriggers >= tm.blackoutTriggers && tm.idleTriggers >= 20) {
        recommendedAction = 'Review prolonged en-route halts & FPS unloading turnaround times';
      } else if (tm.chronicEvents > 0) {
        recommendedAction = 'Follow up on chronic 24h+ unresolved vehicle alerts';
      }

      return {
        transporter: tm.transporter,
        districtsCount: tm.districtsSet.size,
        districtsList: Array.from(tm.districtsSet).sort(),
        districts: Array.from(tm.districtsSet).sort().join(', ') || '-',
        vehiclesCount: tm.vehiclesSet.size,
        routesCount: tm.routesSet.size,
        totalTriggers: tm.totalTriggers,
        uniqueEvents: tm.uniqueEvents,
        blackoutTriggers: tm.blackoutTriggers,
        idleTriggers: tm.idleTriggers,
        disconnectionEvents: tm.disconnectionEvents,
        poiEvents: tm.poiEvents,
        loadSensorEvents: tm.loadSensorEvents,
        chronicEvents: tm.chronicEvents,
        maxDurationMins: tm.maxDurationMins,
        riskLevel,
        recommendedAction
      };
    })
    .sort((a, b) => b.chronicEvents - a.chronicEvents || b.totalTriggers - a.totalTriggers);

  const clientActionWatchlist = eventGroups
    .filter(ev => ev.isChronic || ev.alertType === 'DisconnectionAlertSubscription' || ev.alertType.startsWith('Poi') || ev.alertType.startsWith('Loadsensor'))
    .slice(0, 40)
    .map((ev, idx) => {
      let priority = 'Medium';
      let action = 'Verify trip status with District / Transporter';
      if (ev.alertType === 'DisconnectionAlertSubscription') {
        priority = 'High';
        action = 'Immediate check: GPS power disconnected — verify tampering / battery';
      } else if (ev.alertType.startsWith('Loadsensor')) {
        priority = 'Critical';
        action = 'Immediate audit: Load sensor weight variation detected mid-route';
      } else if (ev.alertType.startsWith('Poi')) {
        priority = 'High';
        action = `Verify unauthorized stoppage at ${ev.poiName || 'flagged POI'}`;
      } else if (ev.alertType === 'BlackoutAlertSubscription' && (ev.maxDurationMins || 0) >= 1440) {
        priority = 'Critical';
        action = 'GPS offline >24h — inspect GPS hardware/SIM before next trip';
      } else if (ev.alertType === 'IdleAlertSubscription' && (ev.maxDurationMins || 0) >= 1440) {
        priority = 'Critical';
        action = 'Vehicle stationary >24h — confirm unloading / trip closure with DSO';
      } else if (ev.isChronic) {
        priority = 'High';
        action = `Recurring ${ev.alertShort} (${ev.triggerCount}x) — check route & vehicle status`;
      }
      const lastLandmark = [...ev.triggers].reverse().find(t => t.landmark)?.landmark || '-';
      return {
        srNo: idx + 1,
        priority,
        district: ev.district,
        transporter: ev.transporter,
        vehicleNo: ev.vehicleNo,
        routeName: ev.routeName,
        issueType: ev.alertLabel,
        triggerCount: ev.triggerCount,
        durationLabel: formatMinsDuration(ev.maxDurationMins),
        landmark: lastLandmark,
        tripLink: ev.tripLink,
        recommendedAction: action
      };
    });

  const dailyTrend = Array.from(dailyMap.values())
    .map(d => ({
      date: d.date,
      displayDate: d.displayDate,
      total: d.total,
      uniqueEvents: d.uniqueEventsSet.size,
      blackout: d.blackout,
      idle: d.idle,
      disconnection: d.disconnection,
      other: d.other
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const sortedDates = Array.from(dateSet).sort();
  const startDate = sortedDates[0] || '';
  const endDate = sortedDates[sortedDates.length - 1] || '';
  const fmtIso = (iso) => (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(0, 4)}` : iso || '-');

  const summary = {
    totalTriggers: rows.length,
    uniqueEvents: eventGroups.length,
    repeatRatio: eventGroups.length > 0 ? Number((rows.length / eventGroups.length).toFixed(2)) : 0,
    multiTriggerEvents: multiTriggerEventsCount,
    rapidAnomalyEvents: rapidAnomalyEventsCount,
    rapidAnomalyIntervals: totalRapidIntervals,
    chronicEvents: chronicEventsCount,
    activeDistricts: districtSet.size,
    uniqueVehicles: vehicleSet.size,
    uniqueRoutes: routeSummary.length,
    alertTypesCount: alertTypeConfigs.length,
    topDistrict: districtSummary[0]?.district || '-',
    topDistrictCount: districtSummary[0]?.totalTriggers || 0,
    startDate,
    endDate,
    displayStartDate: fmtIso(startDate),
    displayEndDate: fmtIso(endDate)
  };

  // 6. Automated Executive Findings
  const topType = alertTypeConfigs[0];
  const configSummaryParts = alertTypeConfigs.map(c =>
    c.isOneShot
      ? `${c.shortLabel} (One-Shot)`
      : `${c.shortLabel} (Threshold ${formatMinsDuration(c.configuredThresholdMins)}, Repeat ~${c.configuredIntervalMins}m)`
  );
  const topDistricts = districtSummary.slice(0, 3).map(d => `${d.district} (${d.totalTriggers.toLocaleString()} triggers / ${d.uniqueEvents} IDs)`);
  const topEvent = eventGroups[0];

  const insights = [
    {
      id: 'amplification',
      title: 'Alert Amplification (Triggers vs Unique Event IDs)',
      text: `${rows.length.toLocaleString()} total alert rows actually represent ${eventGroups.length.toLocaleString()} unique LM Alert Event IDs (${summary.repeatRatio}x repeat ratio). ${multiTriggerEventsCount.toLocaleString()} Event IDs re-triggered multiple times.`
    },
    {
      id: 'configs',
      title: 'Detected Alert Configuration Cycles',
      text: `Distinct threshold & repeat configurations observed: ${configSummaryParts.join(' • ')}.`
    },
    {
      id: 'glitches',
      title: 'Rapid / Duplicate Trigger Anomalies',
      text: totalRapidIntervals > 0
        ? `Detected ${totalRapidIntervals.toLocaleString()} abnormal rapid re-triggers (<5 min gap) across ${rapidAnomalyEventsCount.toLocaleString()} Event IDs (re-firing faster than their configured repeat interval).`
        : 'All recurring Event IDs respected their configured repeat intervals with zero rapid-duplicate anomalies.'
    },
    {
      id: 'chronic',
      title: 'Chronic & Top Hotspot Summary',
      text: `${chronicEventsCount.toLocaleString()} Event IDs are Chronic (>=10 repeats or >=24h duration)${topEvent ? ` — highest is Event ID ${topEvent.eventId} (${topEvent.vehicleNo}, ${topEvent.district}) with ${topEvent.triggerCount} triggers` : ''}. Top districts: ${topDistricts.join(', ')}.${topType ? ` Dominant alert: ${topType.label} (${((topType.totalTriggers / rows.length) * 100).toFixed(1)}%).` : ''}`
    },
    ...(routeSummary[0] ? [{
      id: 'routes',
      title: 'Top Problematic Route & Root Cause',
      text: `Across ${routeSummary.length.toLocaleString()} active alert routes, the #1 hotspot is ${routeSummary[0].district}: ${routeSummary[0].routeName} with ${routeSummary[0].totalTriggers.toLocaleString()} alerts (${routeSummary[0].primaryIssueReason}). Top Godown Corridor: ${godownCorridorSummary[0]?.district} — ${godownCorridorSummary[0]?.origin} (${godownCorridorSummary[0]?.totalTriggers.toLocaleString()} alerts across ${godownCorridorSummary[0]?.routesCount} FPS routes).`
    }] : [])
  ];

  const clientInsights = [
    {
      id: 'c_overview',
      title: 'Operational Summary (Real Incidents vs Repeat Notifications)',
      text: `During ${fmtIso(startDate)} to ${fmtIso(endDate)}, ${eventGroups.length.toLocaleString()} actual vehicle incidents occurred across ${districtSet.size} districts (${vehicleSet.size} vehicles, ${routeSummary.length.toLocaleString()} routes). Because unresolved issues re-alert periodically, these generated ${rows.length.toLocaleString()} total alert notifications.`
    },
    {
      id: 'c_rootcause',
      title: 'Primary Issue Drivers',
      text: `${topType ? `${topType.label} accounts for ${((topType.totalTriggers / rows.length) * 100).toFixed(1)}% of all alerts` : ''}. ${chronicEventsCount.toLocaleString()} cases remained unresolved for 24+ hours or 10+ cycles, requiring field verification with transporters.`
    },
    {
      id: 'c_transporter',
      title: 'Top Focus Transporters & Districts',
      text: `Highest alert volume districts: ${districtSummary.slice(0, 3).map(d => `${d.district} (${d.uniqueEvents} incidents)`).join(', ')}. Top focus transporters: ${transporterSummary.slice(0, 3).map(t => `${t.transporter} (${t.uniqueEvents} incidents, ${t.chronicEvents} chronic)`).join(', ')}.`
    },
    ...(routeSummary[0] ? [{
      id: 'c_route',
      title: 'Most Impacted Delivery Corridor',
      text: `${routeSummary[0].district}: ${routeSummary[0].routeName} had the highest alert volume (${routeSummary[0].totalTriggers} alerts / ${routeSummary[0].uniqueEvents} incidents) primarily due to ${routeSummary[0].primaryIssueReason}.`
    }] : [])
  ];

  return {
    isEmpty: false,
    summary,
    alertTypeConfigs,
    eventGroups,
    districtSummary,
    vehicleSummary,
    routeSummary,
    godownCorridorSummary,
    districtTopRoutes,
    transporterSummary,
    clientActionWatchlist,
    clientInsights,
    hourlyTrend,
    dailyTrend,
    insights
  };
};

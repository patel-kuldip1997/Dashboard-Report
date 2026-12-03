/**
 * Pure analytics engine for Login Activity Report (GSCSCL / Government of Gujarat).
 * Processes normalized login/logout rows into district compliance metrics,
 * daily attendance matrices, hourly/daily trends, IP & device security audits,
 * and automated executive briefings for Government officers.
 */

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const formatDisplayDate = (isoDate) => {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate || '-';
  const [y, m, d] = isoDate.split('-');
  return `${d}-${m}-${y}`;
};

export const formatShortDate = (isoDate) => {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate || '-';
  const [, m, d] = isoDate.split('-').map(Number);
  return `${String(d).padStart(2, '0')} ${MONTH_SHORT[(m || 1) - 1] || ''}`;
};

export const secondsToHHMM = (totalSecs) => {
  if (totalSecs === null || totalSecs === undefined || isNaN(totalSecs)) return '-';
  const clamped = Math.max(0, Math.round(totalSecs));
  const hh = Math.floor(clamped / 3600) % 24;
  const mm = Math.floor((clamped % 3600) / 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
};

export const timeStrToSeconds = (timeStr) => {
  if (!timeStr) return null;
  const parts = String(timeStr).split(':').map(Number);
  if (parts.length < 2 || isNaN(parts[0]) || isNaN(parts[1])) return null;
  return parts[0] * 3600 + parts[1] * 60 + (parts[2] || 0);
};

const enumerateDates = (minDate, maxDate) => {
  if (!minDate || !maxDate || !/^\d{4}-\d{2}-\d{2}$/.test(minDate) || !/^\d{4}-\d{2}-\d{2}$/.test(maxDate)) {
    return [];
  }
  const res = [];
  const [y1, m1, d1] = minDate.split('-').map(Number);
  const [y2, m2, d2] = maxDate.split('-').map(Number);
  let cur = Date.UTC(y1, m1 - 1, d1);
  const end = Date.UTC(y2, m2 - 1, d2);
  // Safety cap at 400 days to avoid runaway loops on malformed dates
  let guard = 0;
  while (cur <= end && guard < 400) {
    const dt = new Date(cur);
    const iso = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
    res.push(iso);
    cur += 86400000;
    guard++;
  }
  return res;
};

const diffDaysIso = (laterIso, earlierIso) => {
  if (!laterIso || !earlierIso) return null;
  const [y1, m1, d1] = laterIso.split('-').map(Number);
  const [y2, m2, d2] = earlierIso.split('-').map(Number);
  if (!y1 || !y2) return null;
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t1 - t2) / 86400000);
};

export const analyzeLoginActivity = (rows = [], options = {}) => {
  if (!Array.isArray(rows) || rows.length === 0) {
    return {
      isEmpty: true,
      summary: {
        totalEvents: 0,
        totalLogins: 0,
        totalLogouts: 0,
        logoutRatioPct: 0,
        activeDistricts: 0,
        activeUsers: 0,
        uniqueIps: 0,
        sharedIpsCount: 0,
        startDate: '',
        endDate: '',
        totalPeriodDays: 0,
        avgDailyLogins: 0,
        regularDistricts: 0,
        moderateDistricts: 0,
        irregularDistricts: 0,
        avgCompliancePct: 0,
        avgSessionMins: 0,
        pairedSessions: 0,
        afterHoursLogins: 0,
        sundayLogins: 0,
        legacyBrowserEvents: 0,
        mobileEvents: 0,
        peakHourLabel: '-',
        peakHourCount: 0,
        officeHoursPct: 0
      },
      districtStats: [],
      dailyTrend: [],
      hourlyDistribution: [],
      dayOfWeekDistribution: [],
      attendanceMatrix: { dates: [], rows: [] },
      sharedIps: [],
      afterHoursEvents: [],
      osBreakdown: [],
      browserBreakdown: [],
      insights: []
    };
  }

  // 1. Pre-compute IP -> Districts map across current rows so shared IPs are accurately flagged
  const globalIpMap = new Map();
  const validDatesSet = new Set();

  for (const r of rows) {
    if (r.date && /^\d{4}-\d{2}-\d{2}$/.test(r.date)) {
      validDatesSet.add(r.date);
    }
    const ip = r.ipAddress && r.ipAddress !== '-' ? r.ipAddress : null;
    if (ip) {
      if (!globalIpMap.has(ip)) {
        globalIpMap.set(ip, {
          ipAddress: ip,
          districts: new Set(),
          users: new Set(),
          totalEvents: 0,
          loginCount: 0,
          logoutCount: 0,
          firstSeen: r.date || '',
          lastSeen: r.date || ''
        });
      }
      const entry = globalIpMap.get(ip);
      entry.districts.add(r.district || r.branch || 'Unknown');
      entry.users.add(r.fieldExecutive || 'Unknown');
      entry.totalEvents++;
      if (r.activityType === 'LOGIN') entry.loginCount++;
      else if (r.activityType === 'LOGOUT') entry.logoutCount++;
      if (r.date && (!entry.firstSeen || r.date < entry.firstSeen)) entry.firstSeen = r.date;
      if (r.date && (!entry.lastSeen || r.date > entry.lastSeen)) entry.lastSeen = r.date;
    }
  }

  const sharedIpSet = new Set();
  const sharedIps = [];
  for (const [ip, entry] of globalIpMap.entries()) {
    if (entry.districts.size >= 2) {
      sharedIpSet.add(ip);
      sharedIps.push({
        ipAddress: ip,
        districtCount: entry.districts.size,
        districts: Array.from(entry.districts).sort(),
        userCount: entry.users.size,
        users: Array.from(entry.users).sort(),
        totalEvents: entry.totalEvents,
        loginCount: entry.loginCount,
        logoutCount: entry.logoutCount,
        firstSeen: entry.firstSeen,
        lastSeen: entry.lastSeen
      });
    }
  }
  sharedIps.sort((a, b) => b.districtCount - a.districtCount || b.totalEvents - a.totalEvents);

  // 2. Date boundaries
  const sortedUniqueDates = Array.from(validDatesSet).sort();
  const minDate = options.dateFrom || sortedUniqueDates[0] || '';
  const maxDate = options.dateTo || sortedUniqueDates[sortedUniqueDates.length - 1] || '';
  const allPeriodDates = enumerateDates(minDate, maxDate);
  const effectiveDates = allPeriodDates.length > 0 ? allPeriodDates : sortedUniqueDates;
  const totalPeriodDays = Math.max(1, effectiveDates.length);

  // 3. Aggregate per District, per Date, per Hour, per DayOfWeek, per OS/Browser, and Sessions
  const districtMap = new Map();
  const dailyMap = new Map();
  effectiveDates.forEach(d => {
    const [y, m, dd] = d.split('-').map(Number);
    const dtObj = new Date(Date.UTC(y, m - 1, dd));
    const dow = dtObj.getUTCDay();
    dailyMap.set(d, {
      date: d,
      displayDate: formatDisplayDate(d),
      shortDate: formatShortDate(d),
      dayName: DAY_NAMES[dow] || '',
      isSunday: dow === 0,
      totalEvents: 0,
      logins: 0,
      logouts: 0,
      districtsSet: new Set(),
      usersSet: new Set()
    });
  });

  const hourlyDistribution = Array.from({ length: 24 }, (_, h) => ({
    hour: h,
    label: `${String(h).padStart(2, '0')}:00`,
    shortLabel: h === 0 ? '12a' : h < 12 ? `${h}a` : h === 12 ? '12p' : `${h - 12}p`,
    logins: 0,
    logouts: 0,
    total: 0,
    isOfficeHour: h >= 9 && h < 20
  }));

  const dowDistribution = DAY_NAMES.map((name, idx) => ({
    dayIndex: idx,
    dayName: name,
    isSunday: idx === 0,
    logins: 0,
    logouts: 0,
    total: 0,
    uniqueDates: new Set()
  }));

  const osMap = new Map();
  const browserMap = new Map();
  const userEventsMap = new Map();
  const afterHoursEvents = [];

  let totalLogins = 0;
  let totalLogouts = 0;
  let afterHoursLogins = 0;
  let sundayLogins = 0;
  let legacyBrowserEvents = 0;
  let mobileEvents = 0;
  let officeHoursLogins = 0;

  const uniqueUsersSet = new Set();

  for (const r of rows) {
    const dist = r.district || r.branch || 'Unknown';
    const user = r.fieldExecutive || 'Unknown';
    const isLogin = r.activityType === 'LOGIN';
    const isLogout = r.activityType === 'LOGOUT';

    uniqueUsersSet.add(user);

    if (isLogin) totalLogins++;
    else if (isLogout) totalLogouts++;

    if (r.isLegacyBrowser) legacyBrowserEvents++;
    if (r.deviceType === 'Mobile') mobileEvents++;

    // OS & Browser
    const osName = r.os || 'Other';
    osMap.set(osName, (osMap.get(osName) || 0) + 1);
    const brName = r.browser || 'Other';
    browserMap.set(brName, (browserMap.get(brName) || 0) + 1);

    // Hour & DOW
    if (r.hour >= 0 && r.hour < 24) {
      hourlyDistribution[r.hour].total++;
      if (isLogin) {
        hourlyDistribution[r.hour].logins++;
        if (r.hour >= 9 && r.hour < 20) officeHoursLogins++;
      } else if (isLogout) {
        hourlyDistribution[r.hour].logouts++;
      }
    }

    if (r.dayOfWeek >= 0 && r.dayOfWeek < 7) {
      const dowEntry = dowDistribution[r.dayOfWeek];
      dowEntry.total++;
      if (isLogin) dowEntry.logins++;
      else if (isLogout) dowEntry.logouts++;
      if (r.date) dowEntry.uniqueDates.add(r.date);
    }

    if (isLogin && r.isAfterHours) afterHoursLogins++;
    if (isLogin && r.isSunday) sundayLogins++;

    if (r.isAfterHours || r.isSunday) {
      afterHoursEvents.push({
        ...r,
        reason: r.isAfterHours && r.isSunday
          ? 'Sunday + Odd Hours'
          : r.isSunday
            ? 'Sunday Login/Activity'
            : (r.hour < 9 ? 'Early Morning (<09:00)' : 'Late Night (>=20:00)')
      });
    }

    // Daily trend
    if (r.date && dailyMap.has(r.date)) {
      const dEntry = dailyMap.get(r.date);
      dEntry.totalEvents++;
      if (isLogin) dEntry.logins++;
      else if (isLogout) dEntry.logouts++;
      dEntry.districtsSet.add(dist);
      dEntry.usersSet.add(user);
    }

    // District aggregation
    if (!districtMap.has(dist)) {
      districtMap.set(dist, {
        district: dist,
        branchCode: r.branchCode || '-',
        users: new Set(),
        totalEvents: 0,
        loginCount: 0,
        logoutCount: 0,
        loginDaysSet: new Set(),
        anyDaysSet: new Set(),
        dayLoginCounts: {},
        firstLoginSecByDay: new Map(),
        earliestLoginSec: null,
        latestTimeSec: null,
        lastLoginDate: '',
        lastLoginTime: '',
        ipsSet: new Set(),
        sharedIpEvents: 0,
        afterHoursLogins: 0,
        sundayLogins: 0,
        legacyBrowserEvents: 0,
        mobileEvents: 0,
        osCounts: {},
        pairedSessions: 0,
        totalSessionMins: 0
      });
    }

    const dm = districtMap.get(dist);
    if (dm.branchCode === '-' && r.branchCode && r.branchCode !== '-') {
      dm.branchCode = r.branchCode;
    }
    dm.users.add(user);
    dm.totalEvents++;
    if (isLogin) dm.loginCount++;
    else if (isLogout) dm.logoutCount++;

    if (r.date) {
      dm.anyDaysSet.add(r.date);
      if (isLogin) {
        dm.loginDaysSet.add(r.date);
        dm.dayLoginCounts[r.date] = (dm.dayLoginCounts[r.date] || 0) + 1;
        if (!dm.lastLoginDate || r.date > dm.lastLoginDate || (r.date === dm.lastLoginDate && (r.time || '') > (dm.lastLoginTime || ''))) {
          dm.lastLoginDate = r.date;
          dm.lastLoginTime = r.time || '';
        }
      }
    }

    const sec = timeStrToSeconds(r.time);
    if (sec !== null) {
      if (dm.latestTimeSec === null || sec > dm.latestTimeSec) dm.latestTimeSec = sec;
      if (isLogin) {
        if (dm.earliestLoginSec === null || sec < dm.earliestLoginSec) dm.earliestLoginSec = sec;
        if (r.date) {
          const prevDayFirst = dm.firstLoginSecByDay.get(r.date);
          if (prevDayFirst === undefined || sec < prevDayFirst) {
            dm.firstLoginSecByDay.set(r.date, sec);
          }
        }
      }
    }

    if (r.ipAddress && r.ipAddress !== '-') {
      dm.ipsSet.add(r.ipAddress);
      if (sharedIpSet.has(r.ipAddress)) dm.sharedIpEvents++;
    }
    if (isLogin && r.isAfterHours) dm.afterHoursLogins++;
    if (isLogin && r.isSunday) dm.sundayLogins++;
    if (r.isLegacyBrowser) dm.legacyBrowserEvents++;
    if (r.deviceType === 'Mobile') dm.mobileEvents++;
    dm.osCounts[osName] = (dm.osCounts[osName] || 0) + 1;

    // Group events by user for session duration pairing
    if (!userEventsMap.has(user)) userEventsMap.set(user, []);
    userEventsMap.get(user).push(r);
  }

  // 4. Compute paired session durations (LOGIN -> LOGOUT within 18 hours)
  let totalPairedSessions = 0;
  let totalSessionMinsAll = 0;

  for (const evs of userEventsMap.values()) {
    evs.sort((a, b) => (a.timestampMs || 0) - (b.timestampMs || 0));
    let pendingLogin = null;
    for (const ev of evs) {
      if (ev.activityType === 'LOGIN') {
        pendingLogin = ev;
      } else if (ev.activityType === 'LOGOUT' && pendingLogin && ev.timestampMs && pendingLogin.timestampMs) {
        const diffMins = (ev.timestampMs - pendingLogin.timestampMs) / 60000;
        if (diffMins >= 0 && diffMins <= 18 * 60) {
          totalPairedSessions++;
          totalSessionMinsAll += diffMins;
          const dEntry = districtMap.get(ev.district || ev.branch || 'Unknown');
          if (dEntry) {
            dEntry.pairedSessions++;
            dEntry.totalSessionMins += diffMins;
          }
        }
        pendingLogin = null;
      }
    }
  }

  // 5. Finalize District Stats
  const districtStats = Array.from(districtMap.values()).map(dm => {
    const activeDays = dm.loginDaysSet.size;
    const missedDays = Math.max(0, totalPeriodDays - activeDays);
    const compliancePct = Number(((activeDays / totalPeriodDays) * 100).toFixed(1));
    const complianceTier = compliancePct >= 75 ? 'Regular' : (compliancePct >= 45 ? 'Moderate' : 'Irregular');

    const firstSecs = Array.from(dm.firstLoginSecByDay.values());
    const avgFirstLoginSec = firstSecs.length > 0
      ? firstSecs.reduce((s, v) => s + v, 0) / firstSecs.length
      : null;

    const sortedOs = Object.entries(dm.osCounts).sort((a, b) => b[1] - a[1]);
    const primaryOs = sortedOs[0]?.[0] || '-';
    const usersList = Array.from(dm.users).sort();
    const avgSessionMins = dm.pairedSessions > 0 ? Number((dm.totalSessionMins / dm.pairedSessions).toFixed(1)) : null;
    const logoutRatioPct = dm.loginCount > 0 ? Number(((dm.logoutCount / dm.loginCount) * 100).toFixed(1)) : 0;
    const daysSinceLastLogin = dm.lastLoginDate && maxDate ? diffDaysIso(maxDate, dm.lastLoginDate) : null;

    return {
      district: dm.district,
      branchCode: dm.branchCode,
      primaryUser: usersList[0] || '-',
      usersList,
      userCount: usersList.length,
      totalEvents: dm.totalEvents,
      loginCount: dm.loginCount,
      logoutCount: dm.logoutCount,
      logoutRatioPct,
      activeDays,
      missedDays,
      totalPeriodDays,
      compliancePct,
      complianceTier,
      avgLoginsPerActiveDay: activeDays > 0 ? Number((dm.loginCount / activeDays).toFixed(1)) : 0,
      avgFirstLoginTime: secondsToHHMM(avgFirstLoginSec),
      earliestLoginTime: secondsToHHMM(dm.earliestLoginSec),
      latestActivityTime: secondsToHHMM(dm.latestTimeSec),
      lastLoginDate: dm.lastLoginDate,
      lastLoginDisplayDate: formatDisplayDate(dm.lastLoginDate),
      lastLoginTime: dm.lastLoginTime,
      daysSinceLastLogin,
      pairedSessions: dm.pairedSessions,
      avgSessionMins,
      uniqueIpsCount: dm.ipsSet.size,
      sharedIpEvents: dm.sharedIpEvents,
      afterHoursLogins: dm.afterHoursLogins,
      sundayLogins: dm.sundayLogins,
      legacyBrowserEvents: dm.legacyBrowserEvents,
      mobileEvents: dm.mobileEvents,
      primaryOs,
      osCounts: dm.osCounts,
      dayLoginCounts: dm.dayLoginCounts
    };
  });

  // Sort default: compliancePct desc, then loginCount desc
  districtStats.sort((a, b) => b.compliancePct - a.compliancePct || b.loginCount - a.loginCount || a.district.localeCompare(b.district));

  // 6. Finalize Daily Trend, DOW, OS, Browser, Attendance Matrix
  const totalDistrictsCount = districtStats.length;
  const dailyTrend = effectiveDates.map(d => {
    const entry = dailyMap.get(d);
    const activeDist = entry ? entry.districtsSet.size : 0;
    return {
      date: d,
      displayDate: entry?.displayDate || formatDisplayDate(d),
      shortDate: entry?.shortDate || formatShortDate(d),
      dayName: entry?.dayName || '',
      isSunday: Boolean(entry?.isSunday),
      totalEvents: entry?.totalEvents || 0,
      logins: entry?.logins || 0,
      logouts: entry?.logouts || 0,
      activeDistricts: activeDist,
      inactiveDistricts: Math.max(0, totalDistrictsCount - activeDist),
      activeUsers: entry ? entry.usersSet.size : 0
    };
  });

  const dayOfWeekDistribution = dowDistribution.map(d => ({
    dayName: d.dayName,
    isSunday: d.isSunday,
    logins: d.logins,
    logouts: d.logouts,
    total: d.total,
    avgPerDay: d.uniqueDates.size > 0 ? Number((d.total / d.uniqueDates.size).toFixed(1)) : 0
  }));

  const osBreakdown = Array.from(osMap.entries())
    .map(([name, count]) => ({
      name,
      count,
      pct: Number(((count / rows.length) * 100).toFixed(1))
    }))
    .sort((a, b) => b.count - a.count);

  const browserBreakdown = Array.from(browserMap.entries())
    .map(([name, count]) => ({
      name,
      count,
      pct: Number(((count / rows.length) * 100).toFixed(1))
    }))
    .sort((a, b) => b.count - a.count);

  const attendanceMatrix = {
    dates: effectiveDates.map(d => {
      const dtEntry = dailyMap.get(d);
      return {
        date: d,
        displayDate: formatDisplayDate(d),
        shortDate: formatShortDate(d),
        dayNum: d.slice(8, 10),
        monthNum: d.slice(5, 7),
        dayName: dtEntry?.dayName || '',
        isSunday: Boolean(dtEntry?.isSunday)
      };
    }),
    rows: districtStats.map(ds => ({
      branchCode: ds.branchCode,
      district: ds.district,
      primaryUser: ds.primaryUser,
      activeDays: ds.activeDays,
      missedDays: ds.missedDays,
      totalPeriodDays: ds.totalPeriodDays,
      compliancePct: ds.compliancePct,
      complianceTier: ds.complianceTier,
      totalLogins: ds.loginCount,
      cells: ds.dayLoginCounts
    }))
  };

  afterHoursEvents.sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0));

  // 7. Summary & Peak Metrics
  const regularDistricts = districtStats.filter(d => d.complianceTier === 'Regular').length;
  const moderateDistricts = districtStats.filter(d => d.complianceTier === 'Moderate').length;
  const irregularDistricts = districtStats.filter(d => d.complianceTier === 'Irregular').length;

  const avgCompliancePct = totalDistrictsCount > 0
    ? Number((districtStats.reduce((s, d) => s + d.compliancePct, 0) / totalDistrictsCount).toFixed(1))
    : 0;

  const peakHourObj = [...hourlyDistribution].sort((a, b) => b.logins - a.logins)[0] || { label: '-', logins: 0 };
  const officeHoursPct = totalLogins > 0 ? Number(((officeHoursLogins / totalLogins) * 100).toFixed(1)) : 0;
  const logoutRatioPct = totalLogins > 0 ? Number(((totalLogouts / totalLogins) * 100).toFixed(1)) : 0;
  const avgSessionMins = totalPairedSessions > 0 ? Number((totalSessionMinsAll / totalPairedSessions).toFixed(1)) : 0;
  const avgDailyLogins = Number((totalLogins / totalPeriodDays).toFixed(1));

  const summary = {
    totalEvents: rows.length,
    totalLogins,
    totalLogouts,
    logoutRatioPct,
    activeDistricts: totalDistrictsCount,
    activeUsers: uniqueUsersSet.size,
    uniqueIps: globalIpMap.size,
    sharedIpsCount: sharedIps.length,
    startDate: minDate,
    endDate: maxDate,
    displayStartDate: formatDisplayDate(minDate),
    displayEndDate: formatDisplayDate(maxDate),
    totalPeriodDays,
    avgDailyLogins,
    regularDistricts,
    moderateDistricts,
    irregularDistricts,
    avgCompliancePct,
    avgSessionMins,
    pairedSessions: totalPairedSessions,
    afterHoursLogins,
    sundayLogins,
    legacyBrowserEvents,
    mobileEvents,
    peakHourLabel: `${peakHourObj.label} - ${secondsToHHMM((peakHourObj.hour + 1) * 3600)}`,
    peakHourCount: peakHourObj.logins,
    officeHoursPct
  };

  // 8. Automated Executive Briefing Insights for Government Officers
  const top3 = districtStats.slice(0, 3).map(d => `${d.district} (${d.compliancePct}%, ${d.loginCount} logins)`);
  const bottom3 = [...districtStats].reverse().slice(0, 3).map(d => `${d.district} (${d.compliancePct}%, ${d.activeDays}/${d.totalPeriodDays} days)`);

  const insights = [
    {
      id: 'coverage',
      tone: 'info',
      title: 'Statewide Portal Attendance & Activity',
      text: `${totalDistrictsCount} districts / branches recorded ${totalLogins.toLocaleString()} logins and ${totalLogouts.toLocaleString()} logouts across ${totalPeriodDays} calendar days (${formatDisplayDate(minDate)} to ${formatDisplayDate(maxDate)}), averaging ${avgDailyLogins} logins/day.`
    },
    {
      id: 'compliance',
      tone: irregularDistricts > 0 ? 'warning' : 'success',
      title: 'District Compliance Distribution',
      text: `${regularDistricts} districts achieved Regular attendance (>=75% days), ${moderateDistricts} are Moderate (45–74%), and ${irregularDistricts} are Irregular (<45%). Top: ${top3.join(', ')}. Needs follow-up: ${bottom3.join(', ')}.`
    },
    {
      id: 'timing',
      tone: 'neutral',
      title: 'Operational Timing & Office Discipline',
      text: `${officeHoursPct}% of logins occurred during office hours (09:00–20:00), peaking between ${summary.peakHourLabel} (${peakHourObj.logins} logins). ${afterHoursLogins} logins occurred after-hours (<09:00 or >=20:00) and ${sundayLogins} on Sundays.`
    },
    {
      id: 'sessions',
      tone: 'info',
      title: 'Session & Logout Behavior',
      text: `Explicit logout rate is ${logoutRatioPct}% (${totalLogouts.toLocaleString()} logouts vs ${totalLogins.toLocaleString()} logins), with an average paired session duration of ${avgSessionMins} minutes across ${totalPairedSessions.toLocaleString()} closed sessions.`
    },
    {
      id: 'security',
      tone: sharedIps.length > 0 || legacyBrowserEvents > 0 ? 'alert' : 'success',
      title: 'IT & Vigilance Audit Signals',
      text: `${sharedIps.length} IP addresses were shared across multiple districts${sharedIps[0] ? ` (top shared IP ${sharedIps[0].ipAddress} spanned ${sharedIps[0].districtCount} districts)` : ''}. Device mix: ${osBreakdown.slice(0, 3).map(o => `${o.name} ${o.pct}%`).join(', ')}. ${legacyBrowserEvents > 0 ? `${legacyBrowserEvents} events used legacy Chrome (<v120) requiring workstation updates.` : 'No legacy browser risks detected.'}`
    }
  ];

  return {
    isEmpty: false,
    summary,
    districtStats,
    dailyTrend,
    hourlyDistribution,
    dayOfWeekDistribution,
    attendanceMatrix,
    sharedIps,
    afterHoursEvents,
    osBreakdown,
    browserBreakdown,
    insights
  };
};

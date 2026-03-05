// ambient-sensors.js — Gathers ambient context from the local environment

/**
 * Maps the current hour to a named day period.
 * @param {number} hour - Hour of the day (0-23)
 * @returns {'night'|'morning'|'afternoon'|'evening'}
 */
function getDayPeriod(hour) {
  if (hour >= 0 && hour <= 5) return 'night';
  if (hour >= 6 && hour <= 11) return 'morning';
  if (hour >= 12 && hour <= 17) return 'afternoon';
  return 'evening';
}

/**
 * Collects ambient data about the current runtime environment.
 * No external API calls — only local system info.
 *
 * @returns {Promise<{
 *   time: string,
 *   hour: number,
 *   dayPeriod: string,
 *   dayOfWeek: string,
 *   uptimeHours: number,
 *   memoryUsageMB: number,
 * }>}
 */
export async function getAmbientData() {
  const now = new Date();
  const hour = now.getHours();

  return {
    time: now.toISOString(),
    hour,
    dayPeriod: getDayPeriod(hour),
    dayOfWeek: now.toLocaleDateString('it-IT', { weekday: 'long' }),
    uptimeHours: Math.round((process.uptime() / 3600) * 100) / 100,
    memoryUsageMB: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
  };
}

// time-window.mjs — la franja horaria en la que la cola trabaja aunque la pausa global esté puesta.
// Presente pero DESACTIVADA y OCULTA por defecto (config.timeWindow.active / visible).

/**
 * Convierte una hora (`HH` o `HH:MM`) en minutos desde medianoche.
 * @param {unknown} value
 * @returns {number | null} Los minutos, o `null` si la hora no vale.
 */
export function toMinutes(value) {
  const match = /^(\d{1,2})(?::(\d{2}))?$/.exec(String(value ?? '').trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2] ?? 0);
  return hours <= 23 && minutes <= 59 ? hours * 60 + minutes : null;
}

/**
 * El minuto del día (en la zona indicada) de una fecha.
 * @param {Date} date
 * @param {string} zone
 * @returns {number}
 */
export function minuteInZone(date, zone) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(date);
  const value = (type) => Number(parts.find((part) => part.type === type).value);
  return value('hour') * 60 + value('minute');
}

/**
 * Si una fecha cae dentro de la franja horaria.
 * @param {any} timeWindow - La franja (`active`, `from`, `to`, `zone`).
 * @param {Date} date
 * @returns {boolean}
 */
export function withinTimeWindow(timeWindow, date = new Date()) {
  if (!timeWindow?.active) return false;
  const from = toMinutes(timeWindow.from);
  const to = toMinutes(timeWindow.to);
  if (from === null || to === null) return false;
  if (from === to) return true;
  const minute = minuteInZone(date, timeWindow.zone ?? 'UTC');
  return from < to ? minute >= from && minute < to : minute >= from || minute < to;
}

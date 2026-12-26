/**
 * Formats a Date into YYYY-MM-DD using the device's LOCAL timezone.
 * Never use toISOString().slice(0, 10), which shifts dates in UTC+ timezones.
 *
 * @param {Date} [date]
 * @returns {string}
 */
export function getLocalDateString(date = new Date()) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new Error('Invalid Date passed to getLocalDateString');
  }
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Formats a Date into a readable local timestamp (YYYY-MM-DD HH:mm:ss).
 *
 * @param {Date} [date]
 * @returns {string}
 */
export function getLocalTimestamp(date = new Date()) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new Error('Invalid Date passed to getLocalTimestamp');
  }
  const datePart = getLocalDateString(date);
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const seconds = String(date.getSeconds()).padStart(2, '0');
  return `${datePart} ${hours}:${minutes}:${seconds}`;
}

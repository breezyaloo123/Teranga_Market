export const FRANCE_TIME_ZONE = 'Europe/Paris';

/**
 * Normalise une date ISO sans fuseau (ex. émise par Spark en UTC) avant parsing.
 */
export function parseServerTimestamp(value) {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;

  const raw = String(value).trim();
  const normalized = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(raw)
    ? `${raw}Z`
    : raw;

  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function formatFranceTime(value, options = {}) {
  const parsed = parseServerTimestamp(value);
  if (!parsed) return '—';
  return parsed.toLocaleTimeString('fr-FR', {
    timeZone: FRANCE_TIME_ZONE,
    ...options,
  });
}

export function formatFranceDate(value) {
  if (!value) return '—';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-');
    return `${day}/${month}/${year}`;
  }
  const parsed = parseServerTimestamp(value);
  return parsed
    ? parsed.toLocaleDateString('fr-FR', { timeZone: FRANCE_TIME_ZONE })
    : String(value);
}

const franceMinutePartsFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: FRANCE_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

export function getFranceMinuteBucket(value) {
  const parsed = parseServerTimestamp(value);
  if (!parsed) {
    const rawDate = String(value || '').slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
      const [y, m, d] = rawDate.split('-');
      return { sortKey: `${rawDate} 00:00`, label: `${d}/${m} 00:00` };
    }
    return { sortKey: '0000-00-00 00:00', label: '—' };
  }
  const parts = Object.fromEntries(
    franceMinutePartsFormatter.formatToParts(parsed).map((p) => [p.type, p.value])
  );
  const hour = parts.hour === '24' ? '00' : parts.hour;
  const minute = parts.minute || '00';
  return {
    sortKey: `${parts.year}-${parts.month}-${parts.day} ${hour}:${minute}`,
    label: `${parts.day}/${parts.month} ${hour}:${minute}`,
  };
}

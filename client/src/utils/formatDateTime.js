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

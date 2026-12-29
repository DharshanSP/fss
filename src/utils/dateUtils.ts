import type { NormalizedDate } from '../types/filing.ts';

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DMY_SLASH_RE = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const FY_RE = /^(\d{4})-(\d{2})$/;

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const MONTH_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1800 || year > 2200 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

function toIsoDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function normalizeDate(raw: unknown): NormalizedDate {
  if (raw === null || raw === undefined) {
    return {
      original: null,
      iso: null,
      format: 'UNKNOWN',
      isValid: false,
      error: 'Missing filing date.',
    };
  }

  if (typeof raw !== 'string') {
    return {
      original: String(raw),
      iso: null,
      format: 'UNKNOWN',
      isValid: false,
      error: `Expected a date string, received ${typeof raw}.`,
    };
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      original: raw,
      iso: null,
      format: 'UNKNOWN',
      isValid: false,
      error: 'Empty date string.',
    };
  }

  const isoMatch = ISO_DATE_RE.exec(trimmed);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (!isValidCalendarDate(year, month, day)) {
      return {
        original: raw,
        iso: null,
        format: 'ISO',
        isValid: false,
        error: `Invalid calendar date "${raw}".`,
      };
    }
    return {
      original: raw,
      iso: toIsoDate(year, month, day),
      format: 'ISO',
      isValid: true,
    };
  }

  const dmyMatch = DMY_SLASH_RE.exec(trimmed);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    if (!isValidCalendarDate(year, month, day)) {
      return {
        original: raw,
        iso: null,
        format: 'DMY_SLASH',
        isValid: false,
        error: `Invalid DD/MM/YYYY calendar date "${raw}".`,
      };
    }
    return {
      original: raw,
      iso: toIsoDate(year, month, day),
      format: 'DMY_SLASH',
      isValid: true,
    };
  }

  return {
    original: raw,
    iso: null,
    format: 'UNKNOWN',
    isValid: false,
    error: `Unsupported date format "${raw}". Expected YYYY-MM-DD or DD/MM/YYYY.`,
  };
}

export function formatDisplayDate(iso: string | null, style: 'short' | 'long' = 'short'): string {
  if (!iso) return 'Unknown date';
  const match = ISO_DATE_RE.exec(iso);
  if (!match) return iso;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (monthIdx < 0 || monthIdx > 11) return iso;
  const monthName = style === 'long' ? MONTH_LONG[monthIdx] : MONTH_SHORT[monthIdx];
  return `${day} ${monthName} ${year}`;
}

export function formatMonthYear(iso: string | null): string {
  if (!iso) return 'Unknown';
  const match = ISO_DATE_RE.exec(iso);
  if (!match) return iso;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  if (monthIdx < 0 || monthIdx > 11) return iso;
  return `${MONTH_LONG[monthIdx]} ${year}`;
}

export function diffDays(fromIso: string, toIso: string): number | null {
  const fromMatch = ISO_DATE_RE.exec(fromIso);
  const toMatch = ISO_DATE_RE.exec(toIso);
  if (!fromMatch || !toMatch) return null;
  const fromMs = Date.UTC(Number(fromMatch[1]), Number(fromMatch[2]) - 1, Number(fromMatch[3]));
  const toMs = Date.UTC(Number(toMatch[1]), Number(toMatch[2]) - 1, Number(toMatch[3]));
  return Math.round((toMs - fromMs) / 86_400_000);
}

export function parseFinancialYearStart(fy: string | null): number | null {
  if (!fy) return null;
  const match = FY_RE.exec(fy.trim());
  if (!match) return null;
  const startYear = Number(match[1]);
  const endShort = Number(match[2]);
  if (endShort !== (startYear + 1) % 100) {
    return null;
  }
  return startYear;
}

export function formatFinancialYear(startYear: number): string {
  const endShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endShort}`;
}

export function getFinancialYearFromIsoDate(iso: string): string | null {
  const match = ISO_DATE_RE.exec(iso);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  // Indian financial year runs 1 April to 31 March.
  const startYear = month >= 4 ? year : year - 1;
  return formatFinancialYear(startYear);
}

export function buildFinancialYearRange(startYear: number, endYear: number): string[] {
  if (endYear < startYear) return [];
  const years: string[] = [];
  for (let y = startYear; y <= endYear; y += 1) {
    years.push(formatFinancialYear(y));
  }
  return years;
}

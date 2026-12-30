import type { KnownAmountUnit, NormalizedAmount } from '../types/filing.ts';

export const UNIT_TO_INR: Record<KnownAmountUnit, number> = {
  rupees: 1,
  lakhs: 100_000,
  crores: 10_000_000,
};

export function parseUnit(rawUnit: unknown): KnownAmountUnit | null {
  if (typeof rawUnit !== 'string') return null;
  const normalized = rawUnit.trim().toLowerCase();
  if (normalized === 'rupees' || normalized === 'rupee' || normalized === 'inr') {
    return 'rupees';
  }
  if (normalized === 'lakhs' || normalized === 'lakh') {
    return 'lakhs';
  }
  if (normalized === 'crores' || normalized === 'crore') {
    return 'crores';
  }
  return null;
}

export function normalizeAmountToInr(rawValue: unknown, rawUnit: unknown): NormalizedAmount {
  const originalUnitStr =
    rawUnit === null || rawUnit === undefined ? null : String(rawUnit);

  if (rawValue === null || rawValue === undefined) {
    return {
      originalValue: null,
      originalUnit: originalUnitStr,
      normalizedUnit: parseUnit(rawUnit),
      inr: null,
      isValid: false,
      error: 'Missing financial value.',
    };
  }

  if (typeof rawValue !== 'number' || !Number.isFinite(rawValue)) {
    return {
      originalValue: null,
      originalUnit: originalUnitStr,
      normalizedUnit: parseUnit(rawUnit),
      inr: null,
      isValid: false,
      error: `Invalid numeric financial value: ${String(rawValue)}.`,
    };
  }

  const parsedUnit = parseUnit(rawUnit);
  if (!parsedUnit) {
    return {
      originalValue: rawValue,
      originalUnit: originalUnitStr,
      normalizedUnit: null,
      inr: null,
      isValid: false,
      error: originalUnitStr
        ? `Unknown financial unit "${originalUnitStr}".`
        : 'Missing financial unit.',
    };
  }

  const multiplier = UNIT_TO_INR[parsedUnit];
  // Round to 2 decimal places in INR (paise) to avoid floating-point artifacts
  // such as 402.9 * 100000 === 40289999.99999999
  const inr = Math.round(rawValue * multiplier * 100) / 100;

  return {
    originalValue: rawValue,
    originalUnit: originalUnitStr,
    normalizedUnit: parsedUnit,
    inr,
    isValid: true,
  };
}

const indianIntegerFormatter = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 0,
});

const indianDecimalFormatter = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatIndianNumber(value: number, maxFractionDigits = 0): string {
  if (!Number.isFinite(value)) return '—';
  if (maxFractionDigits === 0) {
    return indianIntegerFormatter.format(value);
  }
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxFractionDigits,
  }).format(value);
}

function formatScaledUnit(absScaled: number, unitLabel: string): string {
  // Exact integer lakh/crore values (e.g. 45 lakh, 1 lakh) omit ".00"
  if (Math.abs(absScaled - Math.round(absScaled)) < 1e-6) {
    return `₹${indianIntegerFormatter.format(Math.round(absScaled))} ${unitLabel}`;
  }
  return `₹${indianDecimalFormatter.format(absScaled)} ${unitLabel}`;
}

/**
 * Formats an INR value in readable Indian financial notation:
 * - >= 1 crore  -> ₹1.12 crore / ₹1.20 crore / ₹11.25 crore
 * - >= 1 lakh   -> ₹18.40 lakh / ₹45 lakh / ₹1 lakh
 * - < 1 lakh    -> ₹77,000
 * Negative values use standard financial prefixing: -₹3.10 lakh
 */
export function formatInrCompact(inr: number | null): string {
  if (inr === null || !Number.isFinite(inr)) return 'Not available';
  const sign = inr < 0 ? '-' : '';
  const abs = Math.abs(inr);

  if (abs >= 10_000_000) {
    return `${sign}${formatScaledUnit(abs / 10_000_000, 'crore')}`;
  }
  if (abs >= 100_000) {
    return `${sign}${formatScaledUnit(abs / 100_000, 'lakh')}`;
  }
  const hasPaise = Math.abs(abs - Math.round(abs)) > 1e-4;
  return `${sign}₹${
    hasPaise ? indianDecimalFormatter.format(abs) : indianIntegerFormatter.format(abs)
  }`;
}

export function formatSignedInrCompact(inr: number | null): string {
  if (inr === null || !Number.isFinite(inr)) return 'Not available';
  if (inr > 0) return `+${formatInrCompact(inr)}`;
  return formatInrCompact(inr);
}

export function formatInrExact(inr: number | null): string {
  if (inr === null || !Number.isFinite(inr)) return 'Not available';
  const sign = inr < 0 ? '-' : '';
  const abs = Math.abs(inr);
  const hasPaise = Math.abs(abs - Math.round(abs)) > 1e-4;
  return `${sign}₹${
    hasPaise ? indianDecimalFormatter.format(abs) : indianIntegerFormatter.format(abs)
  }`;
}

export function formatInrInLakhs(inr: number | null, includeUnit = true): string {
  if (inr === null || !Number.isFinite(inr)) return 'Not available';
  const sign = inr < 0 ? '-' : '';
  const lakhs = Math.abs(inr) / 100_000;
  const formatted = indianDecimalFormatter.format(lakhs);
  return includeUnit ? `${sign}₹${formatted} lakh` : `${sign}₹${formatted}L`;
}

export function formatPercentage(pct: number | null, options?: { signed?: boolean; decimals?: number }): string {
  if (pct === null || !Number.isFinite(pct)) return 'Not available';
  const decimals = options?.decimals ?? 2;
  const signed = options?.signed ?? false;
  const prefix = signed && pct > 0 ? '+' : pct < 0 ? '-' : '';
  const abs = Math.abs(pct);
  const formatted =
    abs >= 1000
      ? new Intl.NumberFormat('en-IN', {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        }).format(abs)
      : abs.toFixed(decimals);
  return `${prefix}${formatted}%`;
}

/**
 * Short percentage for prose and headline figures:
 * 12521.77 -> "12,522%" (optionally "+12,522%"), -98.6034 -> "-98.6%".
 */
export function formatPercentageShort(
  pct: number | null,
  options?: { signed?: boolean },
): string {
  if (pct === null || !Number.isFinite(pct)) return 'Not available';
  const sign = pct < 0 ? '-' : options?.signed && pct > 0 ? '+' : '';
  const abs = Math.abs(pct);
  const rounded =
    abs >= 100 ? Math.round(abs) : abs >= 10 ? Number(abs.toFixed(1)) : Number(abs.toFixed(2));
  return `${sign}${indianIntegerFormatter.format(rounded)}%`;
}

export function formatOriginalAmount(amount: NormalizedAmount | null): string {
  if (!amount || amount.originalValue === null) return 'Not available';
  const valStr = formatIndianNumber(amount.originalValue, 2);
  return amount.originalUnit ? `${valStr} ${amount.originalUnit}` : valStr;
}

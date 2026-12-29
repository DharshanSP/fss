import type {
  ConflictingIdGroup,
  DuplicateGroup,
  FilingFormType,
  NormalizedAmount,
  NormalizedFiling,
  RawDatasetShape,
  RawFilingBase,
  RevisionGroup,
} from '../types/filing.ts';
import { normalizeDate, parseFinancialYearStart } from './dateUtils.ts';
import { normalizeAmountToInr } from './formatters.ts';

const KNOWN_FORMS: ReadonlySet<FilingFormType> = new Set<FilingFormType>([
  'Incorporation',
  'Accounts',
  'Annual return',
  'Share allotment',
  'Loan registered',
  'Loan repaid',
  'Director left',
  'Director joined',
]);

export interface ValidationOutcome {
  ok: boolean;
  status: 'ok' | 'missing' | 'invalid_json' | 'invalid_schema' | 'empty_filings';
  companyName: string | null;
  companyNote: string | null;
  rawFilings: RawFilingBase[];
  errors: string[];
  warnings: string[];
}

export function parseJsonSafely(text: string): { ok: true; data: unknown } | { ok: false; error: string } {
  if (!text || !text.trim()) {
    return { ok: false, error: 'The filings JSON file is empty.' };
  }
  try {
    return { ok: true, data: JSON.parse(text) as unknown };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Syntax error while parsing JSON.';
    return { ok: false, error: `Invalid JSON: ${message}` };
  }
}

export function validateRawDataset(input: unknown): ValidationOutcome {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (input === null || input === undefined) {
    return {
      ok: false,
      status: 'missing',
      companyName: null,
      companyNote: null,
      rawFilings: [],
      errors: ['No filings dataset was provided.'],
      warnings,
    };
  }

  if (typeof input !== 'object' || Array.isArray(input)) {
    return {
      ok: false,
      status: 'invalid_schema',
      companyName: null,
      companyNote: null,
      rawFilings: [],
      errors: ['Expected the root JSON value to be an object containing "company" and "filings".'],
      warnings,
    };
  }

  const shape = input as RawDatasetShape;

  const companyName =
    typeof shape.company === 'string' && shape.company.trim()
      ? shape.company.trim()
      : null;
  if (!companyName) {
    errors.push('Missing or invalid "company" name in dataset.');
  }

  const companyNote =
    typeof shape.note === 'string' && shape.note.trim() ? shape.note.trim() : null;

  if (!Array.isArray(shape.filings)) {
    errors.push('Missing or invalid "filings" array in dataset.');
    return {
      ok: false,
      status: 'invalid_schema',
      companyName,
      companyNote,
      rawFilings: [],
      errors,
      warnings,
    };
  }

  if (errors.length > 0) {
    return {
      ok: false,
      status: 'invalid_schema',
      companyName,
      companyNote,
      rawFilings: [],
      errors,
      warnings,
    };
  }

  const rawFilings: RawFilingBase[] = [];
  shape.filings.forEach((entry, idx) => {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
      warnings.push(`Skipped malformed filing entry at index ${idx} (expected an object).`);
      return;
    }
    rawFilings.push(entry as RawFilingBase);
  });

  if (rawFilings.length === 0) {
    return {
      ok: true,
      status: 'empty_filings',
      companyName,
      companyNote,
      rawFilings: [],
      errors: [],
      warnings,
    };
  }

  return {
    ok: true,
    status: 'ok',
    companyName,
    companyNote,
    rawFilings,
    errors: [],
    warnings,
  };
}

function asTrimmedString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function asFiniteNumber(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return value;
}

function asStringArray(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const items = value
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.trim());
  return items;
}

function buildDeterministicFingerprint(filing: Omit<NormalizedFiling, 'fingerprint'>): string {
  // Deterministic content fingerprint using normalized fields ONLY (never raw date format string).
  const canonicalPayload = {
    id: filing.id,
    form: filing.form,
    filedIso: filing.filed.iso ?? filing.filed.original ?? null,
    financialYear: filing.financialYear,
    note: filing.note ? filing.note.toLowerCase() : null,
    revenueInr: filing.revenue?.inr ?? filing.revenue?.originalValue ?? null,
    profitInr: filing.profit?.inr ?? filing.profit?.originalValue ?? null,
    capitalInr: filing.capital?.inr ?? filing.capital?.originalValue ?? null,
    raisedInr: filing.raised?.inr ?? filing.raised?.originalValue ?? null,
    loanAmountInr: filing.loanAmount?.inr ?? filing.loanAmount?.originalValue ?? null,
    shares: filing.shares,
    shareholders: filing.shareholders,
    lender: filing.lender ? filing.lender.toLowerCase() : null,
    directorName: filing.directorName ? filing.directorName.toLowerCase() : null,
    directors: filing.directors ? [...filing.directors].map((d) => d.toLowerCase()).sort() : null,
  };
  return JSON.stringify(canonicalPayload);
}

export function normalizeFiling(raw: RawFilingBase, sourceIndex: number): NormalizedFiling {
  const warnings: string[] = [];

  const id = asTrimmedString(raw.id) ?? `UNKNOWN-${sourceIndex}`;
  if (!asTrimmedString(raw.id)) {
    warnings.push(`Missing filing ID at source index ${sourceIndex}.`);
  }

  const form = asTrimmedString(raw.form) ?? 'Unknown';
  const knownForm = KNOWN_FORMS.has(form as FilingFormType) ? (form as FilingFormType) : null;
  if (!knownForm) {
    warnings.push(`Unrecognized form type "${form}".`);
  }

  const filed = normalizeDate(raw.filed);
  if (!filed.isValid && filed.error) {
    warnings.push(filed.error);
  }

  const financialYearRaw = raw.financial_year;
  const financialYear = asTrimmedString(financialYearRaw);
  const financialYearValid =
    financialYear === null ? true : parseFinancialYearStart(financialYear) !== null;
  if (financialYear !== null && !financialYearValid) {
    warnings.push(`Invalid financial_year format "${financialYear}".`);
  }

  const note = asTrimmedString(raw.note);
  const isExplicitlyRevised = note !== null && /\brevised\b/i.test(note);

  let unitRaw: string | null = null;
  let revenue: NormalizedAmount | null = null;
  let profit: NormalizedAmount | null = null;
  let directors: string[] | null = null;
  let capital: NormalizedAmount | null = null;
  let shareholders: number | null = null;
  let shares: number | null = null;
  let raised: NormalizedAmount | null = null;
  let lender: string | null = null;
  let loanAmount: NormalizedAmount | null = null;
  let directorName: string | null = null;

  if (knownForm === 'Accounts') {
    unitRaw = raw.unit === null || raw.unit === undefined ? null : String(raw.unit);
    revenue = normalizeAmountToInr(raw.revenue, raw.unit);
    profit = normalizeAmountToInr(raw.profit, raw.unit);
    if (!revenue.isValid && revenue.error) {
      warnings.push(`Revenue error: ${revenue.error}`);
    }
    if (!profit.isValid && profit.error) {
      warnings.push(`Profit error: ${profit.error}`);
    }
    if (financialYear === null) {
      warnings.push('Accounts filing is missing financial_year.');
    }
  } else if (knownForm === 'Incorporation') {
    directors = asStringArray(raw.directors);
    capital = normalizeAmountToInr(raw.capital_inr, 'rupees');
    if (!capital.isValid && capital.error) {
      warnings.push(`Capital error: ${capital.error}`);
    }
  } else if (knownForm === 'Annual return') {
    shareholders = asFiniteNumber(raw.shareholders);
    if (shareholders === null) {
      warnings.push('Annual return filing is missing a valid shareholders count.');
    }
  } else if (knownForm === 'Share allotment') {
    shares = asFiniteNumber(raw.shares);
    raised = normalizeAmountToInr(raw.raised_inr, 'rupees');
    if (!raised.isValid && raised.error) {
      warnings.push(`Amount raised error: ${raised.error}`);
    }
  } else if (knownForm === 'Loan registered' || knownForm === 'Loan repaid') {
    lender = asTrimmedString(raw.lender);
    loanAmount = normalizeAmountToInr(raw.amount_inr, 'rupees');
    if (!loanAmount.isValid && loanAmount.error) {
      warnings.push(`Loan amount error: ${loanAmount.error}`);
    }
  } else if (knownForm === 'Director left' || knownForm === 'Director joined') {
    directorName = asTrimmedString(raw.name);
    if (!directorName) {
      warnings.push(`${knownForm} filing is missing director name.`);
    }
  }

  const partial: Omit<NormalizedFiling, 'fingerprint'> = {
    sourceIndex,
    id,
    form,
    knownForm,
    filed,
    financialYear,
    financialYearValid,
    note,
    isExplicitlyRevised,
    unitRaw,
    revenue,
    profit,
    directors,
    capital,
    shareholders,
    shares,
    raised,
    lender,
    loanAmount,
    directorName,
    rawRecord: raw,
    duplicateGroupId: null,
    duplicateOfSourceIndex: null,
    isDuplicateCopy: false,
    hasConflictingIdGroup: false,
    revisionStatus: knownForm === 'Accounts' ? 'single' : null,
    isExcludedFromFinancials: false,
    exclusionReason: null,
    warnings,
  };

  return {
    ...partial,
    fingerprint: buildDeterministicFingerprint(partial),
  };
}

export function detectDuplicatesAndConflicts(filings: NormalizedFiling[]): {
  duplicateGroups: DuplicateGroup[];
  conflictingIdGroups: ConflictingIdGroup[];
} {
  const byFingerprint = new Map<string, NormalizedFiling[]>();
  const byId = new Map<string, NormalizedFiling[]>();

  for (const filing of filings) {
    const fpList = byFingerprint.get(filing.fingerprint);
    if (fpList) {
      fpList.push(filing);
    } else {
      byFingerprint.set(filing.fingerprint, [filing]);
    }

    if (!filing.id.startsWith('UNKNOWN-')) {
      const idList = byId.get(filing.id);
      if (idList) {
        idList.push(filing);
      } else {
        byId.set(filing.id, [filing]);
      }
    }
  }

  const duplicateGroups: DuplicateGroup[] = [];
  for (const group of byFingerprint.values()) {
    if (group.length < 2) continue;

    // Prefer ISO-formatted valid date as canonical record; tie-break by lowest sourceIndex.
    const sorted = [...group].sort((a, b) => {
      const aScore = a.filed.format === 'ISO' && a.filed.isValid ? 0 : 1;
      const bScore = b.filed.format === 'ISO' && b.filed.isValid ? 0 : 1;
      if (aScore !== bScore) return aScore - bScore;
      return a.sourceIndex - b.sourceIndex;
    });

    const canonical = sorted[0];
    const duplicates = sorted.slice(1);
    const groupId = `DUP-GRP-${canonical.id}-${canonical.sourceIndex}`;

    canonical.duplicateGroupId = groupId;
    for (const dup of duplicates) {
      dup.duplicateGroupId = groupId;
      dup.duplicateOfSourceIndex = canonical.sourceIndex;
      dup.isDuplicateCopy = true;
      dup.isExcludedFromFinancials = true;
      dup.exclusionReason = `Exact duplicate of ${canonical.id} (source index ${canonical.sourceIndex}) after normalizing dates and units.`;
    }

    const distinctFormats = Array.from(new Set(group.map((g) => g.filed.format)));
    const dateNote =
      distinctFormats.length > 1
        ? ` The records used different date formats (${group.map((g) => g.filed.original ?? 'missing').join(' vs ')}), which normalized to ${canonical.filed.iso ?? 'the same date'}.`
        : '';

    duplicateGroups.push({
      groupId,
      filingId: canonical.id,
      form: canonical.form,
      financialYear: canonical.financialYear,
      fingerprint: canonical.fingerprint,
      canonicalSourceIndex: canonical.sourceIndex,
      duplicateSourceIndices: duplicates.map((d) => d.sourceIndex),
      allSourceIndices: group.map((g) => g.sourceIndex),
      originalDates: group.map((g) => g.filed.original),
      dateFormats: distinctFormats,
      resolutionExplanation: `Retained source record #${canonical.sourceIndex + 1} (${canonical.filed.original ?? 'unknown date'}) as canonical and excluded ${duplicates.length} identical duplicate(s) from financial totals.${dateNote} All source records are preserved for auditability.`,
    });
  }

  const conflictingIdGroups: ConflictingIdGroup[] = [];
  for (const [filingId, group] of byId.entries()) {
    const distinctFingerprints = Array.from(new Set(group.map((g) => g.fingerprint)));
    if (distinctFingerprints.length < 2) continue;

    for (const item of group) {
      item.hasConflictingIdGroup = true;
    }

    conflictingIdGroups.push({
      filingId,
      sourceIndices: group.map((g) => g.sourceIndex),
      forms: group.map((g) => g.form),
      financialYears: group.map((g) => g.financialYear),
      fingerprints: distinctFingerprints,
      description: `Filing ID ${filingId} appears ${group.length} times with conflicting normalized content (${distinctFingerprints.length} distinct payloads).`,
    });
  }

  return { duplicateGroups, conflictingIdGroups };
}

function compareByFiledIsoThenIndex(a: NormalizedFiling, b: NormalizedFiling): number {
  const aIso = a.filed.iso ?? '';
  const bIso = b.filed.iso ?? '';
  if (aIso !== bIso) {
    return aIso.localeCompare(bIso);
  }
  return a.sourceIndex - b.sourceIndex;
}

export function resolveRevisedAccounts(filings: NormalizedFiling[]): RevisionGroup[] {
  const accountsByFy = new Map<string, NormalizedFiling[]>();

  for (const filing of filings) {
    if (filing.knownForm !== 'Accounts' || filing.isDuplicateCopy) continue;
    if (!filing.financialYear || !filing.financialYearValid) continue;

    const list = accountsByFy.get(filing.financialYear);
    if (list) {
      list.push(filing);
    } else {
      accountsByFy.set(filing.financialYear, [filing]);
    }
  }

  const revisionGroups: RevisionGroup[] = [];
  const sortedYears = Array.from(accountsByFy.keys()).sort((a, b) => {
    const aStart = parseFinancialYearStart(a) ?? 0;
    const bStart = parseFinancialYearStart(b) ?? 0;
    return aStart - bStart;
  });

  for (const fy of sortedYears) {
    const group = accountsByFy.get(fy)!;
    if (group.length === 1) {
      group[0].revisionStatus = 'primary';
      continue;
    }

    const explicitlyRevised = group.filter((f) => f.isExplicitlyRevised);
    const hasExplicitRevised = explicitlyRevised.length > 0;

    const candidates = hasExplicitRevised ? explicitlyRevised : group;
    const sortedCandidates = [...candidates].sort(compareByFiledIsoThenIndex);
    const selected = sortedCandidates[sortedCandidates.length - 1];

    const superseded = [...group]
      .filter((f) => f.sourceIndex !== selected.sourceIndex)
      .sort(compareByFiledIsoThenIndex);

    selected.revisionStatus = hasExplicitRevised ? 'revised' : 'primary';

    for (const oldFiling of superseded) {
      oldFiling.revisionStatus = 'superseded';
      oldFiling.isExcludedFromFinancials = true;
      oldFiling.exclusionReason = hasExplicitRevised
        ? `Superseded by revised Accounts filing ${selected.id} (filed ${selected.filed.iso ?? 'unknown date'}).`
        : `Superseded by later Accounts filing ${selected.id} (filed ${selected.filed.iso ?? 'unknown date'}).`;
    }

    const original = superseded[0] ?? null;
    const comparison = original
      ? {
          originalFilingId: original.id,
          originalFiledIso: original.filed.iso,
          originalRevenueInr: original.revenue?.inr ?? null,
          originalProfitInr: original.profit?.inr ?? null,
          revisedFilingId: selected.id,
          revisedFiledIso: selected.filed.iso,
          revisedRevenueInr: selected.revenue?.inr ?? null,
          revisedProfitInr: selected.profit?.inr ?? null,
          revenueDeltaInr:
            original.revenue?.inr !== null &&
            original.revenue?.inr !== undefined &&
            selected.revenue?.inr !== null &&
            selected.revenue?.inr !== undefined
              ? selected.revenue.inr - original.revenue.inr
              : null,
          profitDeltaInr:
            original.profit?.inr !== null &&
            original.profit?.inr !== undefined &&
            selected.profit?.inr !== null &&
            selected.profit?.inr !== undefined
              ? selected.profit.inr - original.profit.inr
              : null,
        }
      : null;

    const selectionReason = hasExplicitRevised
      ? `Selected ${selected.id} (filed ${selected.filed.iso ?? 'unknown'}) because it is explicitly marked "Revised"${explicitlyRevised.length > 1 ? ' and is the latest revised filing' : ''}. Earlier filing(s) retained for comparison and not added to totals.`
      : `Multiple Accounts filings exist for FY ${fy} without an explicit "Revised" note. Selected latest filing ${selected.id} (filed ${selected.filed.iso ?? 'unknown'}) pending manual verification.`;

    revisionGroups.push({
      financialYear: fy,
      selectedFilingId: selected.id,
      selectedSourceIndex: selected.sourceIndex,
      selectionMethod: hasExplicitRevised ? 'explicit_revised_note' : 'latest_date_fallback',
      supersededFilingIds: superseded.map((s) => s.id),
      supersededSourceIndices: superseded.map((s) => s.sourceIndex),
      selectionReason,
      comparison,
    });
  }

  return revisionGroups;
}

import type {
  AnomalySeverity,
  Company,
  CompanyEvent,
  DataQualityIssue,
  EventDetailItem,
  FinancialSummary,
  FinancialYearData,
  LoanRecordPair,
  NormalizedFiling,
  ProcessedDataset,
  ShareholderSnapshot,
} from '../types/filing.ts';
import { detectAnomalies } from './anomalyDetection.ts';
import {
  buildFinancialYearRange,
  diffDays,
  formatDisplayDate,
  getFinancialYearFromIsoDate,
  parseFinancialYearStart,
} from './dateUtils.ts';
import {
  formatIndianNumber,
  formatInrCompact,
  formatInrExact,
  formatOriginalAmount,
  formatPercentage,
} from './formatters.ts';
import {
  detectDuplicatesAndConflicts,
  normalizeFiling,
  resolveRevisedAccounts,
  validateRawDataset,
} from './normalize.ts';

function deriveCompanyClassification(name: string): string | null {
  if (/\bprivate\s+limited\b/i.test(name)) return 'Private Limited Company';
  if (/\bllp\b/i.test(name)) return 'Limited Liability Partnership';
  if (/\bpublic\s+limited\b/i.test(name)) return 'Public Limited Company';
  if (/\bopc\b|\bone\s+person\s+company\b/i.test(name)) return 'One Person Company';
  return null;
}

function buildLoans(filings: NormalizedFiling[]): LoanRecordPair[] {
  const uniqueLoanFilings = filings.filter(
    (f) =>
      !f.isDuplicateCopy &&
      (f.knownForm === 'Loan registered' || f.knownForm === 'Loan repaid'),
  );

  // Pair by normalized lender + INR amount (preserving unmatched ones too).
  const registeredPool: NormalizedFiling[] = [];
  const repaidPool: NormalizedFiling[] = [];

  for (const f of uniqueLoanFilings) {
    if (f.knownForm === 'Loan registered') registeredPool.push(f);
    if (f.knownForm === 'Loan repaid') repaidPool.push(f);
  }

  const matchedRepaid = new Set<number>();
  const pairs: LoanRecordPair[] = [];

  for (const reg of registeredPool) {
    const match = repaidPool.find(
      (rep) =>
        !matchedRepaid.has(rep.sourceIndex) &&
        (rep.lender ?? '').toLowerCase() === (reg.lender ?? '').toLowerCase() &&
        rep.loanAmount?.inr !== null &&
        rep.loanAmount?.inr === reg.loanAmount?.inr,
    );

    if (match) {
      matchedRepaid.add(match.sourceIndex);
      const days =
        reg.filed.iso && match.filed.iso
          ? diffDays(reg.filed.iso, match.filed.iso)
          : null;
      pairs.push({
        lender: reg.lender ?? 'Unknown lender',
        amountInr: reg.loanAmount?.inr ?? null,
        registeredFiling: reg,
        repaidFiling: match,
        daysBetweenRegistrationAndRepayment: days,
        hasChronologyConflict: days !== null && days < 0,
      });
    } else {
      pairs.push({
        lender: reg.lender ?? 'Unknown lender',
        amountInr: reg.loanAmount?.inr ?? null,
        registeredFiling: reg,
        repaidFiling: null,
        daysBetweenRegistrationAndRepayment: null,
        hasChronologyConflict: false,
      });
    }
  }

  for (const rep of repaidPool) {
    if (matchedRepaid.has(rep.sourceIndex)) continue;
    pairs.push({
      lender: rep.lender ?? 'Unknown lender',
      amountInr: rep.loanAmount?.inr ?? null,
      registeredFiling: null,
      repaidFiling: rep,
      daysBetweenRegistrationAndRepayment: null,
      hasChronologyConflict: false,
    });
  }

  return pairs;
}

function buildShareholderHistory(filings: NormalizedFiling[]): ShareholderSnapshot[] {
  return filings
    .filter(
      (f) =>
        !f.isDuplicateCopy &&
        f.knownForm === 'Annual return' &&
        f.shareholders !== null,
    )
    .sort((a, b) => (a.filed.iso ?? '').localeCompare(b.filed.iso ?? ''))
    .map((f) => ({
      financialYear: f.financialYear,
      filedIso: f.filed.iso,
      shareholders: f.shareholders!,
      filingId: f.id,
    }));
}

function computeActiveDirectors(
  initialDirectors: string[],
  filings: NormalizedFiling[],
): string[] {
  const active = new Set<string>(initialDirectors);
  const changes = filings
    .filter(
      (f) =>
        !f.isDuplicateCopy &&
        (f.knownForm === 'Director joined' || f.knownForm === 'Director left') &&
        f.directorName,
    )
    .sort((a, b) => {
      const dateCmp = (a.filed.iso ?? '').localeCompare(b.filed.iso ?? '');
      if (dateCmp !== 0) return dateCmp;
      // Process leaves before joins on the same day.
      if (a.knownForm === 'Director left' && b.knownForm === 'Director joined') return -1;
      if (a.knownForm === 'Director joined' && b.knownForm === 'Director left') return 1;
      return a.sourceIndex - b.sourceIndex;
    });

  for (const change of changes) {
    if (change.knownForm === 'Director left') {
      active.delete(change.directorName!);
    } else if (change.knownForm === 'Director joined') {
      active.add(change.directorName!);
    }
  }

  return Array.from(active);
}

function buildFinancialYears(
  filings: NormalizedFiling[],
  incorporationDateIso: string | null,
): FinancialYearData[] {
  const uniqueAccounts = filings.filter(
    (f) => f.knownForm === 'Accounts' && !f.isDuplicateCopy && f.financialYearValid && f.financialYear,
  );

  if (uniqueAccounts.length === 0) {
    return [];
  }

  const startYears = uniqueAccounts
    .map((f) => parseFinancialYearStart(f.financialYear))
    .filter((y): y is number => y !== null);

  const incFy = incorporationDateIso
    ? getFinancialYearFromIsoDate(incorporationDateIso)
    : null;
  const incStartYear = incFy ? parseFinancialYearStart(incFy) : null;

  const minYear = Math.min(...startYears, ...(incStartYear !== null ? [incStartYear] : []));
  const maxYear = Math.max(...startYears);
  const fullRange = buildFinancialYearRange(minYear, maxYear);

  const annualReturnsByFy = new Map<string, NormalizedFiling>();
  for (const f of filings) {
    if (!f.isDuplicateCopy && f.knownForm === 'Annual return' && f.financialYear) {
      annualReturnsByFy.set(f.financialYear, f);
    }
  }

  // Group Accounts filings per FY
  const accountsByFy = new Map<string, NormalizedFiling[]>();
  for (const f of uniqueAccounts) {
    const list = accountsByFy.get(f.financialYear!);
    if (list) list.push(f);
    else accountsByFy.set(f.financialYear!, [f]);
  }

  // Detect FYs that had duplicate copies in source
  const dupFys = new Set<string>(
    filings
      .filter((f) => f.isDuplicateCopy && f.knownForm === 'Accounts' && f.financialYear)
      .map((f) => f.financialYear!),
  );

  const result: FinancialYearData[] = [];
  let runningCumulativeRevenue = 0;
  let hasAnyValidRevenue = false;

  for (let i = 0; i < fullRange.length; i += 1) {
    const fy = fullRange[i];
    const startYear = parseFinancialYearStart(fy)!;
    const fyAccounts = accountsByFy.get(fy) ?? [];
    const annualReturnFiling = annualReturnsByFy.get(fy) ?? null;

    const selectedFiling =
      fyAccounts.find((f) => !f.isExcludedFromFinancials) ?? null;
    const originalFiling =
      fyAccounts.find((f) => f.revisionStatus === 'superseded') ?? null;

    const isMissing = selectedFiling === null;
    const isRevised = selectedFiling?.revisionStatus === 'revised';
    const isPartialYear =
      incFy === fy &&
      incorporationDateIso !== null &&
      !incorporationDateIso.endsWith('-04-01');

    const revenueInr =
      selectedFiling?.revenue?.isValid ? selectedFiling.revenue.inr : null;
    const profitInr =
      selectedFiling?.profit?.isValid ? selectedFiling.profit.inr : null;

    if (revenueInr !== null) {
      runningCumulativeRevenue += revenueInr;
      hasAnyValidRevenue = true;
    }

    const profitMarginPct =
      revenueInr !== null && profitInr !== null && revenueInr > 0
        ? (profitInr / revenueInr) * 100
        : null;

    const prevFy = i > 0 ? result[i - 1] : null;
    const isConsecutivePrev =
      prevFy !== null && startYear === prevFy.startYear + 1;

    // YoY Revenue growth (strictly consecutive non-missing non-zero base)
    let yoyRevenueChangeInr: number | null = null;
    let yoyRevenueGrowthPct: number | null = null;
    let yoyRevenueComparisonStatus: FinancialYearData['yoyRevenueComparisonStatus'] =
      'first_reported_year';
    let yoyRevenueBasisYear: string | null = null;

    if (i === 0) {
      yoyRevenueComparisonStatus = 'first_reported_year';
    } else if (revenueInr === null) {
      yoyRevenueComparisonStatus = 'missing_current_value';
    } else if (!prevFy || !isConsecutivePrev || prevFy.isMissing) {
      yoyRevenueComparisonStatus = 'missing_previous_year';
    } else if (prevFy.revenueInr === null) {
      yoyRevenueComparisonStatus = 'missing_previous_value';
    } else if (prevFy.revenueInr === 0) {
      yoyRevenueComparisonStatus = 'zero_previous_base';
      yoyRevenueChangeInr = revenueInr;
      yoyRevenueBasisYear = prevFy.financialYear;
    } else if (prevFy.revenueInr < 0) {
      yoyRevenueComparisonStatus = 'non_positive_previous_base';
      yoyRevenueChangeInr = revenueInr - prevFy.revenueInr;
      yoyRevenueBasisYear = prevFy.financialYear;
    } else {
      yoyRevenueComparisonStatus = 'available';
      yoyRevenueChangeInr = revenueInr - prevFy.revenueInr;
      yoyRevenueGrowthPct = (yoyRevenueChangeInr / prevFy.revenueInr) * 100;
      yoyRevenueBasisYear = prevFy.financialYear;
    }

    // YoY Profit change (INR delta always when consecutive; % only when both positive to avoid misleading sign inversions)
    let yoyProfitChangeInr: number | null = null;
    let yoyProfitChangePct: number | null = null;
    let yoyProfitComparisonStatus: FinancialYearData['yoyProfitComparisonStatus'] =
      'first_reported_year';
    let yoyProfitBasisYear: string | null = null;

    if (i === 0) {
      yoyProfitComparisonStatus = 'first_reported_year';
    } else if (profitInr === null) {
      yoyProfitComparisonStatus = 'missing_current_value';
    } else if (!prevFy || !isConsecutivePrev || prevFy.isMissing) {
      yoyProfitComparisonStatus = 'missing_previous_year';
    } else if (prevFy.profitInr === null) {
      yoyProfitComparisonStatus = 'missing_previous_value';
    } else {
      yoyProfitBasisYear = prevFy.financialYear;
      yoyProfitChangeInr = profitInr - prevFy.profitInr;
      if (prevFy.profitInr === 0) {
        yoyProfitComparisonStatus = 'zero_previous_base';
      } else if (prevFy.profitInr < 0 && profitInr > 0) {
        yoyProfitComparisonStatus = 'swing_loss_to_profit';
      } else if (prevFy.profitInr > 0 && profitInr < 0) {
        yoyProfitComparisonStatus = 'swing_profit_to_loss';
      } else if (prevFy.profitInr < 0 && profitInr < 0) {
        yoyProfitComparisonStatus = 'consecutive_loss';
      } else {
        yoyProfitComparisonStatus = 'available';
        yoyProfitChangePct = (yoyProfitChangeInr / prevFy.profitInr) * 100;
      }
    }

    const flags: string[] = [];
    if (isMissing) flags.push('missing');
    if (isRevised) flags.push('revised');
    if (dupFys.has(fy)) flags.push('duplicate_merged');
    if (isPartialYear) flags.push('partial_year');
    if (profitInr !== null && profitInr < 0) flags.push('net_loss');

    result.push({
      financialYear: fy,
      startYear,
      isMissing,
      isPartialYear,
      isRevised,
      hasDuplicateSource: dupFys.has(fy),
      selectedFiling,
      originalFiling,
      allUniqueAccountsFilings: fyAccounts,
      annualReturnFiling,
      revenueInr,
      profitInr,
      originalRevenueRaw: selectedFiling?.revenue?.originalValue ?? null,
      originalProfitRaw: selectedFiling?.profit?.originalValue ?? null,
      originalUnit: selectedFiling?.unitRaw ?? null,
      profitMarginPct,
      yoyRevenueChangeInr,
      yoyRevenueGrowthPct,
      yoyRevenueComparisonStatus,
      yoyRevenueBasisYear,
      yoyProfitChangeInr,
      yoyProfitChangePct,
      yoyProfitComparisonStatus,
      yoyProfitBasisYear,
      cumulativeRevenueInr: revenueInr !== null && hasAnyValidRevenue ? runningCumulativeRevenue : null,
      dataQualityFlags: flags,
    });
  }

  return result;
}

function buildFinancialSummary(financialYears: FinancialYearData[]): FinancialSummary {
  const reported = financialYears.filter(
    (fy) => !fy.isMissing && fy.revenueInr !== null,
  );
  const latest = reported.length > 0 ? reported[reported.length - 1] : null;
  const missingFinancialYears = financialYears
    .filter((fy) => fy.isMissing)
    .map((fy) => fy.financialYear);
  const lossYears = financialYears
    .filter((fy) => !fy.isMissing && fy.profitInr !== null && fy.profitInr < 0)
    .map((fy) => fy.financialYear);

  let peakRevenueYear: string | null = null;
  let peakRevenueInr: number | null = null;
  let lowestReportedRevenueYear: string | null = null;
  let lowestReportedRevenueInr: number | null = null;
  let peakProfitYear: string | null = null;
  let peakProfitInr: number | null = null;
  let cumulative = 0;

  for (const fy of financialYears) {
    if (fy.isMissing) continue;
    if (fy.revenueInr !== null) {
      cumulative += fy.revenueInr;
      if (peakRevenueInr === null || fy.revenueInr > peakRevenueInr) {
        peakRevenueInr = fy.revenueInr;
        peakRevenueYear = fy.financialYear;
      }
      if (lowestReportedRevenueInr === null || fy.revenueInr < lowestReportedRevenueInr) {
        lowestReportedRevenueInr = fy.revenueInr;
        lowestReportedRevenueYear = fy.financialYear;
      }
    }
    if (fy.profitInr !== null) {
      if (peakProfitInr === null || fy.profitInr > peakProfitInr) {
        peakProfitInr = fy.profitInr;
        peakProfitYear = fy.financialYear;
      }
    }
  }

  return {
    latestFinancialYear: latest?.financialYear ?? null,
    latestRevenueInr: latest?.revenueInr ?? null,
    latestProfitInr: latest?.profitInr ?? null,
    latestMarginPct: latest?.profitMarginPct ?? null,
    latestRevenueGrowthPct: latest?.yoyRevenueGrowthPct ?? null,
    latestRevenueChangeInr: latest?.yoyRevenueChangeInr ?? null,
    latestRevenueGrowthBasisYear: latest?.yoyRevenueBasisYear ?? null,
    latestRevenueComparisonStatus:
      latest?.yoyRevenueComparisonStatus ?? 'missing_current_value',
    latestProfitChangeInr: latest?.yoyProfitChangeInr ?? null,
    latestProfitChangePct: latest?.yoyProfitChangePct ?? null,
    latestProfitComparisonStatus:
      latest?.yoyProfitComparisonStatus ?? 'missing_current_value',
    latestProfitBasisYear: latest?.yoyProfitBasisYear ?? null,
    cumulativeReportedRevenueInr: reported.length > 0 ? cumulative : null,
    reportedYearsCount: reported.length,
    totalTimelineYearsCount: financialYears.length,
    missingFinancialYears,
    lossYears,
    peakRevenueYear,
    peakRevenueInr,
    peakProfitYear,
    peakProfitInr,
    lowestReportedRevenueYear,
    lowestReportedRevenueInr,
  };
}

function buildTimelineEvents(
  filings: NormalizedFiling[],
  issues: DataQualityIssue[],
  loans: LoanRecordPair[],
): CompanyEvent[] {
  const uniqueFilings = filings.filter((f) => !f.isDuplicateCopy);

  const issueIdsByFilingId = new Map<string, string[]>();
  const highestSeverityByFilingId = new Map<string, AnomalySeverity>();
  const severityRank: Record<AnomalySeverity, number> = {
    high: 0,
    medium: 1,
    low: 2,
    informational: 3,
  };

  for (const issue of issues) {
    for (const fid of issue.affectedFilingIds) {
      const list = issueIdsByFilingId.get(fid);
      if (list) list.push(issue.id);
      else issueIdsByFilingId.set(fid, [issue.id]);

      const current = highestSeverityByFilingId.get(fid);
      if (!current || severityRank[issue.severity] < severityRank[current]) {
        highestSeverityByFilingId.set(fid, issue.severity);
      }
    }
  }

  const loanConflictFilingIds = new Set<string>();
  const conflictingLoanByFilingKey = new Map<string, LoanRecordPair>();
  for (const loan of loans) {
    if (loan.hasChronologyConflict) {
      if (loan.registeredFiling) {
        loanConflictFilingIds.add(loan.registeredFiling.id);
        conflictingLoanByFilingKey.set(
          `${loan.registeredFiling.id}-${loan.registeredFiling.sourceIndex}`,
          loan,
        );
      }
      if (loan.repaidFiling) {
        loanConflictFilingIds.add(loan.repaidFiling.id);
        conflictingLoanByFilingKey.set(
          `${loan.repaidFiling.id}-${loan.repaidFiling.sourceIndex}`,
          loan,
        );
      }
    }
  }

  // Group same-day director changes (e.g. Arvind Rao leaving & Farah Khan joining on 2 Dec 2020)
  const directorByDate = new Map<string, NormalizedFiling[]>();
  const consumedIndices = new Set<number>();

  for (const f of uniqueFilings) {
    if (
      (f.knownForm === 'Director left' || f.knownForm === 'Director joined') &&
      f.filed.iso
    ) {
      const list = directorByDate.get(f.filed.iso);
      if (list) list.push(f);
      else directorByDate.set(f.filed.iso, [f]);
    }
  }

  const events: CompanyEvent[] = [];

  for (const [dateIso, group] of directorByDate.entries()) {
    if (group.length < 2) continue;
    const leaves = group
      .filter((f) => f.knownForm === 'Director left' && f.directorName)
      .map((f) => f.directorName!);
    const joins = group
      .filter((f) => f.knownForm === 'Director joined' && f.directorName)
      .map((f) => f.directorName!);

    for (const g of group) consumedIndices.add(g.sourceIndex);

    const parts: string[] = [];
    if (leaves.length > 0) parts.push(`${leaves.join(', ')} resigned`);
    if (joins.length > 0) parts.push(`${joins.join(', ')} joined`);

    const fids = group.map((g) => g.id);
    const details: EventDetailItem[] = group.map((g) => ({
      label: `${g.id} — ${g.form}`,
      value: g.directorName ?? 'Unknown',
    }));

    const groupRelatedIds = Array.from(
      new Set(group.flatMap((g) => issueIdsByFilingId.get(g.id) ?? [])),
    );
    const groupSeverity = group.reduce<AnomalySeverity | null>((acc, g) => {
      const sev = highestSeverityByFilingId.get(g.id);
      if (!sev) return acc;
      if (!acc || severityRank[sev] < severityRank[acc]) return sev;
      return acc;
    }, null);

    events.push({
      id: `EVT-DIR-GROUP-${dateIso}`,
      dateIso,
      dateDisplay: formatDisplayDate(dateIso, 'long'),
      category: 'director',
      title: 'Board transition',
      description: `${parts.join('; ')}.`,
      filingIds: fids,
      financialYear: null,
      details,
      severity: groupSeverity,
      relatedIssueIds: groupRelatedIds,
      isChronologyConflict: false,
      isRevised: false,
      isDeduplicated: false,
      originalDates: group.map((g) => g.filed.original),
    });
  }

  for (const f of uniqueFilings) {
    if (consumedIndices.has(f.sourceIndex)) continue;
    // Skip superseded original accounts? Keep it in timeline clearly marked as superseded for complete history,
    // OR let the revised card detail reference it. Actually keeping it as a separate subtle timeline entry makes auditability crystal clear!
    const relatedIds = issueIdsByFilingId.get(f.id) ?? [];
    const severity = highestSeverityByFilingId.get(f.id) ?? null;
    const isConflict = loanConflictFilingIds.has(f.id);
    const isDupSource = f.duplicateGroupId !== null;
    const origDates = isDupSource
      ? filings
          .filter((item) => item.duplicateGroupId === f.duplicateGroupId)
          .map((item) => item.filed.original)
      : [f.filed.original];

    let category: CompanyEvent['category'] = 'other';
    let title = f.form;
    let description = `${f.form} filed.`;
    const details: EventDetailItem[] = [];

    if (f.knownForm === 'Incorporation') {
      category = 'incorporation';
      title = 'Company incorporated';
      const dirs = f.directors?.join(' and ') ?? 'Not listed';
      description = `Incorporated with ${formatInrCompact(f.capital?.inr ?? null)} in initial capital. Founding directors: ${dirs}.`;
      details.push({
        label: 'Initial capital',
        value: formatInrExact(f.capital?.inr ?? null),
      });
      if (f.directors?.length) {
        details.push({
          label: 'Founding directors',
          value: f.directors.join(', '),
        });
      }
    } else if (f.knownForm === 'Share allotment') {
      category = 'capital';
      title = 'Share allotment';
      const perShare =
        f.shares && f.shares > 0 && f.raised?.inr !== null && f.raised?.inr !== undefined
          ? f.raised.inr / f.shares
          : null;
      description = `${formatIndianNumber(f.shares ?? 0)} shares allotted, raising ${formatInrCompact(f.raised?.inr ?? null)}.`;
      details.push({
        label: 'Shares allotted',
        value: f.shares !== null ? formatIndianNumber(f.shares) : 'Not specified',
      });
      details.push({
        label: 'Amount raised',
        value: formatInrExact(f.raised?.inr ?? null),
      });
      if (perShare !== null) {
        details.push({
          label: 'Implied issue price',
          value: `${formatInrExact(perShare)} / share`,
        });
      }
    } else if (f.knownForm === 'Loan registered') {
      category = 'loan';
      title = isConflict ? 'Loan registered — date conflict' : 'Loan registered';
      const pairedLoan = conflictingLoanByFilingKey.get(`${f.id}-${f.sourceIndex}`);
      const repaidDate = pairedLoan?.repaidFiling?.filed.iso
        ? formatDisplayDate(pairedLoan.repaidFiling.filed.iso, 'long')
        : null;
      const daysEarly = Math.abs(pairedLoan?.daysBetweenRegistrationAndRepayment ?? 0);
      description = `${formatInrCompact(f.loanAmount?.inr ?? null)} loan registered with ${f.lender ?? 'unspecified lender'}.${
        isConflict && repaidDate
          ? ` Its repayment is recorded ${daysEarly} days earlier, on ${repaidDate} — one date is likely wrong.`
          : ''
      }`;
      details.push({ label: 'Lender', value: f.lender ?? 'Not specified' });
      details.push({
        label: 'Loan amount',
        value: formatInrExact(f.loanAmount?.inr ?? null),
      });
      if (isConflict) {
        details.push({
          label: 'Date conflict',
          value: repaidDate
            ? `Repayment recorded on ${repaidDate}, before this registration filing.`
            : 'Repayment recorded before this registration filing.',
        });
      }
    } else if (f.knownForm === 'Loan repaid') {
      category = 'loan';
      title = isConflict ? 'Loan repaid — date conflict' : 'Loan repaid';
      const pairedLoan = conflictingLoanByFilingKey.get(`${f.id}-${f.sourceIndex}`);
      const registeredDate = pairedLoan?.registeredFiling?.filed.iso
        ? formatDisplayDate(pairedLoan.registeredFiling.filed.iso, 'long')
        : null;
      const daysEarly = Math.abs(pairedLoan?.daysBetweenRegistrationAndRepayment ?? 0);
      description = `${formatInrCompact(f.loanAmount?.inr ?? null)} loan repaid to ${f.lender ?? 'unspecified lender'}.${
        isConflict && registeredDate
          ? ` This is ${daysEarly} days before its registration filing (${registeredDate}) — one date is likely wrong.`
          : ''
      }`;
      details.push({ label: 'Lender', value: f.lender ?? 'Not specified' });
      details.push({
        label: 'Loan amount',
        value: formatInrExact(f.loanAmount?.inr ?? null),
      });
      if (isConflict) {
        details.push({
          label: 'Date conflict',
          value: registeredDate
            ? `Repayment is dated before the registration filing on ${registeredDate}.`
            : 'Repayment is dated before the registration filing.',
        });
      }
    } else if (f.knownForm === 'Director left') {
      category = 'director';
      title = 'Director resigned';
      description = `${f.directorName ?? 'Director'} stepped down from the board.`;
      details.push({ label: 'Director', value: f.directorName ?? 'Not specified' });
    } else if (f.knownForm === 'Director joined') {
      category = 'director';
      title = 'Director appointed';
      description = `${f.directorName ?? 'Director'} joined the board.`;
      details.push({ label: 'Director', value: f.directorName ?? 'Not specified' });
    } else if (f.knownForm === 'Annual return') {
      category = 'annual_return';
      title = `Annual return filed (${f.financialYear ?? 'FY n/a'})`;
      description = `Reported ${formatIndianNumber(f.shareholders ?? 0)} shareholder${f.shareholders === 1 ? '' : 's'} for FY ${f.financialYear ?? 'n/a'}.`;
      details.push({
        label: 'Shareholders',
        value: f.shareholders !== null ? String(f.shareholders) : 'Not specified',
      });
    } else if (f.knownForm === 'Accounts') {
      category = 'accounts';
      const isSuperseded = f.revisionStatus === 'superseded';
      const isRevised = f.revisionStatus === 'revised';
      title = isRevised
        ? `Revised accounts filed (FY ${f.financialYear ?? 'n/a'})`
        : isSuperseded
          ? `Original accounts filed (FY ${f.financialYear ?? 'n/a'} — superseded)`
          : `Accounts filed (FY ${f.financialYear ?? 'n/a'})`;

      const revStr = formatInrCompact(f.revenue?.inr ?? null);
      const profitStr = formatInrCompact(f.profit?.inr ?? null);
      const margin =
        f.revenue?.inr && f.revenue.inr > 0 && f.profit?.inr !== null && f.profit?.inr !== undefined
          ? (f.profit.inr / f.revenue.inr) * 100
          : null;

      description = `Revenue ${revStr}, profit ${profitStr}${margin !== null ? ` (${formatPercentage(margin)} margin)` : ''}.${isSuperseded ? ' Later replaced by a revised filing.' : ''}${isDupSource ? ' Duplicate source entry merged.' : ''}`;

      details.push({
        label: 'Original reported revenue',
        value: formatOriginalAmount(f.revenue),
      });
      details.push({
        label: 'Normalized revenue (INR)',
        value: formatInrExact(f.revenue?.inr ?? null),
      });
      details.push({
        label: 'Original reported profit',
        value: formatOriginalAmount(f.profit),
      });
      details.push({
        label: 'Normalized profit (INR)',
        value: formatInrExact(f.profit?.inr ?? null),
      });
      if (isDupSource) {
        details.push({
          label: 'Duplicate handling',
          value: `Identical duplicate record merged; raw dates: ${origDates.join(', ')}.`,
        });
      }
      if (f.note) {
        details.push({ label: 'Filing note', value: f.note });
      }
    }

    events.push({
      id: `EVT-${f.id}-${f.sourceIndex}`,
      dateIso: f.filed.iso,
      dateDisplay: f.filed.iso ? formatDisplayDate(f.filed.iso, 'long') : 'Unknown date',
      category,
      title,
      description,
      filingIds: [f.id],
      financialYear: f.financialYear,
      details,
      severity,
      relatedIssueIds: relatedIds,
      isChronologyConflict: isConflict,
      isRevised: f.revisionStatus === 'revised',
      isDeduplicated: isDupSource,
      originalDates: origDates,
    });
  }

  // Sort chronologically using normalized ISO dates (unknown dates go last).
  return events.sort((a, b) => {
    if (!a.dateIso && !b.dateIso) return 0;
    if (!a.dateIso) return 1;
    if (!b.dateIso) return -1;
    const cmp = a.dateIso.localeCompare(b.dateIso);
    if (cmp !== 0) return cmp;
    return a.id.localeCompare(b.id);
  });
}

function emptySummary(): FinancialSummary {
  return {
    latestFinancialYear: null,
    latestRevenueInr: null,
    latestProfitInr: null,
    latestMarginPct: null,
    latestRevenueGrowthPct: null,
    latestRevenueChangeInr: null,
    latestRevenueGrowthBasisYear: null,
    latestRevenueComparisonStatus: 'missing_current_value',
    latestProfitChangeInr: null,
    latestProfitChangePct: null,
    latestProfitComparisonStatus: 'missing_current_value',
    latestProfitBasisYear: null,
    cumulativeReportedRevenueInr: null,
    reportedYearsCount: 0,
    totalTimelineYearsCount: 0,
    missingFinancialYears: [],
    lossYears: [],
    peakRevenueYear: null,
    peakRevenueInr: null,
    peakProfitYear: null,
    peakProfitInr: null,
    lowestReportedRevenueYear: null,
    lowestReportedRevenueInr: null,
  };
}

function countIssuesBySeverity(
  issues: DataQualityIssue[],
): Record<AnomalySeverity, number> & { total: number } {
  const counts: Record<AnomalySeverity, number> & { total: number } = {
    high: 0,
    medium: 0,
    low: 0,
    informational: 0,
    total: issues.length,
  };
  for (const issue of issues) {
    counts[issue.severity] += 1;
  }
  return counts;
}

export function processFilingsDataset(rawInput: unknown): ProcessedDataset {
  const validation = validateRawDataset(rawInput);

  if (!validation.ok) {
    return {
      status:
        validation.status === 'missing' ? 'missing' : 'invalid_schema',
      errors: validation.errors,
      schemaWarnings: validation.warnings,
      company: null,
      rawFilingCount: 0,
      uniqueFilingCount: 0,
      normalizedFilings: [],
      validAccountsCount: 0,
      duplicateGroups: [],
      conflictingIdGroups: [],
      revisionGroups: [],
      financialYears: [],
      financialSummary: emptySummary(),
      loans: [],
      shareholderHistory: [],
      events: [],
      issues: [],
      issueCounts: countIssuesBySeverity([]),
    };
  }

  if (validation.status === 'empty_filings') {
    return {
      status: 'empty_filings',
      errors: [],
      schemaWarnings: validation.warnings,
      company: {
        name: validation.companyName!,
        classification: deriveCompanyClassification(validation.companyName!),
        note: validation.companyNote,
        incorporationDateIso: null,
        incorporationDateDisplay: null,
        initialCapitalInr: null,
        initialDirectors: [],
        activeDirectors: [],
        totalShareholdersLatest: null,
        latestShareholderYear: null,
      },
      rawFilingCount: 0,
      uniqueFilingCount: 0,
      normalizedFilings: [],
      validAccountsCount: 0,
      duplicateGroups: [],
      conflictingIdGroups: [],
      revisionGroups: [],
      financialYears: [],
      financialSummary: emptySummary(),
      loans: [],
      shareholderHistory: [],
      events: [],
      issues: [],
      issueCounts: countIssuesBySeverity([]),
    };
  }

  const normalizedFilings = validation.rawFilings.map((raw, idx) =>
    normalizeFiling(raw, idx),
  );

  const { duplicateGroups, conflictingIdGroups } =
    detectDuplicatesAndConflicts(normalizedFilings);

  const revisionGroups = resolveRevisedAccounts(normalizedFilings);

  const incorporation = normalizedFilings.find(
    (f) => !f.isDuplicateCopy && f.knownForm === 'Incorporation',
  );
  const initialDirectors = incorporation?.directors ?? [];
  const activeDirectors = computeActiveDirectors(initialDirectors, normalizedFilings);
  const shareholderHistory = buildShareholderHistory(normalizedFilings);
  const latestShareholder =
    shareholderHistory.length > 0
      ? shareholderHistory[shareholderHistory.length - 1]
      : null;

  const company: Company = {
    name: validation.companyName!,
    classification: deriveCompanyClassification(validation.companyName!),
    note: validation.companyNote,
    incorporationDateIso: incorporation?.filed.iso ?? null,
    incorporationDateDisplay: incorporation?.filed.iso
      ? formatDisplayDate(incorporation.filed.iso, 'long')
      : null,
    initialCapitalInr: incorporation?.capital?.inr ?? null,
    initialDirectors,
    activeDirectors,
    totalShareholdersLatest: latestShareholder?.shareholders ?? null,
    latestShareholderYear: latestShareholder?.financialYear ?? null,
  };

  const loans = buildLoans(normalizedFilings);
  const financialYears = buildFinancialYears(
    normalizedFilings,
    company.incorporationDateIso,
  );
  const financialSummary = buildFinancialSummary(financialYears);

  const validAccountsCount = financialYears.filter((fy) => !fy.isMissing).length;

  const issues = detectAnomalies({
    filings: normalizedFilings,
    duplicateGroups,
    conflictingIdGroups,
    revisionGroups,
    financialYears,
    loans,
    incorporationDateIso: company.incorporationDateIso,
    schemaWarnings: validation.warnings,
  });

  const events = buildTimelineEvents(normalizedFilings, issues, loans);
  const uniqueFilingCount = normalizedFilings.filter((f) => !f.isDuplicateCopy).length;

  return {
    status: validAccountsCount === 0 ? 'no_accounts' : 'ready',
    errors: [],
    schemaWarnings: validation.warnings,
    company,
    rawFilingCount: normalizedFilings.length,
    uniqueFilingCount,
    normalizedFilings,
    validAccountsCount,
    duplicateGroups,
    conflictingIdGroups,
    revisionGroups,
    financialYears,
    financialSummary,
    loans,
    shareholderHistory,
    events,
    issues,
    issueCounts: countIssuesBySeverity(issues),
  };
}

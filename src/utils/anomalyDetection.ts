import type {
  ConflictingIdGroup,
  DataQualityIssue,
  DuplicateGroup,
  FinancialYearData,
  LoanRecordPair,
  NormalizedFiling,
  RevisionGroup,
} from '../types/filing.ts';
import { formatDisplayDate } from './dateUtils.ts';
import {
  formatInrCompact,
  formatInrExact,
  formatOriginalAmount,
  formatPercentage,
  formatSignedInrCompact,
} from './formatters.ts';

export interface AnomalyDetectionInput {
  filings: NormalizedFiling[];
  duplicateGroups: DuplicateGroup[];
  conflictingIdGroups: ConflictingIdGroup[];
  revisionGroups: RevisionGroup[];
  financialYears: FinancialYearData[];
  loans: LoanRecordPair[];
  incorporationDateIso: string | null;
  schemaWarnings: string[];
}

const SEVERITY_RANK: Record<DataQualityIssue['severity'], number> = {
  high: 0,
  medium: 1,
  low: 2,
  informational: 3,
};

const REVENUE_DECLINE_ALERT_PCT = -50;
const REVENUE_SURGE_ALERT_PCT = 1000;
const MARGIN_SWING_ALERT_PP = 25;

export function detectAnomalies(input: AnomalyDetectionInput): DataQualityIssue[] {
  const {
    filings,
    duplicateGroups,
    conflictingIdGroups,
    revisionGroups,
    financialYears,
    loans,
    incorporationDateIso,
    schemaWarnings,
  } = input;

  const issues: DataQualityIssue[] = [];

  // 1. Conflicting duplicate IDs (same filing ID, different content)
  for (const group of conflictingIdGroups) {
    issues.push({
      id: `ISSUE-CONFLICT-ID-${group.filingId}`,
      code: 'CONFLICTING_DUPLICATE_ID',
      title: `Conflicting records share filing ID ${group.filingId}`,
      description: group.description,
      severity: 'high',
      category: 'validation',
      affectedFilingIds: [group.filingId],
      affectedFinancialYears: group.financialYears.filter((fy): fy is string => Boolean(fy)),
      factSummary: `Filing ID ${group.filingId} appears ${group.sourceIndices.length} times with ${group.fingerprints.length} distinct payloads.`,
      possibleExplanations: [
        'Data export merge error combining records from different filings under one ID.',
        'An amended filing reused the original filing ID instead of assigning a new ID.',
      ],
      originalFilingExcerpt: `Source indices: ${group.sourceIndices.join(', ')}; Forms: ${group.forms.join(', ')}.`,
      detectionExplanation:
        'Grouped filings by ID and compared deterministic normalized content fingerprints.',
      handlingDecision:
        'Preserved all conflicting records without merging them; manual verification against the source MCA document is required.',
      affectsFinancialCalculations: true,
    });
  }

  // 2. Exact duplicate filings (e.g., S1081)
  for (const dup of duplicateGroups) {
    const sampleFiling = filings[dup.canonicalSourceIndex];
    const extraFiling = filings[dup.duplicateSourceIndices[0]];
    const dateExcerpt = dup.originalDates.map((d) => d ?? 'missing').join(' and ');

    issues.push({
      id: `ISSUE-DUPLICATE-${dup.filingId}`,
      code: 'DUPLICATE_FILING',
      title: `Duplicate filing detected (${dup.filingId})`,
      description: `${dup.form} filing ${dup.filingId}${dup.financialYear ? ` for FY ${dup.financialYear}` : ''} appears ${dup.allSourceIndices.length} times with identical normalized financial values.`,
      severity: 'medium',
      category: 'duplication',
      affectedFilingIds: [dup.filingId],
      affectedFinancialYears: dup.financialYear ? [dup.financialYear] : [],
      factSummary: `Two source entries carry ID ${dup.filingId} with identical revenue (${formatInrCompact(sampleFiling?.revenue?.inr ?? null)}) and profit (${formatInrCompact(sampleFiling?.profit?.inr ?? null)}), differing only in raw date formatting (${dateExcerpt}).`,
      possibleExplanations: [
        'The same filing may have been ingested twice during data aggregation using different date formats.',
      ],
      originalFilingExcerpt: `Entry #${dup.canonicalSourceIndex + 1}: filed "${sampleFiling?.filed.original ?? 'missing'}", rev ${formatOriginalAmount(sampleFiling?.revenue ?? null)}, profit ${formatOriginalAmount(sampleFiling?.profit ?? null)}. Entry #${dup.duplicateSourceIndices[0] + 1}: filed "${extraFiling?.filed.original ?? 'missing'}", rev ${formatOriginalAmount(extraFiling?.revenue ?? null)}, profit ${formatOriginalAmount(extraFiling?.profit ?? null)}.`,
      detectionExplanation:
        'Generated a deterministic fingerprint from normalized filing fields (using ISO dates and INR amounts) so formatting differences do not hide identical records.',
      handlingDecision:
        'Counted once in all financial totals, charts, and growth calculations. Both original source entries are preserved for audit traceability.',
      affectsFinancialCalculations: true,
      metadata: {
        duplicateCount: dup.allSourceIndices.length,
        canonicalDateIso: sampleFiling?.filed.iso ?? null,
      },
    });
  }

  // 3. Revised Accounts filings (e.g., 2021-22: S1166 vs S1171)
  for (const rev of revisionGroups) {
    const cmp = rev.comparison;
    const isExplicit = rev.selectionMethod === 'explicit_revised_note';
    const revDelta =
      cmp?.revenueDeltaInr !== null && cmp?.revenueDeltaInr !== undefined
        ? formatSignedInrCompact(cmp.revenueDeltaInr)
        : 'unavailable';
    const profitDelta =
      cmp?.profitDeltaInr !== null && cmp?.profitDeltaInr !== undefined
        ? formatSignedInrCompact(cmp.profitDeltaInr)
        : 'unavailable';

    issues.push({
      id: `ISSUE-REVISED-${rev.financialYear}`,
      code: isExplicit ? 'REVISED_ACCOUNTS' : 'MULTIPLE_UNMARKED_ACCOUNTS',
      title: isExplicit
        ? `Revised accounts filed for FY ${rev.financialYear}`
        : `Multiple unmarked accounts filings for FY ${rev.financialYear}`,
      description: isExplicit
        ? `FY ${rev.financialYear} has an original Accounts filing (${cmp?.originalFilingId ?? rev.supersededFilingIds.join(', ')}) and a later filing explicitly marked "Revised" (${rev.selectedFilingId}).`
        : `FY ${rev.financialYear} has multiple Accounts filings without an explicit "Revised" note. ${rev.selectedFilingId} is the latest by filing date.`,
      severity: isExplicit ? 'informational' : 'medium',
      category: 'revision',
      affectedFilingIds: [rev.selectedFilingId, ...rev.supersededFilingIds],
      affectedFinancialYears: [rev.financialYear],
      factSummary: cmp
        ? `Original (${cmp.originalFilingId}, filed ${formatDisplayDate(cmp.originalFiledIso)}): Revenue ${formatInrCompact(cmp.originalRevenueInr)}, Profit ${formatInrCompact(cmp.originalProfitInr)}. Revised (${cmp.revisedFilingId}, filed ${formatDisplayDate(cmp.revisedFiledIso)}): Revenue ${formatInrCompact(cmp.revisedRevenueInr)} (${revDelta}), Profit ${formatInrCompact(cmp.revisedProfitInr)} (${profitDelta}).`
        : rev.selectionReason,
      possibleExplanations: [
        'Companies commonly file revised financial statements after audit adjustments, tax reconciliations, or reclassification corrections.',
      ],
      originalFilingExcerpt: cmp
        ? `${cmp.originalFilingId} (${cmp.originalFiledIso ?? 'n/a'}): Rev ${formatInrExact(cmp.originalRevenueInr)}, Profit ${formatInrExact(cmp.originalProfitInr)} → ${cmp.revisedFilingId} (${cmp.revisedFiledIso ?? 'n/a'}): Rev ${formatInrExact(cmp.revisedRevenueInr)}, Profit ${formatInrExact(cmp.revisedProfitInr)}.`
        : rev.selectionReason,
      detectionExplanation:
        'Grouped deduplicated Accounts filings by financial year and applied explicit "Revised" note precedence, falling back to latest filing date only when unmarked.',
      handlingDecision:
        'Used the revised filing as the primary figure for FY ' +
        rev.financialYear +
        '. Retained the original filing for side-by-side comparison and never summed the two filings.',
      affectsFinancialCalculations: true,
      metadata: {
        originalRevenueInr: cmp?.originalRevenueInr ?? null,
        originalProfitInr: cmp?.originalProfitInr ?? null,
        revisedRevenueInr: cmp?.revisedRevenueInr ?? null,
        revisedProfitInr: cmp?.revisedProfitInr ?? null,
        revenueDeltaInr: cmp?.revenueDeltaInr ?? null,
        profitDeltaInr: cmp?.profitDeltaInr ?? null,
      },
    });
  }

  // 4. Missing financial years (e.g., 2020-21)
  for (const fy of financialYears) {
    if (!fy.isMissing) continue;
    issues.push({
      id: `ISSUE-MISSING-FY-${fy.financialYear}`,
      code: 'MISSING_FINANCIAL_YEAR',
      title: `Missing accounts filing for FY ${fy.financialYear}`,
      description: `No Accounts filing exists in the dataset for FY ${fy.financialYear}, creating a gap in the financial timeline.`,
      severity: 'medium',
      category: 'completeness',
      affectedFilingIds: [],
      affectedFinancialYears: [fy.financialYear],
      factSummary: `FY ${fy.financialYear} falls between FY ${financialYears[0]?.financialYear ?? ''} and FY ${financialYears[financialYears.length - 1]?.financialYear ?? ''}, yet zero Accounts records are present.`,
      possibleExplanations: [
        'The filing may be omitted from this exported subset of MCA records.',
        'The company may have filed late, received an extension, or had a pending compliance filing for that period.',
      ],
      originalFilingExcerpt: `No Accounts record with financial_year = "${fy.financialYear}" found.`,
      detectionExplanation:
        'Generated the complete sequence of Indian financial years from incorporation/earliest accounts to the latest reported year and flagged years with no Accounts filing.',
      handlingDecision:
        'Kept FY ' +
        fy.financialYear +
        ' visible in the timeline and charts as a data gap. Did NOT interpolate values, treat it as zero revenue, or compute YoY growth across it.',
      affectsFinancialCalculations: true,
    });
  }

  // 5. Loan chronology inconsistencies (e.g., S1190 repaid 2019-06-30 before S1102 registered 2020-01-20)
  for (const loan of loans) {
    if (!loan.hasChronologyConflict || !loan.registeredFiling || !loan.repaidFiling) continue;
    const daysEarly = Math.abs(loan.daysBetweenRegistrationAndRepayment ?? 0);

    issues.push({
      id: `ISSUE-LOAN-CHRONO-${loan.repaidFiling.id}`,
      code: 'LOAN_CHRONOLOGY_CONFLICT',
      title: `Loan repayment precedes registration (${loan.lender})`,
      description: `The ${formatInrCompact(loan.amountInr)} loan from ${loan.lender} is marked repaid ${daysEarly} days before its recorded registration date.`,
      severity: 'high',
      category: 'chronology',
      affectedFilingIds: [loan.registeredFiling.id, loan.repaidFiling.id],
      affectedFinancialYears: [],
      factSummary: `Loan registered (${loan.registeredFiling.id}) is dated ${formatDisplayDate(loan.registeredFiling.filed.iso, 'long')}, whereas Loan repaid (${loan.repaidFiling.id}) for the same lender (${loan.lender}) and amount (${formatInrCompact(loan.amountInr)}) is dated ${formatDisplayDate(loan.repaidFiling.filed.iso, 'long')} — ${daysEarly} days earlier.`,
      possibleExplanations: [
        'One of the two filing dates may have a transcription or year-entry error in the source record.',
        'The two filings could theoretically refer to different loan facilities of identical amount from the same lender, without a charge ID to distinguish them.',
      ],
      originalFilingExcerpt: `${loan.registeredFiling.id} ("Loan registered"): filed ${loan.registeredFiling.filed.original}, lender "${loan.lender}", amount_inr ${loan.registeredFiling.loanAmount?.originalValue ?? 'n/a'}. ${loan.repaidFiling.id} ("Loan repaid"): filed ${loan.repaidFiling.filed.original}, lender "${loan.lender}", amount_inr ${loan.repaidFiling.loanAmount?.originalValue ?? 'n/a'}.`,
      detectionExplanation:
        'Matched "Loan registered" and "Loan repaid" filings by normalized lender name and INR amount, then compared normalized ISO filing dates.',
      handlingDecision:
        'Flagged prominently on both the timeline and data-quality panel without altering either date or assuming which record is wrong.',
      affectsFinancialCalculations: false,
      metadata: {
        daysEarly,
        registeredDateIso: loan.registeredFiling.filed.iso,
        repaidDateIso: loan.repaidFiling.filed.iso,
      },
    });
  }

  // 6. Financial anomalies across consecutive reported financial years
  for (let i = 0; i < financialYears.length; i += 1) {
    const fy = financialYears[i];
    if (fy.isMissing || !fy.selectedFiling) continue;
    const prevFy = i > 0 ? financialYears[i - 1] : null;
    const nextFy = i < financialYears.length - 1 ? financialYears[i + 1] : null;

    // 6a. Negative revenue
    if (fy.revenueInr !== null && fy.revenueInr < 0) {
      issues.push({
        id: `ISSUE-NEG-REV-${fy.financialYear}`,
        code: 'NEGATIVE_REVENUE',
        title: `Negative revenue reported in FY ${fy.financialYear}`,
        description: `Accounts filing ${fy.selectedFiling.id} reports negative revenue of ${formatInrCompact(fy.revenueInr)}.`,
        severity: 'high',
        category: 'financial_anomaly',
        affectedFilingIds: [fy.selectedFiling.id],
        affectedFinancialYears: [fy.financialYear],
        factSummary: `Reported revenue is ${formatInrExact(fy.revenueInr)} (${formatOriginalAmount(fy.selectedFiling.revenue)}).`,
        possibleExplanations: [
          'Sign error during data entry or credit note adjustments exceeding gross sales.',
        ],
        originalFilingExcerpt: `${fy.selectedFiling.id}: revenue ${formatOriginalAmount(fy.selectedFiling.revenue)}, unit "${fy.originalUnit ?? 'missing'}".`,
        detectionExplanation: 'Checked all normalized revenue values for amounts below zero.',
        handlingDecision: 'Retained the reported figure and flagged for verification.',
        affectsFinancialCalculations: true,
      });
    }

    // 6b. Suspicious sharp YoY revenue decline (e.g., 2023-24: -98.60%)
    if (
      fy.yoyRevenueGrowthPct !== null &&
      fy.yoyRevenueGrowthPct <= REVENUE_DECLINE_ALERT_PCT &&
      prevFy &&
      prevFy.selectedFiling
    ) {
      const marginStable =
        prevFy.profitMarginPct !== null &&
        fy.profitMarginPct !== null &&
        Math.abs(fy.profitMarginPct - prevFy.profitMarginPct) < 2;

      const possibleNext =
        nextFy &&
        !nextFy.isMissing &&
        nextFy.yoyRevenueGrowthPct !== null &&
        nextFy.yoyRevenueGrowthPct >= REVENUE_SURGE_ALERT_PCT;

      const explanations = [
        'A genuine severe business contraction, partial-year shutdown, or major contract loss could reduce revenue sharply.',
        `The reported unit ("${fy.originalUnit ?? 'unknown'}") may differ from the intended scale and warrants checking against the signed financial statement.`,
      ];

      if (marginStable) {
        explanations.push(
          `Supporting observation (not a conclusion): profit margin stayed remarkably consistent (${formatPercentage(prevFy.profitMarginPct)} in FY ${prevFy.financialYear} vs ${formatPercentage(fy.profitMarginPct)} in FY ${fy.financialYear}).`,
        );
      }
      if (possibleNext && nextFy) {
        explanations.push(
          `Supporting observation: FY ${nextFy.financialYear} rebounds sharply to ${formatInrCompact(nextFy.revenueInr)} (${formatPercentage(nextFy.yoyRevenueGrowthPct, { signed: true })}).`,
        );
      }

      issues.push({
        id: `ISSUE-REV-DECLINE-${fy.financialYear}`,
        code: 'SUSPICIOUS_REVENUE_DECLINE',
        title: `Sharp ${Math.abs(fy.yoyRevenueGrowthPct).toFixed(1)}% revenue drop in FY ${fy.financialYear}`,
        description: `Reported revenue fell from ${formatInrCompact(prevFy.revenueInr)} in FY ${prevFy.financialYear} to ${formatInrCompact(fy.revenueInr)} in FY ${fy.financialYear} (${formatPercentage(fy.yoyRevenueGrowthPct, { signed: true })}).`,
        severity: 'high',
        category: 'financial_anomaly',
        affectedFilingIds: [prevFy.selectedFiling.id, fy.selectedFiling.id],
        affectedFinancialYears: [prevFy.financialYear, fy.financialYear],
        factSummary: `Normalized revenue dropped by ${formatInrCompact(Math.abs(fy.yoyRevenueChangeInr ?? 0))} (${formatPercentage(fy.yoyRevenueGrowthPct, { signed: true })}) from FY ${prevFy.financialYear} (${formatInrCompact(prevFy.revenueInr)}, reported in ${prevFy.originalUnit}) to FY ${fy.financialYear} (${formatInrCompact(fy.revenueInr)}, reported in ${fy.originalUnit}). Profit also moved from ${formatInrCompact(prevFy.profitInr)} to ${formatInrCompact(fy.profitInr)}.`,
        possibleExplanations: explanations,
        originalFilingExcerpt: `${prevFy.selectedFiling.id} (FY ${prevFy.financialYear}): rev ${formatOriginalAmount(prevFy.selectedFiling.revenue)}, profit ${formatOriginalAmount(prevFy.selectedFiling.profit)}. ${fy.selectedFiling.id} (FY ${fy.financialYear}): rev ${formatOriginalAmount(fy.selectedFiling.revenue)}, profit ${formatOriginalAmount(fy.selectedFiling.profit)}.`,
        detectionExplanation: `Compared consecutive normalized annual revenues and flagged declines of ${Math.abs(REVENUE_DECLINE_ALERT_PCT)}% or greater.`,
        handlingDecision:
          'Displayed the exact normalized figure as filed without altering the unit or value. Highlighted for verification against the original MCA accounts document.',
        affectsFinancialCalculations: true,
        metadata: {
          previousRevenueInr: prevFy.revenueInr,
          currentRevenueInr: fy.revenueInr,
          growthPct: fy.yoyRevenueGrowthPct,
          reportedUnit: fy.originalUnit,
        },
      });
    }

    // 6c. Extreme YoY revenue surge (>= 1000%, e.g., 2024-25 rebound from 2023-24 anomaly)
    if (
      fy.yoyRevenueGrowthPct !== null &&
      fy.yoyRevenueGrowthPct >= REVENUE_SURGE_ALERT_PCT &&
      prevFy &&
      prevFy.selectedFiling
    ) {
      const priorDroppedSharply =
        prevFy.yoyRevenueGrowthPct !== null &&
        prevFy.yoyRevenueGrowthPct <= REVENUE_DECLINE_ALERT_PCT;

      issues.push({
        id: `ISSUE-REV-SURGE-${fy.financialYear}`,
        code: 'UNUSUAL_REVENUE_SURGE',
        title: `Extreme revenue jump in FY ${fy.financialYear} (${formatPercentage(fy.yoyRevenueGrowthPct, { signed: true })})`,
        description: `Reported revenue rose from ${formatInrCompact(prevFy.revenueInr)} in FY ${prevFy.financialYear} to ${formatInrCompact(fy.revenueInr)} in FY ${fy.financialYear}.`,
        severity: priorDroppedSharply ? 'high' : 'medium',
        category: 'financial_anomaly',
        affectedFilingIds: [prevFy.selectedFiling.id, fy.selectedFiling.id],
        affectedFinancialYears: [prevFy.financialYear, fy.financialYear],
        factSummary: `Normalized revenue increased by ${formatSignedInrCompact(fy.yoyRevenueChangeInr)} (${formatPercentage(fy.yoyRevenueGrowthPct, { signed: true })}) versus FY ${prevFy.financialYear}.`,
        possibleExplanations: priorDroppedSharply
          ? [
              `This apparent surge is mathematically driven by the unusually small FY ${prevFy.financialYear} baseline (${formatInrCompact(prevFy.revenueInr)}).`,
              'If the prior year figure is verified to be a unit or reporting anomaly, the true growth rate would differ dramatically.',
            ]
          : [
              'Major business expansion, acquisition, or low prior-year base effect.',
              'Possible unit discrepancy in either the current or prior year filing.',
            ],
        originalFilingExcerpt: `${prevFy.selectedFiling.id} (FY ${prevFy.financialYear}): rev ${formatOriginalAmount(prevFy.selectedFiling.revenue)}. ${fy.selectedFiling.id} (FY ${fy.financialYear}): rev ${formatOriginalAmount(fy.selectedFiling.revenue)}.`,
        detectionExplanation: `Compared consecutive normalized annual revenues and flagged increases of ${REVENUE_SURGE_ALERT_PCT}% or greater.`,
        handlingDecision:
          'Retained reported figures as filed; flagged alongside the prior-year comparison so headline growth is not misread without context.',
        affectsFinancialCalculations: true,
        metadata: {
          previousRevenueInr: prevFy.revenueInr,
          currentRevenueInr: fy.revenueInr,
          growthPct: fy.yoyRevenueGrowthPct,
        },
      });
    }

    // 6d. Unusual profit margin swing (>= 25 percentage points)
    if (
      prevFy &&
      !prevFy.isMissing &&
      prevFy.profitMarginPct !== null &&
      fy.profitMarginPct !== null &&
      prevFy.selectedFiling
    ) {
      const marginSwingPp = fy.profitMarginPct - prevFy.profitMarginPct;
      if (Math.abs(marginSwingPp) >= MARGIN_SWING_ALERT_PP) {
        issues.push({
          id: `ISSUE-MARGIN-SWING-${fy.financialYear}`,
          code: 'UNUSUAL_MARGIN_SWING',
          title: `Large profit margin swing in FY ${fy.financialYear}`,
          description: `Profit margin moved by ${marginSwingPp > 0 ? '+' : ''}${marginSwingPp.toFixed(2)} percentage points (from ${formatPercentage(prevFy.profitMarginPct)} to ${formatPercentage(fy.profitMarginPct)}).`,
          severity: 'medium',
          category: 'financial_anomaly',
          affectedFilingIds: [prevFy.selectedFiling.id, fy.selectedFiling.id],
          affectedFinancialYears: [prevFy.financialYear, fy.financialYear],
          factSummary: `Margin shifted from ${formatPercentage(prevFy.profitMarginPct)} in FY ${prevFy.financialYear} to ${formatPercentage(fy.profitMarginPct)} in FY ${fy.financialYear}.`,
          possibleExplanations: [
            'One-time income, exceptional write-offs, restructuring costs, or major operating leverage change.',
          ],
          originalFilingExcerpt: `${prevFy.selectedFiling.id}: profit ${formatOriginalAmount(prevFy.selectedFiling.profit)} / rev ${formatOriginalAmount(prevFy.selectedFiling.revenue)}. ${fy.selectedFiling.id}: profit ${formatOriginalAmount(fy.selectedFiling.profit)} / rev ${formatOriginalAmount(fy.selectedFiling.revenue)}.`,
          detectionExplanation: `Flagged consecutive-year profit margin swings of ${MARGIN_SWING_ALERT_PP} percentage points or more.`,
          handlingDecision: 'Displayed exact calculated margins and flagged for analyst review.',
          affectsFinancialCalculations: false,
        });
      }
    }

    // 6e. Partial-year incorporation baseline context (prevents misreading 2017-18 +423.9% growth as an anomaly)
    if (
      prevFy &&
      prevFy.isPartialYear &&
      prevFy.selectedFiling &&
      fy.yoyRevenueGrowthPct !== null &&
      fy.yoyRevenueGrowthPct > 100
    ) {
      issues.push({
        id: `ISSUE-PARTIAL-BASE-${fy.financialYear}`,
        code: 'PARTIAL_YEAR_BASELINE',
        title: `Early-stage baseline effect in FY ${fy.financialYear}`,
        description: `FY ${fy.financialYear} revenue growth (${formatPercentage(fy.yoyRevenueGrowthPct, { signed: true })}) compares a full year against the company's partial first year (${prevFy.financialYear}).`,
        severity: 'informational',
        category: 'context',
        affectedFilingIds: [prevFy.selectedFiling.id, fy.selectedFiling.id],
        affectedFinancialYears: [prevFy.financialYear, fy.financialYear],
        factSummary: `The company was incorporated on ${formatDisplayDate(incorporationDateIso, 'long')}, so FY ${prevFy.financialYear} covered less than a full 12-month operating period. Revenue grew from ${formatInrCompact(prevFy.revenueInr)} to ${formatInrCompact(fy.revenueInr)}.`,
        possibleExplanations: [
          'First full year of operations naturally shows a high percentage jump over a shorter initial launch period.',
        ],
        originalFilingExcerpt: `${prevFy.selectedFiling.id} (FY ${prevFy.financialYear}): ${formatOriginalAmount(prevFy.selectedFiling.revenue)} → ${fy.selectedFiling.id} (FY ${fy.financialYear}): ${formatOriginalAmount(fy.selectedFiling.revenue)}.`,
        detectionExplanation:
          'Checked whether the prior financial year coincided with a mid-year incorporation date before treating early growth as suspicious.',
        handlingDecision:
          'Retained the YoY growth figure with an informational note so readers interpret early-stage scaling accurately.',
        affectsFinancialCalculations: false,
      });
    }

    // 6f. Net loss reported (informational — business outcome, NOT an error)
    if (fy.profitInr !== null && fy.profitInr < 0) {
      issues.push({
        id: `ISSUE-NEG-PROFIT-${fy.financialYear}`,
        code: 'NEGATIVE_PROFIT',
        title: `Net loss reported in FY ${fy.financialYear}`,
        description: `The company reported a net loss of ${formatInrCompact(Math.abs(fy.profitInr))} on revenue of ${formatInrCompact(fy.revenueInr)} (margin ${formatPercentage(fy.profitMarginPct)}).`,
        severity: 'informational',
        category: 'context',
        affectedFilingIds: [fy.selectedFiling.id],
        affectedFinancialYears: [fy.financialYear],
        factSummary: `Reported profit is ${formatInrCompact(fy.profitInr)} (${formatInrExact(fy.profitInr)}) for FY ${fy.financialYear}.`,
        possibleExplanations: [
          fy.isPartialYear
            ? 'Initial startup and incorporation expenses often lead to a net loss in the first partial operating year.'
            : 'Lower revenue, higher operating costs, or external macroeconomic disruptions (e.g., FY 2019–20 late-year slowdown) can result in a net loss.',
        ],
        originalFilingExcerpt: `${fy.selectedFiling.id} (FY ${fy.financialYear}): revenue ${formatOriginalAmount(fy.selectedFiling.revenue)}, profit ${formatOriginalAmount(fy.selectedFiling.profit)}.`,
        detectionExplanation: 'Identified Accounts filings with normalized profit below zero.',
        handlingDecision:
          'Displayed clearly as a negative profit on summary cards and charts. Note: a reported loss is a normal financial outcome, not a data error.',
        affectsFinancialCalculations: false,
      });
    }
  }

  // 7. Inconsistent date formats (e.g., DD/MM/YYYY mixed with YYYY-MM-DD)
  const validFormats = new Set(
    filings.filter((f) => f.filed.isValid).map((f) => f.filed.format),
  );
  if (validFormats.size > 1) {
    const nonIsoFilings = filings.filter(
      (f) => f.filed.isValid && f.filed.format !== 'ISO',
    );
    issues.push({
      id: 'ISSUE-DATE-FORMAT-INCONSISTENT',
      code: 'INCONSISTENT_DATE_FORMATS',
      title: 'Inconsistent date formats across filings',
      description: `The source dataset mixes ISO dates (YYYY-MM-DD) with slash-separated dates (DD/MM/YYYY) across ${nonIsoFilings.length} filing record(s).`,
      severity: 'low',
      category: 'formatting',
      affectedFilingIds: Array.from(new Set(nonIsoFilings.map((f) => f.id))),
      affectedFinancialYears: Array.from(
        new Set(nonIsoFilings.map((f) => f.financialYear).filter((fy): fy is string => Boolean(fy))),
      ),
      factSummary: `Non-ISO filing dates found: ${nonIsoFilings.map((f) => `${f.id} ("${f.filed.original}" → "${f.filed.iso}")`).join(', ')}.`,
      possibleExplanations: [
        'Different source forms or manual data entry pipelines often emit dates in locale-specific DD/MM/YYYY format.',
      ],
      originalFilingExcerpt: nonIsoFilings
        .map((f) => `${f.id} [entry #${f.sourceIndex + 1}]: filed "${f.filed.original}"`)
        .join('; '),
      detectionExplanation:
        'Parsed every filing date with strict calendar validation and recorded its original format classification.',
      handlingDecision:
        'Normalized all valid dates internally to ISO YYYY-MM-DD for chronological sorting and duplicate matching while keeping the original strings.',
      affectsFinancialCalculations: false,
    });
  }

  // 8. Mixed financial units across Accounts filings
  const uniqueAccounts = filings.filter(
    (f) => f.knownForm === 'Accounts' && !f.isDuplicateCopy && f.unitRaw !== null,
  );
  const distinctUnits = Array.from(
    new Set(uniqueAccounts.map((f) => f.unitRaw!.toLowerCase())),
  );
  if (distinctUnits.length > 1) {
    issues.push({
      id: 'ISSUE-MIXED-UNITS',
      code: 'MIXED_FINANCIAL_UNITS',
      title: `Mixed reporting units used (${distinctUnits.join(', ')})`,
      description: `Accounts filings report figures in ${distinctUnits.length} different units (${distinctUnits.join(', ')}), making raw comparison unsafe without conversion.`,
      severity: 'low',
      category: 'formatting',
      affectedFilingIds: uniqueAccounts.map((f) => f.id),
      affectedFinancialYears: Array.from(
        new Set(uniqueAccounts.map((f) => f.financialYear).filter((fy): fy is string => Boolean(fy))),
      ),
      factSummary: uniqueAccounts
        .map(
          (f) =>
            `${f.id} (${f.financialYear ?? 'n/a'}${f.revisionStatus === 'superseded' ? ', original' : ''}): ${f.unitRaw}`,
        )
        .join(', '),
      possibleExplanations: [
        'As companies grow, statutory financial reporting commonly shifts from exact rupees to lakhs or crores.',
      ],
      originalFilingExcerpt: `Units detected across Accounts filings: ${distinctUnits.join(', ')}.`,
      detectionExplanation: 'Inspected the "unit" field across all unique Accounts filings.',
      handlingDecision:
        'Converted every monetary value to INR (1 lakh = 1,00,000 INR; 1 crore = 1,00,00,000 INR) before performing any calculation or comparison.',
      affectsFinancialCalculations: true,
    });
  }

  // 9. Invalid dates, missing financial values, and unknown/missing units
  const invalidDateFilings = filings.filter((f) => !f.filed.isValid);
  if (invalidDateFilings.length > 0) {
    issues.push({
      id: 'ISSUE-INVALID-DATES',
      code: 'INVALID_DATES',
      title: `${invalidDateFilings.length} filing(s) have invalid or missing dates`,
      description: 'One or more records could not be parsed as a valid calendar date in YYYY-MM-DD or DD/MM/YYYY format.',
      severity: 'high',
      category: 'validation',
      affectedFilingIds: invalidDateFilings.map((f) => f.id),
      affectedFinancialYears: Array.from(
        new Set(invalidDateFilings.map((f) => f.financialYear).filter((fy): fy is string => Boolean(fy))),
      ),
      factSummary: invalidDateFilings
        .map((f) => `${f.id}: "${f.filed.original ?? 'missing'}" (${f.filed.error ?? 'invalid'})`)
        .join('; '),
      possibleExplanations: ['Typographical error or unsupported date format in the input JSON.'],
      originalFilingExcerpt: invalidDateFilings
        .map((f) => `${f.id}: filed "${f.filed.original ?? 'missing'}"`)
        .join('; '),
      detectionExplanation:
        'Validated each date against real Gregorian calendar rules (including leap years).',
      handlingDecision:
        'Kept affected records visible with "Unknown date" without crashing or fabricating dates.',
      affectsFinancialCalculations: false,
    });
  }

  const badAmountFilings = filings.filter(
    (f) =>
      f.knownForm === 'Accounts' &&
      !f.isDuplicateCopy &&
      ((f.revenue !== null && !f.revenue.isValid) || (f.profit !== null && !f.profit.isValid)),
  );
  if (badAmountFilings.length > 0) {
    const hasUnitIssue = badAmountFilings.some(
      (f) =>
        (f.revenue && f.revenue.normalizedUnit === null) ||
        (f.profit && f.profit.normalizedUnit === null),
    );
    issues.push({
      id: 'ISSUE-INVALID-ACCOUNTS-VALUES',
      code: hasUnitIssue ? 'UNKNOWN_OR_MISSING_UNIT' : 'MISSING_FINANCIAL_VALUES',
      title: hasUnitIssue
        ? 'Accounts filing(s) with missing or unknown unit'
        : 'Accounts filing(s) with missing or invalid values',
      description: `${badAmountFilings.length} Accounts filing(s) contain missing/invalid numeric figures or unrecognized units.`,
      severity: 'high',
      category: 'validation',
      affectedFilingIds: badAmountFilings.map((f) => f.id),
      affectedFinancialYears: Array.from(
        new Set(badAmountFilings.map((f) => f.financialYear).filter((fy): fy is string => Boolean(fy))),
      ),
      factSummary: badAmountFilings
        .map(
          (f) =>
            `${f.id} (${f.financialYear ?? 'n/a'}): ${[f.revenue?.error, f.profit?.error]
              .filter(Boolean)
              .join(', ')}`,
        )
        .join('; '),
      possibleExplanations: ['Incomplete export or non-standard unit label in the source dataset.'],
      originalFilingExcerpt: badAmountFilings
        .map(
          (f) =>
            `${f.id}: unit="${f.unitRaw ?? 'missing'}", rev=${String(f.rawRecord.revenue)}, profit=${String(f.rawRecord.profit)}`,
        )
        .join('; '),
      detectionExplanation:
        'Checked that every Accounts filing supplies finite numeric values and a known unit (rupees, lakhs, or crores).',
      handlingDecision:
        'Stored invalid/unknown values as null — never coerced to zero — and excluded them from numeric calculations.',
      affectsFinancialCalculations: true,
    });
  }

  // 10. Missing Annual return records (helpful informational note for CAs/lawyers)
  const yearsWithAnnualReturn = financialYears.filter((fy) => fy.annualReturnFiling);
  const yearsMissingAnnualReturn = financialYears.filter(
    (fy) => !fy.annualReturnFiling,
  );
  if (yearsMissingAnnualReturn.length > 0 && yearsWithAnnualReturn.length > 0) {
    const shareholderTransitions: string[] = [];
    for (let i = 1; i < yearsWithAnnualReturn.length; i += 1) {
      const prev = yearsWithAnnualReturn[i - 1];
      const curr = yearsWithAnnualReturn[i];
      const prevCount = prev.annualReturnFiling?.shareholders;
      const currCount = curr.annualReturnFiling?.shareholders;
      if (
        curr.startYear > prev.startYear + 1 &&
        prevCount !== null &&
        prevCount !== undefined &&
        currCount !== null &&
        currCount !== undefined &&
        prevCount !== currCount
      ) {
        shareholderTransitions.push(
          `Shareholder count changed from ${prevCount} (FY ${prev.financialYear}) to ${currCount} (FY ${curr.financialYear}) with no intervening annual returns.`,
        );
      }
    }

    issues.push({
      id: 'ISSUE-MISSING-ANNUAL-RETURNS',
      code: 'SPARSE_ANNUAL_RETURNS',
      title: `Annual returns absent for ${yearsMissingAnnualReturn.length} of ${financialYears.length} financial years`,
      description: `The dataset includes Annual return filings for only ${yearsWithAnnualReturn.length} financial years (${yearsWithAnnualReturn
        .map((fy) => fy.financialYear)
        .join(', ')}).`,
      severity: 'informational',
      category: 'completeness',
      affectedFilingIds: [],
      affectedFinancialYears: yearsMissingAnnualReturn.map((fy) => fy.financialYear),
      factSummary: [
        `No Annual return record is present for: ${yearsMissingAnnualReturn.map((fy) => fy.financialYear).join(', ')}.`,
        ...shareholderTransitions,
      ].join(' '),
      possibleExplanations: [
        'This sample export may intentionally omit routine filings; absence here does not prove non-filing with the MCA.',
      ],
      originalFilingExcerpt: `Present Annual returns: ${financialYears
        .filter((fy) => fy.annualReturnFiling)
        .map((fy) => `${fy.annualReturnFiling!.id} (${fy.financialYear})`)
        .join(', ')}.`,
      detectionExplanation:
        'Cross-checked Annual return filings against the full financial year range.',
      handlingDecision:
        'Only displayed confirmed shareholder counts from present filings without assuming unchanged counts in missing years.',
      affectsFinancialCalculations: false,
    });
  }

  // 11. Schema warnings (skipped malformed array items)
  if (schemaWarnings.length > 0) {
    issues.push({
      id: 'ISSUE-SCHEMA-WARNINGS',
      code: 'SCHEMA_WARNINGS',
      title: `${schemaWarnings.length} malformed filing entr${schemaWarnings.length === 1 ? 'y' : 'ies'} skipped`,
      description: 'Some entries in the filings array did not conform to the expected object format.',
      severity: 'medium',
      category: 'validation',
      affectedFilingIds: [],
      affectedFinancialYears: [],
      factSummary: schemaWarnings.join(' '),
      possibleExplanations: ['Corrupted or partially exported JSON rows.'],
      originalFilingExcerpt: schemaWarnings.join(' | '),
      detectionExplanation: 'Validated each element of the raw filings array before normalization.',
      handlingDecision: 'Skipped non-object entries safely so valid filings could still render.',
      affectsFinancialCalculations: false,
    });
  }

  // Sort deterministically: severity first, then issue ID
  return issues.sort((a, b) => {
    const rankDiff = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
    if (rankDiff !== 0) return rankDiff;
    return a.id.localeCompare(b.id);
  });
}

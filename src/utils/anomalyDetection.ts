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
  formatPercentageShort,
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
      title: `Two different filings share ID ${group.filingId}`,
      description: `Filing ID ${group.filingId} appears ${group.sourceIndices.length} times, but the records do not match each other. One may have been overwritten or mislabelled.`,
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
        'We grouped records by filing ID and compared their contents after standardising dates and amounts.',
      handlingDecision:
        'We kept every conflicting record separate and did not merge or guess between them. Check the original MCA documents for this filing ID.',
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
      title: `The same filing appears twice (${dup.filingId})`,
      description: `Filing ${dup.filingId}${dup.financialYear ? ` for FY ${dup.financialYear}` : ''} appears ${dup.allSourceIndices.length} times with identical revenue and profit. Only the way the date is written differs.`,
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
        'We compared every filing after converting dates and amounts to the same format, and found two identical records.',
      handlingDecision:
        'We counted this year once so revenue and profit are not doubled. Both original entries are kept in the data for reference.',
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
        ? `Accounts for FY ${rev.financialYear} were revised`
        : `More than one accounts filing for FY ${rev.financialYear}`,
      description: isExplicit
        ? `An original accounts filing (${cmp?.originalFilingId ?? rev.supersededFilingIds.join(', ')}) was replaced by a later filing marked "Revised" (${rev.selectedFilingId}). The revised figures are used in this story.`
        : `FY ${rev.financialYear} has more than one accounts filing and none is marked "Revised". We used the latest filing (${rev.selectedFilingId}).`,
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
        'We checked whether a year had more than one accounts filing, and preferred a filing marked "Revised" when one existed.',
      handlingDecision: isExplicit
        ? `We used the revised filing (${rev.selectedFilingId}) for FY ${rev.financialYear} and kept the original for comparison. The two were never added together.`
        : `We used the latest filing (${rev.selectedFilingId}) for FY ${rev.financialYear} and kept the earlier one for comparison. The two were never added together.`,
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
      title: `No accounts filing for FY ${fy.financialYear}`,
      description: `The file has no financial statement for FY ${fy.financialYear}, so this year is a gap in the timeline and charts.`,
      severity: 'medium',
      category: 'completeness',
      affectedFilingIds: [],
      affectedFinancialYears: [fy.financialYear],
      factSummary: `FY ${fy.financialYear} falls between FY ${financialYears[0]?.financialYear ?? ''} and FY ${financialYears[financialYears.length - 1]?.financialYear ?? ''}, with no accounts record.`,
      possibleExplanations: [
        'The filing may be missing from this file, or it may have been filed late.',
        'The company may have had an extension or a pending filing for that year.',
      ],
      originalFilingExcerpt: `No accounts record with financial_year = "${fy.financialYear}" found.`,
      detectionExplanation:
        'We listed every financial year from incorporation to the latest accounts filing and looked for years with no accounts record.',
      handlingDecision: `We left FY ${fy.financialYear} blank. We did not treat it as zero sales, estimate a figure, or calculate growth across the gap.`,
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
      title: `Loan marked repaid ${daysEarly} days before it was registered`,
      description: `The ${formatInrCompact(loan.amountInr)} loan from ${loan.lender} has a repayment date of ${formatDisplayDate(loan.repaidFiling.filed.iso, 'long')}, but the registration filing is dated ${formatDisplayDate(loan.registeredFiling.filed.iso, 'long')}. One of the two dates is likely wrong.`,
      severity: 'high',
      category: 'chronology',
      affectedFilingIds: [loan.registeredFiling.id, loan.repaidFiling.id],
      affectedFinancialYears: [],
      factSummary: `Loan registered (${loan.registeredFiling.id}) is dated ${formatDisplayDate(loan.registeredFiling.filed.iso, 'long')}, whereas Loan repaid (${loan.repaidFiling.id}) for the same lender (${loan.lender}) and amount (${formatInrCompact(loan.amountInr)}) is dated ${formatDisplayDate(loan.repaidFiling.filed.iso, 'long')} — ${daysEarly} days earlier.`,
      possibleExplanations: [
        'One of the dates may have been entered with the wrong year in the source records.',
        'They could be different loans of the same amount from the same lender — the data has no charge ID to tell them apart.',
      ],
      originalFilingExcerpt: `${loan.registeredFiling.id} ("Loan registered"): filed ${loan.registeredFiling.filed.original}, lender "${loan.lender}", amount_inr ${loan.registeredFiling.loanAmount?.originalValue ?? 'n/a'}. ${loan.repaidFiling.id} ("Loan repaid"): filed ${loan.repaidFiling.filed.original}, lender "${loan.lender}", amount_inr ${loan.repaidFiling.loanAmount?.originalValue ?? 'n/a'}.`,
      detectionExplanation:
        'We matched loan registration and repayment records by lender and amount, then compared their dates.',
      handlingDecision:
        'We showed both dates exactly as filed and flagged the conflict in the timeline and data notes. We did not change either date or guess which one is correct.',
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
        description: `The accounts filing (${fy.selectedFiling.id}) reports revenue of ${formatInrCompact(fy.revenueInr)}. Sales cannot normally be negative, so this needs checking.`,
        severity: 'high',
        category: 'financial_anomaly',
        affectedFilingIds: [fy.selectedFiling.id],
        affectedFinancialYears: [fy.financialYear],
        factSummary: `Reported revenue is ${formatInrExact(fy.revenueInr)} (${formatOriginalAmount(fy.selectedFiling.revenue)}).`,
        possibleExplanations: [
          'Sign error during data entry or credit note adjustments exceeding gross sales.',
        ],
        originalFilingExcerpt: `${fy.selectedFiling.id}: revenue ${formatOriginalAmount(fy.selectedFiling.revenue)}, unit "${fy.originalUnit ?? 'missing'}".`,
        detectionExplanation: 'We checked every reported revenue value for amounts below zero.',
        handlingDecision: 'We kept the reported figure and flagged it for checking.',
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
        'Sales may really have fallen this sharply, though the steady profit margin makes that less likely.',
        `The unit in the FY ${fy.financialYear} filing ("${fy.originalUnit ?? 'unknown'}") may be on the wrong scale — check it against the signed statement.`,
      ];

      if (marginStable) {
        explanations.push(
          `Profit margin barely moved (${formatPercentage(prevFy.profitMarginPct)} in FY ${prevFy.financialYear} to ${formatPercentage(fy.profitMarginPct)} in FY ${fy.financialYear}).`,
        );
      }
      if (possibleNext && nextFy) {
        explanations.push(
          `FY ${nextFy.financialYear} rebounds to ${formatInrCompact(nextFy.revenueInr)}, which also points to a one-year error.`,
        );
      }

      const marginStableSentence = marginStable
        ? ` Profit margin barely moved (${formatPercentage(prevFy.profitMarginPct)} to ${formatPercentage(fy.profitMarginPct)}), which is unusual when sales fall that sharply.`
        : '';

      issues.push({
        id: `ISSUE-REV-DECLINE-${fy.financialYear}`,
        code: 'SUSPICIOUS_REVENUE_DECLINE',
        title: `Revenue fell ${Math.abs(fy.yoyRevenueGrowthPct).toFixed(1)}% in FY ${fy.financialYear} — an unusual drop`,
        description: `Reported revenue fell from ${formatInrCompact(prevFy.revenueInr)} in FY ${prevFy.financialYear} to ${formatInrCompact(fy.revenueInr)} in FY ${fy.financialYear}.${marginStableSentence}`,
        severity: 'high',
        category: 'financial_anomaly',
        affectedFilingIds: [prevFy.selectedFiling.id, fy.selectedFiling.id],
        affectedFinancialYears: [prevFy.financialYear, fy.financialYear],
        factSummary: `Normalized revenue dropped by ${formatInrCompact(Math.abs(fy.yoyRevenueChangeInr ?? 0))} (${formatPercentage(fy.yoyRevenueGrowthPct, { signed: true })}) from FY ${prevFy.financialYear} (${formatInrCompact(prevFy.revenueInr)}, reported in ${prevFy.originalUnit}) to FY ${fy.financialYear} (${formatInrCompact(fy.revenueInr)}, reported in ${fy.originalUnit}). Profit also moved from ${formatInrCompact(prevFy.profitInr)} to ${formatInrCompact(fy.profitInr)}.`,
        possibleExplanations: explanations,
        originalFilingExcerpt: `${prevFy.selectedFiling.id} (FY ${prevFy.financialYear}): rev ${formatOriginalAmount(prevFy.selectedFiling.revenue)}, profit ${formatOriginalAmount(prevFy.selectedFiling.profit)}. ${fy.selectedFiling.id} (FY ${fy.financialYear}): rev ${formatOriginalAmount(fy.selectedFiling.revenue)}, profit ${formatOriginalAmount(fy.selectedFiling.profit)}.`,
        detectionExplanation: `We compared each year\u2019s revenue with the year before and flagged any fall of ${Math.abs(REVENUE_DECLINE_ALERT_PCT)}% or more.`,
        handlingDecision:
          'We kept the figure exactly as filed and marked it for checking. We did not "correct" it or change its unit.',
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
        title: priorDroppedSharply
          ? `Revenue jumped ${formatPercentageShort(fy.yoyRevenueGrowthPct)} in FY ${fy.financialYear} — a rebound from a very low base`
          : `Revenue jumped ${formatPercentageShort(fy.yoyRevenueGrowthPct)} in FY ${fy.financialYear} — check this is real growth`,
        description: `Reported revenue rose from ${formatInrCompact(prevFy.revenueInr)} in FY ${prevFy.financialYear} to ${formatInrCompact(fy.revenueInr)} in FY ${fy.financialYear}.`,
        severity: priorDroppedSharply ? 'high' : 'medium',
        category: 'financial_anomaly',
        affectedFilingIds: [prevFy.selectedFiling.id, fy.selectedFiling.id],
        affectedFinancialYears: [prevFy.financialYear, fy.financialYear],
        factSummary: `Normalized revenue increased by ${formatSignedInrCompact(fy.yoyRevenueChangeInr)} (${formatPercentage(fy.yoyRevenueGrowthPct, { signed: true })}) versus FY ${prevFy.financialYear}.`,
        possibleExplanations: priorDroppedSharply
          ? [
              `Almost all of this jump comes from how small the FY ${prevFy.financialYear} figure is (${formatInrCompact(prevFy.revenueInr)}).`,
              'If that earlier figure turns out to be a unit or data error, the real growth rate would look very different.',
            ]
          : [
              'A major expansion, acquisition, or a very low prior-year base could explain this.',
              'A unit may be wrong in either the current or the earlier filing.',
            ],
        originalFilingExcerpt: `${prevFy.selectedFiling.id} (FY ${prevFy.financialYear}): rev ${formatOriginalAmount(prevFy.selectedFiling.revenue)}. ${fy.selectedFiling.id} (FY ${fy.financialYear}): rev ${formatOriginalAmount(fy.selectedFiling.revenue)}.`,
        detectionExplanation: `We compared each year\u2019s revenue with the year before and flagged any rise of ${REVENUE_SURGE_ALERT_PCT.toLocaleString('en-IN')}% or more.`,
        handlingDecision:
          'We showed the filed figures, but flagged the growth rate so it is not read as ordinary sales growth.',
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
          title: `Profit margin swung sharply in FY ${fy.financialYear}`,
          description: `Profit margin moved from ${formatPercentage(prevFy.profitMarginPct)} in FY ${prevFy.financialYear} to ${formatPercentage(fy.profitMarginPct)} in FY ${fy.financialYear} — a change of ${Math.abs(marginSwingPp).toFixed(2)} percentage points.`,
          severity: 'medium',
          category: 'financial_anomaly',
          affectedFilingIds: [prevFy.selectedFiling.id, fy.selectedFiling.id],
          affectedFinancialYears: [prevFy.financialYear, fy.financialYear],
          factSummary: `Margin shifted from ${formatPercentage(prevFy.profitMarginPct)} in FY ${prevFy.financialYear} to ${formatPercentage(fy.profitMarginPct)} in FY ${fy.financialYear}.`,
          possibleExplanations: [
            'One-off income, a write-off, restructuring costs, or a big change in operating costs could cause this.',
          ],
          originalFilingExcerpt: `${prevFy.selectedFiling.id}: profit ${formatOriginalAmount(prevFy.selectedFiling.profit)} / rev ${formatOriginalAmount(prevFy.selectedFiling.revenue)}. ${fy.selectedFiling.id}: profit ${formatOriginalAmount(fy.selectedFiling.profit)} / rev ${formatOriginalAmount(fy.selectedFiling.revenue)}.`,
          detectionExplanation: `We flagged margin changes of ${MARGIN_SWING_ALERT_PP} percentage points or more between back-to-back years.`,
          handlingDecision: 'We showed the calculated margin and flagged it for a closer look.',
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
        title: 'First year was only a partial year',
        description: `The company was incorporated on ${formatDisplayDate(incorporationDateIso, 'long')}, so FY ${prevFy.financialYear} covers less than a full year. The ${formatPercentage(fy.yoyRevenueGrowthPct)} revenue growth in FY ${fy.financialYear} largely reflects that short first year.`,
        severity: 'informational',
        category: 'context',
        affectedFilingIds: [prevFy.selectedFiling.id, fy.selectedFiling.id],
        affectedFinancialYears: [prevFy.financialYear, fy.financialYear],
        factSummary: `The company was incorporated on ${formatDisplayDate(incorporationDateIso, 'long')}, so FY ${prevFy.financialYear} covered less than a full 12-month operating period. Revenue grew from ${formatInrCompact(prevFy.revenueInr)} to ${formatInrCompact(fy.revenueInr)}.`,
        possibleExplanations: [
          'A first full year naturally looks much bigger when compared with a part-year start.',
        ],
        originalFilingExcerpt: `${prevFy.selectedFiling.id} (FY ${prevFy.financialYear}): ${formatOriginalAmount(prevFy.selectedFiling.revenue)} → ${fy.selectedFiling.id} (FY ${fy.financialYear}): ${formatOriginalAmount(fy.selectedFiling.revenue)}.`,
        detectionExplanation:
          'We checked the incorporation date before treating very high early growth as unusual.',
        handlingDecision:
          'We kept the growth figure and added this note so it is read correctly.',
        affectsFinancialCalculations: false,
      });
    }

    // 6f. Net loss reported (informational — business outcome, NOT an error)
    if (fy.profitInr !== null && fy.profitInr < 0) {
      issues.push({
        id: `ISSUE-NEG-PROFIT-${fy.financialYear}`,
        code: 'NEGATIVE_PROFIT',
        title: `A net loss was reported in FY ${fy.financialYear}`,
        description: `The company reported a loss of ${formatInrCompact(Math.abs(fy.profitInr))} on revenue of ${formatInrCompact(fy.revenueInr)}. A loss is a business result, not a data error.`,
        severity: 'informational',
        category: 'context',
        affectedFilingIds: [fy.selectedFiling.id],
        affectedFinancialYears: [fy.financialYear],
        factSummary: `Reported profit is ${formatInrCompact(fy.profitInr)} (${formatInrExact(fy.profitInr)}) for FY ${fy.financialYear}.`,
        possibleExplanations: [
          fy.isPartialYear
            ? 'Startup and incorporation costs often produce a loss in a first partial year.'
            : 'Lower sales, higher costs, or a difficult year can produce a loss.',
        ],
        originalFilingExcerpt: `${fy.selectedFiling.id} (FY ${fy.financialYear}): revenue ${formatOriginalAmount(fy.selectedFiling.revenue)}, profit ${formatOriginalAmount(fy.selectedFiling.profit)}.`,
        detectionExplanation: 'We looked for accounts filings where profit was below zero.',
        handlingDecision:
          'We show the loss clearly on the cards and charts. It is not an error and has not been adjusted.',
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
      title: 'Dates are written in two different formats',
      description: `${nonIsoFilings.length} filing${nonIsoFilings.length === 1 ? '' : 's'} use DD/MM/YYYY while the rest use YYYY-MM-DD.`,
      severity: 'low',
      category: 'formatting',
      affectedFilingIds: Array.from(new Set(nonIsoFilings.map((f) => f.id))),
      affectedFinancialYears: Array.from(
        new Set(nonIsoFilings.map((f) => f.financialYear).filter((fy): fy is string => Boolean(fy))),
      ),
      factSummary: `Non-ISO filing dates found: ${nonIsoFilings.map((f) => `${f.id} ("${f.filed.original}" → "${f.filed.iso}")`).join(', ')}.`,
      possibleExplanations: [
        'Different source forms or manual data entry can produce dates in two formats.',
      ],
      originalFilingExcerpt: nonIsoFilings
        .map((f) => `${f.id} [entry #${f.sourceIndex + 1}]: filed "${f.filed.original}"`)
        .join('; '),
      detectionExplanation:
        'We read every date strictly and recorded which format each one used.',
      handlingDecision:
        'We converted valid dates to one standard order for sorting and matching. The original text is kept.',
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
      title: 'Financial figures use different units across years',
      description: `Accounts filings switch between ${distinctUnits.join(', ')}. The raw numbers cannot be compared directly until they are converted to the same unit.`,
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
        'Companies often switch from reporting in exact rupees to lakhs or crores as they grow.',
      ],
      originalFilingExcerpt: `Units detected across Accounts filings: ${distinctUnits.join(', ')}.`,
      detectionExplanation: 'We checked the "unit" field on every accounts filing.',
      handlingDecision:
        'We converted every amount to rupees (1 lakh = 1,00,000; 1 crore = 1,00,00,000) before any comparison or calculation.',
      affectsFinancialCalculations: true,
    });
  }

  // 9. Invalid dates, missing financial values, and unknown/missing units
  const invalidDateFilings = filings.filter((f) => !f.filed.isValid);
  if (invalidDateFilings.length > 0) {
    issues.push({
      id: 'ISSUE-INVALID-DATES',
      code: 'INVALID_DATES',
      title: `${invalidDateFilings.length} filing${invalidDateFilings.length === 1 ? '' : 's'} with an invalid or missing date`,
      description: 'These records do not have a readable calendar date in YYYY-MM-DD or DD/MM/YYYY format.',
      severity: 'high',
      category: 'validation',
      affectedFilingIds: invalidDateFilings.map((f) => f.id),
      affectedFinancialYears: Array.from(
        new Set(invalidDateFilings.map((f) => f.financialYear).filter((fy): fy is string => Boolean(fy))),
      ),
      factSummary: invalidDateFilings
        .map((f) => `${f.id}: "${f.filed.original ?? 'missing'}" (${f.filed.error ?? 'invalid'})`)
        .join('; '),
      possibleExplanations: ['A typo or an unsupported date format in the source file.'],
      originalFilingExcerpt: invalidDateFilings
        .map((f) => `${f.id}: filed "${f.filed.original ?? 'missing'}"`)
        .join('; '),
      detectionExplanation:
        'We checked each date against the real calendar, including leap years.',
      handlingDecision:
        'We kept these records visible as "Unknown date" without guessing a date.',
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
        ? 'An accounts filing is missing a valid unit'
        : 'An accounts filing has missing or invalid figures',
      description: `${badAmountFilings.length} accounts filing${badAmountFilings.length === 1 ? '' : 's'} are missing numbers or use a unit other than rupees, lakhs or crores.`,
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
      possibleExplanations: ['An incomplete record or a non-standard unit name in the source file.'],
      originalFilingExcerpt: badAmountFilings
        .map(
          (f) =>
            `${f.id}: unit="${f.unitRaw ?? 'missing'}", rev=${String(f.rawRecord.revenue)}, profit=${String(f.rawRecord.profit)}`,
        )
        .join('; '),
      detectionExplanation:
        'We checked that every accounts filing has a number and a unit we recognise (rupees, lakhs or crores).',
      handlingDecision:
        'We stored those figures as blank — never as zero — and left them out of the calculations.',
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
      title: `Annual returns are present for only ${yearsWithAnnualReturn.length} of ${financialYears.length} years`,
      description: `Annual return filings exist for ${yearsWithAnnualReturn.map((fy) => `FY ${fy.financialYear}`).join(', ')} only.`,
      severity: 'informational',
      category: 'completeness',
      affectedFilingIds: [],
      affectedFinancialYears: yearsMissingAnnualReturn.map((fy) => fy.financialYear),
      factSummary: [
        `No Annual return record is present for: ${yearsMissingAnnualReturn.map((fy) => fy.financialYear).join(', ')}.`,
        ...shareholderTransitions,
      ].join(' '),
      possibleExplanations: [
        'This file may not include every routine filing. A missing return here does not prove the company did not file it.',
      ],
      originalFilingExcerpt: `Present Annual returns: ${financialYears
        .filter((fy) => fy.annualReturnFiling)
        .map((fy) => `${fy.annualReturnFiling!.id} (${fy.financialYear})`)
        .join(', ')}.`,
      detectionExplanation:
        'We checked every financial year for an annual return filing.',
      handlingDecision:
        'We show shareholder counts only where a filing exists. We do not assume the count stayed the same in other years.',
      affectsFinancialCalculations: false,
    });
  }

  // 11. Schema warnings (skipped malformed array items)
  if (schemaWarnings.length > 0) {
    issues.push({
      id: 'ISSUE-SCHEMA-WARNINGS',
      code: 'SCHEMA_WARNINGS',
      title: `${schemaWarnings.length} unreadable filing entr${schemaWarnings.length === 1 ? 'y was' : 'ies were'} skipped`,
      description: 'Some entries in the filings list could not be read as filing records.',
      severity: 'medium',
      category: 'validation',
      affectedFilingIds: [],
      affectedFinancialYears: [],
      factSummary: schemaWarnings.join(' '),
      possibleExplanations: ['A damaged or incomplete export in the source file.'],
      originalFilingExcerpt: schemaWarnings.join(' | '),
      detectionExplanation: 'We checked each item in the filings list before reading it.',
      handlingDecision: 'We skipped only the unreadable entries; all valid filings are still shown.',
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

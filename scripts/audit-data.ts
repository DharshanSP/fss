import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { processFilingsDataset } from '../src/utils/financials.ts';
import {
  formatInrCompact,
  formatInrExact,
  formatPercentage,
  formatSignedInrCompact,
} from '../src/utils/formatters.ts';

const rawPath = resolve(process.cwd(), 'public', 'filings.json');
const rawText = readFileSync(rawPath, 'utf-8');
const rawJson = JSON.parse(rawText) as unknown;

const result = processFilingsDataset(rawJson);

console.log('=== DATASET OVERVIEW ===');
console.log({
  status: result.status,
  company: result.company?.name,
  classification: result.company?.classification,
  incorporationDate: result.company?.incorporationDateDisplay,
  initialCapital: formatInrCompact(result.company?.initialCapitalInr ?? null),
  initialDirectors: result.company?.initialDirectors,
  activeDirectors: result.company?.activeDirectors,
  latestShareholders: result.company?.totalShareholdersLatest,
  rawFilingCount: result.rawFilingCount,
  uniqueFilingCount: result.uniqueFilingCount,
  reportedYearsCount: result.financialSummary.reportedYearsCount,
  missingFinancialYears: result.financialSummary.missingFinancialYears,
});

console.log('\n=== NORMALIZED FINANCIAL YEARS ===');
for (const fy of result.financialYears) {
  console.log({
    fy: fy.financialYear,
    filingId: fy.selectedFiling?.id ?? 'MISSING',
    filedIso: fy.selectedFiling?.filed.iso ?? null,
    isMissing: fy.isMissing,
    isRevised: fy.isRevised,
    hasDuplicateMerged: fy.hasDuplicateSource,
    rawUnit: fy.originalUnit,
    rawRev: fy.originalRevenueRaw,
    rawProfit: fy.originalProfitRaw,
    revenueInr: fy.revenueInr,
    revenueDisplay: formatInrCompact(fy.revenueInr),
    profitInr: fy.profitInr,
    profitDisplay: formatInrCompact(fy.profitInr),
    marginPct: formatPercentage(fy.profitMarginPct),
    yoyRevGrowthPct: formatPercentage(fy.yoyRevenueGrowthPct, { signed: true }),
    yoyRevStatus: fy.yoyRevenueComparisonStatus,
    yoyProfitDelta: formatSignedInrCompact(fy.yoyProfitChangeInr),
    yoyProfitPct: formatPercentage(fy.yoyProfitChangePct, { signed: true }),
    yoyProfitStatus: fy.yoyProfitComparisonStatus,
    cumulativeRevExact: formatInrExact(fy.cumulativeRevenueInr),
  });
}

console.log('\n=== DUPLICATE GROUPS ===');
console.log(JSON.stringify(result.duplicateGroups, null, 2));

console.log('\n=== CONFLICTING ID GROUPS ===');
console.log(JSON.stringify(result.conflictingIdGroups, null, 2));

console.log('\n=== REVISION GROUPS ===');
console.log(JSON.stringify(result.revisionGroups, null, 2));

console.log('\n=== LOAN PAIRS ===');
console.log(
  result.loans.map((l) => ({
    lender: l.lender,
    amount: formatInrCompact(l.amountInr),
    registered: l.registeredFiling
      ? `${l.registeredFiling.id} (${l.registeredFiling.filed.iso})`
      : null,
    repaid: l.repaidFiling
      ? `${l.repaidFiling.id} (${l.repaidFiling.filed.iso})`
      : null,
    daysDiff: l.daysBetweenRegistrationAndRepayment,
    conflict: l.hasChronologyConflict,
  })),
);

console.log('\n=== DETECTED ANOMALIES ===');
console.log('Counts:', result.issueCounts);
for (const issue of result.issues) {
  console.log(
    `[${issue.severity.toUpperCase()}] ${issue.code} | ${issue.id} | affectsCalc=${issue.affectsFinancialCalculations} | filings=[${issue.affectedFilingIds.join(', ')}] | FYs=[${issue.affectedFinancialYears.join(', ')}]`,
  );
  console.log(`  Title: ${issue.title}`);
  console.log(`  Fact: ${issue.factSummary}`);
  console.log(`  Handling: ${issue.handlingDecision}`);
}

console.log('\n=== CHRONOLOGICAL TIMELINE EVENTS ===');
for (const evt of result.events) {
  console.log(
    `${evt.dateIso ?? 'UNKNOWN'} | [${evt.category}] ${evt.title} | IDs: ${evt.filingIds.join(', ')} | conflict=${evt.isChronologyConflict} | revised=${evt.isRevised} | dedup=${evt.isDeduplicated}`,
  );
}

console.log('\n=== INDEPENDENT ARITHMETIC CHECK ===');
const manual = [
  { fy: '2016-17', rev: 1840000 * 1, prof: -310000 * 1 },
  { fy: '2017-18', rev: 96.4 * 100000, prof: 4.1 * 100000 },
  { fy: '2018-19', rev: 214.7 * 100000, prof: 18.2 * 100000 },
  { fy: '2019-20', rev: 198.3 * 100000, prof: -22.6 * 100000 },
  { fy: '2021-22', rev: 412.9 * 100000, prof: 29.8 * 100000 }, // Revised S1171
  { fy: '2022-23', rev: 6.38 * 10000000, prof: 0.54 * 10000000 },
  { fy: '2023-24', rev: 8.91 * 100000, prof: 0.77 * 100000 },
  { fy: '2024-25', rev: 1124.6 * 100000, prof: 102.3 * 100000 },
];
const manualCumulative = manual.reduce((sum, r) => sum + r.rev, 0);
console.log({
  manualCumulativeInr: manualCumulative,
  engineCumulativeInr: result.financialSummary.cumulativeReportedRevenueInr,
  matches: manualCumulative === result.financialSummary.cumulativeReportedRevenueInr,
  manualSumProfit: manual.reduce((sum, r) => sum + r.prof, 0),
});

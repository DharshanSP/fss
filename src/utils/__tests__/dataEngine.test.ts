import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildFinancialYearRange,
  diffDays,
  normalizeDate,
  parseFinancialYearStart,
} from '../dateUtils.ts';
import {
  formatInrCompact,
  formatInrExact,
  normalizeAmountToInr,
} from '../formatters.ts';
import { processFilingsDataset } from '../financials.ts';
import { parseJsonSafely } from '../normalize.ts';

function loadActualDataset(): unknown {
  const filePath = resolve(process.cwd(), 'public', 'filings.json');
  const rawText = readFileSync(filePath, 'utf-8');
  const parsed = parseJsonSafely(rawText);
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.data;
}

describe('unit normalization and Indian formatting', () => {
  it('converts rupees, lakhs, and crores accurately to INR', () => {
    expect(normalizeAmountToInr(1840000, 'rupees').inr).toBe(1_840_000);
    expect(normalizeAmountToInr(96.4, 'lakhs').inr).toBe(9_640_000);
    expect(normalizeAmountToInr(402.9, 'lakhs').inr).toBe(40_290_000);
    expect(normalizeAmountToInr(6.38, 'crores').inr).toBe(63_800_000);
    expect(normalizeAmountToInr(0.54, 'crores').inr).toBe(5_400_000);
    expect(normalizeAmountToInr(-22.6, 'lakhs').inr).toBe(-2_260_000);
    expect(normalizeAmountToInr(8.91, 'lakhs').inr).toBe(891_000);
    expect(normalizeAmountToInr(0.77, 'lakhs').inr).toBe(77_000);
  });

  it('rejects unknown units and invalid numeric values without coercing to zero', () => {
    const unknownUnit = normalizeAmountToInr(10, 'millions');
    expect(unknownUnit.isValid).toBe(false);
    expect(unknownUnit.inr).toBeNull();

    const missingUnit = normalizeAmountToInr(10, undefined);
    expect(missingUnit.isValid).toBe(false);
    expect(missingUnit.inr).toBeNull();

    const badValue = normalizeAmountToInr('abc', 'lakhs');
    expect(badValue.isValid).toBe(false);
    expect(badValue.inr).toBeNull();

    const nanValue = normalizeAmountToInr(Number.NaN, 'crores');
    expect(nanValue.isValid).toBe(false);
    expect(nanValue.inr).toBeNull();
  });

  it('formats Indian currency values cleanly', () => {
    expect(formatInrCompact(1_840_000)).toBe('₹18.40 lakh');
    expect(formatInrCompact(4_500_000)).toBe('₹45 lakh');
    expect(formatInrCompact(11_200_000)).toBe('₹1.12 crore');
    expect(formatInrCompact(12_000_000)).toBe('₹1.20 crore');
    expect(formatInrCompact(112_460_000)).toBe('₹11.25 crore');
    expect(formatInrCompact(77_000)).toBe('₹77,000');
    expect(formatInrCompact(-310_000)).toBe('-₹3.10 lakh');
    expect(formatInrCompact(null)).toBe('Not available');
    expect(formatInrExact(112_460_000)).toBe('₹11,24,60,000');
    expect(formatInrExact(-2_260_000)).toBe('-₹22,60,000');
  });
});

describe('date normalization and financial year helpers', () => {
  it('normalizes ISO and DD/MM/YYYY dates to ISO format while preserving originals', () => {
    const iso = normalizeDate('2019-10-29');
    expect(iso).toEqual({
      original: '2019-10-29',
      iso: '2019-10-29',
      format: 'ISO',
      isValid: true,
    });

    const dmy = normalizeDate('29/10/2019');
    expect(dmy).toEqual({
      original: '29/10/2019',
      iso: '2019-10-29',
      format: 'DMY_SLASH',
      isValid: true,
    });
  });

  it('rejects impossible calendar dates and unsupported formats', () => {
    expect(normalizeDate('2021-02-29').isValid).toBe(false);
    expect(normalizeDate('32/01/2020').isValid).toBe(false);
    expect(normalizeDate('2020-13-01').isValid).toBe(false);
    expect(normalizeDate('Oct 29, 2019').isValid).toBe(false);
    expect(normalizeDate('').isValid).toBe(false);
    expect(normalizeDate(null).isValid).toBe(false);
  });

  it('computes day differences and valid financial year sequences', () => {
    expect(diffDays('2020-01-20', '2019-06-30')).toBe(-204);
    expect(parseFinancialYearStart('2020-21')).toBe(2020);
    expect(parseFinancialYearStart('2020-22')).toBeNull();
    expect(buildFinancialYearRange(2016, 2024)).toHaveLength(9);
  });
});

describe('actual public/filings.json dataset audit', () => {
  const dataset = processFilingsDataset(loadActualDataset());

  it('loads metadata cleanly without inventing absent fields', () => {
    expect(dataset.status).toBe('ready');
    expect(dataset.company?.name).toBe('Tarangini Packaging Private Limited');
    expect(dataset.company?.incorporationDateIso).toBe('2016-07-11');
    expect(dataset.company?.initialCapitalInr).toBe(100_000);
    expect(dataset.company?.initialDirectors).toEqual(['Meera Joshi', 'Arvind Rao']);
    expect(dataset.company?.activeDirectors).toEqual(['Meera Joshi', 'Farah Khan']);
    expect(dataset.company?.totalShareholdersLatest).toBe(5);
    expect(dataset.company?.latestShareholderYear).toBe('2022-23');
    expect(dataset.rawFilingCount).toBe(19);
    expect(dataset.uniqueFilingCount).toBe(18);
  });

  it('detects and deduplicates S1081 while preserving both original records', () => {
    expect(dataset.duplicateGroups).toHaveLength(1);
    const dup = dataset.duplicateGroups[0];
    expect(dup.filingId).toBe('S1081');
    expect(dup.financialYear).toBe('2018-19');
    expect(dup.allSourceIndices).toEqual([6, 7]);
    expect(dup.canonicalSourceIndex).toBe(7);
    expect(dup.duplicateSourceIndices).toEqual([6]);
    expect(dup.originalDates).toEqual(['29/10/2019', '2019-10-29']);

    const s1081Rows = dataset.normalizedFilings.filter((f) => f.id === 'S1081');
    expect(s1081Rows).toHaveLength(2);
    expect(s1081Rows.filter((f) => f.isDuplicateCopy)).toHaveLength(1);
    expect(s1081Rows.filter((f) => !f.isExcludedFromFinancials)).toHaveLength(1);

    const fy1819 = dataset.financialYears.find((y) => y.financialYear === '2018-19')!;
    expect(fy1819.revenueInr).toBe(21_470_000);
    expect(fy1819.profitInr).toBe(1_820_000);
  });

  it('selects revised S1171 over original S1166 for FY 2021-22 without summing', () => {
    expect(dataset.revisionGroups).toHaveLength(1);
    const rev = dataset.revisionGroups[0];
    expect(rev.financialYear).toBe('2021-22');
    expect(rev.selectedFilingId).toBe('S1171');
    expect(rev.supersededFilingIds).toEqual(['S1166']);
    expect(rev.selectionMethod).toBe('explicit_revised_note');
    expect(rev.comparison?.originalRevenueInr).toBe(40_290_000);
    expect(rev.comparison?.revisedRevenueInr).toBe(41_290_000);
    expect(rev.comparison?.revenueDeltaInr).toBe(1_000_000);
    expect(rev.comparison?.originalProfitInr).toBe(3_150_000);
    expect(rev.comparison?.revisedProfitInr).toBe(2_980_000);
    expect(rev.comparison?.profitDeltaInr).toBe(-170_000);

    const fy2122 = dataset.financialYears.find((y) => y.financialYear === '2021-22')!;
    expect(fy2122.revenueInr).toBe(41_290_000);
    expect(fy2122.profitInr).toBe(2_980_000);
    expect(fy2122.isRevised).toBe(true);
  });

  it('includes missing FY 2020-21 as null and does not compute YoY growth across the gap', () => {
    expect(dataset.financialYears).toHaveLength(9);
    const fy2021 = dataset.financialYears.find((y) => y.financialYear === '2020-21')!;
    expect(fy2021.isMissing).toBe(true);
    expect(fy2021.revenueInr).toBeNull();
    expect(fy2021.profitInr).toBeNull();
    expect(fy2021.profitMarginPct).toBeNull();
    expect(fy2021.cumulativeRevenueInr).toBeNull();

    const fy2122 = dataset.financialYears.find((y) => y.financialYear === '2021-22')!;
    expect(fy2122.yoyRevenueGrowthPct).toBeNull();
    expect(fy2122.yoyRevenueComparisonStatus).toBe('missing_previous_year');
    expect(fy2122.yoyProfitChangePct).toBeNull();
    expect(fy2122.yoyProfitComparisonStatus).toBe('missing_previous_year');
  });

  it('computes normalized financial metrics, margins, and loss flags accurately', () => {
    const byFy = new Map(dataset.financialYears.map((y) => [y.financialYear, y]));

    // 2016-17 (partial year, net loss)
    expect(byFy.get('2016-17')!.revenueInr).toBe(1_840_000);
    expect(byFy.get('2016-17')!.profitInr).toBe(-310_000);
    expect(byFy.get('2016-17')!.profitMarginPct).toBeCloseTo(-16.8478, 3);
    expect(byFy.get('2016-17')!.isPartialYear).toBe(true);
    expect(byFy.get('2016-17')!.yoyRevenueComparisonStatus).toBe('first_reported_year');

    // 2017-18 (loss to profit swing -> no misleading % profit change)
    expect(byFy.get('2017-18')!.revenueInr).toBe(9_640_000);
    expect(byFy.get('2017-18')!.yoyRevenueGrowthPct).toBeCloseTo(423.913, 2);
    expect(byFy.get('2017-18')!.yoyProfitComparisonStatus).toBe('swing_loss_to_profit');
    expect(byFy.get('2017-18')!.yoyProfitChangePct).toBeNull();
    expect(byFy.get('2017-18')!.yoyProfitChangeInr).toBe(720_000);

    // 2019-20 (profit to loss swing)
    expect(byFy.get('2019-20')!.revenueInr).toBe(19_830_000);
    expect(byFy.get('2019-20')!.profitInr).toBe(-2_260_000);
    expect(byFy.get('2019-20')!.yoyRevenueGrowthPct).toBeCloseTo(-7.6386, 3);
    expect(byFy.get('2019-20')!.yoyProfitComparisonStatus).toBe('swing_profit_to_loss');

    // 2022-23 vs 2021-22 (uses revised S1171 = 4.129 Cr)
    expect(byFy.get('2022-23')!.revenueInr).toBe(63_800_000);
    expect(byFy.get('2022-23')!.profitInr).toBe(5_400_000);
    expect(byFy.get('2022-23')!.yoyRevenueGrowthPct).toBeCloseTo(54.5168, 3);
    expect(byFy.get('2022-23')!.profitMarginPct).toBeCloseTo(8.4639, 3);

    // 2023-24 suspicious 98.60% decline
    expect(byFy.get('2023-24')!.revenueInr).toBe(891_000);
    expect(byFy.get('2023-24')!.profitInr).toBe(77_000);
    expect(byFy.get('2023-24')!.yoyRevenueGrowthPct).toBeCloseTo(-98.6034, 3);
    expect(byFy.get('2023-24')!.profitMarginPct).toBeCloseTo(8.642, 2);

    // 2024-25 latest year
    expect(byFy.get('2024-25')!.revenueInr).toBe(112_460_000);
    expect(byFy.get('2024-25')!.profitInr).toBe(10_230_000);
    expect(byFy.get('2024-25')!.profitMarginPct).toBeCloseTo(9.0966, 3);
    expect(byFy.get('2024-25')!.yoyRevenueGrowthPct).toBeCloseTo(12521.7733, 2);

    // Cumulative reported revenue (sum of 8 unique primary/revised filings, excluding S1081 duplicate and S1166 original)
    const expectedCumulative =
      1_840_000 +
      9_640_000 +
      21_470_000 +
      19_830_000 +
      41_290_000 +
      63_800_000 +
      891_000 +
      112_460_000;
    expect(dataset.financialSummary.cumulativeReportedRevenueInr).toBe(expectedCumulative);
    expect(dataset.financialSummary.lossYears).toEqual(['2016-17', '2019-20']);
    expect(dataset.financialSummary.missingFinancialYears).toEqual(['2020-21']);
  });

  it('detects all six required anomalies plus coupled 2024-25 rebound', () => {
    const codes = new Set(dataset.issues.map((i) => i.code));
    expect(codes.has('DUPLICATE_FILING')).toBe(true);
    expect(codes.has('REVISED_ACCOUNTS')).toBe(true);
    expect(codes.has('MISSING_FINANCIAL_YEAR')).toBe(true);
    expect(codes.has('SUSPICIOUS_REVENUE_DECLINE')).toBe(true);
    expect(codes.has('LOAN_CHRONOLOGY_CONFLICT')).toBe(true);
    expect(codes.has('INCONSISTENT_DATE_FORMATS')).toBe(true);
    expect(codes.has('UNUSUAL_REVENUE_SURGE')).toBe(true);
    expect(codes.has('CONFLICTING_DUPLICATE_ID')).toBe(false);
    expect(codes.has('INVALID_DATES')).toBe(false);
    expect(codes.has('UNKNOWN_OR_MISSING_UNIT')).toBe(false);
    expect(codes.has('NEGATIVE_REVENUE')).toBe(false);

    // Loan conflict exact check
    const loanConflict = dataset.issues.find((i) => i.code === 'LOAN_CHRONOLOGY_CONFLICT')!;
    expect(loanConflict.severity).toBe('high');
    expect(loanConflict.metadata?.daysEarly).toBe(204);
    expect(loanConflict.affectedFilingIds).toEqual(['S1102', 'S1190']);

    // Suspicious revenue decline exact check
    const dropIssue = dataset.issues.find((i) => i.code === 'SUSPICIOUS_REVENUE_DECLINE')!;
    expect(dropIssue.severity).toBe('high');
    expect(dropIssue.affectedFinancialYears).toEqual(['2022-23', '2023-24']);
  });

  it('builds a chronologically sorted timeline with grouped board transition', () => {
    const dates = dataset.events
      .map((e) => e.dateIso)
      .filter((d): d is string => d !== null);
    const sorted = [...dates].sort((a, b) => a.localeCompare(b));
    expect(dates).toEqual(sorted);

    // Board transition on 2020-12-02 grouped into 1 event with both IDs
    const boardEvt = dataset.events.find((e) => e.dateIso === '2020-12-02')!;
    expect(boardEvt.filingIds.sort()).toEqual(['S1130', 'S1131']);

    // Loan repaid (2019-06-30) appears BEFORE loan registered (2020-01-20) and is flagged
    const repaidIdx = dataset.events.findIndex((e) => e.filingIds.includes('S1190'));
    const regIdx = dataset.events.findIndex((e) => e.filingIds.includes('S1102'));
    expect(repaidIdx).toBeGreaterThanOrEqual(0);
    expect(regIdx).toBeGreaterThan(repaidIdx);
    expect(dataset.events[repaidIdx].isChronologyConflict).toBe(true);
  });
});

describe('malformed, empty, conflicting, and large input handling', () => {
  it('handles missing input, invalid JSON, and invalid schema gracefully', () => {
    expect(processFilingsDataset(null).status).toBe('missing');
    expect(parseJsonSafely('{broken').ok).toBe(false);
    expect(processFilingsDataset({ company: 'X', filings: 'not-array' }).status).toBe(
      'invalid_schema',
    );
    expect(processFilingsDataset({ company: 'Empty Co', filings: [] }).status).toBe(
      'empty_filings',
    );
  });

  it('handles filings with no Accounts records', () => {
    const res = processFilingsDataset({
      company: 'No Accounts Co',
      filings: [
        {
          id: 'N1',
          form: 'Incorporation',
          filed: '2022-01-01',
          directors: ['A'],
          capital_inr: 50000,
        },
      ],
    });
    expect(res.status).toBe('no_accounts');
    expect(res.financialSummary.latestRevenueInr).toBeNull();
  });

  it('detects conflicting duplicate IDs, unknown units, and invalid dates without crashing', () => {
    const res = processFilingsDataset({
      company: 'Broken Data Co',
      filings: [
        {
          id: 'DUP1',
          form: 'Accounts',
          filed: '2023-10-01',
          financial_year: '2022-23',
          unit: 'lakhs',
          revenue: 100,
          profit: 10,
        },
        {
          id: 'DUP1',
          form: 'Accounts',
          filed: '2023-10-01',
          financial_year: '2022-23',
          unit: 'lakhs',
          revenue: 150,
          profit: 15,
        },
        {
          id: 'BAD1',
          form: 'Accounts',
          filed: '32/13/2024',
          financial_year: '2023-24',
          unit: 'millions',
          revenue: 5,
          profit: null,
        },
      ],
    });
    const codes = new Set(res.issues.map((i) => i.code));
    expect(codes.has('CONFLICTING_DUPLICATE_ID')).toBe(true);
    expect(codes.has('INVALID_DATES')).toBe(true);
    expect(codes.has('UNKNOWN_OR_MISSING_UNIT')).toBe(true);
    const bad = res.normalizedFilings.find((f) => f.id === 'BAD1')!;
    expect(bad.revenue?.inr).toBeNull();
    expect(bad.profit?.inr).toBeNull();
  });

  it('processes large filing datasets (500+ entries) deterministically', () => {
    const filings = Array.from({ length: 500 }, (_, i) => ({
      id: `L${1000 + i}`,
      form: 'Annual return',
      filed: `2024-01-${String((i % 28) + 1).padStart(2, '0')}`,
      financial_year: '2022-23',
      shareholders: 2 + (i % 5),
    }));
    const res = processFilingsDataset({ company: 'Large Co', filings });
    expect(res.rawFilingCount).toBe(500);
    expect(res.status).toBe('no_accounts');
  });
});

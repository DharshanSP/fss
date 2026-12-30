import rawFilingsText from '../../../public/filings.json?raw';
import { describe, expect, it } from 'vitest';
import { processFilingsDataset } from '../financials.ts';
import { parseJsonSafely } from '../normalize.ts';
import { buildCompanyStory } from '../story.ts';

function loadActualDataset(): unknown {
  const parsed = parseJsonSafely(rawFilingsText);
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.data;
}

describe('company story builder', () => {
  const dataset = processFilingsDataset(loadActualDataset());
  const story = buildCompanyStory(dataset);

  it('writes a plain-English one-minute brief from the filed data', () => {
    expect(story.brief.lead).toContain('Tarangini Packaging Private Limited');
    expect(story.brief.lead).toContain('11 July 2016');
    expect(story.brief.lead).toContain('₹1 lakh');
    expect(story.brief.lead).toContain('₹11.25 crore');
    expect(story.brief.lead).toContain('₹1.02 crore');
    expect(story.brief.lead).toContain('9.10% margin');
    expect(story.brief.context).toContain('₹18.40 lakh');
    expect(story.brief.context).toContain('FY 2020-21');
  });

  it('creates one chapter per financial year, including the missing year', () => {
    expect(story.chapters).toHaveLength(9);
    expect(story.chapters.map((chapter) => chapter.financialYear)).toEqual([
      '2016-17',
      '2017-18',
      '2018-19',
      '2019-20',
      '2020-21',
      '2021-22',
      '2022-23',
      '2023-24',
      '2024-25',
    ]);

    const missing = story.chapters.find((c) => c.financialYear === '2020-21')!;
    expect(missing.hasAccounts).toBe(false);
    expect(missing.isMissing).toBe(true);
    expect(missing.revenueInr).toBeNull();
    expect(missing.headline).toMatch(/No accounts were filed/i);
  });

  it('narrates losses, partial first year, revisions, duplicates and flagged years', () => {
    const byFy = new Map(story.chapters.map((c) => [c.financialYear, c]));

    const first = byFy.get('2016-17')!;
    expect(first.isPartialYear).toBe(true);
    expect(first.headline).toMatch(/partial first year/i);
    expect(first.body).toContain('less than 12 months');

    const lossYear = byFy.get('2019-20')!;
    expect(lossYear.headline).toMatch(/loss/i);
    expect(lossYear.events.some((e) => e.category === 'loan')).toBe(true);
    expect(lossYear.hasDateConflict).toBe(true);

    const revisedYear = byFy.get('2021-22')!;
    expect(revisedYear.isRevised).toBe(true);
    expect(revisedYear.body).toMatch(/revised filing/i);
    expect(revisedYear.body).toMatch(/previous year has no accounts filing/i);

    const dupYear = byFy.get('2018-19')!;
    expect(dupYear.hasDuplicateSource).toBe(true);
    expect(dupYear.body).toMatch(/counted once/i);
    expect(dupYear.events.some((e) => e.category === 'capital')).toBe(true);

    const dropYear = byFy.get('2023-24')!;
    expect(dropYear.headline).toMatch(/needs checking/i);
    expect(dropYear.flaggedIssueIds).toContain('ISSUE-REV-DECLINE-2023-24');

    const surgeYear = byFy.get('2024-25')!;
    expect(surgeYear.body).toMatch(/very small|so small/i);
    expect(surgeYear.flaggedIssueIds).toContain('ISSUE-REV-SURGE-2024-25');
  });

  it('keeps board changes and annual returns in the right year', () => {
    const byFy = new Map(story.chapters.map((c) => [c.financialYear, c]));
    const boardYear = byFy.get('2020-21')!;
    expect(boardYear.events.some((e) => e.category === 'director')).toBe(true);
    expect(boardYear.filings.map((f) => f.id).sort()).toEqual(['S1130', 'S1131']);
    expect(boardYear.filings.some((f) => f.knownForm === 'Accounts')).toBe(false);

    const annualReturnYear = byFy.get('2022-23')!;
    expect(annualReturnYear.events.some((e) => e.category === 'annual_return')).toBe(true);
    expect(annualReturnYear.filings.some((f) => f.knownForm === 'Annual return')).toBe(true);

    const firstYear = byFy.get('2016-17')!;
    expect(firstYear.events.some((e) => e.category === 'incorporation')).toBe(true);
    expect(firstYear.filings.some((f) => f.id === 'S1014')).toBe(true);
  });

  it('handles files with non-accounts filings only', () => {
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
        {
          id: 'N2',
          form: 'Director joined',
          filed: '2022-06-01',
          name: 'B',
        },
      ],
    });
    const noAccountsStory = buildCompanyStory(res);
    expect(noAccountsStory.brief.lead).toContain('No financial statements');
    expect(noAccountsStory.chapters.length).toBeGreaterThan(0);
    expect(noAccountsStory.chapters.every((c) => !c.hasAccounts)).toBe(true);
    expect(
      noAccountsStory.chapters.some((c) =>
        c.events.some((e) => e.category === 'director'),
      ),
    ).toBe(true);
  });
});

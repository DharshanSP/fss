import type {
  CompanyEvent,
  DataQualityIssue,
  FinancialYearData,
  NormalizedFiling,
  ProcessedDataset,
} from '../types/filing.ts';
import {
  getFinancialYearFromIsoDate,
  parseFinancialYearStart,
} from './dateUtils.ts';
import {
  formatInrCompact,
  formatPercentage,
  formatPercentageShort,
} from './formatters.ts';

export interface StoryBrief {
  lead: string;
  context: string;
}

export interface StoryChapter {
  financialYear: string;
  startYear: number;
  hasAccounts: boolean;
  isMissing: boolean;
  isPartialYear: boolean;
  isRevised: boolean;
  hasDuplicateSource: boolean;
  revenueInr: number | null;
  profitInr: number | null;
  marginPct: number | null;
  growthPct: number | null;
  growthBaselineYear: string | null;
  headline: string;
  body: string;
  events: CompanyEvent[];
  filings: NormalizedFiling[];
  flaggedIssueIds: string[];
  hasDateConflict: boolean;
}

export interface CompanyStory {
  brief: StoryBrief;
  chapters: StoryChapter[];
  unplacedEvents: CompanyEvent[];
}

function joinWords(items: string[]): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

function joinFinancialYears(years: string[]): string {
  return joinWords(years.map((year) => `FY ${year}`));
}

function resolveEventYear(event: CompanyEvent): string | null {
  if (event.financialYear) return event.financialYear;
  if (event.dateIso) return getFinancialYearFromIsoDate(event.dateIso);
  return null;
}

function resolveFilingYear(filing: NormalizedFiling): string | null {
  if (filing.financialYearValid && filing.financialYear) return filing.financialYear;
  if (filing.filed.iso) return getFinancialYearFromIsoDate(filing.filed.iso);
  return null;
}

function buildBrief(dataset: ProcessedDataset): StoryBrief {
  const company = dataset.company;
  const name = company?.name ?? 'This company';
  const leadParts: string[] = [];

  if (company?.incorporationDateDisplay) {
    let sentence = `${name} was incorporated on ${company.incorporationDateDisplay}`;
    if (company.initialCapitalInr !== null) {
      sentence += ` with ${formatInrCompact(company.initialCapitalInr)} in initial capital`;
    }
    if (company.initialDirectors.length > 0) {
      sentence += `, founded by ${joinWords(company.initialDirectors)}`;
    }
    leadParts.push(`${sentence}.`);
  } else {
    leadParts.push(`${name} — the story told by the filings on record.`);
  }

  const summary = dataset.financialSummary;
  if (summary.latestFinancialYear && summary.latestRevenueInr !== null) {
    let sentence = `In FY ${summary.latestFinancialYear}, it reported revenue of ${formatInrCompact(summary.latestRevenueInr)}`;
    if (summary.latestProfitInr !== null) {
      sentence +=
        summary.latestProfitInr < 0
          ? ` and a loss of ${formatInrCompact(Math.abs(summary.latestProfitInr))}`
          : ` and a profit of ${formatInrCompact(summary.latestProfitInr)}`;
      if (summary.latestProfitInr >= 0 && summary.latestMarginPct !== null) {
        sentence += ` (${formatPercentage(summary.latestMarginPct)} margin)`;
      }
    }
    leadParts.push(`${sentence}.`);
  } else if (dataset.financialYears.length > 0) {
    leadParts.push('Financial statements are in the file, but no usable revenue figure is available.');
  } else {
    leadParts.push('No financial statements (Accounts filings) are in this file yet.');
  }

  const contextParts: string[] = [];
  const reported = dataset.financialYears.filter(
    (fy) => !fy.isMissing && fy.revenueInr !== null,
  );
  if (reported.length >= 2) {
    const first = reported[0];
    const last = reported[reported.length - 1];
    contextParts.push(
      `On the figures filed, revenue went from ${formatInrCompact(first.revenueInr)} in FY ${first.financialYear} to ${formatInrCompact(last.revenueInr)} in FY ${last.financialYear}.`,
    );
  }
  if (summary.lossYears.length > 0) {
    contextParts.push(
      `${summary.lossYears.length === 1 ? 'It reported a loss in' : 'It reported losses in'} ${joinFinancialYears(summary.lossYears)}.`,
    );
  }
  if (summary.missingFinancialYears.length > 0) {
    contextParts.push(
      `No accounts are available for ${joinFinancialYears(summary.missingFinancialYears)}.`,
    );
  }

  return {
    lead: leadParts.join(' '),
    context: contextParts.join(' '),
  };
}

function buildAccountsNarrative(
  fy: FinancialYearData,
  prevFy: FinancialYearData | null,
  incorporationDateDisplay: string | null,
): { headline: string; body: string } {
  if (fy.revenueInr === null && fy.profitInr === null) {
    return {
      headline: 'Accounts were filed, but the figures are missing',
      body: 'This filing does not contain usable revenue or profit values, so the year is shown without numbers.',
    };
  }

  const revStr = fy.revenueInr !== null ? formatInrCompact(fy.revenueInr) : null;
  const profitStr =
    fy.profitInr !== null ? formatInrCompact(Math.abs(fy.profitInr)) : null;
  const isLoss = fy.profitInr !== null && fy.profitInr < 0;
  const resultPhrase =
    fy.profitInr === null
      ? ''
      : isLoss
        ? `a loss of ${profitStr}`
        : `a profit of ${profitStr}`;

  const growth = fy.yoyRevenueGrowthPct;
  const basisYear = fy.yoyRevenueBasisYear;

  let headline: string;
  if (fy.isPartialYear) {
    const revPart = revStr ? `${revStr} revenue` : 'first accounts';
    headline = resultPhrase
      ? `A partial first year: ${revPart} and ${resultPhrase}`
      : `A partial first year: ${revPart}`;
  } else if (isLoss && revStr) {
    headline = `A loss year: ${profitStr} loss on ${revStr} revenue`;
  } else if (growth !== null && growth <= -50 && revStr) {
    headline = `Reported revenue fell to ${revStr} — this figure needs checking`;
  } else if (growth !== null && growth >= 1000 && revStr) {
    headline = `Revenue jumped to ${revStr} from a very low base`;
  } else if (revStr && resultPhrase) {
    if (growth !== null && growth >= 15) {
      headline = `Revenue grew to ${revStr} with ${resultPhrase}`;
    } else if (growth !== null && growth <= -15) {
      headline = `Revenue slipped to ${revStr} with ${resultPhrase}`;
    } else {
      headline = `${revStr} revenue and ${resultPhrase}`;
    }
  } else if (revStr) {
    headline = `Revenue was ${revStr}`;
  } else {
    headline = `The company reported ${resultPhrase}`;
  }

  const parts: string[] = [];
  if (revStr && resultPhrase) {
    const marginNote =
      !isLoss && fy.profitMarginPct !== null
        ? ` (${formatPercentage(fy.profitMarginPct)} margin)`
        : '';
    parts.push(
      `Revenue was ${revStr} and the company reported ${resultPhrase}${marginNote}.`,
    );
  } else if (revStr) {
    parts.push(`Revenue was ${revStr}.`);
  } else if (resultPhrase) {
    parts.push(`The company reported ${resultPhrase}.`);
  }

  if (growth !== null && basisYear) {
    if (growth <= -50) {
      parts.push(
        `That is ${formatPercentageShort(Math.abs(growth))} lower than FY ${basisYear} — an unusual drop that needs checking.`,
      );
    } else if (growth >= 1000) {
      parts.push(
        `That is ${formatPercentageShort(growth)} higher than FY ${basisYear}, almost entirely because that year's reported revenue was so small.`,
      );
    } else if (growth > 0) {
      parts.push(`Revenue was ${formatPercentageShort(growth)} higher than FY ${basisYear}.`);
    } else if (growth < 0) {
      parts.push(`Revenue was ${formatPercentageShort(Math.abs(growth))} lower than FY ${basisYear}.`);
    } else {
      parts.push(`Revenue was unchanged from FY ${basisYear}.`);
    }
  } else if (fy.yoyRevenueComparisonStatus === 'missing_previous_year') {
    parts.push(
      'No year-on-year change is shown because the previous year has no accounts filing.',
    );
  } else if (
    fy.yoyRevenueComparisonStatus === 'first_reported_year' &&
    !fy.isPartialYear
  ) {
    parts.push('This is the first year with financial statements in the file.');
  }

  if (fy.isPartialYear) {
    parts.push(
      incorporationDateDisplay
        ? `The company was incorporated on ${incorporationDateDisplay}, so this first year covers less than 12 months.`
        : 'The company was incorporated partway through this year, so it covers less than 12 months.',
    );
  } else if (
    prevFy?.isPartialYear &&
    growth !== null &&
    growth > 100
  ) {
    parts.push(
      `The jump looks large mostly because FY ${prevFy.financialYear} was a partial first year.`,
    );
  }

  if (fy.isRevised) {
    parts.push(
      'A revised filing replaced the original for this year; the revised figures are used here.',
    );
  }
  if (fy.hasDuplicateSource) {
    parts.push('A duplicate filing for this year was counted once.');
  }

  return { headline, body: parts.join(' ') };
}

export function buildCompanyStory(dataset: ProcessedDataset): CompanyStory {
  const brief = buildBrief(dataset);

  const eventsByFy = new Map<string, CompanyEvent[]>();
  const unplacedEvents: CompanyEvent[] = [];
  for (const event of dataset.events) {
    const fy = resolveEventYear(event);
    if (!fy) {
      unplacedEvents.push(event);
      continue;
    }
    const list = eventsByFy.get(fy);
    if (list) list.push(event);
    else eventsByFy.set(fy, [event]);
  }

  const filingsByFy = new Map<string, NormalizedFiling[]>();
  for (const filing of dataset.normalizedFilings) {
    if (filing.isDuplicateCopy) continue;
    const fy = resolveFilingYear(filing);
    if (!fy) continue;
    const list = filingsByFy.get(fy);
    if (list) list.push(filing);
    else filingsByFy.set(fy, [filing]);
  }
  for (const filings of filingsByFy.values()) {
    filings.sort((a, b) => {
      const aIso = a.filed.iso ?? '';
      const bIso = b.filed.iso ?? '';
      if (aIso !== bIso) return aIso.localeCompare(bIso);
      return a.id.localeCompare(b.id);
    });
  }

  const financialYearByFy = new Map<string, FinancialYearData>();
  for (const fy of dataset.financialYears) {
    financialYearByFy.set(fy.financialYear, fy);
  }

  const allFyKeys = new Set<string>([
    ...financialYearByFy.keys(),
    ...eventsByFy.keys(),
  ]);

  const sortedKeys = Array.from(allFyKeys).sort((a, b) => {
    const aStart = parseFinancialYearStart(a) ?? Number.MAX_SAFE_INTEGER;
    const bStart = parseFinancialYearStart(b) ?? Number.MAX_SAFE_INTEGER;
    if (aStart !== bStart) return aStart - bStart;
    return a.localeCompare(b);
  });

  const chapters: StoryChapter[] = sortedKeys.map((fyKey) => {
    const fy = financialYearByFy.get(fyKey) ?? null;
    const chapterFilings = filingsByFy.get(fyKey) ?? [];
    const chapterEvents = (eventsByFy.get(fyKey) ?? []).filter(
      (event) => event.category !== 'accounts',
    );

    const filingIds = new Set<string>([
      ...chapterFilings.map((filing) => filing.id),
      ...chapterEvents.flatMap((event) => event.filingIds),
    ]);

    const flaggedIssueIds = dataset.issues
      .filter(
        (issue: DataQualityIssue) =>
          issue.affectedFinancialYears.includes(fyKey) ||
          issue.affectedFilingIds.some((id) => filingIds.has(id)),
      )
      .map((issue) => issue.id);

    const hasAccounts = fy !== null && !fy.isMissing && fy.selectedFiling !== null;
    const isMissing = fy ? fy.isMissing : true;

    let headline: string;
    let body: string;
    if (hasAccounts && fy) {
      const narrative = buildAccountsNarrative(
        fy,
        dataset.financialYears[dataset.financialYears.indexOf(fy) - 1] ?? null,
        dataset.company?.incorporationDateDisplay ?? null,
      );
      headline = narrative.headline;
      body = narrative.body;
    } else {
      headline = 'No accounts were filed for this year';
      body =
        dataset.financialYears.length > 0
          ? 'There is no financial statement for this year in the file. We show it as a gap — not as zero sales.'
          : 'No financial statement is present for this year in the file.';
    }

    return {
      financialYear: fyKey,
      startYear: parseFinancialYearStart(fyKey) ?? 0,
      hasAccounts,
      isMissing,
      isPartialYear: fy?.isPartialYear ?? false,
      isRevised: fy?.isRevised ?? false,
      hasDuplicateSource: fy?.hasDuplicateSource ?? false,
      revenueInr: fy?.revenueInr ?? null,
      profitInr: fy?.profitInr ?? null,
      marginPct: fy?.profitMarginPct ?? null,
      growthPct: fy?.yoyRevenueGrowthPct ?? null,
      growthBaselineYear: fy?.yoyRevenueBasisYear ?? null,
      headline,
      body,
      events: chapterEvents,
      filings: chapterFilings,
      flaggedIssueIds,
      hasDateConflict: chapterEvents.some((event) => event.isChronologyConflict),
    };
  });

  return { brief, chapters, unplacedEvents };
}

import type { ProcessedDataset } from '../../types/filing.ts';
import { formatInrCompact } from '../../utils/formatters.ts';
import './OverviewStats.css';

interface OverviewStatsProps {
  dataset: ProcessedDataset;
}

export function OverviewStats({ dataset }: OverviewStatsProps) {
  const { company, financialSummary, rawFilingCount, uniqueFilingCount } = dataset;
  if (!company) return null;

  const stats = [
    {
      label: 'Incorporation date',
      value: company.incorporationDateDisplay ?? 'Not in dataset',
      sub: company.incorporationDateIso
        ? `ISO ${company.incorporationDateIso}`
        : 'No Incorporation record',
    },
    {
      label: 'Initial capital',
      value:
        company.initialCapitalInr !== null
          ? formatInrCompact(company.initialCapitalInr)
          : 'Not available',
      sub:
        company.initialCapitalInr !== null
          ? 'At incorporation (S1001)'
          : 'Not specified in JSON',
    },
    {
      label: 'Original directors',
      value:
        company.initialDirectors.length > 0
          ? String(company.initialDirectors.length)
          : '—',
      sub:
        company.initialDirectors.length > 0
          ? company.initialDirectors.join(', ')
          : 'None listed',
    },
    {
      label: 'Current board (inferred)',
      value:
        company.activeDirectors.length > 0
          ? String(company.activeDirectors.length)
          : '—',
      sub:
        company.activeDirectors.length > 0
          ? company.activeDirectors.join(', ')
          : 'Not specified',
    },
    {
      label: 'Source filings',
      value: `${uniqueFilingCount} unique`,
      sub:
        rawFilingCount !== uniqueFilingCount
          ? `${rawFilingCount} raw (${rawFilingCount - uniqueFilingCount} duplicate merged)`
          : `${rawFilingCount} total record${rawFilingCount === 1 ? '' : 's'}`,
    },
    {
      label: 'Latest financial year',
      value: financialSummary.latestFinancialYear
        ? `FY ${financialSummary.latestFinancialYear}`
        : 'None',
      sub:
        financialSummary.reportedYearsCount > 0
          ? `${financialSummary.reportedYearsCount} of ${financialSummary.totalTimelineYearsCount} FYs reported`
          : 'No Accounts filings',
    },
  ];

  // Fix dynamic filing ID note if a different custom dataset is loaded
  const incorporationFiling = dataset.normalizedFilings.find(
    (f) => !f.isDuplicateCopy && f.knownForm === 'Incorporation',
  );
  stats[1].sub =
    company.initialCapitalInr !== null && incorporationFiling
      ? `At incorporation (${incorporationFiling.id})`
      : stats[1].sub;

  return (
    <section className="overview-stats-section" aria-label="Company overview metrics">
      <div className="container">
        <dl className="card overview-stats-grid">
          {stats.map((stat) => (
            <div key={stat.label} className="overview-stat-cell">
              <dt className="overview-stat-label">{stat.label}</dt>
              <dd className="overview-stat-value tabular">{stat.value}</dd>
              <dd className="overview-stat-sub">{stat.sub}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

import {
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  FileJson,
  ShieldAlert,
} from 'lucide-react';
import type { ProcessedDataset } from '../../types/filing.ts';
import { formatInrCompact, formatPercentage } from '../../utils/formatters.ts';
import './CompanyHero.css';

interface CompanyHeroProps {
  dataset: ProcessedDataset;
  sourceLabel: string;
}

export function CompanyHero({ dataset, sourceLabel }: CompanyHeroProps) {
  const { company, financialSummary, issueCounts } = dataset;
  if (!company) return null;

  const hasHighIssues = issueCounts.high > 0;
  const hasMediumIssues = issueCounts.medium > 0;

  // Dynamic 60-second executive takeaway (strictly computed from normalized dataset — zero hardcoded figures)
  const storySegments: string[] = [];
  if (company.incorporationDateDisplay) {
    storySegments.push(
      `Incorporated in ${company.incorporationDateIso?.slice(0, 4) ?? company.incorporationDateDisplay}`,
    );
  }
  if (
    financialSummary.latestFinancialYear &&
    financialSummary.latestRevenueInr !== null &&
    financialSummary.latestProfitInr !== null
  ) {
    const revStr = formatInrCompact(financialSummary.latestRevenueInr);
    const profStr = formatInrCompact(financialSummary.latestProfitInr);
    const marginStr =
      financialSummary.latestMarginPct !== null
        ? ` (${formatPercentage(financialSummary.latestMarginPct)} margin)`
        : '';
    storySegments.push(
      `the company reported ${revStr} revenue and ${profStr} profit${marginStr} in FY ${financialSummary.latestFinancialYear}`,
    );
  }
  const summaryLead =
    storySegments.length > 0
      ? `${storySegments.join(', ')}.`
      : `Loaded ${dataset.rawFilingCount} filing record(s) from the source JSON.`;

  const caveats: string[] = [];
  if (financialSummary.missingFinancialYears.length > 0) {
    caveats.push(
      `FY ${financialSummary.missingFinancialYears.join(', ')} accounts ${financialSummary.missingFinancialYears.length === 1 ? 'is' : 'are'} missing`,
    );
  }
  if (dataset.duplicateGroups.length > 0) {
    caveats.push(
      `${dataset.duplicateGroups.length} duplicate filing${dataset.duplicateGroups.length === 1 ? '' : 's'} deduplicated`,
    );
  }
  const explicitRevisionsCount = dataset.revisionGroups.filter(
    (g) => g.selectionMethod === 'explicit_revised_note',
  ).length;
  const unmarkedMultiCount = dataset.revisionGroups.filter(
    (g) => g.selectionMethod !== 'explicit_revised_note',
  ).length;
  if (explicitRevisionsCount > 0) {
    caveats.push(
      `${explicitRevisionsCount} revised filing${explicitRevisionsCount === 1 ? '' : 's'} prioritized`,
    );
  }
  if (unmarkedMultiCount > 0) {
    caveats.push(
      `${unmarkedMultiCount} FY${unmarkedMultiCount === 1 ? '' : 's'} with conflicting/multiple filings`,
    );
  }
  if (hasHighIssues) {
    caveats.push(
      `${issueCounts.high} high-priority anomal${issueCounts.high === 1 ? 'y' : 'ies'} flagged for verification`,
    );
  }

  return (
    <section id="overview" className="hero-section">
      <div className="container">
        <div className="card hero-card">
          <div className="hero-top">
            <div className="hero-identity">
              <div className="hero-meta-row">
                {company.classification && (
                  <span className="badge badge--neutral">
                    <Building2 size={12} aria-hidden="true" />
                    {company.classification}
                  </span>
                )}
                {company.incorporationDateDisplay && (
                  <span className="hero-meta-item">
                    <Calendar size={13} aria-hidden="true" />
                    Incorporated {company.incorporationDateDisplay}
                  </span>
                )}
                <span className="hero-meta-item">
                  <FileJson size={13} aria-hidden="true" />
                  <span className="mono">{sourceLabel}</span>
                </span>
              </div>

              <h1 className="hero-title">{company.name}</h1>

              {company.note && (
                <p className="hero-disclaimer">
                  Sample dataset note: {company.note}
                </p>
              )}
            </div>

            <div className="hero-status">
              <a
                href="#data-quality"
                className={`data-health-box ${
                  hasHighIssues
                    ? 'data-health-box--high'
                    : hasMediumIssues
                      ? 'data-health-box--medium'
                      : 'data-health-box--ok'
                }`}
              >
                <div className="data-health-box__icon" aria-hidden="true">
                  {hasHighIssues && <ShieldAlert size={19} />}
                  {!hasHighIssues && hasMediumIssues && <AlertTriangle size={19} />}
                  {!hasHighIssues && !hasMediumIssues && <CheckCircle2 size={19} />}
                </div>
                <div className="data-health-box__text">
                  <span className="data-health-box__label">Data quality check</span>
                  <strong className="data-health-box__value">
                    {hasHighIssues
                      ? `${issueCounts.high} high-priority review${issueCounts.high === 1 ? '' : 's'}`
                      : hasMediumIssues
                        ? `${issueCounts.medium} warning${issueCounts.medium === 1 ? '' : 's'} noted`
                        : 'No major issues found'}
                  </strong>
                  <span className="data-health-box__sub">
                    {issueCounts.total} total audit note{issueCounts.total === 1 ? '' : 's'} →
                  </span>
                </div>
              </a>
            </div>
          </div>

          <div className="hero-brief">
            <span className="hero-brief__label">60-second brief</span>
            <p className="hero-brief__text">
              {summaryLead}{' '}
              {caveats.length > 0 && (
                <span className="hero-brief__caveats">
                  Key data notes: {caveats.join(' · ')}.
                </span>
              )}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

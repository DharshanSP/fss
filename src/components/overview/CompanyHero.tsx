import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  Check,
  Download,
  FileText,
  Info,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { AnomalySeverity, ProcessedDataset } from '../../types/filing.ts';
import type { StoryBrief } from '../../utils/story.ts';
import { formatInrCompact } from '../../utils/formatters.ts';
import { RevenueSparkline } from './RevenueSparkline.tsx';
import './CompanyHero.css';

interface CompanyHeroProps {
  dataset: ProcessedDataset;
  brief: StoryBrief;
  onDownload: () => void;
  downloaded: boolean;
}

type HealthTone = 'high' | 'medium' | 'positive';

function buildHealth(counts: Record<AnomalySeverity, number> & { total: number }): {
  tone: HealthTone;
  headline: string;
  sub: string;
} {
  const { high, medium, total } = counts;

  if (high > 0) {
    return {
      tone: 'high',
      headline:
        high === 1 ? '1 thing needs a closer look' : `${high} things need a closer look`,
      sub: `All ${total} data notes`,
    };
  }
  if (medium > 0) {
    return {
      tone: 'medium',
      headline: medium === 1 ? '1 thing to be aware of' : `${medium} things to be aware of`,
      sub: `All ${total} data notes`,
    };
  }
  if (total > 0) {
    return {
      tone: 'positive',
      headline: 'No major data problems',
      sub: `${total} note${total === 1 ? '' : 's'} for context`,
    };
  }
  return {
    tone: 'positive',
    headline: 'No data problems found',
    sub: 'See the data notes',
  };
}

function HealthIcon({ tone }: { tone: HealthTone }) {
  if (tone === 'high') return <ShieldAlert size={18} aria-hidden="true" />;
  if (tone === 'medium') return <AlertTriangle size={18} aria-hidden="true" />;
  return <ShieldCheck size={18} aria-hidden="true" />;
}

export function CompanyHero({
  dataset,
  brief,
  onDownload,
  downloaded,
}: CompanyHeroProps) {
  const { company, financialSummary: summary, issueCounts } = dataset;
  const companyName = company?.name ?? 'Company story';
  const health = buildHealth(issueCounts);

  const capital = company?.initialCapitalInr ?? null;
  const directors = company?.activeDirectors ?? [];
  const hasAccounts = dataset.status === 'ready';
  const hasTrend =
    hasAccounts &&
    dataset.financialYears.some((fy) => !fy.isMissing && fy.revenueInr !== null);

  const filingWord = dataset.uniqueFilingCount === 1 ? 'filing' : 'filings';
  const hasMergedDuplicates = dataset.rawFilingCount > dataset.uniqueFilingCount;

  const facts = [
    {
      label: 'Incorporated',
      value: company?.incorporationDateDisplay ?? 'Not stated',
      sub: company?.incorporationDateDisplay
        ? 'From the incorporation filing'
        : 'Not in the filings',
    },
    {
      label: 'Initial capital',
      value: capital !== null ? formatInrCompact(capital) : 'Not stated',
      sub: capital !== null ? 'At incorporation' : 'Not in the filings',
    },
    {
      label: 'Board today',
      value:
        directors.length > 0
          ? `${directors.length} director${directors.length === 1 ? '' : 's'}`
          : 'Not stated',
      sub: directors.length > 0 ? directors.join(', ') : 'No board changes found',
    },
    {
      label: 'Latest accounts',
      value: summary.latestFinancialYear ? `FY ${summary.latestFinancialYear}` : 'None yet',
      sub: summary.latestFinancialYear
        ? `${summary.reportedYearsCount} of ${summary.totalTimelineYearsCount} years have accounts`
        : 'No accounts filings yet',
    },
  ];

  return (
    <section id="overview" className="hero-section">
      <div className="container">
        <div className="card hero-card">
          <div className="hero-top">
            <div className="hero-identity">
              <div className="hero-tags">
                {company?.classification && (
                  <span className="badge badge--teal">{company.classification}</span>
                )}
                <span className="hero-meta">
                  <FileText size={13} aria-hidden="true" />
                  {dataset.uniqueFilingCount} unique {filingWord}
                  {hasMergedDuplicates ? ` from ${dataset.rawFilingCount} records` : ''}
                </span>
              </div>

              <h1 className="hero-name">{companyName}</h1>

              {company?.note && (
                <p className="hero-note">
                  <Info size={13} aria-hidden="true" />
                  <span>
                    <strong>Sample data:</strong> {company.note}
                  </span>
                </p>
              )}
            </div>

            <a
              href="#data-notes"
              className={`health-box health-box--${health.tone}`}
              aria-label={`Data check: ${health.headline}. Go to data notes.`}
            >
              <span className="health-box__icon">
                <HealthIcon tone={health.tone} />
              </span>
              <span className="health-box__text">
                <span className="health-box__label">Data check</span>
                <strong className="health-box__headline">{health.headline}</strong>
                <span className="health-box__sub">
                  {health.sub}
                  <ArrowRight size={12} aria-hidden="true" />
                </span>
              </span>
            </a>
          </div>

          <div
            className={`hero-story-grid${hasTrend ? '' : ' hero-story-grid--single'}`}
          >
            <div className="hero-story">
              <p className="hero-story__label">The short version</p>
              <p className="hero-story__lead break-anywhere">{brief.lead}</p>
              {brief.context && (
                <p className="hero-story__context break-anywhere">{brief.context}</p>
              )}
            </div>
            {hasTrend && <RevenueSparkline financialYears={dataset.financialYears} />}
          </div>

          <div className="hero-actions">
            <button
              type="button"
              className={`btn btn-primary btn-lg${downloaded ? ' is-success' : ''}`}
              onClick={onDownload}
              aria-label="Download filings as JSON"
            >
              {downloaded ? (
                <Check size={16} aria-hidden="true" />
              ) : (
                <Download size={16} aria-hidden="true" />
              )}
              {downloaded ? 'Downloaded' : 'Download filings (JSON)'}
            </button>
            <a href={hasAccounts ? '#numbers' : '#timeline'} className="btn btn-lg">
              {hasAccounts ? 'See the numbers' : 'See the timeline'}
              <ArrowDown size={15} aria-hidden="true" />
            </a>
          </div>

          <dl className="hero-facts">
            {facts.map((fact) => (
              <div key={fact.label} className="hero-fact">
                <dt>{fact.label}</dt>
                <dd>
                  <span className="hero-fact__value break-anywhere">{fact.value}</span>
                  <span className="hero-fact__sub break-anywhere">{fact.sub}</span>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}

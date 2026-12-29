import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Minus,
  Percent,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type { ProcessedDataset } from '../../types/filing.ts';
import {
  formatInrCompact,
  formatInrExact,
  formatPercentage,
  formatSignedInrCompact,
} from '../../utils/formatters.ts';
import './ExecutiveSummary.css';

interface ExecutiveSummaryProps {
  dataset: ProcessedDataset;
}

export function ExecutiveSummary({ dataset }: ExecutiveSummaryProps) {
  const { financialSummary: sum, issues } = dataset;

  const hasGrowth = sum.latestRevenueGrowthPct !== null;
  const growthIsPositive = (sum.latestRevenueGrowthPct ?? 0) >= 0;
  const growthFlagged =
    sum.latestFinancialYear !== null &&
    issues.some(
      (i) =>
        (i.code === 'UNUSUAL_REVENUE_SURGE' || i.code === 'SUSPICIOUS_REVENUE_DECLINE') &&
        i.affectedFinancialYears.includes(sum.latestFinancialYear!),
    );

  const profitIsLoss = sum.latestProfitInr !== null && sum.latestProfitInr < 0;
  const marginIsNegative = sum.latestMarginPct !== null && sum.latestMarginPct < 0;

  let growthContext = 'Comparison unavailable';
  if (sum.latestRevenueComparisonStatus === 'available' && sum.latestRevenueGrowthBasisYear) {
    growthContext = growthFlagged
      ? `vs FY ${sum.latestRevenueGrowthBasisYear} — low-base anomaly flagged`
      : `vs FY ${sum.latestRevenueGrowthBasisYear} (${formatSignedInrCompact(sum.latestRevenueChangeInr)})`;
  } else if (sum.latestRevenueComparisonStatus === 'missing_previous_year') {
    growthContext = 'Previous financial year is missing';
  } else if (sum.latestRevenueComparisonStatus === 'first_reported_year') {
    growthContext = 'First reported financial year';
  }

  let profitSubtext = 'Latest reported bottom line';
  if (sum.latestProfitComparisonStatus === 'available' && sum.latestProfitBasisYear) {
    profitSubtext = `${formatSignedInrCompact(sum.latestProfitChangeInr)} vs FY ${sum.latestProfitBasisYear}`;
  } else if (
    sum.latestProfitComparisonStatus === 'swing_loss_to_profit' &&
    sum.latestProfitBasisYear
  ) {
    profitSubtext = `Turned profitable (${formatSignedInrCompact(sum.latestProfitChangeInr)} vs FY ${sum.latestProfitBasisYear})`;
  } else if (
    sum.latestProfitComparisonStatus === 'swing_profit_to_loss' &&
    sum.latestProfitBasisYear
  ) {
    profitSubtext = `Swung to loss (${formatSignedInrCompact(sum.latestProfitChangeInr)} vs FY ${sum.latestProfitBasisYear})`;
  } else if (sum.latestProfitInr !== null) {
    profitSubtext = `Exact: ${formatInrExact(sum.latestProfitInr)}`;
  }

  return (
    <section id="financials" className="section summary-section">
      <div className="container">
        <div className="section-header">
          <div>
            <p className="section-eyebrow">Financial Performance</p>
            <h2 className="section-title">Executive financial summary</h2>
            <p className="section-subtitle">
              Computed strictly from normalized INR figures after deduplication and revised-filing
              precedence.
            </p>
          </div>
          {sum.cumulativeReportedRevenueInr !== null && (
            <div className="cumulative-chip">
              <span className="cumulative-chip__label">
                Cumulative reported ({sum.reportedYearsCount} FYs)
              </span>
              <strong className="cumulative-chip__value tabular">
                {formatInrCompact(sum.cumulativeReportedRevenueInr)}
              </strong>
            </div>
          )}
        </div>

        <div className="kpi-grid">
          {/* 1. Latest Revenue */}
          <article className="card kpi-card">
            <div className="kpi-top">
              <span className="kpi-label">Latest revenue</span>
              <span className="kpi-fy">
                {sum.latestFinancialYear ? `FY ${sum.latestFinancialYear}` : 'N/A'}
              </span>
            </div>
            <p className="kpi-value tabular">
              {sum.latestRevenueInr !== null
                ? formatInrCompact(sum.latestRevenueInr)
                : 'Not available'}
            </p>
            <div className="kpi-footer">
              <Wallet size={14} className="kpi-footer-icon" aria-hidden="true" />
              <span>
                {sum.latestRevenueInr !== null
                  ? `Exact: ${formatInrExact(sum.latestRevenueInr)}`
                  : 'No valid revenue filing'}
              </span>
            </div>
          </article>

          {/* 2. Latest Profit */}
          <article className={`card kpi-card ${profitIsLoss ? 'kpi-card--negative' : ''}`}>
            <div className="kpi-top">
              <span className="kpi-label">Latest profit</span>
              <span className="kpi-fy">
                {sum.latestFinancialYear ? `FY ${sum.latestFinancialYear}` : 'N/A'}
              </span>
            </div>
            <p
              className={`kpi-value tabular ${
                profitIsLoss
                  ? 'text-critical'
                  : sum.latestProfitInr !== null && sum.latestProfitInr > 0
                    ? 'text-positive'
                    : ''
              }`}
            >
              {sum.latestProfitInr !== null
                ? formatInrCompact(sum.latestProfitInr)
                : 'Not available'}
            </p>
            <div className="kpi-footer">
              {profitIsLoss ? (
                <ArrowDownRight size={14} className="text-critical" aria-hidden="true" />
              ) : sum.latestProfitInr !== null && sum.latestProfitInr > 0 ? (
                <ArrowUpRight size={14} className="text-positive" aria-hidden="true" />
              ) : (
                <Minus size={14} className="kpi-footer-icon" aria-hidden="true" />
              )}
              <span>{profitSubtext}</span>
            </div>
          </article>

          {/* 3. Revenue Growth */}
          <article className={`card kpi-card ${growthFlagged ? 'kpi-card--warning' : ''}`}>
            <div className="kpi-top">
              <span className="kpi-label">Revenue growth (YoY)</span>
              <span className="kpi-fy">
                {sum.latestFinancialYear ? `FY ${sum.latestFinancialYear}` : 'N/A'}
              </span>
            </div>
            <p
              className={`kpi-value tabular ${
                hasGrowth
                  ? growthFlagged
                    ? 'text-warning'
                    : growthIsPositive
                      ? 'text-positive'
                      : 'text-critical'
                  : ''
              }`}
            >
              {hasGrowth
                ? formatPercentage(sum.latestRevenueGrowthPct, { signed: true })
                : 'Unavailable'}
            </p>
            <div className="kpi-footer">
              {growthFlagged ? (
                <AlertTriangle size={14} className="text-warning" aria-hidden="true" />
              ) : (
                <TrendingUp size={14} className="kpi-footer-icon" aria-hidden="true" />
              )}
              <span>{growthContext}</span>
            </div>
          </article>

          {/* 4. Profit Margin */}
          <article className="card kpi-card">
            <div className="kpi-top">
              <span className="kpi-label">Profit margin</span>
              <span className="kpi-fy">
                {sum.latestFinancialYear ? `FY ${sum.latestFinancialYear}` : 'N/A'}
              </span>
            </div>
            <p
              className={`kpi-value tabular ${
                sum.latestMarginPct !== null
                  ? marginIsNegative
                    ? 'text-critical'
                    : 'text-primary-ink'
                  : ''
              }`}
            >
              {sum.latestMarginPct !== null
                ? formatPercentage(sum.latestMarginPct)
                : 'Unavailable'}
            </p>
            <div className="kpi-footer">
              <Percent size={14} className="kpi-footer-icon" aria-hidden="true" />
              <span>
                {sum.latestMarginPct !== null
                  ? 'Net profit ÷ reported revenue'
                  : 'Requires positive revenue & profit'}
              </span>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}

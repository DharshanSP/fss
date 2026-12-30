import { useMemo } from 'react';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  Minus,
  Percent,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { TooltipProps } from 'recharts';
import type {
  DataQualityIssue,
  FinancialYearData,
  ProcessedDataset,
} from '../../types/filing.ts';
import {
  formatInrCompact,
  formatPercentage,
  formatPercentageShort,
} from '../../utils/formatters.ts';
import { FinancialTable } from './FinancialTable.tsx';
import './NumbersSection.css';

interface NumbersSectionProps {
  dataset: ProcessedDataset;
}

interface ChartDatum {
  fy: string;
  axisLabel: string;
  revenueCr: number | null;
  profitLakh: number | null;
  revenueInr: number | null;
  profitInr: number | null;
  marginPct: number | null;
  growthPct: number | null;
  growthBasisYear: string | null;
  comparisonStatus: FinancialYearData['yoyRevenueComparisonStatus'];
  isMissing: boolean;
  isPartialYear: boolean;
  isRevised: boolean;
  isDuplicate: boolean;
  highIssueIds: string[];
}

const REVENUE_COLOR = '#3157c8';
const FLAG_COLOR = '#d0831a';
const PROFIT_COLOR = '#127a52';
const LOSS_COLOR = '#bf3a3a';

function isHighIssueForYear(issue: DataQualityIssue, financialYear: string): boolean {
  if (issue.severity !== 'high' || issue.affectedFinancialYears.length === 0) return false;
  return issue.affectedFinancialYears[issue.affectedFinancialYears.length - 1] === financialYear;
}

function describeGrowth(datum: ChartDatum): string {
  if (datum.growthPct !== null) {
    const suffix = datum.growthBasisYear ? ` vs FY ${datum.growthBasisYear}` : '';
    return `${formatPercentageShort(datum.growthPct, { signed: true })}${suffix}`;
  }
  if (datum.isMissing) return 'No filing';
  if (datum.comparisonStatus === 'missing_previous_year') return 'Not comparable';
  if (datum.comparisonStatus === 'first_reported_year') return 'First year';
  return '—';
}

function ChartTooltip({ active, payload }: TooltipProps<number, string>) {
  if (!active || !payload || payload.length === 0) return null;
  const datum = payload[0]?.payload as ChartDatum | undefined;
  if (!datum) return null;

  const hasFigures = datum.revenueInr !== null || datum.profitInr !== null;

  return (
    <div className="chart-tooltip">
      <p className="chart-tooltip__title">FY {datum.fy}</p>
      {datum.isMissing ? (
        <p className="chart-tooltip__note">No accounts were filed for this year.</p>
      ) : !hasFigures ? (
        <p className="chart-tooltip__note">This filing has no usable revenue or profit figure.</p>
      ) : (
        <dl className="chart-tooltip__rows">
          {datum.revenueInr !== null && (
            <div>
              <dt>Revenue</dt>
              <dd>{formatInrCompact(datum.revenueInr)}</dd>
            </div>
          )}
          {datum.profitInr !== null && (
            <div>
              <dt>{datum.profitInr < 0 ? 'Loss' : 'Profit'}</dt>
              <dd className={datum.profitInr < 0 ? 'text-critical' : 'text-positive'}>
                {formatInrCompact(Math.abs(datum.profitInr))}
              </dd>
            </div>
          )}
          {datum.profitInr !== null && datum.profitInr >= 0 && datum.marginPct !== null && (
            <div>
              <dt>Margin</dt>
              <dd>{formatPercentage(datum.marginPct)}</dd>
            </div>
          )}
          <div>
            <dt>Change in revenue</dt>
            <dd>{describeGrowth(datum)}</dd>
          </div>
        </dl>
      )}
      {datum.isMissing && datum.highIssueIds.length > 0 && (
        <p className="chart-tooltip__note">See Data notes for what happened this year.</p>
      )}
      {datum.isPartialYear && (
        <p className="chart-tooltip__note">First year — covers less than 12 months.</p>
      )}
      {datum.isRevised && <p className="chart-tooltip__note">The revised filing is used here.</p>}
      {datum.isDuplicate && (
        <p className="chart-tooltip__note">A duplicate record was counted once.</p>
      )}
      {datum.highIssueIds.length > 0 && !datum.isMissing && (
        <p className="chart-tooltip__note chart-tooltip__note--warn">
          High-priority data note — check the original filing.
        </p>
      )}
    </div>
  );
}

function formatTick(value: number): string {
  if (value === 0) return '0';
  const abs = Math.abs(value);
  const rounded = abs >= 100 ? Math.round(value) : Number(value.toFixed(1));
  return rounded.toLocaleString('en-IN');
}

function shortYearLabel(financialYear: string): string {
  const [start, end] = financialYear.split('-');
  if (start && end && start.length === 4) {
    return `${start.slice(2)}-${end.slice(0, 2)}`;
  }
  return financialYear;
}

export function NumbersSection({ dataset }: NumbersSectionProps) {
  const { financialYears, financialSummary: summary, issues } = dataset;

  const chartData = useMemo<ChartDatum[]>(
    () =>
      financialYears.map((fy) => ({
        fy: fy.financialYear,
        axisLabel: shortYearLabel(fy.financialYear),
        revenueCr: fy.isMissing || fy.revenueInr === null ? null : fy.revenueInr / 10_000_000,
        profitLakh: fy.isMissing || fy.profitInr === null ? null : fy.profitInr / 100_000,
        revenueInr: fy.revenueInr,
        profitInr: fy.profitInr,
        marginPct: fy.profitMarginPct,
        growthPct: fy.yoyRevenueGrowthPct,
        growthBasisYear: fy.yoyRevenueBasisYear,
        comparisonStatus: fy.yoyRevenueComparisonStatus,
        isMissing: fy.isMissing,
        isPartialYear: fy.isPartialYear,
        isRevised: fy.isRevised,
        isDuplicate: fy.hasDuplicateSource,
        highIssueIds: issues
          .filter((issue) => isHighIssueForYear(issue, fy.financialYear))
          .map((issue) => issue.id),
      })),
    [financialYears, issues],
  );

  const reported = financialYears.filter((fy) => !fy.isMissing && fy.revenueInr !== null);
  const firstReported = reported[0] ?? null;
  const latestFyKey = summary.latestFinancialYear;
  const latestFy = financialYears.find((fy) => fy.financialYear === latestFyKey) ?? null;

  const latestHighIssue =
    latestFy && latestFyKey
      ? issues.find((issue) => isHighIssueForYear(issue, latestFyKey)) ?? null
      : null;

  const missingYears = financialYears.filter((fy) => fy.isMissing);
  const flaggedYearsCount = chartData.filter((d) => d.highIssueIds.length > 0).length;
  const xAxisInterval = chartData.length > 12 ? ('preserveStartEnd' as const) : 0;

  const revenueLabel =
    summary.latestRevenueInr !== null
      ? formatInrCompact(summary.latestRevenueInr)
      : '—';

  const profitLabel =
    summary.latestProfitInr !== null
      ? formatInrCompact(summary.latestProfitInr)
      : '—';
  const latestIsLoss = summary.latestProfitInr !== null && summary.latestProfitInr < 0;

  let growthValue = '—';
  let growthTone = '';
  let growthIcon: React.ReactNode = <Minus size={20} aria-hidden="true" />;
  let growthFoot: React.ReactNode = 'No year-on-year comparison available';
  if (latestHighIssue && summary.latestRevenueGrowthPct !== null) {
    growthValue = formatPercentageShort(summary.latestRevenueGrowthPct, { signed: true });
    growthTone = 'text-warning';
    growthIcon = <AlertCircle size={20} aria-hidden="true" />;
    growthFoot = (
      <>
        <AlertCircle size={13} aria-hidden="true" />
        {summary.latestRevenueGrowthBasisYear
          ? `vs FY ${summary.latestRevenueGrowthBasisYear} · needs checking`
          : 'Needs checking'}
      </>
    );
  } else if (summary.latestRevenueGrowthPct !== null) {
    const growth = summary.latestRevenueGrowthPct;
    growthValue = formatPercentageShort(growth, { signed: true });
    growthTone = growth < 0 ? 'text-critical' : growth > 0 ? 'text-positive' : '';
    growthIcon =
      growth < 0 ? (
        <ArrowDownRight size={20} aria-hidden="true" />
      ) : growth > 0 ? (
        <ArrowUpRight size={20} aria-hidden="true" />
      ) : (
        <Minus size={20} aria-hidden="true" />
      );
    growthFoot = summary.latestRevenueGrowthBasisYear
      ? `vs FY ${summary.latestRevenueGrowthBasisYear}`
      : 'Compared with the previous year';
  } else if (summary.latestRevenueComparisonStatus === 'missing_previous_year') {
    growthFoot = 'The previous year has no accounts filing';
  } else if (summary.latestRevenueComparisonStatus === 'first_reported_year') {
    growthFoot = 'This is the first year with accounts in the file';
  }

  const marginValue =
    summary.latestMarginPct !== null ? formatPercentage(summary.latestMarginPct) : '—';
  const marginTone =
    summary.latestMarginPct !== null && summary.latestMarginPct < 0 ? 'text-critical' : '';

  return (
    <section id="numbers" className="section numbers-section">
      <div className="container">
        <div className="section-head">
          <div>
            <p className="section-eyebrow">The numbers</p>
            <h2 className="section-title">How revenue and profit changed</h2>
            <p className="section-subtitle">
              All figures are converted to rupees so years can be compared fairly. Every
              figure is shown as filed — nothing is filled in or estimated.
            </p>
          </div>
          {latestFyKey && (
            <span className="badge badge--neutral numbers-latest">
              Latest year · FY {latestFyKey}
            </span>
          )}
        </div>

        <div className="kpi-grid">
          <article className="card kpi-card">
            <div className="kpi-top">
              <span className="kpi-label">
                <span className="kpi-icon kpi-icon--revenue">
                  <TrendingUp size={15} aria-hidden="true" />
                </span>
                Revenue
              </span>
            </div>
            <p className="kpi-value tabular">{revenueLabel}</p>
            <p className="kpi-foot">
              {firstReported && summary.latestFinancialYear
                ? `Compared with ${formatInrCompact(firstReported.revenueInr)} in FY ${firstReported.financialYear}`
                : 'Latest reported revenue'}
            </p>
          </article>

          <article
            className={`card kpi-card ${latestIsLoss ? 'kpi-card--loss' : ''}`}
          >
            <div className="kpi-top">
              <span className="kpi-label">
                <span className="kpi-icon kpi-icon--profit">
                  <Wallet size={15} aria-hidden="true" />
                </span>
                {latestIsLoss ? 'Loss' : 'Profit'}
              </span>
            </div>
            <p className={`kpi-value tabular ${latestIsLoss ? 'text-critical' : 'text-positive'}`}>
              {profitLabel}
            </p>
            <p className="kpi-foot">
              {latestIsLoss
                ? 'A loss was reported for the latest year'
                : summary.latestMarginPct !== null
                  ? `${formatPercentage(summary.latestMarginPct)} of revenue`
                  : 'Latest reported profit'}
            </p>
          </article>

          <article
            className={`card kpi-card ${latestHighIssue ? 'kpi-card--warn' : ''}`}
          >
            <div className="kpi-top">
              <span className="kpi-label">
                <span className="kpi-icon kpi-icon--growth">
                  <ArrowUpRight size={15} aria-hidden="true" />
                </span>
                Revenue growth
              </span>
            </div>
            <p className={`kpi-value kpi-value--icon tabular ${growthTone}`}>
              {growthIcon}
              {growthValue}
            </p>
            <p className={`kpi-foot ${latestHighIssue ? 'kpi-foot--warn' : ''}`}>{growthFoot}</p>
          </article>

          <article className="card kpi-card">
            <div className="kpi-top">
              <span className="kpi-label">
                <span className="kpi-icon kpi-icon--margin">
                  <Percent size={15} aria-hidden="true" />
                </span>
                Profit margin
              </span>
            </div>
            <p className={`kpi-value tabular ${marginTone}`}>{marginValue}</p>
            <p className="kpi-foot">Profit as a share of revenue</p>
          </article>
        </div>

        <div className="charts-grid">
          <figure className="card chart-card">
            <figcaption className="chart-head">
              <div>
                <h3 className="chart-title">Revenue by year</h3>
                <p className="chart-sub">
                  In ₹ crore.
                  {missingYears.length > 0 &&
                    ` FY ${missingYears.map((fy) => fy.financialYear).join(', ')} is blank because no accounts were filed.`}
                </p>
              </div>
              <span className="badge badge--teal">₹ Crore</span>
            </figcaption>
            <div
              className="chart-canvas"
              role="img"
              aria-label="Bar chart of revenue in crore rupees by financial year. Use the table below for exact values."
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{ top: 24, right: 8, left: 0, bottom: 0 }}
                  barCategoryGap="26%"
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e6ebf3" vertical={false} />
                  <XAxis
                    dataKey="axisLabel"
                    interval={xAxisInterval}
                    tickLine={false}
                    axisLine={{ stroke: '#d5deeb' }}
                    tick={{ fontSize: 10, fill: '#5d6b80' }}
                    tickMargin={6}
                  />
                  <YAxis
                    width={40}
                    domain={[0, 'auto']}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={formatTick}
                    tick={{ fontSize: 11, fill: '#5d6b80' }}
                  />
                  <Tooltip
                    content={<ChartTooltip />}
                    cursor={{ fill: 'rgba(49, 87, 200, 0.06)' }}
                    wrapperStyle={{ outline: 'none' }}
                  />
                  {chartData
                    .filter((d) => d.isMissing)
                    .map((d) => (
                      <ReferenceLine
                        key={`missing-${d.fy}`}
                        x={d.axisLabel}
                        stroke="#c9851f"
                        strokeDasharray="4 4"
                        label={{
                          value: 'No filing',
                          position: 'insideTop',
                          fill: '#9d600d',
                          fontSize: 10,
                          fontWeight: 600,
                        }}
                      />
                    ))}
                  <Bar
                    dataKey="revenueCr"
                    name="Revenue (₹ crore)"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={38}
                    isAnimationActive={false}
                  >
                    {chartData.map((d) => (
                      <Cell
                        key={d.fy}
                        fill={d.highIssueIds.length > 0 ? FLAG_COLOR : REVENUE_COLOR}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            {flaggedYearsCount > 0 && (
              <p className="chart-caption">
                <span className="chart-swatch" aria-hidden="true" />
                Amber bars mark years with a high-priority data note.
              </p>
            )}
          </figure>

          <figure className="card chart-card">
            <figcaption className="chart-head">
              <div>
                <h3 className="chart-title">Profit or loss by year</h3>
                <p className="chart-sub">In ₹ lakh. Green is a profit, red is a loss.</p>
              </div>
              <span className="badge badge--teal">₹ Lakh</span>
            </figcaption>
            <div
              className="chart-canvas"
              role="img"
              aria-label="Bar chart of profit or loss in lakh rupees by financial year. Use the table below for exact values."
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{ top: 24, right: 8, left: 0, bottom: 0 }}
                  barCategoryGap="26%"
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e6ebf3" vertical={false} />
                  <XAxis
                    dataKey="axisLabel"
                    interval={xAxisInterval}
                    tickLine={false}
                    axisLine={{ stroke: '#d5deeb' }}
                    tick={{ fontSize: 10, fill: '#5d6b80' }}
                    tickMargin={6}
                  />
                  <YAxis
                    width={44}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={formatTick}
                    tick={{ fontSize: 11, fill: '#5d6b80' }}
                  />
                  <Tooltip
                    content={<ChartTooltip />}
                    cursor={{ fill: 'rgba(49, 87, 200, 0.06)' }}
                    wrapperStyle={{ outline: 'none' }}
                  />
                  <ReferenceLine y={0} stroke="#c3cede" />
                  {chartData
                    .filter((d) => d.isMissing)
                    .map((d) => (
                      <ReferenceLine
                        key={`missing-${d.fy}`}
                        x={d.axisLabel}
                        stroke="#c9851f"
                        strokeDasharray="4 4"
                      />
                    ))}
                  <Bar
                    dataKey="profitLakh"
                    name="Profit (₹ lakh)"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={38}
                    isAnimationActive={false}
                  >
                    {chartData.map((d) => (
                      <Cell
                        key={d.fy}
                        fill={
                          d.profitLakh !== null && d.profitLakh < 0
                            ? LOSS_COLOR
                            : PROFIT_COLOR
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="chart-caption chart-caption--plain">
              A missing year is left blank, never shown as zero.
            </p>
          </figure>
        </div>

        <FinancialTable financialYears={financialYears} issues={issues} />
      </div>
    </section>
  );
}

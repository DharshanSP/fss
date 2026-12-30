import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Minus,
  MousePointer2,
  Percent,
  TrendingUp,
  Wallet,
  X,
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
import { AnimatedNumber } from '../common/AnimatedNumber.tsx';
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
  const [focusedFy, setFocusedFy] = useState<string | null>(null);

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

  const activeDatum = focusedFy
    ? chartData.find((datum) => datum.fy === focusedFy) ?? null
    : null;
  const maxRevenueCr = Math.max(1, ...chartData.map((datum) => datum.revenueCr ?? 0));
  const toggleFocus = (fy: string) => setFocusedFy((prev) => (prev === fy ? null : fy));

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
            <p className="kpi-value tabular">
              {summary.latestRevenueInr !== null ? (
                <AnimatedNumber value={summary.latestRevenueInr} format={formatInrCompact} />
              ) : (
                '—'
              )}
            </p>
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
              {summary.latestProfitInr !== null ? (
                <AnimatedNumber value={summary.latestProfitInr} format={formatInrCompact} />
              ) : (
                '—'
              )}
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
              {summary.latestRevenueGrowthPct !== null ? (
                <AnimatedNumber
                  value={summary.latestRevenueGrowthPct}
                  format={(value) => formatPercentageShort(value, { signed: true })}
                />
              ) : (
                growthValue
              )}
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
            <p className={`kpi-value tabular ${marginTone}`}>
              {summary.latestMarginPct !== null ? (
                <AnimatedNumber value={summary.latestMarginPct} format={formatPercentage} />
              ) : (
                '—'
              )}
            </p>
            <p className="kpi-foot">Profit as a share of revenue</p>
          </article>
        </div>

        <div className="card year-explorer">
          <div className="year-explorer__head">
            <div>
              <p className="year-explorer__eyebrow">Year explorer</p>
              <p className="year-explorer__title">Spotlight any financial year</p>
            </div>
            <p className="year-explorer__hint">
              <MousePointer2 size={13} aria-hidden="true" />
              Pick a year or click a bar in either chart
            </p>
          </div>

          <div className="year-rail" role="group" aria-label="Financial years">
            {chartData.map((datum) => {
              const isActive = activeDatum?.fy === datum.fy;
              const barHeight =
                datum.revenueCr !== null
                  ? 5 + (datum.revenueCr / maxRevenueCr) * 24
                  : 5;
              const pillClasses = [
                'year-pill',
                isActive ? 'is-active' : '',
                datum.isMissing ? 'is-missing' : '',
                datum.highIssueIds.length > 0 ? 'is-flagged' : '',
              ]
                .filter(Boolean)
                .join(' ');

              return (
                <button
                  key={datum.fy}
                  type="button"
                  className={pillClasses}
                  aria-pressed={isActive}
                  aria-label={`FY ${datum.fy}${
                    datum.isMissing ? ', no accounts filed' : ''
                  }${
                    datum.highIssueIds.length > 0
                      ? ', has a high-priority data note'
                      : ''
                  }`}
                  onClick={() => toggleFocus(datum.fy)}
                >
                  <span className="year-pill__spark" aria-hidden="true">
                    {datum.isMissing ? (
                      <span className="year-pill__gap" />
                    ) : (
                      <span
                        className="year-pill__bar"
                        style={{ height: `${barHeight.toFixed(1)}px` }}
                      />
                    )}
                    {datum.highIssueIds.length > 0 && (
                      <span className="year-pill__flag" />
                    )}
                  </span>
                  <span className="year-pill__fy">{datum.axisLabel}</span>
                </button>
              );
            })}
          </div>

          <div
            className={`year-spotlight${activeDatum ? ' is-active' : ''}`}
            aria-live="polite"
          >
            {activeDatum ? (
              <>
                <div className="year-spotlight__main">
                  <span className="year-spotlight__badge">FY {activeDatum.fy}</span>
                  {activeDatum.isMissing ? (
                    <p className="year-spotlight__note">
                      No accounts were filed for this year. It stays a blank gap in
                      the charts — never zero.
                    </p>
                  ) : (
                    <dl className="year-spotlight__stats">
                      <div>
                        <dt>Revenue</dt>
                        <dd className="tabular">
                          {activeDatum.revenueInr !== null
                            ? formatInrCompact(activeDatum.revenueInr)
                            : '—'}
                        </dd>
                      </div>
                      <div>
                        <dt>
                          {activeDatum.profitInr !== null && activeDatum.profitInr < 0
                            ? 'Loss'
                            : 'Profit'}
                        </dt>
                        <dd
                          className={`tabular ${
                            activeDatum.profitInr !== null && activeDatum.profitInr < 0
                              ? 'text-critical'
                              : activeDatum.profitInr !== null
                                ? 'text-positive'
                                : ''
                          }`}
                        >
                          {activeDatum.profitInr !== null
                            ? formatInrCompact(activeDatum.profitInr)
                            : '—'}
                        </dd>
                      </div>
                      <div>
                        <dt>Margin</dt>
                        <dd className="tabular">
                          {activeDatum.marginPct !== null
                            ? formatPercentage(activeDatum.marginPct)
                            : '—'}
                        </dd>
                      </div>
                      <div>
                        <dt>Revenue change</dt>
                        <dd className="tabular">{describeGrowth(activeDatum)}</dd>
                      </div>
                    </dl>
                  )}
                  {activeDatum.highIssueIds.length > 0 &&
                    activeDatum.revenueInr !== null && (
                      <a
                        href={`#issue-${activeDatum.highIssueIds[0]}`}
                        className="year-spotlight__flag"
                      >
                        <AlertCircle size={12} aria-hidden="true" />
                        High-priority data note
                      </a>
                    )}
                </div>
                <div className="year-spotlight__actions">
                  <a
                    href={`#year-${activeDatum.fy}`}
                    className="btn btn-sm year-spotlight__jump"
                  >
                    Open year story
                    <ArrowRight size={14} aria-hidden="true" />
                  </a>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setFocusedFy(null)}
                  >
                    <X size={14} aria-hidden="true" />
                    Clear
                  </button>
                </div>
              </>
            ) : (
              <p className="year-spotlight__idle">
                <MousePointer2 size={14} aria-hidden="true" />
                Select a year to spotlight it across both charts and the table.
              </p>
            )}
          </div>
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
              className="chart-canvas chart-canvas--interactive"
              role="img"
              aria-label="Bar chart of revenue in crore rupees by financial year. Click a bar to spotlight the year, or use the year explorer or table for exact values."
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{ top: 24, right: 8, left: 0, bottom: 0 }}
                  barCategoryGap="26%"
                  syncId="financial-years"
                  onClick={(state) => {
                    const payload = state?.activePayload?.[0]?.payload as
                      | ChartDatum
                      | undefined;
                    if (payload?.fy) toggleFocus(payload.fy);
                  }}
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
                        fillOpacity={
                          activeDatum && activeDatum.fy !== d.fy ? 0.28 : 1
                        }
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
              className="chart-canvas chart-canvas--interactive"
              role="img"
              aria-label="Bar chart of profit or loss in lakh rupees by financial year. Click a bar to spotlight the year, or use the year explorer or table for exact values."
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{ top: 24, right: 8, left: 0, bottom: 0 }}
                  barCategoryGap="26%"
                  syncId="financial-years"
                  onClick={(state) => {
                    const payload = state?.activePayload?.[0]?.payload as
                      | ChartDatum
                      | undefined;
                    if (payload?.fy) toggleFocus(payload.fy);
                  }}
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
                        fillOpacity={
                          activeDatum && activeDatum.fy !== d.fy ? 0.28 : 1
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

        <FinancialTable
          financialYears={financialYears}
          issues={issues}
          focusedFy={activeDatum?.fy ?? null}
        />
      </div>
    </section>
  );
}

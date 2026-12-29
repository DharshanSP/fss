import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, Columns2, Table2 } from 'lucide-react';
import type { FinancialYearData } from '../../types/filing.ts';
import {
  formatInrCompact,
  formatInrExact,
  formatPercentage,
} from '../../utils/formatters.ts';
import { FinancialTable } from './FinancialTable.tsx';
import './FinancialCharts.css';

interface FinancialChartsProps {
  financialYears: FinancialYearData[];
}

interface ChartPoint {
  fy: string;
  revenueCr: number | null;
  profitLakh: number | null;
  revenueInr: number | null;
  profitInr: number | null;
  marginPct: number | null;
  yoyGrowthPct: number | null;
  filingId: string | null;
  isMissing: boolean;
  isRevised: boolean;
  hasDuplicate: boolean;
  originalUnit: string | null;
  isAnomalyDrop: boolean;
}

type ViewMode = 'separate' | 'combined' | 'table';

interface TooltipPayloadItem {
  payload?: ChartPoint;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string;
}

function FinancialTooltip({ active, payload, label }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip__head">
        <strong>FY {label}</strong>
        {point.filingId && <span className="mono chart-tooltip__id">{point.filingId}</span>}
      </div>

      {point.isMissing ? (
        <p className="chart-tooltip__missing">
          No Accounts filing in dataset. Value is intentionally left blank (not zero).
        </p>
      ) : (
        <div className="chart-tooltip__rows">
          <div className="chart-tooltip__row">
            <span>Revenue</span>
            <strong className="tabular">{formatInrCompact(point.revenueInr)}</strong>
          </div>
          <div className="chart-tooltip__row chart-tooltip__row--sub">
            <span>Exact INR</span>
            <span className="mono">{formatInrExact(point.revenueInr)}</span>
          </div>
          <div className="chart-tooltip__row">
            <span>Profit</span>
            <strong
              className={`tabular ${
                point.profitInr !== null && point.profitInr < 0
                  ? 'text-critical'
                  : 'text-positive'
              }`}
            >
              {formatInrCompact(point.profitInr)}
            </strong>
          </div>
          <div className="chart-tooltip__row">
            <span>Profit margin</span>
            <span className="tabular">{formatPercentage(point.marginPct)}</span>
          </div>
          <div className="chart-tooltip__row">
            <span>YoY rev growth</span>
            <span className="tabular">
              {point.yoyGrowthPct !== null
                ? formatPercentage(point.yoyGrowthPct, { signed: true })
                : 'Unavailable'}
            </span>
          </div>
          {(point.isRevised || point.hasDuplicate || point.isAnomalyDrop) && (
            <div className="chart-tooltip__notes">
              {point.isRevised && <span>Revised filing used as primary.</span>}
              {point.hasDuplicate && <span>Duplicate source record merged (counted once).</span>}
              {point.isAnomalyDrop && (
                <span>Sharp decline flagged — verify unit &amp; original filing.</span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function formatFyAxisTick(val: string): string {
  // Compact Indian FY label ("2016-17" -> "16-17") prevents crowding on 375px mobile.
  if (typeof val === 'string' && /^\d{4}-\d{2}$/.test(val)) {
    return val.slice(2);
  }
  return val;
}

function formatCroreTick(val: number): string {
  if (val === 0) return '₹0';
  return `₹${val.toFixed(val % 1 === 0 ? 0 : 1)}Cr`;
}

function formatLakhTick(val: number): string {
  if (val === 0) return '₹0';
  return `${val < 0 ? '-' : ''}₹${Math.abs(val).toFixed(0)}L`;
}

export function FinancialCharts({ financialYears }: FinancialChartsProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('separate');

  const chartData = useMemo<ChartPoint[]>(
    () =>
      financialYears.map((fy) => ({
        fy: fy.financialYear,
        revenueCr: fy.revenueInr !== null ? fy.revenueInr / 10_000_000 : null,
        profitLakh: fy.profitInr !== null ? fy.profitInr / 100_000 : null,
        revenueInr: fy.revenueInr,
        profitInr: fy.profitInr,
        marginPct: fy.profitMarginPct,
        yoyGrowthPct: fy.yoyRevenueGrowthPct,
        filingId: fy.selectedFiling?.id ?? null,
        isMissing: fy.isMissing,
        isRevised: fy.isRevised,
        hasDuplicate: fy.hasDuplicateSource,
        originalUnit: fy.originalUnit,
        isAnomalyDrop: fy.yoyRevenueGrowthPct !== null && fy.yoyRevenueGrowthPct <= -50,
      })),
    [financialYears],
  );

  const missingYears = useMemo(
    () => financialYears.filter((fy) => fy.isMissing).map((fy) => fy.financialYear),
    [financialYears],
  );

  if (financialYears.length === 0) {
    return null;
  }

  return (
    <section className="charts-section" aria-label="Revenue and profit charts">
      <div className="container">
        <div className="charts-toolbar">
          <div className="charts-legend-note">
            {missingYears.length > 0 && (
              <span className="gap-indicator">
                <span className="gap-swatch" aria-hidden="true" />
                Missing FY {missingYears.join(', ')} shown as a gap (never interpolated or zero)
              </span>
            )}
          </div>

          <div className="view-toggle" role="tablist" aria-label="Financial visualization view">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'separate'}
              className={`view-toggle__btn ${viewMode === 'separate' ? 'is-active' : ''}`}
              onClick={() => setViewMode('separate')}
            >
              <Columns2 size={14} aria-hidden="true" />
              <span className="toggle-label--desktop">Separate charts</span>
              <span className="toggle-label--mobile">Separate</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'combined'}
              className={`view-toggle__btn ${viewMode === 'combined' ? 'is-active' : ''}`}
              onClick={() => setViewMode('combined')}
            >
              <BarChart3 size={14} aria-hidden="true" />
              <span className="toggle-label--desktop">Combined view</span>
              <span className="toggle-label--mobile">Combined</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'table'}
              className={`view-toggle__btn ${viewMode === 'table' ? 'is-active' : ''}`}
              onClick={() => setViewMode('table')}
            >
              <Table2 size={14} aria-hidden="true" />
              <span className="toggle-label--desktop">Audit table</span>
              <span className="toggle-label--mobile">Table</span>
            </button>
          </div>
        </div>

        {viewMode === 'separate' && (
          <div className="charts-grid">
            {/* Revenue Trend */}
            <figure className="card chart-card">
              <div className="chart-card__header">
                <div>
                  <h3 className="chart-card__title">Annual revenue trend</h3>
                  <p className="chart-card__subtitle">
                    Normalized to crores (INR). Line breaks across missing financial years.
                  </p>
                </div>
                <span className="badge badge--informational">₹ Crores</span>
              </div>
              <div className="chart-canvas" role="img" aria-label="Line chart showing annual revenue in crores across financial years with a break for missing FY 2020-21">
                <ResponsiveContainer width="100%" height={290}>
                  <LineChart data={chartData} margin={{ top: 18, right: 18, left: 4, bottom: 6 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e8ef" vertical={false} />
                    {missingYears.map((my) => (
                      <ReferenceLine
                        key={`gap-rev-${my}`}
                        x={my}
                        stroke="#D58B22"
                        strokeWidth={2}
                        strokeDasharray="4 4"
                        label={{
                          value: 'Gap',
                          position: 'insideTop',
                          fill: '#B87314',
                          fontSize: 10,
                          fontWeight: 700,
                        }}
                      />
                    ))}
                    <XAxis
                      dataKey="fy"
                      tickFormatter={formatFyAxisTick}
                      tick={{ fontSize: 12, fill: '#526077' }}
                      tickLine={false}
                      axisLine={{ stroke: '#cfd6e3' }}
                    />
                    <YAxis
                      tickFormatter={formatCroreTick}
                      tick={{ fontSize: 12, fill: '#526077' }}
                      tickLine={false}
                      axisLine={false}
                      width={62}
                    />
                    <Tooltip content={<FinancialTooltip />} />
                    <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                    <Line
                      type="linear"
                      dataKey="revenueCr"
                      name="Revenue (₹ Cr)"
                      stroke="#3157C8"
                      strokeWidth={2.5}
                      connectNulls={false}
                      dot={(props) => {
                        const { cx, cy, payload, index } = props;
                        if (cx === undefined || cy === undefined || payload?.isMissing) {
                          return <g key={`empty-dot-${index}`} />;
                        }
                        const fill = payload.isAnomalyDrop
                          ? '#D84A4A'
                          : payload.isRevised
                            ? '#0F7D82'
                            : '#3157C8';
                        return (
                          <circle
                            key={`rev-dot-${payload.fy}`}
                            cx={cx}
                            cy={cy}
                            r={payload.isAnomalyDrop ? 5.5 : 4.2}
                            fill={fill}
                            stroke="#FFFFFF"
                            strokeWidth={2}
                          />
                        );
                      }}
                      activeDot={{ r: 6.5, stroke: '#FFFFFF', strokeWidth: 2 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <figcaption className="chart-caption">
                Red marker indicates a flagged ≥50% YoY revenue drop; teal marker indicates a
                revised filing.
              </figcaption>
            </figure>

            {/* Profit / Loss Trend */}
            <figure className="card chart-card">
              <div className="chart-card__header">
                <div>
                  <h3 className="chart-card__title">Annual profit &amp; loss</h3>
                  <p className="chart-card__subtitle">
                    Normalized to lakhs (INR). Negative values shown below the zero line.
                  </p>
                </div>
                <span className="badge badge--positive">₹ Lakhs</span>
              </div>
              <div className="chart-canvas" role="img" aria-label="Bar chart showing annual net profit and loss in lakhs across financial years">
                <ResponsiveContainer width="100%" height={290}>
                  <BarChart data={chartData} margin={{ top: 18, right: 18, left: 4, bottom: 6 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e8ef" vertical={false} />
                    {missingYears.map((my) => (
                      <ReferenceLine
                        key={`gap-prof-${my}`}
                        x={my}
                        stroke="#D58B22"
                        strokeWidth={2}
                        strokeDasharray="4 4"
                        label={{
                          value: 'Gap',
                          position: 'insideTop',
                          fill: '#B87314',
                          fontSize: 10,
                          fontWeight: 700,
                        }}
                      />
                    ))}
                    <XAxis
                      dataKey="fy"
                      tickFormatter={formatFyAxisTick}
                      tick={{ fontSize: 12, fill: '#526077' }}
                      tickLine={false}
                      axisLine={{ stroke: '#cfd6e3' }}
                    />
                    <YAxis
                      tickFormatter={formatLakhTick}
                      tick={{ fontSize: 12, fill: '#526077' }}
                      tickLine={false}
                      axisLine={false}
                      width={60}
                    />
                    <ReferenceLine y={0} stroke="#697386" strokeWidth={1.2} />
                    <Tooltip content={<FinancialTooltip />} />
                    <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                    <Bar
                      dataKey="profitLakh"
                      name="Net profit / loss (₹ Lakh)"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={42}
                    >
                      {chartData.map((entry) => (
                        <Cell
                          key={`profit-cell-${entry.fy}`}
                          fill={
                            entry.profitLakh === null
                              ? 'transparent'
                              : entry.profitLakh < 0
                                ? '#D84A4A'
                                : '#16845B'
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <figcaption className="chart-caption">
                Green bars show net profit; red bars show net loss below the zero baseline.
              </figcaption>
            </figure>
          </div>
        )}

        {viewMode === 'combined' && (
          <figure className="card chart-card">
            <div className="chart-card__header">
              <div>
                <h3 className="chart-card__title">Combined revenue &amp; profit (dual axis)</h3>
                <p className="chart-card__subtitle">
                  Revenue plotted on left axis (₹ Crores); Profit/Loss plotted on right axis (₹
                  Lakhs) to preserve readability across scales.
                </p>
              </div>
              <span className="badge badge--neutral">Dual Scale</span>
            </div>
            <div className="chart-canvas" role="img" aria-label="Dual axis chart comparing revenue in crores and profit or loss in lakhs">
              <ResponsiveContainer width="100%" height={340}>
                <ComposedChart data={chartData} margin={{ top: 16, right: 16, left: 6, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e8ef" vertical={false} />
                  {missingYears.map((my) => (
                    <ReferenceLine
                      key={`gap-comb-${my}`}
                      yAxisId="rev"
                      x={my}
                      stroke="#D58B22"
                      strokeWidth={2}
                      strokeDasharray="4 4"
                      label={{
                        value: 'Gap',
                        position: 'insideTop',
                        fill: '#B87314',
                        fontSize: 10,
                        fontWeight: 700,
                      }}
                    />
                  ))}
                  <XAxis
                    dataKey="fy"
                    tickFormatter={formatFyAxisTick}
                    tick={{ fontSize: 12, fill: '#526077' }}
                    tickLine={false}
                    axisLine={{ stroke: '#cfd6e3' }}
                  />
                  <YAxis
                    yAxisId="rev"
                    orientation="left"
                    tickFormatter={formatCroreTick}
                    tick={{ fontSize: 12, fill: '#3157C8' }}
                    tickLine={false}
                    axisLine={false}
                    width={62}
                  />
                  <YAxis
                    yAxisId="prof"
                    orientation="right"
                    tickFormatter={formatLakhTick}
                    tick={{ fontSize: 12, fill: '#16845B' }}
                    tickLine={false}
                    axisLine={false}
                    width={58}
                  />
                  <ReferenceLine yAxisId="prof" y={0} stroke="#9aa5b8" strokeDasharray="3 3" />
                  <Tooltip content={<FinancialTooltip />} />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                  <Bar
                    yAxisId="prof"
                    dataKey="profitLakh"
                    name="Profit / Loss (₹ Lakh, right axis)"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={36}
                  >
                    {chartData.map((entry) => (
                      <Cell
                        key={`comb-prof-${entry.fy}`}
                        fill={
                          entry.profitLakh === null
                            ? 'transparent'
                            : entry.profitLakh < 0
                              ? '#E57A7A'
                              : '#6BB89A'
                        }
                      />
                    ))}
                  </Bar>
                  <Line
                    yAxisId="rev"
                    type="linear"
                    dataKey="revenueCr"
                    name="Revenue (₹ Cr, left axis)"
                    stroke="#3157C8"
                    strokeWidth={2.5}
                    connectNulls={false}
                    dot={{ r: 4, fill: '#3157C8', stroke: '#FFFFFF', strokeWidth: 2 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <figcaption className="chart-caption">
              Note: Revenue and profit use separate vertical scales. Refer to exact tooltips or the
              Audit table for direct INR comparisons.
            </figcaption>
          </figure>
        )}

        {viewMode === 'table' && <FinancialTable financialYears={financialYears} />}
      </div>
    </section>
  );
}

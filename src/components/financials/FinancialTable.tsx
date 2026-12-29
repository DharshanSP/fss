import type { FinancialYearData } from '../../types/filing.ts';
import {
  formatIndianNumber,
  formatInrCompact,
  formatInrExact,
  formatPercentage,
} from '../../utils/formatters.ts';
import { RevisedBadge } from '../common/StatusBadge.tsx';
import './FinancialTable.css';

interface FinancialTableProps {
  financialYears: FinancialYearData[];
}

export function FinancialTable({ financialYears }: FinancialTableProps) {
  return (
    <div className="card table-card">
      <div className="table-header">
        <div>
          <h3 className="chart-card__title">Year-by-year normalized audit table</h3>
          <p className="chart-card__subtitle">
            Trace every raw filing unit directly to its normalized INR value and calculated ratio.
          </p>
        </div>
      </div>

      <div className="table-scroll" role="region" aria-label="Scrollable financial audit table">
        <table className="fin-table">
          <thead>
            <tr>
              <th>FY</th>
              <th>Filing ID</th>
              <th>Raw Reported (Unit)</th>
              <th className="num">Revenue (INR)</th>
              <th className="num">Profit / Loss</th>
              <th className="num">Margin</th>
              <th className="num">YoY Rev Growth</th>
              <th>Notes</th>
            </tr>
          </thead>
          <tbody>
            {financialYears.map((fy) => {
              const isDrop =
                fy.yoyRevenueGrowthPct !== null && fy.yoyRevenueGrowthPct <= -50;
              return (
                <tr
                  key={fy.financialYear}
                  className={fy.isMissing ? 'row--missing' : isDrop ? 'row--alert' : ''}
                >
                  <td className="mono fw-600">{fy.financialYear}</td>
                  <td>
                    {fy.selectedFiling ? (
                      <span className="filing-chip">{fy.selectedFiling.id}</span>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </td>
                  <td>
                    {fy.isMissing ? (
                      <span className="text-warning">No Accounts filing</span>
                    ) : (
                      <span className="raw-cell">
                        <span className="tabular">
                          {fy.originalRevenueRaw !== null
                            ? formatIndianNumber(fy.originalRevenueRaw, 2)
                            : '—'}{' '}
                          /{' '}
                          {fy.originalProfitRaw !== null
                            ? formatIndianNumber(fy.originalProfitRaw, 2)
                            : '—'}
                        </span>
                        <span className="unit-pill">{fy.originalUnit ?? 'unknown'}</span>
                      </span>
                    )}
                  </td>
                  <td className="num">
                    {fy.isMissing ? (
                      <span className="text-muted">Not available</span>
                    ) : (
                      <div className="cell-stack">
                        <strong className="tabular">{formatInrCompact(fy.revenueInr)}</strong>
                        <span className="cell-exact mono">{formatInrExact(fy.revenueInr)}</span>
                      </div>
                    )}
                  </td>
                  <td className="num">
                    {fy.isMissing ? (
                      <span className="text-muted">Not available</span>
                    ) : (
                      <strong
                        className={`tabular ${
                          fy.profitInr !== null && fy.profitInr < 0
                            ? 'text-critical'
                            : 'text-positive'
                        }`}
                      >
                        {formatInrCompact(fy.profitInr)}
                      </strong>
                    )}
                  </td>
                  <td className="num tabular">
                    {fy.profitMarginPct !== null
                      ? formatPercentage(fy.profitMarginPct)
                      : '—'}
                  </td>
                  <td className="num tabular">
                    {fy.yoyRevenueGrowthPct !== null ? (
                      <span
                        className={
                          isDrop
                            ? 'text-critical fw-600'
                            : fy.yoyRevenueGrowthPct >= 0
                              ? 'text-positive'
                              : 'text-critical'
                        }
                      >
                        {formatPercentage(fy.yoyRevenueGrowthPct, { signed: true })}
                      </span>
                    ) : (
                      <span className="text-muted small-note">
                        {fy.yoyRevenueComparisonStatus === 'missing_previous_year'
                          ? 'Gap prior FY'
                          : fy.yoyRevenueComparisonStatus === 'first_reported_year'
                            ? 'Base year'
                            : '—'}
                      </span>
                    )}
                  </td>
                  <td>
                    <div className="notes-stack">
                      {fy.isMissing && (
                        <span className="badge badge--medium">Missing FY</span>
                      )}
                      {fy.isRevised && <RevisedBadge />}
                      {fy.hasDuplicateSource && (
                        <span className="badge badge--medium">Deduped</span>
                      )}
                      {fy.isPartialYear && (
                        <span className="badge badge--neutral">Partial year</span>
                      )}
                      {isDrop && (
                        <span className="badge badge--high">Verify unit</span>
                      )}
                      {!fy.isMissing &&
                        !fy.isRevised &&
                        !fy.hasDuplicateSource &&
                        !fy.isPartialYear &&
                        !isDrop && <span className="text-muted small-note">—</span>}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

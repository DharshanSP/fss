import { AlertCircle } from 'lucide-react';
import type { DataQualityIssue, FinancialYearData } from '../../types/filing.ts';
import { formatInrCompact, formatPercentage, formatPercentageShort } from '../../utils/formatters.ts';
import { RevisedBadge } from '../common/StatusBadge.tsx';

interface FinancialTableProps {
  financialYears: FinancialYearData[];
  issues: DataQualityIssue[];
  focusedFy?: string | null;
}

function isHighIssueForYear(issue: DataQualityIssue, financialYear: string): boolean {
  if (issue.severity !== 'high' || issue.affectedFinancialYears.length === 0) return false;
  return issue.affectedFinancialYears[issue.affectedFinancialYears.length - 1] === financialYear;
}

export function FinancialTable({
  financialYears,
  issues,
  focusedFy = null,
}: FinancialTableProps) {
  return (
    <div className="card table-card">
      <div className="table-head">
        <div>
          <h3 className="table-title">Every year at a glance</h3>
          <p className="table-sub">
            The same figures as the charts, with notes on what changed.
          </p>
        </div>
        <span className="badge badge--neutral">Normalised to INR</span>
      </div>

      <div className="table-scroll" tabIndex={0} role="region" aria-label="Financial year table">
        <table className="fy-table">
          <caption className="sr-only">
            Revenue, profit, margin and revenue growth by financial year
          </caption>
          <thead>
            <tr>
              <th scope="col">Year</th>
              <th scope="col" className="num">
                Revenue
              </th>
              <th scope="col" className="num">
                Profit / loss
              </th>
              <th scope="col" className="num">
                Margin
              </th>
              <th scope="col" className="num">
                Change in revenue
              </th>
              <th scope="col">Notes</th>
            </tr>
          </thead>
          <tbody>
            {financialYears.map((fy) => {
              const highIssues = issues.filter((issue) => isHighIssueForYear(issue, fy.financialYear));
              const isLoss = fy.profitInr !== null && fy.profitInr < 0;
              const rowClasses = [
                fy.isMissing ? 'fy-row--missing' : '',
                highIssues.length > 0 ? 'fy-row--flag' : '',
                fy.financialYear === focusedFy ? 'fy-row--focus' : '',
              ]
                .filter(Boolean)
                .join(' ');

              let changeCell: React.ReactNode;
              if (fy.isMissing) {
                changeCell = <span className="table-muted">No filing</span>;
              } else if (fy.yoyRevenueGrowthPct !== null) {
                const growth = fy.yoyRevenueGrowthPct;
                changeCell = (
                  <>
                    <span
                      className={`tabular ${growth < 0 ? 'text-critical' : 'text-positive'}`}
                    >
                      {formatPercentageShort(growth, { signed: true })}
                    </span>
                    {fy.yoyRevenueBasisYear && (
                      <span className="table-basis">vs FY {fy.yoyRevenueBasisYear}</span>
                    )}
                  </>
                );
              } else if (fy.yoyRevenueComparisonStatus === 'missing_previous_year') {
                changeCell = <span className="table-muted">Not comparable</span>;
              } else if (fy.yoyRevenueComparisonStatus === 'first_reported_year') {
                changeCell = <span className="table-muted">First year</span>;
              } else {
                changeCell = <span className="table-muted">—</span>;
              }

              return (
                <tr key={fy.financialYear} className={rowClasses || undefined}>
                  <th scope="row" className="fy-table__year">
                    FY {fy.financialYear}
                  </th>
                  <td className="num tabular">
                    {fy.isMissing ? <span className="table-muted">—</span> : formatInrCompact(fy.revenueInr)}
                  </td>
                  <td
                    className={`num tabular ${
                      isLoss ? 'text-critical' : fy.profitInr !== null ? 'text-positive' : ''
                    }`}
                  >
                    {fy.isMissing ? (
                      <span className="table-muted">—</span>
                    ) : fy.profitInr === null ? (
                      <span className="table-muted">Not reported</span>
                    ) : (
                      formatInrCompact(fy.profitInr)
                    )}
                  </td>
                  <td className="num tabular">
                    {fy.isMissing || fy.profitMarginPct === null ? (
                      <span className="table-muted">—</span>
                    ) : (
                      <span className={fy.profitMarginPct < 0 ? 'text-critical' : undefined}>
                        {formatPercentage(fy.profitMarginPct)}
                      </span>
                    )}
                  </td>
                  <td className="num">{changeCell}</td>
                  <td>
                    <div className="table-notes">
                      {fy.isMissing && <span className="badge badge--medium">No accounts filed</span>}
                      {fy.isPartialYear && <span className="badge badge--neutral">First year</span>}
                      {fy.isRevised && <RevisedBadge label="Revised used" />}
                      {fy.hasDuplicateSource && (
                        <span className="badge badge--low">Duplicate merged</span>
                      )}
                      {highIssues.map((issue) => (
                        <a
                          key={issue.id}
                          href={`#issue-${issue.id}`}
                          className="badge badge--high"
                        >
                          <AlertCircle size={11} aria-hidden="true" />
                          Needs check
                        </a>
                      ))}
                      {!fy.isMissing &&
                        !fy.isPartialYear &&
                        !fy.isRevised &&
                        !fy.hasDuplicateSource &&
                        highIssues.length === 0 && <span className="table-muted">—</span>}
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

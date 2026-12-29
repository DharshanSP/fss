import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ChevronDown,
  Info,
  ShieldCheck,
} from 'lucide-react';
import type { AnomalySeverity, DataQualityIssue } from '../../types/filing.ts';
import { SeverityBadge } from '../common/StatusBadge.tsx';
import './DataQualityPanel.css';

interface DataQualityPanelProps {
  issues: DataQualityIssue[];
  issueCounts: Record<AnomalySeverity, number> & { total: number };
}

type GroupKey = 'critical' | 'warning' | 'informational';

interface IssueGroup {
  key: GroupKey;
  title: string;
  subtitle: string;
  items: DataQualityIssue[];
}

export function DataQualityPanel({ issues, issueCounts }: DataQualityPanelProps) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => {
    // Open high-severity issues by default so reviewers see critical findings immediately.
    const defaults = new Set<string>();
    for (const issue of issues) {
      if (issue.severity === 'high' || issue.severity === 'medium') {
        defaults.add(issue.id);
      }
    }
    return defaults;
  });

  const groups = useMemo<IssueGroup[]>(() => {
    const critical = issues.filter((i) => i.severity === 'high');
    const warning = issues.filter((i) => i.severity === 'medium' || i.severity === 'low');
    const informational = issues.filter((i) => i.severity === 'informational');

    return [
      {
        key: 'critical' as const,
        title: 'Critical · High priority',
        subtitle:
          'Material anomalies or date conflicts that warrant verification against original MCA filings.',
        items: critical,
      },
      {
        key: 'warning' as const,
        title: 'Warnings · Data quality & format',
        subtitle:
          'Duplicates, missing financial years, mixed units, and formatting differences handled deterministically.',
        items: warning,
      },
      {
        key: 'informational' as const,
        title: 'Informational · Context & revisions',
        subtitle:
          'Revised filings, normal business outcomes (net losses), and coverage context.',
        items: informational,
      },
    ].filter((g) => g.items.length > 0);
  }, [issues]);

  const toggleIssue = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <section id="data-quality" className="section">
      <div className="container">
        <div className="section-header">
          <div>
            <p className="section-eyebrow">Data Integrity &amp; Audit Notes</p>
            <h2 className="section-title">Things worth knowing</h2>
            <p className="section-subtitle">
              Every issue below clearly separates <strong>detected facts</strong> from{' '}
              <strong>possible explanations</strong>. Flagged items warrant checking the original
              MCA document — they are not proof of error or wrongdoing.
            </p>
          </div>

          <div className="dq-summary-pills">
            <span className="badge badge--high">{issueCounts.high} critical</span>
            <span className="badge badge--medium">
              {issueCounts.medium + issueCounts.low} warnings
            </span>
            <span className="badge badge--informational">
              {issueCounts.informational} info
            </span>
          </div>
        </div>

        {issues.length === 0 ? (
          <div className="card dq-empty">
            <ShieldCheck size={24} className="text-positive" aria-hidden="true" />
            <p>
              <strong>No data-quality anomalies detected</strong> in the loaded filings dataset.
            </p>
          </div>
        ) : (
          <div className="dq-groups">
            {groups.map((group) => (
              <div key={group.key} className="dq-group">
                <div className="dq-group__head">
                  <div className="dq-group__title-wrap">
                    {group.key === 'critical' && (
                      <AlertCircle size={17} className="text-critical" aria-hidden="true" />
                    )}
                    {group.key === 'warning' && (
                      <AlertTriangle size={17} className="text-warning" aria-hidden="true" />
                    )}
                    {group.key === 'informational' && (
                      <Info size={17} className="dq-info-icon" aria-hidden="true" />
                    )}
                    <h3 className="dq-group__title">{group.title}</h3>
                    <span className="dq-group__count">{group.items.length}</span>
                  </div>
                  <p className="dq-group__subtitle">{group.subtitle}</p>
                </div>

                <div className="dq-list">
                  {group.items.map((issue) => {
                    const isOpen = expandedIds.has(issue.id);
                    return (
                      <article
                        key={issue.id}
                        className={`card dq-card dq-card--${issue.severity}`}
                      >
                        <button
                          type="button"
                          className="dq-card__trigger"
                          aria-expanded={isOpen}
                          onClick={() => toggleIssue(issue.id)}
                        >
                          <div className="dq-card__meta">
                            <SeverityBadge severity={issue.severity} />
                            <span
                              className={`badge ${
                                issue.affectsFinancialCalculations
                                  ? 'badge--neutral'
                                  : 'badge--teal'
                              }`}
                            >
                              {issue.affectsFinancialCalculations
                                ? 'Affects financial figures'
                                : 'Does not change totals'}
                            </span>
                            {issue.affectedFinancialYears.map((fy) => (
                              <span key={fy} className="timeline-fy">
                                FY {fy}
                              </span>
                            ))}
                            {issue.affectedFilingIds.map((fid) => (
                              <span key={fid} className="filing-chip">
                                {fid}
                              </span>
                            ))}
                          </div>

                          <div className="dq-card__headline">
                            <div>
                              <h4 className="dq-card__title">{issue.title}</h4>
                              <p className="dq-card__desc">{issue.description}</p>
                            </div>
                            <ChevronDown
                              size={18}
                              className={`timeline-chevron ${isOpen ? 'is-open' : ''}`}
                              aria-hidden="true"
                            />
                          </div>
                        </button>

                        {isOpen && (
                          <div className="dq-card__body">
                            <div className="dq-block">
                              <h5 className="dq-block__label">Observed fact</h5>
                              <p>{issue.factSummary}</p>
                            </div>

                            <div className="dq-block">
                              <h5 className="dq-block__label">What the system did</h5>
                              <p>{issue.handlingDecision}</p>
                            </div>

                            <div className="dq-block">
                              <h5 className="dq-block__label">
                                What the original filing says
                              </h5>
                              <p className="mono dq-excerpt">{issue.originalFilingExcerpt}</p>
                            </div>

                            {issue.possibleExplanations.length > 0 && (
                              <div className="dq-block">
                                <h5 className="dq-block__label">
                                  Possible explanations (requires verification)
                                </h5>
                                <ul className="dq-bullets">
                                  {issue.possibleExplanations.map((exp, idx) => (
                                    <li key={idx}>{exp}</li>
                                  ))}
                                </ul>
                              </div>
                            )}

                            <div className="dq-detection-note">
                              <strong>Detection rule:</strong> {issue.detectionExplanation}
                            </div>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

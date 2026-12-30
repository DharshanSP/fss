import { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Info,
  Layers,
  ShieldCheck,
} from 'lucide-react';
import type {
  AnomalySeverity,
  DataQualityIssue,
} from '../../types/filing.ts';
import { SeverityBadge } from '../common/StatusBadge.tsx';
import './DataQualityPanel.css';

interface DataQualityPanelProps {
  issues: DataQualityIssue[];
  issueCounts: Record<AnomalySeverity, number> & { total: number };
  filingCount: number;
}

type GroupKey = 'check' | 'handled' | 'notes';

interface IssueGroup {
  key: GroupKey;
  title: string;
  subtitle: string;
  items: DataQualityIssue[];
}

const GROUP_PREVIEW_LIMIT = 6;

function severityIcon(severity: AnomalySeverity) {
  if (severity === 'high') return <AlertCircle size={17} aria-hidden="true" />;
  if (severity === 'medium') return <AlertTriangle size={17} aria-hidden="true" />;
  if (severity === 'low') return <Layers size={17} aria-hidden="true" />;
  return <Info size={17} aria-hidden="true" />;
}

interface IssueCardProps {
  issue: DataQualityIssue;
  expanded: boolean;
  onToggle: () => void;
}

function IssueCard({ issue, expanded, onToggle }: IssueCardProps) {
  const years = issue.affectedFinancialYears.slice(0, 3);
  const extraYears = issue.affectedFinancialYears.length - years.length;
  const filingIds = issue.affectedFilingIds.slice(0, 4);
  const extraFilingIds = issue.affectedFilingIds.length - filingIds.length;

  return (
    <article
      id={`issue-${issue.id}`}
      className={`card dq-card dq-card--${issue.severity}`}
    >
      <div className="dq-card__top">
        <span className={`dq-card__icon dq-card__icon--${issue.severity}`}>
          {severityIcon(issue.severity)}
        </span>
        <div className="dq-card__heading">
          <div className="dq-card__meta">
            <SeverityBadge severity={issue.severity} />
            {years.map((year) => (
              <span key={year} className="badge badge--neutral">
                FY {year}
              </span>
            ))}
            {extraYears > 0 && (
              <span className="badge badge--neutral">+{extraYears} more years</span>
            )}
            {filingIds.map((id) => (
              <span key={id} className="filing-chip">
                {id}
              </span>
            ))}
            {extraFilingIds > 0 && (
              <span className="filing-chip">+{extraFilingIds} more</span>
            )}
          </div>
          <h3 className="dq-card__title break-anywhere">{issue.title}</h3>
        </div>
      </div>

      <p className="dq-card__desc break-anywhere">{issue.description}</p>

      <div className="dq-handled">
        <CheckCircle2 size={15} aria-hidden="true" />
        <p className="break-anywhere">
          <strong>What we did:</strong> {issue.handlingDecision}
        </p>
      </div>

      <button
        type="button"
        className="dq-toggle"
        aria-expanded={expanded}
        aria-controls={`issue-details-${issue.id}`}
        onClick={onToggle}
      >
        {expanded ? 'Hide the working' : 'See the filing and how we spotted it'}
        <ChevronDown
          size={15}
          className={`dq-toggle__chev ${expanded ? 'is-open' : ''}`}
          aria-hidden="true"
        />
      </button>

      {expanded && (
        <div id={`issue-details-${issue.id}`} className="dq-details">
          <div className="dq-detail-block">
            <h4>What the filing says</h4>
            <p className="dq-excerpt mono break-anywhere">{issue.originalFilingExcerpt}</p>
          </div>

          {issue.possibleExplanations.length > 0 && (
            <div className="dq-detail-block">
              <h4>
                {issue.possibleExplanations.length === 1
                  ? 'A possible explanation'
                  : 'Possible explanations'}
              </h4>
              <ul className="dq-bullets">
                {issue.possibleExplanations.map((explanation, idx) => (
                  <li key={idx} className="break-anywhere">
                    {explanation}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="dq-detail-block">
            <h4>How we spotted it</h4>
            <p className="dq-detail-text break-anywhere">{issue.detectionExplanation}</p>
          </div>
        </div>
      )}
    </article>
  );
}

export function DataQualityPanel({
  issues,
  issueCounts,
  filingCount,
}: DataQualityPanelProps) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [expandedGroups, setExpandedGroups] = useState<Set<GroupKey>>(() => new Set());

  const allGroups: IssueGroup[] = [
    {
      key: 'check',
      title: 'Worth a closer look',
      subtitle:
        'These could change how you read the numbers. They are shown as filed and flagged — check the original document before relying on them.',
      items: issues.filter((issue) => issue.severity === 'high'),
    },
    {
      key: 'handled',
      title: 'Handled while preparing the numbers',
      subtitle:
        'Duplicates, gaps and formatting differences we resolved so the figures stay consistent.',
      items: issues.filter(
        (issue) => issue.severity === 'medium' || issue.severity === 'low',
      ),
    },
    {
      key: 'notes',
      title: 'Good to know',
      subtitle:
        'Context that is not a data error — first-year effects, losses, revisions and missing annual returns.',
      items: issues.filter((issue) => issue.severity === 'informational'),
    },
  ];
  const groups = allGroups.filter((group) => group.items.length > 0);

  const handledCount = issueCounts.medium + issueCounts.low;
  const filingWord = filingCount === 1 ? 'filing' : 'filings';
  const thingWord = issues.length === 1 ? 'thing' : 'things';

  const toggleIssue = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleGroup = (key: GroupKey) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  return (
    <section id="data-notes" className="section dq-section">
      <div className="container">
        <div className="section-head">
          <div>
            <p className="section-eyebrow">Data notes</p>
            <h2 className="section-title">What we found in the filings — and what we did</h2>
            <p className="section-subtitle">
              {issues.length === 0
                ? `From ${filingCount} unique ${filingWord}, nothing looked unusual or needed explaining.`
                : `From ${filingCount} unique ${filingWord} we found ${issues.length} ${thingWord} worth explaining.${
                    issueCounts.high > 0
                      ? ` ${issueCounts.high} need a closer look; the rest were handled or noted below.`
                      : ' All of them were handled or noted below.'
                  }`}
            </p>
          </div>

          {issues.length > 0 && (
            <div className="dq-summary" aria-label="Data notes summary">
              {issueCounts.high > 0 && (
                <span className="badge badge--high">
                  <AlertCircle size={12} aria-hidden="true" />
                  {issueCounts.high} to check
                </span>
              )}
              {handledCount > 0 && (
                <span className="badge badge--low">{handledCount} handled</span>
              )}
              {issueCounts.informational > 0 && (
                <span className="badge badge--informational">
                  {issueCounts.informational} for context
                </span>
              )}
            </div>
          )}
        </div>

        {issues.length === 0 ? (
          <div className="card dq-empty">
            <span className="dq-empty__icon">
              <ShieldCheck size={22} aria-hidden="true" />
            </span>
            <div>
              <h3>No data issues found</h3>
              <p>
                Nothing in these filings needed fixing, merging or flagging. The figures are
                shown exactly as filed.
              </p>
            </div>
          </div>
        ) : (
          <div className="dq-groups">
            {groups.map((group) => {
              const showAll = expandedGroups.has(group.key);
              const items = showAll
                ? group.items
                : group.items.slice(0, GROUP_PREVIEW_LIMIT);
              const hiddenCount = group.items.length - items.length;

              return (
                <div key={group.key} className="dq-group">
                  <div className="dq-group__head">
                    <h3 className="dq-group__title">
                      {group.title}
                      <span className="dq-group__count">{group.items.length}</span>
                    </h3>
                    <p className="dq-group__sub">{group.subtitle}</p>
                  </div>

                  <div className="dq-list">
                    {items.map((issue) => (
                      <IssueCard
                        key={issue.id}
                        issue={issue}
                        expanded={expandedIds.has(issue.id)}
                        onToggle={() => toggleIssue(issue.id)}
                      />
                    ))}
                  </div>

                  {hiddenCount > 0 && (
                    <button
                      type="button"
                      className="btn btn-sm dq-show-all"
                      onClick={() => toggleGroup(group.key)}
                    >
                      {showAll
                        ? 'Show fewer'
                        : `Show all ${group.items.length} in this group`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

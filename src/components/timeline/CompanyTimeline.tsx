import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  ChevronDown,
  Coins,
  FileCheck2,
  FileSpreadsheet,
  GitCompareArrows,
  Landmark,
  Users,
} from 'lucide-react';
import type { CompanyEvent, EventCategory } from '../../types/filing.ts';
import { RevisedBadge, SeverityBadge } from '../common/StatusBadge.tsx';
import './CompanyTimeline.css';

interface CompanyTimelineProps {
  events: CompanyEvent[];
}

type CategoryFilter = 'all' | 'highlights' | EventCategory;

const FILTER_OPTIONS: Array<{ id: CategoryFilter; label: string }> = [
  { id: 'all', label: 'All events' },
  { id: 'highlights', label: 'Key milestones' },
  { id: 'accounts', label: 'Accounts' },
  { id: 'director', label: 'Board' },
  { id: 'loan', label: 'Loans' },
  { id: 'capital', label: 'Capital' },
  { id: 'annual_return', label: 'Annual returns' },
];

const CATEGORY_META: Record<
  EventCategory,
  { label: string; colorClass: string }
> = {
  incorporation: { label: 'Incorporation', colorClass: 'tl-icon--navy' },
  capital: { label: 'Share capital', colorClass: 'tl-icon--teal' },
  loan: { label: 'Loan / charge', colorClass: 'tl-icon--amber' },
  director: { label: 'Board change', colorClass: 'tl-icon--accent' },
  accounts: { label: 'Accounts', colorClass: 'tl-icon--blue' },
  annual_return: { label: 'Annual return', colorClass: 'tl-icon--slate' },
  other: { label: 'Filing', colorClass: 'tl-icon--slate' },
};

function CategoryIcon({ category }: { category: EventCategory }) {
  switch (category) {
    case 'incorporation':
      return <Building2 size={15} aria-hidden="true" />;
    case 'capital':
      return <Coins size={15} aria-hidden="true" />;
    case 'loan':
      return <Landmark size={15} aria-hidden="true" />;
    case 'director':
      return <Users size={15} aria-hidden="true" />;
    case 'accounts':
      return <FileSpreadsheet size={15} aria-hidden="true" />;
    case 'annual_return':
      return <FileCheck2 size={15} aria-hidden="true" />;
    default:
      return <FileCheck2 size={15} aria-hidden="true" />;
  }
}

export function CompanyTimeline({ events }: CompanyTimelineProps) {
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => {
    const initial = new Set<string>();
    for (const evt of events) {
      if (evt.isChronologyConflict || evt.isRevised) {
        initial.add(evt.id);
      }
    }
    return initial;
  });

  const filteredEvents = useMemo(() => {
    if (filter === 'all') return events;
    if (filter === 'highlights') {
      return events.filter(
        (evt) =>
          evt.category === 'incorporation' ||
          evt.category === 'capital' ||
          evt.category === 'loan' ||
          evt.category === 'director' ||
          evt.isRevised ||
          evt.isChronologyConflict ||
          (evt.category === 'annual_return' && evt.filingIds.length > 0),
      );
    }
    return events.filter((evt) => evt.category === filter);
  }, [events, filter]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  if (events.length === 0) return null;

  return (
    <section id="timeline" className="section">
      <div className="container">
        <div className="section-header">
          <div>
            <p className="section-eyebrow">Company Story</p>
            <h2 className="section-title">Chronological filing timeline</h2>
            <p className="section-subtitle">
              Sorted strictly by normalized ISO filing date. Click any milestone to inspect raw
              dates, normalized values, and provenance.
            </p>
          </div>
          <span className="timeline-count">
            Showing {filteredEvents.length} of {events.length} events
          </span>
        </div>

        <div className="tl-filter-bar" role="group" aria-label="Filter timeline by event category">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`tl-filter-btn ${filter === opt.id ? 'is-active' : ''}`}
              aria-pressed={filter === opt.id}
              onClick={() => setFilter(opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <ol className="timeline-list">
          {filteredEvents.map((evt) => {
            const isExpanded = expandedIds.has(evt.id);
            const meta = CATEGORY_META[evt.category];
            const showMixedDateNote = evt.originalDates.some(
              (raw) => raw !== null && evt.dateIso !== null && raw !== evt.dateIso,
            );

            return (
              <li
                key={evt.id}
                className={`timeline-item ${evt.isChronologyConflict ? 'timeline-item--conflict' : ''}`}
              >
                <div className="timeline-rail" aria-hidden="true">
                  <span
                    className={`tl-icon ${
                      evt.isChronologyConflict ? 'tl-icon--critical' : meta.colorClass
                    }`}
                  >
                    {evt.isChronologyConflict ? (
                      <AlertCircle size={15} />
                    ) : (
                      <CategoryIcon category={evt.category} />
                    )}
                  </span>
                </div>

                <div className="card timeline-card">
                  <button
                    type="button"
                    className="timeline-card__trigger"
                    aria-expanded={isExpanded}
                    onClick={() => toggleExpand(evt.id)}
                  >
                    <div className="timeline-card__top">
                      <span className="timeline-date mono">{evt.dateDisplay}</span>
                      <span className="timeline-cat">{meta.label}</span>
                      {evt.financialYear && (
                        <span className="timeline-fy">FY {evt.financialYear}</span>
                      )}
                      {evt.filingIds.map((fid) => (
                        <span key={fid} className="filing-chip">
                          {fid}
                        </span>
                      ))}
                      {evt.isChronologyConflict && (
                        <span className="badge badge--high">
                          <AlertCircle size={12} aria-hidden="true" />
                          Date conflict
                        </span>
                      )}
                      {evt.isRevised && <RevisedBadge />}
                      {evt.isDeduplicated && (
                        <span className="badge badge--medium">
                          <GitCompareArrows size={12} aria-hidden="true" />
                          2 merged
                        </span>
                      )}
                      {!evt.isChronologyConflict &&
                        !evt.isRevised &&
                        !evt.isDeduplicated &&
                        evt.severity === 'high' && (
                          <SeverityBadge severity="high" compact />
                        )}
                    </div>

                    <div className="timeline-card__main">
                      <div>
                        <h3 className="timeline-card__title">{evt.title}</h3>
                        <p className="timeline-card__desc">{evt.description}</p>
                      </div>
                      <ChevronDown
                        size={18}
                        className={`timeline-chevron ${isExpanded ? 'is-open' : ''}`}
                        aria-hidden="true"
                      />
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="timeline-card__details">
                      <dl className="tl-detail-grid">
                        <div className="tl-detail-item">
                          <dt>Normalized ISO date</dt>
                          <dd className="mono">{evt.dateIso ?? 'Invalid / missing'}</dd>
                        </div>
                        <div className="tl-detail-item">
                          <dt>Original date string{evt.originalDates.length > 1 ? 's' : ''}</dt>
                          <dd className="mono">
                            {evt.originalDates.map((d) => d ?? 'missing').join(' · ')}
                            {showMixedDateNote ? ' (normalized)' : ''}
                          </dd>
                        </div>
                        {evt.details.map((item, idx) => (
                          <div key={idx} className="tl-detail-item">
                            <dt>{item.label}</dt>
                            <dd>{item.value}</dd>
                          </div>
                        ))}
                      </dl>

                      {evt.relatedIssueIds.length > 0 && (
                        <div className="tl-issue-link-row">
                          <a href="#data-quality" className="tl-issue-link">
                            See related audit note{evt.relatedIssueIds.length > 1 ? 's' : ''} in
                            &ldquo;Things worth knowing&rdquo; →
                          </a>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

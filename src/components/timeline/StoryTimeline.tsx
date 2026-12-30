import { useState } from 'react';
import {
  AlertCircle,
  Building2,
  ChevronDown,
  Coins,
  FileCheck2,
  FileText,
  Landmark,
  Users,
} from 'lucide-react';
import type {
  CompanyEvent,
  DataQualityIssue,
  EventCategory,
  NormalizedFiling,
} from '../../types/filing.ts';
import type { CompanyStory, StoryChapter } from '../../utils/story.ts';
import {
  formatIndianNumber,
  formatInrCompact,
  formatInrExact,
  formatOriginalAmount,
  formatPercentage,
  formatPercentageShort,
} from '../../utils/formatters.ts';
import { RevisedBadge } from '../common/StatusBadge.tsx';
import './StoryTimeline.css';

interface StoryTimelineProps {
  story: CompanyStory;
  issues: DataQualityIssue[];
}

const MAX_VISIBLE_YEARS = 12;
const EVENT_PREVIEW_LIMIT = 4;
const FILING_PREVIEW_LIMIT = 10;

function joinNames(names: string[]): string {
  if (names.length === 0) return '';
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

function EventIcon({ category }: { category: EventCategory }) {
  switch (category) {
    case 'incorporation':
      return <Building2 size={14} aria-hidden="true" />;
    case 'capital':
      return <Coins size={14} aria-hidden="true" />;
    case 'loan':
      return <Landmark size={14} aria-hidden="true" />;
    case 'director':
      return <Users size={14} aria-hidden="true" />;
    case 'annual_return':
      return <FileCheck2 size={14} aria-hidden="true" />;
    default:
      return <FileText size={14} aria-hidden="true" />;
  }
}

function isPrimaryYearIssue(issue: DataQualityIssue, chapter: StoryChapter): boolean {
  if (issue.affectedFinancialYears.length > 0) {
    return (
      issue.affectedFinancialYears[issue.affectedFinancialYears.length - 1] ===
      chapter.financialYear
    );
  }
  const filingIds = new Set(chapter.filings.map((filing) => filing.id));
  return issue.affectedFilingIds.some((id) => filingIds.has(id));
}

function describeFiling(filing: NormalizedFiling): string {
  const revenueInr = filing.revenue?.inr ?? null;
  const profitInr = filing.profit?.inr ?? null;

  switch (filing.knownForm) {
    case 'Accounts': {
      const parts: string[] = [];
      const revenuePart =
        revenueInr !== null ? `revenue of ${formatInrCompact(revenueInr)}` : null;
      const profitPart =
        profitInr !== null
          ? `${profitInr < 0 ? 'a loss of' : 'a profit of'} ${formatInrCompact(Math.abs(profitInr))}`
          : null;
      const summary = [revenuePart, profitPart].filter(Boolean).join(' and ');
      parts.push(summary || 'No usable revenue or profit figures');

      const reported: string[] = [];
      if (filing.revenue?.originalValue !== null && filing.revenue?.originalValue !== undefined) {
        reported.push(`${formatOriginalAmount(filing.revenue)} revenue`);
      }
      if (filing.profit?.originalValue !== null && filing.profit?.originalValue !== undefined) {
        reported.push(`${formatOriginalAmount(filing.profit)} profit`);
      }
      if (reported.length > 0) parts.push(`Reported as ${reported.join(' and ')}`);
      if (filing.revisionStatus === 'revised') parts.push('Revised filing used for the year');
      if (filing.revisionStatus === 'superseded') {
        parts.push('Original filing, later replaced by the revised one');
      }
      return `${parts.join('. ')}.`;
    }
    case 'Incorporation': {
      const bits: string[] = [];
      if (filing.capital?.inr !== null && filing.capital?.inr !== undefined) {
        bits.push(`Initial capital ${formatInrExact(filing.capital.inr)}`);
      }
      if (filing.directors && filing.directors.length > 0) {
        bits.push(`Founding directors: ${joinNames(filing.directors)}`);
      }
      return bits.length > 0 ? `${bits.join(' · ')}.` : 'Incorporation filing.';
    }
    case 'Annual return':
      return filing.shareholders !== null
        ? `${formatIndianNumber(filing.shareholders)} shareholder${filing.shareholders === 1 ? '' : 's'} reported.`
        : 'Annual return filed.';
    case 'Share allotment': {
      const bits: string[] = [];
      if (filing.shares !== null) bits.push(`${formatIndianNumber(filing.shares)} shares allotted`);
      if (filing.raised?.inr !== null && filing.raised?.inr !== undefined) {
        bits.push(`${formatInrExact(filing.raised.inr)} raised`);
      }
      return bits.length > 0 ? `${bits.join(' · ')}.` : 'Share allotment filed.';
    }
    case 'Loan registered':
    case 'Loan repaid': {
      const bits: string[] = [];
      if (filing.lender) bits.push(filing.lender);
      if (filing.loanAmount?.inr !== null && filing.loanAmount?.inr !== undefined) {
        bits.push(formatInrExact(filing.loanAmount.inr));
      }
      const verb = filing.knownForm === 'Loan registered' ? 'Loan registered' : 'Loan repaid';
      return bits.length > 0 ? `${verb} · ${bits.join(' · ')}.` : `${verb}.`;
    }
    case 'Director left':
    case 'Director joined': {
      if (!filing.directorName) return `${filing.form} filing.`;
      return filing.knownForm === 'Director left'
        ? `${filing.directorName} left the board.`
        : `${filing.directorName} joined the board.`;
    }
    default:
      return filing.note ? `${filing.form} · ${filing.note}` : `${filing.form} filing.`;
  }
}

interface EventRowProps {
  event: CompanyEvent;
  showConflictLink?: boolean;
}

function EventRow({ event, showConflictLink = true }: EventRowProps) {
  const conflictIssueId = event.relatedIssueIds[0];
  return (
    <li className={`story-event ${event.isChronologyConflict ? 'story-event--conflict' : ''}`}>
      <span className="event-icon" aria-hidden="true">
        <EventIcon category={event.category} />
      </span>
      <div className="story-event__body">
        <p className="event-text break-anywhere">{event.description}</p>
        <div className="event-meta">
          <span>{event.dateDisplay}</span>
          {event.isChronologyConflict && showConflictLink && conflictIssueId && (
            <a href={`#issue-${conflictIssueId}`} className="badge badge--high">
              <AlertCircle size={11} aria-hidden="true" />
              Date conflict — see why
            </a>
          )}
          {event.isChronologyConflict && (!conflictIssueId || !showConflictLink) && (
            <span className="badge badge--high">Date conflict</span>
          )}
          {event.isRevised && <span className="badge badge--informational">Revised</span>}
        </div>
      </div>
    </li>
  );
}

export function StoryTimeline({ story, issues }: StoryTimelineProps) {
  const [showAllYears, setShowAllYears] = useState(false);
  const [expandedEventYears, setExpandedEventYears] = useState<Set<string>>(new Set());

  const { chapters } = story;
  if (chapters.length === 0 && story.unplacedEvents.length === 0) return null;

  const hiddenYearsCount = Math.max(0, chapters.length - MAX_VISIBLE_YEARS);
  const visibleChapters =
    showAllYears || hiddenYearsCount === 0 ? chapters : chapters.slice(-MAX_VISIBLE_YEARS);

  const toggleEventYear = (financialYear: string) => {
    setExpandedEventYears((prev) => {
      const next = new Set(prev);
      if (next.has(financialYear)) next.delete(financialYear);
      else next.add(financialYear);
      return next;
    });
  };

  const filingWord = (count: number) => (count === 1 ? 'filing' : 'filings');

  return (
    <section id="timeline" className="section story-section">
      <div className="container">
        <div className="section-head">
          <div>
            <p className="section-eyebrow">Year by year</p>
            <h2 className="section-title">The company story, one year at a time</h2>
            <p className="section-subtitle">
              Each chapter explains what the filings show for that year — and what else was
              on record. Open the filings link to see the documents behind it.
            </p>
          </div>
        </div>

        {hiddenYearsCount > 0 && !showAllYears && (
          <div className="card timeline-more">
            <p>
              Showing the latest {MAX_VISIBLE_YEARS} of {chapters.length} years.{' '}
              {hiddenYearsCount} earlier {hiddenYearsCount === 1 ? 'year is' : 'years are'} in
              the file too.
            </p>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setShowAllYears(true)}
            >
              Show all {chapters.length} years
            </button>
          </div>
        )}

        <ol className="story-list">
          {visibleChapters.map((chapter) => {
            const highIssues = chapter.flaggedIssueIds
              .map((id) => issues.find((issue) => issue.id === id))
              .filter(
                (issue): issue is DataQualityIssue =>
                  issue !== undefined &&
                  issue.severity === 'high' &&
                  isPrimaryYearIssue(issue, chapter),
              );

            const eventsExpanded = expandedEventYears.has(chapter.financialYear);
            const visibleEvents = eventsExpanded
              ? chapter.events
              : chapter.events.slice(0, EVENT_PREVIEW_LIMIT);
            const hiddenEventCount = chapter.events.length - visibleEvents.length;

            const shownFilings = chapter.filings.slice(0, FILING_PREVIEW_LIMIT);
            const extraFilings = chapter.filings.length - shownFilings.length;

            const isLoss = chapter.profitInr !== null && chapter.profitInr < 0;
            const growthClass =
              highIssues.length > 0
                ? 'text-warning'
                : chapter.growthPct === null
                  ? ''
                  : chapter.growthPct < 0
                    ? 'text-critical'
                    : chapter.growthPct > 0
                      ? 'text-positive'
                      : '';

            const dotClass = chapter.isMissing
              ? 'story-dot story-dot--missing'
              : highIssues.length > 0
                ? 'story-dot story-dot--flag'
                : 'story-dot';

            return (
              <li key={chapter.financialYear} className="story-item">
                <div className="story-rail" aria-hidden="true">
                  <span className={dotClass} />
                </div>

                <article
                  className={`card story-card ${
                    chapter.isMissing ? 'story-card--missing' : ''
                  }`}
                  id={`year-${chapter.financialYear}`}
                >
                  <header className="story-card__head">
                    <div className="story-year">
                      <span className="story-year__fy">FY</span>
                      <span className="story-year__value">{chapter.financialYear}</span>
                    </div>
                    <div className="story-badges">
                      {chapter.isPartialYear && (
                        <span className="badge badge--neutral">First year</span>
                      )}
                      {chapter.isRevised && <RevisedBadge label="Revised used" />}
                      {chapter.hasDuplicateSource && (
                        <span className="badge badge--low">Duplicate merged</span>
                      )}
                      {chapter.isMissing && (
                        <span className="badge badge--medium">No accounts</span>
                      )}
                      {highIssues.map((issue) => (
                        <a
                          key={issue.id}
                          href={`#issue-${issue.id}`}
                          className="badge badge--high"
                        >
                          <AlertCircle size={12} aria-hidden="true" />
                          Needs a closer look
                        </a>
                      ))}
                    </div>
                  </header>

                  <h3 className="story-headline break-anywhere">{chapter.headline}</h3>
                  <p className="story-body break-anywhere">{chapter.body}</p>

                  {chapter.hasAccounts && (
                    <dl className="story-stats">
                      <div className="story-stat">
                        <dt>Revenue</dt>
                        <dd className="tabular">
                          {chapter.revenueInr !== null
                            ? formatInrCompact(chapter.revenueInr)
                            : '—'}
                        </dd>
                      </div>
                      <div className="story-stat">
                        <dt>{isLoss ? 'Loss' : 'Profit'}</dt>
                        <dd
                          className={`tabular ${
                            isLoss
                              ? 'text-critical'
                              : chapter.profitInr !== null
                                ? 'text-positive'
                                : ''
                          }`}
                        >
                          {chapter.profitInr !== null
                            ? formatInrCompact(chapter.profitInr)
                            : '—'}
                        </dd>
                      </div>
                      <div className="story-stat">
                        <dt>Margin</dt>
                        <dd
                          className={`tabular ${
                            chapter.marginPct !== null && chapter.marginPct < 0
                              ? 'text-critical'
                              : ''
                          }`}
                        >
                          {chapter.marginPct !== null
                            ? formatPercentage(chapter.marginPct)
                            : '—'}
                        </dd>
                      </div>
                      <div className="story-stat">
                        <dt>Change in revenue</dt>
                        <dd className={`tabular ${growthClass}`}>
                          {chapter.growthPct !== null
                            ? formatPercentageShort(chapter.growthPct, { signed: true })
                            : '—'}
                          {chapter.growthPct !== null && chapter.growthBaselineYear && (
                            <span className="story-stat__note">
                              vs FY {chapter.growthBaselineYear}
                            </span>
                          )}
                        </dd>
                      </div>
                    </dl>
                  )}

                  {chapter.events.length > 0 && (
                    <div className="story-events">
                      <h4 className="story-events__title">Also on record this year</h4>
                      <ul className="story-event-list">
                        {visibleEvents.map((event) => (
                          <EventRow key={event.id} event={event} />
                        ))}
                      </ul>
                      {chapter.events.length > EVENT_PREVIEW_LIMIT && (
                        <button
                          type="button"
                          className="story-more-btn"
                          aria-expanded={eventsExpanded}
                          onClick={() => toggleEventYear(chapter.financialYear)}
                        >
                          {eventsExpanded
                            ? 'Show fewer events'
                            : `Show ${hiddenEventCount} more event${hiddenEventCount === 1 ? '' : 's'}`}
                        </button>
                      )}
                    </div>
                  )}

                  {chapter.filings.length > 0 && (
                    <details className="story-details">
                      <summary className="story-details__summary">
                        <ChevronDown
                          size={14}
                          className="story-details__chev"
                          aria-hidden="true"
                        />
                        View the {chapter.filings.length}{' '}
                        {filingWord(chapter.filings.length)} behind this year
                      </summary>
                      <ul className="story-filings">
                        {shownFilings.map((filing) => (
                          <li key={`${filing.id}-${filing.sourceIndex}`}>
                            <div className="filing-line">
                              <span className="filing-chip">{filing.id}</span>
                              <span className="filing-form">{filing.form}</span>
                              <span className="filing-date">{filing.filed.original ?? 'Date not given'}</span>
                            </div>
                            <p className="filing-summary break-anywhere">
                              {describeFiling(filing)}
                            </p>
                          </li>
                        ))}
                      </ul>
                      {extraFilings > 0 && (
                        <p className="story-filings__more">
                          … and {extraFilings} more {filingWord(extraFilings)} in this year.
                        </p>
                      )}
                    </details>
                  )}
                </article>
              </li>
            );
          })}
        </ol>

        {story.unplacedEvents.length > 0 && (
          <div className="card timeline-unplaced">
            <h3 className="timeline-unplaced__title">Filings without a clear year</h3>
            <p className="timeline-unplaced__sub">
              These events could not be placed in a financial year because their date is
              missing or unclear. They are shown separately rather than guessed.
            </p>
            <ul className="story-event-list">
              {story.unplacedEvents.map((event) => (
                <EventRow key={event.id} event={event} />
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

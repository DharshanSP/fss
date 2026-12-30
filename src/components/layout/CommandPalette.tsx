import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUp,
  BookOpen,
  Calculator,
  CalendarDays,
  Compass,
  CornerDownLeft,
  Download,
  Info,
  Layers,
  Search,
  ShieldAlert,
  TrendingUp,
  X,
} from 'lucide-react';
import type {
  AnomalySeverity,
  DataQualityIssue,
  ProcessedDataset,
} from '../../types/filing.ts';
import {
  formatInrCompact,
  formatPercentageShort,
} from '../../utils/formatters.ts';
import { NAV_ITEMS } from './navItems.ts';
import './CommandPalette.css';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  dataset: ProcessedDataset | null;
  hasCompanyReport: boolean;
  hasNumbers: boolean;
  onDownload: () => void;
}

interface CommandItem {
  id: string;
  label: string;
  hint: string;
  searchText: string;
  icon: React.ReactNode;
  meta?: React.ReactNode;
  onSelect: () => void;
}

interface CommandGroup {
  key: string;
  label: string;
  items: CommandItem[];
}

const SEVERITY_LABELS: Record<AnomalySeverity, string> = {
  high: 'High priority',
  medium: 'Medium',
  low: 'Low',
  informational: 'Context',
};

const SEVERITY_ICONS: Record<AnomalySeverity, React.ReactNode> = {
  high: <AlertCircle size={16} aria-hidden="true" />,
  medium: <AlertTriangle size={16} aria-hidden="true" />,
  low: <Layers size={16} aria-hidden="true" />,
  informational: <Info size={16} aria-hidden="true" />,
};

const SECTION_ICONS: Record<string, React.ReactNode> = {
  '#overview': <Compass size={16} aria-hidden="true" />,
  '#numbers': <TrendingUp size={16} aria-hidden="true" />,
  '#timeline': <BookOpen size={16} aria-hidden="true" />,
  '#data-notes': <ShieldAlert size={16} aria-hidden="true" />,
  '#method': <Calculator size={16} aria-hidden="true" />,
};

const SECTION_HINTS: Record<string, string> = {
  '#overview': 'The short version, key facts and data check',
  '#numbers': 'Headline figures, charts and the year explorer',
  '#timeline': 'One chapter for every financial year',
  '#data-notes': 'Every flag, what we did and how we spotted it',
  '#method': 'How the numbers were prepared, in plain English',
};

function isHighIssueForYear(issue: DataQualityIssue, financialYear: string): boolean {
  if (issue.severity !== 'high' || issue.affectedFinancialYears.length === 0) return false;
  return (
    issue.affectedFinancialYears[issue.affectedFinancialYears.length - 1] === financialYear
  );
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function CommandPalette({
  open,
  onClose,
  dataset,
  hasCompanyReport,
  hasNumbers,
  onDownload,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);

    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const rafId = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus();
    };
  }, [open]);

  if (!open) return null;

  const goToId = (id: string) => {
    onClose();
    window.requestAnimationFrame(() => {
      const el = document.getElementById(id);
      const reduce = prefersReducedMotion();
      if (!el) {
        window.location.hash = id;
        return;
      }
      if (window.location.hash !== `#${id}`) {
        window.location.hash = id;
      } else {
        el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      }
    });
  };

  const sectionItems: CommandItem[] = NAV_ITEMS.filter(
    (item) => item.href !== '#numbers' || hasNumbers,
  ).map((item) => ({
    id: `section-${item.href.slice(1)}`,
    label: item.label,
    hint: SECTION_HINTS[item.href] ?? 'Jump to this section',
    searchText: `${item.label} section jump go ${SECTION_HINTS[item.href] ?? ''}`.toLowerCase(),
    icon: SECTION_ICONS[item.href] ?? <Compass size={16} aria-hidden="true" />,
    onSelect: () => goToId(item.href.slice(1)),
  }));

  const issues = dataset?.issues ?? [];
  const financialYears = dataset?.financialYears ?? [];

  const yearItems: CommandItem[] = [...financialYears].reverse().map((fy) => {
    const flagged = issues.some((issue) => isHighIssueForYear(issue, fy.financialYear));
    const hint = fy.isMissing
      ? 'No accounts filed — shown as a blank gap'
      : [
          fy.revenueInr !== null ? `Revenue ${formatInrCompact(fy.revenueInr)}` : null,
          fy.profitInr !== null
            ? `${fy.profitInr < 0 ? 'Loss' : 'Profit'} ${formatInrCompact(Math.abs(fy.profitInr))}`
            : null,
          fy.yoyRevenueGrowthPct !== null
            ? `${formatPercentageShort(fy.yoyRevenueGrowthPct, { signed: true })} revenue`
            : null,
        ]
          .filter(Boolean)
          .join(' · ') || 'Accounts year';

    return {
      id: `year-${fy.financialYear}`,
      label: `FY ${fy.financialYear}`,
      hint,
      searchText: `fy year ${fy.financialYear} ${hint}`.toLowerCase(),
      icon: <CalendarDays size={16} aria-hidden="true" />,
      meta: flagged ? (
        <span className="cmd-badge cmd-badge--high">Check</span>
      ) : fy.isMissing ? (
        <span className="cmd-badge cmd-badge--warn">Gap</span>
      ) : undefined,
      onSelect: () => goToId(`year-${fy.financialYear}`),
    };
  });

  const issueItems: CommandItem[] = issues.map((issue) => ({
    id: `issue-${issue.id}`,
    label: issue.title,
    hint: `${SEVERITY_LABELS[issue.severity]}${
      issue.affectedFinancialYears.length > 0
        ? ` · FY ${issue.affectedFinancialYears.join(', ')}`
        : ''
    }`,
    searchText: [
      issue.title,
      issue.description,
      issue.handlingDecision,
      issue.code,
      issue.severity,
      ...issue.affectedFilingIds,
      ...issue.affectedFinancialYears.map((year) => `FY ${year}`),
    ]
      .join(' ')
      .toLowerCase(),
    icon: SEVERITY_ICONS[issue.severity],
    meta: (
      <span
        className={`cmd-badge cmd-badge--issue-${issue.severity}`}
      >
        {SEVERITY_LABELS[issue.severity]}
      </span>
    ),
    onSelect: () => goToId(`issue-${issue.id}`),
  }));

  const actionItems: CommandItem[] = [
    {
      id: 'action-download',
      label: 'Download filings (JSON)',
      hint: 'Save the source filings file to your computer',
      searchText: 'download export json filings save file',
      icon: <Download size={16} aria-hidden="true" />,
      onSelect: () => {
        onDownload();
        onClose();
      },
    },
    {
      id: 'action-top',
      label: 'Back to top',
      hint: 'Return to the start of the report',
      searchText: 'back to top top start beginning scroll up home',
      icon: <ArrowUp size={16} aria-hidden="true" />,
      onSelect: () => goToId('top'),
    },
  ];

  const allGroups: CommandGroup[] = [
    { key: 'sections', label: 'Sections', items: sectionItems },
    { key: 'years', label: 'Financial years', items: yearItems },
    { key: 'issues', label: 'Data notes', items: issueItems },
    { key: 'actions', label: 'Actions', items: actionItems },
  ];

  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const filteredGroups = allGroups
    .map((group) => ({
      ...group,
      items:
        tokens.length === 0
          ? group.items
          : group.items.filter((item) =>
              tokens.every((token) => item.searchText.includes(token)),
            ),
    }))
    .filter((group) => group.items.length > 0);

  const flatItems = filteredGroups.flatMap((group) => group.items);
  const indexById = new Map(flatItems.map((item, index) => [item.id, index]));
  const safeIndex = flatItems.length === 0 ? -1 : Math.min(activeIndex, flatItems.length - 1);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (flatItems.length > 0) {
        setActiveIndex((safeIndex + 1) % flatItems.length);
      }
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (flatItems.length > 0) {
        setActiveIndex((safeIndex - 1 + flatItems.length) % flatItems.length);
      }
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      flatItems[safeIndex]?.onSelect();
      return;
    }
    if (event.key === 'Tab') {
      const focusables = dialogRef.current?.querySelectorAll<HTMLElement>('input, button');
      if (!focusables || focusables.length === 0) return;
      const focusableList = Array.from(focusables);
      const first = focusableList[0];
      const last = focusableList[focusableList.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  };

  const resultCount = flatItems.length;

  return (
    <div
      className="cmd-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="cmd-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Quick search and jump"
        onKeyDown={handleKeyDown}
      >
        <div className="cmd-search">
          <Search size={18} className="cmd-search__icon" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            className="cmd-search__input"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            placeholder="Search sections, years, data notes…"
            aria-label="Search the company report"
            role="combobox"
            aria-expanded="true"
            aria-controls="cmd-listbox"
            aria-autocomplete="list"
            aria-activedescendant={
              safeIndex >= 0 ? `cmd-option-${safeIndex}` : undefined
            }
            autoComplete="off"
            spellCheck={false}
          />
          <button
            type="button"
            className="cmd-close"
            onClick={onClose}
            aria-label="Close quick search"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        {!hasCompanyReport || flatItems.length === 0 ? (
          <div className="cmd-empty">
            <span className="cmd-empty__icon" aria-hidden="true">
              <Search size={20} />
            </span>
            <p className="cmd-empty__title">
              {hasCompanyReport
                ? `No matches for “${query.trim()}”`
                : 'No report loaded yet'}
            </p>
            <p className="cmd-empty__hint">
              {hasCompanyReport
                ? 'Try a year (2023), a section (numbers) or a topic (loan, duplicate, revised).'
                : 'Load a filings file to search its sections, years and data notes.'}
            </p>
          </div>
        ) : (
          <div
            id="cmd-listbox"
            className="cmd-list"
            role="listbox"
            aria-label="Search results"
          >
            {filteredGroups.map((group) => (
              <div
                key={group.key}
                className="cmd-group"
                role="group"
                aria-label={group.label}
              >
                <p className="cmd-group__label" aria-hidden="true">
                  {group.label}
                </p>
                {group.items.map((item) => {
                  const index = indexById.get(item.id) ?? -1;
                  const isActive = index === safeIndex;
                  return (
                    <div
                      key={item.id}
                      id={`cmd-option-${index}`}
                      role="option"
                      aria-selected={isActive}
                      className={`cmd-option${isActive ? ' is-active' : ''}`}
                      onMouseEnter={() => setActiveIndex(index)}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={item.onSelect}
                    >
                      <span className="cmd-option__icon">{item.icon}</span>
                      <span className="cmd-option__text">
                        <span className="cmd-option__label">{item.label}</span>
                        <span className="cmd-option__hint">{item.hint}</span>
                      </span>
                      {item.meta && (
                        <span className="cmd-option__meta">{item.meta}</span>
                      )}
                      <CornerDownLeft
                        size={14}
                        className="cmd-option__enter"
                        aria-hidden="true"
                      />
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        )}

        <div className="cmd-foot">
          <span className="cmd-foot__keys">
            <kbd>↑</kbd>
            <kbd>↓</kbd>
            <span>move</span>
            <kbd>Enter</kbd>
            <span>open</span>
            <kbd>Esc</kbd>
            <span>close</span>
          </span>
          <span className="cmd-foot__count">
            {resultCount} {resultCount === 1 ? 'result' : 'results'}
          </span>
        </div>
      </div>
    </div>
  );
}

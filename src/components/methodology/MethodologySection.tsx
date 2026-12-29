import {
  Calculator,
  CalendarClock,
  CopyCheck,
  GitCompareArrows,
  Scale,
  SearchCheck,
  UnfoldVertical,
} from 'lucide-react';
import './MethodologySection.css';

const RULES = [
  {
    icon: Scale,
    title: 'Unit normalization',
    body: 'All monetary fields are converted into exact INR before comparison or math: 1 lakh = 1,00,000 INR and 1 crore = 1,00,00,000 INR. Original reported values and units remain preserved alongside normalized INR.',
  },
  {
    icon: CalendarClock,
    title: 'Date normalization',
    body: 'Valid YYYY-MM-DD and DD/MM/YYYY strings are validated against real Gregorian calendar rules and converted to ISO format (YYYY-MM-DD) for chronological sorting while retaining original date strings.',
  },
  {
    icon: CopyCheck,
    title: 'Duplicate handling',
    body: 'Each filing receives a deterministic content fingerprint built from normalized fields (ISO date, INR values, form type, ID). Identical duplicates are counted once, preferring ISO format as canonical, while preserving every source row.',
  },
  {
    icon: GitCompareArrows,
    title: 'Revised filing precedence',
    body: 'When multiple unique Accounts filings exist for a financial year, filings explicitly marked "Revised" take precedence (latest filing date breaks ties). Original filings stay available for historical comparison and are never added together.',
  },
  {
    icon: UnfoldVertical,
    title: 'Missing financial years',
    body: 'The full financial year sequence is generated from incorporation/earliest accounts through the latest reported year. Missing years appear as explicit null gaps — never zero, never interpolated, and YoY growth is blocked across gaps.',
  },
  {
    icon: Calculator,
    title: 'Financial calculation rules',
    body: 'Profit margin = profit ÷ revenue (only when revenue > 0). YoY revenue growth compares strictly consecutive reported years. When profit swings across zero (loss to profit or vice versa), signed INR delta is shown instead of a misleading percentage.',
  },
  {
    icon: SearchCheck,
    title: 'Anomaly detection',
    body: 'Flags duplicate records, conflicting IDs, loan chronology inversions, sharp YoY revenue declines (≥50%), extreme surges (≥1,000%), mixed units/date formats, missing years, invalid inputs, and sparse annual returns. Facts are separated from hypotheses.',
  },
] as const;

export function MethodologySection() {
  return (
    <section id="methodology" className="section">
      <div className="container">
        <div className="section-header">
          <div>
            <p className="section-eyebrow">Transparency &amp; Reproducibility</p>
            <h2 className="section-title">Methodology &amp; data pipeline</h2>
            <p className="section-subtitle">
              Deterministic client-side processing pipeline designed so every headline figure can
              be audited back to its original filing JSON.
            </p>
          </div>
        </div>

        <div className="pipeline-strip card" aria-label="Data processing pipeline stages">
          {[
            'Raw JSON',
            'Schema validation',
            'Date & unit normalization',
            'Duplicate detection',
            'Revision resolution',
            'FY aggregation & math',
            'Anomaly engine',
          ].map((stage, idx, arr) => (
            <div key={stage} className="pipeline-step">
              <span className="pipeline-step__num">{idx + 1}</span>
              <span className="pipeline-step__label">{stage}</span>
              {idx < arr.length - 1 && (
                <span className="pipeline-arrow" aria-hidden="true">
                  →
                </span>
              )}
            </div>
          ))}
        </div>

        <div className="methodology-grid">
          {RULES.map(({ icon: Icon, title, body }) => (
            <article key={title} className="card methodology-card">
              <div className="methodology-icon" aria-hidden="true">
                <Icon size={17} />
              </div>
              <h3 className="methodology-card__title">{title}</h3>
              <p className="methodology-card__body">{body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

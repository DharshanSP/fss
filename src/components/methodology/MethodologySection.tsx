import {
  Calculator,
  CalendarClock,
  CopyCheck,
  Download,
  Scale,
  SearchCheck,
  UnfoldVertical,
} from 'lucide-react';
import './MethodologySection.css';

interface MethodologySectionProps {
  onDownload: () => void;
}

const RULES = [
  {
    icon: Scale,
    title: 'One currency, one scale',
    body: 'Rupees, lakhs and crores are all converted to rupees before any comparison: 1 lakh = ₹1,00,000 and 1 crore = ₹1,00,00,000. The original figure and unit stay in the file.',
  },
  {
    icon: CalendarClock,
    title: 'Dates in one order',
    body: 'Both YYYY-MM-DD and DD/MM/YYYY dates are checked against the real calendar, then sorted in one standard order. The original date text is kept.',
  },
  {
    icon: CopyCheck,
    title: 'Duplicates counted once',
    body: "Identical filings are counted once for all calculations. When a year has a filing marked 'Revised', the revised figures replace the original — the two are never added together.",
  },
  {
    icon: UnfoldVertical,
    title: 'Missing years stay missing',
    body: 'A year without an accounts filing is shown as a blank gap, never as zero. Growth is not calculated across that gap.',
  },
  {
    icon: Calculator,
    title: 'Simple, stated maths',
    body: 'Profit margin is profit ÷ revenue, shown only when revenue is above zero. Revenue growth compares back-to-back years. When profit moves between loss and profit, we show the rupee change instead of a misleading percentage.',
  },
  {
    icon: SearchCheck,
    title: 'Flags are not fixes',
    body: "When something looks unusual, we show the figure as filed and explain what to check. A flag means 'check the original document', not 'this is wrong'.",
  },
];

export function MethodologySection({ onDownload }: MethodologySectionProps) {
  return (
    <section id="method" className="section method-section">
      <div className="container">
        <div className="section-head">
          <div>
            <p className="section-eyebrow">How we prepared the numbers</p>
            <h2 className="section-title">Our working, in plain English</h2>
            <p className="section-subtitle">
              Every figure on this page comes straight from the filings file. Nothing is
              estimated, filled in or silently corrected.
            </p>
          </div>
        </div>

        <div className="card method-card">
          <ol className="method-list">
            {RULES.map((rule) => {
              const Icon = rule.icon;
              return (
                <li key={rule.title} className="method-item">
                  <span className="method-icon" aria-hidden="true">
                    <Icon size={16} />
                  </span>
                  <div>
                    <h3>{rule.title}</h3>
                    <p>{rule.body}</p>
                  </div>
                </li>
              );
            })}
          </ol>

          <div className="method-footer">
            <p>
              Spotted something that looks wrong? Every flag in{' '}
              <a href="#data-notes" className="method-link">
                Data notes
              </a>{' '}
              shows what the filing says, what we did, and how we spotted it.
            </p>
            <button type="button" className="btn" onClick={onDownload}>
              <Download size={15} aria-hidden="true" />
              Download filings (JSON)
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

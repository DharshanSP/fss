import './Footer.css';

interface FooterProps {
  note: string | null;
  sourceLabel: string;
}

export function Footer({ note, sourceLabel }: FooterProps) {
  return (
    <footer className="site-footer">
      <div className="container site-footer__inner">
        <div className="footer-left">
          <p className="footer-brand">
            <strong>FileSure</strong> · Company Story Intelligence View
          </p>
          <p className="footer-note">
            {note ??
              'Figures are derived directly from the loaded filings JSON without invented master data or silent edits.'}
          </p>
        </div>
        <div className="footer-right">
          <span className="filing-chip">{sourceLabel}</span>
          <span className="footer-meta">
            All monetary values normalized to INR · Indian number formatting
          </span>
        </div>
      </div>
    </footer>
  );
}

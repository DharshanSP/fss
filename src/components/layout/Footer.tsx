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
            <strong>FileSure</strong> · Company Story
          </p>
          <p className="footer-note">
            {note ??
              'Every figure comes straight from the filings JSON. Nothing is estimated, filled in or silently changed.'}
          </p>
        </div>
        <div className="footer-right">
          <span className="filing-chip">{sourceLabel}</span>
          <span className="footer-meta">Figures in INR · Indian number formatting</span>
        </div>
      </div>
    </footer>
  );
}

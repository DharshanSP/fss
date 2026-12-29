import { useEffect, useState } from 'react';
import { FileCode2, Menu, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import './Header.css';

interface HeaderProps {
  hasData: boolean;
  highIssueCount: number;
  totalIssueCount: number;
  sourceMode: 'default' | 'custom';
  onOpenJsonModal: () => void;
}

const NAV_ITEMS = [
  { href: '#overview', label: 'Overview' },
  { href: '#financials', label: 'Financials' },
  { href: '#timeline', label: 'Timeline' },
  { href: '#data-quality', label: 'Things worth knowing' },
  { href: '#methodology', label: 'Methodology' },
] as const;

export function Header({
  hasData,
  highIssueCount,
  totalIssueCount,
  sourceMode,
  onOpenJsonModal,
}: HeaderProps) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header className={`site-header ${scrolled ? 'site-header--scrolled' : ''}`}>
      <div className="container site-header__inner">
        <a href="#top" className="brand-link" aria-label="FileSure company report home">
          <span className="brand-mark" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <path
                d="M5 4.5h14v3.2H8.6v3.1h8.2v3.1H8.6V19.5H5V4.5Z"
                fill="currentColor"
              />
              <circle cx="17.8" cy="17.8" r="2.6" fill="#5EEAD4" />
            </svg>
          </span>
          <span className="brand-text">
            <span className="brand-name">FileSure</span>
            <span className="brand-divider" aria-hidden="true" />
            <span className="brand-product">Company Story</span>
          </span>
        </a>

        {hasData && (
          <nav className="pill-nav" aria-label="Primary report sections">
            {NAV_ITEMS.map((item) => (
              <a key={item.href} href={item.href} className="pill-nav__link">
                {item.label}
              </a>
            ))}
          </nav>
        )}

        <div className="header-actions">
          {hasData && (
            <a
              href="#data-quality"
              className={`quality-pill ${highIssueCount > 0 ? 'quality-pill--alert' : 'quality-pill--clean'}`}
              title={`${totalIssueCount} data-quality notes detected`}
            >
              {highIssueCount > 0 ? (
                <ShieldAlert size={14} aria-hidden="true" />
              ) : (
                <ShieldCheck size={14} aria-hidden="true" />
              )}
              <span>
                {highIssueCount > 0
                  ? `${highIssueCount} to verify`
                  : `${totalIssueCount} notes`}
              </span>
            </a>
          )}

          <button
            type="button"
            className={`btn btn-sm ${sourceMode === 'custom' ? 'btn-primary' : ''}`}
            aria-label="Inspect or test JSON data"
            onClick={onOpenJsonModal}
          >
            <FileCode2 size={14} aria-hidden="true" />
            <span className="header-json-label">JSON Data</span>
          </button>

          {hasData && (
            <button
              type="button"
              className="btn btn-ghost btn-sm mobile-menu-btn"
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-drawer"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
            >
              {mobileMenuOpen ? (
                <X size={18} aria-hidden="true" />
              ) : (
                <Menu size={18} aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </div>

      {hasData && mobileMenuOpen && (
        <nav
          id="mobile-nav-drawer"
          className="mobile-nav"
          aria-label="Mobile report sections"
        >
          <div className="container mobile-nav__inner">
            {NAV_ITEMS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="mobile-nav__link"
                onClick={() => setMobileMenuOpen(false)}
              >
                {item.label}
              </a>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}

import { useEffect, useState } from 'react';
import { Check, Download, Menu, X } from 'lucide-react';
import './Header.css';

interface HeaderProps {
  hasData: boolean;
  hasNumbers: boolean;
  onDownload: () => void;
  downloaded: boolean;
}

const NAV_ITEMS = [
  { href: '#overview', label: 'Overview' },
  { href: '#numbers', label: 'Numbers' },
  { href: '#timeline', label: 'Year by year' },
  { href: '#data-notes', label: 'Data notes' },
  { href: '#method', label: 'Method' },
] as const;

export function Header({ hasData, hasNumbers, onDownload, downloaded }: HeaderProps) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navItems = NAV_ITEMS.filter(
    (item) => item.href !== '#numbers' || hasNumbers,
  );

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const downloadLabel = downloaded ? 'Downloaded' : 'Download JSON';

  return (
    <header className={`site-header ${scrolled ? 'site-header--scrolled' : ''}`}>
      <div className="container site-header__inner">
        <a href="#top" className="brand-link" aria-label="FileSure company report home">
          <span className="brand-mark" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <path d="M5 4.5h14v3.2H8.6v3.1h8.2v3.1H8.6V19.5H5V4.5Z" fill="currentColor" />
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
          <nav className="pill-nav" aria-label="Report sections">
            {navItems.map((item) => (
              <a key={item.href} href={item.href} className="pill-nav__link">
                {item.label}
              </a>
            ))}
          </nav>
        )}

        <div className="header-actions">
          {hasData && (
            <button
              type="button"
              className="btn btn-primary btn-sm header-download"
              onClick={onDownload}
              aria-label="Download filings as JSON"
            >
              {downloaded ? (
                <Check size={15} aria-hidden="true" />
              ) : (
                <Download size={15} aria-hidden="true" />
              )}
              <span className="header-download__label">{downloadLabel}</span>
            </button>
          )}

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
                <X size={19} aria-hidden="true" />
              ) : (
                <Menu size={19} aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </div>

      {hasData && mobileMenuOpen && (
        <nav id="mobile-nav-drawer" className="mobile-nav" aria-label="Report sections">
          <div className="container mobile-nav__inner">
            {navItems.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="mobile-nav__link"
                onClick={() => setMobileMenuOpen(false)}
              >
                {item.label}
              </a>
            ))}
            <button
              type="button"
              className="btn btn-primary mobile-nav__download"
              onClick={() => {
                onDownload();
                setMobileMenuOpen(false);
              }}
            >
              {downloaded ? (
                <Check size={16} aria-hidden="true" />
              ) : (
                <Download size={16} aria-hidden="true" />
              )}
              {downloaded ? 'Downloaded' : 'Download filings (JSON)'}
            </button>
          </div>
        </nav>
      )}
    </header>
  );
}

import { useEffect, useState } from 'react';
import { Check, Download, Menu, Search, X } from 'lucide-react';
import { NAV_ITEMS } from './navItems.ts';
import './Header.css';

interface HeaderProps {
  hasData: boolean;
  hasNumbers: boolean;
  onDownload: () => void;
  onOpenPalette: () => void;
  downloaded: boolean;
}

export function Header({
  hasData,
  hasNumbers,
  onDownload,
  onOpenPalette,
  downloaded,
}: HeaderProps) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [shortcutLabel] = useState(() => {
    if (typeof navigator === 'undefined') return 'Ctrl K';
    return /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent)
      ? '⌘ K'
      : 'Ctrl K';
  });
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

  useEffect(() => {
    if (!hasData) return;
    const sectionIds = NAV_ITEMS.filter(
      (item) => item.href !== '#numbers' || hasNumbers,
    ).map((item) => item.href.slice(1));

    let rafId = 0;

    const compute = () => {
      const header = document.querySelector<HTMLElement>('.site-header');
      const probe = (header?.getBoundingClientRect().height ?? 64) + 120;
      let current: string | null = sectionIds[0] ?? null;

      for (const id of sectionIds) {
        const el = document.getElementById(id);
        if (!el) continue;
        if (el.getBoundingClientRect().top <= probe) current = id;
      }

      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
        current = sectionIds[sectionIds.length - 1] ?? current;
      }

      setActiveId((prev) => (prev === current ? prev : current));
    };

    const onScroll = () => {
      if (rafId !== 0) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        compute();
      });
    };

    compute();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onScroll) : null;
    observer?.observe(document.body);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      observer?.disconnect();
    };
  }, [hasData, hasNumbers]);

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
            {navItems.map((item) => {
              const isActive = activeId === item.href.slice(1);
              return (
                <a
                  key={item.href}
                  href={item.href}
                  className={`pill-nav__link${isActive ? ' is-active' : ''}`}
                  aria-current={isActive ? 'location' : undefined}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>
        )}

        <div className="header-actions">
          {hasData && (
            <button
              type="button"
              className="cmd-trigger"
              onClick={onOpenPalette}
              aria-label={`Jump to a section, year or data note (${shortcutLabel})`}
              aria-keyshortcuts="Control+K Meta+K"
            >
              <Search size={15} aria-hidden="true" />
              <span className="cmd-trigger__label">Jump to…</span>
              <kbd className="cmd-trigger__kbd" aria-hidden="true">
                {shortcutLabel}
              </kbd>
            </button>
          )}

          {hasData && (
            <button
              type="button"
              className={`btn btn-primary btn-sm header-download${
                downloaded ? ' is-success' : ''
              }`}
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
            <button
              type="button"
              className="mobile-nav__link mobile-nav__search"
              onClick={() => {
                onOpenPalette();
                setMobileMenuOpen(false);
              }}
            >
              <Search size={16} aria-hidden="true" />
              Jump to a section or year
            </button>
            {navItems.map((item) => {
              const isActive = activeId === item.href.slice(1);
              return (
                <a
                  key={item.href}
                  href={item.href}
                  className={`mobile-nav__link${isActive ? ' is-active' : ''}`}
                  aria-current={isActive ? 'location' : undefined}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  {item.label}
                </a>
              );
            })}
            <button
              type="button"
              className={`btn btn-primary mobile-nav__download${
                downloaded ? ' is-success' : ''
              }`}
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

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Info } from 'lucide-react';
import { DataQualityPanel } from './components/anomalies/DataQualityPanel.tsx';
import { LoadingSkeleton } from './components/common/LoadingSkeleton.tsx';
import { StateMessage } from './components/common/StateMessage.tsx';
import { CommandPalette } from './components/layout/CommandPalette.tsx';
import { Footer } from './components/layout/Footer.tsx';
import { GlowScrollIndicator } from './components/layout/GlowScrollIndicator.tsx';
import { Header } from './components/layout/Header.tsx';
import { InteractiveBackdrop } from './components/layout/InteractiveBackdrop.tsx';
import { MethodologySection } from './components/methodology/MethodologySection.tsx';
import { NumbersSection } from './components/numbers/NumbersSection.tsx';
import { CompanyHero } from './components/overview/CompanyHero.tsx';
import { StoryTimeline } from './components/timeline/StoryTimeline.tsx';
import { useFilingsData } from './hooks/useFilingsData.ts';
import { useScrollReveal } from './hooks/useScrollReveal.ts';
import type { DatasetStatus } from './types/filing.ts';
import { buildCompanyStory } from './utils/story.ts';

type ErrorStatus = Exclude<DatasetStatus, 'ready' | 'no_accounts'>;

export default function App() {
  const { isLoading, sourceLabel, dataset, rawText, loadDefault } = useFilingsData();
  const [downloaded, setDownloaded] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const downloadTimerRef = useRef<number | null>(null);

  const hasCompanyReport =
    dataset !== null &&
    (dataset.status === 'ready' || dataset.status === 'no_accounts');

  useScrollReveal(hasCompanyReport);

  const openPalette = useCallback(() => setPaletteOpen(true), []);
  const closePalette = useCallback(() => setPaletteOpen(false), []);

  useEffect(() => {
    if (!hasCompanyReport) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        (event.ctrlKey || event.metaKey) &&
        !event.altKey &&
        event.key.toLowerCase() === 'k'
      ) {
        event.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hasCompanyReport]);

  useEffect(() => {
    if (!hasCompanyReport && paletteOpen) {
      setPaletteOpen(false);
    }
  }, [hasCompanyReport, paletteOpen]);

  const story = useMemo(
    () => (dataset && hasCompanyReport ? buildCompanyStory(dataset) : null),
    [dataset, hasCompanyReport],
  );

  const handleDownload = useCallback(() => {
    if (!dataset) return;

    const content =
      rawText ||
      JSON.stringify(
        {
          company: dataset.company?.name ?? '',
          filings: dataset.normalizedFilings.map((filing) => filing.rawRecord),
        },
        null,
        2,
      );

    const slug =
      (dataset.company?.name ?? 'filings')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 60) || 'filings';

    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${slug}-filings.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);

    setDownloaded(true);
    if (downloadTimerRef.current !== null) {
      window.clearTimeout(downloadTimerRef.current);
    }
    downloadTimerRef.current = window.setTimeout(() => {
      setDownloaded(false);
      downloadTimerRef.current = null;
    }, 2200);
  }, [dataset, rawText]);

  const errorStatus: ErrorStatus | null =
    dataset && !hasCompanyReport ? (dataset.status as ErrorStatus) : null;

  return (
    <div id="top" className="app-shell">
      <InteractiveBackdrop />
      <GlowScrollIndicator />

      <a href="#main-content" className="skip-link">
        Skip to report content
      </a>

      <Header
        hasData={hasCompanyReport}
        hasNumbers={dataset?.status === 'ready'}
        onDownload={handleDownload}
        onOpenPalette={openPalette}
        downloaded={downloaded}
      />

      <main id="main-content" className="app-main">
        {isLoading && <LoadingSkeleton />}

        {!isLoading && dataset && errorStatus && (
          <StateMessage
            status={errorStatus}
            companyName={dataset.company?.name}
            errors={dataset.errors}
            onRetryDefault={() => void loadDefault()}
          />
        )}

        {!isLoading && dataset && hasCompanyReport && story && (
          <>
            <CompanyHero
              dataset={dataset}
              brief={story.brief}
              onDownload={handleDownload}
              downloaded={downloaded}
            />

            {dataset.status === 'no_accounts' ? (
              <section className="section section--tight">
                <div className="container">
                  <div className="card inline-notice" role="status">
                    <span className="inline-notice__icon">
                      <Info size={18} aria-hidden="true" />
                    </span>
                    <div>
                      <h2>No financial statements yet</h2>
                      <p>
                        This file has other filings, but no Accounts records — so there are
                        no revenue or profit figures to show. The filings it does have are
                        listed year by year below.
                      </p>
                    </div>
                  </div>
                </div>
              </section>
            ) : (
              <NumbersSection dataset={dataset} />
            )}

            <StoryTimeline story={story} issues={dataset.issues} />

            <DataQualityPanel
              issues={dataset.issues}
              issueCounts={dataset.issueCounts}
              filingCount={dataset.uniqueFilingCount}
            />

            <MethodologySection onDownload={handleDownload} />
          </>
        )}
      </main>

      <Footer note={dataset?.company?.note ?? null} sourceLabel={sourceLabel} />

      <CommandPalette
        open={paletteOpen && hasCompanyReport}
        onClose={closePalette}
        dataset={dataset}
        hasCompanyReport={hasCompanyReport}
        hasNumbers={dataset?.status === 'ready'}
        onDownload={handleDownload}
      />
    </div>
  );
}

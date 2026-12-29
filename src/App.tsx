import { useState } from 'react';
import { FileCode2, RotateCcw } from 'lucide-react';
import { DataQualityPanel } from './components/anomalies/DataQualityPanel.tsx';
import { JsonPlaygroundModal } from './components/common/JsonPlaygroundModal.tsx';
import { LoadingSkeleton } from './components/common/LoadingSkeleton.tsx';
import { StateMessage } from './components/common/StateMessage.tsx';
import { ExecutiveSummary } from './components/financials/ExecutiveSummary.tsx';
import { FinancialCharts } from './components/financials/FinancialCharts.tsx';
import { Footer } from './components/layout/Footer.tsx';
import { GlowScrollIndicator } from './components/layout/GlowScrollIndicator.tsx';
import { Header } from './components/layout/Header.tsx';
import { InteractiveBackdrop } from './components/layout/InteractiveBackdrop.tsx';
import { MethodologySection } from './components/methodology/MethodologySection.tsx';
import { CompanyHero } from './components/overview/CompanyHero.tsx';
import { OverviewStats } from './components/overview/OverviewStats.tsx';
import { CompanyTimeline } from './components/timeline/CompanyTimeline.tsx';
import { useFilingsData } from './hooks/useFilingsData.ts';

export default function App() {
  const {
    isLoading,
    sourceMode,
    sourceLabel,
    dataset,
    rawText,
    loadDefault,
    loadCustomJsonText,
    simulateMissingFile,
  } = useFilingsData();

  const [jsonModalOpen, setJsonModalOpen] = useState(false);

  const hasCompanyReport =
    dataset !== null &&
    (dataset.status === 'ready' || dataset.status === 'no_accounts');

  return (
    <div id="top" className="app-shell">
      <InteractiveBackdrop />
      <GlowScrollIndicator />

      <a href="#main-content" className="skip-link">
        Skip to report content
      </a>

      <Header
        hasData={hasCompanyReport}
        highIssueCount={dataset?.issueCounts.high ?? 0}
        totalIssueCount={dataset?.issueCounts.total ?? 0}
        sourceMode={sourceMode}
        onOpenJsonModal={() => setJsonModalOpen(true)}
      />

      {sourceMode === 'custom' && (
        <div className="source-banner" role="status">
          <div className="container source-banner__inner">
            <span className="source-banner__text">
              <FileCode2 size={15} aria-hidden="true" />
              Viewing custom test input: <strong className="mono">{sourceLabel}</strong>
            </span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => void loadDefault()}
            >
              <RotateCcw size={13} aria-hidden="true" />
              Return to default filings.json
            </button>
          </div>
        </div>
      )}

      <main id="main-content" className="app-main">
        {isLoading && <LoadingSkeleton />}

        {!isLoading && dataset && dataset.status !== 'ready' && (
          <StateMessage
            status={dataset.status}
            companyName={dataset.company?.name}
            errors={dataset.errors}
            onRetryDefault={() => void loadDefault()}
            onOpenPlayground={() => setJsonModalOpen(true)}
          />
        )}

        {!isLoading && dataset && hasCompanyReport && (
          <>
            <CompanyHero dataset={dataset} sourceLabel={sourceLabel} />
            <OverviewStats dataset={dataset} />

            {dataset.status === 'ready' && (
              <>
                <ExecutiveSummary dataset={dataset} />
                <FinancialCharts financialYears={dataset.financialYears} />
              </>
            )}

            <CompanyTimeline events={dataset.events} />
            <DataQualityPanel
              issues={dataset.issues}
              issueCounts={dataset.issueCounts}
            />
            <MethodologySection />
          </>
        )}
      </main>

      <Footer
        note={dataset?.company?.note ?? null}
        sourceLabel={sourceLabel}
      />

      <JsonPlaygroundModal
        isOpen={jsonModalOpen}
        initialText={rawText}
        sourceLabel={sourceLabel}
        onClose={() => setJsonModalOpen(false)}
        onApplyJson={(text, label) => loadCustomJsonText(text, label)}
        onResetDefault={() => void loadDefault()}
        onSimulateMissing={simulateMissingFile}
      />
    </div>
  );
}

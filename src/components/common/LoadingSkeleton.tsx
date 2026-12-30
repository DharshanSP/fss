import './LoadingSkeleton.css';

export function LoadingSkeleton() {
  return (
    <div className="container loading-wrap" role="status" aria-live="polite">
      <span className="sr-only">Loading company filings and preparing the story…</span>
      <div className="loading-hero card">
        <div className="skeleton loading-pill" />
        <div className="skeleton loading-title" />
        <div className="skeleton loading-story" />
        <div className="skeleton loading-story loading-story--short" />
      </div>
      <div className="loading-kpi-grid">
        <div className="skeleton loading-kpi" />
        <div className="skeleton loading-kpi" />
        <div className="skeleton loading-kpi" />
        <div className="skeleton loading-kpi" />
      </div>
      <div className="loading-chart-grid">
        <div className="skeleton loading-chart" />
        <div className="skeleton loading-chart" />
      </div>
    </div>
  );
}

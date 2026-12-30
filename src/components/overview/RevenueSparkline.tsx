import { useId, useState } from 'react';
import type { FinancialYearData } from '../../types/filing.ts';
import { formatInrCompact } from '../../utils/formatters.ts';
import './RevenueSparkline.css';

interface RevenueSparklineProps {
  financialYears: FinancialYearData[];
}

interface SparkPoint {
  fy: string;
  index: number;
  value: number | null;
  x: number;
  y: number | null;
}

interface PlottedPoint {
  fy: string;
  value: number;
  x: number;
  y: number;
}

const WIDTH = 340;
const HEIGHT = 128;
const PAD_TOP = 20;
const PAD_BOTTOM = 8;
const PAD_X = 10;
const PLOT_WIDTH = WIDTH - PAD_X * 2;
const PLOT_HEIGHT = HEIGHT - PAD_TOP - PAD_BOTTOM;

function shortFy(financialYear: string): string {
  const [start, end] = financialYear.split('-');
  if (start && end && start.length === 4) {
    return `${start.slice(2)}-${end.slice(0, 2)}`;
  }
  return financialYear;
}

export function RevenueSparkline({ financialYears }: RevenueSparklineProps) {
  const [hoveredFy, setHoveredFy] = useState<string | null>(null);
  const gradientId = useId();
  const fillId = useId();

  const reportedValues = financialYears
    .filter((fy) => !fy.isMissing && fy.revenueInr !== null)
    .map((fy) => fy.revenueInr as number);

  if (financialYears.length === 0 || reportedValues.length === 0) return null;

  const count = financialYears.length;
  const xFor = (index: number) =>
    count <= 1 ? WIDTH / 2 : PAD_X + (index / (count - 1)) * PLOT_WIDTH;

  const domainMin = Math.min(0, ...reportedValues);
  const domainMax = Math.max(0, ...reportedValues);
  const range = domainMax - domainMin || 1;

  const yFor = (value: number) =>
    PAD_TOP + (1 - (value - domainMin) / range) * PLOT_HEIGHT;
  const baselineY = yFor(0);

  const points: SparkPoint[] = financialYears.map((fy, index) => {
    const value = !fy.isMissing && fy.revenueInr !== null ? fy.revenueInr : null;
    return {
      fy: fy.financialYear,
      index,
      value,
      x: xFor(index),
      y: value === null ? null : yFor(value),
    };
  });

  const segments: PlottedPoint[][] = [];
  let currentSegment: PlottedPoint[] = [];
  const reportedPoints: PlottedPoint[] = [];
  for (const point of points) {
    if (point.value !== null && point.y !== null) {
      const plotted: PlottedPoint = {
        fy: point.fy,
        value: point.value,
        x: point.x,
        y: point.y,
      };
      currentSegment.push(plotted);
      reportedPoints.push(plotted);
    } else if (currentSegment.length > 0) {
      segments.push(currentSegment);
      currentSegment = [];
    }
  }
  if (currentSegment.length > 0) segments.push(currentSegment);

  const latest = reportedPoints[reportedPoints.length - 1];
  const hoveredPoint = reportedPoints.find((point) => point.fy === hoveredFy) ?? null;
  const missingCount = financialYears.filter((fy) => fy.isMissing).length;
  const firstReported = reportedPoints[0];
  const lastReported = reportedPoints[reportedPoints.length - 1];

  const tooltipLeft = hoveredPoint
    ? Math.min(86, Math.max(14, (hoveredPoint.x / WIDTH) * 100))
    : 0;
  const tooltipTop = hoveredPoint ? (hoveredPoint.y / HEIGHT) * 100 : 0;
  const tooltipBelow = hoveredPoint ? hoveredPoint.y < 50 : false;

  return (
    <div className="hero-trend">
      <div className="hero-trend__head">
        <div>
          <p className="hero-trend__eyebrow">Revenue pulse</p>
          <p className="hero-trend__caption">
            FY {firstReported.fy} → FY {lastReported.fy}
          </p>
        </div>
        <div className="hero-trend__latest">
          <span className="hero-trend__latest-value tabular">
            {formatInrCompact(latest.value)}
          </span>
          <span className="hero-trend__latest-label">FY {latest.fy}</span>
        </div>
      </div>

      <div className="spark-wrap">
        <svg
          className="spark-svg"
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="group"
          aria-label="Revenue trend by financial year. Select a point to open that year's story."
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#3157c8" />
              <stop offset="55%" stopColor="#0ea5e9" />
              <stop offset="100%" stopColor="#14b8a6" />
            </linearGradient>
            <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
            </linearGradient>
          </defs>

          {hoveredPoint && (
            <line
              className="spark-guide"
              x1={hoveredPoint.x}
              x2={hoveredPoint.x}
              y1={PAD_TOP}
              y2={HEIGHT - PAD_BOTTOM}
            />
          )}

          {segments.map((segment, segmentIndex) => {
            const linePath = segment
              .map(
                (point, index) =>
                  `${index === 0 ? 'M' : 'L'} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`,
              )
              .join(' ');
            const areaPath =
              segment.length > 1
                ? `${linePath} L ${segment[segment.length - 1].x.toFixed(1)} ${baselineY.toFixed(
                    1,
                  )} L ${segment[0].x.toFixed(1)} ${baselineY.toFixed(1)} Z`
                : null;

            return (
              <g key={`segment-${segmentIndex}`}>
                {areaPath && (
                  <path
                    className="spark-area"
                    d={areaPath}
                    fill={`url(#${fillId})`}
                    style={{ animationDelay: `${0.25 + segmentIndex * 0.12}s` }}
                  />
                )}
                {segment.length > 1 && (
                  <path
                    className="spark-line"
                    d={linePath}
                    pathLength={1}
                    fill="none"
                    stroke={`url(#${gradientId})`}
                    style={{ animationDelay: `${0.15 + segmentIndex * 0.12}s` }}
                  />
                )}
              </g>
            );
          })}

          {reportedPoints.map((point) => {
            const isLatest = point.fy === latest.fy;
            const isHovered = point.fy === hoveredFy;
            return (
              <a
                key={point.fy}
                href={`#year-${point.fy}`}
                className={`spark-point${isHovered ? ' is-hovered' : ''}`}
                aria-label={`FY ${point.fy}: revenue ${formatInrCompact(point.value)}. Open this year's story.`}
                onMouseEnter={() => setHoveredFy(point.fy)}
                onMouseLeave={() => setHoveredFy(null)}
                onFocus={() => setHoveredFy(point.fy)}
                onBlur={() => setHoveredFy(null)}
              >
                {isLatest && <circle className="spark-pulse" cx={point.x} cy={point.y} r={7} />}
                <circle
                  className="spark-point__halo"
                  cx={point.x}
                  cy={point.y}
                  r={isHovered ? 10 : 7}
                />
                <circle
                  className={`spark-point__dot${isLatest ? ' spark-point__dot--latest' : ''}`}
                  cx={point.x}
                  cy={point.y}
                  r={isLatest ? 4.2 : 3.2}
                />
                <circle className="spark-hit" cx={point.x} cy={point.y} r={15} />
              </a>
            );
          })}
        </svg>

        {hoveredPoint && (
          <div
            className={`spark-tooltip${tooltipBelow ? ' spark-tooltip--below' : ''}`}
            style={{ left: `${tooltipLeft}%`, top: `${tooltipTop}%` }}
            aria-hidden="true"
          >
            <span className="spark-tooltip__fy">FY {hoveredPoint.fy}</span>
            <strong className="spark-tooltip__value tabular">
              {formatInrCompact(hoveredPoint.value)}
            </strong>
          </div>
        )}
      </div>

      <div className="hero-trend__foot">
        <span>{shortFy(firstReported.fy)}</span>
        <span className="hero-trend__hint">
          {missingCount > 0
            ? `${missingCount} blank ${missingCount === 1 ? 'year' : 'years'}`
            : `${reportedPoints.length} reported ${reportedPoints.length === 1 ? 'year' : 'years'}`}
        </span>
        <span>{shortFy(lastReported.fy)}</span>
      </div>
    </div>
  );
}

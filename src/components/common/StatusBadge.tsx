import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  GitCompareArrows,
  Info,
  Layers,
} from 'lucide-react';
import type { AnomalySeverity } from '../../types/filing.ts';

interface SeverityBadgeProps {
  severity: AnomalySeverity;
  compact?: boolean;
}

const SEVERITY_CONFIG: Record<
  AnomalySeverity,
  { label: string; shortLabel: string; className: string }
> = {
  high: {
    label: 'Critical · High',
    shortLabel: 'High',
    className: 'badge badge--high',
  },
  medium: {
    label: 'Warning · Medium',
    shortLabel: 'Medium',
    className: 'badge badge--medium',
  },
  low: {
    label: 'Format · Low',
    shortLabel: 'Low',
    className: 'badge badge--low',
  },
  informational: {
    label: 'Informational',
    shortLabel: 'Info',
    className: 'badge badge--informational',
  },
};

export function SeverityBadge({ severity, compact = false }: SeverityBadgeProps) {
  const cfg = SEVERITY_CONFIG[severity];
  return (
    <span className={cfg.className}>
      {severity === 'high' && <AlertCircle size={12} aria-hidden="true" />}
      {severity === 'medium' && <AlertTriangle size={12} aria-hidden="true" />}
      {severity === 'low' && <Layers size={12} aria-hidden="true" />}
      {severity === 'informational' && <Info size={12} aria-hidden="true" />}
      {compact ? cfg.shortLabel : cfg.label}
    </span>
  );
}

export function PositiveBadge({ children }: { children: React.ReactNode }) {
  return (
    <span className="badge badge--positive">
      <CheckCircle2 size={12} aria-hidden="true" />
      {children}
    </span>
  );
}

export function RevisedBadge({ label = 'Revised' }: { label?: string }) {
  return (
    <span className="badge badge--informational">
      <GitCompareArrows size={12} aria-hidden="true" />
      {label}
    </span>
  );
}

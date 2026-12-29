import { useCallback, useEffect, useState } from 'react';
import type { ProcessedDataset } from '../types/filing.ts';
import { processFilingsDataset } from '../utils/financials.ts';
import { parseJsonSafely } from '../utils/normalize.ts';

export type DataSourceMode = 'default' | 'custom';

export interface UseFilingsDataResult {
  isLoading: boolean;
  sourceMode: DataSourceMode;
  sourceLabel: string;
  dataset: ProcessedDataset | null;
  rawText: string;
  loadDefault: () => Promise<void>;
  loadCustomJsonText: (text: string, label?: string) => void;
  simulateMissingFile: () => void;
}

function makeErrorDataset(
  status: 'missing' | 'invalid_json',
  message: string,
): ProcessedDataset {
  return {
    status,
    errors: [message],
    schemaWarnings: [],
    company: null,
    rawFilingCount: 0,
    uniqueFilingCount: 0,
    normalizedFilings: [],
    validAccountsCount: 0,
    duplicateGroups: [],
    conflictingIdGroups: [],
    revisionGroups: [],
    financialYears: [],
    financialSummary: {
      latestFinancialYear: null,
      latestRevenueInr: null,
      latestProfitInr: null,
      latestMarginPct: null,
      latestRevenueGrowthPct: null,
      latestRevenueChangeInr: null,
      latestRevenueGrowthBasisYear: null,
      latestRevenueComparisonStatus: 'missing_current_value',
      latestProfitChangeInr: null,
      latestProfitChangePct: null,
      latestProfitComparisonStatus: 'missing_current_value',
      latestProfitBasisYear: null,
      cumulativeReportedRevenueInr: null,
      reportedYearsCount: 0,
      totalTimelineYearsCount: 0,
      missingFinancialYears: [],
      lossYears: [],
      peakRevenueYear: null,
      peakRevenueInr: null,
      peakProfitYear: null,
      peakProfitInr: null,
      lowestReportedRevenueYear: null,
      lowestReportedRevenueInr: null,
    },
    loans: [],
    shareholderHistory: [],
    events: [],
    issues: [],
    issueCounts: {
      high: 0,
      medium: 0,
      low: 0,
      informational: 0,
      total: 0,
    },
  };
}

export function useFilingsData(): UseFilingsDataResult {
  const [isLoading, setIsLoading] = useState(true);
  const [sourceMode, setSourceMode] = useState<DataSourceMode>('default');
  const [sourceLabel, setSourceLabel] = useState('public/filings.json');
  const [dataset, setDataset] = useState<ProcessedDataset | null>(null);
  const [rawText, setRawText] = useState('');

  const loadDefault = useCallback(async () => {
    setIsLoading(true);
    setSourceMode('default');
    setSourceLabel('public/filings.json');

    try {
      const response = await fetch(`${import.meta.env.BASE_URL}filings.json`, {
        cache: 'no-store',
      });

      if (!response.ok) {
        setRawText('');
        setDataset(
          makeErrorDataset(
            'missing',
            `Could not load public/filings.json (HTTP ${response.status} ${response.statusText}).`,
          ),
        );
        return;
      }

      const text = await response.text();
      setRawText(text);

      const parsed = parseJsonSafely(text);
      if (!parsed.ok) {
        setDataset(makeErrorDataset('invalid_json', parsed.error));
        return;
      }

      setDataset(processFilingsDataset(parsed.data));
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Network error while fetching public/filings.json.';
      setRawText('');
      setDataset(
        makeErrorDataset(
          'missing',
          `Unable to load public/filings.json: ${msg}`,
        ),
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  const loadCustomJsonText = useCallback((text: string, label = 'Custom JSON input') => {
    setSourceMode('custom');
    setSourceLabel(label);
    setRawText(text);
    const parsed = parseJsonSafely(text);
    if (!parsed.ok) {
      setDataset(makeErrorDataset('invalid_json', parsed.error));
      return;
    }
    setDataset(processFilingsDataset(parsed.data));
  }, []);

  const simulateMissingFile = useCallback(() => {
    setSourceMode('custom');
    setSourceLabel('Simulated missing file');
    setRawText('');
    setDataset(
      makeErrorDataset(
        'missing',
        'The filings JSON file could not be found at the requested path.',
      ),
    );
  }, []);

  useEffect(() => {
    void loadDefault();
  }, [loadDefault]);

  return {
    isLoading,
    sourceMode,
    sourceLabel,
    dataset,
    rawText,
    loadDefault,
    loadCustomJsonText,
    simulateMissingFile,
  };
}

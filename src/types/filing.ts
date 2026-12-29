export type KnownAmountUnit = 'rupees' | 'lakhs' | 'crores';

export type FilingFormType =
  | 'Incorporation'
  | 'Accounts'
  | 'Annual return'
  | 'Share allotment'
  | 'Loan registered'
  | 'Loan repaid'
  | 'Director left'
  | 'Director joined';

export type DateFormatKind = 'ISO' | 'DMY_SLASH' | 'UNKNOWN';

export type AnomalySeverity = 'high' | 'medium' | 'low' | 'informational';

export type ComparisonStatus =
  | 'available'
  | 'missing_previous_year'
  | 'missing_current_value'
  | 'missing_previous_value'
  | 'zero_previous_base'
  | 'first_reported_year'
  | 'non_positive_previous_base';

export type ProfitComparisonStatus =
  | 'available'
  | 'missing_previous_year'
  | 'missing_current_value'
  | 'missing_previous_value'
  | 'zero_previous_base'
  | 'first_reported_year'
  | 'swing_loss_to_profit'
  | 'swing_profit_to_loss'
  | 'consecutive_loss';

export type RevisionStatus = 'primary' | 'revised' | 'superseded' | 'single';

export type EventCategory =
  | 'incorporation'
  | 'capital'
  | 'loan'
  | 'director'
  | 'accounts'
  | 'annual_return'
  | 'other';

export interface RawFilingBase {
  id?: unknown;
  form?: unknown;
  filed?: unknown;
  financial_year?: unknown;
  note?: unknown;
  [key: string]: unknown;
}

export interface RawDatasetShape {
  note?: unknown;
  company?: unknown;
  filings?: unknown;
}

export interface Company {
  name: string;
  classification: string | null;
  note: string | null;
  incorporationDateIso: string | null;
  incorporationDateDisplay: string | null;
  initialCapitalInr: number | null;
  initialDirectors: string[];
  activeDirectors: string[];
  totalShareholdersLatest: number | null;
  latestShareholderYear: string | null;
}

export interface NormalizedDate {
  original: string | null;
  iso: string | null;
  format: DateFormatKind;
  isValid: boolean;
  error?: string;
}

export interface NormalizedAmount {
  originalValue: number | null;
  originalUnit: string | null;
  normalizedUnit: KnownAmountUnit | null;
  inr: number | null;
  isValid: boolean;
  error?: string;
}

export interface NormalizedFiling {
  sourceIndex: number;
  id: string;
  form: string;
  knownForm: FilingFormType | null;
  filed: NormalizedDate;
  financialYear: string | null;
  financialYearValid: boolean;
  note: string | null;
  isExplicitlyRevised: boolean;

  // Accounts fields
  unitRaw: string | null;
  revenue: NormalizedAmount | null;
  profit: NormalizedAmount | null;

  // Incorporation fields
  directors: string[] | null;
  capital: NormalizedAmount | null;

  // Annual return fields
  shareholders: number | null;

  // Share allotment fields
  shares: number | null;
  raised: NormalizedAmount | null;

  // Loan fields
  lender: string | null;
  loanAmount: NormalizedAmount | null;

  // Director change fields
  directorName: string | null;

  // Provenance & deduplication metadata
  rawRecord: RawFilingBase;
  fingerprint: string;
  duplicateGroupId: string | null;
  duplicateOfSourceIndex: number | null;
  isDuplicateCopy: boolean;
  hasConflictingIdGroup: boolean;
  revisionStatus: RevisionStatus | null;
  isExcludedFromFinancials: boolean;
  exclusionReason: string | null;
  warnings: string[];
}

export interface DuplicateGroup {
  groupId: string;
  filingId: string;
  form: string;
  financialYear: string | null;
  fingerprint: string;
  canonicalSourceIndex: number;
  duplicateSourceIndices: number[];
  allSourceIndices: number[];
  originalDates: Array<string | null>;
  dateFormats: DateFormatKind[];
  resolutionExplanation: string;
}

export interface ConflictingIdGroup {
  filingId: string;
  sourceIndices: number[];
  forms: string[];
  financialYears: Array<string | null>;
  fingerprints: string[];
  description: string;
}

export interface RevisionComparison {
  originalFilingId: string;
  originalFiledIso: string | null;
  originalRevenueInr: number | null;
  originalProfitInr: number | null;
  revisedFilingId: string;
  revisedFiledIso: string | null;
  revisedRevenueInr: number | null;
  revisedProfitInr: number | null;
  revenueDeltaInr: number | null;
  profitDeltaInr: number | null;
}

export interface RevisionGroup {
  financialYear: string;
  selectedFilingId: string;
  selectedSourceIndex: number;
  selectionMethod: 'explicit_revised_note' | 'latest_date_fallback';
  supersededFilingIds: string[];
  supersededSourceIndices: number[];
  selectionReason: string;
  comparison: RevisionComparison | null;
}

export interface FinancialYearData {
  financialYear: string;
  startYear: number;
  isMissing: boolean;
  isPartialYear: boolean;
  isRevised: boolean;
  hasDuplicateSource: boolean;
  selectedFiling: NormalizedFiling | null;
  originalFiling: NormalizedFiling | null;
  allUniqueAccountsFilings: NormalizedFiling[];
  annualReturnFiling: NormalizedFiling | null;

  revenueInr: number | null;
  profitInr: number | null;
  originalRevenueRaw: number | null;
  originalProfitRaw: number | null;
  originalUnit: string | null;

  profitMarginPct: number | null;
  yoyRevenueChangeInr: number | null;
  yoyRevenueGrowthPct: number | null;
  yoyRevenueComparisonStatus: ComparisonStatus;
  yoyRevenueBasisYear: string | null;

  yoyProfitChangeInr: number | null;
  yoyProfitChangePct: number | null;
  yoyProfitComparisonStatus: ProfitComparisonStatus;
  yoyProfitBasisYear: string | null;

  cumulativeRevenueInr: number | null;
  dataQualityFlags: string[];
}

export interface FinancialSummary {
  latestFinancialYear: string | null;
  latestRevenueInr: number | null;
  latestProfitInr: number | null;
  latestMarginPct: number | null;
  latestRevenueGrowthPct: number | null;
  latestRevenueChangeInr: number | null;
  latestRevenueGrowthBasisYear: string | null;
  latestRevenueComparisonStatus: ComparisonStatus;
  latestProfitChangeInr: number | null;
  latestProfitChangePct: number | null;
  latestProfitComparisonStatus: ProfitComparisonStatus;
  latestProfitBasisYear: string | null;
  cumulativeReportedRevenueInr: number | null;
  reportedYearsCount: number;
  totalTimelineYearsCount: number;
  missingFinancialYears: string[];
  lossYears: string[];
  peakRevenueYear: string | null;
  peakRevenueInr: number | null;
  peakProfitYear: string | null;
  peakProfitInr: number | null;
  lowestReportedRevenueYear: string | null;
  lowestReportedRevenueInr: number | null;
}

export interface LoanRecordPair {
  lender: string;
  amountInr: number | null;
  registeredFiling: NormalizedFiling | null;
  repaidFiling: NormalizedFiling | null;
  daysBetweenRegistrationAndRepayment: number | null;
  hasChronologyConflict: boolean;
}

export interface ShareholderSnapshot {
  financialYear: string | null;
  filedIso: string | null;
  shareholders: number;
  filingId: string;
}

export interface EventDetailItem {
  label: string;
  value: string;
}

export interface CompanyEvent {
  id: string;
  dateIso: string | null;
  dateDisplay: string;
  category: EventCategory;
  title: string;
  description: string;
  filingIds: string[];
  financialYear: string | null;
  details: EventDetailItem[];
  severity: AnomalySeverity | null;
  relatedIssueIds: string[];
  isChronologyConflict: boolean;
  isRevised: boolean;
  isDeduplicated: boolean;
  originalDates: Array<string | null>;
}

export interface DataQualityIssue {
  id: string;
  code: string;
  title: string;
  description: string;
  severity: AnomalySeverity;
  category:
    | 'duplication'
    | 'revision'
    | 'completeness'
    | 'financial_anomaly'
    | 'chronology'
    | 'formatting'
    | 'validation'
    | 'context';
  affectedFilingIds: string[];
  affectedFinancialYears: string[];
  factSummary: string;
  possibleExplanations: string[];
  originalFilingExcerpt: string;
  detectionExplanation: string;
  handlingDecision: string;
  affectsFinancialCalculations: boolean;
  metadata?: Record<string, string | number | boolean | null>;
}

export type DatasetStatus =
  | 'ready'
  | 'missing'
  | 'invalid_json'
  | 'invalid_schema'
  | 'empty_filings'
  | 'no_accounts';

export interface ProcessedDataset {
  status: DatasetStatus;
  errors: string[];
  schemaWarnings: string[];
  company: Company | null;
  rawFilingCount: number;
  uniqueFilingCount: number;
  normalizedFilings: NormalizedFiling[];
  validAccountsCount: number;
  duplicateGroups: DuplicateGroup[];
  conflictingIdGroups: ConflictingIdGroup[];
  revisionGroups: RevisionGroup[];
  financialYears: FinancialYearData[];
  financialSummary: FinancialSummary;
  loans: LoanRecordPair[];
  shareholderHistory: ShareholderSnapshot[];
  events: CompanyEvent[];
  issues: DataQualityIssue[];
  issueCounts: Record<AnomalySeverity, number> & { total: number };
}

import { AlertCircle, FileQuestion, FolderOpen, RotateCcw, Upload } from 'lucide-react';
import type { DatasetStatus } from '../../types/filing.ts';
import './StateMessage.css';

interface StateMessageProps {
  status: Exclude<DatasetStatus, 'ready'>;
  companyName?: string | null;
  errors: string[];
  onRetryDefault: () => void;
  onOpenPlayground: () => void;
}

export function StateMessage({
  status,
  companyName,
  errors,
  onRetryDefault,
  onOpenPlayground,
}: StateMessageProps) {
  const isError =
    status === 'missing' || status === 'invalid_json' || status === 'invalid_schema';

  let title = 'Unable to load filings';
  let description =
    'The application could not process the supplied dataset. Check the details below and try again.';

  if (status === 'missing') {
    title = 'Filings file not found';
    description =
      'The source JSON file is missing or could not be fetched. Restore public/filings.json or load a custom JSON file to inspect it.';
  } else if (status === 'invalid_json') {
    title = 'Invalid JSON syntax';
    description =
      'The provided text could not be parsed as valid JSON. No figures were guessed or replaced with defaults.';
  } else if (status === 'invalid_schema') {
    title = 'Unexpected JSON structure';
    description =
      'Expected an object containing a non-empty "company" string and a "filings" array.';
  } else if (status === 'empty_filings') {
    title = `No filings recorded${companyName ? ` for ${companyName}` : ''}`;
    description =
      'The JSON loaded successfully, but the "filings" array is empty. Add filing records to view financial trends and company events.';
  } else if (status === 'no_accounts') {
    title = 'No financial accounts available';
    description =
      'Non-financial filings were processed below, but no Accounts records are present to plot revenue, profit, or margins.';
  }

  return (
    <div className="container state-section">
      <div
        className={`card state-card ${isError ? 'state-card--error' : 'state-card--empty'}`}
        role={isError ? 'alert' : 'status'}
      >
        <div className={`state-icon ${isError ? 'state-icon--error' : 'state-icon--empty'}`}>
          {isError && status === 'missing' && <FileQuestion size={26} aria-hidden="true" />}
          {isError && status !== 'missing' && <AlertCircle size={26} aria-hidden="true" />}
          {!isError && <FolderOpen size={26} aria-hidden="true" />}
        </div>

        <h2 className="state-title">{title}</h2>
        <p className="state-description">{description}</p>

        {errors.length > 0 && (
          <ul className="state-error-list">
            {errors.map((err, idx) => (
              <li key={idx} className="mono">
                {err}
              </li>
            ))}
          </ul>
        )}

        <div className="state-actions">
          <button type="button" className="btn btn-primary" onClick={onRetryDefault}>
            <RotateCcw size={15} aria-hidden="true" />
            Load default dataset
          </button>
          <button type="button" className="btn" onClick={onOpenPlayground}>
            <Upload size={15} aria-hidden="true" />
            Inspect or test JSON
          </button>
        </div>
      </div>
    </div>
  );
}

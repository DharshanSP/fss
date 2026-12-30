import { AlertCircle, FileQuestion, FolderOpen, RotateCcw } from 'lucide-react';
import type { DatasetStatus } from '../../types/filing.ts';
import './StateMessage.css';

interface StateMessageProps {
  status: Exclude<DatasetStatus, 'ready' | 'no_accounts'>;
  companyName?: string | null;
  errors: string[];
  onRetryDefault: () => void;
}

export function StateMessage({
  status,
  companyName,
  errors,
  onRetryDefault,
}: StateMessageProps) {
  const isEmpty = status === 'empty_filings';

  let title = 'We could not load the filings';
  let description = 'Something went wrong while reading the filings file. No figures were guessed.';

  if (status === 'missing') {
    title = 'We could not find the filings file';
    description =
      'public/filings.json did not load. Check that the file is in place, then try again.';
  } else if (status === 'invalid_json') {
    title = 'This filings file is not valid JSON';
    description =
      'We could not read the file, so no figures are shown. Nothing was guessed or replaced with defaults.';
  } else if (status === 'invalid_schema') {
    title = 'This file is not in the expected format';
    description =
      'The file should be an object with a company name and a list of filings. Check the details below.';
  } else if (status === 'empty_filings') {
    title = `No filings yet${companyName ? ` for ${companyName}` : ''}`;
    description =
      'The file has a company name but no filings in the list. Add at least one filing to see the company story.';
  }

  return (
    <div className="container state-section">
      <div
        className={`card state-card ${isEmpty ? 'state-card--empty' : 'state-card--error'}`}
        role={isEmpty ? 'status' : 'alert'}
      >
        <div className={`state-icon ${isEmpty ? 'state-icon--empty' : 'state-icon--error'}`}>
          {status === 'missing' && <FileQuestion size={26} aria-hidden="true" />}
          {isEmpty && <FolderOpen size={26} aria-hidden="true" />}
          {!isEmpty && status !== 'missing' && <AlertCircle size={26} aria-hidden="true" />}
        </div>

        <h2 className="state-title">{title}</h2>
        <p className="state-description">{description}</p>

        {errors.length > 0 && (
          <ul className="state-error-list">
            {errors.map((err, idx) => (
              <li key={idx} className="mono break-anywhere">
                {err}
              </li>
            ))}
          </ul>
        )}

        <div className="state-actions">
          <button type="button" className="btn btn-primary btn-lg" onClick={onRetryDefault}>
            <RotateCcw size={15} aria-hidden="true" />
            Try again
          </button>
        </div>

        <p className="state-hint">
          This page reads <code>public/filings.json</code>.
        </p>
      </div>
    </div>
  );
}

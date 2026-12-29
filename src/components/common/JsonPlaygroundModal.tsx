import { useEffect, useRef, useState } from 'react';
import { FileCode2, RotateCcw, Upload, X } from 'lucide-react';
import './JsonPlaygroundModal.css';

interface JsonPlaygroundModalProps {
  isOpen: boolean;
  initialText: string;
  sourceLabel: string;
  onClose: () => void;
  onApplyJson: (text: string, label: string) => void;
  onResetDefault: () => void;
  onSimulateMissing: () => void;
}

const PRESET_EMPTY = JSON.stringify(
  {
    note: 'Sample empty filings array.',
    company: 'Empty Test Company Private Limited',
    filings: [],
  },
  null,
  2,
);

const PRESET_INVALID_JSON = '{\n  "company": "Broken Syntax Co",\n  "filings": [\n    { "id": "X1", \n';

const PRESET_MALFORMED = JSON.stringify(
  {
    note: 'Synthetic edge-case dataset to test defensive handling.',
    company: 'Edge Case Diagnostics Private Limited',
    filings: [
      {
        id: 'E100',
        form: 'Incorporation',
        filed: '2021-06-15',
        directors: ['Asha Verma', 'Rohan Mehta'],
        capital_inr: 500000,
      },
      {
        id: 'E101',
        form: 'Accounts',
        filed: '2022-10-10',
        financial_year: '2021-22',
        unit: 'lakhs',
        revenue: 120,
        profit: 12,
      },
      {
        id: 'E101',
        form: 'Accounts',
        filed: '2022-10-10',
        financial_year: '2021-22',
        unit: 'lakhs',
        revenue: 185,
        profit: 14,
      },
      {
        id: 'E102',
        form: 'Accounts',
        filed: '32/13/2023',
        financial_year: '2022-23',
        unit: 'millions',
        revenue: 4.2,
        profit: null,
      },
      {
        id: 'E103',
        form: 'Accounts',
        filed: '2024-10-20',
        financial_year: '2023-24',
        unit: 'lakhs',
        revenue: -15,
        profit: -25,
      },
    ],
  },
  null,
  2,
);

function buildLargePreset(): string {
  const filings = Array.from({ length: 240 }, (_, i) => {
    const year = 2015 + Math.floor(i / 24);
    const month = String(((i % 12) + 1)).padStart(2, '0');
    const day = String(((i % 28) + 1)).padStart(2, '0');
    if (i % 24 === 0 && year <= 2024) {
      return {
        id: `LF${year}A`,
        form: 'Accounts',
        filed: `${year + 1}-10-28`,
        financial_year: `${year}-${String((year + 1) % 100).padStart(2, '0')}`,
        unit: 'lakhs',
        revenue: Number((100 + (year - 2015) * 85 + (i % 3) * 12).toFixed(2)),
        profit: Number((8 + (year - 2015) * 9.5).toFixed(2)),
      };
    }
    return {
      id: `LF${String(i + 1).padStart(4, '0')}`,
      form: 'Annual return',
      filed: `${year}-${month}-${day}`,
      financial_year: `${year}-${String((year + 1) % 100).padStart(2, '0')}`,
      shareholders: 2 + (i % 8),
    };
  });

  filings.unshift({
    id: 'LF0000',
    form: 'Incorporation',
    filed: '2015-05-12',
    directors: ['Priya Nair', 'Vikram Sen'],
    capital_inr: 1000000,
  } as never);

  return JSON.stringify(
    {
      note: 'Synthetic 241-filing stress-test dataset.',
      company: 'High Volume Filings Private Limited',
      filings,
    },
    null,
    2,
  );
}

export function JsonPlaygroundModal({
  isOpen,
  initialText,
  sourceLabel,
  onClose,
  onApplyJson,
  onResetDefault,
  onSimulateMissing,
}: JsonPlaygroundModalProps) {
  const [draft, setDraft] = useState(initialText);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (isOpen) {
      setDraft(initialText);
      closeBtnRef.current?.focus();
    }
  }, [isOpen, initialText]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setDraft(content);
      onApplyJson(content, file.name);
      onClose();
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-panel card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="json-modal-title"
      >
        <div className="modal-header">
          <div className="modal-title-wrap">
            <div className="modal-icon" aria-hidden="true">
              <FileCode2 size={18} />
            </div>
            <div>
              <h2 id="json-modal-title" className="modal-title">
                Inspect source JSON &amp; test edge cases
              </h2>
              <p className="modal-subtitle">
                Current source: <span className="mono">{sourceLabel}</span>. The bundled{' '}
                <span className="mono">public/filings.json</span> is never modified.
              </p>
            </div>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="btn btn-ghost btn-sm"
            aria-label="Close JSON inspector"
            onClick={onClose}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="modal-presets">
          <span className="modal-presets__label">Try edge-case presets:</span>
          <div className="modal-presets__row">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                onResetDefault();
                onClose();
              }}
            >
              Default dataset
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setDraft(PRESET_EMPTY);
                onApplyJson(PRESET_EMPTY, 'Preset: Empty filings');
                onClose();
              }}
            >
              Empty filings
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setDraft(PRESET_INVALID_JSON);
                onApplyJson(PRESET_INVALID_JSON, 'Preset: Invalid JSON syntax');
                onClose();
              }}
            >
              Invalid JSON
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setDraft(PRESET_MALFORMED);
                onApplyJson(PRESET_MALFORMED, 'Preset: Edge-case anomalies');
                onClose();
              }}
            >
              Malformed / conflicts
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                const large = buildLargePreset();
                setDraft(large);
                onApplyJson(large, 'Preset: 241-filing stress test');
                onClose();
              }}
            >
              Large dataset (241)
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                onSimulateMissing();
                onClose();
              }}
            >
              Missing file
            </button>
          </div>
        </div>

        <div className="modal-body">
          <label htmlFor="json-textarea" className="sr-only">
            Raw filings JSON input
          </label>
          <textarea
            id="json-textarea"
            className="json-textarea mono"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            spellCheck={false}
            placeholder='{ "company": "...", "filings": [] }'
          />
        </div>

        <div className="modal-footer">
          <div className="modal-footer__left">
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={handleFileChange}
            />
            <button
              type="button"
              className="btn"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={15} aria-hidden="true" />
              Upload .json file
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                onResetDefault();
                onClose();
              }}
            >
              <RotateCcw size={14} aria-hidden="true" />
              Reset
            </button>
          </div>
          <div className="modal-footer__right">
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                onApplyJson(draft, 'Custom pasted JSON');
                onClose();
              }}
            >
              Analyze JSON
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

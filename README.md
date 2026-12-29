# FileSure — Company Story Intelligence View

A responsive financial intelligence web application built for the FileSure take-home assignment. It transforms raw Indian MCA filing records (`public/filings.json`) into a clear, auditable company story designed for Chartered Accountants, lawyers, business owners, financial analysts, and investors.

> **Fictional Data Notice:** The supplied company (**Tarangini Packaging Private Limited**) and every financial figure, director name, lender, and filing record in `public/filings.json` are completely fictional. No CIN, registered office address, or other absent company master data has been fabricated.

---

## Screenshots

*Add desktop (1440px) and mobile (375px) screenshots here before final submission.*

| Desktop Overview | Mobile View | Data Quality & Timeline |
|---|---|---|
| *(placeholder)* | *(placeholder)* | *(placeholder)* |

---

## Technology Stack

- **React 19** + **TypeScript 5.8** (`strict: true`, zero `any`)
- **Vite 6** (fast dev server, production build with manual vendor chunking)
- **Recharts** (responsive financial visualizations with explicit missing-year gap handling)
- **Lucide React** (clean line iconography)
- **Plain modular CSS** with CSS custom properties (no Tailwind, no Bootstrap, no Next.js)
- **Vitest** (unit & real-dataset verification tests)

No backend is required; all data processing runs deterministically in the browser.

---

## Architecture & Data Pipeline

```text
Raw JSON (public/filings.json)
        │
        ▼
Schema Validation & Safe Parsing       (src/utils/normalize.ts)
        │
        ▼
Date & Unit Normalization              (src/utils/dateUtils.ts, formatters.ts)
        │
        ▼
Duplicate & Conflicting-ID Detection   (src/utils/normalize.ts)
        │
        ▼
Revised Filing Resolution              (src/utils/normalize.ts)
        │
        ▼
Financial Year Aggregation & Math      (src/utils/financials.ts)
        │
        ▼
Anomaly Detection Engine               (src/utils/anomalyDetection.ts)
        │
        ▼
Modular React UI Presentation          (src/components/*)
```

### Project Structure

```text
public/
  filings.json                      # Unchanged source dataset
scripts/
  audit-data.ts                     # Standalone CLI audit & independent arithmetic verifier
src/
  types/
    filing.ts                       # Strict TypeScript interfaces
  utils/
    dateUtils.ts                    # ISO & DD/MM/YYYY parser, calendar validator, FY helpers
    formatters.ts                   # INR conversion & Indian currency formatting
    normalize.ts                    # Validation, fingerprinting, duplicate & revision logic
    financials.ts                   # Pipeline orchestration, YoY math, loans, timeline builder
    anomalyDetection.ts             # Reusable rule engine (facts vs hypotheses)
    __tests__/
      dataEngine.test.ts            # 17 unit & real-dataset audit tests
  hooks/
    useFilingsData.ts               # Async loader + custom/edge-case JSON playground support
  components/
    layout/                         # Header (sticky pill nav + mobile drawer), Footer
    overview/                       # CompanyHero (60-sec brief), OverviewStats band
    financials/                     # ExecutiveSummary KPIs, FinancialCharts, FinancialTable
    timeline/                       # Interactive vertical CompanyTimeline
    anomalies/                      # "Things worth knowing" DataQualityPanel
    methodology/                    # Auditable MethodologySection
    common/                         # LoadingSkeleton, StateMessage, StatusBadge, JsonPlaygroundModal
```

---

## Design Decisions

The visual design draws inspiration from [Internsland](https://uiux-tan.vercel.app/) (`Plus Jakarta Sans` + `Inter` + `JetBrains Mono` typography, hairline-divided stats band, crisp pill navigation strip, refined cobalt/navy ink hierarchy) adapted into a restrained, editorial financial-report palette (`#F7F8FA` background, `#FFFFFF` surfaces, `#172033` text, `#3157C8` accent, `#16845B` positive, `#D58B22` warning, `#D84A4A` critical).

An interactive **JSON Data** inspector modal is included in the header so reviewers can inspect the raw source JSON, upload custom `.json` files, or test defensive edge states (`Empty filings`, `Invalid JSON`, `Malformed / conflicting IDs`, `Large 241-filing dataset`, and `Missing file`) directly in the browser.

---

## Data-Processing Methodology

1. **Unit normalization:** Converts all monetary values to exact INR (`1 lakh = 1,00,000 INR`, `1 crore = 1,00,00,000 INR`) before any comparison or calculation. Unknown units and invalid values are preserved as `null` — never coerced to `0`.
2. **Date normalization:** Parses `YYYY-MM-DD` and `DD/MM/YYYY` with strict Gregorian calendar validation into ISO `YYYY-MM-DD` for chronological sorting and duplicate matching while keeping original strings intact.
3. **Duplicate detection:** Builds a deterministic content fingerprint from normalized fields (ISO date, INR values, form type, ID). Exact duplicates are merged once (preferring ISO format as canonical) while retaining every source record for provenance. Same-ID records with *different* payloads are flagged separately as `CONFLICTING_DUPLICATE_ID`.
4. **Revised filing precedence:** Groups unique `Accounts` filings by financial year. Explicitly marked `"Revised"` filings supersede originals (tie-breaking by latest valid date). Original filings remain preserved for comparison and are never summed.
5. **Missing financial years:** Builds the full financial year range from incorporation through the latest reported FY. Missing years appear as `null` gaps — charts break lines with `connectNulls={false}` and display dashed amber `Gap` markers.
6. **Financial calculations:**
   - `Profit margin = profit ÷ revenue × 100` (computed only when `revenue > 0`).
   - `YoY revenue growth = (current − previous) ÷ previous × 100` (computed strictly across consecutive, non-missing, positive-base years).
   - When profit flips sign across zero (`loss → profit` or `profit → loss`), the engine displays the signed INR delta and sets `yoyProfitChangePct = null` to avoid misleading percentage figures off negative bases.

---

## Known Anomalies Discovered in `public/filings.json`

19 raw filings → 18 unique records → 8 reported FYs (`2020-21` missing).  
Cumulative reported revenue across primary/revised accounts: **₹27,12,21,000** (`₹27.12 crore`).

| Severity | Issue | Filing IDs / FY | Summary & Handling |
|---|---|---|---|
| **High** | Loan chronology conflict | `S1102`, `S1190` | `Sample Bank` (`₹1.20 crore`) loan repaid `2019-06-30` **204 days before** registration `2020-01-20`. Flagged without changing either date. |
| **High** | Suspicious revenue decline | `S1204`, `S1239` (`2022-23 → 2023-24`) | Revenue dropped **-98.60%** (`₹6.38 crore` → `₹8.91 lakh`). Displayed as filed; notes possible unit mismatch hypothesis without assuming it (margin stayed `8.46%` → `8.64%`). |
| **High** | Extreme revenue surge | `S1239`, `S1266` (`2023-24 → 2024-25`) | Revenue jumped **+12,521.77%** (`₹8.91 lakh` → `₹11.25 crore`), mathematically driven by the `2023-24` low base. Linked to the prior-year alert. |
| **Medium** | Duplicate filing | `S1081` (`2018-19`) | Appears twice with identical financials (`₹2.15 crore` rev, `₹18.20 lakh` profit), differing only in date format (`29/10/2019` vs `2019-10-29`). Counted once; both preserved. |
| **Medium** | Missing financial year | `2020-21` | No `Accounts` filing present. Kept as an explicit gap; YoY growth for `2021-22` is unavailable. |
| **Low** | Inconsistent date formats | `S1081` | Mixes `DD/MM/YYYY` with `YYYY-MM-DD`. Normalized internally to ISO. |
| **Low** | Mixed financial units | All `Accounts` FYs | Mixes `rupees`, `lakhs`, and `crores`. Normalized to INR before math. |
| **Info** | Revised accounts | `S1166`, `S1171` (`2021-22`) | Original (`₹4.03 crore` rev, `₹31.50 lakh` profit) superseded by Revised (`₹4.13 crore` rev, `₹29.80 lakh` profit). Deltas: `+₹10 lakh` rev, `-₹1.70 lakh` profit. |
| **Info** | Partial-year baseline | `S1014`, `S1042` (`2016-17 → 2017-18`) | Explains `+423.91%` growth against the partial initial year (incorporated 11 July 2016). |
| **Info** | Net losses reported | `2016-17`, `2019-20` | `-₹3.10 lakh` and `-₹22.60 lakh` — highlighted as business outcomes, not data errors. |
| **Info** | Sparse annual returns | 6 of 9 FYs | Annual returns exist only for `2016-17`, `2017-18`, and `2022-23`. Shareholder count transitions from `2` to `5`. |

---

## Local Development & Verification

```bash
npm install
npm run dev          # Start Vite dev server
npm run typecheck    # TypeScript check (tsc --noEmit)
npm run lint         # ESLint check
npm test             # Run Vitest unit & real-dataset audit suite
npm run audit:data   # Run standalone CLI audit & independent arithmetic check
npm run build        # Production build to dist/
npm run preview      # Preview production build locally
```

---

## Deployment (Vercel)

This repository includes `vercel.json` preconfigured for Vite (`dist/` output and sensible cache headers for `/filings.json`).

1. Import the GitHub repository (`https://github.com/DharshanSP/fss`) in [Vercel](https://vercel.com/).
2. Framework preset is automatically detected as **Vite**.
3. Build command: `npm run build` | Output directory: `dist`.
4. Deploy and verify the public URL loads without authentication and `/filings.json` resolves cleanly.

---

## Limitations & Assumptions

- Static client-side analysis only: there is no live MCA API integration, OCR of PDF filings, or user authentication.
- `activeDirectors` is inferred strictly from `Incorporation`, `Director joined`, and `Director left` entries present in the JSON.
- Loan pairing matches `Loan registered` and `Loan repaid` records by lender name and exact INR amount because charge IDs are not present in the source JSON.
- No assumptions are made to "fix" `S1239` (FY `2023-24` unit) or `S1102`/`S1190` (loan dates) — flagged discrepancies require manual verification against signed MCA documents.

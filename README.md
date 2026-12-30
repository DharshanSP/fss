# FileSure — Company Story Intelligence View

A responsive financial storytelling web app built for the FileSure take-home assignment. It turns raw Indian MCA filing records (`public/filings.json`) into a plain-English company story for business owners, Chartered Accountants, lawyers, analysts and investors — without hiding data problems.

> **Fictional Data Notice:** The supplied company (**Tarangini Packaging Private Limited**) and every financial figure, director name, lender and filing record in `public/filings.json` are completely fictional. No CIN, registered office address or other absent company master data has been fabricated.

---

## Screenshots

| Desktop | Mobile |
|---|---|
| ![Desktop overview](docs/screenshot-desktop.png) | ![Mobile overview](docs/screenshot-mobile.png) |

---

## What the page shows

1. **Overview** — the short version: who the company is, what it earned last year, and a data-check box that links to anything needing attention.
2. **Numbers** — four headline figures (revenue, profit, revenue growth, profit margin), revenue and profit bar charts with missing years left blank, and a year-by-year table with data-note badges.
3. **Year by year** — one chapter per financial year: what happened, four mini-stats, other events on record, and the filings behind the year.
4. **Data notes** — every flag grouped into **Worth a closer look** (high priority), **Handled while preparing the numbers** (medium/low) and **Good to know** (context). Each note explains what the filing says, what we did, and how we spotted it.
5. **Method** — six plain-English rules for how the numbers were prepared, plus a Download filings (JSON) button.

Header actions: section nav, mobile drawer, and **Download JSON** (downloads the source `filings.json` as `<company-slug>-filings.json`).

---

## Technology Stack

- **React 19** + **TypeScript 5.8** (`strict: true`, zero `any`)
- **Vite 6** (dev server + production build with manual vendor chunking)
- **Recharts** (bar charts with explicit missing-year gaps; animations disabled so charts render reliably in headless browsers)
- **Lucide React** (line iconography)
- **Plain modular CSS** with custom properties and tokens — no Tailwind, no Bootstrap, no Next.js
- **Vitest** (unit and real-dataset tests)
- **Canvas interactive backdrop + glow scroll indicator** (progressive enhancement, respects `prefers-reduced-motion`)

No backend: all data processing runs deterministically in the browser.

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
Plain-English Story Builder            (src/utils/story.ts)
        │
        ▼
React UI                               (src/components/*)
```

### Project Structure

```text
public/
  filings.json                      # Unchanged source dataset
scripts/
  audit-data.ts                     # Standalone CLI audit & arithmetic verifier
src/
  types/
    filing.ts                       # Strict TypeScript interfaces
  utils/
    dateUtils.ts                    # ISO & DD/MM/YYYY parsing, calendar validation, FY helpers
    formatters.ts                   # INR conversion, Indian currency & short percentage formatting
    normalize.ts                    # Validation, fingerprinting, duplicate & revision logic
    financials.ts                   # Pipeline orchestration, YoY math, loans, event wording
    anomalyDetection.ts             # Rule engine (facts vs. hypotheses, severity + category)
    story.ts                        # Builds the hero brief and per-year chapters
    __tests__/
      dataEngine.test.ts            # Data engine & real-dataset tests
      story.test.ts                 # Story builder tests
  hooks/
    useFilingsData.ts               # Async loader + error-state dataset factory
  components/
    layout/                         # Header, Footer, InteractiveBackdrop, GlowScrollIndicator
    overview/                       # CompanyHero (short version, data-check box, key facts)
    numbers/                        # NumbersSection, FinancialTable
    timeline/                       # StoryTimeline
    anomalies/                      # DataQualityPanel
    methodology/                    # MethodologySection
    common/                         # LoadingSkeleton, StateMessage, StatusBadge
```

---

## Design Decisions

- **Story first, audit trail second.** The page opens with a plain-English brief and headline numbers; flags are summarized up front and explained in detail later, so a business owner can stop after 30 seconds while an analyst can verify every figure.
- **Editorial financial-report palette.** `Plus Jakarta Sans` + `Inter` + `JetBrains Mono`, cool `#F7F8FA` background, translucent white cards, cobalt/navy ink hierarchy with green (positive), amber (warning), red (critical) and teal (currency) accents.
- **Data problems are shown, not hidden.** Nothing is "corrected", estimated or silently filled. High-priority notes flag the figures they affect; a link jumps straight to the full explanation.
- **No clutter.** The previous JSON playground modal, duplicate stats bands and dense audit tables were removed; the source data is still one click away via Download JSON.
- **Reliable rendering.** Chart animations are disabled, missing years are real gaps, and numbers are formatted with Indian grouping throughout.

---

## Data-Processing Methodology

1. **Unit normalization:** Converts all monetary values to exact INR (`1 lakh = 1,00,000 INR`, `1 crore = 1,00,00,000 INR`) before comparing. Unknown units and invalid values are preserved as `null` — never coerced to `0`.
2. **Date normalization:** Parses `YYYY-MM-DD` and `DD/MM/YYYY` with strict Gregorian validation into ISO dates while keeping the original text.
3. **Duplicate detection:** Builds a deterministic fingerprint from normalized fields. Exact duplicates are merged once (preferring ISO date as canonical) while retaining every source record. Same-ID records with *different* payloads are flagged separately as `CONFLICTING_DUPLICATE_ID`.
4. **Revised filing precedence:** Groups unique `Accounts` filings by financial year. Explicitly marked `"Revised"` filings supersede originals (tie-break by latest valid date). Originals stay preserved and are never summed.
5. **Missing financial years:** Builds the full financial year range from incorporation through the latest reported FY. Missing years are `null` gaps (blank chart gap, dashed "No filing" marker, no revenue growth across the gap).
6. **Financial calculations:**
   - `Profit margin = profit ÷ revenue × 100` (only when `revenue > 0`).
   - `YoY revenue growth = (current − previous) ÷ previous × 100` (only across consecutive, non-missing, positive-base years).
   - When profit flips sign across zero, the engine shows the signed INR delta and sets `yoyProfitChangePct = null` to avoid misleading percentage figures off negative bases.

---

## Known Anomalies Discovered in `public/filings.json`

19 raw filings → 18 unique records → 8 reported FYs (`2020-21` missing).
Cumulative reported revenue across primary/revised accounts: **₹27,12,21,000** (`₹27.12 crore`).

| Priority | Issue | Filing IDs / FY | Summary & Handling |
|---|---|---|---|
| **High** | Loan chronology conflict | `S1102`, `S1190` | `Sample Bank` (`₹1.20 crore`) loan repaid `2019-06-30` **204 days before** registration `2020-01-20`. Both dates shown as filed; neither changed. |
| **High** | Suspicious revenue decline | `S1204`, `S1239` (`2022-23 → 2023-24`) | Revenue dropped **98.6%** (`₹6.38 crore` → `₹8.91 lakh`). Shown as filed; margin barely moved (`8.46%` → `8.64%`) and is flagged for checking. |
| **High** | Extreme revenue surge | `S1239`, `S1266` (`2023-24 → 2024-25`) | Revenue jumped **+12,522%** (`₹8.91 lakh` → `₹11.25 crore`), driven by the `2023-24` low base. Flagged so it is not read as ordinary growth. |
| **Medium** | Duplicate filing | `S1081` (`2018-19`) | Same financials (`₹2.15 crore` revenue, `₹18.20 lakh` profit) recorded twice, differing only in date format (`29/10/2019` vs `2019-10-29`). Counted once; both preserved. |
| **Medium** | Missing financial year | `2020-21` | No `Accounts` filing present. Kept as an explicit gap; FY 2021-22 growth is unavailable. |
| **Low** | Inconsistent date formats | `S1081` | Mixes `DD/MM/YYYY` with `YYYY-MM-DD`. Normalized internally to ISO. |
| **Low** | Mixed financial units | All `Accounts` FYs | Mixes `rupees`, `lakhs` and `crores`. Normalized to INR before math. |
| **Info** | Revised accounts | `S1166`, `S1171` (`2021-22`) | Original (`₹4.03 crore` revenue, `₹31.50 lakh` profit) superseded by Revised (`₹4.13 crore` revenue, `₹29.80 lakh` profit). |
| **Info** | Partial-year baseline | `S1014`, `S1042` (`2016-17 → 2017-18`) | Explains `+423.91%` growth against the short first year (incorporated 11 July 2016). |
| **Info** | Net losses reported | `2016-17`, `2019-20` | `-₹3.10 lakh` and `-₹22.60 lakh` — business outcomes, not data errors. |
| **Info** | Sparse annual returns | 6 of 9 FYs | Annual returns exist only for `2016-17`, `2017-18` and `2022-23`. Shareholder count moves from `2` to `5`. |

---

## Edge States Handled

- **Empty filings list** → friendly "No filings yet" card with Try again.
- **Invalid JSON** → error card with the parser message; nothing guessed or defaulted.
- **Missing / unreachable `filings.json`** → error card with the HTTP or network reason.
- **Invalid schema** → explains what is missing or wrong in the dataset.
- **No Accounts filings** → hero without numbers, an inline notice, the year-by-year timeline, data notes and method; the "Numbers" nav item is hidden.
- **Long history** → table shows every year, charts handle long ranges, timeline shows the latest 12 years with a "Show all N years" button, and long company names wrap safely.
- **Mobile** → responsive layout at 360–430px, horizontal-scroll table, icon-only header download, drawer navigation with Escape-to-close.

---

## AI Assistance Log

A summary of the AI-assisted session, key user requests, phase-by-phase changes and verification results is in [`docs/ai-chat-history.md`](docs/ai-chat-history.md).

---

## Local Development & Verification

```bash
npm install
npm run dev          # Start Vite dev server
npm run typecheck    # TypeScript check (tsc --noEmit)
npm run lint         # ESLint check
npm test             # Vitest suite (22 tests)
npm run audit:data   # Standalone CLI audit & arithmetic check
npm run build        # Production build to dist/
npm run preview      # Preview production build locally
```

---

## Deployment (Vercel)

This repository includes `vercel.json` preconfigured for Vite (`dist/` output and cache headers for `/filings.json`).

1. Import `https://github.com/DharshanSP/fss` in [Vercel](https://vercel.com/).
2. Framework preset is auto-detected as **Vite**.
3. Build command: `npm run build` | Output directory: `dist`.
4. Deploy and confirm the public URL loads without authentication and `/filings.json` resolves.

---

## Limitations & Assumptions

- Static client-side analysis only: no live MCA API, OCR of PDF filings or authentication.
- `activeDirectors` is inferred strictly from `Incorporation`, `Director joined` and `Director left` entries.
- Loan pairing matches `Loan registered` and `Loan repaid` records by lender name and exact INR amount because charge IDs are absent.
- No assumption is made to "fix" `S1239` (FY `2023-24` unit) or `S1102`/`S1190` (loan dates); flagged discrepancies require checking the signed documents.

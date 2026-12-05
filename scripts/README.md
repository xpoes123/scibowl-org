# Scripts (`scripts/`)

Repo-level scripts. Run them from the repo root unless noted.

## Tournament packets

- **`generate_packet_passwords.py`**: writes the passwords CSV for a folder of packets, one `<prefix>-<word>-<word>` password per packet (e.g. `rice-gecko-swirl`), with words from the EFF Short Wordlist #1 and no word used twice in a run. `--words 3` adds a third word. Refuses to overwrite. Downloads the word list from eff.org on each run and checks it against a pinned checksum, so it needs internet access.

  ```bash
  python scripts/generate_packet_passwords.py --prefix rice path/to/packets/ -o rice-passwords.csv [--words 3]
  ```
- **`upload_tournament_packets.py`**: validates a folder of MoSS packet JSON files against a passwords CSV, hashes each password, and uploads the packets plus a manifest to the private tournament packets bucket used by MoSS "Select Tournament Packet". Supports `--dry-run`. Requires `boto3` and AWS credentials for uploading. Full guide: [`formats/moss/tournament-packets/README.md`](../formats/moss/tournament-packets/README.md).

## Stats

- **`generate_stats.py`**: the supported stats generator. Standalone (no Django or database); writes standings CSVs, per-category CSVs, `facts/` CSVs, and `manifest.json` (schema version 2) from MoSS scoresheet export JSON files. Respects games the moderator ended early. Writes to `stats/<slug>/` by default (`--output-dir` to override), asks before overwriting unless `--yes`, and syncs to the frontends unless `--no-sync-frontends` is passed. `--tuh-scale N` (default 20) sets the N in the website's "points per N tossups heard"; it is display-only. Run `build_buzzpoints.py` afterwards, since this script rewrites `manifest.json`. File formats: [`stats/README.md`](../stats/README.md).

  ```bash
  python scripts/generate_stats.py --tournament-slug <slug> [--tournament-name "<name>"] [--tuh-scale 20] path/to/exports/
  ```

  The older Django command `generate_moss_static_stats` is no longer maintained (see [`stats/README.md`](../stats/README.md)); it was the only one with multi-report support.
- **`build_buzzpoints.py`**: builds the buzzpoints artifacts for the website's Buzzpoints tab from MoSS export JSON files: `stats/<slug>/buzzpoints.json` and `stats/<slug>/facts/{buzzes,questions_meta,games_buzz,buzz_teams,buzz_players}.csv`. Groups exports by `tournament_slug` and adds the buzzpoints entries to the tournament's `manifest.json`. Input defaults to `.local/buzzpoints-inputs/` (git-ignored).

  ```bash
  python scripts/build_buzzpoints.py [--input DIR] [--tournament SLUG] [--out stats/]
  ```
- **`sync-stats.mjs`**: regenerates `stats/rosters/index.json`, copies `stats/` into both frontends' `public/stats/`, and writes MoSS's tournament list (`apps/moss/frontend/src/assets/tournaments.json`) from `tournaments.json`. Each frontend also has its own `scripts/sync-stats.mjs`, run automatically by `npm run dev` / `npm run build`.

  ```bash
  node scripts/sync-stats.mjs
  ```

## Packet archive

- **`generate_packets_from_s3.py`**: generated the website's packet archive list (`apps/website/frontend/src/features/packets/data/packet_sets.json`) by scanning `s3://scibowl/cleaned_packets/`. **Outdated:** that bucket is no longer used and `packet_sets.json` now points to a different host, so running this script would overwrite it with dead links.

## Question import (`question_import/`)

Tools for converting question PDFs and spreadsheets into MoSS packet JSON or database-import JSON. See [`question_import/IMPORT_GUIDE.md`](./question_import/IMPORT_GUIDE.md), [`question_import/PDF_CONVERSION_README.md`](./question_import/PDF_CONVERSION_README.md), and [`question_import/question_pdfs/README.md`](./question_import/question_pdfs/README.md).

- **`packet_to_latex.py`**: converts packet JSON into readable LaTeX (escaping `%`, wrapping bare `^`/`_` in math mode, converting Unicode symbols).
- **`pdf_processing/pdf_to_moss.py`**: converts Science Bowl round PDFs (NSB layout: `TOSS-UP`/`BONUS` markers, `N) Category – Style` headers) into MoSS packet JSON (PyMuPDF, with a pdfplumber fallback). Strips running page headers and separators. Pass `--year`/`--source`/`--name` for non-NSB packets.
- **`pdf_processing/verify_moss_packet.py`**: checks a converted packet against its PDF, independently of the converter: schema (`validate_packet` from `upload_tournament_packets.py`), marker counts, question headers, every multiple-choice / identify-all / rank answer, and a word-level diff of all question text, options and short answers. Exits non-zero on any discrepancy; review its notes and the listed super/subscripts by eye. Requires `pymupdf`.

  ```bash
  python scripts/question_import/pdf_processing/pdf_to_moss.py "Round 1.pdf" --year 2023 --source BSB_2023 --output round_1.json
  python scripts/question_import/pdf_processing/verify_moss_packet.py round_1.json "Round 1.pdf"
  ```
- **`pdf_processing/csv_to_moss.py`**: converts the SSB question-writing CSV export into one MoSS packet JSON per round.
- **`pdf_processing/ssb_excel_to_moss.py`**: converts the SSB question-writing Excel spreadsheet into one MoSS packet JSON per round (exports the blue-highlighted rounds).
- **`pdf_processing/extract_pdf_pymupdf.py`**: extracts PDF text with PyMuPDF (recommended for spacing).
- **`pdf_processing/extract_pdf.py`**, **`pdf_processing/extract_pdf_simple.py`**: alternative PDF text extractors.
- **`pdf_processing/fix_spacing_auto.py`**: fixes concatenated words in extracted text using dictionary-based segmentation.
- **`pdf_processing/text_to_json.py`**: converts extracted text into question JSON for `python manage.py import_json`.
- **`pdf_processing/compare_pdf_parsers.py`**: compares PDF parsing libraries on spacing quality.

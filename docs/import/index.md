# Import CSV and PDF

Open **Import** on your own installation. Choose or drop one or more exports. Start with three to twelve months of transactions. For annual payments, include more than one year if you can. The server accepts up to 24 files per request, 15 MiB each by default.

## CSV formats

Use UTF-8 CSV, TSV or delimited text. The reader detects commas, semicolons, tabs and pipes. Save Excel workbooks as CSV first. Each transaction needs a date, description and either one amount or separate debit and credit columns.

This synthetic Chase card example uses month/day/year and negative purchases:

```csv
Transaction Date,Post Date,Description,Category,Type,Amount
01/15/2026,01/16/2026,NETFLIX,Entertainment,Sale,-12.99
02/15/2026,02/16/2026,NETFLIX,Entertainment,Sale,-12.99
03/15/2026,03/16/2026,NETFLIX,Entertainment,Sale,-15.99
```

### Bank presets

| Export | Date order | Money out |
| --- | --- | --- |
| HDFC savings/current, ICICI savings, SBI, Axis, Kotak | Day first | Separate withdrawals or debits |
| Chase card and checking, Bank of America checking | Month first | Negative amount |
| American Express | Month first | Positive amount |
| Revolut | Year first | Negative amount, per-row currency |

Presets recognize column headers, not filenames. Banks change formats. Other exports can work through header matching and value detection, even with preambles or no header row.

## Match columns

If confidence is below 60% or parsing returns no transactions, a CSV can be held for mapping. Pick the header row, date, description and amount fields. Check the sign, date order, decimal separator and currency. The reader understands formats such as `1,23,456.78` and `1.234,56`. Outgoing transactions appear red in the preview. Compare at least one purchase and one credit before selecting **Import**.

The preview uses up to 40 rows and shows up to eight parsed transactions. A pending upload is held in memory, not a saved import. If the server restarts or the mapping expires, upload again.

## PDF beta

Use PDFs with selectable text. Expand **Password-protected PDF?** and enter the password **before** choosing a file. Upload files with different passwords separately. The server extracts text by line and looks for dates and trailing amounts. It doesn't perform OCR. Scans, wrapped descriptions or extra balance columns can lead to missing or incorrect rows. Prefer CSV if the counts or signs don't match.

## Duplicates and corrections

The importer compares date, amount rounded to two decimals, currency and description with normalized case and spaces. It counts repeated identical rows within each file so two identical purchases can both survive. There's no account identifier in the match.

Removing an import removes the rows saved by that import. Rows skipped as duplicates in another file don't automatically come back. Re-import any needed overlapping statements and check the new report.

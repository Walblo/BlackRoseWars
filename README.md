# Black Rose Wars Analytics

A client-side dashboard for filtering and comparing the spell catalog in the original Black Rose Wars. The site uses static HTML, CSS and JavaScript, DataTables for the library, and Plotly for graphs. It loads four CSVs with relative URLs, so it works under a GitHub Pages project path.

## Run locally

Run `python -m http.server 8000` in this directory, then open `http://localhost:8000/`. The browser needs internet access for the pinned DataTables, Plotly and jQuery scripts. Fonts fall back to system fonts.

## Filter the catalog

Choose school decks, the Personal Spells deck, or the Forgotten Spells deck. Selecting a character limits results to that character?s linked spells. Expansion filters apply to all decks. Damage, element, target, and type filters must all match the same effect panel. Use Flip card in the preview to switch effect panels.

Charts and statistics reflect the structured filters. The table search narrows table results independently.

Mean base damage uses the available numeric effect values. The sample size appears beside the mean. Spell previews render effect summaries and available card metadata. Source PDF names in the CSVs are provenance references. Supplemental records may contain blanks where the source leaves fields unresolved.

Choose an image directly in a preview or use the Local card images picker to load PNG, JPEG or WebP files in bulk. Flip card rotates a straight/reverse scan and switches the effect panel. Name them by spell ID (such as `spell-004-01.png`) or by the original extraction crop ID (such as `004-01.png`). The files are read in memory from your browser and are never sent to the site.

This is an unofficial fan project. The deployed CSVs omit OCR scratch fields, source crop coordinates, and school descriptions. Card scans available in the extracted spell library are included as lossless WebP files and load automatically in the preview. The remaining spell records have effect summaries where available. Source PDFs and other extraction artifacts are excluded. Card artwork belongs to Ludus Magnus Studio.

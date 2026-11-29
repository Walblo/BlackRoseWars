# Black Rose Wars Analytics

A client-side dashboard for constructing spell pools and calculating draw odds in the original Black Rose Wars. The site uses static HTML, CSS and JavaScript, DataTables for the library, and Plotly for graphs. It loads four CSVs with relative URLs, so it works under a GitHub Pages project path.

## Run locally

Run `python -m http.server 8000` in this directory, then open `http://localhost:8000/`. The browser needs internet access for the pinned DataTables, Plotly and jQuery scripts. Fonts fall back to system fonts.

## Pool rules

Select one or more schools and the products to include. The mage selector can add that mage's personal spell if its product is enabled. Forgotten spells are optional. Each design contributes its physical copy count once, regardless of the number of effect panels. Table search and sorting leave the pool intact.

Mark one or more table rows as probability targets. The calculator uses the hypergeometric distribution to report the chance of drawing at least the requested number of target copies, without replacement. Target selections persist across filters and pagination. Only cards in the current pool contribute to the calculation.

Mean base damage uses the available numeric effect values. The sample size appears beside the mean. Spell previews render effect summaries and available card metadata. Source PDF names in the CSVs are provenance references. Supplemental records may contain blanks where the source leaves fields unresolved.

The Local card images picker can display your own PNG, JPEG or WebP files in previews. Name them by spell ID (such as `spell-004-01.png`) or by the original extraction crop ID (such as `004-01.png`). The files are read in memory from your browser and are never sent to the site.

This is an unofficial fan project. The deployed CSVs omit OCR scratch fields, source crop coordinates, and school descriptions. No source PDFs or card artwork are included.

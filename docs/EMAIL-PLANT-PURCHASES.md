# Email plants and Plants of Place

The plant-list email now gives each plant a separate **Buy plant** link in HTML
and a purchase URL in the plain-text email. Names/photos retain their existing
link to the reader's EVC result. The email remains a palette, not a stock list.

The production Pages host is `plantsofplace.com`. The `.com.au` address only
forwards its homepage and returns 404 for catalogue paths, so purchase links use
the working canonical host. DNS was not changed.

## Destination contract

`https://plantsofplace.com/catalogue.html?plant=<encoded scientific name>`

The companion `tinyforests/plantsofplace` catalogue resolves the entire scientific
name. Subspecies, varieties and qualifiers stay distinct. No recipient email,
street address, coordinates or arbitrary client-supplied URL is added to the
purchase link. The destination displays an explicit no-match state for an
unknown taxon. Prices and availability belong to the catalogue's purchase flow.

## Inventory

Run from the repository root:

```sh
node scripts/export-email-species.mjs /absolute/output/directory
node scripts/test-email-purchases.mjs
```

The exporter writes searchable HTML and JSON, with source occurrences, EVCs,
layers, common-name variants and the existing draft-palette annotations. As of
9 December 2026, it contains 340 production taxa across 44 EVCs (999 palette
occurrences), plus the test-only `Rytidosperma spp.` record. Three production
entries are genus-level groups, not individually identified species. The
largest palette has 62 plants, below the backend's 120-plant limit.

The endpoint accepts arbitrary submitted plant strings, so this is an inventory
of supported website palettes, not a claim to enumerate every possible external
payload. It is not a botanical revalidation of the original recommendations.

## Coordinated release

Released on 9 December 2026 after the public catalogue reached live hosted
Stripe Checkout with the correct plant, GST and fulfilment rules. The email
change merged in PR 13, commit `40e79273c574fdb0da12ac9c7e9a9cec2428f339`.
The existing Apps Script web app is now immutable **version 9**; its public
endpoint, `USER_DEPLOYING` execution and `ANYONE_ANONYMOUS` access are unchanged.
A fresh version 9 download matches the reviewed code and original manifest
byte for byte, and the public read-only health GET returns `ok: true`.
No real email or live payment was submitted during release verification.

For future coordinated releases:

1. Publish the companion catalogue route and verify its real purchase flow.
2. Sync its catalogue data using `scripts/sync-email-species.cjs` in that repo.
3. Push `scripts/appsscript/Code.gs` to the existing Google Apps Script project
   and update the existing web-app deployment. A GitHub Pages deploy alone does
   **not** change the emails. Preserve the public endpoint in `fmeg-gate.js`.
4. Verify the HTML/plain-text template locally without sending messages, then
   verify a real email only to a recipient explicitly authorised for a test.

Confirmed commerce rules: all plants can be preordered. Prices before GST are
AUD4 for tubestock, AUD20 for 14cm pots and AUD16.95 flat postage per order.
With 10% GST, customers pay AUD4.40, AUD22 and AUD18.65 respectively. Tubestock
can be posted or collected; 14cm pots are Auburn pickup only. The
companion catalogue handles payment and paid-preorder records in Counter.
The original local Apps Script source was synced to version 9 only after its
saved baseline hash matched, preventing a later local push from restoring the
old template. Verified version 9 Code.js SHA256:
`8939cbf4fdf5639c467fafa0bc93d8fe909f892ca4494814bfc74bb35a3f24d0`.
Do not deploy future email changes while the catalogue route or purchase flow
is unavailable.

The email uses inline styles and table-based buttons for mail-client support;
the website's CSS-class-only convention does not apply to generated email HTML.

## Right-aligned purchase buttons

The next template revision uses canonical Signal Green (`#7C9A52`, from
`assets/brand.css`) for each purchase button. Black text provides 6.60:1 contrast
at the existing small button size. The button retains a 44px tap height and its
own right-aligned table row, so long botanical names keep their available width
on narrow screens. Plant names, photos and their EVC destinations are unchanged.
The maximum supported palette with a worst-case escaped address is 94,918 bytes,
below the existing 95,000-byte regression limit and Gmail's approximate clipping
threshold. This visual revision is prepared for review; version 9 remains live
until the existing Apps Script deployment is explicitly updated.

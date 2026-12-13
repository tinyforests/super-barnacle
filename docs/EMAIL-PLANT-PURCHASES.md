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
The initial purchase-link release used Apps Script version 9. The approved
right-aligned Signal Green styling followed in [PR 15](https://github.com/tinyforests/super-barnacle/pull/15),
merge commit `66b06304094e0959e6be951721a4fd4b97ba3aeb`, on the same day.
The subsequent image/name alignment was released in [PR 17](https://github.com/tinyforests/super-barnacle/pull/17),
merge commit `5b625ffecb62d76eed0483a64b3a04384e41fd99`.
That alignment release used Apps Script **version 11**; its public
endpoint, `USER_DEPLOYING` execution and `ANYONE_ANONYMOUS` access are unchanged.
A fresh version 11 download and HEAD match the reviewed code and original manifest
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
AUD4 for tubestock and AUD20 for 14cm pots, or AUD4.40 and AUD22 with 10% GST.
Flat postage is now AUD13.95 per order including GST. Tubestock
can be posted or collected; 14cm pots are Auburn pickup only. The
companion catalogue handles payment and paid-preorder records in Counter.
The original local Apps Script source was synced to version 11 only after its
saved version 10 baseline hash matched, preventing a later local push from restoring
the old template. Verified version 11 Code.js SHA256:
`80dc8861cbdba574442f3a2aff61a21db5611852c7e7f7c10635883c86b52f59`.
Unchanged manifest SHA256:
`95329080a202121b224e2edb124630357a5bb8f466185b73c50dda8b1accee16`.
Do not deploy future email changes while the catalogue route or purchase flow
is unavailable.

The email uses inline styles and table-based buttons for mail-client support;
the website's CSS-class-only convention does not apply to generated email HTML.

## Right-aligned purchase buttons

The template uses canonical Signal Green (`#7C9A52`, from
`assets/brand.css`) for each purchase button. Black text provides 6.60:1 contrast
at the existing small button size. The button retains a 44px tap height. Plant
names, photos and their EVC destinations are unchanged. Immutable version 12
is the verified live email release, combining compact plant rows with the
Find My EVC registration offer. Desktop and 390px mobile previews were checked.

The 13 December compact revision is live in Apps Script version 12, following
PR #19 and the Find My EVC offer in PR #20.
Each plant uses one table row: a 44px thumbnail, a wrapping botanical/common-name
cell and a right-aligned purchase button. All three cells are vertically centred,
with 6px vertical padding, so the button no longer adds a separate row of space.
The maximum supported palette with a worst-case escaped address is 93,988 bytes,
below the existing 95,000-byte regression limit and Gmail's approximate clipping
threshold. All eight mocked email checks pass. The uploaded editor and saved
version were checked byte for byte against the merged source. The existing
endpoint is now pinned to version 12 and its read-only health check passes.
No real email was sent during release verification.

## Online plant results

The address-result modal and Explore modal share `plant-results.js` and
`assets/plant-results.css`. Each plant has the same precise catalogue link,
Signal Green button and compact three-column row with a 44px image, wrapping
name and 44px-tall purchase button. Images load independently,
so missing or slow photos do not hide actions or reorder the palette. Address
results keep the existing email unlock boundary and image hover previews.
Purchase links omit recipient details and use `referrerpolicy="no-referrer"`.

Run `npm ci --prefix test` and `npm test --prefix test` for the actual online
renderer/link checks and existing email checks. Both online renderers cover all
999 palette occurrences. The v5 service worker precaches the exact versioned
static assets, while EVC/address query URLs remain network-only.

## Find My EVC registration offer — 13 December 2026

HTML and plain-text plant-list emails show the six-free-indigenous-plants offer
before the palette. The button opens
`https://ecologicalregistry.org/gardens-that-give-back/?src=findmyevc`.
The existing campaign page now addresses Find My EVC visitors, with
registration links carrying `src=findmyevc`. No recipient details are
included in the campaign URL. Existing plant purchase links are unchanged.

Terms remain one bundle per household, collection from 140 Auburn Road,
Hawthorn, while stocks last. Registration triggers the existing studio follow-up;
the offer is not an online checkout discount or postal order.

Publish the Registry campaign and enable its `findmyevc` signup source before
updating the FMEG email deployment. Both Apps Script projects require their own
existing deployment updates; publishing the repositories alone is insufficient.
Verification uses mocked email/registration services, with no real submissions
or messages. The email suite also checks offer placement, terms and link privacy.

### Verified publication

The Registry signup offer was deployed as version 60 before its campaign page
was merged in `tinyforests/reg#72`. The published campaign matches its source
byte for byte and its registration button opens `/enrol/?src=findmyevc`.
FMEG's existing email deployment then moved from version 11 to **version 12**.
The public endpoint and its execution/access settings are unchanged. Rollback
target: 11. No emails or live garden submissions were sent for these checks.

Version 12 Code.js SHA-256:
`5f116656206556da0e20c7455dbef08d603925d8391ac6bcd3ad7fad262dcd16`.
Manifest SHA-256:
`95329080a202121b224e2edb124630357a5bb8f466185b73c50dda8b1accee16`.

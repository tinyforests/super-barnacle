# BRAND.md — Brand Compliance

**Repo:** Find My Ecological Garden (`super-barnacle`)
**Last updated:** January 2027

Read this before making any visual or copy change. This file documents what the correct brand state looks like. The correct state is drawn from `SUPER_MIND.md` — this file is the repo-specific application of those standards.

---

## 1. The correct brand state

This site follows the live `www.gardenerandson.com` homepage. Tokens and shared components live in `assets/gs.css`; every page links it. Bump its `?v=` in the pages and in `service-worker.js` whenever it changes.

### Colours

| Token | Value | Role |
|---|---|---|
| `--green` | `#3d4535` | Gardener Green: page background, text on beige |
| `--beige` | `#fff0dc` | Nostalgic Beige: light panels, text on green |
| `--signal` | `#7C9A52` | Signal Green: wordmark ampersand, hovers, active states, buy buttons |
| `--ink` | `#1e2419` | Text on Signal Green |
| `--brass` | `#B49A63` | Dividers on light backgrounds only, never text |

### Typography

| Role | Typeface |
|---|---|
| `h1`, `h2`, EVC names, prices | Abril Fatface |
| `h3`, panel titles | Literata |
| Body and interface | IBM Plex Sans (300) |
| Labels, buttons, botanical names, data | IBM Plex Mono |

Headings are one colour, upright, in one face.

### Retired (November 2026): do not reintroduce

Fraunces, italic or coloured heading accents, noise and grain overlays, marquee and ticker strips, numbered section labels, drop shadows, white cards.

### Border radius

**Border-radius: 0. Everywhere. No exceptions.**

SUPER_MIND.md: *"No rounded corners anywhere. This is a registry and a record, not a consumer product."*

The only exception is third-party vendor widgets (Leaflet map tiles, Places autocomplete dropdown) that cannot be overridden without breaking functionality. Wrap these in `.vendor` — do not loosen the global rule.

### No gradients

All background colours must be flat. Replace any `linear-gradient(135deg, #3d4535 0%, #2f3928 100%)` with `background-color: #3d4535`. The darker `#2f3928` appears only on hover states via CSS transitions.

### No inline styles in JS

All visual properties must be in CSS classes, not `element.style.foo = "..."`. Inline styles in JS make the brand unenforceable — they can't be found by searching stylesheets and can't be updated from a design token. Exception: dynamically computed values (coordinates, transforms) that cannot be expressed as classes.

---

## 4. Voice — current violations

| Copy | File | Issue | Suggested replacement |
|---|---|---|---|
| "Join the ecological movement." | `index.html`, `explore.html` | "Movement" is startup hype | "Stay connected to the ecology of your place." |
| "Their vision is simple: To make biodiversity mainstream…" | `about.html` | "mainstream" is a commercial aspiration | "Their work begins with one place, and one garden." |
| "Indigenous plants have grown in harmony with local soils…" | `index.html` | Over-spiritualised | "Indigenous plants have co-evolved with local soils, climate, and wildlife over thousands of years." |
| "native wildlife" | `index.html` | Should be "indigenous" or "local" | "local wildlife" |
| "Native plant selections and EVC-appropriate plantings" | `contact.html` | Should be "indigenous" | "Indigenous plant selections and EVC-appropriate plantings" |
| "Custom t-shirt and merchandise inquiries" | `contact.html` | "merchandise" is not G&S voice | "Ecological tee inquiries" |

### Words that matter (from SUPER_MIND.md)

| Avoid | Use instead |
|---|---|
| native (when meaning EVC-correct) | indigenous |
| sustainable / eco-friendly / green | ecological, specific to the EVC |
| movement | (omit or reframe) |
| mainstream | (omit or reframe) |
| harmony with | co-evolved with / belongs to |
| landscaping | ecological garden design |
| community (for registered gardens) | network |
| certified | verified |
| owner | steward |

---

## 6. Imagery

- **EVC images** (`images/evcs/`) — landscape and habitat photography. Show the living EVC community, not a styled garden.
- **Plant images** (`images/plants/`) — close-up botanical. Clean background or natural context. Identifiable.
- **Tee images** (`images/tees/`) — product photography. Flat lay or worn. The EVC name or illustration should be legible.
- **No stock photography** that looks generic or lifestyle-oriented.
- **No decorative borders, drop shadows, or vignettes** on imagery.

---

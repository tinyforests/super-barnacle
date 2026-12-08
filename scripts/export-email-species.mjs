#!/usr/bin/env node
/**
 * Export the supported FMEG email palette, without merging botanical synonyms.
 * Usage: node scripts/export-email-species.mjs /absolute/output/directory
 * Writes fmeg-email-species.json and a searchable fmeg-email-species.html.
 * Uses only Node built-ins; does not send email or access customer data.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const destination = process.argv[2];
if (!destination) throw new Error('Provide an output directory.');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const palette = JSON.parse(read('curated-plants.json'));
const backend = read('scripts/appsscript/Code.gs');
const maxPlants = Number(backend.match(/var MAX_PLANTS = (\d+);/)?.[1]);
if (!maxPlants) throw new Error('Could not read MAX_PLANTS from the email backend.');
// Read the existing backlog annotation instead of keeping another EVC list.
const draftMatch = read('AGENTS.md').match(/draft stubs[^\n]*\(EVCs ([\d, ]+)\)/);
const draftCodes = draftMatch ? draftMatch[1].split(',').map(x => x.trim()) : [];
const sourceCommit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const sourceUrl = 'https://github.com/tinyforests/super-barnacle/blob/' + sourceCommit + '/';
const byName = new Map();
const evcs = [];
const clean = (value, max) => String(value ?? '').replace(/[<>]/g, '').trim().slice(0, max);
const splitPlant = raw => {
  // Same split as evc-fetch.js before FMEGGate.mount().
  const m = raw.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
  return { name: m ? m[1].trim() : raw, common: m ? m[2].trim() : '' };
};
function add(plant, occurrence) {
  const scientificName = clean(plant.name, 120);
  if (!scientificName) return;
  const key = scientificName.replace(/\s+/g, ' ').toLowerCase();
  if (!byName.has(key)) byName.set(key, {
    scientificName, commonNames: new Set(), rawVariants: new Set(),
    occurrences: [], flags: []
  });
  const taxon = byName.get(key);
  const commonName = clean(plant.common, 120);
  if (commonName) taxon.commonNames.add(commonName);
  taxon.rawVariants.add(occurrence.raw);
  taxon.occurrences.push({ ...occurrence, layer: clean(plant.layer, 40), commonName });
}

for (const [code, evc] of Object.entries(palette.evcs)) {
  const flat = (evc.recommendations || []).flatMap(section =>
    (section.plants || []).map(raw => ({ ...splitPlant(raw), layer: section.layer, raw })));
  evcs.push({ code, name: evc.name || '', listedPlantCount: flat.length,
    emailedPlantCount: Math.min(maxPlants, flat.length), draftReviewFlag: draftCodes.includes(code) });
  for (const pl of flat.slice(0, maxPlants)) add(pl, {
    source: 'curated-plants.json', evcCode: code, evcName: evc.name || '',
    draftReviewFlag: draftCodes.includes(code), raw: pl.raw
  });
}
// The public test harness calls the same live email gate. Extract its literal
// sample array, not the page script or any browser/network code.
const testLiteral = read('gate-test.html').match(/var PLANTS = (\[[\s\S]*?\n  \]);/);
if (!testLiteral) throw new Error('Could not locate the gate-test PLANTS literal.');
const testPlants = vm.runInNewContext('(' + testLiteral[1] + ')', Object.create(null), { timeout: 1000 });
for (const pl of testPlants.slice(0, maxPlants)) add(pl, {
  source: 'gate-test.html', evcCode: null, evcName: null, draftReviewFlag: false,
  raw: pl.name + (pl.common ? ' (' + pl.common + ')' : '')
});

const taxa = [...byName.values()].sort((a, b) => a.scientificName.localeCompare(b.scientificName, 'en'));
for (const t of taxa) {
  t.commonNames = [...t.commonNames].sort();
  t.rawVariants = [...t.rawVariants].sort();
  t.evcCodes = [...new Set(t.occurrences.map(x => x.evcCode).filter(Boolean))].sort((a, b) => +a - +b);
  t.layers = [...new Set(t.occurrences.map(x => x.layer))].sort();
  t.draftEvcCodes = t.evcCodes.filter(code => draftCodes.includes(code));
  t.productionOccurrenceCount = t.occurrences.filter(x => x.source === 'curated-plants.json').length;
  t.testOccurrenceCount = t.occurrences.length - t.productionOccurrenceCount;
  t.testOnly = t.productionOccurrenceCount === 0;
  if (/^[A-Z][a-z]+ spp?\.$/.test(t.scientificName)) t.flags.push('genus_only');
  if (/\b(?:agg|aff|cf)\.|\bs\.[ls]\./.test(t.scientificName)) t.flags.push('qualified_or_aggregate_name');
  if (/\b(?:ssp|subsp|var)\./.test(t.scientificName)) t.flags.push('infraspecific_name');
  if (t.commonNames.length > 1) t.flags.push('multiple_common_names');
  if (t.draftEvcCodes.length) t.flags.push('occurs_in_draft_palette');
  if (t.testOnly) t.flags.push('test_harness_only');
}
const inventory = {
  title: 'Find My Ecological Garden — email species inventory',
  generatedAt: new Date().toISOString(), sourceCommit, sourceMetadata: palette.metadata,
  sources: ['curated-plants.json', 'evc-fetch.js', 'fmeg-gate.js', 'gate-test.html', 'scripts/appsscript/Code.gs', 'AGENTS.md'].map(file => ({ file, url: sourceUrl + file })),
  scope: 'All plant names in supported website email palettes, plus the public test harness. The endpoint accepts client-supplied plants; arbitrary external submissions are not a finite species list and are outside this inventory.',
  matchingRule: 'Scientific name, ignoring case and repeated whitespace only. Common names, raw variants, qualifiers, subspecies and varieties are retained. No botanical synonyms are inferred or merged.',
  draftAnnotation: 'AGENTS.md backlog flags these EVC palettes as draft stubs requiring botanical review. This is a repository annotation, not an independent assessment; they remain included because the app can email them.',
  summary: {
    evcCount: evcs.length,
    productionTaxonCount: taxa.filter(t => !t.testOnly).length,
    productionOccurrenceCount: taxa.reduce((sum, t) => sum + t.productionOccurrenceCount, 0),
    testOnlyTaxonCount: taxa.filter(t => t.testOnly).length,
    testHarnessPlantCount: testPlants.length,
    totalTaxonCount: taxa.length,
    genusOnlyTaxonCount: taxa.filter(t => t.flags.includes('genus_only')).length,
    qualifiedOrAggregateTaxonCount: taxa.filter(t => t.flags.includes('qualified_or_aggregate_name')).length,
    infraspecificTaxonCount: taxa.filter(t => t.flags.includes('infraspecific_name')).length,
    multipleCommonNameTaxonCount: taxa.filter(t => t.flags.includes('multiple_common_names')).length,
    draftEvcCodes: draftCodes, maxPlantsPerEmail: maxPlants,
    largestPaletteCount: Math.max(...evcs.map(x => x.listedPlantCount)),
    truncatedEvcs: evcs.filter(x => x.listedPlantCount > maxPlants).map(x => x.code)
  },
  evcs, taxa
};

const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const labels = { genus_only: 'Genus only', qualified_or_aggregate_name: 'Qualified / aggregate', infraspecific_name: 'Subspecies / variety', multiple_common_names: 'Common-name variants', occurs_in_draft_palette: 'Draft EVC palette', test_harness_only: 'Test harness only' };
const rows = taxa.map(t => `<tr data-test="${t.testOnly}" data-flags="${escape(t.flags.join(' '))}"><td><i>${escape(t.scientificName)}</i><small>${t.flags.map(f => escape(labels[f])).join(' · ')}</small></td><td>${t.commonNames.map(escape).join('<br>')}</td><td>${t.evcCodes.map(escape).join(', ') || 'Test only'}<small>${t.productionOccurrenceCount} palette entries</small></td><td><details><summary>Layers and sources</summary>${t.occurrences.map(o => `<p>${escape(o.source === 'gate-test.html' ? 'Test harness' : 'EVC ' + o.evcCode + ' — ' + o.evcName)}${o.draftReviewFlag ? ' (draft review)' : ''}<br>${escape(o.layer)}<br>${escape(o.raw)}</p>`).join('')}</details></td></tr>`).join('\n');
const html = `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>FMEG email species inventory</title>
<style>
:root{color-scheme:light;font-family:"IBM Plex Sans",Helvetica,Arial,sans-serif;color:#3d4535;background:#fff0dc}*{box-sizing:border-box;border-radius:0}body{margin:0;padding:36px;max-width:1500px}h1{font-family:Georgia,serif;font-size:36px;font-weight:normal;max-width:800px;margin:12px 0}p{line-height:1.55;max-width:980px}.eyebrow,small,label,summary{font-size:12px}small{display:block;line-height:1.6;margin-top:8px}.stats{display:flex;gap:32px;flex-wrap:wrap;border-block:1px solid #3d4535;padding:22px 0;margin:24px 0}.stats strong{display:block;font-size:28px}.filters{display:flex;flex-wrap:wrap;gap:20px;align-items:center;margin:22px 0}input[type=search]{font:inherit;padding:12px;border:1px solid #3d4535;background:transparent;width:min(420px,100%)}table{border-collapse:collapse;width:100%;font-size:14px}th{text-align:left;font-size:12px;text-transform:uppercase;letter-spacing:.08em}th,td{border-bottom:1px solid #c0bdaa;padding:15px 16px 15px 0;vertical-align:top}td:first-child{width:31%}td:nth-child(2){width:24%}details p{font-size:12px}summary{cursor:pointer}a{color:inherit}.note{padding:18px;border-left:3px solid #7c9a52;background:#f7e8cf}footer{margin-top:32px;font-size:12px}tr[hidden]{display:none}@media(max-width:700px){body{padding:20px}h1{font-size:28px}.table-wrap{overflow-x:auto}table{min-width:650px}}
</style>
<body><div class="eyebrow">GARDENER &amp; SON · FIND MY ECOLOGICAL GARDEN</div>
<h1>Every plant name the email palettes can send.</h1>
<p>This inventory preserves the names used by the application. It includes species, subspecies, varieties and broader plant groups; it is not a botanically reconciled species checklist or a stock list.</p>
<div class="stats"><div><strong>${inventory.summary.productionTaxonCount}</strong>distinct production plant names</div><div><strong>${inventory.summary.evcCount}</strong>EVC palettes</div><div><strong>${inventory.summary.productionOccurrenceCount}</strong>palette entries</div><div><strong>${inventory.summary.testOnlyTaxonCount}</strong>additional test-only name</div></div>
<p class="note">Catalogue matching needs to preserve botanical qualifiers and avoid guessing a product for genus-only groups. The repository also marks EVCs ${draftCodes.join(', ')} for botanical review. These remain in the inventory because they can currently be emailed.</p>
<p>The largest palette contains ${inventory.summary.largestPaletteCount} entries, below the ${maxPlants}-plant email limit. No current palette is truncated. The public test page sends ${testPlants.length} sample plants; its entries are labelled below. The endpoint accepts arbitrary client-supplied names, so this list covers the supported website sources.</p>
<div class="filters"><input id="search" type="search" placeholder="Search name, common name, EVC or layer" aria-label="Search species inventory"><label><input id="production" type="checkbox" checked> Production palettes only</label><label><input id="review" type="checkbox"> Genus-only or qualified names</label><span id="count" aria-live="polite"></span></div>
<div class="table-wrap"><table><thead><tr><th>Scientific name</th><th>Common names</th><th>EVC codes</th><th>Provenance</th></tr></thead><tbody>${rows}</tbody></table></div>
<footer><p>Source snapshot: <a href="${sourceUrl}curated-plants.json">curated-plants.json</a>, commit ${sourceCommit.slice(0, 12)}. Dataset version ${escape(palette.metadata.version)}, last updated ${escape(palette.metadata.last_updated)}. <a href="fmeg-email-species.json">Download full JSON</a>.</p><p>Deduplication ignores case and repeated whitespace only. No synonyms or taxonomy changes have been inferred.</p></footer>
<script>
const rows=[...document.querySelectorAll('tbody tr')], search=document.querySelector('#search'), production=document.querySelector('#production'), review=document.querySelector('#review');
function filter(){const q=search.value.trim().toLowerCase();let visible=0;rows.forEach(row=>{row.hidden=(production.checked&&row.dataset.test==='true')||(review.checked&&!/genus_only|qualified_or_aggregate_name/.test(row.dataset.flags))||!row.textContent.toLowerCase().includes(q);if(!row.hidden)visible++;});document.querySelector('#count').textContent=visible+' plant names';}
search.addEventListener('input',filter);production.addEventListener('change',filter);review.addEventListener('change',filter);filter();
</script></body></html>`;

fs.mkdirSync(destination, { recursive: true });
fs.writeFileSync(path.join(destination, 'fmeg-email-species.json'), JSON.stringify(inventory, null, 2) + '\n');
fs.writeFileSync(path.join(destination, 'fmeg-email-species.html'), html);
console.log(JSON.stringify(inventory.summary, null, 2));

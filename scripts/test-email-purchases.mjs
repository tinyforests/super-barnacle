#!/usr/bin/env node
// Runs entirely in a sandbox with mocked Google services. No email is sent.
// Optional: node scripts/test-email-purchases.mjs --preview /absolute/preview.html
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = fs.readFileSync(path.join(root, 'scripts/appsscript/Code.gs'), 'utf8');
const palette = JSON.parse(fs.readFileSync(path.join(root, 'curated-plants.json'), 'utf8'));
const catalogue = 'https://plantsofplace.com/catalogue.html';

function sandbox() {
  const sent = [];
  const rows = [Array(13).fill('header')];
  const sheet = {
    getLastRow: () => rows.length,
    appendRow: row => rows.push([...row]),
    getRange: (start, column, count, width) => ({
      getValues: () => rows.slice(start - 1, start - 1 + count).map(row => row.slice(column - 1, column - 1 + width))
    })
  };
  const spreadsheet = { getSheetByName: () => sheet };
  const context = vm.createContext({
    Date,
    GmailApp: { sendEmail: (...args) => sent.push(args) },
    MailApp: { sendEmail: () => { throw new Error('Unexpected MailApp call'); } },
    SpreadsheetApp: { openById: () => spreadsheet, getActiveSpreadsheet: () => spreadsheet },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: text => ({ text, setMimeType() { return this; } })
    }
  });
  vm.runInContext(source, context, { timeout: 1000 });
  return { context, sent, rows };
}
function flatten(evc) {
  return evc.recommendations.flatMap(section => section.plants.map(raw => {
    const match = raw.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
    return { name: match ? match[1].trim() : raw, common: match ? match[2].trim() : '', layer: section.layer };
  }));
}
function purchaseUrls(html) {
  return [...html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>Buy plant &rarr;<\/a>/g)].map(match => match[1].replace(/&amp;/g, '&'));
}
function checkDestination(raw, name) {
  const url = new URL(raw);
  assert.equal(url.origin + url.pathname, catalogue);
  assert.equal(url.searchParams.get('plant'), name);
  assert.deepEqual([...url.searchParams.keys()], ['plant']);
  assert.equal(url.hash, '');
  assert.equal(url.username, '');
  assert.equal(url.password, '');
}
const exampleRow = {
  email: 'preview@example.invalid', address: 'Preview garden', lat: -37.8, lng: 145.1,
  evcCode: '55', evcName: 'Plains Grassy Woodland'
};

test('catalogue links preserve precise names and ignore submitted URLs', () => {
  const { context } = sandbox();
  for (const name of ['Dianella revoluta s.s.', 'Rhagodia candolleana ssp. candolleana', 'Wahlenbergia spp.', 'Plant "name" & cultivar/variant #1', 'Not in the catalogue']) {
    checkDestination(context.plantCatalogueUrl({ name, url: 'https://attacker.invalid/', purchaseUrl: 'javascript:alert(1)' }), name);
  }
  for (const plant of [undefined, null, {}, { name: '' }, { name: '   ' }]) assert.equal(context.plantCatalogueUrl(plant), '');
});

test('every supported palette emits matching HTML and plain-text purchase links', () => {
  const { context, sent } = sandbox();
  let occurrences = 0;
  const distinct = new Set();
  for (const [code, evc] of Object.entries(palette.evcs)) {
    const plants = context.sanitisePlants(flatten(evc));
    const row = { ...exampleRow, evcCode: code, evcName: evc.name };
    context.sendPlantList(row, plants);
    const [recipient, subject, body, options] = sent.at(-1);
    assert.equal(recipient, exampleRow.email);
    assert.ok(subject.includes(evc.name));
    const htmlUrls = purchaseUrls(options.htmlBody);
    const textUrls = [...body.matchAll(/Buy at Plants of Place: (\S+)/g)].map(match => match[1]);
    assert.equal(htmlUrls.length, plants.length, 'HTML buttons for EVC ' + code);
    assert.equal(textUrls.length, plants.length, 'Plain-text links for EVC ' + code);
    assert.deepEqual([...htmlUrls].sort(), [...textUrls].sort());
    const resultUrl = context.SITE + '/?evc=' + code + '&name=' + encodeURIComponent(evc.name);
    assert.ok(options.htmlBody.includes(resultUrl) || options.htmlBody.includes(resultUrl.replace(/&/g, '&amp;')), 'EVC context is retained');
    for (const plant of plants) {
      const url = context.plantCatalogueUrl(plant);
      checkDestination(url, plant.name);
      assert.ok(htmlUrls.includes(url));
      assert.ok(textUrls.includes(url));
      assert.ok(!url.includes(exampleRow.email));
      assert.ok(!url.includes(encodeURIComponent(exampleRow.address)));
      distinct.add(plant.name);
      occurrences++;
    }
  }
  assert.equal(occurrences, 999);
  assert.equal(distinct.size, 340);
});

test('plant text and accessible button labels are escaped in HTML', () => {
  const { context } = sandbox();
  const plant = { name: 'Test "><img src=x onerror=alert(1)> & species', common: '<b>Common & "name"</b>', layer: '<script>layer</script>' };
  const html = context.buildHtmlEmail(exampleRow, exampleRow.evcName, [plant], {});
  assert.ok(!html.includes('<img src=x'));
  assert.ok(!html.includes('<b>Common'));
  assert.ok(!html.includes('<script>layer'));
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt; &amp; species'));
  assert.ok(html.includes('&lt;b&gt;Common &amp; &quot;name&quot;&lt;/b&gt;'));
  const urls = purchaseUrls(html);
  assert.equal(urls.length, 1);
  checkDestination(urls[0], plant.name);
  assert.ok(html.includes('aria-label="Buy Test &quot;&gt;&lt;img'));
});

test('registration offer is visible before the palette in HTML and plain text', () => {
  const { context, sent } = sandbox();
  context.sendPlantList(exampleRow, context.sanitisePlants(flatten(palette.evcs['55'])));
  const [, , body, options] = sent[0];
  const offerUrl = 'https://ecologicalregistry.org/gardens-that-give-back/?src=findmyevc';
  assert.ok(options.htmlBody.includes('href="' + offerUrl + '"'));
  assert.ok(body.includes(offerUrl));
  assert.ok(options.htmlBody.includes('>Find My EVC offer</div>'));
  assert.ok(options.htmlBody.includes('>Register my garden</a>'));
  assert.ok(body.includes('With the Find My EVC offer'));
  assert.ok(options.htmlBody.indexOf('Six free plants for your garden.') < options.htmlBody.indexOf('>Your indigenous plant palette<'));
  assert.ok(body.indexOf('SIX FREE PLANTS FOR YOUR GARDEN') < body.indexOf('YOUR INDIGENOUS PLANT PALETTE'));
  for (const content of [body, options.htmlBody]) {
    assert.ok(content.includes('six free indigenous plants chosen for your garden'));
    assert.ok(content.includes('One bundle per household.'));
    assert.ok(content.includes('140 Auburn Road, Hawthorn.'));
    assert.ok(content.includes('While stocks last.'));
    assert.ok(!content.includes('When your garden is planted'));
  }
  const destination = new URL(offerUrl);
  assert.deepEqual([...destination.searchParams.entries()], [['src', 'findmyevc']]);
});

test('all palettes retain clipping headroom with a maximum-length address', () => {
  const { context } = sandbox();
  let largest = { code: '', bytes: 0 };
  for (const [code, evc] of Object.entries(palette.evcs)) {
    // Quotes exercise the longest HTML escaping expansion in a 200-char address.
    const row = { ...exampleRow, evcCode: code, evcName: evc.name, address: '"'.repeat(200) };
    const html = context.buildHtmlEmail(row, evc.name, context.sanitisePlants(flatten(evc)), context.getAvailablePlantImages());
    const bytes = Buffer.byteLength(html, 'utf8');
    if (bytes > largest.bytes) largest = { code, bytes };
    assert.ok(bytes < 95000, 'EVC ' + code + ' renders ' + bytes + ' bytes; keep below 95,000');
  }
  console.log('Largest email with 200-character escaped address: EVC ' + largest.code + ', ' + largest.bytes + ' bytes');
});

test('doPost sends through the mocked email path and strips client URL fields', () => {
  const { context, sent, rows } = sandbox();
  const payload = {
    email: 'PERSON@example.invalid', address: 'Private garden & road', lat: -37.81234, lng: 145.12345,
    evc_code: '55', evc_name: 'Plains Grassy Woodland', source: 'direct',
    page: 'https://www.findmyecologicalgarden.com/', consent: true,
    consent_text: 'Test consent', consent_timestamp: '2026-12-09T00:00:00Z',
    plants: [{ name: 'Acacia pycnantha', common: 'Golden Wattle', layer: 'Shrub', purchaseUrl: 'https://attacker.invalid/' }]
  };
  const result = JSON.parse(context.doPost({ postData: { contents: JSON.stringify(payload) } }).text);
  assert.deepEqual(result, { ok: true, deduped: false });
  assert.equal(rows.length, 2);
  assert.equal(sent.length, 1);
  assert.equal(sent[0][0], 'person@example.invalid');
  const urls = purchaseUrls(sent[0][3].htmlBody);
  assert.equal(urls.length, 1);
  checkDestination(urls[0], 'Acacia pycnantha');
  assert.ok(!sent[0][3].htmlBody.includes('attacker.invalid'));
  assert.ok(!urls[0].includes('Private'));
  assert.ok(!urls[0].includes('-37.81234'));
  const repeated = JSON.parse(context.doPost({ postData: { contents: JSON.stringify(payload) } }).text);
  assert.deepEqual(repeated, { ok: true, deduped: true });
  assert.equal(rows.length, 2);
  assert.equal(sent.length, 2);
});

test('honeypot and invalid email never send, and plant limit stays enforced', () => {
  const { context, sent } = sandbox();
  context.doPost({ postData: { contents: JSON.stringify({ website: 'bot', email: 'test@example.invalid', plants: ['Acacia pycnantha'] }) } });
  const invalid = JSON.parse(context.doPost({ postData: { contents: JSON.stringify({ email: 'invalid', plants: ['Acacia pycnantha'] }) } }).text);
  assert.equal(invalid.error, 'invalid_email');
  assert.equal(sent.length, 0);
  assert.equal(context.sanitisePlants(Array(130).fill({ name: 'Acacia pycnantha' })).length, 120);
  assert.equal(context.sanitisePlants([{ name: '<>' }, { name: '  ' }]).length, 0);
});

test('health check and public unlock feed retain their existing privacy boundary', () => {
  const { context, rows, sent } = sandbox();
  rows.push(['2026-12-09T00:01:00Z', 'private@example.invalid', 'Private street', -37, 145, '55', 'Plains Grassy Woodland', 'direct', 'private-referrer', 'https://www.findmyecologicalgarden.com/']);
  rows.push(['2026-12-09T00:02:00Z', 'test@example.invalid', 'Test street', -37, 145, '61', 'Test class', 'test', '', 'https://www.findmyecologicalgarden.com/']);
  rows.push(['2026-12-09T00:03:00Z', 'test2@example.invalid', 'Test street', -37, 145, '61', 'Test class', 'direct', '', 'https://www.findmyecologicalgarden.com/gate-test.html']);
  assert.deepEqual(JSON.parse(context.doGet({ parameter: {} }).text), { ok: true, service: 'fmeg-plant-gate' });
  const feed = JSON.parse(context.doGet({ parameter: { feed: 'unlocks' } }).text);
  assert.equal(feed.recent.length, 1);
  assert.deepEqual(Object.keys(feed.recent[0]).sort(), ['evc_code', 'evc_name', 'ts']);
  assert.equal(feed.recent[0].evc_code, '55');
  assert.ok(!JSON.stringify(feed).includes('private'));
  assert.equal(sent.length, 0);
});

const previewIndex = process.argv.indexOf('--preview');
if (previewIndex !== -1) {
  const destination = process.argv[previewIndex + 1];
  assert.ok(destination, 'Supply the preview HTML path');
  const { context, sent } = sandbox();
  context.sendPlantList(exampleRow, context.sanitisePlants(flatten(palette.evcs['55'])));
  let html = sent[0][3].htmlBody;
  const banner = '<div style="padding:12px 20px;background:#3d4535;color:#fff0dc;font:13px Arial,sans-serif;text-align:center;">Preview only · no email has been sent · six free plants offer</div>';
  html = html.replace(/(<body[^>]*>)/, '$1' + banner);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, html);
  console.log('Wrote mocked email preview: ' + destination);
}

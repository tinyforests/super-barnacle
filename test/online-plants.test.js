const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const palette = JSON.parse(read('curated-plants.json'));
const source = read('evc-fetch.js');
const explore = read('explore.html');
const rowBlock = source.slice(source.indexOf('          if (plants.length > 0) {', source.indexOf('renderList: function(container, plants)')), source.indexOf('          // Forest Kit Section'));
assert.ok(rowBlock.includes('FMEGPlants.createRow(p)'), 'Test executes the actual address-results renderer');
const exploreModal = explore.slice(explore.indexOf('    function displayModal(evcInfo, code) {'), explore.indexOf('    // Close modal'));
const dom = new JSDOM('<div id="evc-modal"></div><div id="modal-evc-name"></div><div id="modal-evc-description"></div><input id="gf-evcCode"><div id="modal-plants"></div><div id="email-section"></div>', {
  runScripts: 'outside-only', url: 'https://www.findmyecologicalgarden.com/?address=Private%20street&email=private%40example.invalid'
});
const w = dom.window, d = w.document;
const probes = [];
w.Image = class { set src(url) { this.url = url; probes.push(this); } };
w.fetch = () => { throw new Error('Tests must not make network requests or send email'); };
w.eval(read('plant-results.js'));
w.getEvcName = (_code, evc) => evc.name;
w.eval(exploreModal);
// This is the existing callback body, not a replacement renderer in the test.
w.eval('window.renderAddressPlants = function(container, plants) {' + rowBlock + '}');
const container = d.getElementById('modal-plants');
function flatten(evc) {
  return evc.recommendations.flatMap(section => section.plants.map(raw => ({ ...w.FMEGPlants.parsePlant(raw), layer: section.layer })));
}
function checkRows(plants) {
  const rows = [...container.querySelectorAll('.fmeg-plant-row')];
  assert.equal(rows.length, plants.length);
  rows.forEach((row, index) => {
    assert.equal(row.querySelector('.fmeg-plant-scientific').textContent, plants[index].name);
    const link = row.querySelector('.fmeg-plant-buy'), url = new URL(link.href);
    assert.equal(url.origin + url.pathname, 'https://plantsofplace.com/catalogue.html');
    assert.deepEqual([...url.searchParams.keys()], ['plant']);
    assert.equal(url.searchParams.get('plant'), plants[index].name);
    assert.equal(link.getAttribute('referrerpolicy'), 'no-referrer');
    assert.equal(link.getAttribute('aria-label'), 'Buy ' + plants[index].name + ' at Plants of Place');
    assert.ok(!link.href.includes('Private') && !link.href.includes('private%40'));
  });
}
(async () => {
  let occurrences = 0;
  for (const [code, evc] of Object.entries(palette.evcs)) {
    const plants = flatten(evc);
    container.replaceChildren();
    w.renderAddressPlants(container, plants);
    checkRows(plants); // Buttons and names exist before any image probe completes.
    w.displayModal(evc, code);
    checkRows(plants);
    occurrences += plants.length;
  }
  assert.equal(occurrences, 999);
  // Complete probes out of order: network timing must not reorder the palette.
  container.replaceChildren();
  const plants = [{name:'Dianella revoluta s.s.',common:'Flax Lily',layer:'Ground'},
    {name:'Rhagodia candolleana ssp. candolleana',common:'Coast Saltbush',layer:'Ground'}];
  const start = probes.length;
  w.renderAddressPlants(container, plants);
  probes[start + 1].onload(); probes[start].onerror();
  await Promise.resolve();
  checkRows(plants);
  assert.equal(container.querySelectorAll('.fmeg-plant-image img').length, 1);
  assert.equal(container.querySelectorAll('.plant-thumb').length, 1, 'Existing address-result image hover still has its thumbnail');
  const hostile = {name:'Test "><img src=x onerror=alert(1)> & taxon',common:'<b>Common</b>',url:'https://attacker.invalid/'};
  const safe = w.FMEGPlants.createRow(hostile);
  assert.equal(safe.querySelector('img'), null);
  assert.equal(safe.querySelector('b'), null);
  assert.equal(new URL(safe.querySelector('a').href).searchParams.get('plant'), hostile.name);
  assert.equal(w.FMEGPlants.purchaseUrl({ name: '' }), '');
  // Existing unlock boundary remains: no purchase rows before unlocking.
  w.eval(read('fmeg-gate.js'));
  container.replaceChildren();
  const opts = { container, evcCode:'55',evcName:'Preview',plants,renderList:w.renderAddressPlants };
  w.FMEGGate.mount(opts);
  assert.ok(container.querySelector('.fmeg-gate'));
  assert.equal(container.querySelector('.fmeg-plant-buy'), null);
  w.sessionStorage.setItem('fmeg-unlocked-55', '1');
  container.replaceChildren();
  w.FMEGGate.mount(opts);checkRows(plants);
  for (const page of ['index.html','explore.html']) {
    const html = read(page);
    assert.match(html, /plant-results\.js\?v=/);
    assert.match(html, /assets\/plant-results\.css\?v=/);
  }
  console.log('PASS online plants: both actual renderers, 999 palette occurrences, precise/private links, image timing and unchanged gate.');
  w.close();
})().catch(error => { console.error(error); w.close(); process.exitCode = 1; });

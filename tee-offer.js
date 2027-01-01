// "Wear a little of where you live": the tee offer inside address results and Explore.
// Same product, colours, sizes, Stripe link and order reference as gardenerandson.com/tee/.
// The shirt itself is tee/shirt.js + shirt.css, copied unchanged from tinyforests/gardenerandson:
// when colours change there, copy the files here again. Works for any EVC name; no per-EVC images.
(function () {
  'use strict';
  const STRIPE_TEE = 'https://buy.stripe.com/dRm28rfKV84Da3b9JZ5Vu05'; // My Ecological Garden Tee (AS Colour Staple)
  const SIZES = ['XS', 'S', 'M', 'L', 'XL', '2XL'];

  function reference(name, code, size, colour) {
    const slug = name.replace(/[^\w\s-]/g, '').replace(/\s+/g, '-').toLowerCase();
    const date = new Date().toISOString().split('T')[0];
    return `TEE_${slug}_SIZE-${size}_COLOUR-${colour}_EVC-${code}_DATE-${date}`;
  }

  function mount(container, name, code) {
    if (!name) return;
    const state = { colour: TEE_COLOURS[0].id, size: null };
    const el = document.createElement('section');
    el.className = 'offer tee-offer';
    el.innerHTML = `
      <h2>Wear a little of where you live.</h2>
      <p>Your garden's name on the front, and a small ECOLOGICALREGISTRY.ORG across the back.</p>
      <div class="stage"></div>
      <div class="opt-label"><span>Colour</span><span class="colour-name" aria-live="polite"></span></div>
      <div class="swatches" role="group" aria-label="Shirt colour"></div>
      <div class="opt-label"><span>Size</span><span>Relaxed fit</span></div>
      <div class="sizes" role="group" aria-label="Size"></div>
      <p class="hint">Chest width, laid flat: XS 43 cm, S 47, M 52, L 56.5, XL 61, 2XL 64.</p>
      <ul class="tee-rows">
        <li><span>Price</span><span>$55 + $13.90 post, Australia</span></li>
        <li><span>Cloth</span><span>AS Colour Staple, 180 gsm cotton</span></li>
        <li><span>Made</span><span>Printed to order in Melbourne</span></li>
        <li><span>Posted</span><span class="posted">About 7–12 business days</span></li>
      </ul>
      <button class="btn primary buy" type="button"></button>`;
    container.appendChild(el);
    const $ = s => el.querySelector(s);
    const wear = hangTee($('.stage'));

    function dress() {
      const colour = teeColour(state.colour);
      wear({ name, colour: state.colour });
      $('.colour-name').textContent = colour.label;
      el.querySelectorAll('.sw').forEach(b => b.setAttribute('aria-pressed', b.dataset.c === state.colour));
      el.querySelectorAll('.sz').forEach(b => b.setAttribute('aria-pressed', b.textContent === state.size));
      $('.buy').textContent = state.size ? `Buy — ${state.size}, ${colour.label} →` : 'Choose a size';
    }
    TEE_COLOURS.forEach(c => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'sw'; b.dataset.c = c.id; b.title = c.label;
      b.setAttribute('aria-label', c.label); b.style.background = c.hex; b.style.color = c.ink;
      b.addEventListener('click', () => { state.colour = c.id; dress(); });
      $('.swatches').appendChild(b);
    });
    SIZES.forEach(size => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'sz'; b.textContent = size;
      b.addEventListener('click', () => { state.size = size; dress(); });
      $('.sizes').appendChild(b);
    });
    $('.buy').addEventListener('click', () => {
      if (!state.size) { $('.sz').focus(); return; }
      const url = new URL(STRIPE_TEE);
      url.searchParams.set('client_reference_id', reference(name, code, state.size, state.colour));
      window.open(url.toString(), '_blank');
    });
    // Das T-Shirt Automat is closed until 7 January 2027. After that this goes back to normal by itself.
    if (new Date() < new Date('2027-01-07T00:00:00+11:00')) $('.posted').textContent = 'Printing from 7 January, then 7–12 business days';
    dress();
  }

  window.FMEGTee = { mount, reference };
}());

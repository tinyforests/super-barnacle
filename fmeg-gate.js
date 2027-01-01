/**
 * FMEG Plant List — Email Gate (drop-in module)
 * Gardener & Son · Find My Ecological Garden
 *
 * WHAT IT DOES
 * - Reads the findmyevc handoff from URL params:
 *     ?address=&lat=&lng=&evc=&evc_name=&source=fmevc
 * - Renders a gate panel in place of the plant list.
 * - On submit: posts full payload (email + address + lat/lng + EVC + plants)
 *   to the Apps Script endpoint, unlocks the list in-page immediately,
 *   and the backend emails the list.
 * - Remembers the unlock per-EVC in sessionStorage so users aren't
 *   re-gated while browsing.
 *
 * INTEGRATION (vanilla FMEG stack)
 * 1. <script src="fmeg-gate.js"></script> before your evc-fetch script.
 * 2. Where you currently reveal plants, call instead:
 *
 *      FMEGGate.mount({
 *        container: document.getElementById('modal-plants'),
 *        evcCode:  evc.code,        // e.g. "EVC 61"
 *        evcName:  evc.name,        // e.g. "Box Ironbark Forest"
 *        plants:   plantArray,      // [{layer, name, common}, ...]
 *        renderList: yourExistingRenderFn   // (container, plants) => void
 *      });
 *
 *    FMEGGate decides whether to show the gate or go straight to
 *    renderList (already unlocked this session).
 * 3. Set ENDPOINT below to your deployed Apps Script /exec URL.
 */

(function () {
  'use strict';

  var ENDPOINT = 'https://script.google.com/macros/s/AKfycbxuOBcTHXM8yjnmLVRGcHCPAzFdbnmTcR34v-J3LLLk3Z4LIuL_xWtUD4i2HIhxqq0h/exec';

  // Exact consent wording shown to the user. Recorded verbatim with each
  // signup (consent_text + consent_timestamp) as proof of express consent
  // under the Spam Act 2003 (Cth). Change here = single source of truth.
  var CONSENT_TEXT = 'Yes, email me my plant list and occasional field notes from Gardener & Son. I can unsubscribe any time.';

  /* ---------- handoff params from findmyevc ---------- */

  var params = new URLSearchParams(window.location.search);
  var handoff = {
    address: params.get('address') || '',
    lat: params.get('lat') || '',
    lng: params.get('lng') || '',
    evcCode: params.get('evc') || '',
    evcName: params.get('evc_name') || '',
    source: params.get('source') || 'direct'
  };

  // Handover from a page that has already captured the email (the /tee page, on fmeg or
  // gardenerandson.com): open the list straight away instead of asking again.
  if (params.get('unlocked') === '1' && handoff.evcCode) {
    try { sessionStorage.setItem('fmeg-unlocked-' + handoff.evcCode, '1'); } catch (e) {}
  }

  /* ---------- styles (G&S system, injected once) ---------- */

  var CSS = [
    '.fmeg-gate{margin-top:32px;border:1px solid #3d4535;background:#3d4535;color:#fff0dc;',
    'padding:24px;font:300 15px/1.6 "IBM Plex Sans",Arial,sans-serif;transition:opacity .3s ease;}',
    '.fmeg-gate *{box-sizing:border-box;border-radius:0;}',
    '.fmeg-gate .eyebrow{display:block;font:10px/1.5 "IBM Plex Mono",monospace;',
    'letter-spacing:.12em;text-transform:uppercase;}',
    '.fmeg-gate h3{font-family:"Literata",Georgia,serif;font-weight:400;',
    'font-size:clamp(26px,4vw,38px);line-height:1.12;letter-spacing:-.02em;margin:20px 0 14px;}',
    '.fmeg-gate p{margin:0 0 20px;max-width:600px;}',
    '.fmeg-gate hr{border:0;border-top:1px solid #fff0dc40;margin:0 0 20px;}',
    '.fmeg-gate label{display:block;font:10px "IBM Plex Mono",monospace;',
    'letter-spacing:.1em;text-transform:uppercase;margin-bottom:8px;}',
    '.fmeg-gate input[type=email]{width:100%;height:54px;padding:0 16px;font:300 16px "IBM Plex Sans",Arial,sans-serif;',
    'border:1px solid #fff0dc;background:transparent;color:#fff0dc;margin-bottom:14px;}',
    '.fmeg-gate input[type=email]::placeholder{color:#fff0dc;opacity:.62;}',
    '.fmeg-gate input[type=email]:focus{outline:2px solid #7C9A52;outline-offset:-2px;}',
    '.fmeg-gate .hp{position:absolute;left:-9999px;opacity:0;height:0;width:0;}',
    '.fmeg-gate button{width:100%;min-height:54px;padding:14px 20px;cursor:pointer;border:0;',
    'background:#fff0dc;color:#3d4535;font:500 12px "IBM Plex Mono",monospace;',
    'letter-spacing:.08em;text-transform:uppercase;transition:background .2s,color .2s;}',
    '.fmeg-gate button:hover{background:#7C9A52;color:#1e2419;}',
    '.fmeg-gate button:disabled{opacity:.6;cursor:wait;}',
    '.fmeg-gate .consent{display:flex;gap:12px;align-items:flex-start;margin:0 0 18px;cursor:pointer;',
    'font:300 14px/1.5 "IBM Plex Sans",Arial,sans-serif;text-transform:none;letter-spacing:0;}',
    '.fmeg-gate .consent input{flex:0 0 auto;width:20px;height:20px;margin:1px 0 0;accent-color:#7C9A52;cursor:pointer;}',
    '.fmeg-gate .fine{font-size:12px;margin:14px 0 0;}',
    '.fmeg-gate .err{display:none;font-size:14px;border-left:2px solid #fff0dc;padding-left:10px;margin:0 0 14px;}',
    '.fmeg-gate .err.on{display:block;}'
  ].join('');

  function injectStyles() {
    if (document.getElementById('fmeg-gate-css')) return;
    var s = document.createElement('style');
    s.id = 'fmeg-gate-css';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  /* ---------- session unlock memory ---------- */

  function unlockKey(evcCode) { return 'fmeg-unlocked-' + (evcCode || 'unknown'); }
  function isUnlocked(evcCode) {
    try { return sessionStorage.getItem(unlockKey(evcCode)) === '1'; }
    catch (e) { return false; }
  }
  function setUnlocked(evcCode) {
    try { sessionStorage.setItem(unlockKey(evcCode), '1'); } catch (e) {}
  }

  /* ---------- gate UI ---------- */

  function mount(opts) {
    injectStyles();
    var box = opts.container;
    if (!box) return;

    var evcCode = opts.evcCode || handoff.evcCode;
    var evcName = opts.evcName || handoff.evcName;

    if (isUnlocked(evcCode)) {
      opts.renderList(box, opts.plants);
      return;
    }

    box.innerHTML =
      '<div class="fmeg-gate">' +
      '<span class="eyebrow">Your full indigenous plant palette</span>' +
      '<h3>' + esc(evcName || 'Your ecological garden') + ' — the complete list</h3>' +
      '<p>Every canopy, mid-storey and ground-layer species that belongs to your ground. ' +
      'Enter your email and we’ll unlock the full palette here and send a copy to your inbox.</p>' +
      '<hr>' +
      '<label for="fmeg-email">Email address</label>' +
      '<form id="fmeg-gate-form" novalidate>' +
      '<input type="email" id="fmeg-email" name="email" placeholder="you@example.com" ' +
      'autocomplete="email" required>' +
      '<input type="text" class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">' +
      '<div class="err" id="fmeg-err">Enter a valid email address.</div>' +
      '<label class="consent" for="fmeg-consent">' +
      '<input type="checkbox" id="fmeg-consent" name="consent" required>' +
      '<span>' + esc(CONSENT_TEXT) + '</span>' +
      '</label>' +
      '<button type="submit" id="fmeg-btn">Unlock my plant list →</button>' +
      '</form>' +
      '<p class="fine">We’ll email your list and occasional field notes from the studio. ' +
      'No selling, no sharing. Unsubscribe any time.</p>' +
      '</div>';

    var form = box.querySelector('#fmeg-gate-form');
    var input = box.querySelector('#fmeg-email');
    var btn = box.querySelector('#fmeg-btn');
    var err = box.querySelector('#fmeg-err');
    var consent = box.querySelector('#fmeg-consent');

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      err.classList.remove('on');
      var email = (input.value || '').trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        err.textContent = 'Enter a valid email address.';
        err.classList.add('on');
        input.focus();
        return;
      }
      if (!consent.checked) {
        err.textContent = 'Please tick the box so we can send your list.';
        err.classList.add('on');
        consent.focus();
        return;
      }

      btn.disabled = true;
      btn.textContent = 'Unlocking…';

      var payload = {
        email: email,
        website: form.querySelector('.hp').value || '',
        address: handoff.address,
        lat: handoff.lat,
        lng: handoff.lng,
        evc_code: evcCode,
        evc_name: evcName,
        consent: true,
        consent_text: CONSENT_TEXT,
        consent_timestamp: new Date().toISOString(),
        source: handoff.source,
        referrer: document.referrer || '',
        page: window.location.href,
        plants: (opts.plants || []).map(function (p) {
          return { layer: p.layer || '', name: p.name || String(p), common: p.common || '' };
        })
      };

      // Optimistic unlock — list reveals immediately; capture posts in background.
      fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      }).catch(function () {});

      setUnlocked(evcCode);
      window.dispatchEvent(new CustomEvent('fmeg:unlocked', { detail: { evcCode: evcCode, email: email } }));

      var gateEl = box.querySelector('.fmeg-gate');
      gateEl.style.opacity = '0';
      setTimeout(function () {
        box.innerHTML = '';
        opts.renderList(box, opts.plants);
      }, 300);
    });
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  window.FMEGGate = { mount: mount, handoff: handoff };
})();

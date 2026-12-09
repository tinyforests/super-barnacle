// Shared plant rows for address results and Explore. No submission or customer data.
(function () {
  'use strict';
  var CATALOGUE = 'https://plantsofplace.com/catalogue.html';

  function parsePlant(plant) {
    if (plant && typeof plant === 'object') {
      return { name: String(plant.name || '').trim(), common: String(plant.common || '').trim() };
    }
    var text = String(plant || '').trim();
    var match = text.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
    return { name: match ? match[1].trim() : text, common: match ? match[2].trim() : '' };
  }

  function purchaseUrl(plant) {
    var name = parsePlant(plant).name;
    return name ? CATALOGUE + '?plant=' + encodeURIComponent(name) : '';
  }

  function createRow(plant) {
    var p = parsePlant(plant);
    var row = document.createElement('li');
    row.className = 'fmeg-plant-row';
    var image = document.createElement('span');
    image.className = 'fmeg-plant-image';
    var label = document.createElement('span');
    label.className = 'fmeg-plant-name';
    var scientific = document.createElement('span');
    scientific.className = 'fmeg-plant-scientific';
    scientific.textContent = p.name;
    label.appendChild(scientific);
    if (p.common) {
      var common = document.createElement('span');
      common.className = 'fmeg-plant-common';
      common.textContent = p.common;
      label.appendChild(common);
    }
    row.append(image, label);
    if (p.name) {
      var buy = document.createElement('a');
      buy.className = 'fmeg-plant-buy';
      buy.href = purchaseUrl(p);
      buy.setAttribute('aria-label', 'Buy ' + p.name + ' at Plants of Place');
      buy.setAttribute('referrerpolicy', 'no-referrer');
      buy.textContent = 'Buy plant →';
      row.appendChild(buy);
    }
    return row;
  }

  function checkImage(plant) {
    var p = parsePlant(plant);
    var slug = (p.common || p.name).toLowerCase().replace(/\s+/g, '-').replace(/'/g, '');
    var url = 'images/plants/' + encodeURIComponent(slug) + '.jpg';
    return new Promise(function (resolve) {
      var image = new Image();
      image.onload = function () { resolve({ exists: true, url: url }); };
      image.onerror = function () { resolve({ exists: false, url: null }); };
      image.src = url;
    });
  }

  async function loadThumbnail(row, plant) {
    var result = await checkImage(plant);
    if (!result.exists) return;
    var p = parsePlant(plant);
    var image = document.createElement('img');
    image.src = result.url;
    image.alt = p.common || p.name;
    image.loading = 'lazy';
    row.querySelector('.fmeg-plant-image').replaceChildren(image);
  }

  window.FMEGPlants = { parsePlant: parsePlant, purchaseUrl: purchaseUrl,
    createRow: createRow, checkImage: checkImage, loadThumbnail: loadThumbnail };
}());

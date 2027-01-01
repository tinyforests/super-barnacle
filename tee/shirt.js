// The tee, shared by /tee/ and /tee/thanks/.
// Colours are AS Colour Staple shades as Das T-Shirt Automat names them, so an order can be placed by name.
// Two inks only, to match the print files: cream on dark shirts, Gardener Green on pale ones.
// To add a colour, add a line here. The id goes into the Stripe reference as COLOUR-{id}.
const TEE_COLOURS = (() => {
  const CREAM = "#fff1df", GREEN = "#3d4535";
  return [
    { id: "forest-green",   label: "Forest Green",   hex: "#355138", ink: CREAM },
    { id: "sage",           label: "Sage",           hex: "#758d7d", ink: CREAM },
    { id: "pale-blue",      label: "Pale Blue",      hex: "#b1c3c7", ink: GREEN },
    { id: "powder",         label: "Powder",         hex: "#e0e3eb", ink: GREEN },
    { id: "natural",        label: "Natural",        hex: "#fbf7ee", ink: GREEN },
    { id: "lemonade",       label: "Lemonade",       hex: "#f3e48d", ink: GREEN },
    { id: "pale-pink",      label: "Pale Pink",      hex: "#f5d5c7", ink: GREEN },
    { id: "sand",           label: "Sand",           hex: "#b1a187", ink: GREEN },
    { id: "copper",         label: "Copper",         hex: "#88472d", ink: CREAM },
    { id: "dark-chocolate", label: "Dark Chocolate", hex: "#3d2d26", ink: CREAM }
  ];
})();
const teeColour = id => TEE_COLOURS.find(c => c.id === id) || TEE_COLOURS[0];

// Puts a shirt in a .stage element and returns wear({ name, colour }) to change it.
function hangTee(stage) {
  stage.innerHTML = `<div class="shirt" role="img"><div class="shirt-cloth"></div>
    <div class="shirt-print" aria-hidden="true"><div class="shirt-tag">my ecological garden is:</div><div class="shirt-name"></div></div>
    <img class="shirt-folds" src="/tee/shirt-shade.webp" alt="" width="1080" height="1000"></div>`;
  const shirt = stage.firstElementChild, tag = shirt.querySelector(".shirt-tag"), nameEl = shirt.querySelector(".shirt-name");
  // Calibrated to the print files: name ~20.5% of print width per em, tagline 4.4%.
  function fit() {
    const W = shirt.clientWidth * 0.46;
    if (!W) return;
    let size = W * 0.205;
    nameEl.style.fontSize = size + "px";
    const widest = Math.max(1, ...[...nameEl.children].map(c => c.scrollWidth));
    if (widest > W) nameEl.style.fontSize = (size * W / widest) + "px";
    tag.style.fontSize = (W * 0.044) + "px";
    tag.style.marginBottom = (W * 0.02) + "px";
  }
  new ResizeObserver(fit).observe(shirt);
  if (document.fonts) document.fonts.ready.then(fit);
  return ({ name, colour }) => {
    const c = teeColour(colour);
    shirt.style.setProperty("--shirt", c.hex);
    shirt.style.setProperty("--shirt-ink", c.ink);
    shirt.setAttribute("aria-label", `${c.label} tee printed: my ecological garden is ${name}`);
    // One word per line, ending with a full stop.
    nameEl.replaceChildren(...(name + ".").split(/\s+/).map(w => { const d = document.createElement("div"); d.textContent = w; return d; }));
    fit();
  };
}

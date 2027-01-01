// evc-fetch.js - Complete working version with URL parameter handling and matched polygon detection

let map, marker, modalMap;

document.addEventListener("DOMContentLoaded", () => {
  // Check for URL parameters from shared links FIRST
  handleURLParameters();
  
  // Legacy map (hidden via CSS)
  map = L.map("map").setView([-37.8136, 144.9631], 8);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "© OpenStreetMap contributors"
  }).addTo(map);

  // Address lookup
  document.getElementById("address-form").addEventListener("submit", e => {
    e.preventDefault();
    const addr = document.getElementById("address-input").value.trim();
    if (!addr) return alert("Please enter an address.");
    
    hideAutocomplete();
    
    const searchBtn = document.getElementById("search-button");
    searchBtn.disabled = true;
    searchBtn.textContent = "Finding your garden...";
    
    geocodeAddress(addr);
  });

  setupAddressAutocomplete();

  document.getElementById("modal-close").addEventListener("click", () => {
    document.getElementById("evc-modal").style.display = "none";
  });

  document.getElementById("gf-form").addEventListener("submit", e => {
    const btn = e.target.querySelector("button");
    setTimeout(() => {
      btn.textContent = "Thanks! Check your email soon.";
      btn.disabled = true;
    }, 500);
  });

  // Geolocation button
  const locationBtn = document.getElementById("location-button");
  if (locationBtn) {
    locationBtn.addEventListener("click", () => {
      if (!navigator.geolocation) {
        alert("Geolocation is not supported by your browser.");
        return;
      }

      if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
        alert("Geolocation requires a secure connection (HTTPS). Please use the address search instead.");
        return;
      }

      locationBtn.textContent = "Finding your garden...";
      locationBtn.disabled = true;

      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
      const options = {
        enableHighAccuracy: !isIOS,
        timeout: isIOS ? 30000 : 20000,
        maximumAge: isIOS ? 60000 : 0
      };

      navigator.geolocation.getCurrentPosition(
        (position) => {
          const lat = position.coords.latitude;
          const lon = position.coords.longitude;
          
          map.setView([lat, lon], 12);
          marker && map.removeLayer(marker);
          marker = L.marker([lat, lon]).addTo(map);
          
          fetchEVCData(lat, lon);
        },
        (error) => {
          console.error("Geolocation error:", error);
          let errorMsg = "Unable to get your location. ";
          
          switch(error.code) {
            case error.PERMISSION_DENIED:
              if (isIOS) {
                errorMsg += "On iPhone: Go to Settings → Safari → Location → Allow. Then refresh and try again.";
              } else {
                errorMsg += "Please allow location access in your browser settings and try again.";
              }
              break;
            case error.POSITION_UNAVAILABLE:
              if (isIOS) {
                errorMsg += "Make sure Location Services are enabled in Settings → Privacy & Security → Location Services.";
              } else {
                errorMsg += "Location information is unavailable. Please check your device's location settings.";
              }
              break;
            case error.TIMEOUT:
              errorMsg += "Location request timed out. Please try again or use the address search.";
              break;
            default:
              errorMsg += "An unknown error occurred.";
          }
          
          alert(errorMsg + " You can also enter your address instead.");
          locationBtn.textContent = "Use my location";
          locationBtn.disabled = false;
        },
        options
      );
    });
  }
});

// Handle URL parameters from shared links — single source of truth
function handleURLParameters() {
  const urlParams = new URLSearchParams(window.location.search);
  const evcCode = urlParams.get('evc');
  const evcName = urlParams.get('name');
  const address = urlParams.get('address');
  const lat = urlParams.get('lat');
  const lng = urlParams.get('lng');
  const source = urlParams.get('source');

  if (evcCode && evcName) {
    console.log('🔗 Loading EVC from shared link:', evcCode, evcName);
    const decodedName = decodeURIComponent(evcName);
    const parsedLat = lat ? parseFloat(lat) : null;
    const parsedLng = lng ? parseFloat(lng) : null;
    const decodedAddress = address ? decodeURIComponent(address) : null;
    displayModal(decodedName, null, null, evcCode, parsedLat, parsedLng, false, decodedAddress, source);
    // Clean URL without reloading
    window.history.replaceState({}, document.title, window.location.pathname);
  }
}

function geocodeAddress(address) {
  window.searchedAddress = address;
  
  const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(address)}&addressdetails=1`;
  fetch(url, { headers: { 'User-Agent': 'FindMyEcologicalGarden/1.0 (www.findmyecologicalgarden.com)' } })
    .then(r => {
      if (!r.ok) throw new Error(`Geocode failed (${r.status})`);
      return r.json();
    })
    .then(results => {
      if (!results.length) throw new Error("Address not found.");
      
      const result = results[0];
      const isVictoria = result.address?.state === 'Victoria' || 
                        result.address?.state === 'VIC' ||
                        result.display_name.includes('Victoria') ||
                        result.display_name.includes('VIC');
      
      if (!isVictoria) {
        throw new Error("We currently only serve Victoria. Please enter a Victorian address.");
      }
      
      const [lat, lon] = [+result.lat, +result.lon];
      map.setView([lat, lon], 12);
      marker && map.removeLayer(marker);
      marker = L.marker([lat, lon]).addTo(map);
      fetchEVCData(lat, lon);
    })
    .catch(err => {
      alert(err.message);
      const searchBtn = document.getElementById("search-button");
      searchBtn.disabled = false;
      searchBtn.textContent = "Find my garden →";
    });
}

let autocompleteTimeout;
let autocompleteResults = [];

function setupAddressAutocomplete() {
  const input = document.getElementById("address-input");
  const form = document.getElementById("address-form");
  
  const dropdown = document.createElement("div");
  dropdown.id = "address-autocomplete";
  input.parentNode.appendChild(dropdown); // .field is the positioned parent, see gs.css
  
  input.addEventListener("input", (e) => {
    const query = e.target.value.trim();
    
    if (query.length < 3) {
      hideAutocomplete();
      return;
    }
    
    clearTimeout(autocompleteTimeout);
    autocompleteTimeout = setTimeout(() => {
      fetchAddressSuggestions(query);
    }, 300);
  });
  
  document.addEventListener("click", (e) => {
    if (e.target !== input && e.target.closest("#address-autocomplete") === null) {
      hideAutocomplete();
    }
  });
}

function fetchAddressSuggestions(query) {
  const url = `https://nominatim.openstreetmap.org/search?` +
    `format=json` +
    `&q=${encodeURIComponent(query + ', Victoria, Australia')}` +
    `&countrycodes=au` +
    `&limit=10` +
    `&addressdetails=1`;
  
  fetch(url, { headers: { 'User-Agent': 'FindMyEcologicalGarden/1.0 (www.findmyecologicalgarden.com)' } })
    .then(r => r.json())
    .then(results => {
      const victoriaResults = results.filter(result => {
        const address = result.address || {};
        const isVictoria = address.state === 'Victoria' || 
               address.state === 'VIC' ||
               result.display_name.includes('Victoria') ||
               result.display_name.includes('VIC');
        
        const isResidential = (
          address.house_number &&
          !address.amenity &&
          !address.shop &&
          !address.office &&
          !address.tourism &&
          !result.name
        );
        
        return isVictoria && isResidential;
      })
      .slice(0, 5);
      
      autocompleteResults = victoriaResults;
      displayAutocompleteSuggestions(victoriaResults);
    })
    .catch(err => {
      console.error("Autocomplete error:", err);
    });
}

function displayAutocompleteSuggestions(results) {
  const dropdown = document.getElementById("address-autocomplete");
  
  if (!results || results.length === 0) {
    dropdown.style.display = "none";
    return;
  }
  
  dropdown.innerHTML = "";
  
  results.forEach((result, index) => {
    const item = document.createElement("div");
    item.className = "autocomplete-item";
    
    const displayName = result.display_name;
    item.textContent = displayName;
    
    item.addEventListener("click", () => {
      selectAddress(result);
    });
    
    dropdown.appendChild(item);
  });
  
  dropdown.style.display = "block";
  // Open upwards when there isn't room below the field (it sits low in the hero).
  const field = dropdown.parentNode.getBoundingClientRect();
  dropdown.classList.toggle("up", window.innerHeight - field.bottom < dropdown.offsetHeight && field.top - 58 > window.innerHeight - field.bottom);
}

function selectAddress(result) {
  const input = document.getElementById("address-input");
  input.value = result.display_name;
  hideAutocomplete();
  
  const isVictoria = result.address?.state === 'Victoria' || 
                    result.address?.state === 'VIC' ||
                    result.display_name.includes('Victoria') ||
                    result.display_name.includes('VIC');
  
  if (!isVictoria) {
    alert("We currently only serve Victoria. Please enter a Victorian address.");
    return;
  }
  
  const lat = parseFloat(result.lat);
  const lon = parseFloat(result.lon);
  
  window.searchedAddress = result.display_name;
  
  map.setView([lat, lon], 12);
  marker && map.removeLayer(marker);
  marker = L.marker([lat, lon]).addTo(map);
  
  const searchBtn = document.getElementById("search-button");
  searchBtn.disabled = true;
  searchBtn.textContent = "Finding your garden...";
  
  fetchEVCData(lat, lon);
}

function hideAutocomplete() {
  const dropdown = document.getElementById("address-autocomplete");
  if (dropdown) {
    dropdown.style.display = "none";
    dropdown.innerHTML = "";
  }
}

function fetchEVCData(lat, lon) {
  const buffer = 0.05;  // 5.5km radius - compromise to avoid CORS errors while catching urban areas
  const bbox = `${lat - buffer},${lon - buffer},${lat + buffer},${lon + buffer}`;
  
  const url = "https://opendata.maps.vic.gov.au/geoserver/wfs" +
             "?service=WFS&version=1.1.0&request=GetFeature" +
             "&typeName=open-data-platform:nv1750_evcbcs" +
             `&bbox=${bbox}` +
             "&srsName=EPSG:4326" +
             "&outputFormat=application/json";

  console.log('Fetching EVC data (lat,lon order, buffer=0.05) - DIRECT ACCESS');
  
  fetch(url)
    .then(r => {
      if (!r.ok) throw new Error(`HTTP error! status: ${r.status}`);
      return r.text();
    })
    .then(txt => {
      if (txt.trim().startsWith("<"))
        throw new Error("EVC service error. Try again later.");
      return JSON.parse(txt);
    })
    .then(data => {
      console.log('WFS response (lat,lon):', data.features ? data.features.length + ' features' : 'no features');
      
      if (!data.features || data.features.length === 0) {
        console.log('No features with lat,lon, trying lon,lat...');
        return fetchEVCDataLonLat(lat, lon);
      }
      
      processEVCResults(data, lat, lon);
    })
    .catch(err => {
      console.error('EVC fetch error:', err);
      alert(err.message);
      const searchBtn = document.getElementById("search-button");
      searchBtn.disabled = false;
      searchBtn.textContent = "Find my garden →";
      
      const locationBtn = document.getElementById("location-button");
      locationBtn.disabled = false;
      locationBtn.textContent = "Use my location";
    });
}

function fetchEVCDataLonLat(lat, lon) {
  const buffer = 0.05;  // 5.5km radius - compromise to avoid CORS errors while catching urban areas
  const bbox = `${lon - buffer},${lat - buffer},${lon + buffer},${lat + buffer}`;
  
  const url = "https://opendata.maps.vic.gov.au/geoserver/wfs" +
              "?service=WFS&version=1.1.0&request=GetFeature" +
              "&typeName=open-data-platform:nv1750_evcbcs" +
              `&bbox=${bbox}` +
              "&srsName=EPSG:4326" +
              "&outputFormat=application/json";

  console.log('Fetching EVC data (lon,lat order, buffer=0.05) - DIRECT ACCESS');
  
  return fetch(url)
    .then(r => {
      if (!r.ok) throw new Error(`HTTP error! status: ${r.status}`);
      return r.text();
    })
    .then(txt => {
      if (txt.trim().startsWith("<"))
        throw new Error("EVC service error. Try again later.");
      return JSON.parse(txt);
    })
    .then(data => {
      console.log('WFS response (lon,lat):', data.features ? data.features.length + ' features' : 'no features');
      
      if (!data.features || data.features.length === 0) {
        throw new Error('No EVC data found for this location. This may be outside mapped areas.');
      }
      
      processEVCResults(data, lat, lon);
    });
}

function processEVCResults(data, lat, lon) {
  const point = turf.point([lon, lat]);
  let matchedFeature = null;
  let isUrbanFallback = false;

  for (let i = 0; i < data.features.length; i++) {
    if (turf.booleanPointInPolygon(point, data.features[i])) {
      matchedFeature = data.features[i];
      console.log('Found exact polygon match at index:', i);
      break;
    }
  }

  if (!matchedFeature) {
    console.log('No exact match, majority EVC + nearest centroid fallback');
    isUrbanFallback = true;
    const evcCounts = {};
    const evcGroups = {};
    data.features.forEach(f => {
      const code = f.properties.evc;
      evcCounts[code] = (evcCounts[code] || 0) + 1;
      if (!evcGroups[code]) evcGroups[code] = [];
      evcGroups[code].push(f);
    });
    const topCode = Object.keys(evcCounts).reduce((a, b) => evcCounts[a] >= evcCounts[b] ? a : b);
    const group = evcGroups[topCode];
    let bestDist = Infinity;
    group.forEach(f => {
      try {
        let pts = [];
        const g = f.geometry;
        if (g.type === 'MultiPolygon') g.coordinates.forEach(poly => poly.forEach(ring => pts = pts.concat(ring)));
        else g.coordinates.forEach(ring => pts = pts.concat(ring));
        const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
        const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
        const dist = Math.sqrt((cx - lon) ** 2 + (cy - lat) ** 2);
        if (dist < bestDist) { bestDist = dist; matchedFeature = f; }
      } catch (e) {}
    });
    matchedFeature = matchedFeature || group[0] || data.features[0];
    console.log('Majority EVC fallback:', topCode, matchedFeature?.properties?.bioregion);
  }

  console.log('Matched feature:', matchedFeature);
  
  const p = matchedFeature.properties;
  
  let name = p.x_evcname;
  if (name && name.includes('/')) {
    name = name.split('/')[0].trim();
    console.log('Cleaned mosaic EVC name to:', name);
  }
  if (name && name.includes('Aggregate')) {
    name = name.replace(/\s+Aggregate$/i, '').trim();
    console.log('Cleaned aggregate EVC name to:', name);
  }
  
  const mosaicCodeMapping = { '921': '2', '904': '2', '1': '160' };
  let code = p.evc;
  if (mosaicCodeMapping[code]) {
    console.log('Remapping mosaic EVC code', code, 'to', mosaicCodeMapping[code]);
    code = mosaicCodeMapping[code];
  }
  
  displayModal(name, p.evc_bcs_desc, p.bioregion, code, lat, lon, isUrbanFallback);
}

function getKitDetails(evcName) {
  const kits = {
    'Coast Banksia Woodland': {
      image: 'coast-banksia-woodland.jpg',
      description: 'Coastal banksia-dominated woodland with heath understory. Perfect for sandy coastal soils.',
      canopy: 1, shrub: 4, groundcover: 5,
      specialFeature: 'Wind and salt resistant',
      slug: 'coast-banksia-woodland'
    },
    'Damp Sands Herb-rich Woodland': {
      image: 'damp-sands-herb-rich-woodland.jpg',
      description: 'Diverse woodland on seasonally damp sandy soils. Rich herbaceous groundlayer with high biodiversity.',
      canopy: 1, shrub: 3, groundcover: 6,
      specialFeature: 'Seasonal wetland species',
      slug: 'damp-sands-herb-rich-woodland'
    },
    'Sand Heathland': {
      image: 'sand-heathland.jpg',
      description: 'Low heathland on coastal and inland sand deposits. Vibrant flowering display year-round.',
      canopy: 1, shrub: 5, groundcover: 4,
      specialFeature: 'Sandy soil specialists',
      slug: 'sand-heathland'
    },
    'Wet Heathland': {
      image: 'wet-heathland.jpg',
      description: 'Heath communities on poorly-drained soils. Spectacular seasonal flowering display.',
      canopy: 0, shrub: 6, groundcover: 4,
      specialFeature: 'Wetland heath specialists',
      slug: 'wet-heathland'
    },
    'Estuarine Wetland': {
      image: 'estuarine-wetland.jpg',
      description: 'Brackish wetland where tidal estuaries meet floodplains. Vital habitat for migratory birds.',
      canopy: 1, shrub: 2, groundcover: 7,
      specialFeature: 'Salt and flood-tolerant species',
      slug: 'estuarine-wetland'
    },
    'Lowland Forest': {
      image: 'lowland-forest.jpg',
      description: 'Tall forest on flat to gently undulating terrain. Rich, productive ecosystems.',
      canopy: 3, shrub: 3, groundcover: 4,
      specialFeature: 'Tall canopy shade providers',
      slug: 'lowland-forest'
    },
    'Riparian Forest': {
      image: 'riparian-forest.jpg',
      description: 'Waterway vegetation with deep-rooted trees. Stabilizes banks and filters runoff.',
      canopy: 4, shrub: 3, groundcover: 3,
      specialFeature: 'Moisture-loving species',
      slug: 'riparian-forest'
    },
    'Heathy Dry Forest': {
      image: 'heathy-dry-forest.jpg',
      description: 'Forest with dense heath understory. Thrives on nutrient-poor, well-drained soils.',
      canopy: 4, shrub: 3, groundcover: 3,
      specialFeature: 'Year-round flowering heaths',
      slug: 'heathy-dry-forest'
    },
    'Shrubby Dry Forest': {
      image: 'shrubby-dry-forest.jpg',
      description: 'Forest with prominent shrub layer. Thrives on drier, less fertile sites.',
      canopy: 3, shrub: 4, groundcover: 3,
      specialFeature: 'Drought-adapted shrub layer',
      slug: 'shrubby-dry-forest'
    },
    'Grassy Dry Forest': {
      image: 'grassy-dry-forest.jpg',
      description: 'Open forest structure with colorful wildflowers. Thrives in well-drained soils.',
      canopy: 4, shrub: 2, groundcover: 4,
      specialFeature: 'Low-maintenance once established',
      slug: 'grassy-dry-forest'
    },
    'Herb-rich Foothill Forest': {
      image: 'herb-rich-foothill-forest.jpg',
      description: 'Diverse forest with rich herbaceous layer. Found on fertile foothill soils.',
      canopy: 3, shrub: 3, groundcover: 4,
      specialFeature: 'Diverse herb and wildflower mix',
      slug: 'herb-rich-foothill-forest'
    },
    'Damp Forest': {
      image: 'damp-forest.jpg',
      description: 'Cool, moist forest with tree ferns and moisture-loving plants. Perfect for sheltered gullies and shaded areas with reliable moisture.',
      canopy: 4, shrub: 3, groundcover: 3,
      specialFeature: 'Tree fern specialists',
      slug: 'damp-forest'
    },
    'Valley Grassy Forest': {
      image: 'valley-grassy-forest.jpg',
      description: 'Tall eucalypt forest with rich fern and herb layer. Ideal for shaded valley slopes.',
      canopy: 4, shrub: 2, groundcover: 4,
      specialFeature: 'Shade-tolerant species mix',
      slug: 'valley-grassy-forest'
    },
    'Heathy Woodland': {
      image: 'heathy-woodland.jpg',
      description: 'Low open woodland with dense heath understory. Perfect for sandy soils.',
      canopy: 2, shrub: 4, groundcover: 4,
      specialFeature: 'Year-round flowering species',
      slug: 'heathy-woodland'
    },
    'Swamp Scrub': {
      image: 'swamp-scrub.jpg',
      description: 'Dense shrubby vegetation in seasonally inundated areas. Creates important wetland habitat.',
      canopy: 1, shrub: 6, groundcover: 3,
      specialFeature: 'Wetland and swamp specialists',
      slug: 'swamp-scrub'
    },
    'Plains Grassy Woodland': {
      image: 'plains-grassy-woodland.jpg',
      description: 'Iconic River Red Gums with diverse grassland understory. Perfect for a Melbourne indigenous garden.',
      canopy: 3, shrub: 2, groundcover: 5,
      specialFeature: 'Drought-tolerant species mix',
      slug: 'plains-grassy-woodland'
    },
    'Floodplain Riparian Woodland': {
      image: 'floodplain-riparian-woodland.jpg',
      description: 'Riverine woodlands adapted to periodic flooding. Important for water quality and flood mitigation.',
      canopy: 3, shrub: 3, groundcover: 4,
      specialFeature: 'Flood-tolerant species',
      slug: 'floodplain-riparian-woodland'
    },
    'Creekline Grassy Woodland': {
      image: 'creekline-grassy-woodland.jpg',
      description: 'Riparian woodland with grassy groundlayer along minor creeks. Protects waterways and provides wildlife corridors.',
      canopy: 3, shrub: 3, groundcover: 4,
      specialFeature: 'Creek edge specialists',
      slug: 'creekline-grassy-woodland'
    },
    'Swampy Riparian Woodland': {
      image: 'swampy-riparian-woodland.jpg',
      description: 'Waterlogged riparian areas with specialised vegetation. Natural water filtration system.',
      canopy: 3, shrub: 3, groundcover: 4,
      specialFeature: 'Waterlogged soil tolerant',
      slug: 'swampy-riparian-woodland'
    },
    'Swampy Riparian Complex': {
      image: 'swampy-riparian-complex.jpg',
      description: 'Wetland-riparian ecosystem along drainage lines with fluctuating water levels. Natural water filtration system.',
      canopy: 3, shrub: 3, groundcover: 4,
      specialFeature: 'Waterlogged soil tolerant',
      slug: 'swampy-riparian-complex'
    },
    'Valley Heathy Forest': {
      image: 'valley-heathy-forest.jpg',
      description: 'Forest with heathy understory in sheltered valleys. Rich in flowering shrubs.',
      canopy: 3, shrub: 4, groundcover: 3,
      specialFeature: 'Valley-adapted heath mix',
      slug: 'valley-heathy-forest'
    },
    'Creekline Herb-rich Woodland': {
      image: 'creekline-herb-rich-woodland.jpg',
      description: 'Diverse woodland along ephemeral creeks with rich herbaceous layer. High biodiversity in moist microhabitats.',
      canopy: 3, shrub: 3, groundcover: 4,
      specialFeature: 'Moisture-loving herb specialists',
      slug: 'creekline-herb-rich-woodland'
    },
    'Floodplain Wetland': {
      image: 'floodplain-wetland.jpg',
      description: 'Wetland vegetation adapted to seasonal waterlogging. Dominated by moisture-loving sedges, rushes, and wetland herbs. Natural water filtration system.',
      canopy: 3, shrub: 3, groundcover: 4,
      specialFeature: 'Wetland and waterway specialists',
      slug: 'floodplain-wetland'
    },
    'Grassy Woodland': {
      image: 'grassy-woodland.jpg',
      description: 'Open woodland with diverse native grasses. Perfect for larger suburban blocks.',
      canopy: 3, shrub: 3, groundcover: 4,
      specialFeature: 'Low-maintenance grassland mix',
      slug: 'grassy-woodland'
    },
    'Riparian Woodland': {
      image: 'riparian-woodland.jpg',
      description: 'Open woodland along permanent and ephemeral waterways. Critical wildlife habitat.',
      canopy: 3, shrub: 3, groundcover: 4,
      specialFeature: 'Creek and river specialists',
      slug: 'riparian-woodland'
    },
    'Stream Bank Shrubland': {
      image: 'stream-bank-shrubland.jpg',
      description: 'Shrub-dominated communities along small streams. Essential for streambank stability.',
      canopy: 2, shrub: 5, groundcover: 3,
      specialFeature: 'Erosion-controlling shrubs',
      slug: 'stream-bank-shrubland'
    },
    'Coastal Alkaline Scrub': {
      image: 'coastal-alkaline-scrub.jpg',
      description: 'Scrubland on limestone and calcarenite soils behind coastal dunes. Dominated by Coast Banksia and Coast Tea-tree with lime-loving understory species adapted to alkaline conditions.',
      canopy: 3, shrub: 3, groundcover: 4,
      specialFeature: 'Alkaline soil specialists',
      slug: 'coastal-alkaline-scrub'
    },
    'Brackish Grassland': {
      image: 'brackish-grassland.jpg',
      description: 'Salt-tolerant grassland communities near coastal areas. Important habitat for migratory birds.',
      canopy: 0, shrub: 2, groundcover: 8,
      specialFeature: 'Salt-tolerant species mix',
      slug: 'brackish-grassland'
    },
    'Swampy Woodland': {
      image: 'swampy-woodland.jpg',
      description: 'Waterlogged woodland on poorly drained soils. Dominated by Swamp Gum with sedges, grasses, and moisture-loving herbs. Natural water filtration system.',
      canopy: 3, shrub: 2, groundcover: 5,
      specialFeature: 'Wetland habitat specialists',
      slug: 'swampy-woodland'
    },
    'Box Ironbark Forest': {
      image: 'box-ironbark-forest.jpg',
      description: 'Distinctive dry forest of the goldfields and northern ranges. Mixed canopy of ironbarks and boxes over a shrubby understorey rich in wattles, grevilleas, and peas — stronghold for threatened woodland birds.',
      canopy: 4, shrub: 3, groundcover: 3,
      specialFeature: 'Woodland bird habitat specialists',
      slug: 'box-ironbark-forest'
    }
  };

  return kits[evcName] || null;
}

function displayModal(name, status, region, code, lat, lon, isUrbanFallback, address, source) {
  // Clean mosaic EVC names
  if (name && name.includes('/')) {
    name = name.split('/')[0].trim();
    console.log('Cleaned mosaic EVC name to:', name);
  }
  if (name && name.includes('Aggregate')) {
    name = name.replace(/\s+Aggregate$/i, '').trim();
    console.log('Cleaned aggregate EVC name to:', name);
  }
  
  // Map mosaic/complex EVC codes
  const mosaicCodeMapping = { '921': '2', '904': '2', '1': '160' };
  if (mosaicCodeMapping[code]) {
    console.log('Remapping mosaic EVC code', code, 'to', mosaicCodeMapping[code]);
    code = mosaicCodeMapping[code];
  }
  
  // Reset buttons
  const searchBtn = document.getElementById("search-button");
  searchBtn.disabled = false;
  searchBtn.textContent = "Find my garden →";
  
  const locationBtn = document.getElementById("location-button");
  locationBtn.disabled = false;
  locationBtn.textContent = "Use my location";
  
  // Store globally
  window.currentLat = lat;
  window.currentLon = lon;
  window.currentEvcName = name;
  window.isUrbanFallback = isUrbanFallback || false;
  if (address) window.searchedAddress = address;

  // Log lookup
  const searchAddress = window.searchedAddress || (lat && lon ? `${lat}, ${lon}` : 'FindMyNativePlants referral');
  logEVCLookup(searchAddress, lat, lon, code, name, source);
  
  // Address display — only shown when we have a real address
  const titleEl = document.querySelector("#modal-info .title");
  const modalAddressEl = document.getElementById("modal-address");
  if (lat && lon) {
    if (window.searchedAddress) {
      const parts = window.searchedAddress.split(',').map(p => p.trim());
      let displayAddress;
      if (parts.length >= 3) {
        displayAddress = `${parts[0]} ${parts[1]}, ${parts[2]}`;
      } else if (parts.length === 2) {
        displayAddress = `${parts[0]}, ${parts[1]}`;
      } else {
        displayAddress = parts[0];
      }
      modalAddressEl.textContent = displayAddress;
    } else {
      modalAddressEl.textContent = `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
    }
    if (titleEl) titleEl.style.display = "";
  } else {
    // No coordinates — coming from shared link, hide the address line
    if (titleEl) titleEl.style.display = "none";
  }
  
  // Basic info
  document.getElementById("modal-evc-name").textContent = name || "Unknown";
  
  const statusEl = document.getElementById("modal-evc-status");
  statusEl.textContent = status || "Not specified";
  
  const regionEl = document.getElementById("modal-evc-region");
  regionEl.textContent = region || "Not specified";

  // Modal map — only when we have coordinates
  modalMap && modalMap.remove();
  modalMap = null;
  const modalMapEl = document.getElementById("modal-map");
  if (lat && lon) {
    modalMapEl.style.display = "block";
    modalMap = L.map("modal-map").setView([lat, lon], 12);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "© OpenStreetMap contributors"
    }).addTo(modalMap);
    L.marker([lat, lon]).addTo(modalMap);
  } else {
    modalMapEl.style.display = "none";
  }

  // Show modal
  const modal = document.getElementById("evc-modal");
  modal.style.display = "flex";
  if (modalMap) setTimeout(() => modalMap.invalidateSize(), 0);
  
  // Loading state
  const plantsDiv = document.getElementById("modal-plants");
  plantsDiv.innerHTML = '<p class="status-text">Loading plant data...</p>';
  plantsDiv.style.display = "block";

  // Fetch plant data
  fetch('curated-plants.json')
    .then(r => {
      if (!r.ok) throw new Error('Could not load plant data');
      return r.json();
    })
    .then(data => {
      console.log('EVC Code being looked up:', code);
      console.log('EVC Name:', name);
      const evcInfo = data.evcs[code];
      console.log('Found evcInfo:', evcInfo);
      
      // Description
      const descriptionEl = document.getElementById("modal-evc-description");
      if (evcInfo?.description) {
        descriptionEl.textContent = evcInfo.description;
        
        // Add urban fallback disclaimer if needed
        if (isUrbanFallback) {
          const disclaimerEl = document.createElement("p");
          disclaimerEl.className = "result-note";
          disclaimerEl.innerHTML = "<strong>Note:</strong> This address is in an urbanized area where detailed pre-1750 vegetation mapping isn't available. Based on nearby remnant bushland, your location would have been <strong>" + name + "</strong>.";
          descriptionEl.parentNode.insertBefore(disclaimerEl, descriptionEl.nextSibling);
        }
        
        // Add Ecological Registry banner
        const registryBanner = document.createElement("a");
        registryBanner.className = "registry-banner";
        registryBanner.href = "https://ecologicalregistry.org/";
        registryBanner.target = "_blank";
        registryBanner.rel = "noopener";
        registryBanner.innerHTML = `
          <div>
            <h3>Register your ecological garden.</h3>
            <p>Once you've planted your ecological garden, add it to the Ecological Registry to contribute to biodiversity mapping and connect with other ecological gardeners.</p>
          </div>
          <span class="btn">Visit the Registry →</span>`;
        
        descriptionEl.parentNode.insertBefore(registryBanner, descriptionEl.nextSibling);
      } else {
        descriptionEl.innerHTML = `We're still researching the best plant species for <strong>${name}</strong>. Check back soon for our curated recommendations!`;
      }

      // Flatten recommendations to {layer, name, common}[] for the gate
      const flatPlants = [];
      if (evcInfo?.recommendations) {
        evcInfo.recommendations.forEach(sec => {
          sec.plants.forEach(plantStr => {
            const m = plantStr.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
            flatPlants.push(m
              ? { layer: sec.layer, name: m[1].trim(), common: m[2].trim() }
              : { layer: sec.layer, name: plantStr, common: '' });
          });
        });
      }

      const plantsDiv = document.getElementById("modal-plants");
      plantsDiv.innerHTML = "";

      FMEGGate.mount({
        container: plantsDiv,
        evcCode: String(code),
        evcName: name,
        plants: flatPlants,
        renderList: function(container, plants) {
          if (plants.length > 0) {
            const titleEl = document.createElement("h2");
            titleEl.textContent = "Here are indigenous plants suited to your area.";
            container.appendChild(titleEl);

            // Group by layer, preserving order
            const layerOrder = [];
            const byLayer = {};
            plants.forEach(p => {
              if (!byLayer[p.layer]) { layerOrder.push(p.layer); byLayer[p.layer] = []; }
              byLayer[p.layer].push(p);
            });

            layerOrder.forEach(layerName => {
              const layerDiv = document.createElement("div");
              layerDiv.className = "layer";

              const heading = document.createElement("h3");
              heading.textContent = layerName;
              layerDiv.appendChild(heading);

              const list = document.createElement("ul");

              byLayer[layerName].forEach(async (p) => {
                const plantStr = p.name + (p.common ? ' (' + p.common + ')' : '');
                const item = FMEGPlants.createRow(p);
                // Publish names/actions immediately, in palette order. Images
                // may load later or be unavailable without hiding the plant.
                list.appendChild(item);
                const thumbSlot = item.querySelector('.fmeg-plant-image');
                const imageCheck = await FMEGPlants.checkImage(p);

                if (imageCheck.exists) {
                  // Inline thumbnail shown in the modal, enlarges on hover
                  const thumb = document.createElement("img");
                  thumb.className = "plant-thumb";
                  thumb.src = imageCheck.url;
                  thumb.alt = plantStr;
                  thumb.loading = "lazy";
                  thumbSlot.replaceChildren(thumb);

                  const tooltip = document.createElement("div");
                  tooltip.className = "plant-image-tooltip";

                  const img = document.createElement("img");
                  img.src = imageCheck.url;
                  img.alt = plantStr;

                  tooltip.appendChild(img);
                  document.body.appendChild(tooltip);

                  thumb.addEventListener("mouseenter", () => {
                    thumb.style.transform = "scale(1.08)";
                    const rect = thumb.getBoundingClientRect();
                    if (window.innerWidth <= 768) {
                      tooltip.style.left = "50%";
                      tooltip.style.top = (rect.bottom + 10) + "px";
                      tooltip.style.transform = "translateX(-50%)";
                    } else {
                      tooltip.style.left = (rect.right + 20) + "px";
                      tooltip.style.top = (rect.top + rect.height / 2) + "px";
                      tooltip.style.transform = "translateY(-50%)";
                    }
                    tooltip.style.display = "block";
                  });
                  thumb.addEventListener("mouseleave", () => {
                    thumb.style.transform = "scale(1)";
                    tooltip.style.display = "none";
                  });
                }
              });

              layerDiv.appendChild(list);
              container.appendChild(layerDiv);
            });
          }

          // Forest Kit Section
      const kitDetails = getKitDetails(name);
      
      const kitSection = document.createElement("div");
      kitSection.className = "offer";
      
      const kitTitle = document.createElement("h2");
      kitTitle.textContent = "Grow your own ecological garden.";
      kitSection.appendChild(kitTitle);
      
      const kitIntro = document.createElement("p");
      kitIntro.textContent = "Purchase a curated indigenous planting kit ecologically suited to your location. Hand selected for structural diversity, wildlife value, and aesthetic beauty.";
      kitSection.appendChild(kitIntro);
      
      if (kitDetails) {
        const kitImage = document.createElement("img");
        kitImage.src = `images/evcs/${kitDetails.image}`;
        kitImage.alt = `${name} Forest Kit`;
        kitImage.onerror = function() {
          this.src = 'images/evcs/ecological-garden-kit.jpg';
          this.onerror = function() { this.style.display = 'none'; };
        };
        
        kitSection.appendChild(kitImage);
        
        const kitEvcName = document.createElement("h3");
        kitEvcName.textContent = name;
        kitSection.appendChild(kitEvcName);
        
        const kitDescription = document.createElement("p");
        kitDescription.textContent = kitDetails.description;
        kitSection.appendChild(kitDescription);
        
        const featuresList = document.createElement("ul");
        
        const features = [
          '10 indigenous plants per m²',
          `${kitDetails.canopy} canopy, ${kitDetails.shrub} shrub, ${kitDetails.groundcover} groundcover`,
          kitDetails.specialFeature,
          'Full planting guide included'
        ];
        
        features.forEach(feature => {
          const li = document.createElement("li");
          li.textContent = feature;
          featuresList.appendChild(li);
        });
        kitSection.appendChild(featuresList);
        
        const kitPrice = document.createElement("div");
        kitPrice.className = "price";
        kitPrice.innerHTML = '$89 <small>per m² plus shipping</small>';
        kitSection.appendChild(kitPrice);
        
        const kitButton = document.createElement("button");
        kitButton.type = "button";
        kitButton.className = "btn primary";
        kitButton.textContent = "Buy your garden kit →";
        kitButton.addEventListener("click", () => {
          const cleanEvcName = name.replace(/[^\w\s-]/g, '').replace(/\s+/g, '-').toLowerCase();
          const timestamp = new Date().toISOString().split('T')[0];
          const referenceId = `KIT_${cleanEvcName}_EVC-${code}_DATE-${timestamp}`;
          const stripeUrl = new URL("https://buy.stripe.com/3cI9AT2Y94Srb7f6xN5Vu01");
          stripeUrl.searchParams.append("client_reference_id", referenceId);
          window.open(stripeUrl.toString(), '_blank');
        });
        kitSection.appendChild(kitButton);
        
      } else {
        const comingSoon = document.createElement("p");
        comingSoon.innerHTML = `We don't have a forest kit for <strong>${name}</strong> yet, but we're curating one! In the meantime, explore our other kits to see what's possible with native plantings.`;
        kitSection.appendChild(comingSoon);
        
        const exploreButton = document.createElement("button");
        exploreButton.type = "button";
        exploreButton.className = "btn primary";
        exploreButton.textContent = "Explore forest kits →";
        exploreButton.addEventListener("click", () => { window.location.href = "explore.html"; });
        kitSection.appendChild(exploreButton);
      }
      
          container.appendChild(kitSection);

          // Tee Section (continuing from kit section...)
      const teeSection = document.createElement("div");
      teeSection.className = "offer";
      
      const teeTitle = document.createElement("h2");
      teeTitle.textContent = "Wear your ecological garden.";
      teeSection.appendChild(teeTitle);
      
      const slug = name.toLowerCase()
        .replace(/\s+/g, '-')
        .replace(/['']/g, '')
        .replace(/&/g, 'and');
      const imageFilename = slug + '.jpg';
      
      const teeImage = document.createElement("img");
      teeImage.src = `images/tees/${imageFilename}`;
      teeImage.alt = `${name} Tee`;
      
      teeImage.onerror = function() {
        console.log(`[Tee] No image found for "${name}" (${slug}) — add images/tees/${slug}.jpg to enable tee section`);
        teeSection.style.display = 'none';
      };
      
      teeImage.className = "tee";
      teeSection.appendChild(teeImage);
      
      teeImage.onload = function() {
        const teeEvcTitle = document.createElement("h3");
        teeEvcTitle.innerHTML = `${name} Tee`;
        teeSection.appendChild(teeEvcTitle);
        
        const teeDescription = document.createElement("div");
        teeDescription.innerHTML = `
          <p>Koa Goods Classic Hemp Tee</p>
          <p>A timeless everyday layer made from a 210 gsm blend of hemp and organic cotton. Each piece is crafted by Koa Goods in carbon-neutral workshops, where a tree is planted for every order. Naturally breathable, soft against the skin, and designed with a relaxed fit and ribbed detailing.</p>
        `;
        teeSection.appendChild(teeDescription);
        
        const teePrice = document.createElement("div");
        teePrice.className = "price";
        teePrice.innerHTML = '$55 <small>plus shipping</small>';
        teeSection.appendChild(teePrice);
        
        const teeControls = document.createElement("div");
        teeControls.className = "tee-controls";
        
        const sizeSelect = document.createElement("select");
        sizeSelect.id = "tee-size-select";
        sizeSelect.setAttribute("aria-label", "Tee size");
        sizeSelect.innerHTML = `
          <option value="" disabled selected>Choose size</option>
          <option value="XS">XS</option>
          <option value="S">S</option>
          <option value="M">M</option>
          <option value="L">L</option>
          <option value="XL">XL</option>
          <option value="XXL">XXL</option>
        `;
        teeControls.appendChild(sizeSelect);
        
        const teeButton = document.createElement("button");
        teeButton.type = "button";
        teeButton.className = "btn primary";
        teeButton.textContent = "Buy now →";
        teeButton.addEventListener("click", async () => {
          const size = sizeSelect.value;
          if (!size) { alert("Please choose a size first."); return; }
          const cleanEvcName = name.replace(/[^\w\s-]/g, '').replace(/\s+/g, '-').toLowerCase();
          const timestamp = new Date().toISOString().split('T')[0];
          const referenceId = `TEE_${cleanEvcName}_SIZE-${size}_EVC-${code}_DATE-${timestamp}`;
          const stripeUrl = new URL("https://buy.stripe.com/bJe4gzcyJbgP1wF8FV5Vu04");
          stripeUrl.searchParams.append("client_reference_id", referenceId);
          window.open(stripeUrl.toString(), '_blank');
        });
        
        teeControls.appendChild(teeButton);
        teeSection.appendChild(teeControls);
        
        const teeHint = document.createElement("p");
        teeHint.className = "hint";
        teeHint.textContent = "Your size and EVC design are automatically included in your order.";
        teeSection.appendChild(teeHint);
      };
      
          container.appendChild(teeSection);
          container.style.display = "block";
        }
      });
    })
    .catch(err => {
      console.error('Failed to load plant data:', err);
      document.getElementById("modal-evc-description").textContent = 
        "Plant data currently unavailable. Please try again later.";
      const plantsDiv = document.getElementById("modal-plants");
      plantsDiv.innerHTML = '<p class="status-text">Unable to load plant data. Please try again later.</p>';
      plantsDiv.style.display = "block";
    });

  document.getElementById("gf-evcCode").value = `EVC ${code}`;
  
  // Only reverse geocode when we have real coordinates
  if (lat && lon) {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}`;
    fetch(url, { headers: { 'User-Agent': 'FindMyEcologicalGarden/1.0 (www.findmyecologicalgarden.com)' } })
      .then(r => r.json())
      .then(data => {
        document.getElementById("gf-address").value = data.display_name || `${lat}, ${lon}`;
      })
      .catch(() => {
        document.getElementById("gf-address").value = `${lat}, ${lon}`;
      });
  }
}

function logEVCLookup(address, lat, lon, evcCode, evcName, source) {
  const FORM_URL = 'https://docs.google.com/forms/d/e/1FAIpQLScmuvklj5OJq7tJLLS2TCR8fRYoOh96WA_63a9YsGOsznLgdQ/formResponse';
  const ENTRY_IDS = {
    address: 'entry.124085928',
    latitude: 'entry.537784608',
    longitude: 'entry.683705898',
    evcCode: 'entry.1602420653',
    evcName: 'entry.615207214',
    source: 'entry.200268520'
  };

  try {
    const form = document.createElement('form');
    form.method = 'POST';
    form.action = FORM_URL;
    form.target = 'log-iframe';
    form.style.display = 'none';

    const fields = {
      [ENTRY_IDS.address]: address || 'Unknown',
      [ENTRY_IDS.latitude]: lat ? lat.toFixed(6) : '',
      [ENTRY_IDS.longitude]: lon ? lon.toFixed(6) : '',
      [ENTRY_IDS.evcCode]: evcCode || '',
      [ENTRY_IDS.evcName]: evcName || '',
      [ENTRY_IDS.source]: source || 'direct'
    };

    Object.keys(fields).forEach(key => {
      const input = document.createElement('input');
      input.type = 'hidden';
      input.name = key;
      input.value = fields[key];
      form.appendChild(input);
    });

    let iframe = document.getElementById('log-iframe');
    if (!iframe) {
      iframe = document.createElement('iframe');
      iframe.id = 'log-iframe';
      iframe.name = 'log-iframe';
      iframe.style.display = 'none';
      document.body.appendChild(iframe);
    }

    document.body.appendChild(form);
    form.submit();
    setTimeout(() => { document.body.removeChild(form); }, 1000);

    console.log('EVC lookup logged:', { address, lat, lon, evcCode, evcName });
    console.log('Form fields being posted:', {
      address: fields['entry.124085928'],
      lat: fields['entry.537784608'],
      lon: fields['entry.683705898'],
      evcCode: fields['entry.1602420653'],
      evcName: fields['entry.615207214']
    });
  } catch (error) {
    console.error('Failed to log EVC lookup:', error);
  }
}

function openPreorderModal(evcName) {
  const modal = document.getElementById("preorder-modal");
  const evcField = document.getElementById("preorder-evc");
  const addressField = document.getElementById("preorder-address");
  
  evcField.value = window.currentEvcName || evcName;
  
  if (window.searchedAddress) {
    addressField.value = window.searchedAddress;
  } else if (window.currentLat && window.currentLon) {
    addressField.value = "Loading address...";
    fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${window.currentLat}&lon=${window.currentLon}`)
      .then(r => r.json())
      .then(data => {
        addressField.value = data.display_name || `${window.currentLat}, ${window.currentLon}`;
      })
      .catch(() => {
        addressField.value = `${window.currentLat}, ${window.currentLon}`;
      });
  }
  
  modal.style.display = "flex";
  document.body.style.overflow = "hidden";
}

function closePreorderModal() {
  const modal = document.getElementById("preorder-modal");
  modal.style.display = "none";
  document.body.style.overflow = "auto";
  document.getElementById("preorder-form").reset();
}

document.addEventListener("DOMContentLoaded", () => {
  const closeBtn = document.getElementById("preorder-close");
  if (closeBtn) {
    closeBtn.addEventListener("click", closePreorderModal);
  }
  
  const modal = document.getElementById("preorder-modal");
  if (modal) {
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closePreorderModal();
    });
  }
  
  const form = document.getElementById("preorder-form");
  if (form) {
    form.addEventListener("submit", (e) => {
      setTimeout(() => {
        closePreorderModal();
        alert("Thank you for your pre-order! We'll be in touch soon to confirm details and arrange delivery.");
      }, 500);
    });
  }
});

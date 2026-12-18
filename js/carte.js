(function () {
  'use strict';

  const DEFAULT_CENTER = { lat: 46.603, lon: 2.5 };
  const DEFAULT_RADIUS = 50;
  const FALLBACK_COORDINATES = { lat: 46.6, lon: 2.5 };
  const LIGHT_TILES = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
  // CARTO exige désormais une clé API sur basemaps.cartocdn.com (rendu « API KEY REQUIRED »).
  // Fond sombre sans clé : Esri World Dark Gray Base + Reference (libre d'usage avec attribution).
  const DARK_TILES = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}';
  const DARK_LABEL_TILES = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}';
  const LIGHT_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
  const DARK_ATTRIBUTION = 'Tiles &copy; Esri — Source: Esri, HERE, Garmin, FAO, NOAA, USGS &copy; OpenStreetMap contributors';
  const state = {
    role: '',
    center: { lat: DEFAULT_CENTER.lat, lon: DEFAULT_CENTER.lon },
    userCenter: { lat: DEFAULT_CENTER.lat, lon: DEFAULT_CENTER.lon },
    radius: DEFAULT_RADIUS,
    zones: {},
    selectedCity: '',
    trade: '',
    search: '',
    map: null,
    radiusCircle: null,
    centerMarker: null,
    tileLayer: null,
    labelLayer: null,
    zoneLayer: null,
    debounce: null,
    loading: false
  };

  const $ = function (id) { return document.getElementById(id); };

  function number(value) {
    return new Intl.NumberFormat('fr-FR').format(Number(value) || 0);
  }

  function escapeHtml(value) {
    const node = document.createElement('span');
    node.textContent = String(value == null ? '' : value);
    return node.innerHTML;
  }

  function normalize(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('fr-FR')
      .trim();
  }

  function getZoneTrades(zone) {
    const values = state.role === 'client' ? zone.specialites : zone.type_travaux;
    return Array.isArray(values) ? values.filter(Boolean) : [];
  }

  function isDarkTheme() {
    return document.documentElement.getAttribute('data-theme') === 'dark';
  }

  function setStatus(message, kind, retryable) {
    const status = $('map-status');
    const retry = $('map-retry');
    if (!status) return;
    status.dataset.state = kind || 'info';
    status.firstChild.textContent = message;
    if (retry) retry.hidden = !retryable;
  }

  function haversineKm(from, to) {
    const radians = function (degrees) { return degrees * Math.PI / 180; };
    const dLat = radians(to.lat - from.lat);
    const dLon = radians(to.lon - from.lon);
    const lat1 = radians(from.lat);
    const lat2 = radians(to.lat);
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function visibleZones() {
    const search = normalize(state.search);
    return Object.entries(state.zones).filter(function (entry) {
      const city = entry[0];
      const zone = entry[1] || {};
      if (!Number.isFinite(zone.lat) || !Number.isFinite(zone.lon)) return false;
      if (state.role === 'client' && haversineKm(state.center, { lat: zone.lat, lon: zone.lon }) > state.radius) return false;
      if (state.trade && !getZoneTrades(zone).some(function (trade) {
        return normalize(trade) === normalize(state.trade);
      })) return false;
      if (search && normalize(city).indexOf(search) === -1) return false;
      return true;
    }).sort(function (a, b) {
      return (Number(b[1].count) || 0) - (Number(a[1].count) || 0);
    });
  }

  function updateStats(entries) {
    const total = entries.reduce(function (sum, entry) {
      return sum + (Number(entry[1].count) || 0);
    }, 0);
    $('map-stat-zone').textContent = number(total);
    $('map-stat-radius').textContent = state.radius + ' km';
    $('map-stat-zone-label').textContent = state.role === 'client'
      ? 'Artisans dans les zones affichées'
      : 'Demandes dans les zones affichées';
  }

  function updateSelection(city, zone) {
    const title = $('map-selection-title');
    const count = $('map-selection-count');
    const details = $('map-selection-details');
    const note = $('map-selection-note');
    const label = $('map-selection-label');
    if (!title || !count || !details || !note || !label) return;

    if (!city || !zone) {
      label.textContent = state.role === 'client' ? 'Zone sélectionnée' : 'Zone sélectionnée';
      title.textContent = 'Choisissez une zone';
      count.textContent = '';
      details.textContent = state.role === 'client'
        ? 'Les marqueurs regroupent des artisans par ville.'
        : 'Sélectionnez un marqueur pour consulter les données disponibles.';
      note.textContent = '';
      return;
    }

    const trades = getZoneTrades(zone);
    label.textContent = state.role === 'client' ? 'Artisans référencés' : 'Demandes disponibles';
    title.textContent = city;
    count.textContent = number(zone.count) + (state.role === 'client'
      ? ' artisan' + (Number(zone.count) === 1 ? '' : 's')
      : ' demande' + (Number(zone.count) === 1 ? '' : 's') + ' au total');
    details.textContent = trades.length
      ? (state.role === 'client' ? 'Spécialités : ' : 'Métiers présents : ') + trades.join(' · ')
      : 'Aucun métier précisé pour cette zone.';
    note.textContent = state.role === 'client'
      ? 'Données regroupées par ville ; aucune fiche individuelle ni disponibilité en temps réel n’est fournie par cette carte.'
      : (state.trade ? 'Le filtre métier indique sa présence dans la ville ; le compteur reste le total des demandes de la zone.' : 'Les coordonnées représentent une zone de ville, pas une adresse de chantier.');
  }

  function makeZoneCard(city, zone) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'map-zone-card' + (city === state.selectedCity ? ' is-selected' : '');
    card.setAttribute('aria-pressed', city === state.selectedCity ? 'true' : 'false');

    const copy = document.createElement('span');
    const name = document.createElement('span');
    name.className = 'map-zone-name';
    name.textContent = city;
    const trades = document.createElement('span');
    trades.className = 'map-zone-meta';
    const kinds = getZoneTrades(zone);
    trades.textContent = kinds.length ? kinds.slice(0, 2).join(' · ') : 'Métier non précisé';
    copy.appendChild(name);
    copy.appendChild(trades);

    const count = document.createElement('span');
    count.className = 'map-zone-count';
    count.textContent = number(zone.count);
    card.appendChild(copy);
    card.appendChild(count);
    card.addEventListener('click', function () {
      focusZone(city, zone);
    });
    return card;
  }

  function focusZone(city, zone) {
    state.selectedCity = city;
    state.map.flyTo([zone.lat, zone.lon], Math.max(state.map.getZoom(), 10), { duration: .45 });
    updateSelection(city, zone);
    renderZones();
  }

  function renderZones() {
    if (!state.map || !state.zoneLayer) return;
    const list = $('map-zone-list');
    const entries = visibleZones();
    state.zoneLayer.clearLayers();
    list.replaceChildren();
    updateStats(entries);

    if (!entries.length) {
      const empty = document.createElement('div');
      empty.className = 'map-empty-list';
      empty.textContent = state.search || state.trade
        ? 'Aucune zone ne correspond à ces filtres dans le rayon choisi.'
        : 'Aucune donnée cartographique disponible dans ce rayon.';
      list.appendChild(empty);
      state.selectedCity = '';
      updateSelection('', null);
    } else {
      entries.forEach(function (entry) {
        const city = entry[0];
        const zone = entry[1];
        const count = Math.max(0, Number(zone.count) || 0);
        const size = Math.max(38, Math.min(54, 34 + Math.sqrt(count) * 3));
        const classes = 'map-cluster-bubble' +
          (state.role === 'client' ? ' is-artisan' : '') +
          (city === state.selectedCity ? ' is-selected' : '');
        const icon = L.divIcon({
          className: 'map-cluster-icon',
          html: '<span class="' + classes + '" style="--cluster-size:' + size + 'px">' + escapeHtml(number(count)) + '</span>',
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2]
        });
        const marker = L.marker([zone.lat, zone.lon], {
          icon: icon,
          title: city + ' — ' + number(count) + (state.role === 'client' ? ' artisans référencés' : ' demandes'),
          keyboard: true
        });
        marker.addEventListener('click', function () {
          state.selectedCity = city;
          updateSelection(city, zone);
          renderZones();
        });
        const tooltip = document.createElement('span');
        tooltip.textContent = city;
        marker.bindTooltip(tooltip, { direction: 'top', offset: [0, -size / 2] });
        state.zoneLayer.addLayer(marker);
        list.appendChild(makeZoneCard(city, zone));
      });

      if (state.selectedCity && !entries.some(function (entry) { return entry[0] === state.selectedCity; })) {
        state.selectedCity = '';
        updateSelection('', null);
      }
    }
    setStatus(state.loading ? 'Mise à jour des données…' : 'Données regroupées par ville. Les zones sans position fiable sont omises.', 'info', false);
  }

  function updateRadiusControls() {
    $('map-radius').value = String(state.radius);
    $('map-radius-value').textContent = state.radius + ' km';
    $('map-stat-radius').textContent = state.radius + ' km';
    if (state.radiusCircle) state.radiusCircle.setRadius(state.radius * 1000);
  }

  function updateCenter(latlng, shouldFetch) {
    state.center = { lat: latlng.lat, lon: latlng.lng };
    state.centerMarker.setLatLng(latlng);
    state.radiusCircle.setLatLng(latlng);
    if (state.role === 'artisan' && shouldFetch) {
      clearTimeout(state.debounce);
      state.debounce = setTimeout(loadZones, 250);
    } else {
      renderZones();
    }
  }

  function setTileTheme() {
    if (!state.map) return;
    if (state.tileLayer) { state.map.removeLayer(state.tileLayer); state.tileLayer = null; }
    if (state.labelLayer) { state.map.removeLayer(state.labelLayer); state.labelLayer = null; }
    const dark = isDarkTheme();
    const accent = getComputedStyle(document.documentElement)
      .getPropertyValue(dark ? '--color-purple-luminous' : '--color-purple-primary').trim();
    if (state.radiusCircle) state.radiusCircle.setStyle({ color: accent || '#7138D5' });
    if (dark) {
      state.tileLayer = L.tileLayer(DARK_TILES, {
        attribution: DARK_ATTRIBUTION,
        maxZoom: 19,
        maxNativeZoom: 16
      }).addTo(state.map);
      // Couche de repères (villes, routes) par-dessus le fond sombre Esri.
      state.labelLayer = L.tileLayer(DARK_LABEL_TILES, {
        maxZoom: 19,
        maxNativeZoom: 16
      }).addTo(state.map);
      state.tileLayer.bringToBack();
    } else {
      state.tileLayer = L.tileLayer(LIGHT_TILES, {
        attribution: LIGHT_ATTRIBUTION,
        maxZoom: 19,
        subdomains: 'abc'
      }).addTo(state.map);
      state.tileLayer.bringToBack();
    }
  }

  function initMap() {
    state.map = L.map('map', {
      center: [state.center.lat, state.center.lon],
      zoom: 6,
      scrollWheelZoom: false,
      zoomControl: true
    });
    setTileTheme();

    state.zoneLayer = L.layerGroup().addTo(state.map);
    state.radiusCircle = L.circle([state.center.lat, state.center.lon], {
      radius: state.radius * 1000,
      color: 'var(--color-purple-primary)',
      weight: 2,
      opacity: .8,
      fillColor: '#7138D5',
      fillOpacity: .07,
      interactive: false
    }).addTo(state.map);

    const centerIcon = L.divIcon({
      className: 'map-center-icon',
      html: '<span class="map-center-dot"></span>',
      iconSize: [24, 24],
      iconAnchor: [12, 12]
    });
    state.centerMarker = L.marker([state.center.lat, state.center.lon], {
      icon: centerIcon,
      draggable: true,
      title: 'Centre de recherche',
      keyboard: true,
      zIndexOffset: 1000
    }).addTo(state.map);
    state.centerMarker.on('dragend', function (event) {
      updateCenter(event.target.getLatLng(), true);
    });
    state.map.on('click', function (event) {
      updateCenter(event.latlng, true);
    });
    state.map.on('focus', function () {
      state.map.scrollWheelZoom.enable();
    });
    state.map.on('blur', function () {
      state.map.scrollWheelZoom.disable();
    });
  }

  async function loadStats() {
    try {
      const stats = await API.get('/api/map/stats');
      const total = state.role === 'client' ? stats.total_artisans : stats.total_leads;
      $('map-stat-global').textContent = number(total);
    } catch (error) {
      $('map-stat-global').textContent = '—';
      console.warn('Impossible de charger les statistiques cartographiques.', error);
    }
  }

  async function loadZones() {
    state.loading = true;
    setStatus('Chargement des données…', 'loading', false);
    try {
      let data;
      if (state.role === 'client') {
        data = await API.get('/api/artisans/map');
      } else {
        const params = new URLSearchParams({
          lat: String(state.center.lat),
          lon: String(state.center.lon),
          rayon: String(state.radius)
        });
        data = await API.get('/api/leads/map?' + params.toString());
      }
      state.zones = Object.keys(data.zones || {}).reduce(function (zones, city) {
        const source = data.zones[city] || {};
        const lat = source.lat == null ? NaN : Number(source.lat);
        const lon = source.lon == null ? NaN : Number(source.lon);
        const isUnknownCity = normalize(city) === 'inconnu';
        const isFallbackLocation = Math.abs(lat - FALLBACK_COORDINATES.lat) < 0.000001 &&
          Math.abs(lon - FALLBACK_COORDINATES.lon) < 0.000001;
        if (Number.isFinite(lat) && Number.isFinite(lon) && !isUnknownCity && !isFallbackLocation) {
          zones[city] = Object.assign({}, source, {
            lat: lat,
            lon: lon,
            count: Number(source.count) || 0
          });
        }
        return zones;
      }, {});
      state.selectedCity = '';
      state.loading = false;
      renderTradeFilters();
      updateSelection('', null);
      renderZones();
    } catch (error) {
      state.loading = false;
      state.zones = {};
      renderTradeFilters();
      renderZones();
      setStatus(error.message || 'Impossible de charger les données. Réessayez.', 'error', true);
      console.error('Erreur de chargement de la carte.', error);
    }
  }

  function renderTradeFilters() {
    const container = $('map-trade-filters');
    const unique = new Map();
    Object.values(state.zones).forEach(function (zone) {
      getZoneTrades(zone).forEach(function (trade) {
        const key = normalize(trade);
        if (key && !unique.has(key)) unique.set(key, trade);
      });
    });
    container.replaceChildren();

    const choices = [{ value: '', label: 'Tous les métiers' }]
      .concat(Array.from(unique.entries()).map(function (entry) {
        return { value: entry[1], label: entry[1] };
      }));
    if (state.trade && !unique.has(normalize(state.trade))) state.trade = '';
    choices.forEach(function (choice) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'map-filter-chip' + (normalize(choice.value) === normalize(state.trade) ? ' is-active' : '');
      button.textContent = choice.label;
      button.setAttribute('aria-pressed', normalize(choice.value) === normalize(state.trade) ? 'true' : 'false');
      button.addEventListener('click', function () {
        state.trade = choice.value;
        renderTradeFilters();
        renderZones();
      });
      container.appendChild(button);
    });
    if (!unique.size) {
      const note = document.createElement('span');
      note.className = 'map-radius-help';
      note.textContent = 'Aucun métier détaillé par l’API dans les zones affichées.';
      container.appendChild(note);
    }
  }

  function bindControls() {
    $('map-radius').addEventListener('input', function () {
      state.radius = Number(this.value);
      updateRadiusControls();
      clearTimeout(state.debounce);
      if (state.role === 'artisan') {
        state.debounce = setTimeout(loadZones, 260);
      } else {
        renderZones();
      }
    });

    $('map-reset').addEventListener('click', function () {
      state.radius = DEFAULT_RADIUS;
      updateRadiusControls();
      const target = L.latLng(state.userCenter.lat, state.userCenter.lon);
      state.map.setView(target, 6);
      updateCenter(target, state.role === 'artisan');
    });

    $('map-recenter').addEventListener('click', function () {
      const target = L.latLng(state.userCenter.lat, state.userCenter.lon);
      state.map.setView(target, Math.max(state.map.getZoom(), 6));
      updateCenter(target, state.role === 'artisan');
    });

    $('map-search').addEventListener('input', function () {
      state.search = this.value;
      renderZones();
    });

    $('map-retry').addEventListener('click', loadZones);
    // Le thème est géré centralement depuis la page Paramètres :
    // la carte suit simplement le thème global actif.
    document.addEventListener('theme:changed', function () {
      setTileTheme();
    });
    window.addEventListener('resize', function () {
      if (state.map) state.map.invalidateSize({ pan: false });
    });
  }

  async function init() {
    state.role = document.body.dataset.mapRole;
    if (state.role !== 'artisan' && state.role !== 'client') return;

    let user = null;
    if (state.role === 'artisan') {
      user = await Session.requireRole('artisan');
      if (!user) return;
    } else {
      user = await Session.verify();
    }

    const rawLatitude = user && (user.latitude != null ? user.latitude : user.lat);
    const rawLongitude = user && (user.longitude != null ? user.longitude : user.lon);
    const latitude = rawLatitude == null || rawLatitude === '' ? NaN : Number(rawLatitude);
    const longitude = rawLongitude == null || rawLongitude === '' ? NaN : Number(rawLongitude);
    if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
      state.center = { lat: latitude, lon: longitude };
      state.userCenter = { lat: latitude, lon: longitude };
    }

    $('map-stat-global-label').textContent = state.role === 'client'
      ? 'Artisans référencés'
      : 'Demandes disponibles';
    $('map-selection-note').textContent = '';
    initMap();
    updateRadiusControls();
    bindControls();
    await Promise.all([loadStats(), loadZones()]);
    window.setTimeout(function () {
      state.map.invalidateSize({ pan: false });
    }, 120);
  }

  document.addEventListener('DOMContentLoaded', init);
})();

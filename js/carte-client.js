(function () {
  'use strict';

  const DEFAULT_CENTER = { lat: 46.603, lon: 2.5 };
  const DEFAULT_RADIUS = 50;
  const LIGHT_TILES = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
  // CARTO exige désormais une clé API sur basemaps.cartocdn.com (rendu « API KEY REQUIRED »).
  // Fond sombre sans clé : Esri World Dark Gray Base + Reference (libre d'usage avec attribution).
  const DARK_TILES = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}';
  const DARK_LABEL_TILES = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}';
  const LIGHT_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
  const DARK_ATTRIBUTION = 'Tiles &copy; Esri — Source: Esri, HERE, Garmin, FAO, NOAA, USGS &copy; OpenStreetMap contributors';
  const state = {
    center: { lat: DEFAULT_CENTER.lat, lon: DEFAULT_CENTER.lon },
    userCenter: { lat: DEFAULT_CENTER.lat, lon: DEFAULT_CENTER.lon },
    radius: DEFAULT_RADIUS,
    artisans: [],
    selectedId: null,
    selectedGroup: null,
    trade: '',
    search: '',
    map: null,
    radiusCircle: null,
    centerMarker: null,
    tileLayer: null,
    labelLayer: null,
    markerLayer: null,
    debounce: null,
    loading: false
  };

  const $ = function (id) { return document.getElementById(id); };

  function formatNumber(value) {
    return new Intl.NumberFormat('fr-FR').format(Number(value) || 0);
  }

  function normalize(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('fr-FR')
      .trim();
  }

  function specialties(artisan) {
    return Array.isArray(artisan.specialites) ? artisan.specialites.filter(Boolean) : [];
  }

  function businessName(artisan) {
    return String(artisan.nom_entreprise || '').trim() || 'Entreprise non renseignée';
  }

  function profileUrl(id) {
    return '/artisan-public.html?id=' + encodeURIComponent(String(id));
  }

  function contactUrl(id) {
    return profileUrl(id) + '&contact=1';
  }

  function isDarkTheme() {
    return document.documentElement.getAttribute('data-theme') === 'dark';
  }

  function setStatus(message, kind, retryable) {
    const status = $('map-status');
    status.dataset.state = kind || 'info';
    status.firstChild.textContent = message;
    $('map-retry').hidden = !retryable;
  }

  function getVisibleArtisans() {
    const search = normalize(state.search);
    return state.artisans.filter(function (artisan) {
      if (state.trade && !specialties(artisan).some(function (value) {
        return normalize(value) === normalize(state.trade);
      })) return false;
      if (!search) return true;
      return normalize(artisan.ville).includes(search) ||
        normalize(artisan.nom_entreprise).includes(search) ||
        specialties(artisan).some(function (value) { return normalize(value).includes(search); });
    });
  }

  function getArtisanGroups(artisans) {
    const groups = new Map();
    artisans.forEach(function (artisan) {
      const key = Number(artisan.latitude).toFixed(5) + ':' + Number(artisan.longitude).toFixed(5);
      if (!groups.has(key)) groups.set(key, { key: key, lat: Number(artisan.latitude), lon: Number(artisan.longitude), artisans: [] });
      groups.get(key).artisans.push(artisan);
    });
    return Array.from(groups.values());
  }

  function updateStats(visible) {
    $('map-stat-global').textContent = formatNumber(state.artisans.length);
    $('map-stat-zone').textContent = formatNumber(visible.length);
    $('map-stat-radius').textContent = state.radius + ' km';
  }

  function updateSelection(artisan, group) {
    const label = $('map-selection-label');
    const title = $('map-selection-title');
    const count = $('map-selection-count');
    const details = $('map-selection-details');
    const note = $('map-selection-note');
    const actions = $('map-public-actions');
    const profileLink = $('map-public-profile-link');
    const contactLink = $('map-public-contact-link');

    profileLink.hidden = true;
    contactLink.hidden = true;
    actions.hidden = !artisan;

    if (artisan) {
      label.textContent = 'Profil public';
      title.textContent = businessName(artisan);
      const trades = specialties(artisan);
      count.textContent = trades.length ? trades.join(' · ') : 'Métier non renseigné';
      details.textContent = artisan.ville || 'Ville non renseignée';
      note.textContent = 'Profil partagé volontairement par l’entreprise. Les coordonnées directes ne sont pas publiées.';
      profileLink.href = profileUrl(artisan.id);
      profileLink.hidden = false;
      contactLink.href = contactUrl(artisan.id);
      contactLink.hidden = false;
      return;
    }

    label.textContent = 'Profils publics';
    title.textContent = group ? group.artisans[0].ville : 'Sélectionnez un artisan';
    count.textContent = group
      ? formatNumber(group.artisans.length) + ' entreprise' + (group.artisans.length === 1 ? '' : 's') + ' regroupée' + (group.artisans.length === 1 ? '' : 's')
      : formatNumber(state.artisans.length) + ' profil' + (state.artisans.length === 1 ? '' : 's') + ' dans le rayon';
    details.textContent = group
      ? 'Choisissez une entreprise dans la liste pour consulter sa fiche publique.'
      : 'Les marqueurs peuvent regrouper plusieurs entreprises au même emplacement approximatif.';
    note.textContent = 'Position estimée à partir de la ville. Aucun avis, certification ou état de disponibilité n’est affiché.';
  }

  function makeArtisanCard(artisan) {
    const card = document.createElement('article');
    card.className = 'map-artisan-card' + (artisan.id === state.selectedId ? ' is-selected' : '');

    const select = document.createElement('button');
    select.type = 'button';
    select.className = 'map-artisan-select';
    select.setAttribute('aria-pressed', artisan.id === state.selectedId ? 'true' : 'false');

    const name = document.createElement('span');
    name.className = 'map-zone-name';
    name.textContent = businessName(artisan);
    const meta = document.createElement('span');
    meta.className = 'map-zone-meta';
    const trades = specialties(artisan);
    meta.textContent = (trades.length ? trades.join(' · ') : 'Métier non renseigné') +
      (artisan.ville ? ' · ' + artisan.ville : '');
    select.appendChild(name);
    select.appendChild(meta);
    select.addEventListener('click', function () {
      state.selectedId = artisan.id;
      state.selectedGroup = null;
      updateSelection(artisan, null);
      render();
    });

    const link = document.createElement('a');
    link.className = 'map-artisan-link';
    link.href = profileUrl(artisan.id);
    link.textContent = 'Fiche';
    link.setAttribute('aria-label', 'Consulter la fiche publique de ' + businessName(artisan));

    card.appendChild(select);
    card.appendChild(link);
    return card;
  }

  function focusGroup(group) {
    state.selectedGroup = group.key;
    if (group.artisans.length === 1) {
      state.selectedId = group.artisans[0].id;
      updateSelection(group.artisans[0], null);
    } else {
      state.selectedId = null;
      updateSelection(null, group);
    }
    state.map.flyTo([group.lat, group.lon], Math.max(state.map.getZoom(), 10), { duration: .45 });
    render();
  }

  function renderTradeFilters() {
    const container = $('map-trade-filters');
    const unique = new Map();
    state.artisans.forEach(function (artisan) {
      specialties(artisan).forEach(function (specialty) {
        const key = normalize(specialty);
        if (key && !unique.has(key)) unique.set(key, specialty);
      });
    });
    if (state.trade && !unique.has(normalize(state.trade))) state.trade = '';
    container.replaceChildren();

    const options = [{ value: '', label: 'Tous les métiers' }]
      .concat(Array.from(unique.entries()).map(function (entry) {
        return { value: entry[1], label: entry[1] };
      }));
    options.forEach(function (option) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'map-filter-chip' + (normalize(option.value) === normalize(state.trade) ? ' is-active' : '');
      button.textContent = option.label;
      button.setAttribute('aria-pressed', normalize(option.value) === normalize(state.trade) ? 'true' : 'false');
      button.addEventListener('click', function () {
        state.trade = option.value;
        state.selectedId = null;
        state.selectedGroup = null;
        renderTradeFilters();
        render();
      });
      container.appendChild(button);
    });
    if (!unique.size) {
      const empty = document.createElement('span');
      empty.className = 'map-radius-help';
      empty.textContent = 'Aucun métier renseigné dans les profils publics de cette zone.';
      container.appendChild(empty);
    }
  }

  function render() {
    if (!state.map || !state.markerLayer) return;
    const list = $('map-zone-list');
    const visible = getVisibleArtisans();
    const groups = getArtisanGroups(visible);
    if (state.selectedGroup && !groups.some(function (group) { return group.key === state.selectedGroup; })) {
      state.selectedGroup = null;
    }
    state.markerLayer.clearLayers();
    list.replaceChildren();
    updateStats(visible);

    if (!visible.length) {
      const empty = document.createElement('div');
      empty.className = 'map-empty-list';
      empty.textContent = state.search || state.trade
        ? 'Aucun profil ne correspond à ces filtres dans le rayon choisi.'
        : 'Aucun artisan n’a partagé son profil public dans ce rayon.';
      list.appendChild(empty);
      state.selectedId = null;
      state.selectedGroup = null;
      updateSelection(null, null);
    } else {
      groups.forEach(function (group) {
        const count = group.artisans.length;
        const size = count > 1 ? Math.max(42, Math.min(56, 36 + Math.sqrt(count) * 3)) : 38;
        const icon = L.divIcon({
          className: 'map-artisan-marker',
          html: '<span class="map-artisan-marker-core' + (count > 1 ? ' is-cluster' : '') + '">' +
            (count > 1 ? formatNumber(count) : '<span aria-hidden="true">B</span>') + '</span>',
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2]
        });
        const cities = Array.from(new Set(group.artisans.map(function (artisan) { return artisan.ville; }).filter(Boolean)));
        const marker = L.marker([group.lat, group.lon], {
          icon: icon,
          title: (count > 1 ? formatNumber(count) + ' artisans — ' : '') + cities.join(', '),
          keyboard: true
        });
        marker.on('click', function () { focusGroup(group); });
        const tooltip = document.createElement('span');
        tooltip.textContent = cities.join(', ') || 'Artisans';
        marker.bindTooltip(tooltip, { direction: 'top', offset: [0, -size / 2] });
        state.markerLayer.addLayer(marker);
      });

      const selectedGroup = state.selectedGroup
        ? groups.find(function (group) { return group.key === state.selectedGroup; })
        : null;
      const listArtisans = selectedGroup ? selectedGroup.artisans : visible;
      listArtisans.forEach(function (artisan) { list.appendChild(makeArtisanCard(artisan)); });

      if (state.selectedId) {
        const selected = visible.find(function (artisan) { return artisan.id === state.selectedId; });
        if (selected) updateSelection(selected, null);
        else {
          state.selectedId = null;
          updateSelection(null, selectedGroup);
        }
      } else if (selectedGroup) {
        updateSelection(null, selectedGroup);
      } else {
        updateSelection(null, null);
      }
    }
    setStatus(
      state.loading ? 'Mise à jour des profils publics…' : 'Positions approximatives par ville.',
      state.loading ? 'loading' : 'info',
      false
    );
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
    if (shouldFetch) {
      clearTimeout(state.debounce);
      state.debounce = setTimeout(loadArtisans, 250);
    }
  }

  function setTileTheme() {
    if (!state.map) return;
    if (state.tileLayer) { state.map.removeLayer(state.tileLayer); state.tileLayer = null; }
    if (state.labelLayer) { state.map.removeLayer(state.labelLayer); state.labelLayer = null; }
    const dark = isDarkTheme();
    const accent = getComputedStyle(document.documentElement)
      .getPropertyValue(dark ? '--color-purple-luminous' : '--color-purple-primary').trim();
    state.radiusCircle.setStyle({ color: accent || '#7138D5' });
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
    state.markerLayer = L.layerGroup().addTo(state.map);
    state.radiusCircle = L.circle([state.center.lat, state.center.lon], {
      radius: state.radius * 1000,
      color: '#7138D5',
      weight: 2,
      opacity: .8,
      fillColor: '#7138D5',
      fillOpacity: .07,
      interactive: false
    }).addTo(state.map);
    setTileTheme();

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
    state.map.on('focus', function () { state.map.scrollWheelZoom.enable(); });
    state.map.on('blur', function () { state.map.scrollWheelZoom.disable(); });
  }

  async function loadArtisans() {
    state.loading = true;
    setStatus('Chargement des profils publics…', 'loading', false);
    const params = new URLSearchParams({
      lat: String(state.center.lat),
      lon: String(state.center.lon),
      rayon: String(state.radius)
    });
    try {
      const data = await API.get('/api/artisans/public/map?' + params.toString());
      state.artisans = Array.isArray(data.artisans) ? data.artisans.filter(function (artisan) {
        return Number.isInteger(Number(artisan.id)) &&
          Number.isFinite(Number(artisan.latitude)) &&
          Number.isFinite(Number(artisan.longitude));
      }).map(function (artisan) {
        return Object.assign({}, artisan, {
          id: Number(artisan.id),
          latitude: Number(artisan.latitude),
          longitude: Number(artisan.longitude)
        });
      }) : [];
      state.selectedId = null;
      state.selectedGroup = null;
      state.loading = false;
      renderTradeFilters();
      updateSelection(null, null);
      render();
    } catch (error) {
      state.loading = false;
      state.artisans = [];
      renderTradeFilters();
      render();
      setStatus(error.message || 'Impossible de charger les profils. Réessayez.', 'error', true);
      console.error('Erreur de chargement des profils publics.', error);
    }
  }

  function bindControls() {
    $('map-radius').addEventListener('input', function () {
      state.radius = Number(this.value);
      updateRadiusControls();
      clearTimeout(state.debounce);
      state.debounce = setTimeout(loadArtisans, 250);
    });
    $('map-reset').addEventListener('click', function () {
      state.radius = DEFAULT_RADIUS;
      updateRadiusControls();
      const target = L.latLng(state.userCenter.lat, state.userCenter.lon);
      state.map.setView(target, 6);
      updateCenter(target, true);
    });
    $('map-recenter').addEventListener('click', function () {
      const target = L.latLng(state.userCenter.lat, state.userCenter.lon);
      state.map.setView(target, Math.max(state.map.getZoom(), 6));
      updateCenter(target, true);
    });
    $('map-search').addEventListener('input', function () {
      state.search = this.value;
      state.selectedId = null;
      render();
    });
    $('map-retry').addEventListener('click', loadArtisans);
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
    const user = window.Session && Session.isLoggedIn() ? Session.getUser() : null;
    const latitude = user && (user.latitude != null ? Number(user.latitude) : Number(user.lat));
    const longitude = user && (user.longitude != null ? Number(user.longitude) : Number(user.lon));
    if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
      state.center = { lat: latitude, lon: longitude };
      state.userCenter = { lat: latitude, lon: longitude };
    }

    initMap();
    updateRadiusControls();
    bindControls();
    await loadArtisans();
    window.setTimeout(function () { state.map.invalidateSize({ pan: false }); }, 120);
  }

  document.addEventListener('DOMContentLoaded', init);
})();

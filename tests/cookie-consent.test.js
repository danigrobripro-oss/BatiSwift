const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const CONSENT_SOURCE = fs.readFileSync(path.join(ROOT, 'js', 'cookie-consent.js'), 'utf8');
const AUDIENCE_SOURCE = fs.readFileSync(path.join(ROOT, 'js', 'audience.js'), 'utf8');
const STORAGE_KEY = 'batiswift_cookie_consent';

class FakeEvent {
  constructor(type, options = {}) {
    this.type = type;
    this.detail = options.detail;
    this.key = options.key;
    this.target = options.target || null;
    this.defaultPrevented = false;
  }

  preventDefault() {
    this.defaultPrevented = true;
  }
}

class FakeElement {
  constructor(tagName, ownerDocument) {
    this.tagName = tagName.toUpperCase();
    this.ownerDocument = ownerDocument;
    this.id = '';
    this.children = [];
    this.parentNode = null;
    this.attributes = {};
    this.listeners = {};
    this.style = {};
    this.checked = false;
    this._innerHTML = '';
  }

  setAttribute(name, value) {
    this.attributes[name] = String(value);
    if (name === 'id') this.id = String(value);
  }

  getAttribute(name) {
    return Object.prototype.hasOwnProperty.call(this.attributes, name)
      ? this.attributes[name]
      : null;
  }

  addEventListener(type, callback) {
    if (!this.listeners[type]) this.listeners[type] = [];
    this.listeners[type].push(callback);
  }

  dispatchEvent(event) {
    if (!event.target) event.target = this;
    for (const callback of this.listeners[event.type] || []) callback(event);
    return !event.defaultPrevented;
  }

  click() {
    this.ownerDocument.activeElement = this;
    this.dispatchEvent(new FakeEvent('click'));
  }

  focus() {
    this.ownerDocument.activeElement = this;
  }

  appendChild(child) {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }

  removeChild(child) {
    const index = this.children.indexOf(child);
    if (index !== -1) this.children.splice(index, 1);
    child.parentNode = null;
    return child;
  }

  set innerHTML(html) {
    this._innerHTML = html;
    this.children = [];
    const tagPattern = /<(input|button|div|p)\b[^>]*\bid="([^"]+)"[^>]*>/g;
    let match;
    while ((match = tagPattern.exec(html)) !== null) {
      const element = new FakeElement(match[1], this.ownerDocument);
      element.setAttribute('id', match[2]);
      const styleMatch = match[0].match(/\sstyle="([^"]*)"/);
      if (styleMatch) element.style.cssText = styleMatch[1];
      if (match[1] === 'input') {
        element.checked = /\bchecked\b/.test(match[0]);
      }
      this.appendChild(element);
    }
  }

  get innerHTML() {
    return this._innerHTML;
  }
}

class FakeDocument {
  constructor() {
    this.readyState = 'complete';
    this.listeners = {};
    this.body = new FakeElement('body', this);
    this.activeElement = this.body;
  }

  createElement(tagName) {
    return new FakeElement(tagName, this);
  }

  getElementById(id) {
    function find(element) {
      if (element.id === id) return element;
      for (const child of element.children) {
        const found = find(child);
        if (found) return found;
      }
      return null;
    }
    return find(this.body);
  }

  addEventListener(type, callback) {
    if (!this.listeners[type]) this.listeners[type] = [];
    this.listeners[type].push(callback);
  }

  dispatchEvent(event) {
    if (!event.target) event.target = this;
    for (const callback of this.listeners[event.type] || []) callback(event);
    return !event.defaultPrevented;
  }
}

function makeStorage(initialValue) {
  const values = new Map();
  if (initialValue !== undefined) {
    values.set(STORAGE_KEY, typeof initialValue === 'string' ? initialValue : JSON.stringify(initialValue));
  }
  return {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    },
    removeItem(key) {
      values.delete(key);
    },
  };
}

class FakeAbortController {
  constructor() {
    this.signal = { aborted: false };
  }

  abort() {
    this.signal.aborted = true;
  }
}

function makeContext({ initialConsent, fetchImpl } = {}) {
  const document = new FakeDocument();
  const localStorage = makeStorage(initialConsent);
  const fetchCalls = [];
  const intervals = new Map();
  let nextInterval = 1;
  const context = {
    console,
    document,
    localStorage,
    CustomEvent: FakeEvent,
    AbortController: FakeAbortController,
    Date,
    Promise,
    location: { pathname: '/index.html' },
    fetch(url, options) {
      fetchCalls.push({ url, options });
      return fetchImpl ? fetchImpl(url, options) : Promise.resolve({ ok: true });
    },
    setInterval(callback) {
      const id = nextInterval++;
      intervals.set(id, callback);
      return id;
    },
    clearInterval(id) {
      intervals.delete(id);
    },
  };
  context.window = context;
  context.windowListeners = {};
  context.addEventListener = (type, callback) => {
    if (!context.windowListeners[type]) context.windowListeners[type] = [];
    context.windowListeners[type].push(callback);
  };
  vm.createContext(context);
  return { context, document, localStorage, fetchCalls, intervals };
}

function loadConsent(context) {
  vm.runInContext(CONSENT_SOURCE, context);
}

function loadAudience(context) {
  vm.runInContext(AUDIENCE_SOURCE, context);
}

function storedConsent(localStorage) {
  return JSON.parse(localStorage.getItem(STORAGE_KEY));
}

function click(document, id) {
  const element = document.getElementById(id);
  assert.ok(element, `élément #${id} introuvable`);
  element.click();
}

async function flushPromises() {
  await Promise.resolve();
  await Promise.resolve();
}

test('accepter enregistre les catégories, la version et la date', () => {
  const { context, document, localStorage } = makeContext();
  loadConsent(context);
  assert.equal(context.isCookieConsented('audience'), false);
  assert.equal(context.isCookieConsented('essential'), true);
  click(document, 'cookie-accept');
  const consent = storedConsent(localStorage);
  assert.equal(consent.essential, true);
  assert.equal(consent.audience, true);
  assert.equal(consent.version, '1.0');
  assert.ok(!Number.isNaN(Date.parse(consent.date)));
  assert.equal(document.getElementById('batiswift-cookie-banner'), null);
});

test('refuser enregistre un choix explicite sans audience', () => {
  const { context, document, localStorage } = makeContext();
  loadConsent(context);
  click(document, 'cookie-refuse');
  const consent = storedConsent(localStorage);
  assert.equal(consent.audience, false);
  assert.equal(consent.version, '1.0');
  assert.ok(consent.date);
  assert.equal(context.isCookieConsented('audience'), false);
});

test('personnaliser permet de modifier puis de retirer le choix', () => {
  const { context, document, localStorage } = makeContext();
  loadConsent(context);
  document.getElementById('cookie-audience').checked = true;
  click(document, 'cookie-customize');
  assert.equal(storedConsent(localStorage).audience, true);

  context.openCookieSettings();
  assert.equal(document.getElementById('cookie-audience').checked, true);
  document.getElementById('cookie-audience').checked = false;
  click(document, 'cookie-customize');
  assert.equal(storedConsent(localStorage).audience, false);
  assert.equal(context.isCookieConsented('audience'), false);
});

test('les anciennes préférences restent lisibles et modifiables', () => {
  const { context, document } = makeContext({ initialConsent: { essential: true, audience: true } });
  loadConsent(context);
  assert.equal(context.isCookieConsented('audience'), true);
  assert.equal(document.getElementById('batiswift-cookie-banner'), null);
  context.openCookieSettings();
  assert.equal(document.getElementById('cookie-audience').checked, true);
  assert.ok(document.getElementById('cookie-close'));
  click(document, 'cookie-close');
  assert.equal(document.getElementById('batiswift-cookie-banner'), null);
});

test('le bandeau est accessible et les actions accepter/refuser sont équivalentes', () => {
  const { context, document } = makeContext();
  loadConsent(context);
  const banner = document.getElementById('batiswift-cookie-banner');
  assert.equal(banner.getAttribute('role'), 'dialog');
  assert.equal(banner.getAttribute('aria-labelledby'), 'batiswift-cookie-title');
  assert.equal(
    document.getElementById('cookie-accept').style.cssText,
    document.getElementById('cookie-refuse').style.cssText,
  );
  context.openCookieSettings();
  assert.equal(document.activeElement.id, 'cookie-accept');
  const openBanner = document.getElementById('batiswift-cookie-banner');
  openBanner.dispatchEvent(new FakeEvent('keydown', { key: 'Escape' }));
  assert.equal(document.getElementById('batiswift-cookie-banner'), null);
});

test('aucune audience n’est envoyée avant consentement et le retrait vide la file', async () => {
  const { context, document, fetchCalls } = makeContext();
  loadConsent(context);
  loadAudience(context);
  assert.equal(context.BatiSwiftAudience.enabled(), false);
  assert.equal(fetchCalls.length, 0);

  click(document, 'cookie-accept');
  assert.equal(context.BatiSwiftAudience.enabled(), true);
  context.BatiSwiftAudience.track('click_cta');
  context.openCookieSettings();
  click(document, 'cookie-refuse');
  assert.equal(context.BatiSwiftAudience.enabled(), false);

  context.openCookieSettings();
  click(document, 'cookie-accept');
  context.BatiSwiftAudience.flush();
  assert.equal(fetchCalls.length, 1);
  const payload = JSON.parse(fetchCalls[0].options.body);
  assert.deepEqual(payload.events.map((event) => event.t), ['pageview']);
  await flushPromises();
});

test('le retrait annule la requête audience en cours', async () => {
  let rejectRequest;
  const { context, document, fetchCalls } = makeContext({
    fetchImpl: () => new Promise((resolve, reject) => {
      rejectRequest = reject;
    }),
  });
  loadConsent(context);
  loadAudience(context);
  click(document, 'cookie-accept');
  context.BatiSwiftAudience.flush();
  assert.equal(fetchCalls.length, 1);
  const signal = fetchCalls[0].options.signal;
  context.openCookieSettings();
  click(document, 'cookie-refuse');
  assert.equal(signal.aborted, true);
  assert.equal(context.BatiSwiftAudience.enabled(), false);
  rejectRequest(new Error('aborted'));
  await flushPromises();
});

test('une ancienne préférence acceptée active l’audience au chargement', async () => {
  const { context, fetchCalls } = makeContext({ initialConsent: { essential: true, audience: true } });
  loadConsent(context);
  loadAudience(context);
  assert.equal(context.BatiSwiftAudience.enabled(), true);
  context.BatiSwiftAudience.flush();
  assert.equal(fetchCalls.length, 1);
  await flushPromises();
});

test('les lots audience envoyés restent limités à 20 événements', async () => {
  const { context, fetchCalls } = makeContext({ initialConsent: { essential: true, audience: true } });
  loadConsent(context);
  loadAudience(context);
  for (let i = 0; i < 25; i += 1) {
    context.BatiSwiftAudience.track('click_cta');
  }
  await flushPromises();
  assert.ok(fetchCalls.length >= 1);
  for (const call of fetchCalls) {
    const payload = JSON.parse(call.options.body);
    assert.ok(payload.events.length <= 20, `lot trop grand: ${payload.events.length}`);
  }
  context.BatiSwiftAudience.flush();
  await flushPromises();
  for (const call of fetchCalls) {
    const payload = JSON.parse(call.options.body);
    assert.ok(payload.events.length <= 20, `lot trop grand: ${payload.events.length}`);
  }
});

test('l’audience utilise CONFIG.API_URL et n’envoie aucun credential ni jeton', async () => {
  const { context, fetchCalls } = makeContext({ initialConsent: { essential: true, audience: true } });
  context.CONFIG = { API_URL: 'https://agent-btp.onrender.com/' };
  loadConsent(context);
  loadAudience(context);
  context.BatiSwiftAudience.flush();
  await flushPromises();
  assert.equal(fetchCalls.length, 1);
  assert.equal(fetchCalls[0].url, 'https://agent-btp.onrender.com/api/audience');
  assert.equal(fetchCalls[0].options.credentials, 'omit');
  assert.equal(fetchCalls[0].options.headers.Authorization, undefined);
  assert.equal(Object.prototype.hasOwnProperty.call(JSON.parse(fetchCalls[0].options.body), '_submit_token'), false);
});

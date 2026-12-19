window.BatiSwiftLogos={"standard":{"viewBox":"0 0 693 701","base":[["M197.411118,607.401733 C212.396896,592.946777 226.939560,578.531372 241.937256,564.606079 C252.557343,554.745361 257.019318,544.179810 252.177155,529.419556 C246.843155,513.159973 243.059418,496.348450 239.372726,479.607239 C236.948074,468.596893 231.344254,462.225922 220.107224,459.566742 C202.617844,455.427948 185.277237,450.551422 168.089844,445.282196 C155.777802,441.507599 146.115067,443.611481 136.959442,453.173431 C113.343811,477.837280 89.081017,501.881409 65.079285,526.175598 C59.803768,531.515442 57.464722,530.970398 55.285671,523.963318 C49.477322,505.285706 49.764767,486.200775 51.611031,467.051819 C53.162868,450.956512 57.599804,435.368958 65.058411,421.274323 C72.163803,407.847137 80.995354,395.085236 90.620293,383.298401 C104.585625,366.196259 122.318893,353.418549 142.694717,344.624268 C159.483582,337.378113 176.849335,332.276947 195.312317,332.064178 C209.307495,331.902893 223.307190,331.911224 237.302643,332.057709 C251.943924,332.210907 264.896942,327.742310 277.257690,319.890289 C295.903351,308.045929 311.302826,292.737457 326.243652,276.798981 C329.312256,273.525452 332.474762,270.339905 335.540710,267.063934 C344.406982,257.590271 353.176697,248.024811 362.139954,238.644135 C364.698120,235.966873 367.787140,233.796844 370.632721,231.394211 C371.165771,231.682999 371.698822,231.971786 372.231873,232.260559 C372.033051,234.013428 372.154633,235.879059 371.583740,237.500977 C367.663513,248.638947 363.502045,259.692200 359.602295,270.837128 C353.720154,287.647614 352.770294,305.356995 349.926086,322.753357 C346.420624,344.194458 345.772949,365.618500 348.199615,386.955444 C350.410797,406.397552 353.704224,425.874023 358.515900,444.828827 C367.480957,480.145233 366.305023,514.468933 354.538086,549.001282 C346.469757,572.679382 332.431549,591.836121 314.127594,607.961609 C298.277527,621.925293 279.987732,632.180969 259.783997,638.931763 C240.943924,645.226990 221.733109,649.246521 201.870972,647.741699 C191.841507,646.981812 181.878632,644.602600 172.048050,642.270874 C167.134705,641.105408 166.841751,638.919006 170.369507,635.227478 C179.223999,625.962097 188.222031,616.833923 197.411118,607.401733 z","#2C1B37"]],"arrow":[["M393.167664,222.135361 C395.836517,216.346741 398.299530,210.879730 400.886688,205.472107 C402.713867,201.652969 401.828064,199.600952 397.687042,197.932022 C371.438080,187.353119 345.283661,176.539017 319.130066,165.725204 C317.242554,164.944763 315.608429,163.551605 313.856476,162.443344 C313.844757,161.916824 313.833008,161.390289 313.821289,160.863770 C317.229431,159.551041 320.562012,157.976562 324.057678,156.966873 C352.697083,148.694702 381.322418,140.368225 410.038605,132.368973 C446.290100,122.270676 482.635071,112.508537 518.916992,102.518913 C545.072021,95.317589 571.193542,87.994682 597.321899,80.696877 C604.207703,78.773628 611.004883,76.496323 617.952576,74.843231 C622.967957,73.649902 623.989197,75.065216 622.519165,80.126289 C611.607910,117.691093 600.536133,155.210022 589.808777,192.827225 C579.903259,227.562531 570.469543,262.432159 560.628113,297.186035 C552.963867,324.251465 545.015015,351.236572 537.094116,378.228424 C536.680847,379.636414 535.343628,380.773224 534.436646,382.036316 C533.194336,380.848877 531.400269,379.889954 530.798584,378.437195 C526.595764,368.289734 522.621338,358.047333 518.609131,347.821472 C512.529846,332.327362 506.569031,316.785889 500.366760,301.341309 C498.244965,296.057739 496.229919,295.575500 491.793060,299.283600 C487.721344,302.686523 484.038361,306.560974 480.245728,310.290283 C457.331512,332.821869 434.296814,355.233307 411.585815,377.968109 C398.506958,391.060669 386.558197,405.158081 376.635284,420.885620 C375.511597,422.666687 373.239960,423.723511 371.500641,425.116180 C370.167511,423.183594 367.908875,421.366638 367.650604,419.299713 C365.897430,405.269684 363.767761,391.215027 363.271515,377.115112 C362.350586,350.946106 363.755157,324.846710 368.990814,299.066650 C374.345795,272.698822 382.487366,247.220078 393.167664,222.135361 z","#2C1B38"]],"mark":[]}};

(function () {
  "use strict";
  var current = null;
  var officialProLogo = null;
  var officialProLogoPromise = null;
  function loadOfficialProLogo() {
    if (officialProLogo) return Promise.resolve(officialProLogo);
    if (!officialProLogoPromise) {
      officialProLogoPromise = fetch("/assets/logo-pro.svg", { cache: "force-cache" }).then(function (response) {
        if (!response.ok) throw new Error("logo-pro.svg unavailable");
        return response.text();
      }).then(function (source) {
        var doc = new DOMParser().parseFromString(source, "image/svg+xml");
        var svg = doc.documentElement;
        var paths = Array.prototype.filter.call(svg.children, function (node) { return node.localName === "path"; });
        if (svg.localName !== "svg" || paths.length !== 3 || !paths[2].id || paths[2].id !== "pro") {
          throw new Error("logo-pro.svg has an unexpected path structure");
        }
        officialProLogo = {
          viewBox: svg.getAttribute("viewBox"),
          base: [[paths[0].getAttribute("d"), paths[0].getAttribute("fill"), paths[0].getAttribute("fill-rule"), paths[0].getAttribute("opacity"), paths[0].getAttribute("stroke")]],
          arrow: [[paths[1].getAttribute("d"), paths[1].getAttribute("fill"), paths[1].getAttribute("fill-rule"), paths[1].getAttribute("opacity"), paths[1].getAttribute("stroke")]],
          mark: [[paths[2].getAttribute("d"), paths[2].getAttribute("fill"), paths[2].getAttribute("fill-rule"), paths[2].getAttribute("opacity"), paths[2].getAttribute("stroke")]]
        };
        return officialProLogo;
      }).catch(function (error) {
        officialProLogoPromise = null;
        throw error;
      });
    }
    return officialProLogoPromise;
  }
  function seen(key, write) {
    try { if (write) sessionStorage.setItem(key, "1"); return sessionStorage.getItem(key) === "1"; }
    catch (e) { return false; }
  }
  function play(options) {
    var o = Object.assign({ variant: "standard", duration: 2900, force: false, once: true,
      storageKey: "batiswift:welcome", reducedMotion: false }, options);
    if (current) return current.done;
    if (o.variant === "pro" && !o.logo) {
      return loadOfficialProLogo().then(function (logo) {
        return play(Object.assign({}, o, { logo: logo }));
      }).catch(function (error) {
        console.warn("[BatiSwiftWelcome] Official Pro logo could not be loaded", error);
        return "logo-unavailable";
      });
    }
    var off = document.documentElement.dataset.bsw === "off" || /[?&]intro=off\b/.test(location.search);
    if (!o.force && (off || (o.once && seen(o.storageKey + ":" + o.variant)))) return Promise.resolve("skipped");
    var el, timer, observer, locked = [], saved = [], finish;
    var lastFocus = document.activeElement;
    var total = 2900;
    var done = new Promise(function (resolve) { finish = resolve; });
    function close(reason) {
      if (!current) return;
      current = null;
      clearTimeout(timer);
      document.removeEventListener("keydown", onKey);
      try {
        if (observer) observer.disconnect();
        locked.forEach(function (n) { n.inert = false; });
        saved.forEach(function (s) { s[0].style.setProperty("overflow", s[1], s[2]); });
        if (el) el.remove();
        if (lastFocus && lastFocus !== document.body && lastFocus.isConnected) lastFocus.focus({ preventScroll: true });
      } catch (e) { console.warn("[BatiSwiftWelcome]", e); if (el) el.remove(); }
      finish(reason || "skipped");
    }
    function onKey(e) { if (e.key === "Escape") close(); }
    current = { close: close, done: done };
    try {
      var logo = o.logo || window.BatiSwiftLogos[o.variant];
      var group = function (part) {
        return '<g class="bsw-' + part + '">' + logo[part].map(function (p) {
          return '<path d="' + p[0] + '" fill="' + p[1] + '"' +
            (p[2] ? ' fill-rule="' + p[2] + '"' : '') +
            (p[3] ? ' opacity="' + p[3] + '"' : '') +
            (p[4] ? ' stroke="' + p[4] + '"' : '') + '/>';
        }).join("") + "</g>";
      };
      el = document.createElement("div");
      el.className = "bsw" + (o.reducedMotion ? " bsw-reduced" : "");
      // Étapes 1-7 identiques ; la variante avec « PRO » ajoute l'étape 8 avant la sortie
      var k = o.duration / 2900, pro = logo.mark.length > 0;
      total = (pro ? 4120 : 2900) * k;
      if (!o.reducedMotion) {
        el.style.setProperty("--bsw-duration", o.duration + "ms");
        el.style.setProperty("--bsw-fade-delay", total - 350 * k + "ms");
        el.style.setProperty("--bsw-fade", 350 * k + "ms");
        el.style.setProperty("--bsw-total", total - 350 * k + "ms");
        el.style.setProperty("--bsw-mark-delay", 2670 * k + "ms");
        el.style.setProperty("--bsw-mark", 600 * k + "ms");
      }
      el.innerHTML = '<div class="bsw-frame" aria-hidden="true"><b></b><b></b><b></b><b></b></div><svg class="bsw-logo" viewBox="' + logo.viewBox + '" role="img" aria-label="' +
        (o.variant === "pro" ? "BâtiSwift Pro" : "BâtiSwift") + '">' + group("base") + group("arrow") + group("mark") +
        '</svg><div class="bsw-bar" aria-hidden="true"><i></i></div>';
      el.tabIndex = -1;
      el.addEventListener("animationend", function (e) { if (e.target === el) close("completed"); });
      var lock = function () {
        Array.prototype.forEach.call(document.body.children, function (n) {
          if (n !== el && !n.inert && n.tagName !== "SCRIPT" && !n.classList.contains("bsl")) { n.inert = true; locked.push(n); }
        });
      };
      document.body.appendChild(el);
      // Feuille de style absente : on abandonne plutôt que d'afficher une intro cassée
      if (getComputedStyle(el).position !== "fixed") throw new Error("animation.css non chargée");
      lock();
      observer = new MutationObserver(lock); // contenu ajouté pendant l'intro
      observer.observe(document.body, { childList: true });
      [document.documentElement, document.body].forEach(function (n) {
        saved.push([n, n.style.getPropertyValue("overflow"), n.style.getPropertyPriority("overflow")]);
        n.style.setProperty("overflow", "hidden", "important");
      });
      ["wheel", "touchmove"].forEach(function (t) {
        el.addEventListener(t, function (e) { e.preventDefault(); }, { passive: false });
      });
      el.focus({ preventScroll: true });
      document.addEventListener("keydown", onKey);
      // Filet de sécurité : l'interface est toujours libérée
      timer = setTimeout(function () { close("timeout"); }, (o.reducedMotion ? 900 : total) + 600);
      seen(o.storageKey + ":" + o.variant, true);
    } catch (err) {
      console.warn("[BatiSwiftWelcome]", err);
      close("error");
    }
    return done;
  }
  window.BatiSwiftWelcome = { play: play, skip: function () { if (current) current.close(); } };
})();

(function () {
  "use strict";
  var VB = "277.1 29.3 440.2 440.2", D = "M393.167664,222.135361 C395.836517,216.346741 398.299530,210.879730 400.886688,205.472107 C402.713867,201.652969 401.828064,199.600952 397.687042,197.932022 C371.438080,187.353119 345.283661,176.539017 319.130066,165.725204 C317.242554,164.944763 315.608429,163.551605 313.856476,162.443344 C313.844757,161.916824 313.833008,161.390289 313.821289,160.863770 C317.229431,159.551041 320.562012,157.976562 324.057678,156.966873 C352.697083,148.694702 381.322418,140.368225 410.038605,132.368973 C446.290100,122.270676 482.635071,112.508537 518.916992,102.518913 C545.072021,95.317589 571.193542,87.994682 597.321899,80.696877 C604.207703,78.773628 611.004883,76.496323 617.952576,74.843231 C622.967957,73.649902 623.989197,75.065216 622.519165,80.126289 C611.607910,117.691093 600.536133,155.210022 589.808777,192.827225 C579.903259,227.562531 570.469543,262.432159 560.628113,297.186035 C552.963867,324.251465 545.015015,351.236572 537.094116,378.228424 C536.680847,379.636414 535.343628,380.773224 534.436646,382.036316 C533.194336,380.848877 531.400269,379.889954 530.798584,378.437195 C526.595764,368.289734 522.621338,358.047333 518.609131,347.821472 C512.529846,332.327362 506.569031,316.785889 500.366760,301.341309 C498.244965,296.057739 496.229919,295.575500 491.793060,299.283600 C487.721344,302.686523 484.038361,306.560974 480.245728,310.290283 C457.331512,332.821869 434.296814,355.233307 411.585815,377.968109 C398.506958,391.060669 386.558197,405.158081 376.635284,420.885620 C375.511597,422.666687 373.239960,423.723511 371.500641,425.116180 C370.167511,423.183594 367.908875,421.366638 367.650604,419.299713 C365.897430,405.269684 363.767761,391.215027 363.271515,377.115112 C362.350586,350.946106 363.755157,324.846710 368.990814,299.066650 C374.345795,272.698822 382.487366,247.220078 393.167664,222.135361 z";
  var page = null, pageCount = 0, locked = [], lastFocus = null, locals = new Map();

  function escHtml(s) {
    return String(s || "").replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function icon(variant) {
    var span = document.createElement("span");
    span.className = "bsl-arrow" + (variant ? " bsl-arrow--" + variant : "");
    span.setAttribute("aria-hidden", "true");
    span.innerHTML = '<svg viewBox="' + VB + '" focusable="false"><path fill="currentColor" d="' + D + '"/></svg>';
    return span;
  }
  function inlineHtml(label) {
    var html = '<span class="bsl-inline"><span class="bsl-arrow bsl-arrow--inline" aria-hidden="true"><svg viewBox="' + VB + '" focusable="false"><path fill="currentColor" d="' + D + '"/></svg></span>';
    if (label) html += '<span>' + escHtml(label) + '</span>';
    html += '</span>';
    return html;
  }
  function inline(label) {
    var wrapEl = document.createElement("span");
    wrapEl.className = "bsl-inline";
    wrapEl.appendChild(icon("inline"));
    if (label) {
      var txt = document.createElement("span");
      txt.textContent = label;
      wrapEl.appendChild(txt);
    }
    return wrapEl;
  }
  function block(label) {
    var row = document.createElement("div");
    row.className = "bsl-loading-row";
    row.setAttribute("role", "status");
    row.appendChild(icon("md"));
    if (label) {
      var txt = document.createElement("span");
      txt.textContent = label;
      row.appendChild(txt);
    }
    return row;
  }
  function build(kind, label) {
    var el = document.createElement("div"), text = document.createElement("span");
    el.className = "bsl bsl-" + kind;
    el.setAttribute("role", "status");
    text.className = "bsl-text";
    el.append(icon(), text);
    setTimeout(function () { text.textContent = label; }, 30);
    return el;
  }
  // Un indicateur : apparition différée, durée visible minimale, fondu de sortie
  function indicator(host, kind, o) {
    var el = null, shownAt = 0;
    function mount() {
      if (el) return;
      el = build(kind, o.label);
      shownAt = Date.now();
      host.appendChild(el);
      if (kind === "page") lock(el);
    }
    var wait = o.delay > 0 ? setTimeout(mount, o.delay) : (mount(), null);
    return function close(now) {
      if (wait) clearTimeout(wait);
      if (!el) return;
      var node = el; el = null;
      var remaining = now ? 0 : Math.max(0, o.min - (Date.now() - shownAt));
      setTimeout(function () {
        if (kind === "page") unlock();
        node.classList.add("bsl-out");
        setTimeout(function () { node.remove(); }, 180);
      }, remaining);
    };
  }
  function lock(el) {
    lastFocus = document.activeElement;
    Array.prototype.forEach.call(document.body.children, function (n) {
      if (n !== el && !n.inert && n.tagName !== "SCRIPT") { n.inert = true; locked.push(n); }
    });
  }
  function unlock() {
    locked.forEach(function (n) { n.inert = false; });
    locked = [];
    if (lastFocus && lastFocus.isConnected && document.activeElement === document.body) lastFocus.focus();
  }
  function options(o) {
    return Object.assign({ label: "Chargement en cours", delay: 150, min: 300, timeout: 30000 }, o);
  }
  // Chaque appel reçoit un jeton ; l'indicateur disparaît quand tous sont libérés
  function token(o, release) {
    var open = true;
    var timer = o.timeout > 0 ? setTimeout(function () { hide(); if (o.onTimeout) o.onTimeout(); }, o.timeout) : null;
    function hide(now) {
      if (!open) return;
      open = false; clearTimeout(timer); release(now);
    }
    return { hide: function () { hide(false); }, abort: function () { hide(true); } };
  }
  var tokens = new Set();
  function track(handle) { tokens.add(handle); return handle; }

  function show(opts) {
    var o = options(opts);
    if (!pageCount++) page = indicator(document.body, "page", o);
    var h = track(token(o, function (now) {
      tokens.delete(h);
      if (!--pageCount) { page(now); page = null; }
    }));
    return h;
  }
  function local(target, opts) {
    var host = typeof target === "string" ? document.querySelector(target) : target;
    if (!host) return { hide: function () {}, abort: function () {} };
    var o = options(opts), s = locals.get(host);
    if (!s) {
      s = { count: 0, busy: host.getAttribute("aria-busy"), positioned: getComputedStyle(host).position === "static" };
      if (s.positioned) host.classList.add("bsl-host");
      host.setAttribute("aria-busy", "true");
      s.close = indicator(host, "local", o);
      locals.set(host, s);
    }
    s.count++;
    var h = track(token(o, function (now) {
      tokens.delete(h);
      if (--s.count) return;
      s.close(now); locals.delete(host);
      if (s.busy === null) host.removeAttribute("aria-busy"); else host.setAttribute("aria-busy", s.busy);
      if (s.positioned) setTimeout(function () { if (!locals.has(host)) host.classList.remove("bsl-host"); }, o.min + 200);
    }));
    return h;
  }
  // wrap(promesse | fonction, { target }) : se ferme en cas de succès comme d'échec
  function wrap(task, opts) {
    var h = opts && opts.target ? local(opts.target, opts) : show(opts);
    return new Promise(function (resolve) { resolve(typeof task === "function" ? task() : task); }).finally(h.hide);
  }
  function reset() { Array.from(tokens).forEach(function (h) { h.abort(); }); }
  window.addEventListener("pageshow", function (e) { if (e.persisted) reset(); });
  window.BatiSwiftLoader = { show: show, local: local, wrap: wrap, reset: reset, icon: icon, inline: inline, inlineHtml: inlineHtml, block: block };
})();

(function () {
  "use strict";
  var pro = /(?:^|\/)app-ai(?:\/|$)/.test(location.pathname);
  function start() {
    var pl = document.getElementById("page-loader");
    if (pl && pl.querySelector(".spinner, .loader-spinner")) {
      pl.replaceChildren(window.BatiSwiftLoader.icon());
    }
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var variant = pro ? "pro" : "standard";
    window.BatiSwiftWelcome.play({ variant: variant });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
  document.addEventListener("click", function (event) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    var link = event.target.closest && event.target.closest("a[href]");
    if (!link || link.hasAttribute("download") || (link.target && link.target !== "_self")) return;
    var destination;
    try { destination = new URL(link.href, location.href); } catch (_) { return; }
    if (destination.origin !== location.origin || destination.href === location.href || (destination.pathname === location.pathname && destination.search === location.search && destination.hash)) return;
    // Laisser les autres gestionnaires synchrones annuler le clic avant d'afficher le voile.
    Promise.resolve().then(function () {
      if (!event.defaultPrevented && !event.button && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
        window.BatiSwiftLoader.show({ delay: 0, min: 300, timeout: 30000 });
      }
    });
  });
})();

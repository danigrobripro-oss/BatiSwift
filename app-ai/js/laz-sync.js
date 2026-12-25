/**
 * BâtiSwift AI — laz-sync.js
 * Helpers purs pour la synchronisation Laz par module (chantier 3 :
 * /api/pro/v1/laz/modules et /api/pro/v1/laz/sync/<module>, lecture seule).
 *
 * Aucune dépendance DOM : utilisable dans le navigateur (global LazSync,
 * chargé avant pro-agent.js) et dans Node (module.exports) pour les tests
 * `node --test tests/laz-sync.test.js`.
 */
const LazSync = (() => {
  // Centimes Pro -> affichage EUR (ex. 12550 -> "125,50 €").
  function formatCents(cents) {
    if (typeof cents !== 'number' || !Number.isFinite(cents)) return '';
    return `${(cents / 100).toFixed(2).replace('.', ',')} €`;
  }

  // Résume une réponse /api/pro/v1/laz/sync/<module> en lignes lisibles.
  function summarizeSync(data) {
    if (!data || !data.data || typeof data.data !== 'object') return [];
    return Object.entries(data.data).map(([name, payload]) => ({
      name,
      count: payload && typeof payload.count === 'number'
        ? payload.count
        : (payload ? 1 : 0),
    }));
  }

  // Retrouve un module dans la liste /api/pro/v1/laz/modules.
  function findModule(modules, key) {
    return (Array.isArray(modules) ? modules : [])
      .find((item) => item && item.key === key) || null;
  }

  // Un module est synchronisable s'il est disponible ET qu'au moins un
  // read est accordé par les scopes de la connexion Laz.
  // Les modules signalés indisponibles (documents : pas d'API Laz
  // documents) ne sont jamais synchronisables.
  function isSynchronizable(module) {
    if (!module || module.available === false) return false;
    return (Array.isArray(module.reads) ? module.reads : [])
      .some((read) => read && read.granted);
  }

  // Liste les couples (champ, centimes) d'un résultat de synchro pour
  // l'affichage des montants convertis.
  function moneyEntries(data) {
    const entries = [];
    const payload = (data && data.data) || {};
    for (const value of Object.values(payload)) {
      for (const item of (value && value.items) || []) {
        if (!item || typeof item !== 'object') continue;
        for (const [field, cents] of Object.entries(item)) {
          if (field.endsWith('_cents') && typeof cents === 'number') {
            entries.push({ field: field.slice(0, -'_cents'.length), cents });
          }
        }
      }
    }
    return entries;
  }

  return { formatCents, summarizeSync, findModule, isSynchronizable, moneyEntries };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = LazSync;
}

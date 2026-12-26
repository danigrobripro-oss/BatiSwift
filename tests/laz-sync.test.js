/**
 * Tests unitaires de app-ai/js/laz-sync.js (BâtiSwift frontend).
 *
 * Exécution : node --test tests/laz-sync.test.js
 */
const test = require('node:test');
const assert = require('node:assert');
const LazSync = require('../app-ai/js/laz-sync.js');

test('formatCents convertit les centimes Pro en EUR', () => {
  assert.strictEqual(LazSync.formatCents(12550), '125,50 €');
  assert.strictEqual(LazSync.formatCents(125050), '1250,50 €');
  assert.strictEqual(LazSync.formatCents(0), '0,00 €');
});

test('formatCents retourne une chaîne vide pour une valeur invalide', () => {
  assert.strictEqual(LazSync.formatCents(null), '');
  assert.strictEqual(LazSync.formatCents(undefined), '');
  assert.strictEqual(LazSync.formatCents(NaN), '');
  assert.strictEqual(LazSync.formatCents('12550'), '');
});

test('summarizeSync résume les lectures d\'une réponse de synchro', () => {
  const data = {
    ok: true,
    data: {
      quotes: { count: 2, items: [{}, {}] },
      dashboard: { count: 1, items: [{}] },
    },
  };
  assert.deepStrictEqual(LazSync.summarizeSync(data), [
    { name: 'quotes', count: 2 },
    { name: 'dashboard', count: 1 },
  ]);
});

test('summarizeSync gère les réponses vides ou invalides', () => {
  assert.deepStrictEqual(LazSync.summarizeSync(null), []);
  assert.deepStrictEqual(LazSync.summarizeSync({}), []);
  assert.deepStrictEqual(LazSync.summarizeSync({ data: null }), []);
});

test('findModule retrouve un module par sa clé', () => {
  const modules = [{ key: 'devis' }, { key: 'documents', available: false }];
  assert.deepStrictEqual(LazSync.findModule(modules, 'devis'), { key: 'devis' });
  assert.strictEqual(LazSync.findModule(modules, 'inconnu'), null);
  assert.strictEqual(LazSync.findModule(null, 'devis'), null);
});

test('isSynchronizable exclut les modules signalés indisponibles', () => {
  // documents : pas d'API Laz documents -> jamais synchronisable.
  assert.strictEqual(LazSync.isSynchronizable({ key: 'documents', available: false }), false);
  assert.strictEqual(LazSync.isSynchronizable(null), false);
  // Disponible mais aucun scope accorded -> non synchronisable.
  assert.strictEqual(LazSync.isSynchronizable({
    key: 'achats', available: true, reads: [{ name: 'purchases', granted: false }],
  }), false);
  // Disponible avec au moins un scope accorded -> synchronisable.
  assert.strictEqual(LazSync.isSynchronizable({
    key: 'devis', available: true, reads: [{ name: 'quotes', granted: true }],
  }), true);
});

test('moneyEntries liste les champs convertis en centimes', () => {
  const data = {
    data: {
      quotes: {
        count: 1,
        items: [{
          total_ht: '1250.50',
          total_ht_cents: 125050,
          qty: '10',
          lines: [{ unit_price: '125.50', unit_price_cents: 12550 }],
        }],
      },
    },
  };
  // Seuls les champs _cents de premier niveau sont listés (les lignes
  // imbriquées ne sont pas parcourues : affichage synthetic simple).
  assert.deepStrictEqual(LazSync.moneyEntries(data), [
    { field: 'total_ht', cents: 125050 },
  ]);
});

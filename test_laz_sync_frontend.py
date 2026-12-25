"""Vérifications statiques du câblage frontend de la synchro Laz par module.

Complète tests/laz-sync.test.js (helpers purs, node --test) en vérifiant que
la page Pro et le contrôleur câblent bien les nouvelles routes de lecture
(/api/pro/v1/laz/modules, /api/pro/v1/laz/sync/<module>) et que le module
« documents » n'y est jamais présenté comme synchronisable (aucune API Laz
documents n'existe).
"""

from pathlib import Path


ROOT = Path(__file__).resolve().parent
INDEX = ROOT / "app-ai" / "index.html"
PRO_AGENT_JS = ROOT / "app-ai" / "js" / "pro-agent.js"
LAZ_SYNC_JS = ROOT / "app-ai" / "js" / "laz-sync.js"


def test_index_loads_laz_sync_helpers_before_pro_agent() -> None:
    html = INDEX.read_text(encoding="utf-8")
    laz_sync = html.index('src="js/laz-sync.js"')
    pro_agent = html.index('src="js/pro-agent.js"')
    assert laz_sync < pro_agent


def test_index_contains_laz_modules_container() -> None:
    html = INDEX.read_text(encoding="utf-8")
    assert 'id="pro-laz-modules"' in html
    assert 'id="pro-laz-modules-list"' in html
    assert 'id="pro-laz-sync-results"' in html


def test_pro_agent_calls_laz_sync_routes() -> None:
    js = PRO_AGENT_JS.read_text(encoding="utf-8")
    assert "/api/pro/v1/laz/modules" in js
    assert "/api/pro/v1/laz/sync/" in js


def test_pro_agent_never_forces_documents_sync() -> None:
    """Le frontend ne doit pas prétendre synchroniser les documents Laz."""
    js = PRO_AGENT_JS.read_text(encoding="utf-8")
    # Aucun appel de synchro codé en dur sur le module documents.
    assert "/api/pro/v1/laz/sync/documents" not in js
    # Les modules indisponibles (available === false) sont désactivés.
    assert "module.available === false" in js


def test_laz_sync_helpers_file_exists_and_is_pure() -> None:
    js = LAZ_SYNC_JS.read_text(encoding="utf-8")
    # Helpers purs exportés pour Node (tests node --test).
    assert "module.exports" in js
    for name in ("formatCents", "summarizeSync", "findModule",
                 "isSynchronizable", "moneyEntries"):
        assert name in js

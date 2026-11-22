"""
Tests backend BâtiSwift — anti-spam + mesure d'audience.
Exécution : python3 test_app.py  (nécessite Flask)
"""
import json
import sys
import time

from app import app


# ─── FIXTURE ───
def _client():
    app.config["TESTING"] = True
    return app.test_client()


def _post_json(client, path, payload=None, headers=None):
    return client.post(
        path,
        data=json.dumps(payload or {}),
        content_type="application/json",
        headers=headers or {},
    )


# ─── ANTI-SPAM ───
def test_register_without_token_rejected():
    """Soumission sans _submit_token → 400"""
    client = _client()
    resp = _post_json(client, "/api/artisan/register", {"nom": "Test", "email": "t@t.fr"})
    assert resp.status_code == 400, f"Attendu 400, obtenu {resp.status_code}"
    data = resp.get_json()
    assert "token" in data["error"].lower() or "jeton" in data["error"].lower()


def test_register_with_valid_token_accepted():
    """Soumission avec un token jamais utilisé → 200"""
    client = _client()
    token = "tok_test_123456"
    resp = _post_json(client, "/api/artisan/register", {"nom": "Test", "email": "t@t.fr", "_submit_token": token})
    assert resp.status_code == 200, f"Attendu 200, obtenu {resp.status_code}"


def test_register_token_replay_rejected():
    """Même token réutilisé → 400 (anti-replay)"""
    client = _client()
    token = "tok_replay_123456"
    # Première utilisation : acceptée
    resp1 = _post_json(client, "/api/artisan/register", {"nom": "Test", "email": "t@t.fr", "_submit_token": token})
    assert resp1.status_code == 200
    # Deuxième utilisation : rejetée
    resp2 = _post_json(client, "/api/artisan/register", {"nom": "Test", "email": "t@t.fr", "_submit_token": token})
    assert resp2.status_code == 400, f"Attendu 400 (anti-replay), obtenu {resp2.status_code}"


def test_rate_limiting():
    """Plus de 3 requêtes/min par IP+formulaire → 429"""
    client = _client()
    # On utilise des tokens différents pour contourner l'anti-replay
    for i in range(3):
        resp = _post_json(client, "/api/artisan/register", {"nom": "Test", "email": f"t{i}@t.fr", "_submit_token": f"tok_rl_{i}"})
        assert resp.status_code == 200, f"Requête {i+1} devrait passer (200), obtenu {resp.status_code}"
    # 4ème requête : rate limited
    resp = _post_json(client, "/api/artisan/register", {"nom": "Test", "email": "t4@t.fr", "_submit_token": "tok_rl_4"})
    assert resp.status_code == 429, f"Attendu 429 (rate limit), obtenu {resp.status_code}"
    data = resp.get_json()
    assert "trop" in data["error"].lower() or "requêtes" in data["error"].lower()


def test_get_routes_not_antispam_protected():
    """Les routes GET ne demandent pas de token anti-spam"""
    client = _client()
    resp = client.get("/api/me")
    assert resp.status_code == 200, f"GET /api/me devrait retourner 200, obtenu {resp.status_code}"


# ─── MESURE D'AUDIENCE ───
def test_audience_endpoint_accepts_events():
    """POST /api/audience accepte des événements anonymisés → 200"""
    client = _client()
    payload = {
        "ts": time.time(),
        "events": [
            {"t": "pageview", "p": "/inscription.html", "r": "", "w": 1920, "h": 1080, "ua": "Mozilla/5.0", "ts": time.time()},
            {"t": "event", "en": "click_cta", "p": "/tarifs.html", "ts": time.time()},
        ],
    }
    resp = _post_json(client, "/api/audience", payload)
    assert resp.status_code == 200, f"Attendu 200, obtenu {resp.status_code}"
    data = resp.get_json()
    assert data["ok"] is True
    assert data["received"] == 2


def test_audience_endpoint_empty_events():
    """POST /api/audience avec events vide → 200"""
    client = _client()
    resp = _post_json(client, "/api/audience", {"ts": time.time(), "events": []})
    assert resp.status_code == 200
    data = resp.get_json()
    assert data["received"] == 0


def test_audience_endpoint_invalid_format():
    """POST /api/audience avec 'events' pas une liste → 400"""
    client = _client()
    resp = _post_json(client, "/api/audience", {"ts": time.time(), "events": "non-liste"})
    assert resp.status_code == 400


def test_audience_no_personal_data_stored():
    """L'audience ne stocke pas d'IP ni de données personnelles (vérification du code source)"""
    import inspect
    from app import audience
    source = inspect.getsource(audience)
    # Vérifier qu'il n'y a pas de request.remote_addr ou request.headers storage dans la fonction
    assert "remote_addr" not in source, "L'endpoint audience ne doit pas stocker l'IP"
    assert "X-Forwarded-For" not in source, "L'endpoint audience ne doit pas lire X-Forwarded-For"
    assert "X-Real-IP" not in source, "L'endpoint audience ne doit pas lire X-Real-IP"


# ─── RUN ───
if __name__ == "__main__":
    tests = [
        test_register_without_token_rejected,
        test_register_with_valid_token_accepted,
        test_register_token_replay_rejected,
        test_rate_limiting,
        test_get_routes_not_antispam_protected,
        test_audience_endpoint_accepts_events,
        test_audience_endpoint_empty_events,
        test_audience_endpoint_invalid_format,
        test_audience_no_personal_data_stored,
    ]

    passed = 0
    failed = 0
    for t in tests:
        try:
            t()
            print(f"PASS  {t.__name__}")
            passed += 1
        except Exception as e:
            print(f"FAIL  {t.__name__}: {e}")
            failed += 1

    print(f"\n{passed} réussis, {failed} échoués sur {len(tests)} tests.")
    sys.exit(0 if failed == 0 else 1)

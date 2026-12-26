"""
Tests backend BâtiSwift — anti-spam + mesure d'audience.
Exécution : python3 test_app.py  (nécessite Flask)
"""
import json
import sys
import time

import app as backend
from app import (
    AUDIENCE_MAX_BODY_BYTES,
    AUDIENCE_MAX_EVENTS,
    AUDIENCE_RATE_LIMIT_MAX_REQUESTS,
    AUDIENCE_RETENTION_SECONDS,
    app,
    _rate_lock,
    _rate_records,
    _token_lock,
    _token_meta,
    _used_tokens,
)


# ─── FIXTURE ───
def _client():
    app.config["TESTING"] = True
    with _rate_lock:
        _rate_records.clear()
    with _token_lock:
        _used_tokens.clear()
        _token_meta.clear()
    with backend._audience_lock:
        backend._audience_counters.clear()
        backend._audience_window_started = time.time()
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


def test_registration_form_requires_12_character_password():
    from pathlib import Path

    source = (Path(__file__).parent / "inscription.html").read_text(encoding="utf-8")
    assert 'id="password"' in source and 'minlength="12"' in source
    assert "if (pw.length < 12)" in source
    assert "au moins 12 caractères" in source


def test_register_rejects_malformed_token():
    client = _client()
    response = _post_json(
        client,
        "/api/artisan/register",
        {"nom": "Test", "email": "t@t.fr", "_submit_token": "short"},
    )

    assert response.status_code == 400
    assert "invalide" in response.get_json()["error"].lower()


def test_register_with_valid_token_accepted():
    """Soumission avec un token jamais utilisé → 200"""
    client = _client()
    token = "tok_test_123456"
    resp = _post_json(client, "/api/artisan/register", {"nom": "Test", "email": "t@t.fr", "_submit_token": token})
    assert resp.status_code == 501, f"Attendu 501, obtenu {resp.status_code}"
    assert "non connecté" in resp.get_json()["error"].lower()
    assert "token" not in resp.get_json()


def test_register_token_replay_rejected():
    """Même token réutilisé → 400 (anti-replay)"""
    client = _client()
    token = "tok_replay_123456"
    # Première utilisation : acceptée
    resp1 = _post_json(client, "/api/artisan/register", {"nom": "Test", "email": "t@t.fr", "_submit_token": token})
    assert resp1.status_code == 501
    # Deuxième utilisation : rejetée
    resp2 = _post_json(client, "/api/artisan/register", {"nom": "Test", "email": "t@t.fr", "_submit_token": token})
    assert resp2.status_code == 400, f"Attendu 400 (anti-replay), obtenu {resp2.status_code}"


def test_rate_limiting():
    """Plus de 3 requêtes/min par IP+formulaire → 429"""
    client = _client()
    # On utilise des tokens différents pour contourner l'anti-replay
    for i in range(3):
        resp = _post_json(client, "/api/artisan/register", {"nom": "Test", "email": f"t{i}@t.fr", "_submit_token": f"tok_rl_00000{i}"})
        assert resp.status_code == 501, f"Requête {i+1} atteint le stub, obtenu {resp.status_code}"
    # 4ème requête : rate limited
    resp = _post_json(client, "/api/artisan/register", {"nom": "Test", "email": "t4@t.fr", "_submit_token": "tok_rl_000004"})
    assert resp.status_code == 429, f"Attendu 429 (rate limit), obtenu {resp.status_code}"
    data = resp.get_json()
    assert "trop" in data["error"].lower() or "requêtes" in data["error"].lower()


def test_get_routes_not_antispam_protected():
    """Les routes GET ne demandent pas de token anti-spam"""
    client = _client()
    resp = client.get("/api/me")
    assert resp.status_code == 501, f"GET /api/me devrait signaler le stub (501), obtenu {resp.status_code}"


# ─── MESURE D'AUDIENCE ───
def test_audience_endpoint_accepts_events():
    """POST /api/audience agrège seulement les événements autorisés."""
    client = _client()
    payload = {
        "ts": time.time(),
        "events": [
            {"t": "pageview", "p": "/inscription.html", "ts": time.time()},
            {"t": "event", "en": "click_cta", "ts": time.time()},
            {"t": "session", "p": "/tarifs.html", "d": 1000, "ts": time.time()},
        ],
    }
    resp = _post_json(client, "/api/audience", payload)
    assert resp.status_code == 200, f"Attendu 200, obtenu {resp.status_code}"
    data = resp.get_json()
    assert data["ok"] is True
    assert data["received"] == 3
    assert backend._audience_counters == {
        "pageview": 1,
        "click_cta": 1,
        "session": 1,
    }
    assert all(isinstance(value, int) for value in backend._audience_counters.values())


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


def test_audience_rejects_personal_or_unexpected_fields():
    client = _client()
    invalid_events = [
        {"t": "pageview", "p": "/inscription.html", "r": "https://example.test", "ts": time.time()},
        {"t": "pageview", "p": "/inscription.html", "ua": "Mozilla/5.0", "ts": time.time()},
        {"t": "event", "en": "click_cta", "email": "alice@example.test", "ts": time.time()},
        {"t": "event", "en": "click_cta", "p": "/tarifs.html", "ts": time.time()},
        {"t": "pageview", "p": "/inscription.html?token=secret", "ts": time.time()},
        {"t": "pageview", "p": "/inscription.html#fragment", "ts": time.time()},
        {"t": "pageview", "p": "https://example.test/inscription.html", "ts": time.time()},
        {"t": "event", "en": "unknown_event", "ts": time.time()},
        {"t": "pageview", "p": "/inscription.html", "consent": True, "ts": time.time()},
    ]
    for event in invalid_events:
        response = _post_json(client, "/api/audience", {"ts": time.time(), "events": [event]})
        assert response.status_code == 400, event
    assert backend._audience_counters == {}


def test_audience_rejects_top_level_consent_and_duplicate_keys():
    client = _client()
    response = _post_json(
        client,
        "/api/audience",
        {"ts": time.time(), "events": [], "consent": True},
    )
    assert response.status_code == 400
    response = client.post(
        "/api/audience",
        data='{"ts": 1, "ts": 2, "events": []}',
        content_type="application/json",
    )
    assert response.status_code == 400
    response = client.post(
        "/api/audience",
        data='{"ts": 1, "events": [{"t": "pageview", "t": "event", "ts": 1}]}',
        content_type="application/json",
    )
    assert response.status_code == 400
    response = client.post(
        "/api/audience",
        data='{"ts": NaN, "events": []}',
        content_type="application/json",
    )
    assert response.status_code == 400
    response = client.post(
        "/api/audience",
        data='{"ts": Infinity, "events": []}',
        content_type="application/json",
    )
    assert response.status_code == 400


def test_audience_batch_rejection_is_atomic():
    client = _client()
    # Un événement valide initial est comptabilisé.
    ok_resp = _post_json(
        client,
        "/api/audience",
        {"ts": time.time(), "events": [{"t": "pageview", "ts": time.time()}]},
    )
    assert ok_resp.status_code == 200
    assert backend._audience_counters == {"pageview": 1}

    # Un lot mixte (valide + invalide) est intégralement rejeté.
    mixed_resp = _post_json(
        client,
        "/api/audience",
        {
            "ts": time.time(),
            "events": [
                {"t": "pageview", "p": "/index.html", "ts": time.time()},
                {"t": "event", "en": "click_cta", "extra": "interdit", "ts": time.time()},
            ],
        },
    )
    assert mixed_resp.status_code == 400
    assert backend._audience_counters == {"pageview": 1}


def test_audience_rejects_malformed_and_oversized_requests():
    client = _client()
    response = client.post("/api/audience", data="{}", content_type="text/plain")
    assert response.status_code == 415
    response = client.post(
        "/api/audience",
        data="{not-json",
        content_type="application/json",
    )
    assert response.status_code == 400
    response = client.post(
        "/api/audience",
        data=b" " * (AUDIENCE_MAX_BODY_BYTES + 1),
        content_type="application/json",
    )
    assert response.status_code == 413


def test_audience_rejects_oversized_batches_and_invalid_values():
    client = _client()
    exact_max = [
        {"t": "pageview", "ts": time.time()}
        for _ in range(AUDIENCE_MAX_EVENTS)
    ]
    ok_response = _post_json(client, "/api/audience", {"ts": time.time(), "events": exact_max})
    assert ok_response.status_code == 200
    assert ok_response.get_json()["received"] == AUDIENCE_MAX_EVENTS
    too_many = [
        {"t": "pageview", "ts": time.time()}
        for _ in range(AUDIENCE_MAX_EVENTS + 1)
    ]
    response = _post_json(client, "/api/audience", {"ts": time.time(), "events": too_many})
    assert response.status_code == 400
    invalid_events = [
        {"t": "pageview", "ts": True},
        {"t": "session", "d": -1, "ts": time.time()},
        {"t": "session", "d": 86400001, "ts": time.time()},
        {"t": "session", "d": 1, "ts": time.time(), "extra": "x"},
    ]
    for event in invalid_events:
        response = _post_json(client, "/api/audience", {"ts": time.time(), "events": [event]})
        assert response.status_code == 400


def test_audience_rate_limit():
    client = _client()
    for _ in range(AUDIENCE_RATE_LIMIT_MAX_REQUESTS):
        response = _post_json(client, "/api/audience", {"ts": time.time(), "events": []})
        assert response.status_code == 200
    response = _post_json(client, "/api/audience", {"ts": time.time(), "events": []})
    assert response.status_code == 429


def test_parse_trusted_proxy_count_fail_closed():
    assert backend._parse_trusted_proxy_count(None) == 0
    assert backend._parse_trusted_proxy_count("") == 0
    assert backend._parse_trusted_proxy_count("abc") == 0
    assert backend._parse_trusted_proxy_count("-1") == 0
    assert backend._parse_trusted_proxy_count("0") == 0
    assert backend._parse_trusted_proxy_count("1") == 1
    assert backend._parse_trusted_proxy_count("2") == 2


def test_spoofed_proxy_headers_cannot_bypass_rate_limit_by_default():
    client = _client()
    # Anti-spam: varier X-Forwarded-For et X-Real-IP ne doit pas contourner la limite de 3 req/min.
    for i in range(3):
        resp = _post_json(
            client,
            "/api/artisan/register",
            {"nom": "Test", "email": f"t{i}@t.fr", "_submit_token": f"tok_sp_00000{i}"},
            headers={"X-Forwarded-For": f"198.51.100.{i + 1}", "X-Real-IP": f"192.0.2.{i + 1}"},
        )
        assert resp.status_code == 501
    blocked = _post_json(
        client,
        "/api/artisan/register",
        {"nom": "Test", "email": "t4@t.fr", "_submit_token": "tok_sp_000004"},
        headers={"X-Forwarded-For": "198.51.100.99", "X-Real-IP": "192.0.2.99"},
    )
    assert blocked.status_code == 429

    # Audience: varier X-Forwarded-For et X-Real-IP ne doit pas contourner la limite de 30 req/min.
    for i in range(AUDIENCE_RATE_LIMIT_MAX_REQUESTS):
        resp = _post_json(
            client,
            "/api/audience",
            {"ts": time.time(), "events": []},
            headers={"X-Forwarded-For": f"203.0.113.{i + 1}", "X-Real-IP": f"192.0.2.{i + 10}"},
        )
        assert resp.status_code == 200
    blocked_audience = _post_json(
        client,
        "/api/audience",
        {"ts": time.time(), "events": []},
        headers={"X-Forwarded-For": "203.0.113.250", "X-Real-IP": "192.0.2.250"},
    )
    assert blocked_audience.status_code == 429


def test_trusted_proxy_uses_rightmost_hop_and_ignores_spoofed_prefix():
    original_wsgi = app.wsgi_app
    try:
        backend._configure_proxy(app, 1)
        client = _client()
        # Un client réel (203.0.113.10) falsifie le préfixe gauche à chaque requête.
        for i in range(3):
            resp = _post_json(
                client,
                "/api/artisan/register",
                {"nom": "Test", "email": f"p{i}@t.fr", "_submit_token": f"tok_px_00000{i}"},
                headers={
                    "X-Forwarded-For": f"198.51.100.{i + 1}, 203.0.113.10",
                    "X-Real-IP": f"192.0.2.{i + 1}",
                },
            )
            assert resp.status_code == 501
        blocked = _post_json(
            client,
            "/api/artisan/register",
            {"nom": "Test", "email": "p4@t.fr", "_submit_token": "tok_px_000004"},
            headers={
                "X-Forwarded-For": "198.51.100.250, 203.0.113.10",
                "X-Real-IP": "192.0.2.250",
            },
        )
        assert blocked.status_code == 429

        # Un autre client réel derrière le même proxy conserve son propre quota.
        other_client = _post_json(
            client,
            "/api/artisan/register",
            {"nom": "Test", "email": "other@t.fr", "_submit_token": "tok_px_000099"},
            headers={"X-Forwarded-For": "203.0.113.20"},
        )
        assert other_client.status_code == 501
    finally:
        app.wsgi_app = original_wsgi


def test_audience_counters_expire():
    client = _client()
    response = _post_json(
        client,
        "/api/audience",
        {"ts": time.time(), "events": [{"t": "pageview", "ts": time.time()}]},
    )
    assert response.status_code == 200
    with backend._audience_lock:
        backend._audience_window_started = time.time() - (AUDIENCE_RETENTION_SECONDS + 1)
    response = _post_json(
        client,
        "/api/audience",
        {"ts": time.time(), "events": [{"t": "session", "d": 10, "ts": time.time()}]},
    )
    assert response.status_code == 200
    assert backend._audience_counters == {"session": 1}

    # Vérifie que _cleanup_audience purge aussi les compteurs expirés sans nouvelle requête.
    with backend._audience_lock:
        backend._audience_window_started = time.time() - (AUDIENCE_RETENTION_SECONDS + 1)
    backend._cleanup_audience(time.time())
    assert backend._audience_counters == {}


def test_audience_paths_match_frontend():
    from pathlib import Path
    import re

    source = (Path(__file__).parent / "js" / "audience.js").read_text(encoding="utf-8")
    pages_block = source.split("var SAFE_PAGES = new Set([", 1)[1].split("]);", 1)[0]
    frontend_paths = set(re.findall(r"'([^']+)'", pages_block))
    assert frontend_paths == backend._AUDIENCE_PATHS
    batch_match = re.search(r"var MAX_BATCH = (\d+);", source)
    assert batch_match is not None and int(batch_match.group(1)) <= AUDIENCE_MAX_EVENTS


def test_audience_no_personal_data_stored():
    """L'audience ne stocke pas d'IP ni de données personnelles (vérification du code source)"""
    import inspect
    from app import audience
    source = inspect.getsource(audience)
    # Vérifier qu'il n'y a pas de request.remote_addr ou request.headers storage dans la fonction
    assert "remote_addr" not in source, "L'endpoint audience ne doit pas stocker l'IP"
    assert "X-Forwarded-For" not in source, "L'endpoint audience ne doit pas lire X-Forwarded-For"
    assert "X-Real-IP" not in source, "L'endpoint audience ne doit pas lire X-Real-IP"


def test_audience_client_drops_sensitive_url_parts_and_identifiers():
    from pathlib import Path
    import re
    from urllib.parse import urlsplit

    source = (Path(__file__).parent / "js" / "audience.js").read_text(encoding="utf-8")
    sensitive_urls = [
        "/reset-password.html?token=secret-reset-token#private-fragment",
        "/client-dashboard.html?session_id=private-session&email=alice%40example.test",
        "/clients/alice@example.test#account-details",
    ]
    pages_block = source.split("var SAFE_PAGES = new Set([", 1)[1].split("]);", 1)[0]
    allowed_paths = set(re.findall(r"'([^']+)'", pages_block))
    safe_paths = {
        url: (urlsplit(url).path if urlsplit(url).path in allowed_paths else "")
        for url in sensitive_urls
    }
    assert safe_paths[sensitive_urls[0]] == "/reset-password.html"
    assert safe_paths[sensitive_urls[1]] == "/client-dashboard.html"
    assert safe_paths[sensitive_urls[2]] == ""
    assert all("secret-reset-token" not in path and "private-session" not in path for path in safe_paths.values())
    assert "SAFE_PAGES.has(path) ? path : ''" in source
    assert "window.location.search" not in source
    assert "window.location.hash" not in source
    assert "document.referrer" not in source
    assert "navigator.userAgent" not in source
    assert "window.screen" not in source
    assert "to: href" not in source
    assert "Object.assign({ t: 'event'" not in source
    assert "if (!consented || !SAFE_EVENTS.has(name)) return;" in source
    assert "activeRequest.controller.abort();" in source
    assert "queue = [];" in source
    assert "generation === consentGeneration" in source


# ─── RUN ───
if __name__ == "__main__":
    tests = [
        test_register_without_token_rejected,
        test_registration_form_requires_12_character_password,
        test_register_rejects_malformed_token,
        test_register_with_valid_token_accepted,
        test_register_token_replay_rejected,
        test_rate_limiting,
        test_get_routes_not_antispam_protected,
        test_audience_endpoint_accepts_events,
        test_audience_endpoint_empty_events,
        test_audience_endpoint_invalid_format,
        test_audience_rejects_personal_or_unexpected_fields,
        test_audience_rejects_top_level_consent_and_duplicate_keys,
        test_audience_batch_rejection_is_atomic,
        test_audience_rejects_malformed_and_oversized_requests,
        test_audience_rejects_oversized_batches_and_invalid_values,
        test_audience_rate_limit,
        test_parse_trusted_proxy_count_fail_closed,
        test_spoofed_proxy_headers_cannot_bypass_rate_limit_by_default,
        test_trusted_proxy_uses_rightmost_hop_and_ignores_spoofed_prefix,
        test_audience_counters_expire,
        test_audience_paths_match_frontend,
        test_audience_no_personal_data_stored,
        test_audience_client_drops_sensitive_url_parts_and_identifiers,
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

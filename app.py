"""
BâtiSwift — Agent BTP (Flask backend)
Routes compatibles avec le frontend existant + anti-spam serveur + mesure d'audience RGPD.

Le backend est déployé sur Render. Ce fichier sert de référence et peut être exécuté
localement pour les tests (python3 app.py --test).

Endpoints nouveaux :
  POST /api/audience        — réceptacle d'événements d'audience anonymisés (RGPD)
  Validation anti-spam sur toutes les routes POST/PUT/PATCH/DELETE via _submit_token
"""

from flask import Flask, request, jsonify, g
from functools import wraps
import time
import threading
from collections import defaultdict, deque

app = Flask(__name__)

# ==================== CONFIGURATION ANTI-SPAM ====================
TOKEN_TTL_SECONDS = 600                  # 10 minutes (cohérence avec le frontend)
RATE_LIMIT_WINDOW_SECONDS = 60           # fenêtre de 1 minute
RATE_LIMIT_MAX_REQUESTS = 3              # max 3 soumissions par minute par IP+formulaire

# ==================== STOCKAGE EN MÉMOIRE ====================
# En production : remplacer par Redis / PostgreSQL.
_used_tokens = set()                      # tokens déjà utilisés (anti-replay)
_token_meta = {}                          # token -> {"created_at": float, "ip": str}
_token_lock = threading.Lock()
_rate_records = defaultdict(deque)        # clé "ip:form_id" -> deque de timestamps
_rate_lock = threading.Lock()

# ==================== NETTOYAGE PÉRIODIQUE (tokens expirés + rate limit) ====================
def _cleanup():
    now = time.time()
    # Tokens expirés
    with _token_lock:
        expired = [t for t, m in _token_meta.items() if now - m["created_at"] > TOKEN_TTL_SECONDS]
        for t in expired:
            _token_meta.pop(t, None)
            _used_tokens.discard(t)
    # Rate limiting
    with _rate_lock:
        for key in list(_rate_records.keys()):
            while _rate_records[key] and now - _rate_records[key][0] > RATE_LIMIT_WINDOW_SECONDS:
                _rate_records[key].popleft()
            if not _rate_records[key]:
                del _rate_records[key]
    timer = threading.Timer(30.0, _cleanup)
    timer.daemon = True
    timer.start()

_cleanup()

# ==================== UTILITAIRES ====================
def _get_client_ip():
    """IP client en tenant compte des proxies (Render utilise X-Forwarded-For)."""
    xff = request.headers.get("X-Forwarded-For")
    if xff:
        return xff.split(",")[0].strip()
    xri = request.headers.get("X-Real-IP")
    if xri:
        return xri
    return request.remote_addr or "unknown"

_FORM_ID_MAP = {
    "/api/artisan/register": "register",
    "/api/artisan/login": "login",
    "/api/client/request": "client_request",
    "/api/resend-confirmation": "resend_confirmation",
}

_UNIMPLEMENTED_STUB_ENDPOINTS = {
    "artisan_register",
    "artisan_login",
    "me",
    "artisan_logout",
    "update_profile",
    "notifications",
    "mark_notification_read",
    "lead_notifications",
    "update_settings",
    "client_request",
    "leads_available",
    "artisan_leads",
    "client_leads",
    "resend_confirmation",
    "add_tag",
    "feedback",
    "get_quote",
    "relance",
    "history",
    "stats",
    "dashboard_stats",
    "create_payment_intent",
    "stripe_status",
    "stripe_connect",
}

def _extract_form_id():
    """Identifie le formulaire pour le rate limiting (par endpoint)."""
    return _FORM_ID_MAP.get(request.path, "other")

# ==================== DÉCORATEUR ANTI-SPAM SERVEUR ====================
def validate_antispam_token(f):
    """
    Valide le token anti-spam et le rate limiting sur les routes modifiant des données.
    Le frontend envoie _submit_token dans le body JSON (js/anti-spam.js).
    """
    @wraps(f)
    def decorated(*args, **kwargs):
        if request.method in ("POST", "PUT", "PATCH", "DELETE"):
            try:
                body = request.get_json(silent=True) or {}
            except Exception:
                body = {}

            token = body.get("_submit_token")
            form_id = _extract_form_id()
            client_ip = _get_client_ip()

            # 1. Rate limiting (avant toute autre vérification pour éviter les abus)
            rate_key = f"{client_ip}:{form_id}"
            with _rate_lock:
                now = time.time()
                while _rate_records[rate_key] and now - _rate_records[rate_key][0] > RATE_LIMIT_WINDOW_SECONDS:
                    _rate_records[rate_key].popleft()
                if len(_rate_records[rate_key]) >= RATE_LIMIT_MAX_REQUESTS:
                    return jsonify({"error": "Trop de requêtes. Veuillez patienter avant de réessayer."}), 429
                _rate_records[rate_key].append(now)

            # 2. Présence du token
            if not token:
                return jsonify({"error": "Jeton de sécurité manquant. Rafraîchissez la page."}), 400

            now = time.time()

            if not isinstance(token, str) or not 12 <= len(token) <= 256:
                return jsonify({"error": "Jeton de sécurité invalide."}), 400

            # Consommation atomique : une seule requête concurrente peut utiliser un token.
            with _token_lock:
                if token in _used_tokens:
                    return jsonify({"error": "Jeton déjà utilisé. Rafraîchissez la page."}), 400
                _token_meta[token] = {"created_at": now, "ip": client_ip}
                _used_tokens.add(token)

        return f(*args, **kwargs)
    return decorated

# ==================== MIDDLEWARE GLOBAL ====================
@app.before_request
def _before_request():
    g.start_time = time.time()
    g.client_ip = _get_client_ip()


@app.after_request
def _report_unimplemented_stubs(response):
    # These compatibility routes are placeholders; never present their canned
    # responses as completed business operations or real account data.
    if request.endpoint in _UNIMPLEMENTED_STUB_ENDPOINTS and response.status_code < 300:
        unavailable = jsonify({
            "ok": False,
            "error": "Backend métier non connecté : cette opération n'a pas été exécutée.",
        })
        unavailable.status_code = 501
        return unavailable
    return response

# ==================== ROUTES EXISTANTES (stubs compatibles frontend) ====================
# Ces routes existent pour que le frontend (api.js) ne casse pas.
# La logique métier doit être connectée au backend Render existant.

@app.route("/api/artisan/register", methods=["POST"])
@validate_antispam_token
def artisan_register():
    body = request.get_json(silent=True) or {}
    return jsonify({"ok": True, "token": "dev_token", "artisan": {"id": 1, "role": "artisan"}}), 200

@app.route("/api/artisan/login", methods=["POST"])
@validate_antispam_token
def artisan_login():
    body = request.get_json(silent=True) or {}
    return jsonify({"ok": True, "token": "dev_token", "artisan": {"id": 1, "role": "artisan"}}), 200

@app.route("/api/me", methods=["GET"])
def me():
    return jsonify({"id": 1, "role": "artisan", "email": "dev@batiswift.com"}), 200

@app.route("/api/artisan/logout", methods=["POST"])
@validate_antispam_token
def artisan_logout():
    return jsonify({"ok": True}), 200

@app.route("/api/artisan/profile", methods=["PUT"])
@validate_antispam_token
def update_profile():
    return jsonify({"ok": True}), 200

@app.route("/api/artisan/notifications", methods=["GET", "PUT"])
@validate_antispam_token
def notifications():
    if request.method == "GET":
        return jsonify([]), 200
    return jsonify({"ok": True}), 200

@app.route("/api/artisan/notifications/<int:nid>/mark-read", methods=["POST"])
@validate_antispam_token
def mark_notification_read(nid):
    return jsonify({"ok": True}), 200

@app.route("/api/leads/<int:lead_id>/notifications", methods=["GET"])
def lead_notifications(lead_id):
    return jsonify([]), 200

@app.route("/api/artisan/settings", methods=["PUT"])
@validate_antispam_token
def update_settings():
    return jsonify({"ok": True}), 200

@app.route("/api/client/request", methods=["POST"])
@validate_antispam_token
def client_request():
    body = request.get_json(silent=True) or {}
    return jsonify({"ok": True, "lead_id": 1}), 200

@app.route("/api/leads/available", methods=["GET"])
def leads_available():
    return jsonify([]), 200

@app.route("/api/artisan/leads", methods=["GET"])
def artisan_leads():
    return jsonify([]), 200

@app.route("/api/client/leads", methods=["GET"])
def client_leads():
    return jsonify([]), 200

@app.route("/api/resend-confirmation", methods=["POST"])
@validate_antispam_token
def resend_confirmation():
    return jsonify({"ok": True}), 200

@app.route("/api/leads/<int:lead_id>/tag", methods=["POST"])
@validate_antispam_token
def add_tag(lead_id):
    return jsonify({"ok": True}), 200

@app.route("/api/leads/<int:lead_id>/feedback", methods=["POST"])
@validate_antispam_token
def feedback(lead_id):
    return jsonify({"ok": True}), 200

@app.route("/api/leads/<int:lead_id>/quote", methods=["GET"])
def get_quote(lead_id):
    return jsonify({}), 200

@app.route("/api/leads/<int:lead_id>/relance", methods=["POST"])
@validate_antispam_token
def relance(lead_id):
    return jsonify({"ok": True}), 200

@app.route("/api/leads/<int:lead_id>/history", methods=["GET"])
def history(lead_id):
    return jsonify([]), 200

@app.route("/api/stats", methods=["GET"])
def stats():
    return jsonify({"artisans_inscrits": 0, "leads_total": 0}), 200

@app.route("/api/artisan/dashboard-stats", methods=["GET"])
def dashboard_stats():
    return jsonify({}), 200

@app.route("/api/create-payment-intent", methods=["POST"])
@validate_antispam_token
def create_payment_intent():
    _ = request.headers.get("Idempotency-Key")
    body = request.get_json(silent=True) or {}
    return jsonify({"ok": True, "checkout_url": "https://example.com/checkout"}), 200

@app.route("/api/artisan/stripe/status", methods=["GET"])
def stripe_status():
    return jsonify({"connected": False}), 200

@app.route("/api/artisan/stripe/connect", methods=["POST"])
@validate_antispam_token
def stripe_connect():
    return jsonify({"onboarding_url": "https://example.com/stripe"}), 200

# ==================== NOUVEAU : ENDPOINT MESURE D'AUDIENCE (RGPD) ====================
@app.route("/api/audience", methods=["POST"])
def audience():
    """
    Réceptacle d'événements de mesure d'audience anonymisés.

    Le frontend (js/audience.js) ne l'appelle que si l'utilisateur a donné son
    consentement (catégorie cookie 'audience').

    Aucune donnée personnelle n'est collectée :
      - Pas d'adresse IP stockée
      - Pas d'email, pas de nom
      - L'user agent est tronqué à 100 caractères côté frontend
      - Les chemins et referrers sont tronqués à 200 caractères

    Payload attendu : { "events": [ {...}, ... ], "ts": <timestamp> }
    Chaque événement contient uniquement des clés déjà anonymisées côté frontend :
      t (type), p (path), r (referrer), w, h (écran), ua (user agent tronqué),
      ts (timestamp), en (event name), d (durée session)
    """
    try:
        body = request.get_json(silent=True) or {}
    except Exception:
        body = {}

    events = body.get("events", [])
    if not isinstance(events, list):
        return jsonify({"error": "Format invalide : 'events' doit être une liste"}), 400

    # Clés autorisées (déjà anonymisées côté frontend)
    ALLOWED_KEYS = {"t", "p", "r", "w", "h", "ua", "ts", "en", "d"}

    sanitized = []
    for ev in events:
        if not isinstance(ev, dict):
            continue
        clean = {k: v for k, v in ev.items() if k in ALLOWED_KEYS}

        # Troncations de sécurité supplémentaires (défense en profondeur)
        if "ua" in clean and isinstance(clean["ua"], str):
            clean["ua"] = clean["ua"][:100]
        if "p" in clean and isinstance(clean["p"], str):
            clean["p"] = clean["p"][:200]
        if "r" in clean and isinstance(clean["r"], str):
            clean["r"] = clean["r"][:200]

        # Timestamp serveur pour traçabilité (pas l'IP)
        clean["server_ts"] = time.time()
        sanitized.append(clean)

    # Stockage en mémoire (à remplacer par une table analytics en production)
    if not hasattr(app, "_audience_events"):
        app._audience_events = []
    app._audience_events.extend(sanitized)

    # Limiter la taille en mémoire
    if len(app._audience_events) > 10000:
        app._audience_events = app._audience_events[-10000:]

    return jsonify({"ok": True, "received": len(sanitized)}), 200

# ==================== POINT D'ENTRÉE ====================
if __name__ == "__main__":
    import sys
    if "--test" in sys.argv:
        try:
            import pytest
            sys.exit(pytest.main(["-v", __file__.replace("app.py", "test_app.py")]))
        except ImportError:
            import unittest
            loader = unittest.TestLoader()
            suite = loader.discover(__file__.replace("app.py", ""), pattern="test_app.py")
            runner = unittest.TextTestRunner(verbosity=2)
            result = runner.run(suite)
            sys.exit(0 if result.wasSuccessful() else 1)
    else:
        app.run(host="0.0.0.0", port=5000, debug=True)

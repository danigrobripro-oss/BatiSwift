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
from werkzeug.middleware.proxy_fix import ProxyFix
import json
import math
import os
import time
import threading
from collections import defaultdict, deque

app = Flask(__name__)


def _parse_trusted_proxy_count(raw_value):
    """Lit TRUSTED_PROXY_COUNT en mode fail-closed (0 par défaut si absent ou invalide)."""
    try:
        count = int(raw_value)
    except (TypeError, ValueError):
        return 0
    return count if count > 0 else 0


def _configure_proxy(flask_app, trusted_proxy_count):
    """Configure ProxyFix uniquement pour un nombre explicite de proxies de confiance.

    Sur Render, le proxy ajoute l'IP réelle du client à droite de X-Forwarded-For.
    Avec TRUSTED_PROXY_COUNT=0 (défaut), aucun en-tête X-Forwarded-For / X-Real-IP
    n'est cru. Derrière un proxy unique vérifié (ex. Render), définir
    TRUSTED_PROXY_COUNT=1 fait lire le dernier hop ajouté par le proxy, ignorant
    tout préfixe falsifié par le client.
    """
    if trusted_proxy_count > 0:
        flask_app.wsgi_app = ProxyFix(
            flask_app.wsgi_app,
            x_for=trusted_proxy_count,
        )
    return trusted_proxy_count


TRUSTED_PROXY_COUNT = _configure_proxy(
    app,
    _parse_trusted_proxy_count(os.environ.get("TRUSTED_PROXY_COUNT", "0")),
)

# ==================== CONFIGURATION ANTI-SPAM ====================
TOKEN_TTL_SECONDS = 600                  # 10 minutes (cohérence avec le frontend)
RATE_LIMIT_WINDOW_SECONDS = 60           # fenêtre de 1 minute
RATE_LIMIT_MAX_REQUESTS = 3              # max 3 soumissions par minute par IP+formulaire
AUDIENCE_RATE_LIMIT_MAX_REQUESTS = 30    # max 30 lots d’audience par minute et par IP
AUDIENCE_MAX_BODY_BYTES = 16384          # 16 Kio par requête
AUDIENCE_MAX_EVENTS = 20                 # 20 événements par lot
AUDIENCE_RETENTION_SECONDS = 300         # compteurs agrégés conservés 5 minutes maximum

# ==================== STOCKAGE EN MÉMOIRE ====================
# En production : remplacer par Redis / PostgreSQL.
_used_tokens = set()                      # tokens déjà utilisés (anti-replay)
_token_meta = {}                          # token -> {"created_at": float, "ip": str}
_token_lock = threading.Lock()
_rate_records = defaultdict(deque)        # clé "ip:form_id" -> deque de timestamps
_rate_lock = threading.Lock()
_audience_counters = {}                   # compteurs anonymes, sans charge utile brute
_audience_window_started = time.time()
_audience_lock = threading.Lock()


def _cleanup_audience(now):
    global _audience_window_started
    with _audience_lock:
        if now - _audience_window_started >= AUDIENCE_RETENTION_SECONDS:
            _audience_counters.clear()
            _audience_window_started = now


# ==================== NETTOYAGE PÉRIODIQUE (tokens expirés + rate limit) ====================
def _cleanup():
    now = time.time()
    _cleanup_audience(now)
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
    """Retourne l'IP client sans faire confiance directement aux en-têtes proxy.

    La résolution X-Forwarded-For est déléguée exclusivement à Werkzeug ProxyFix
    lorsque TRUSTED_PROXY_COUNT > 0. X-Real-IP n'est jamais lu.
    """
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
_AUDIENCE_PATHS = {
    "/", "/index.html", "/404.html", "/achats.html", "/aide.html",
    "/artisan.html", "/artisan-public.html", "/carte.html", "/carte-client.html",
    "/cgu.html", "/cgv.html", "/client.html", "/client-dashboard.html",
    "/connexion.html", "/dashboard.html", "/forgot-password.html",
    "/inscription.html", "/leads.html", "/marketplace.html", "/mentions-legales.html",
    "/parametres.html", "/politique-confidentialite.html", "/profil.html",
    "/reset-password.html", "/stripe.html", "/tarifs.html", "/vitrine.html",
    "/app-ai/index.html", "/app-ai/modules/achats.html",
    "/app-ai/modules/chantier.html", "/app-ai/modules/coordination.html",
    "/app-ai/modules/qualification.html", "/app-ai/modules/travaux-sup.html",
}
_AUDIENCE_EVENT_NAMES = {"click_cta", "outbound_click"}


def _audience_error(message, status_code):
    return jsonify({"error": message}), status_code


def _audience_rate_limit_exceeded():
    # L'IP sert uniquement au rate limiting de sécurité et expire avec les autres compteurs.
    key = f"{_get_client_ip()}:audience"
    with _rate_lock:
        now = time.time()
        while _rate_records[key] and now - _rate_records[key][0] > RATE_LIMIT_WINDOW_SECONDS:
            _rate_records[key].popleft()
        if len(_rate_records[key]) >= AUDIENCE_RATE_LIMIT_MAX_REQUESTS:
            return True
        _rate_records[key].append(now)
    return False


def _audience_unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("Clé JSON dupliquée")
        result[key] = value
    return result


def _audience_invalid_constant(value):
    raise ValueError("Constante JSON non finie")


def _audience_number(value):
    return (
        isinstance(value, (int, float))
        and not isinstance(value, bool)
        and math.isfinite(value)
    )


def _audience_validate_event(event):
    if not isinstance(event, dict):
        return None
    event_type = event.get("t")
    if event_type == "pageview":
        required = {"t", "ts"}
        allowed = {"t", "p", "ts"}
    elif event_type == "event":
        required = {"t", "en", "ts"}
        allowed = {"t", "en", "ts"}
    elif event_type == "session":
        required = {"t", "d", "ts"}
        allowed = {"t", "p", "d", "ts"}
    else:
        return None

    if not required.issubset(event) or set(event) - allowed:
        return None
    if not _audience_number(event.get("ts")) or event["ts"] <= 0:
        return None
    if "p" in event and (
        not isinstance(event["p"], str) or event["p"] not in _AUDIENCE_PATHS
    ):
        return None
    if event_type == "event" and event.get("en") not in _AUDIENCE_EVENT_NAMES:
        return None
    if event_type == "session":
        duration = event.get("d")
        if not _audience_number(duration) or duration < 0 or duration > 86400000:
            return None

    clean = {"t": event_type, "ts": event["ts"]}
    if "p" in event:
        clean["p"] = event["p"]
    if event_type == "event":
        clean["en"] = event["en"]
    if event_type == "session":
        clean["d"] = event["d"]
    return clean


def _record_audience(events, now):
    global _audience_window_started
    with _audience_lock:
        if now - _audience_window_started >= AUDIENCE_RETENTION_SECONDS:
            _audience_counters.clear()
            _audience_window_started = now
        for event in events:
            key = event["en"] if event["t"] == "event" else event["t"]
            _audience_counters[key] = _audience_counters.get(key, 0) + 1


@app.route("/api/audience", methods=["POST"])
def audience():
    """Valide puis agrège des événements sans conserver leur charge utile brute.

    Le consentement est actuellement stocké dans localStorage par le frontend et
    n'est pas vérifiable par ce serveur. Une valeur ``consent=true`` dans le JSON
    n'est donc pas acceptée comme preuve. Une vérification serveur fiable
    nécessiterait un parcours de consentement dédié côté serveur.
    """
    if _audience_rate_limit_exceeded():
        return _audience_error("Trop de requêtes d’audience.", 429)
    if not request.is_json:
        return _audience_error("Content-Type JSON requis.", 415)
    if request.content_length is not None and request.content_length > AUDIENCE_MAX_BODY_BYTES:
        return _audience_error("Requête trop volumineuse.", 413)

    raw = request.get_data(cache=True)
    if len(raw) > AUDIENCE_MAX_BODY_BYTES:
        return _audience_error("Requête trop volumineuse.", 413)
    try:
        body = json.loads(
            raw.decode("utf-8"),
            object_pairs_hook=_audience_unique_object,
            parse_constant=_audience_invalid_constant,
        )
    except (UnicodeDecodeError, ValueError):
        return _audience_error("JSON invalide.", 400)

    if not isinstance(body, dict) or set(body) != {"events", "ts"}:
        return _audience_error("Structure de requête invalide.", 400)
    events = body["events"]
    if not isinstance(events, list) or len(events) > AUDIENCE_MAX_EVENTS:
        return _audience_error("Lot d’événements invalide.", 400)
    if not _audience_number(body["ts"]) or body["ts"] <= 0:
        return _audience_error("Timestamp invalide.", 400)

    clean_events = []
    for event in events:
        clean = _audience_validate_event(event)
        if clean is None:
            return _audience_error("Événement invalide ou champ non autorisé.", 400)
        clean_events.append(clean)

    _record_audience(clean_events, time.time())
    return jsonify({"ok": True, "received": len(clean_events)}), 200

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

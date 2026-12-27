"""Real browser E2E integration test for RGPD Sprint 01 against real agent-btp.

Starts:
  1. Static frontend server for BatiSwift on http://127.0.0.1:5500
     (origin already listed in agent-btp CORS_ORIGINS).
  2. Real agent-btp Flask app on http://localhost:8000
     (matches js/config.js CONFIG.API_URL on localhost).

Zero route mocking is used for /api/audience: Chromium sends the real CORS
OPTIONS preflight and POST directly to agent-btp/audience_routes.py.

Dependencies (kept out of production requirements.txt):
    pip install -r requirements.txt playwright
    python -m playwright install chromium

Run locally from the BatiSwift repository root:
    AGENT_BTP_PATH=/path/to/agent-btp python tests/e2e_rgpd.py
"""
import json
import mimetypes
import os
import sys
import threading
import time
import urllib.request
from pathlib import Path

from flask import Flask, send_from_directory
from werkzeug.serving import make_server
from playwright.sync_api import sync_playwright

REPO = Path(__file__).resolve().parent.parent
FRONTEND_HOST = "127.0.0.1"
FRONTEND_PORT = 5500
FRONTEND_ORIGIN = f"http://{FRONTEND_HOST}:{FRONTEND_PORT}"
BACKEND_HOST = "127.0.0.1"
BACKEND_PORT = 8000
EXPECTED_AUDIENCE_URL = f"http://localhost:{BACKEND_PORT}/api/audience"


def _resolve_agent_btp_path():
    env_path = os.environ.get("AGENT_BTP_PATH")
    candidates = [Path(env_path)] if env_path else [
        REPO.parent / "agent-btp-rgpd-audience",
        REPO.parent / "agent-btp",
    ]
    for candidate in candidates:
        if (candidate / "agent.py").is_file() and (candidate / "audience_routes.py").is_file():
            return candidate.resolve()
    raise FileNotFoundError(
        "Real agent-btp backend with audience_routes.py not found. "
        "Set AGENT_BTP_PATH to a checkout containing agent.py and audience_routes.py."
    )


def _create_frontend_app():
    static_app = Flask("batiswift_static_e2e")

    @static_app.route("/", defaults={"asset_path": "index.html"})
    @static_app.route("/<path:asset_path>")
    def _static_preview(asset_path):
        target = (REPO / asset_path).resolve()
        try:
            target.relative_to(REPO)
        except ValueError:
            return ("Not Found", 404)
        if target.is_file():
            return send_from_directory(str(REPO), asset_path)
        return ("Not Found", 404)

    return static_app


def _load_real_agent_btp(agent_btp_path):
    os.environ.setdefault("FLASK_ENV", "development")
    os.environ.setdefault("DATABASE_URL", "sqlite:///:memory:")
    os.environ.setdefault("RATELIMIT_STORAGE_URI", "memory://")
    sys.path.insert(0, str(agent_btp_path))
    import agent as agent_backend  # noqa: E402
    import audience_routes  # noqa: E402

    agent_backend.app.config["TESTING"] = True
    agent_backend.limiter.reset()
    with audience_routes._audience_lock:
        audience_routes._audience_counters.clear()
        audience_routes._audience_window_started = time.time()
    return agent_backend, audience_routes


def run():
    mimetypes.add_type("font/ttf", ".ttf")
    agent_btp_path = _resolve_agent_btp_path()
    agent_backend, audience_routes = _load_real_agent_btp(agent_btp_path)

    frontend_server = make_server(FRONTEND_HOST, FRONTEND_PORT, _create_frontend_app(), threaded=True)
    backend_server = make_server(BACKEND_HOST, BACKEND_PORT, agent_backend.app, threaded=True)
    threading.Thread(target=frontend_server.serve_forever, daemon=True).start()
    threading.Thread(target=backend_server.serve_forever, daemon=True).start()

    results = []
    console_errors = []
    page_errors = []
    server_audience_options = []
    server_audience_posts = []
    audience_posts = []
    blocked_external = []

    @agent_backend.app.after_request
    def _observe_real_audience(response):
        from flask import request as flask_request
        if flask_request.path == "/api/audience":
            entry = {
                "method": flask_request.method,
                "status": response.status_code,
                "origin": flask_request.headers.get("Origin"),
                "acao": response.headers.get("Access-Control-Allow-Origin"),
                "vary": response.headers.get("Vary"),
            }
            if flask_request.method == "OPTIONS":
                server_audience_options.append(entry)
            elif flask_request.method == "POST":
                server_audience_posts.append(entry)
        return response

    def record(name, ok, detail=""):
        results.append((name, ok, detail))
        status = "PASS" if ok else "FAIL"
        print(f"{status}  {name}" + (f" ({detail})" if detail else ""))

    try:
        with sync_playwright() as p:
            try:
                browser = p.chromium.launch(headless=True)
            except Exception:
                browser = p.chromium.launch(channel="msedge", headless=True)

            context = browser.new_context()
            page = context.new_page()

            def handle_console(msg):
                if msg.type == "error":
                    txt = msg.text
                    if "ERR_FAILED" in txt or "ERR_BLOCKED" in txt:
                        return
                    console_errors.append(txt)

            page.on("console", handle_console)
            page.on("pageerror", lambda err: page_errors.append(str(err)))

            def on_response(resp):
                if resp.url == EXPECTED_AUDIENCE_URL and resp.request.method == "POST":
                    audience_posts.append({
                        "url": resp.url,
                        "method": resp.request.method,
                        "status": resp.status,
                        "acao": resp.headers.get("access-control-allow-origin"),
                        "vary": resp.headers.get("vary"),
                        "post_data": resp.request.post_data or "",
                    })

            page.on("response", on_response)

            def handle_external_route(route):
                blocked_external.append(route.request.url)
                route.abort()

            # Never intercept frontend or real agent-btp traffic so Chromium sends real CORS preflight.
            page.route(
                lambda url: not url.startswith(FRONTEND_ORIGIN)
                and not url.startswith(f"http://localhost:{BACKEND_PORT}"),
                handle_external_route,
            )

            # 1. Visit index.html with no consent
            page.goto(f"{FRONTEND_ORIGIN}/index.html", wait_until="networkidle")
            page.wait_for_selector("#batiswift-cookie-banner", timeout=5000)
            record("Banner displayed on first visit", page.locator("#batiswift-cookie-banner").is_visible())
            record("No /api/audience sent before consent", len(audience_posts) == 0 and len(server_audience_options) == 0 and len(server_audience_posts) == 0)

            api_url = page.evaluate("CONFIG.API_URL")
            record("Frontend CONFIG.API_URL targets localhost:8000", api_url == f"http://localhost:{BACKEND_PORT}", f"CONFIG.API_URL={api_url}")

            # 2. Refuse flow
            page.locator("#cookie-refuse").click()
            time.sleep(0.2)
            record("Banner closes after refuse", page.locator("#batiswift-cookie-banner").count() == 0)
            stored = page.evaluate("JSON.parse(localStorage.getItem('batiswift_cookie_consent'))")
            record("Refusal persisted", stored and stored.get("audience") is False and stored.get("version") == "1.0")
            record("No /api/audience sent after refuse", len(audience_posts) == 0 and len(server_audience_options) == 0 and len(server_audience_posts) == 0)

            # 3. Reopen preferences + keyboard Escape
            page.evaluate("window.openCookieSettings()")
            page.wait_for_selector("#batiswift-cookie-banner", timeout=5000)
            focused_id = page.evaluate("document.activeElement && document.activeElement.id")
            record("Reopen focuses #cookie-accept for keyboard", focused_id == "cookie-accept", f"focused={focused_id}")
            page.keyboard.press("Escape")
            time.sleep(0.1)
            record("Escape closes reopened banner", page.locator("#batiswift-cookie-banner").count() == 0)

            # 4. Customize accept -> real CORS OPTIONS preflight + real POST to agent-btp
            page.evaluate("window.openCookieSettings()")
            page.wait_for_selector("#batiswift-cookie-banner", timeout=5000)
            page.locator("#cookie-audience").check()
            page.locator("#cookie-customize").click()
            time.sleep(0.2)
            page.evaluate("""() => {
                window.BatiSwiftAudience.track('click_cta');
                window.BatiSwiftAudience.flush();
            }""")
            page.wait_for_timeout(800)

            record("Real POST sent to agent-btp after consent", len(audience_posts) == 1 and len(server_audience_posts) == 1, f"browser={len(audience_posts)}, server={len(server_audience_posts)}")
            if audience_posts:
                post = audience_posts[0]
                payload = json.loads(post["post_data"])
                event_types = [e.get("t") for e in payload.get("events", [])]
                record(
                    "Real POST 200 with CORS headers from agent-btp",
                    post["status"] == 200 and post["acao"] == FRONTEND_ORIGIN and post["vary"] == "Origin",
                    f"status={post['status']}, acao={post['acao']}, vary={post['vary']}",
                )
                record(
                    "Audience payload valid schema",
                    set(payload.keys()) == {"events", "ts"} and "pageview" in event_types and "event" in event_types,
                    f"types={event_types}",
                )

            counters = audience_routes.get_audience_counters_snapshot()
            record(
                "Real agent-btp counters aggregated anonymously",
                counters.get("pageview", 0) >= 1 and counters.get("click_cta", 0) >= 1,
                f"counters={counters}",
            )

            # 5. Withdraw consent -> no further sends
            page.evaluate("window.openCookieSettings()")
            page.wait_for_selector("#batiswift-cookie-banner", timeout=5000)
            page.locator("#cookie-refuse").click()
            page.wait_for_timeout(200)
            posts_before = len(audience_posts)
            server_posts_before = len(server_audience_posts)
            server_options_before = len(server_audience_options)
            page.evaluate("""() => {
                window.BatiSwiftAudience.track('click_cta');
                window.BatiSwiftAudience.flush();
            }""")
            page.wait_for_timeout(400)
            record(
                "Withdrawal stops audience sending",
                len(audience_posts) == posts_before
                and len(server_audience_posts) == server_posts_before
                and len(server_audience_options) == server_options_before,
                f"browser_posts={posts_before}->{len(audience_posts)}, server_posts={server_posts_before}->{len(server_audience_posts)}, server_options={server_options_before}->{len(server_audience_options)}",
            )

            # Explicit real HTTP CORS preflight check against running agent-btp server
            preflight_req = urllib.request.Request(
                EXPECTED_AUDIENCE_URL,
                method="OPTIONS",
                headers={
                    "Origin": FRONTEND_ORIGIN,
                    "Access-Control-Request-Method": "POST",
                    "Access-Control-Request-Headers": "Content-Type",
                },
            )
            with urllib.request.urlopen(preflight_req, timeout=5) as preflight_resp:
                record(
                    "Direct HTTP OPTIONS preflight CORS verified on live agent-btp",
                    preflight_resp.status in (200, 204)
                    and preflight_resp.headers.get("Access-Control-Allow-Origin") == FRONTEND_ORIGIN
                    and "POST" in (preflight_resp.headers.get("Access-Control-Allow-Methods") or ""),
                    f"status={preflight_resp.status}, acao={preflight_resp.headers.get('Access-Control-Allow-Origin')}, methods={preflight_resp.headers.get('Access-Control-Allow-Methods')}",
                )

            # 6. Check self-hosted resources
            local_asset_statuses = {}

            def on_asset_response(resp):
                url = resp.url
                if url.startswith(FRONTEND_ORIGIN) and any(
                    seg in url for seg in ("/assets/vendor/leaflet/", "/assets/fonts/")
                ):
                    local_asset_statuses[url.replace(FRONTEND_ORIGIN, "")] = resp.status

            page.on("response", on_asset_response)
            for p_name in ("carte.html", "carte-client.html", "profil.html"):
                page.goto(f"{FRONTEND_ORIGIN}/{p_name}", wait_until="networkidle")
                page.wait_for_timeout(200)

            record(
                "Local Leaflet JS/CSS loaded with 200",
                local_asset_statuses.get("/assets/vendor/leaflet/leaflet.js") == 200
                and local_asset_statuses.get("/assets/vendor/leaflet/leaflet.css") == 200,
                f"js={local_asset_statuses.get('/assets/vendor/leaflet/leaflet.js')}, css={local_asset_statuses.get('/assets/vendor/leaflet/leaflet.css')}",
            )
            record("Local fonts.css loaded with 200", local_asset_statuses.get("/assets/fonts/fonts.css") == 200)
            font_files = {k: v for k, v in local_asset_statuses.items() if k.endswith(".ttf")}
            record("Local TTF font files loaded with 200", bool(font_files) and all(v == 200 for v in font_files.values()))
            cdn_bad = [u for u in blocked_external if any(h in u for h in ("unpkg.com", "fonts.googleapis.com", "fonts.gstatic.com"))]
            record("Zero CDN requests for Leaflet/Google Fonts", len(cdn_bad) == 0, f"bad={cdn_bad}")
            record("Zero JS page errors", len(page_errors) == 0, f"errors={page_errors}")
            record("Zero unexpected console errors", len(console_errors) == 0, f"errors={console_errors}")

            browser.close()
    finally:
        frontend_server.shutdown()
        backend_server.shutdown()

    failed = [r for r in results if not r[1]]
    print(f"\nE2E Summary: {len(results) - len(failed)}/{len(results)} passed.")
    if failed:
        sys.exit(1)


if __name__ == "__main__":
    run()

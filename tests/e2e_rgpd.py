"""Real browser E2E verification for RGPD Sprint 01 using Playwright Python.

Dependencies (kept out of production requirements.txt):
    pip install -r requirements.txt playwright
    python -m playwright install chromium

Run locally from the repository root:
    python tests/e2e_rgpd.py
"""
import json
import mimetypes
import sys
import threading
import time
from pathlib import Path

from flask import send_from_directory
from werkzeug.serving import make_server
from playwright.sync_api import sync_playwright

REPO = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO))
import app as backend


# Serve static files from the repo on the same Flask app alongside real /api/audience.
@backend.app.route("/", defaults={"asset_path": "index.html"})
@backend.app.route("/<path:asset_path>")
def _static_preview(asset_path):
    if asset_path.startswith("api/"):
        return ("Not Found", 404)
    target = (REPO / asset_path).resolve()
    try:
        target.relative_to(REPO)
    except ValueError:
        return ("Not Found", 404)
    if target.is_file():
        return send_from_directory(str(REPO), asset_path)
    return ("Not Found", 404)


def _reset_backend_state():
    with backend._rate_lock:
        backend._rate_records.clear()
    with backend._audience_lock:
        backend._audience_counters.clear()
        backend._audience_window_started = time.time()


def run():
    mimetypes.add_type("font/ttf", ".ttf")
    _reset_backend_state()
    server = make_server("127.0.0.1", 0, backend.app, threaded=True)
    port = server.server_port
    base_url = f"http://127.0.0.1:{port}"
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()

    results = []
    console_errors = []
    page_errors = []
    audience_requests = []
    blocked_external = []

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
                    # Ignore network errors on intentionally blocked third-party origins.
                    txt = msg.text
                    if "ERR_FAILED" in txt or "ERR_BLOCKED" in txt:
                        return
                    console_errors.append(txt)

            page.on("console", handle_console)
            page.on("pageerror", lambda err: page_errors.append(str(err)))

            def handle_route(route):
                url = route.request.url
                if url == "http://localhost:8000/api/audience":
                    if route.request.method == "OPTIONS":
                        route.fulfill(
                            status=204,
                            headers={
                                "Access-Control-Allow-Origin": base_url,
                                "Access-Control-Allow-Methods": "POST, OPTIONS",
                                "Access-Control-Allow-Headers": "Content-Type",
                            },
                        )
                        return
                    if route.request.method == "POST":
                        body = route.request.post_data or ""
                        audience_requests.append(body)
                        # Validate and aggregate via the real Flask /api/audience handler.
                        with backend.app.test_client() as client:
                            resp = client.post(
                                "/api/audience",
                                data=body,
                                content_type="application/json",
                            )
                        route.fulfill(
                            status=resp.status_code,
                            content_type="application/json",
                            body=resp.get_data(as_text=True),
                            headers={"Access-Control-Allow-Origin": base_url},
                        )
                        return
                if url.startswith(base_url):
                    if url.endswith("/api/audience") and route.request.method == "POST":
                        audience_requests.append(route.request.post_data or "")
                    route.continue_()
                else:
                    blocked_external.append(url)
                    route.abort()

            page.route("**/*", handle_route)

            # 1. Visit index.html with no consent
            page.goto(f"{base_url}/index.html", wait_until="networkidle")
            page.wait_for_selector("#batiswift-cookie-banner", timeout=5000)
            banner = page.locator("#batiswift-cookie-banner")
            record("Banner displayed on first visit", banner.is_visible())
            record("No /api/audience sent before consent", len(audience_requests) == 0, f"count={len(audience_requests)}")

            has_manage = page.evaluate("typeof window.openCookieSettings === 'function'")
            record("openCookieSettings API available", has_manage)

            # 2. Refuse flow
            page.locator("#cookie-refuse").click()
            time.sleep(0.2)
            record("Banner closes after refuse", page.locator("#batiswift-cookie-banner").count() == 0)
            stored = page.evaluate("JSON.parse(localStorage.getItem('batiswift_cookie_consent'))")
            record("Refusal persisted", stored and stored.get("audience") is False and stored.get("version") == "1.0")
            record("No /api/audience sent after refuse", len(audience_requests) == 0, f"count={len(audience_requests)}")

            # 3. Reopen preferences + keyboard Escape
            page.evaluate("window.openCookieSettings()")
            page.wait_for_selector("#batiswift-cookie-banner", timeout=5000)
            focused_id = page.evaluate("document.activeElement && document.activeElement.id")
            record("Reopen focuses #cookie-accept for keyboard", focused_id == "cookie-accept", f"focused={focused_id}")
            page.keyboard.press("Escape")
            time.sleep(0.1)
            record("Escape closes reopened banner", page.locator("#batiswift-cookie-banner").count() == 0)

            # 4. Customize (enable audience)
            page.evaluate("window.openCookieSettings()")
            page.wait_for_selector("#batiswift-cookie-banner", timeout=5000)
            page.locator("#cookie-audience").check()
            page.locator("#cookie-customize").click()
            time.sleep(0.2)
            stored = page.evaluate("JSON.parse(localStorage.getItem('batiswift_cookie_consent'))")
            record("Customize accepts audience", stored and stored.get("audience") is True)
            enabled = page.evaluate("window.BatiSwiftAudience.enabled()")
            record("Audience enabled after customize accept", enabled is True)

            # Flush and confirm real Flask /api/audience returns 200 and updates counters
            page.evaluate("""() => {
                window.BatiSwiftAudience.track('click_cta');
                window.BatiSwiftAudience.flush();
            }""")
            page.wait_for_timeout(400)
            record("Audience request sent after consent", len(audience_requests) == 1, f"count={len(audience_requests)}")
            if audience_requests:
                payload = json.loads(audience_requests[0])
                event_types = [e.get("t") for e in payload.get("events", [])]
                record(
                    "Audience payload valid schema",
                    set(payload.keys()) == {"events", "ts"} and "pageview" in event_types and "event" in event_types,
                    f"types={event_types}",
                )
            record(
                "Backend counters aggregated anonymously",
                backend._audience_counters.get("pageview", 0) >= 1 and backend._audience_counters.get("click_cta", 0) >= 1,
                f"counters={backend._audience_counters}",
            )

            # 5. Withdraw consent & confirm no further sends
            page.evaluate("window.openCookieSettings()")
            page.wait_for_selector("#batiswift-cookie-banner", timeout=5000)
            page.locator("#cookie-refuse").click()
            page.wait_for_timeout(200)
            count_before = len(audience_requests)
            page.evaluate("""() => {
                window.BatiSwiftAudience.track('click_cta');
                window.BatiSwiftAudience.flush();
            }""")
            page.wait_for_timeout(300)
            record("Withdrawal stops audience sending", len(audience_requests) == count_before, f"before={count_before}, after={len(audience_requests)}")

            # 6. Check self-hosted resources on carte.html, carte-client.html, profil.html
            local_asset_statuses = {}

            def on_response(resp):
                url = resp.url
                if url.startswith(base_url) and any(
                    seg in url for seg in ("/assets/vendor/leaflet/", "/assets/fonts/")
                ):
                    local_asset_statuses[url.replace(base_url, "")] = resp.status

            page.on("response", on_response)
            for p_name in ("carte.html", "carte-client.html", "profil.html"):
                page.goto(f"{base_url}/{p_name}", wait_until="networkidle")
                page.wait_for_timeout(200)

            leaflet_js_ok = local_asset_statuses.get("/assets/vendor/leaflet/leaflet.js") == 200
            leaflet_css_ok = local_asset_statuses.get("/assets/vendor/leaflet/leaflet.css") == 200
            fonts_css_ok = local_asset_statuses.get("/assets/fonts/fonts.css") == 200
            record(
                "Local Leaflet JS/CSS loaded with 200",
                leaflet_js_ok and leaflet_css_ok,
                f"js={local_asset_statuses.get('/assets/vendor/leaflet/leaflet.js')}, css={local_asset_statuses.get('/assets/vendor/leaflet/leaflet.css')}",
            )
            record("Local fonts.css loaded with 200", fonts_css_ok, f"status={local_asset_statuses.get('/assets/fonts/fonts.css')}")
            font_files = {k: v for k, v in local_asset_statuses.items() if k.endswith(".ttf")}
            record("Local TTF font files loaded with 200", bool(font_files) and all(v == 200 for v in font_files.values()), f"files={font_files}")

            cdn_bad = [u for u in blocked_external if any(h in u for h in ("unpkg.com", "fonts.googleapis.com", "fonts.gstatic.com"))]
            record("Zero CDN requests for Leaflet/Google Fonts", len(cdn_bad) == 0, f"bad={cdn_bad}")
            record("Zero JS page errors", len(page_errors) == 0, f"errors={page_errors}")
            record("Zero unexpected console errors", len(console_errors) == 0, f"errors={console_errors}")

            browser.close()
    finally:
        server.shutdown()

    failed = [r for r in results if not r[1]]
    print(f"\nE2E Summary: {len(results) - len(failed)}/{len(results)} passed.")
    if failed:
        sys.exit(1)


if __name__ == "__main__":
    run()

"""Static regression checks for public SEO metadata and consent-gated audience code."""

from html.parser import HTMLParser
from pathlib import Path

import pytest


ROOT = Path(__file__).resolve().parent


class HeadMetadataParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.in_head = False
        self.metadata: dict[str, list[str]] = {}

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        values = dict(attrs)
        if tag == "head":
            self.in_head = True
        elif tag == "meta" and self.in_head:
            key = values.get("property") or values.get("name")
            content = values.get("content")
            if key and content:
                self.metadata.setdefault(key, []).append(content)
        elif tag == "link" and self.in_head and values.get("rel") == "canonical":
            href = values.get("href")
            if href:
                self.metadata.setdefault("canonical", []).append(href)

    def handle_endtag(self, tag: str) -> None:
        if tag == "head":
            self.in_head = False


@pytest.mark.parametrize(
    ("page", "canonical"),
    [
        ("index.html", "https://batiswift.com/"),
        ("cgu.html", "https://batiswift.com/cgu.html"),
        ("mentions-legales.html", "https://batiswift.com/mentions-legales.html"),
        ("vitrine.html", "https://batiswift.com/vitrine.html"),
    ],
)
def test_public_pages_keep_production_canonical_and_social_urls(page: str, canonical: str) -> None:
    parser = HeadMetadataParser()
    parser.feed((ROOT / page).read_text(encoding="utf-8-sig"))
    assert parser.metadata.get("canonical") == [canonical]
    assert parser.metadata.get("og:url") == [canonical]
    assert parser.metadata.get("twitter:url") == [canonical]


@pytest.mark.parametrize("footer_name", ["footer.html", "footer-minimal.html"])
def test_footer_loads_audience_tracker_after_cookie_consent_manager(footer_name: str) -> None:
    footer = (ROOT / footer_name).read_text(encoding="utf-8-sig")
    consent_script = footer.index('<script src="/js/cookie-consent.js"></script>')
    audience_script = footer.index('<script src="/js/audience.js"></script>')
    assert consent_script < audience_script
    assert "Gestion des cookies" in footer


def test_audience_tracking_requires_and_respects_optional_consent() -> None:
    consent = (ROOT / "js/cookie-consent.js").read_text(encoding="utf-8-sig")
    audience = (ROOT / "js/audience.js").read_text(encoding="utf-8-sig")
    assert "audience: false" in consent
    assert "setConsent({ essential: true, audience: true })" in consent
    assert "setConsent({ essential: true, audience: false })" in consent
    assert "isCookieConsented('audience')" in audience
    assert "document.addEventListener('cookie:consent'" in audience
    assert "disable();" in audience
    assert "BatiSwiftCookieConsentLoaded" in consent
    assert "BatiSwiftAudienceLoaded" in audience


def test_pro_laz_actions_expose_confirmation_cancellation_and_results() -> None:
    source = (ROOT / "app-ai/js/pro-agent.js").read_text(encoding="utf-8-sig")
    assert "/api/pro/v1/actions" in source
    assert "/confirm" in source
    assert "/cancel" in source
    assert "loadLazPendingActions" in source
    assert "laz_result" in source


def test_laz_disconnect_revokes_server_side_before_clearing_context() -> None:
    source = (ROOT / "app-ai/js/pro-agent.js").read_text(encoding="utf-8-sig")
    revoke = source.index("AIApi.post('/api/artisan/laz-sync/revoke'")
    clear = source.index("lazState.companyId = null", revoke)
    assert revoke < clear
    assert "Révocation Laz impossible" in source


def test_map_and_font_resources_are_self_hosted() -> None:
    for page in ("carte.html", "carte-client.html"):
        source = (ROOT / page).read_text(encoding="utf-8-sig")
        assert "unpkg.com" not in source
        assert "/assets/vendor/leaflet/leaflet.css" in source
        assert "/assets/vendor/leaflet/leaflet.js" in source

    for stylesheet in ("css/style.css", "css/industrial-editorial.css"):
        source = (ROOT / stylesheet).read_text(encoding="utf-8-sig")
        assert "fonts.googleapis.com" not in source
        assert "../assets/fonts/fonts.css" in source

    profile = (ROOT / "profil.html").read_text(encoding="utf-8-sig")
    assert "fonts.googleapis.com" not in profile
    assert "fonts.gstatic.com" not in profile
    assert "/assets/fonts/fonts.css" in profile

    for asset in (
        "assets/vendor/leaflet/leaflet.js",
        "assets/vendor/leaflet/leaflet.css",
        "assets/vendor/leaflet/LICENSE",
        "assets/fonts/fonts.css",
        "assets/fonts/OFL-Cormorant-Garamond.txt",
        "assets/fonts/OFL-DM-Sans.txt",
    ):
        assert (ROOT / asset).is_file(), asset


def test_rgpd_drafts_keep_unverified_information_explicit() -> None:
    for document in (
        "docs/rgpd/politique-confidentialite-brouillon.md",
        "docs/rgpd/mentions-legales-brouillon.md",
    ):
        source = (ROOT / document).read_text(encoding="utf-8-sig")
        assert "[À CONFIRMER :" in source
        assert "Document de travail, non publié" in source

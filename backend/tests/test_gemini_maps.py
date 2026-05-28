"""Tests for app/providers/gemini_maps.py.

All tests mock httpx.AsyncClient to avoid live Google API calls.
Tests verify URL construction and response parsing.
"""

from __future__ import annotations

import json
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
import pytest_asyncio


# ---------------------------------------------------------------------------
# Helpers — build mock HTTP responses
# ---------------------------------------------------------------------------


def _mock_response(status_code: int, body: dict) -> MagicMock:
    resp = MagicMock()
    resp.status_code = status_code
    resp.json.return_value = body
    resp.raise_for_status = MagicMock()
    if status_code >= 400:
        from httpx import HTTPStatusError, Request, Response
        resp.raise_for_status.side_effect = HTTPStatusError(
            f"HTTP {status_code}",
            request=MagicMock(spec=Request),
            response=MagicMock(spec=Response, status_code=status_code),
        )
    return resp


# Geocoding success response fixture
_GEO_OK = {
    "status": "OK",
    "results": [
        {
            "formatted_address": "Tata Motors Limited, Mumbai, Maharashtra, India",
            "geometry": {
                "location": {"lat": 19.0596, "lng": 72.8295}
            },
        }
    ],
}

# Directions success response fixture
_DIRECTIONS_OK = {
    "status": "OK",
    "routes": [
        {
            "overview_polyline": {"points": "abc123encodedpolyline"},
            "legs": [
                {
                    "distance": {"value": 12345, "text": "12.3 km"},
                    "duration": {"value": 1800, "text": "30 mins"},
                }
            ],
        }
    ],
}

# Zero results response
_GEO_ZERO = {"status": "ZERO_RESULTS", "results": []}

# Error status response
_GEO_ERROR = {"status": "REQUEST_DENIED", "results": []}


# ---------------------------------------------------------------------------
# Ensure API key is set for all tests
# ---------------------------------------------------------------------------

@pytest.fixture(autouse=True)
def set_api_key(monkeypatch):
    monkeypatch.setenv("GEMINI_MAPS_API_KEY", "test-api-key-123")


# ---------------------------------------------------------------------------
# get_static_map tests
# ---------------------------------------------------------------------------

class TestGetStaticMap:
    @pytest.mark.asyncio
    async def test_returns_url_string(self):
        from app.providers.gemini_maps import get_static_map

        url = await get_static_map(center_lat=19.076, center_lng=72.877)
        assert isinstance(url, str)
        assert "maps.googleapis.com" in url

    @pytest.mark.asyncio
    async def test_url_contains_center_coords(self):
        from app.providers.gemini_maps import get_static_map

        url = await get_static_map(center_lat=19.0596, center_lng=72.8295, zoom=14)
        assert "19.0596" in url
        assert "72.8295" in url
        assert "zoom=14" in url

    @pytest.mark.asyncio
    async def test_url_contains_api_key(self):
        from app.providers.gemini_maps import get_static_map

        url = await get_static_map(center_lat=0.0, center_lng=0.0)
        assert "key=test-api-key-123" in url

    @pytest.mark.asyncio
    async def test_url_contains_size(self):
        from app.providers.gemini_maps import get_static_map

        url = await get_static_map(
            center_lat=0.0, center_lng=0.0, size_px=(800, 400)
        )
        assert "800x400" in url

    @pytest.mark.asyncio
    async def test_markers_in_url(self):
        from app.providers.gemini_maps import get_static_map
        import urllib.parse

        markers = [{"lat": 19.07, "lng": 72.87, "color": "blue", "label": "A"}]
        url = await get_static_map(center_lat=0.0, center_lng=0.0, markers=markers)
        # URL-decoded form for assertion since urlencode encodes ":" as "%3A"
        decoded = urllib.parse.unquote(url)
        assert "markers=" in decoded
        assert "color:blue" in decoded

    @pytest.mark.asyncio
    async def test_raises_when_key_missing(self, monkeypatch):
        monkeypatch.delenv("GEMINI_MAPS_API_KEY", raising=False)
        from app.providers.gemini_maps import get_static_map
        from app.providers.exceptions import ProviderUnavailable

        with pytest.raises(ProviderUnavailable, match="GEMINI_MAPS_API_KEY"):
            await get_static_map(center_lat=0.0, center_lng=0.0)


# ---------------------------------------------------------------------------
# geocode tests
# ---------------------------------------------------------------------------

class TestGeocode:
    @pytest.mark.asyncio
    async def test_returns_lat_lng_on_success(self):
        mock_resp = _mock_response(200, _GEO_OK)
        with patch("httpx.AsyncClient.get", new_callable=AsyncMock, return_value=mock_resp):
            from app.providers.gemini_maps import geocode

            result = await geocode("Tata Motors Limited, Mumbai")

        assert result is not None
        assert abs(result["lat"] - 19.0596) < 0.001
        assert abs(result["lng"] - 72.8295) < 0.001
        assert "Mumbai" in result["formatted_address"]

    @pytest.mark.asyncio
    async def test_returns_none_on_zero_results(self):
        mock_resp = _mock_response(200, _GEO_ZERO)
        with patch("httpx.AsyncClient.get", new_callable=AsyncMock, return_value=mock_resp):
            from app.providers.gemini_maps import geocode

            result = await geocode("nonexistent place xyzzy")
        assert result is None

    @pytest.mark.asyncio
    async def test_raises_on_api_error_status(self):
        mock_resp = _mock_response(200, _GEO_ERROR)
        from app.providers.exceptions import ProviderUnavailable
        with patch("httpx.AsyncClient.get", new_callable=AsyncMock, return_value=mock_resp):
            from app.providers.gemini_maps import geocode

            with pytest.raises(ProviderUnavailable, match="REQUEST_DENIED"):
                await geocode("any address")

    @pytest.mark.asyncio
    async def test_raises_on_http_error(self):
        mock_resp = _mock_response(403, {})
        from app.providers.exceptions import ProviderUnavailable
        with patch("httpx.AsyncClient.get", new_callable=AsyncMock, return_value=mock_resp):
            from app.providers.gemini_maps import geocode

            with pytest.raises(ProviderUnavailable):
                await geocode("any address")

    @pytest.mark.asyncio
    async def test_url_contains_address_param(self):
        """Verify the correct address is passed to the API endpoint."""
        mock_resp = _mock_response(200, _GEO_OK)
        captured_params = {}

        async def mock_get(url, params=None, **kwargs):
            captured_params.update(params or {})
            return mock_resp

        with patch("httpx.AsyncClient.get", new_callable=AsyncMock, side_effect=mock_get):
            from app.providers.gemini_maps import geocode

            await geocode("Tata Motors Limited, Mumbai")

        assert captured_params.get("address") == "Tata Motors Limited, Mumbai"
        assert captured_params.get("key") == "test-api-key-123"


# ---------------------------------------------------------------------------
# reverse_geocode tests
# ---------------------------------------------------------------------------

class TestReverseGeocode:
    @pytest.mark.asyncio
    async def test_returns_formatted_address(self):
        mock_resp = _mock_response(200, _GEO_OK)
        with patch("httpx.AsyncClient.get", new_callable=AsyncMock, return_value=mock_resp):
            from app.providers.gemini_maps import reverse_geocode

            result = await reverse_geocode(19.0596, 72.8295)

        assert result is not None
        assert "formatted_address" in result

    @pytest.mark.asyncio
    async def test_latlng_param_format(self):
        """Verify lat,lng is passed correctly to the API."""
        mock_resp = _mock_response(200, _GEO_OK)
        captured_params = {}

        async def mock_get(url, params=None, **kwargs):
            captured_params.update(params or {})
            return mock_resp

        with patch("httpx.AsyncClient.get", new_callable=AsyncMock, side_effect=mock_get):
            from app.providers.gemini_maps import reverse_geocode

            await reverse_geocode(19.0596, 72.8295)

        assert captured_params.get("latlng") == "19.0596,72.8295"

    @pytest.mark.asyncio
    async def test_returns_none_on_zero_results(self):
        mock_resp = _mock_response(200, _GEO_ZERO)
        with patch("httpx.AsyncClient.get", new_callable=AsyncMock, return_value=mock_resp):
            from app.providers.gemini_maps import reverse_geocode

            result = await reverse_geocode(0.0, 0.0)
        assert result is None


# ---------------------------------------------------------------------------
# get_route_polyline tests
# ---------------------------------------------------------------------------

class TestGetRoutePolyline:
    @pytest.mark.asyncio
    async def test_returns_polyline_distance_duration(self):
        mock_resp = _mock_response(200, _DIRECTIONS_OK)
        with patch("httpx.AsyncClient.get", new_callable=AsyncMock, return_value=mock_resp):
            from app.providers.gemini_maps import get_route_polyline

            result = await get_route_polyline(
                origin="Mumbai", destination="Pune"
            )

        assert result["polyline"] == "abc123encodedpolyline"
        assert result["distance_m"] == 12345
        assert result["duration_s"] == 1800
        assert "static_map_url" in result

    @pytest.mark.asyncio
    async def test_static_map_url_contains_polyline(self):
        import urllib.parse
        mock_resp = _mock_response(200, _DIRECTIONS_OK)
        with patch("httpx.AsyncClient.get", new_callable=AsyncMock, return_value=mock_resp):
            from app.providers.gemini_maps import get_route_polyline

            result = await get_route_polyline(
                origin="Mumbai", destination="Pune"
            )

        # URL may be percent-encoded; check decoded form
        decoded = urllib.parse.unquote(result["static_map_url"])
        assert "enc:abc123encodedpolyline" in decoded

    @pytest.mark.asyncio
    async def test_passes_travel_mode(self):
        mock_resp = _mock_response(200, _DIRECTIONS_OK)
        captured_params = {}

        async def mock_get(url, params=None, **kwargs):
            captured_params.update(params or {})
            return mock_resp

        with patch("httpx.AsyncClient.get", new_callable=AsyncMock, side_effect=mock_get):
            from app.providers.gemini_maps import get_route_polyline

            await get_route_polyline(
                origin="Mumbai", destination="Pune", travel_mode="walking"
            )

        assert captured_params.get("mode") == "walking"

    @pytest.mark.asyncio
    async def test_raises_on_no_routes(self):
        mock_resp = _mock_response(200, {"status": "OK", "routes": []})
        from app.providers.exceptions import ProviderUnavailable
        with patch("httpx.AsyncClient.get", new_callable=AsyncMock, return_value=mock_resp):
            from app.providers.gemini_maps import get_route_polyline

            with pytest.raises(ProviderUnavailable, match="no routes"):
                await get_route_polyline(origin="A", destination="B")

    @pytest.mark.asyncio
    async def test_raises_on_not_found_status(self):
        mock_resp = _mock_response(200, {"status": "NOT_FOUND", "routes": []})
        from app.providers.exceptions import ProviderUnavailable
        with patch("httpx.AsyncClient.get", new_callable=AsyncMock, return_value=mock_resp):
            from app.providers.gemini_maps import get_route_polyline

            with pytest.raises(ProviderUnavailable, match="NOT_FOUND"):
                await get_route_polyline(origin="A", destination="B")

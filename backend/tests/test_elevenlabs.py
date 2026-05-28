"""Phase H.1 — ElevenLabs TTS provider tests.

Tests:
  1. synthesize_returns_audio_bytes — mock httpx to return MP3 bytes
  2. synthesize_caches_by_text — second call doesn't hit httpx
  3. synthesize_raises_when_key_missing — ProviderUnavailable raised
  4. voice_endpoint_fallback_no_key — 503 + {fallback: "browser"} when no key
  5. voice_endpoint_returns_audio — 200 audio/mpeg bytes when key present
  6. voice_endpoint_rate_info — endpoint exists at correct path
"""

from __future__ import annotations

import os
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from httpx import Response as HttpxResponse


# ---------------------------------------------------------------------------
# Test 1 — synthesize() returns audio bytes when httpx returns 200
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_synthesize_returns_audio_bytes():
    """synthesize() should return raw bytes when ElevenLabs responds 200."""
    from app.providers import elevenlabs as el

    # Patch the key and clear cache
    el._CACHE.clear()

    with patch.dict(os.environ, {"ELEVENLABS_API_KEY": "test-key-abc"}):
        # Re-initialise settings to pick up env var
        from app.config import settings
        settings.elevenlabs_api_key = "test-key-abc"

        fake_audio = b"\xff\xfb\x10\x00" * 100  # fake MP3-like bytes

        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_response.content = fake_audio

        mock_client = AsyncMock()
        mock_client.post = AsyncMock(return_value=mock_response)
        mock_client.__aenter__ = AsyncMock(return_value=mock_client)
        mock_client.__aexit__ = AsyncMock(return_value=None)

        with patch("app.providers.elevenlabs.httpx.AsyncClient", return_value=mock_client):
            result = await el.synthesize("Hello from Tata", "test-voice-id")

    assert isinstance(result, bytes)
    assert len(result) > 0
    assert result == fake_audio


# ---------------------------------------------------------------------------
# Test 2 — synthesize() caches by text (second call doesn't hit httpx)
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_synthesize_caches_by_text():
    """Second call with the same text+voice should return from cache without httpx."""
    from app.providers import elevenlabs as el

    el._CACHE.clear()

    from app.config import settings
    settings.elevenlabs_api_key = "test-key-cache"

    fake_audio = b"\xff\xfb\x20\x00" * 50

    mock_response = MagicMock()
    mock_response.status_code = 200
    mock_response.content = fake_audio

    mock_client = AsyncMock()
    mock_client.post = AsyncMock(return_value=mock_response)
    mock_client.__aenter__ = AsyncMock(return_value=mock_client)
    mock_client.__aexit__ = AsyncMock(return_value=None)

    with patch("app.providers.elevenlabs.httpx.AsyncClient", return_value=mock_client):
        first = await el.synthesize("Cached text", "voice-x")
        second = await el.synthesize("Cached text", "voice-x")

    # httpx.post should only have been called ONCE (second time from cache)
    assert mock_client.post.call_count == 1
    assert first == second == fake_audio


# ---------------------------------------------------------------------------
# Test 3 — synthesize() raises ProviderUnavailable when key missing
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_synthesize_raises_when_key_missing():
    """synthesize() must raise ProviderUnavailable when the API key is empty."""
    from app.providers import elevenlabs as el
    from app.providers.exceptions import ProviderUnavailable

    el._CACHE.clear()

    from app.config import settings
    settings.elevenlabs_api_key = ""

    with pytest.raises(ProviderUnavailable, match="API key"):
        await el.synthesize("This should fail", None)

    # Restore for other tests
    settings.elevenlabs_api_key = "test-key-abc"


# ---------------------------------------------------------------------------
# Test 4 — /api/voice/synthesize returns 503 + fallback when no key
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_voice_endpoint_fallback_no_key():
    """Voice endpoint returns 503 {fallback: browser} when ElevenLabs key missing."""
    from httpx import ASGITransport, AsyncClient
    from app.main import app
    from app.config import settings

    settings.elevenlabs_api_key = ""

    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        response = await client.post(
            "/api/voice/synthesize",
            json={"text": "Hello Tata"},
        )

    assert response.status_code == 503
    body = response.json()
    assert body["fallback"] == "browser"

    settings.elevenlabs_api_key = "test-key-abc"


# ---------------------------------------------------------------------------
# Test 5 — /api/voice/synthesize returns audio when key present
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_voice_endpoint_returns_audio():
    """Voice endpoint returns audio/mpeg bytes when ElevenLabs responds 200."""
    from httpx import ASGITransport, AsyncClient
    from app.main import app
    from app.config import settings
    from app.providers import elevenlabs as el

    el._CACHE.clear()
    settings.elevenlabs_api_key = "test-key-live"

    fake_audio = b"\xff\xfb\x90\x00" * 200

    mock_response = MagicMock()
    mock_response.status_code = 200
    mock_response.content = fake_audio

    mock_client = AsyncMock()
    mock_client.post = AsyncMock(return_value=mock_response)
    mock_client.__aenter__ = AsyncMock(return_value=mock_client)
    mock_client.__aexit__ = AsyncMock(return_value=None)

    with patch("app.providers.elevenlabs.httpx.AsyncClient", return_value=mock_client):
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://test"
        ) as client:
            response = await client.post(
                "/api/voice/synthesize",
                json={"text": "Hello Tata Motors"},
            )

    assert response.status_code == 200
    assert "audio" in response.headers.get("content-type", "")

    # Restore
    settings.elevenlabs_api_key = ""


# ---------------------------------------------------------------------------
# Test 6 — agent.thinking field is populated in SubAgentOutput
# ---------------------------------------------------------------------------

def test_sub_agent_output_has_thinking_field():
    """SubAgentOutput should accept and store the thinking field."""
    from app.graphs.state import SubAgentOutput

    output = SubAgentOutput(
        summary="Test summary",
        structured={"key": "value"},
        thinking=["User wants Nexon EV", "Price check for Bengaluru"],
    )

    assert isinstance(output.thinking, list)
    assert len(output.thinking) == 2
    assert "Nexon EV" in output.thinking[0]


# ---------------------------------------------------------------------------
# Test 7 — /api/agents returns a list of agent metadata
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_agents_list_endpoint():
    """GET /api/agents returns a list of sub-agent metadata dicts."""
    from httpx import ASGITransport, AsyncClient
    from app.main import app

    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        response = await client.get("/api/agents")

    assert response.status_code == 200
    data = response.json()
    assert isinstance(data, list)
    assert len(data) > 0

    # Every entry has required fields
    for entry in data:
        assert "name" in entry
        assert "display_name" in entry
        assert "charter" in entry
        assert "lifecycle_stage" in entry
        assert "icon" in entry
        assert "tools" in entry
        assert isinstance(entry["tools"], list)

    # Sales agent should be present
    names = [e["name"] for e in data]
    assert "sales" in names


# ---------------------------------------------------------------------------
# Test 8 — /api/agents/sales/turns streams SSE events
# ---------------------------------------------------------------------------

def test_agent_direct_turn_streams_events():
    """POST /api/agents/sales/turns should stream SSE events.

    Uses the synchronous TestClient (starlette) to avoid asyncpg event loop
    teardown collision when run alongside the full test suite.
    """
    from fastapi.testclient import TestClient
    from app.main import app

    with TestClient(app=app) as client:
        response = client.post(
            "/api/agents/sales/turns",
            json={"text": "Show me the Curvv EV"},
            headers={"Accept": "text/event-stream"},
        )

    assert response.status_code == 200
    body = response.text
    assert "turn.start" in body or "token.delta" in body or "turn.complete" in body


# ---------------------------------------------------------------------------
# Test 9 — /api/agents/unknown/turns returns 404
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_agent_direct_turn_unknown_agent():
    """POST /api/agents/nonexistent/turns should return 404."""
    from httpx import ASGITransport, AsyncClient
    from app.main import app

    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        response = await client.post(
            "/api/agents/nonexistent_agent_xyz/turns",
            json={"text": "Hello"},
        )

    assert response.status_code == 404

"""M1 spine tests — no Postgres needed; audit logger and DB ping are mocked."""

from unittest.mock import AsyncMock, patch

import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app


@pytest.fixture
def anyio_backend():
    """Use asyncio backend for anyio."""
    return "asyncio"


@pytest.fixture
async def client():
    """Async test client wrapping the FastAPI app."""
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as ac:
        yield ac


async def test_health_ok(client: AsyncClient) -> None:
    """GET /api/health returns 200 and status=ok."""
    response = await client.get("/api/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert "time" in body


async def test_health_providers_shape(client: AsyncClient) -> None:
    """GET /api/health/providers returns a dict with the four expected keys."""
    response = await client.get("/api/health/providers")
    assert response.status_code == 200
    body = response.json()
    for key in ("gemini", "openai", "gemini_image", "mocks_enabled"):
        assert key in body, f"Missing key: {key}"


async def test_smoke_audit_calls_logger(client: AsyncClient) -> None:
    """POST /api/_smoke/audit returns 200 and invokes the audit logger."""
    with patch("app.api.smoke.audit.log", new_callable=AsyncMock) as mock_log:
        response = await client.post("/api/_smoke/audit")
    assert response.status_code == 200
    assert response.json() == {"ok": True}
    mock_log.assert_called_once_with("_smoke", payload={"source": "smoke"})

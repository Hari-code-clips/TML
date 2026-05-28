"""Documents tools — list and fetch vehicle documents with mock signed URLs.

Registered at import time.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from uuid import uuid4

from pydantic import BaseModel, ConfigDict

from app.tools.registry import ReversibilityTag, Tool, register_tool


# ---------------------------------------------------------------------------
# Mock document store
# ---------------------------------------------------------------------------

_DOCS_BY_VIN: dict[str, list[dict]] = {}

_DOCUMENT_TEMPLATES = [
    {
        "type": "rc",
        "display_name": "Registration Certificate (RC)",
        "valid_until": None,  # RC doesn't expire
        "size_bytes": 512_000,
    },
    {
        "type": "insurance",
        "display_name": "Comprehensive Insurance Certificate",
        "valid_until_days_from_now": 120,  # expires soon-ish for demo
        "size_bytes": 256_000,
    },
    {
        "type": "warranty",
        "display_name": "Warranty Card",
        "valid_until_years_from_now": 3,
        "size_bytes": 128_000,
    },
    {
        "type": "manual",
        "display_name": "Owner's Manual",
        "valid_until": None,
        "size_bytes": 8_192_000,
    },
    {
        "type": "service_history",
        "display_name": "Service History",
        "valid_until": None,
        "size_bytes": 64_000,
    },
]


def _get_docs_for_vin(vin: str) -> list[dict]:
    """Return (or lazily create) mock document metadata for a VIN."""
    if vin not in _DOCS_BY_VIN:
        now = datetime.now(timezone.utc)
        docs = []
        for tmpl in _DOCUMENT_TEMPLATES:
            doc_id = f"DOC-{uuid4().hex[:8].upper()}"
            valid_until = None
            if tmpl.get("valid_until_days_from_now"):
                valid_until = (now + timedelta(days=tmpl["valid_until_days_from_now"])).isoformat()
            elif tmpl.get("valid_until_years_from_now"):
                valid_until = (now + timedelta(days=tmpl["valid_until_years_from_now"] * 365)).isoformat()
            docs.append({
                "document_id": doc_id,
                "type": tmpl["type"],
                "display_name": tmpl["display_name"],
                "valid_until": valid_until,
                "size_bytes": tmpl["size_bytes"],
            })
        _DOCS_BY_VIN[vin] = docs
    return _DOCS_BY_VIN[vin]


# ---------------------------------------------------------------------------
# Parameter models
# ---------------------------------------------------------------------------


class ListDocumentsParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    vin: str


class FetchDocumentUrlParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    vin: str
    document_id: str


# ---------------------------------------------------------------------------
# Handlers
# ---------------------------------------------------------------------------


async def _handle_list_documents(vin: str) -> dict:
    """Return metadata for all documents on file for a VIN."""
    docs = _get_docs_for_vin(vin)
    return {"vin": vin, "documents": docs, "count": len(docs)}


async def _handle_fetch_document_url(vin: str, document_id: str) -> dict:
    """Return a signed S3-style URL with 15-minute TTL."""
    docs = _get_docs_for_vin(vin)
    doc = next((d for d in docs if d["document_id"] == document_id), None)
    if not doc:
        return {"error": f"Document '{document_id}' not found for VIN '{vin}'."}

    expires_at = (datetime.now(timezone.utc) + timedelta(minutes=15)).isoformat()
    signed_url = (
        f"https://tata-docs-mock.s3.ap-south-1.amazonaws.com/"
        f"{vin}/{document_id}/{doc['type']}.pdf"
        f"?X-Amz-Expires=900&X-Amz-Signature={uuid4().hex}"
    )

    return {
        "document_id": document_id,
        "vin": vin,
        "type": doc["type"],
        "display_name": doc["display_name"],
        "download_url": signed_url,
        "expires_at": expires_at,
        "url_expires_in_seconds": 900,
    }


# ---------------------------------------------------------------------------
# Tool registrations
# ---------------------------------------------------------------------------

register_tool(Tool(
    name="list_documents",
    description=(
        "List all vehicle documents on file for a VIN. "
        "Returns metadata: type, display name, validity, size. "
        "Requires authenticated customer."
    ),
    parameters=ListDocumentsParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_list_documents,
    owner_agent="documents",
))

register_tool(Tool(
    name="fetch_document_url",
    description=(
        "Get a signed download URL for a specific vehicle document. "
        "URL has a 15-minute TTL. Requires authenticated customer."
    ),
    parameters=FetchDocumentUrlParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_fetch_document_url,
    owner_agent="documents",
))

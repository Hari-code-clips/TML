"""Catalog API — model detail endpoint.

GET /api/catalog/models/{model_id}  — return model details for the landing page preload.
"""

from __future__ import annotations

from fastapi import APIRouter, HTTPException
from sqlalchemy import select

from app.db.models import ModelCatalog
from app.db.session import AsyncSessionLocal

router = APIRouter(prefix="/catalog", tags=["catalog"])


@router.get("/models/{model_id}")
async def get_model(model_id: str) -> dict:
    """Return full model details by ID."""
    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(ModelCatalog).where(ModelCatalog.id == model_id)
        )
        model = result.scalar_one_or_none()

    if model is None:
        raise HTTPException(status_code=404, detail=f"Model '{model_id}' not found")

    return {
        "id": model.id,
        "display_name": model.display_name,
        "tagline": model.tagline,
        "tagline_long": model.tagline_long,
        "body_style": model.body_style,
        "segment": model.segment,
        "powertrain": model.powertrain,
        "starting_price_inr": model.starting_price_inr,
        "hero_image_key": model.hero_image_key,
        "nav_image_key": model.nav_image_key,
        "details_url": model.details_url,
        "book_url": model.book_url,
        "battery_kwh_options": model.battery_kwh_options,
        "claimed_range_km": model.claimed_range_km,
        "variants": model.variants,
        "colors": model.colors,
        "key_features": model.key_features,
        "specs": model.specs,
        "gallery_image_urls": model.gallery_image_urls,
    }


@router.get("/models")
async def list_models() -> dict:
    """Return all models in the catalog."""
    async with AsyncSessionLocal() as db:
        result = await db.execute(select(ModelCatalog).order_by(ModelCatalog.display_name))
        models = result.scalars().all()

    return {
        "models": [
            {
                "id": m.id,
                "display_name": m.display_name,
                "tagline": m.tagline,
                "body_style": m.body_style,
                "segment": m.segment,
                "powertrain": m.powertrain,
                "starting_price_inr": m.starting_price_inr,
                "hero_image_key": m.hero_image_key,
            }
            for m in models
        ],
        "count": len(models),
    }

"""Seed script — upserts catalog models and demo customers/vehicles.

Merges data/catalog_scraped.json over data/catalog_seed.json keyed by id.
Scraped data wins where present; seed fills structural gaps.

Usage:
    python -m app.scripts.seed           # upsert only
    python -m app.scripts.seed --reset   # truncate model_catalog first, then upsert
"""

import argparse
import asyncio
import json
from datetime import date, timedelta
from pathlib import Path

from sqlalchemy import text
from sqlalchemy.dialects.postgresql import insert

from app.db.models import Customer, ModelCatalog, Vehicle
from app.db.session import AsyncSessionLocal

_DATA_DIR = Path(__file__).parents[3] / "data"
_SEED_FILE = _DATA_DIR / "catalog_seed.json"
_SCRAPED_FILE = _DATA_DIR / "catalog_scraped.json"


def _warranty_until(purchase_date: str, warranty_months_remaining: int) -> date:
    """Compute warranty_until date from purchase date and remaining months."""
    pd = date.fromisoformat(purchase_date)
    return pd + timedelta(days=warranty_months_remaining * 30)


def _merge_catalog() -> list[dict]:
    """Merge scraped catalog over seed catalog keyed by model id.

    Scraped fields win where present. Seed provides structural defaults
    (hero_image_key derived from URL, battery_kwh_options, claimed_range_km)
    when the scraper did not capture them.
    """
    with _SEED_FILE.open() as f:
        seed_data = json.load(f)
    seed_models: list[dict] = seed_data.get("models", [])

    scraped_models: list[dict] = []
    if _SCRAPED_FILE.exists():
        with _SCRAPED_FILE.open() as f:
            scraped_data = json.load(f)
        scraped_models = scraped_data.get("models", [])

    # Index seed by id for O(1) lookup
    seed_by_id: dict[str, dict] = {m["id"]: m for m in seed_models}
    # Index scraped by id
    scraped_by_id: dict[str, dict] = {m["id"]: m for m in scraped_models}

    # Union of all ids, scraped data wins
    all_ids: list[str] = list(dict.fromkeys(
        [m["id"] for m in seed_models] + [m["id"] for m in scraped_models]
    ))

    merged: list[dict] = []
    for mid in all_ids:
        seed_m = seed_by_id.get(mid, {})
        scraped_m = scraped_by_id.get(mid, {})

        # Start from seed, overlay with scraped
        combined: dict = {**seed_m, **scraped_m}

        # hero_image_key: derive from hero_image_url (scraped) if key not in seed
        if not combined.get("hero_image_key") and combined.get("hero_image_url"):
            url = combined["hero_image_url"]
            # Scene7 URLs: https://s7ap1.scene7.com/is/image/tatamotors/<key>
            if "/is/image/tatamotors/" in url:
                combined["hero_image_key"] = url.split("/is/image/tatamotors/")[-1].split("?")[0]
            elif "/is/image/tatapassenger/" in url:
                combined["hero_image_key"] = url.split("/is/image/tatapassenger/")[-1].split("?")[0]

        merged.append(combined)

    return merged, seed_data.get("demo_customers", [])


async def seed(reset: bool = False) -> None:
    """Read and merge catalog files, then upsert all models, customers, and vehicles."""
    models, customers = _merge_catalog()

    async with AsyncSessionLocal() as session:
        if reset:
            # Truncate model_catalog (cascade not needed — no FK deps on it)
            await session.execute(text("TRUNCATE TABLE model_catalog"))
            await session.commit()
            print("Truncated model_catalog.")

        # --- model_catalog ---
        for m in models:
            values = {
                "id": m["id"],
                "display_name": m["display_name"],
                "tagline": m.get("tagline"),
                "tagline_long": m.get("tagline_long"),
                "body_style": m.get("body_style"),
                "segment": m.get("segment"),
                "powertrain": m.get("powertrain"),
                "starting_price_inr": m.get("starting_price_inr"),
                "hero_image_key": m.get("hero_image_key"),
                "nav_image_key": m.get("nav_image_key"),
                "details_url": m.get("details_url"),
                "book_url": m.get("book_url"),
                "battery_kwh_options": m.get("battery_kwh_options"),
                "claimed_range_km": m.get("claimed_range_km"),
                "variants": m.get("variants"),
                "colors": m.get("colors"),
                "key_features": m.get("key_features"),
                "specs": m.get("specs"),
                "gallery_image_urls": m.get("gallery_image_urls"),
                "raw": m,
            }
            stmt = (
                insert(ModelCatalog)
                .values(**values)
                .on_conflict_do_update(
                    index_elements=["id"],
                    set_={k: v for k, v in values.items() if k != "id"},
                )
            )
            await session.execute(stmt)

        # --- customers ---
        n_vehicles = 0
        for c in customers:
            stmt = (
                insert(Customer)
                .values(
                    id=c["id"],
                    name=c["name"],
                    phone=c["phone"],
                    email=c.get("email"),
                    city=c.get("city"),
                    entity=c.get("entity", "PROSPECT"),
                    language=c.get("language", "en-IN"),
                )
                .on_conflict_do_update(
                    index_elements=["id"],
                    set_={
                        "name": c["name"],
                        "phone": c["phone"],
                        "email": c.get("email"),
                        "city": c.get("city"),
                        "entity": c.get("entity", "PROSPECT"),
                        "language": c.get("language", "en-IN"),
                    },
                )
            )
            await session.execute(stmt)

            # --- vehicles (owners only) ---
            v = c.get("vehicle")
            if v:
                warranty = _warranty_until(
                    v["purchase_date"], v.get("warranty_months_remaining", 0)
                )
                vstmt = (
                    insert(Vehicle)
                    .values(
                        vin=v["vin"],
                        customer_id=c["id"],
                        model_id=v["model_id"],
                        variant=v.get("variant"),
                        battery_kwh=v.get("battery_kwh"),
                        purchase_date=date.fromisoformat(v["purchase_date"]),
                        warranty_until=warranty,
                        raw=v,
                    )
                    .on_conflict_do_update(
                        index_elements=["vin"],
                        set_={
                            "customer_id": c["id"],
                            "model_id": v["model_id"],
                            "variant": v.get("variant"),
                            "battery_kwh": v.get("battery_kwh"),
                            "purchase_date": date.fromisoformat(v["purchase_date"]),
                            "warranty_until": warranty,
                            "raw": v,
                        },
                    )
                )
                await session.execute(vstmt)
                n_vehicles += 1

        await session.commit()

    print(
        f"Seeded {len(models)} models, {len(customers)} customers, {n_vehicles} vehicles."
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Seed the Tata Concierge database.")
    parser.add_argument(
        "--reset",
        action="store_true",
        help="Truncate model_catalog before seeding (destructive).",
    )
    args = parser.parse_args()
    asyncio.run(seed(reset=args.reset))

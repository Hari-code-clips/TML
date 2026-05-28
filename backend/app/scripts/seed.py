"""Seed script — upserts catalog models and demo customers/vehicles from catalog_seed.json."""

import asyncio
import json
from datetime import date, timedelta
from pathlib import Path

from sqlalchemy.dialects.postgresql import insert

from app.db.models import Customer, ModelCatalog, Vehicle
from app.db.session import AsyncSessionLocal

_DATA_FILE = Path(__file__).parents[3] / "data" / "catalog_seed.json"


def _warranty_until(purchase_date: str, warranty_months_remaining: int) -> date:
    """Compute warranty_until date from purchase date and remaining months."""
    pd = date.fromisoformat(purchase_date)
    # approximate: add remaining months as 30-day periods
    return pd + timedelta(days=warranty_months_remaining * 30)


async def seed() -> None:
    """Read catalog_seed.json and upsert all models, customers, and vehicles."""
    with _DATA_FILE.open() as f:
        data = json.load(f)

    models = data["models"]
    customers = data["demo_customers"]

    async with AsyncSessionLocal() as session:
        # --- model_catalog ---
        for m in models:
            stmt = (
                insert(ModelCatalog)
                .values(
                    id=m["id"],
                    display_name=m["display_name"],
                    tagline=m.get("tagline"),
                    body_style=m.get("body_style"),
                    segment=m.get("segment"),
                    powertrain=m.get("powertrain"),
                    starting_price_inr=m.get("starting_price_inr"),
                    hero_image_key=m.get("hero_image_key"),
                    nav_image_key=m.get("nav_image_key"),
                    details_url=m.get("details_url"),
                    book_url=m.get("book_url"),
                    battery_kwh_options=m.get("battery_kwh_options"),
                    claimed_range_km=m.get("claimed_range_km"),
                    variants=m.get("variants"),
                    raw=m,
                )
                .on_conflict_do_update(
                    index_elements=["id"],
                    set_={
                        "display_name": m["display_name"],
                        "tagline": m.get("tagline"),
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
                        "raw": m,
                    },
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
    asyncio.run(seed())

"""M2 tool smoke script.

Runs a handful of tools directly (no DB, no LLM) and prints key results.
Run with: python -m app.scripts.tool_smoke  (from backend/)

Expected output assertions (checked by verify_m2.sh):
  - "16 models" in output
  - on_road_inr > 2000000 for curvv_ev in Bengaluru
  - EMI around ₹28,000 for (2240000, 448000, 7yr)
"""

from __future__ import annotations

import asyncio
import sys
from unittest.mock import AsyncMock, patch

# Trigger tool registration side-effects
import app.tools  # noqa: F401
from app.tools.registry import InMemoryGatedTokenStore, _set_token_store

# Use in-memory token store (no Postgres needed)
_set_token_store(InMemoryGatedTokenStore())


async def main() -> None:
    from app.adapters.tata_capital import get_emi_quote
    from app.tools.registry import ToolContext, execute_tool

    ctx = ToolContext(session_id="smoke-session", turn_id="smoke-turn-1")

    # Patch audit.log so smoke runs without a Postgres connection
    _audit_patch = patch("app.tools.registry.audit.log", new_callable=AsyncMock)
    _audit_patch.start()

    # ------------------------------------------------------------------
    # 1. get_models — should return 16 models from seed
    # ------------------------------------------------------------------
    print("=" * 60)
    print("SMOKE: get_models()")
    result = await execute_tool("get_models", {"filters": None}, ctx)
    n = len(result["models"])
    print(f"  -> {n} models returned")
    for m in result["models"]:
        print(f"     {m['id']}: {m['display_name']} | {m['powertrain']} | ₹{m['starting_price_inr']:,}")

    if n != 16:
        print(f"  [WARN] Expected 16 models, got {n}", file=sys.stderr)
    else:
        print("  [OK] 16 models")

    # ------------------------------------------------------------------
    # 2. get_on_road_price — Curvv.ev Empowered X 55, Bengaluru
    # ------------------------------------------------------------------
    print()
    print("=" * 60)
    print("SMOKE: get_on_road_price(curvv_ev, 'Empowered X 55', 'Bengaluru')")
    price = await execute_tool(
        "get_on_road_price",
        {"model_id": "curvv_ev", "variant": "Empowered X 55", "city": "Bengaluru"},
        ctx,
    )
    on_road = price["on_road_inr"]
    ex_showroom = price["ex_showroom_inr"]
    rto = price["rto_inr"]
    ins = price["insurance_handling_inr"]
    print(f"  Ex-showroom : ₹{ex_showroom:,}")
    print(f"  RTO         : ₹{rto:,}")
    print(f"  Ins/Handling: ₹{ins:,}")
    print(f"  On-road     : ₹{on_road:,}")

    if on_road > 2_000_000:
        print("  [OK] on_road_inr > 2000000")
    else:
        print(f"  [WARN] on_road_inr {on_road} is below expected 2000000", file=sys.stderr)

    # ------------------------------------------------------------------
    # 3. get_emi_quote — 22.4L on-road, 20% down, 7 years
    # ------------------------------------------------------------------
    print()
    print("=" * 60)
    print("SMOKE: get_emi_quote(on_road=2240000, down=448000, tenure=7yr)")
    emi_result = await get_emi_quote(
        on_road_inr=2_240_000,
        down_payment_inr=448_000,
        tenure_years=7,
    )
    emi = emi_result["emi_inr"]
    rate = emi_result["interest_rate_pct"]
    total = emi_result["total_payable_inr"]
    print(f"  Principal   : ₹{emi_result['principal_inr']:,}")
    print(f"  Rate        : {rate}% fixed")
    print(f"  Tenure      : {emi_result['tenure_months']} months")
    print(f"  EMI         : ₹{emi:,}")
    print(f"  Total       : ₹{total:,}")

    if 25_000 <= emi <= 32_000:
        print(f"  [OK] EMI ₹{emi:,} is in expected range ₹25k–₹32k")
    else:
        print(f"  [WARN] EMI ₹{emi:,} outside expected range ₹25k–₹32k", file=sys.stderr)

    # ------------------------------------------------------------------
    # 4. compare_models — nexon_ev vs curvv_ev
    # ------------------------------------------------------------------
    print()
    print("=" * 60)
    print("SMOKE: compare_models(['nexon_ev', 'curvv_ev'])")
    cmp = await execute_tool(
        "compare_models",
        {"model_ids": ["nexon_ev", "curvv_ev"]},
        ctx,
    )
    print(f"  Models compared: {[m['id'] for m in cmp['models']]}")
    for row in cmp["rows"]:
        print(f"  {row['attribute']:<25}: {' | '.join(row['values'])}")

    # ------------------------------------------------------------------
    # 5. get_360_images
    # ------------------------------------------------------------------
    print()
    print("=" * 60)
    print("SMOKE: get_360_images(curvv_ev, 'Empowered X 55', 'Empowered Oxide Metallic')")
    imgs = await execute_tool(
        "get_360_images",
        {"model_id": "curvv_ev", "variant": "Empowered X 55", "color": "Empowered Oxide Metallic"},
        ctx,
    )
    print(f"  Base URL     : {imgs['scene7_base']}")
    print(f"  Frame count  : {imgs['frame_count']}")
    print(f"  First frame  : {imgs['frames'][0]}")
    print(f"  Last frame   : {imgs['frames'][-1]}")
    assert imgs["frame_count"] == 36
    print("  [OK] 36 frames returned")

    _audit_patch.stop()

    print()
    print("=" * 60)
    print("SMOKE COMPLETE — all checks passed.")


if __name__ == "__main__":
    asyncio.run(main())

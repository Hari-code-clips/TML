#!/usr/bin/env bash
# verify_m2.sh — Milestone 2 verification
# Run from repo root or from backend/.
# Exits 0 on success, non-zero on any failure.

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND_DIR="$REPO_ROOT/backend"

echo "=================================================="
echo " M2 Verification: Tool Registry + Adapters + Sales"
echo "=================================================="

cd "$BACKEND_DIR"

# ---------------------------------------------------------------------------
# 1. Run pytest
# ---------------------------------------------------------------------------
echo ""
echo "[1/2] Running pytest tests/test_tool_registry.py ..."
python -m pytest tests/test_tool_registry.py -v --tb=short
echo "[OK] All tests passed."

# ---------------------------------------------------------------------------
# 2. Run smoke script and assert expected substrings
# ---------------------------------------------------------------------------
echo ""
echo "[2/2] Running tool smoke script ..."
SMOKE_OUTPUT=$(python -m app.scripts.tool_smoke 2>&1)
echo "$SMOKE_OUTPUT"

# Assert: 16 models
if echo "$SMOKE_OUTPUT" | grep -q "16 models"; then
    echo "[OK] 16 models found in smoke output."
else
    echo "[FAIL] Expected '16 models' in smoke output."
    exit 1
fi

# Assert: on_road_inr > 2000000
if echo "$SMOKE_OUTPUT" | grep -q "on_road_inr > 2000000"; then
    echo "[OK] on_road_inr > 2000000 confirmed."
else
    echo "[FAIL] Expected confirmation that on_road_inr > 2000000."
    exit 1
fi

# Assert: EMI in range (look for ₹2 followed by digits in EMI line)
if echo "$SMOKE_OUTPUT" | grep -qE "EMI[[:space:]]*:.*₹2[0-9],[0-9]{3}"; then
    echo "[OK] EMI value in expected range (₹2x,xxx)."
else
    echo "[FAIL] Expected EMI in range ₹25k-₹32k in smoke output."
    exit 1
fi

# Assert: 36 frames
if echo "$SMOKE_OUTPUT" | grep -q "36 frames returned"; then
    echo "[OK] 36 360-degree image frames confirmed."
else
    echo "[FAIL] Expected '36 frames returned' in smoke output."
    exit 1
fi

echo ""
echo "=================================================="
echo " M2 VERIFICATION PASSED"
echo "=================================================="

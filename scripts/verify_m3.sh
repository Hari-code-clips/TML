#!/usr/bin/env bash
# verify_m3.sh — Smoke-test M3: Concierge graph + Sales + Turn API
set -euo pipefail

BACKEND_URL="${BACKEND_URL:-http://localhost:8000}"
PYTEST_ONLY="${PYTEST_ONLY:-false}"

echo "========================================="
echo "M3 Verification: Concierge Graph + API"
echo "========================================="

# ---------------------------------------------------------------------------
# Check if backend is running
# ---------------------------------------------------------------------------
BACKEND_UP=false
if curl -sf "${BACKEND_URL}/api/health" >/dev/null 2>&1; then
  BACKEND_UP=true
  echo "Backend is reachable at ${BACKEND_URL}"
else
  echo "Backend not reachable at ${BACKEND_URL} — skipping HTTP smoke tests"
fi

# ---------------------------------------------------------------------------
# HTTP smoke test (only if backend is up)
# ---------------------------------------------------------------------------
if [ "$BACKEND_UP" = "true" ] && [ "$PYTEST_ONLY" != "true" ]; then
  echo ""
  echo "--- Creating session ---"
  SESSION_RESP=$(curl -sf -X POST "${BACKEND_URL}/api/sessions" \
    -H "Content-Type: application/json" \
    -d '{}')
  echo "$SESSION_RESP"
  SESSION_ID=$(echo "$SESSION_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin)['id'])")
  echo "Session ID: $SESSION_ID"

  echo ""
  echo "--- Submitting turn: 'Show me the Nexon EV' ---"
  TURN_RESP=$(curl -sf -X POST "${BACKEND_URL}/api/sessions/${SESSION_ID}/turns" \
    -H "Content-Type: application/json" \
    -d '{"text":"Show me the Nexon EV"}')
  echo "$TURN_RESP" | python3 -m json.tool

  echo ""
  echo "--- Assertions ---"
  VISUAL_TYPE=$(echo "$TURN_RESP" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('visual_payload',{}).get('type','MISSING'))")
  MODEL_ID=$(echo "$TURN_RESP" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('visual_payload',{}).get('data',{}).get('model_id','MISSING'))")

  echo "visual_payload.type = $VISUAL_TYPE"
  echo "visual_payload.data.model_id = $MODEL_ID"

  if [ "$VISUAL_TYPE" != "model_card" ]; then
    echo "FAIL: Expected visual_payload.type=model_card, got: $VISUAL_TYPE"
    exit 1
  fi

  if [[ "$MODEL_ID" != *"nexon"* ]]; then
    echo "FAIL: Expected model_id to contain 'nexon', got: $MODEL_ID"
    exit 1
  fi

  echo "HTTP smoke tests PASSED"
fi

# ---------------------------------------------------------------------------
# Run pytest
# ---------------------------------------------------------------------------
echo ""
echo "--- Running pytest M3 tests ---"
cd "$(dirname "$0")/../backend"

# Activate venv if present
if [ -f ".venv/bin/activate" ]; then
  source .venv/bin/activate
fi

python -m pytest tests/test_m3_graph.py tests/test_m1_spine.py tests/test_tool_registry.py -v

echo ""
echo "========================================="
echo "M3 Verification COMPLETE"
echo "========================================="

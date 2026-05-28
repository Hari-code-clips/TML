#!/usr/bin/env bash
# Milestone 4 verification: SSE streaming + /concierge UI
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

echo "=== M4 Verification ==="
echo ""

# ── 1. Backend: M3 tests still pass after SSE refactor ──────────────────────
echo "--- [1/4] Backend tests (M3 + M4 SSE) ---"
cd "${REPO_ROOT}/backend"
.venv/bin/python -m pytest tests/test_m3_graph.py tests/test_m4_sse.py -v
echo ""

# ── 2. Backend: full test suite ────────────────────────────────────────────
echo "--- [2/4] Full backend test suite ---"
.venv/bin/python -m pytest -v
echo ""

# ── 3. Frontend tests ───────────────────────────────────────────────────────
echo "--- [3/4] Frontend tests ---"
cd "${REPO_ROOT}/frontend"
npm test
echo ""

# ── 4. Frontend build ───────────────────────────────────────────────────────
echo "--- [4/4] Frontend build ---"
npm run build
echo ""

echo "=== M4 Verification PASSED ==="
echo ""
echo "Manual steps:"
echo "  make dev"
echo "  open http://localhost:3000/concierge"
echo ""
echo "SSE smoke test (requires backend running on :8001):"
echo '  SESSION=$(curl -s -X POST http://localhost:8001/api/sessions -H "Content-Type: application/json" -d '"'"'{}'"'"' | python3 -c "import sys,json; print(json.load(sys.stdin)['"'"'id'"'"'])")'
echo '  curl -N -X POST http://localhost:8001/api/sessions/$SESSION/turns -H "Content-Type: application/json" -d '"'"'{"text":"Show me the Nexon EV"}'"'"' | grep "event:"'

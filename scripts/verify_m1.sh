#!/usr/bin/env bash
# verify_m1.sh — Milestone 1 spine verification
# Run from repo root: bash scripts/verify_m1.sh
# Requires: curl, jq. psql is optional — DB checks are skipped if unreachable.

set -euo pipefail

BACKEND_URL="${BACKEND_URL:-http://localhost:8000}"
DATABASE_URL="${DATABASE_URL:-postgresql://tata:tata@localhost:5432/tata_concierge}"

PASS=0
FAIL=0

pass() { echo "[PASS] $*"; PASS=$((PASS + 1)); }
fail() { echo "[FAIL] $*"; FAIL=$((FAIL + 1)); }

# ── HTTP checks ────────────────────────────────────────────────────────────────

echo ""
echo "=== HTTP checks (backend must be running at $BACKEND_URL) ==="

# 1. GET /api/health → status=ok
if curl -sf "$BACKEND_URL/api/health" | jq -e '.status == "ok"' > /dev/null 2>&1; then
    pass "GET /api/health → status=ok"
else
    fail "GET /api/health did not return status=ok (is the backend running?)"
fi

# 2. GET /api/health/providers → required keys present
PROVIDERS=$(curl -sf "$BACKEND_URL/api/health/providers" 2>/dev/null || echo "{}")
if echo "$PROVIDERS" | jq -e 'has("gemini") and has("openai") and has("gemini_image") and has("mocks_enabled")' > /dev/null 2>&1; then
    pass "GET /api/health/providers → all four keys present"
else
    fail "GET /api/health/providers missing one or more keys (gemini, openai, gemini_image, mocks_enabled)"
fi

# 3. POST /api/_smoke/audit → ok=true
SMOKE=$(curl -sf -X POST "$BACKEND_URL/api/_smoke/audit" 2>/dev/null || echo "{}")
if echo "$SMOKE" | jq -e '.ok == true' > /dev/null 2>&1; then
    pass "POST /api/_smoke/audit → ok=true"
else
    fail "POST /api/_smoke/audit did not return ok=true"
fi

# ── DB checks (skipped gracefully if psql unavailable) ─────────────────────────

echo ""
echo "=== DB checks (requires Postgres at $DATABASE_URL) ==="

if ! command -v psql > /dev/null 2>&1; then
    echo "[SKIP] psql not found — skipping all DB assertions"
else
    # Test connectivity
    if ! psql "$DATABASE_URL" -c "SELECT 1" > /dev/null 2>&1; then
        echo "[SKIP] psql unreachable — skipping DB assertions"
    else
        # Ensure seed has been run; run it if counts are zero
        MODEL_COUNT=$(psql "$DATABASE_URL" -tAc "SELECT count(*) FROM model_catalog;" 2>/dev/null || echo "0")
        MODEL_COUNT=$(echo "$MODEL_COUNT" | tr -d '[:space:]')
        CUST_COUNT=$(psql "$DATABASE_URL" -tAc "SELECT count(*) FROM customers;" 2>/dev/null || echo "0")
        CUST_COUNT=$(echo "$CUST_COUNT" | tr -d '[:space:]')

        if [ "$MODEL_COUNT" = "0" ] || [ "$CUST_COUNT" = "0" ]; then
            echo "[INFO] Tables empty — running make seed..."
            make seed
            MODEL_COUNT=$(psql "$DATABASE_URL" -tAc "SELECT count(*) FROM model_catalog;" 2>/dev/null || echo "0")
            MODEL_COUNT=$(echo "$MODEL_COUNT" | tr -d '[:space:]')
            CUST_COUNT=$(psql "$DATABASE_URL" -tAc "SELECT count(*) FROM customers;" 2>/dev/null || echo "0")
            CUST_COUNT=$(echo "$CUST_COUNT" | tr -d '[:space:]')
        fi

        # model_catalog row count = 16
        if [ "$MODEL_COUNT" = "16" ]; then
            pass "model_catalog has 16 rows"
        else
            fail "model_catalog has $MODEL_COUNT rows (expected 16)"
        fi

        # customers row count = 3
        if [ "$CUST_COUNT" = "3" ]; then
            pass "customers has 3 rows"
        else
            fail "customers has $CUST_COUNT rows (expected 3)"
        fi

        # audit_events has at least one _smoke row (from the HTTP check above)
        AUDIT_COUNT=$(psql "$DATABASE_URL" -tAc "SELECT count(*) FROM audit_events WHERE event_type='_smoke';" 2>/dev/null || echo "0")
        AUDIT_COUNT=$(echo "$AUDIT_COUNT" | tr -d '[:space:]')
        if [ "$AUDIT_COUNT" -ge "1" ] 2>/dev/null; then
            pass "audit_events has $AUDIT_COUNT _smoke row(s)"
        else
            fail "audit_events has no _smoke rows (smoke endpoint may not be writing to DB)"
        fi
    fi
fi

# ── Summary ────────────────────────────────────────────────────────────────────

echo ""
echo "=== Summary: $PASS passed, $FAIL failed ==="

if [ "$FAIL" -gt 0 ]; then
    exit 1
fi
exit 0

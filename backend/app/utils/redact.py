"""PII redaction utilities."""

from __future__ import annotations

import re


def redact_phone(phone: str) -> str:
    """Return the phone number with all but the last 4 digits masked.

    Examples:
        "+91 98765 43210" -> "**** 3210"
        "9876543210"      -> "**** 3210"
    """
    digits_only = re.sub(r"\D", "", phone)
    if len(digits_only) <= 4:
        return phone  # Too short to mask meaningfully
    last4 = digits_only[-4:]
    return f"•••• {last4}"

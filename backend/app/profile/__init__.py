"""Customer profile package — get/update the CustomerProfile closed-loop record."""

from app.profile.store import (
    get_or_create,
    update_lifecycle_stage,
    append_life_event,
    record_preference,
)

__all__ = [
    "get_or_create",
    "update_lifecycle_stage",
    "append_life_event",
    "record_preference",
]

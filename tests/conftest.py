"""Synthetic unit tests must be repeatable after the event. No external inputs here."""
from datetime import datetime, timezone

import pytest


@pytest.fixture(autouse=True)
def synthetic_clock(monkeypatch):
    from scout import period
    monkeypatch.setattr(period, 'now_utc', lambda: datetime(2026, 12, 15, tzinfo=timezone.utc))

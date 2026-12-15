"""Conservative cutoff at the scheduled end of judging. Earlier revocation still applies."""
from datetime import datetime, timezone

CLOSE = datetime(2027, 2, 3, 23, 0, tzinfo=timezone.utc)


def now_utc():
    return datetime.now(timezone.utc)


def in_period(now=None):
    return (now if now is not None else now_utc()) < CLOSE

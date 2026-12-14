from datetime import datetime, time
from types import SimpleNamespace
from zoneinfo import ZoneInfo

from app.services.businesses import _is_open_now, _opening_status


VIETNAM = ZoneInfo("Asia/Ho_Chi_Minh")


def test_open_status_handles_normal_intervals_and_unknown_hours():
    monday_hours = [SimpleNamespace(weekday=0, opens_at=time(9), closes_at=time(17))]

    assert _is_open_now(monday_hours, datetime(2026, 12, 14, 12, tzinfo=VIETNAM)) is True
    assert _is_open_now(monday_hours, datetime(2026, 12, 14, 18, tzinfo=VIETNAM)) is False
    assert _is_open_now([], datetime(2026, 12, 14, 12, tzinfo=VIETNAM)) is None
    assert _opening_status(monday_hours, datetime(2026, 12, 14, 12, tzinfo=VIETNAM)) == "open"
    assert _opening_status(monday_hours, datetime(2026, 12, 14, 18, tzinfo=VIETNAM)) == "closed"
    assert _opening_status([], datetime(2026, 12, 14, 12, tzinfo=VIETNAM)) == "unknown"


def test_opening_status_distinguishes_before_open_from_closed():
    monday_hours = [SimpleNamespace(weekday=0, opens_at=time(9), closes_at=time(17))]

    assert _opening_status(monday_hours, datetime(2026, 12, 14, 8, tzinfo=VIETNAM)) == "not_yet_open"


def test_open_status_handles_overnight_interval_from_previous_day():
    sunday_night = [SimpleNamespace(weekday=6, opens_at=time(22), closes_at=time(2))]

    assert _is_open_now(sunday_night, datetime(2026, 12, 14, 1, tzinfo=VIETNAM)) is True
    assert _is_open_now(sunday_night, datetime(2026, 12, 14, 3, tzinfo=VIETNAM)) is False
    assert _opening_status(sunday_night, datetime(2026, 12, 14, 3, tzinfo=VIETNAM)) == "closed"

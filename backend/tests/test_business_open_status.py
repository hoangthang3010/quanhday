from datetime import datetime, time
from types import SimpleNamespace
from zoneinfo import ZoneInfo

from app.services.businesses import _is_open_now


VIETNAM = ZoneInfo("Asia/Ho_Chi_Minh")


def test_open_status_handles_normal_intervals_and_unknown_hours():
    monday_hours = [SimpleNamespace(weekday=0, opens_at=time(9), closes_at=time(17))]

    assert _is_open_now(monday_hours, datetime(2026, 12, 14, 12, tzinfo=VIETNAM)) is True
    assert _is_open_now(monday_hours, datetime(2026, 12, 14, 18, tzinfo=VIETNAM)) is False
    assert _is_open_now([], datetime(2026, 12, 14, 12, tzinfo=VIETNAM)) is None


def test_open_status_handles_overnight_interval_from_previous_day():
    sunday_night = [SimpleNamespace(weekday=6, opens_at=time(22), closes_at=time(2))]

    assert _is_open_now(sunday_night, datetime(2026, 12, 14, 1, tzinfo=VIETNAM)) is True
    assert _is_open_now(sunday_night, datetime(2026, 12, 14, 3, tzinfo=VIETNAM)) is False

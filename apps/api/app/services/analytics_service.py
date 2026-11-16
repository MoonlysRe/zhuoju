from __future__ import annotations

from datetime import UTC, datetime, timedelta
from uuid import uuid4

from sqlalchemy import delete

from app.db.models import AnalyticsEvent
from app.db.session import get_engine
from app.schemas.events import AnalyticsEventIn


def analytics_cutoff(now: datetime | None = None) -> datetime:
    current = now or datetime.now(UTC)
    return current - timedelta(days=30)


class AnalyticsService:
    def record(self, event: AnalyticsEventIn) -> bool:
        try:
            engine = get_engine()
        except RuntimeError:
            return False
        with engine.begin() as connection:
            connection.execute(
                AnalyticsEvent.__table__.insert().values(
                    id=str(uuid4()),
                    event_name=event.eventName,
                    session_hash=event.sessionHash,
                    occurred_at=event.timestamp,
                    route=event.route,
                    error_code=event.errorCode,
                )
            )
        return True

    def cleanup(self, now: datetime | None = None) -> None:
        engine = get_engine()
        with engine.begin() as connection:
            connection.execute(
                delete(AnalyticsEvent).where(
                    AnalyticsEvent.occurred_at < analytics_cutoff(now)
                )
            )

from __future__ import annotations

from app.services.analytics_service import AnalyticsService


def main() -> int:
    AnalyticsService().cleanup()
    print("Removed analytics events older than 30 days.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

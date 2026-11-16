from typing import Annotated

from fastapi import APIRouter, Depends

from app.schemas.common import ApiSuccess
from app.schemas.events import AnalyticsEventIn
from app.services.analytics_service import AnalyticsService

router = APIRouter()


def get_analytics_service() -> AnalyticsService:
    return AnalyticsService()


@router.post("/events", response_model=ApiSuccess[dict[str, bool]], status_code=202)
def events(
    event: AnalyticsEventIn,
    service: Annotated[AnalyticsService, Depends(get_analytics_service)],
) -> ApiSuccess[dict[str, bool]]:
    return ApiSuccess(data={"accepted": service.record(event)})

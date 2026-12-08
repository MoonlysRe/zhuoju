from __future__ import annotations

import asyncio
import json
import logging
import time
import uuid
from collections.abc import Awaitable, Callable
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.api.v1.router import router as v1_router
from app.config import load_settings
from app.schemas.common import ApiError, ApiErrorDetail
from app.services.evidence_service import DeepSeekSearchError
from app.services.imagery_index import ImageryUnavailableError
from app.services.llm.backend_config import BackendConfigurationError
from app.services.llm.base import LlmRequestError, ModelOutputInvalid
from app.services.llm.visitor_config import VisitorAiConfigs
from app.services.similarity_service import SimilarityUnavailableError

logger = logging.getLogger("zhuoju.api")


class HealthResponse(BaseModel):
    status: str


def create_app() -> FastAPI:
    settings = load_settings()
    visitor_ai = VisitorAiConfigs() if settings.visitor_ai_enabled else None

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        async def purge_expired() -> None:
            while visitor_ai is not None:
                await asyncio.sleep(30)
                visitor_ai.expire()

        cleanup = asyncio.create_task(purge_expired())
        try:
            yield
        finally:
            cleanup.cancel()
            with suppress(asyncio.CancelledError):
                await cleanup

    app = FastAPI(title="Zhuoju API", version="0.5.0.dev0", lifespan=lifespan)
    app.state.visitor_ai = visitor_ai
    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.allowed_origins),
        allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "X-Request-ID", "Authorization"],
    )

    @app.middleware("http")
    async def request_context(
        request: Request,
        call_next: Callable[[Request], Awaitable[object]],
    ) -> object:
        request_id = str(uuid.uuid4())
        request.state.request_id = request_id
        started = time.perf_counter()
        response = await call_next(request)
        duration_ms = round((time.perf_counter() - started) * 1000, 2)
        response.headers["X-Request-ID"] = request_id
        if visitor_ai is not None and request.url.path.startswith("/v1/"):
            response.headers["Cache-Control"] = "no-store"
        logger.info(
            json.dumps(
                {
                    "requestId": request_id,
                    "route": request.url.path,
                    "status": response.status_code,
                    "durationMs": duration_ms,
                },
                separators=(",", ":"),
            )
        )
        return response

    def request_id(request: Request) -> str:
        return getattr(request.state, "request_id", str(uuid.uuid4()))

    def error_response(
        request: Request,
        *,
        status_code: int,
        code: str,
        message: str,
        details: object | None = None,
    ) -> JSONResponse:
        body = ApiError(
            error=ApiErrorDetail(
                code=code,
                message=message,
                requestId=request_id(request),
                details=details,
            )
        )
        return JSONResponse(status_code=status_code, content=body.model_dump())

    @app.exception_handler(StarletteHTTPException)
    async def http_error(request: Request, error: StarletteHTTPException) -> JSONResponse:
        code = "NOT_FOUND" if error.status_code == 404 else f"HTTP_{error.status_code}"
        message = "接口不存在。" if error.status_code == 404 else "请求未完成。"
        return error_response(
            request,
            status_code=error.status_code,
            code=code,
            message=message,
        )

    @app.exception_handler(RequestValidationError)
    async def validation_error(
        request: Request,
        error: RequestValidationError,
    ) -> JSONResponse:
        return error_response(
            request,
            status_code=422,
            code="VALIDATION_ERROR",
            message="请求字段不符合约定。",
            details=[
                {
                    "path": ".".join(str(item) for item in issue["loc"]),
                    "message": issue["msg"],
                }
                for issue in error.errors()
            ],
        )

    @app.exception_handler(LlmRequestError)
    async def provider_error(
        request: Request,
        error: LlmRequestError,
    ) -> JSONResponse:
        return error_response(
            request,
            status_code=502,
            code="MODEL_PROVIDER_ERROR",
            message=str(error),
        )

    @app.exception_handler(BackendConfigurationError)
    async def backend_configuration_error(
        request: Request,
        error: BackendConfigurationError,
    ) -> JSONResponse:
        return error_response(
            request,
            status_code=503,
            code="AI_NOT_CONFIGURED",
            message=str(error),
        )

    @app.exception_handler(ModelOutputInvalid)
    async def model_output_error(
        request: Request,
        error: ModelOutputInvalid,
    ) -> JSONResponse:
        return error_response(
            request,
            status_code=502,
            code="MODEL_OUTPUT_INVALID",
            message=str(error),
        )

    @app.exception_handler(DeepSeekSearchError)
    async def deepseek_search_error(
        request: Request,
        error: DeepSeekSearchError,
    ) -> JSONResponse:
        return error_response(
            request,
            status_code=502,
            code="SEARCH_PROVIDER_ERROR",
            message=str(error),
        )

    @app.exception_handler(SimilarityUnavailableError)
    async def similarity_unavailable_error(
        request: Request,
        error: SimilarityUnavailableError,
    ) -> JSONResponse:
        # Never log the request body, query text or exception details: they can
        # contain the user's poetry, which the privacy policy forbids logging.
        logger.warning(
            "similarity_unavailable requestId=%s code=SIMILARITY_INDEX_UNAVAILABLE",
            request_id(request),
        )
        return error_response(
            request,
            status_code=503,
            code="SIMILARITY_INDEX_UNAVAILABLE",
            message=str(error),
        )

    @app.exception_handler(ImageryUnavailableError)
    async def imagery_unavailable_error(
        request: Request,
        error: ImageryUnavailableError,
    ) -> JSONResponse:
        # Same privacy rule as the similarity handler: no query text in logs.
        logger.warning(
            "imagery_unavailable requestId=%s code=IMAGERY_INDEX_UNAVAILABLE",
            request_id(request),
        )
        return error_response(
            request,
            status_code=503,
            code="IMAGERY_INDEX_UNAVAILABLE",
            message=str(error),
        )

    @app.exception_handler(Exception)
    async def unhandled_error(request: Request, error: Exception) -> JSONResponse:
        logger.error(
            "request_failed requestId=%s errorType=%s",
            request_id(request),
            type(error).__name__,
        )
        return error_response(
            request,
            status_code=500,
            code="INTERNAL_ERROR",
            message="服务暂时不可用。",
        )

    @app.get("/health", response_model=HealthResponse)
    def health() -> HealthResponse:
        return HealthResponse(status="ok")

    app.include_router(v1_router)
    return app


app = create_app()

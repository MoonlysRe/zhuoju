from __future__ import annotations

import os
from dataclasses import dataclass, field


@dataclass(frozen=True)
class Settings:
    environment: str
    allowed_origins: tuple[str, ...]
    deepseek_api_key: str | None = field(default=None, repr=False)
    deepseek_base_url: str = "https://api.deepseek.com"
    deepseek_model: str = "deepseek-flash"
    web_ai_settings_enabled: bool = True
    visitor_ai_enabled: bool = False

    @property
    def production(self) -> bool:
        return self.environment.lower() == "production"

    @property
    def deepseek_configured(self) -> bool:
        return bool(self.deepseek_api_key)


def load_settings() -> Settings:
    environment = os.getenv("ZHUOJU_ENV", "development")
    origins = tuple(
        origin.strip()
        for origin in os.getenv(
            "ZHUOJU_ALLOWED_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173",
        ).split(",")
        if origin.strip()
    )
    web_settings_default = "false" if environment.lower() == "production" else "true"
    return Settings(
        environment=environment,
        allowed_origins=origins,
        deepseek_api_key=os.getenv("DEEPSEEK_API_KEY") or None,
        deepseek_base_url=os.getenv("DEEPSEEK_BASE_URL", "https://api.deepseek.com"),
        deepseek_model=os.getenv("DEEPSEEK_MODEL", "deepseek-flash"),
        web_ai_settings_enabled=os.getenv(
            "ZHUOJU_ALLOW_WEB_AI_SETTINGS",
            web_settings_default,
        ).lower()
        == "true",
        visitor_ai_enabled=os.getenv("ZHUOJU_VISITOR_AI", "false").lower() == "true",
    )

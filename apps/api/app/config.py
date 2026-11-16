from __future__ import annotations

import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    environment: str
    allowed_origins: tuple[str, ...]

    @property
    def production(self) -> bool:
        return self.environment.lower() == "production"


def load_settings() -> Settings:
    origins = tuple(
        origin.strip()
        for origin in os.getenv(
            "ZHUOJU_ALLOWED_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173",
        ).split(",")
        if origin.strip()
    )
    return Settings(
        environment=os.getenv("ZHUOJU_ENV", "development"),
        allowed_origins=origins,
    )

from __future__ import annotations

import hashlib
from typing import Protocol

EXPECTED_DIMENSION = 512


class EmbeddingProvider(Protocol):
    async def embed(self, texts: list[str]) -> list[list[float]]: ...


class EmbeddingDimensionError(ValueError):
    pass


class EmbeddingService:
    def __init__(self, provider: EmbeddingProvider) -> None:
        self.provider = provider

    async def embed(self, texts: list[str]) -> list[list[float]]:
        vectors = await self.provider.embed(texts)
        if any(len(vector) != EXPECTED_DIMENSION for vector in vectors):
            raise EmbeddingDimensionError("Embedding vectors must have 512 dimensions.")
        return vectors


class DeterministicFakeEmbeddingProvider:
    """Test-only deterministic vectors; never presented as a semantic model."""

    async def embed(self, texts: list[str]) -> list[list[float]]:
        vectors: list[list[float]] = []
        for text in texts:
            seed = hashlib.sha512(text.encode("utf-8")).digest()
            vector = [((seed[index % len(seed)] / 255.0) * 2.0) - 1.0 for index in range(512)]
            vectors.append(vector)
        return vectors

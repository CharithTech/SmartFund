from __future__ import annotations

import hashlib
import math
from typing import Iterable

from app.services.semantic_matching import (
    MODEL_NAME,
    TEXT_PREPARATION_VERSION,
    prepare_investor_text,
    prepare_startup_text,
)
from app.vector.chroma_client import chroma_client_manager

STARTUP_COLLECTION = "smartfund_startups_v1"
INVESTOR_COLLECTION = "smartfund_investors_v1"


class EmbeddingStore:
    def __init__(self) -> None:
        self._collections = {}

    @property
    def available(self) -> bool:
        return chroma_client_manager.get_client() is not None

    def _collection(self, profile_type: str):
        name = STARTUP_COLLECTION if profile_type == "startup" else INVESTOR_COLLECTION
        if name in self._collections:
            return self._collections[name]
        client = chroma_client_manager.get_client()
        if client is None:
            return None
        try:
            collection = client.get_or_create_collection(
                name=name,
                metadata={"hnsw:space": "cosine"},
            )
            self._collections[name] = collection
            return collection
        except Exception:
            return None

    @staticmethod
    def fingerprint(text: str) -> str:
        return hashlib.sha256(text.encode("utf-8")).hexdigest()

    @staticmethod
    def valid_embedding(values, dimension: int = 384) -> list[float] | None:
        if values is None or len(values) != dimension:
            return None
        result = []
        for value in values:
            number = float(value)
            if not math.isfinite(number):
                return None
            result.append(number)
        return result

    def get(self, profile_type: str, profile_id: int, text: str):
        collection = self._collection(profile_type)
        if collection is None:
            return None
        try:
            result = collection.get(
                ids=[f"{profile_type}:{profile_id}"],
                include=["embeddings", "metadatas"],
            )
            if not result["ids"]:
                return None
            metadata = (result["metadatas"] or [None])[0]
            if not metadata:
                return None
            expected_fingerprint = self.fingerprint(text)
            if (
                metadata.get("profile_id") != str(profile_id)
                or metadata.get("profile_type") != profile_type
                or metadata.get("embedding_model") != MODEL_NAME
                or metadata.get("text_preparation_version") != TEXT_PREPARATION_VERSION
                or metadata.get("content_fingerprint") != expected_fingerprint
            ):
                return None
            embeddings = result["embeddings"]
            if embeddings is None or len(embeddings) == 0:
                return None
            return self.valid_embedding(embeddings[0])
        except Exception:
            return None

    def upsert(self, profile_type: str, profile_id: int, text: str, embedding: Iterable[float]) -> bool:
        collection = self._collection(profile_type)
        valid = self.valid_embedding(list(embedding))
        if collection is None or not text.strip() or valid is None:
            return False
        try:
            collection.upsert(
                ids=[f"{profile_type}:{profile_id}"],
                embeddings=[valid],
                metadatas=[{
                    "profile_id": str(profile_id),
                    "profile_type": profile_type,
                    "embedding_model": MODEL_NAME,
                    "content_fingerprint": self.fingerprint(text),
                    "text_preparation_version": TEXT_PREPARATION_VERSION,
                }],
            )
            return True
        except Exception:
            return False

    def delete(self, profile_type: str, profile_id: int) -> bool:
        collection = self._collection(profile_type)
        if collection is None:
            return True
        try:
            collection.delete(ids=[f"{profile_type}:{profile_id}"])
            return True
        except Exception:
            return False

    def count(self, profile_type: str) -> int:
        collection = self._collection(profile_type)
        if collection is None:
            return 0
        try:
            return collection.count()
        except Exception:
            return 0


embedding_store = EmbeddingStore()

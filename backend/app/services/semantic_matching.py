from __future__ import annotations

from functools import lru_cache
import threading


MODEL_NAME = "sentence-transformers/all-MiniLM-L6-v2"
TEXT_PREPARATION_VERSION = "semantic-text-v1"


def prepare_startup_text(profile) -> str:
    parts = [
        getattr(profile, "industry", None),
        getattr(profile, "description", None),
        getattr(profile, "business_model", None),
        getattr(profile, "funding_stage", None),
        getattr(profile, "traction_details", None),
    ]
    return ". ".join(str(part).strip() for part in parts if part and str(part).strip())


def prepare_investor_text(profile) -> str:
    parts = [
        getattr(profile, "investor_type", None),
        getattr(profile, "description", None),
        getattr(profile, "preferred_sectors", None),
        getattr(profile, "preferred_stages", None),
        getattr(profile, "preferred_geography", None),
    ]
    return ". ".join(str(part).strip() for part in parts if part and str(part).strip())


class SemanticMatcher:
    def __init__(self) -> None:
        self._model = None
        self._lock = threading.Lock()
        self._available = False

    def load(self) -> bool:
        if self._model is not None:
            return True
        with self._lock:
            if self._model is not None:
                return True
            try:
                from sentence_transformers import SentenceTransformer
                self._model = SentenceTransformer(MODEL_NAME, trust_remote_code=False)
                self._available = True
            except Exception:
                self._available = False
        return self._available

    def embed(self, text: str) -> list[float] | None:
        if not text or not text.strip():
            return None
        if not self.load():
            return None
        try:
            embedding = self._model.encode(text[:3000], normalize_embeddings=True)
            return embedding.tolist()
        except Exception:
            return None

    @property
    def available(self) -> bool:
        return self.load()

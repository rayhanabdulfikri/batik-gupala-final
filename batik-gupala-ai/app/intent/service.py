from __future__ import annotations

import math
from pathlib import Path
from typing import Any

import joblib
import numpy as np

from .. import config


class ModelNotReady(Exception):
    def __init__(self, model_name: str, path: Path, instructions: str):
        super().__init__(f"{model_name} belum tersedia di {path}")
        self.model_name = model_name
        self.path = path
        self.instructions = instructions


def softmax(values: np.ndarray) -> np.ndarray:
    shifted = values - float(np.max(values))
    exp = np.exp(shifted)
    return exp / float(np.sum(exp))


def load_artifact(path: Path, model_name: str, instructions: str) -> dict[str, Any]:
    if not path.exists():
        raise ModelNotReady(model_name, path, instructions)
    artifact = joblib.load(path)
    if not isinstance(artifact, dict) or "pipeline" not in artifact:
        raise ModelNotReady(model_name, path, instructions)
    return artifact


class IntentService:
    def __init__(self) -> None:
        self._artifact: dict[str, Any] | None = None

    def _load(self) -> dict[str, Any]:
        if self._artifact is None:
            self._artifact = load_artifact(
                config.INTENT_MODEL_PATH,
                "Model intent",
                "Jalankan `python -m training.train_intent` dari folder batik-gupala-ai.",
            )
        return self._artifact

    def predict(self, text: str) -> dict[str, Any]:
        artifact = self._load()
        pipeline = artifact["pipeline"]
        labels = list(pipeline.classes_)

        if hasattr(pipeline, "predict_proba"):
            probabilities = np.asarray(pipeline.predict_proba([text])[0], dtype=float)
        else:
            scores = np.asarray(pipeline.decision_function([text])[0], dtype=float)
            probabilities = softmax(scores if scores.ndim else np.array([scores]))

        best_index = int(np.argmax(probabilities))
        label = str(labels[best_index])
        confidence = round(float(probabilities[best_index]), 4)
        score_map = {
            str(label_name): round(float(prob), 4)
            for label_name, prob in zip(labels, probabilities)
        }
        return {
            "intent": label,
            "confidence": confidence,
            "scores": dict(sorted(score_map.items(), key=lambda item: -item[1])),
            "model": artifact.get("modelName", "intent-tfidf"),
            "config": artifact.get("config"),
        }

    def reload(self) -> None:
        self._artifact = None

    @staticmethod
    def is_ready() -> bool:
        return config.INTENT_MODEL_PATH.exists() and math.isfinite(
            config.INTENT_MODEL_PATH.stat().st_size
        )


intent_service = IntentService()

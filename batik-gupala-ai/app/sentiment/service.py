from __future__ import annotations

from typing import Any

import numpy as np

from .. import config
from ..intent.service import load_artifact, softmax


class SentimentService:
    def __init__(self) -> None:
        self._artifact: dict[str, Any] | None = None

    def _load(self) -> dict[str, Any]:
        if self._artifact is None:
            self._artifact = load_artifact(
                config.SENTIMENT_MODEL_PATH,
                "Model sentimen",
                "Jalankan `python -m training.train_sentiment` dari folder batik-gupala-ai.",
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
            if scores.ndim == 0:
                # Binary LinearSVC: skor positif = kelas terakhir.
                scores = np.array([-float(scores), float(scores)])
            probabilities = softmax(scores)

        best_index = int(np.argmax(probabilities))
        label = str(labels[best_index])
        score_map = {
            str(label_name): round(float(prob), 4)
            for label_name, prob in zip(labels, probabilities)
        }
        return {
            "label": label,
            "confidence": round(float(probabilities[best_index]), 4),
            "scores": score_map,
            "model": artifact.get("modelName", "sentiment-tfidf"),
            "dataset": artifact.get("dataset"),
            "datasetLabel": artifact.get("datasetLabel"),
        }

    def reload(self) -> None:
        self._artifact = None


sentiment_service = SentimentService()

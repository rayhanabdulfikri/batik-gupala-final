"""Preprocessing, cek imbalance, perbandingan model, tuning, augmentasi, uji test intent."""

from __future__ import annotations

import json
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import joblib
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
)
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import FunctionTransformer
from sklearn.svm import LinearSVC
from sklearn.linear_model import LogisticRegression

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app import config  # noqa: E402
from app.preprocessing import augment_text, clean_texts  # noqa: E402
from training.generate_intent_dataset import INTENTS, generate_dataset  # noqa: E402

DATASET_PATH = config.PROCESSED_DIR / "intent_dataset.csv"
RANDOM_STATE = 42
AUGMENT_PER_ROW = 1


def _metrics(model: Pipeline, texts, labels) -> dict:
    predictions = model.predict(texts)
    return {
        "accuracy": round(float(accuracy_score(labels, predictions)), 4),
        "macroF1": round(float(f1_score(labels, predictions, average="macro", zero_division=0)), 4),
        "weightedF1": round(float(f1_score(labels, predictions, average="weighted", zero_division=0)), 4),
        "predictions": predictions,
    }


def _build_word_svc(c_value: float, class_weight: str | None) -> Pipeline:
    return Pipeline(
        [
            ("clean", FunctionTransformer(clean_texts, validate=False)),
            (
                "tfidf",
                TfidfVectorizer(
                    ngram_range=(1, 2),
                    min_df=1,
                    sublinear_tf=True,
                    max_features=20000,
                ),
            ),
            (
                "clf",
                LinearSVC(
                    C=c_value,
                    class_weight=class_weight,
                    random_state=RANDOM_STATE,
                    max_iter=5000,
                ),
            ),
        ]
    )


def _build_word_logreg(c_value: float, class_weight: str | None) -> Pipeline:
    return Pipeline(
        [
            ("clean", FunctionTransformer(clean_texts, validate=False)),
            (
                "tfidf",
                TfidfVectorizer(
                    ngram_range=(1, 2),
                    min_df=1,
                    sublinear_tf=True,
                    max_features=20000,
                ),
            ),
            (
                "clf",
                LogisticRegression(
                    C=c_value,
                    class_weight=class_weight,
                    random_state=RANDOM_STATE,
                    max_iter=2000,
                ),
            ),
        ]
    )


def _build_char_svc(c_value: float, class_weight: str | None) -> Pipeline:
    return Pipeline(
        [
            ("clean", FunctionTransformer(clean_texts, validate=False)),
            (
                "tfidf",
                TfidfVectorizer(
                    analyzer="char_wb",
                    ngram_range=(2, 5),
                    min_df=1,
                    sublinear_tf=True,
                    max_features=30000,
                ),
            ),
            (
                "clf",
                LinearSVC(
                    C=c_value,
                    class_weight=class_weight,
                    random_state=RANDOM_STATE,
                    max_iter=5000,
                ),
            ),
        ]
    )


def _augment_rows(train_df: pd.DataFrame, seed: int = RANDOM_STATE) -> pd.DataFrame:
    import random

    rng = random.Random(seed)
    augmented_rows = []
    for _, row in train_df.iterrows():
        for _ in range(AUGMENT_PER_ROW):
            augmented_rows.append(
                {
                    "text": augment_text(str(row["text"]), rng),
                    "intent": row["intent"],
                    "source": "augmented_train",
                }
            )
    return pd.concat([train_df, pd.DataFrame(augmented_rows)], ignore_index=True)


def _markdown_table(rows: list[dict], columns: list[tuple[str, str]]) -> str:
    header = "| " + " | ".join(title for _, title in columns) + " |"
    separator = "|" + "|".join(["---"] * len(columns)) + "|"
    body = [
        "| " + " | ".join(str(row.get(key, "")) for key, _ in columns) + " |"
        for row in rows
    ]
    return "\n".join([header, separator, *body])


def run() -> dict:
    if not DATASET_PATH.exists():
        generate_dataset()

    df = pd.read_csv(DATASET_PATH)
    df = df.dropna(subset=["text", "intent"]).copy()
    df["text"] = df["text"].astype(str).str.strip()
    df = df[df["text"].str.len() >= 2]
    df = df.drop_duplicates(subset=["text"]).reset_index(drop=True)
    df["clean_text"] = clean_texts(df["text"])
    df = df[df["clean_text"].str.len() > 0].reset_index(drop=True)

    counts = df["intent"].value_counts().to_dict()
    max_count, min_count = max(counts.values()), min(counts.values())
    imbalance_ratio = round(max_count / min_count, 2)
    profile = {
        "totalRows": int(len(df)),
        "classCounts": {key: int(value) for key, value in counts.items()},
        "imbalanceRatioMaxMin": imbalance_ratio,
        "isImbalanced": bool(imbalance_ratio >= 1.5),
        "duplicateTextsRemoved": int(len(pd.read_csv(DATASET_PATH)) - len(df)),
        "sourceNote": (
            "Disusun dari kosakata data Batik Gupala (motif, jenis produk, ukuran, "
            "provinsi, ekspedisi, pembayaran, istilah pesanan). Data mentah DS tidak "
            "memuat teks percakapan sehingga contoh pertanyaan dibangkitkan dari template "
            "lalu diverifikasi/dilabeli manual per intent."
        ),
    }
    config.REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    config.PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    config.MODELS_DIR.mkdir(parents=True, exist_ok=True)
    (config.REPORTS_DIR / "intent_dataset_profile.json").write_text(
        json.dumps(profile, indent=2, ensure_ascii=False), encoding="utf-8"
    )

    train_df, temp_df = train_test_split(
        df, test_size=0.30, stratify=df["intent"], random_state=RANDOM_STATE
    )
    val_df, test_df = train_test_split(
        temp_df, test_size=0.50, stratify=temp_df["intent"], random_state=RANDOM_STATE
    )

    x_train, y_train = train_df["text"].tolist(), train_df["intent"].tolist()
    x_val, y_val = val_df["text"].tolist(), val_df["intent"].tolist()
    x_test, y_test = test_df["text"].tolist(), test_df["intent"].tolist()

    experiments: list[dict] = []
    candidates = [
        (
            "tfidf_word_linear_svc_unweighted",
            "TF-IDF kata (1,2) + LinearSVC, tanpa class_weight",
            _build_word_svc(1.0, None),
        ),
        (
            "tfidf_word_linear_svc_balanced",
            "TF-IDF kata (1,2) + LinearSVC, class_weight=balanced",
            _build_word_svc(1.0, "balanced"),
        ),
        (
            "tfidf_word_logreg_balanced",
            "TF-IDF kata (1,2) + LogisticRegression, class_weight=balanced",
            _build_word_logreg(1.0, "balanced"),
        ),
        (
            "tfidf_char_linear_svc_balanced",
            "TF-IDF char_wb (2,5) + LinearSVC, class_weight=balanced",
            _build_char_svc(1.0, "balanced"),
        ),
    ]

    fitted: dict[str, Pipeline] = {}
    for name, description, model in candidates:
        started = time.perf_counter()
        model.fit(x_train, y_train)
        elapsed = round(time.perf_counter() - started, 3)
        val = _metrics(model, x_val, y_val)
        fitted[name] = model
        experiments.append(
            {
                "name": name,
                "description": description,
                "valAccuracy": val["accuracy"],
                "valMacroF1": val["macroF1"],
                "valWeightedF1": val["weightedF1"],
                "trainSeconds": elapsed,
            }
        )

    tuning: list[dict] = []
    best_c = 1.0
    best_c_score = -1.0
    for c_value in [0.25, 0.5, 1.0, 2.0, 4.0]:
        model = _build_word_svc(c_value, "balanced")
        model.fit(x_train, y_train)
        val = _metrics(model, x_val, y_val)
        tuning.append(
            {
                "name": f"tfidf_word_linear_svc_balanced_C_{c_value}",
                "C": c_value,
                "valAccuracy": val["accuracy"],
                "valMacroF1": val["macroF1"],
                "valWeightedF1": val["weightedF1"],
            }
        )
        if val["macroF1"] > best_c_score:
            best_c_score = val["macroF1"]
            best_c = c_value

    tuned_model = _build_word_svc(best_c, "balanced")
    tuned_model.fit(x_train, y_train)
    tuned_val = _metrics(tuned_model, x_val, y_val)

    augmented_train_df = _augment_rows(train_df)
    augmented_model = _build_word_svc(best_c, "balanced")
    augmented_model.fit(
        augmented_train_df["text"].tolist(), augmented_train_df["intent"].tolist()
    )
    augmented_val = _metrics(augmented_model, x_val, y_val)
    augmentation_experiment = {
        "name": "tfidf_word_linear_svc_balanced_tuned_augmented",
        "description": (
            f"TF-IDF kata (1,2) + LinearSVC C={best_c}, class_weight=balanced, "
            f"+{AUGMENT_PER_ROW} salinan augmentasi sinonim/typo per baris train"
        ),
        "trainRowsBefore": int(len(train_df)),
        "trainRowsAfterAugmentation": int(len(augmented_train_df)),
        "valAccuracy": augmented_val["accuracy"],
        "valMacroF1": augmented_val["macroF1"],
        "valWeightedF1": augmented_val["weightedF1"],
    }

    # Pilih konfigurasi terbaik berdasarkan macro F1 validasi.
    selection_options = [
        (
            "tfidf_word_linear_svc_balanced_tuned",
            tuned_val,
            tuned_model,
            f"TF-IDF kata (1,2) + LinearSVC C={best_c}, class_weight=balanced",
        ),
        (
            "tfidf_word_linear_svc_balanced_tuned_augmented",
            augmented_val,
            augmented_model,
            augmentation_experiment["description"],
        ),
        (
            "tfidf_char_linear_svc_balanced",
            _metrics(fitted["tfidf_char_linear_svc_balanced"], x_val, y_val),
            fitted["tfidf_char_linear_svc_balanced"],
            "TF-IDF char_wb (2,5) + LinearSVC, class_weight=balanced",
        ),
    ]
    selection_options.sort(key=lambda item: item[1]["macroF1"], reverse=True)
    selected_name, selected_val, selected_model, selected_desc = selection_options[0]

    test_metrics = _metrics(selected_model, x_test, y_test)
    predictions = test_metrics.pop("predictions")
    labels = sorted(set(y_test) | set(predictions))
    report_dict = classification_report(
        y_test, predictions, labels=labels, output_dict=True, zero_division=0
    )
    report_text = classification_report(
        y_test, predictions, labels=labels, digits=4, zero_division=0
    )
    matrix = confusion_matrix(y_test, predictions, labels=labels)

    result = {
        "datasetProfile": profile,
        "split": {
            "train": int(len(train_df)),
            "validation": int(len(val_df)),
            "test": int(len(test_df)),
            "strategy": "stratified 70/15/15, random_state=42, augmentasi hanya di train",
        },
        "validationExperiments": experiments,
        "hyperparameterTuning": tuning,
        "augmentationExperiment": augmentation_experiment,
        "selectedConfig": {
            "name": selected_name,
            "description": selected_desc,
            "bestC": best_c,
            "selectionReason": (
                "Dipilih berdasarkan macro F1 tertinggi pada data validasi; "
                "data test hanya dipakai sekali untuk evaluasi akhir."
            ),
            "valMetrics": {k: selected_val[k] for k in ("accuracy", "macroF1", "weightedF1")},
        },
        "testResults": {
            "accuracy": test_metrics["accuracy"],
            "macroF1": test_metrics["macroF1"],
            "weightedF1": test_metrics["weightedF1"],
            "labels": labels,
            "perClass": {
                label: {
                    "precision": round(float(report_dict[label]["precision"]), 4),
                    "recall": round(float(report_dict[label]["recall"]), 4),
                    "f1": round(float(report_dict[label]["f1-score"]), 4),
                    "support": int(report_dict[label]["support"]),
                }
                for label in labels
            },
            "confusionMatrix": matrix.tolist(),
            "classificationReportText": report_text,
        },
        "intents": INTENTS,
    }

    config.REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    (config.REPORTS_DIR / "intent_experiments.json").write_text(
        json.dumps(result, indent=2, ensure_ascii=False), encoding="utf-8"
    )

    lines = [
        "# Laporan Eksperimen Model Intent",
        "",
        "## Profil Dataset & Keseimbangan Kelas",
        "",
        f"- Total baris (setelah deduplikasi): **{profile['totalRows']}**",
        f"- Rasio kelas terbesar/terkecil: **{profile['imbalanceRatioMaxMin']}x** "
        f"(tidak seimbang: **{'ya' if profile['isImbalanced'] else 'tidak'}**)",
        "",
        _markdown_table(
            [{"intent": key, "count": value} for key, value in sorted(counts.items())],
            [("intent", "Intent"), ("count", "Jumlah contoh")],
        ),
        "",
        "## Perbandingan Konfigurasi pada Data Validasi",
        "",
        _markdown_table(
            experiments,
            [
                ("name", "Konfigurasi"),
                ("description", "Keterangan"),
                ("valAccuracy", "Val Accuracy"),
                ("valMacroF1", "Val Macro F1"),
                ("valWeightedF1", "Val Weighted F1"),
                ("trainSeconds", "Waktu latih (detik)"),
            ],
        ),
        "",
        "## Penyetelan Hyperparameter (C) — LinearSVC balanced",
        "",
        _markdown_table(
            tuning,
            [
                ("C", "C"),
                ("valAccuracy", "Val Accuracy"),
                ("valMacroF1", "Val Macro F1"),
                ("valWeightedF1", "Val Weighted F1"),
            ],
        ),
        "",
        "## Pengaruh Augmentasi Data (hanya data train)",
        "",
        _markdown_table(
            [
                {
                    "name": "Tanpa augmentasi (tuned)",
                    "trainRows": len(train_df),
                    "valAccuracy": tuned_val["accuracy"],
                    "valMacroF1": tuned_val["macroF1"],
                    "valWeightedF1": tuned_val["weightedF1"],
                },
                {
                    "name": f"Dengan augmentasi ({AUGMENT_PER_ROW}x per baris train)",
                    "trainRows": len(augmented_train_df),
                    "valAccuracy": augmented_val["accuracy"],
                    "valMacroF1": augmented_val["macroF1"],
                    "valWeightedF1": augmented_val["weightedF1"],
                },
            ],
            [
                ("name", "Skenario"),
                ("trainRows", "Baris train"),
                ("valAccuracy", "Val Accuracy"),
                ("valMacroF1", "Val Macro F1"),
                ("valWeightedF1", "Val Weighted F1"),
            ],
        ),
        "",
        "## Konfigurasi Terpilih",
        "",
        f"- **{selected_name}** — {selected_desc}",
        f"- Alasan: {result['selectedConfig']['selectionReason']}",
        "",
        "## Hasil pada Data Uji Tersisih",
        "",
        f"- Accuracy: **{test_metrics['accuracy']}**",
        f"- Macro F1: **{test_metrics['macroF1']}**",
        f"- Weighted F1: **{test_metrics['weightedF1']}**",
        "",
        "| Kelas | Precision | Recall | F1 | Support |",
        "|---|---|---|---|---|",
    ]
    for label in labels:
        item = result["testResults"]["perClass"][label]
        lines.append(
            f"| {label} | {item['precision']} | {item['recall']} | {item['f1']} | {item['support']} |"
        )
    lines.extend(["", "### Confusion Matrix", "", "| Aktual \\ Prediksi | " + " | ".join(labels) + " |", "|---|" + "---|" * len(labels)])
    for label, row in zip(labels, matrix.tolist()):
        lines.append("| " + label + " | " + " | ".join(str(value) for value in row) + " |")
    lines.append("")
    (config.REPORTS_DIR / "intent_experiments.md").write_text(
        "\n".join(lines), encoding="utf-8"
    )

    artifact = {
        "pipeline": selected_model,
        "labels": labels,
        "modelName": selected_name,
        "config": selected_desc,
        "trainedAt": datetime.now(timezone.utc).isoformat(),
        "datasetProfile": profile,
        "valMetrics": {
            k: selected_val[k] for k in ("accuracy", "macroF1", "weightedF1")
        },
        "testMetrics": {
            "accuracy": test_metrics["accuracy"],
            "macroF1": test_metrics["macroF1"],
            "weightedF1": test_metrics["weightedF1"],
        },
    }
    joblib.dump(artifact, config.INTENT_MODEL_PATH)
    print(f"Model intent disimpan ke {config.INTENT_MODEL_PATH}")
    print(
        f"Terpilih: {selected_name} | val macro F1={selected_val['macroF1']} "
        f"| test macro F1={test_metrics['macroF1']} | test acc={test_metrics['accuracy']}"
    )
    return result


if __name__ == "__main__":
    run()

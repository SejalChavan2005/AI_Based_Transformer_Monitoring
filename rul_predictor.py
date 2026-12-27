
import os
import zipfile
import joblib
import numpy as np
import pandas as pd

MODEL_PATH = "data-pipeline/models/xgboost_rul_model_v2.pkl"
ZIP_PATH = "prediction.zip"

GAS_COLUMNS = ["H2", "CO", "C2H4", "C2H2"]
EXPECTED_ROWS = 420

print("Loading XGBoost RUL model...")
model = joblib.load(MODEL_PATH)

FEATURE_COLUMNS = list(model.feature_names_in_)


def extract_features(df):

    if len(df) != EXPECTED_ROWS:
        raise ValueError(
            f"Expected {EXPECTED_ROWS} observations, received {len(df)}"
        )

    features = {}

    for gas in GAS_COLUMNS:

        values = df[gas].to_numpy(dtype=float)
        n = len(values)

        if not np.isfinite(values).all():
            raise ValueError(f"Invalid values found in {gas}")

        features[f"{gas}_mean"] = np.mean(values)
        features[f"{gas}_std"] = np.std(values)
        features[f"{gas}_min"] = np.min(values)
        features[f"{gas}_max"] = np.max(values)
        features[f"{gas}_start"] = values[0]
        features[f"{gas}_end"] = values[-1]
        features[f"{gas}_change"] = values[-1] - values[0]

        features[f"{gas}_first_half_mean"] = np.mean(
            values[:n // 2]
        )

        features[f"{gas}_last_quarter_mean"] = np.mean(
            values[3 * n // 4:]
        )

        features[f"{gas}_slope"] = np.polyfit(
            np.arange(n), values, 1
        )[0]

    return pd.DataFrame(
        [features],
        columns=FEATURE_COLUMNS
    )


def predict_rul(df):

    feature_data = extract_features(df)
    prediction = model.predict(feature_data)

    return max(0.0, float(prediction[0]))


if __name__ == "__main__":

    print("\nTesting with actual training dataset...")

    with zipfile.ZipFile(ZIP_PATH, "r") as archive:

        sample_file = next(
            name for name in archive.namelist()
            if name.startswith("data_train/")
            and name.lower().endswith(".csv")
        )

        df = pd.read_csv(archive.open(sample_file))

    print("Sample file:", os.path.basename(sample_file))
    print("Observations:", len(df))

    result = predict_rul(df)

    print("\nRUL prediction successful!")
    print("Transformer sample:", os.path.basename(sample_file))
    print("Engineered features:", len(FEATURE_COLUMNS))
    print("Predicted RUL:", round(result, 2))

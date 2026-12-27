
import os
import json
import zipfile
import pandas as pd

from rul_predictor import predict_rul

ZIP_PATH = "prediction.zip"
OUTPUT_PATH = "data-pipeline/initial_transformer_state.json"

GAS_COLUMNS = ["H2", "CO", "C2H4", "C2H2"]

print("Initializing 15 transformers using historical DGA data...")

with zipfile.ZipFile(ZIP_PATH, "r") as archive:

    train_files = sorted([
        name for name in archive.namelist()
        if name.startswith("data_train/")
        and name.lower().endswith(".csv")
    ])

    if len(train_files) < 15:
        raise ValueError("Less than 15 training files found.")

    transformer_states = []

    for number, file_path in enumerate(train_files[:15], start=1):

        transformer_id = f"T{number:03d}"
        cluster_id = f"C{((number - 1) // 5) + 1}"

        df = pd.read_csv(archive.open(file_path))

        if not all(gas in df.columns for gas in GAS_COLUMNS):
            raise ValueError(f"Missing DGA columns in {file_path}")

        if len(df) != 420:
            raise ValueError(
                f"{file_path} has {len(df)} observations, expected 420."
            )

        df = df[GAS_COLUMNS]

        rul = predict_rul(df)

        state = {
            "transformer_id": transformer_id,
            "cluster_id": cluster_id,
            "source_file": os.path.basename(file_path),
            "predicted_rul": round(rul, 2),
            "observations_used": len(df),
            "readings": df.to_dict(orient="records")
        }

        transformer_states.append(state)

        print(
            f"{transformer_id} | {cluster_id} | "
            f"RUL: {rul:.2f} | Source: {os.path.basename(file_path)}"
        )

output = {
    "total_transformers": len(transformer_states),
    "total_clusters": 3,
    "initialization_type": "historical_dga",
    "transformers": transformer_states
}

with open(OUTPUT_PATH, "w", encoding="utf-8") as file:
    json.dump(output, file, indent=2)

print("\nInitialization completed!")
print("Transformers:", len(transformer_states))
print("Output:", OUTPUT_PATH)

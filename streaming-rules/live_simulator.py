
import json
import time
import random
import zipfile
import io
from pathlib import Path
from datetime import datetime, timezone

import numpy as np
import pandas as pd
from kafka import KafkaProducer


# ---------------- CONFIGURATION ----------------

ROOT = Path(__file__).resolve().parent.parent

STATE_PATH = ROOT / "data-pipeline" / "initial_transformer_state.json"
ELECTRICAL_ZIP = ROOT / "Thresholds.zip"

INTERVAL = 15
GAS_COLUMNS = ["H2", "CO", "C2H4", "C2H2"]

# ---------------- DEMO SCENARIO CONFIGURATION ----------------

SCENARIO = "MIXED"
SCENARIO_TRANSFORMER = "T014"

random.seed(42)
np.random.seed(42)


# ---------------- LOAD DGA HISTORIES ----------------

with open(STATE_PATH, "r", encoding="utf-8") as file:
    initial_data = json.load(file)

TRANSFORMERS = {
    item["transformer_id"]: {
        **item,
        "readings": list(item["readings"])
    }
    for item in initial_data["transformers"]
}

print("Loaded DGA histories:", len(TRANSFORMERS))


def generate_dga_reading(transformer):

    history = pd.DataFrame(transformer["readings"])
    reading = {}

    for gas in GAS_COLUMNS:

        values = history[gas].to_numpy(dtype=float)

        last_value = values[-1]
        difference_std = np.std(np.diff(values))

        noise = np.random.normal(
            0,
            max(difference_std * 0.15, abs(last_value) * 0.001)
        )

        new_value = last_value + noise

        lower = np.percentile(values, 1)
        upper = np.percentile(values, 99)

        reading[gas] = float(np.clip(new_value, lower, upper))

    # Update this transformer's rolling history
    transformer["readings"].append(reading.copy())
    transformer["readings"].pop(0)

    return reading


# ---------------- LOAD ELECTRICAL DATA ----------------

def load_electrical_data():

    if not ELECTRICAL_ZIP.exists():
        raise FileNotFoundError(
            "Place Thresholds.zip in the project root: "
            + str(ROOT)
        )

    with zipfile.ZipFile(ELECTRICAL_ZIP, "r") as archive:

        files = {
            Path(name).name: name
            for name in archive.namelist()
        }

        current = pd.read_csv(
            archive.open(files["CurrentVoltage.csv"])
        )

        overview = pd.read_csv(
            archive.open(files["Overview.csv"])
        )

    data = pd.merge(
        current,
        overview,
        on="DeviceTimeStamp",
        how="inner"
    )

    columns = [
        "VL1", "VL2", "VL3",
        "IL1", "IL2", "IL3",
        "OTI", "WTI", "ATI"
    ]

    data = data[columns].dropna()

    # Exclude invalid zero-voltage and temperature records.
    data = data[
        (data["VL1"] > 0) &
        (data["VL2"] > 0) &
        (data["VL3"] > 0) &
        (data["OTI"] > 0) &
        (data["ATI"] > 0)
    ].reset_index(drop=True)

    if data.empty:
        raise ValueError("No usable electrical records found.")

    print("Loaded electrical records:", len(data))

    return data


ELECTRICAL_DATA = load_electrical_data()

ELECTRICAL_INDEX = {
    transformer_id: random.randrange(len(ELECTRICAL_DATA))
    for transformer_id in TRANSFORMERS
}



def generate_electrical_reading(transformer_id):

    index = ELECTRICAL_INDEX[transformer_id]
    row = ELECTRICAL_DATA.iloc[index]

    ELECTRICAL_INDEX[transformer_id] = (
        index + 1
    ) % len(ELECTRICAL_DATA)

    reading = {
        column: float(row[column])
        for column in [
            "VL1", "VL2", "VL3",
            "IL1", "IL2", "IL3",
            "OTI", "WTI", "ATI"
        ]
    }

    # Select operating scenario
    if SCENARIO == "MIXED":
        scenario = random.choices(
            ["NORMAL", "WARNING", "CRITICAL"],
            weights=[70, 20, 10],
            k=1
        )[0]
    else:
        scenario = SCENARIO

    # NORMAL: Safe values with natural variation
    if scenario == "NORMAL":

        reading.update({
            "VL1": round(random.uniform(238, 250), 2),
            "VL2": round(random.uniform(238, 250), 2),
            "VL3": round(random.uniform(238, 250), 2),

            "IL1": round(random.uniform(40, 120), 2),
            "IL2": round(random.uniform(40, 120), 2),
            "IL3": round(random.uniform(40, 120), 2),

            "OTI": round(random.uniform(25, 45), 2),
            "ATI": round(random.uniform(20, 35), 2)
        })

    # WARNING: IL2 crosses warning limit
    elif scenario == "WARNING":

        reading["IL2"] = round(
            random.uniform(155, 190), 2
        )

    # CRITICAL: IL2 crosses critical limit
    elif scenario == "CRITICAL":

        reading["IL2"] = round(
            random.uniform(205, 230), 2
        )

    else:
        raise ValueError(f"Invalid scenario: {scenario}")

    return reading

# ---------------- KAFKA PRODUCER ----------------

producer = KafkaProducer(
    bootstrap_servers="localhost:9092",
    value_serializer=lambda value: json.dumps(value).encode("utf-8")
)


# ---------------- CONTINUOUS SIMULATION ----------------

print("\nGRIDWATCH LIVE SIMULATOR STARTED")
print("Transformers:", len(TRANSFORMERS))
print("Clusters: 3")
print("Interval:", INTERVAL, "seconds")
print("Topics: dga-readings, electrical-readings")
print("Press CTRL+C to stop.\n")


round_no = 0

try:

    while True:

        round_no += 1

        timestamp = datetime.now(timezone.utc).isoformat()

        print(f"\n========== ROUND {round_no} ==========")

        for transformer_id, transformer in TRANSFORMERS.items():

            cluster_id = transformer["cluster_id"]

            # DGA message
            dga_reading = generate_dga_reading(transformer)

            dga_message = {
                "transformer_id": transformer_id,
                "cluster_id": cluster_id,
                "timestamp": timestamp,
                "reading_number": round_no,
                **dga_reading
            }

            producer.send(
                "dga-readings",
                key=transformer_id.encode("utf-8"),
                value=dga_message
            )

            # Electrical message
            electrical_reading = generate_electrical_reading(
                transformer_id
            )

            electrical_message = {
                "transformer_id": transformer_id,
                "cluster_id": cluster_id,
                "timestamp": timestamp,
                "reading_number": round_no,
                **electrical_reading
            }

            producer.send(
                "electrical-readings",
                key=transformer_id.encode("utf-8"),
                value=electrical_message
            )

            print(
                f"{transformer_id} | {cluster_id} | "
                "DGA: SENT | Electrical: SENT"
            )

        producer.flush()

        print(
            f"\nRound {round_no} completed: "
            "15 DGA + 15 electrical messages."
        )

        time.sleep(INTERVAL)


except KeyboardInterrupt:

    print("\nStopping live simulation...")


finally:

    producer.flush()
    producer.close()

    print("Kafka producer closed.")
    print("GRIDWATCH simulator stopped.")

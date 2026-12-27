
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from typing import List
import pandas as pd
import json

from rul_predictor import predict_rul

STATE_PATH = "data-pipeline/initial_transformer_state.json"

app = FastAPI(
    title="Transformer Monitoring API",
    description="AI-based RUL prediction for 15 transformers",
    version="2.0"
)

# Load historical states for all 15 transformers
with open(STATE_PATH, "r", encoding="utf-8") as file:
    initial_data = json.load(file)

TRANSFORMERS = {}

for item in initial_data["transformers"]:
    TRANSFORMERS[item["transformer_id"]] = {
        "transformer_id": item["transformer_id"],
        "cluster_id": item["cluster_id"],
        "source_file": item["source_file"],
        "predicted_rul": item["predicted_rul"],
        "readings": item["readings"]
    }

print("Initialized transformers:", len(TRANSFORMERS))


class DGAReading(BaseModel):
    H2: float
    CO: float
    C2H4: float
    C2H2: float


class LiveReading(BaseModel):
    transformer_id: str
    cluster_id: str
    reading: DGAReading


@app.get("/")
def home():
    return {
        "message": "Transformer Monitoring API is running",
        "total_transformers": len(TRANSFORMERS),
        "total_clusters": 3
    }


@app.get("/transformers")
def get_all_transformers():
    results = []

    for transformer in TRANSFORMERS.values():
        results.append({
            "transformer_id": transformer["transformer_id"],
            "cluster_id": transformer["cluster_id"],
            "predicted_rul": transformer["predicted_rul"],
            "observations_used": len(transformer["readings"])
        })

    return {
        "total_transformers": len(results),
        "transformers": results
    }


@app.get("/transformers/{transformer_id}")
def get_transformer(transformer_id: str):

    transformer = TRANSFORMERS.get(transformer_id)

    if transformer is None:
        raise HTTPException(
            status_code=404,
            detail="Transformer not found"
        )

    return {
        "transformer_id": transformer["transformer_id"],
        "cluster_id": transformer["cluster_id"],
        "predicted_rul": transformer["predicted_rul"],
        "observations_used": len(transformer["readings"]),
        "source_file": transformer["source_file"]
    }


@app.post("/readings")
def receive_reading(request: LiveReading):

    transformer = TRANSFORMERS.get(request.transformer_id)

    if transformer is None:
        raise HTTPException(
            status_code=404,
            detail="Transformer not found"
        )

    if transformer["cluster_id"] != request.cluster_id:
        raise HTTPException(
            status_code=400,
            detail="Cluster ID does not match transformer."
        )

    new_reading = request.reading.model_dump()

    # Append the new observation to this transformer's history
    transformer["readings"].append(new_reading)

    # Keep exactly 420 observations
    transformer["readings"].pop(0)

    try:
        df = pd.DataFrame(transformer["readings"])

        new_rul = predict_rul(df)

        transformer["predicted_rul"] = round(new_rul, 2)

        return {
            "message": "RUL updated successfully",
            "transformer_id": request.transformer_id,
            "cluster_id": request.cluster_id,
            "predicted_rul": round(new_rul, 2),
            "observations_used": len(transformer["readings"])
        }

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=str(error)
        )

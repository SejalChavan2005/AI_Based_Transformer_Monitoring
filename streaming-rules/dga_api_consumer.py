
import json
import requests
from kafka import KafkaConsumer

RUL_API = "http://127.0.0.1:8000/readings"
BACKEND_API = "http://127.0.0.1:5000/api/live-rul"

consumer = KafkaConsumer(
    "dga-readings",
    bootstrap_servers="localhost:9092",
    auto_offset_reset="latest",
    enable_auto_commit=True,
    group_id="dga-api-integration-v1",
    value_deserializer=lambda value: json.loads(value.decode("utf-8"))
)

print("Live DGA integration started...")
print("Kafka -> FastAPI -> XGBoost -> PostgreSQL")
print("Waiting for readings...")

try:
    for message in consumer:
        reading = message.value

        payload = {
            "transformer_id": reading["transformer_id"],
            "cluster_id": reading["cluster_id"],
            "reading": {
                "H2": reading["H2"],
                "CO": reading["CO"],
                "C2H4": reading["C2H4"],
                "C2H2": reading["C2H2"]
            }
        }

        try:
            # Step 1: Send reading to FastAPI for RUL prediction
            response = requests.post(
                RUL_API,
                json=payload,
                timeout=15
            )
            response.raise_for_status()

            result = response.json()

            # Step 2: Store reading and prediction in Node.js/PostgreSQL
            backend_payload = {
                "transformer_id": result["transformer_id"],
                "cluster_id": result["cluster_id"],
                "reading": payload["reading"],
                "predicted_rul": result["predicted_rul"],
                "observations_used": result["observations_used"]
            }

            db_response = requests.post(
                BACKEND_API,
                json=backend_payload,
                timeout=15
            )
            db_response.raise_for_status()

            print(
                f"{result['transformer_id']} | "
                f"{result['cluster_id']} | "
                f"RUL: {result['predicted_rul']} | "
                f"Observations: {result['observations_used']} | "
                f"Database: SAVED"
            )

        except requests.RequestException as error:
            print("Integration error:", error)

except KeyboardInterrupt:
    print("\nDGA integration stopped.")

finally:
    consumer.close()

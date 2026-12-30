
import json
import requests
from kafka import KafkaConsumer

from electrical_rules import evaluate_reading, get_transformer_status
from electrical_thresholds import THRESHOLDS, CONFIG_PROFILE


BACKEND_API = "http://127.0.0.1:5000/api/electrical-reading"

def safe_json_deserializer(value):
    try:
        return json.loads(value.decode("utf-8"))
    except (json.JSONDecodeError, UnicodeDecodeError):
        print("WARNING: Invalid Kafka message skipped.")
        return None

consumer = KafkaConsumer(
    "electrical-readings",
    bootstrap_servers="localhost:9092",
    auto_offset_reset="latest",
    enable_auto_commit=True,
    group_id="electrical-monitoring-group",
    value_deserializer=safe_json_deserializer
)


print("Electrical monitoring system started...")
print("Kafka -> Electrical Rules -> Backend -> PostgreSQL")
print("Threshold profile:", CONFIG_PROFILE)
print("Threshold configuration:", "NOT CONFIGURED" if not THRESHOLDS else "ACTIVE")
print("Waiting for transformer readings...")


try:
    for message in consumer:

        reading = message.value

        if not isinstance(reading, dict):
           print("Skipping invalid or empty Kafka message.")
           continue

        transformer_id = reading.get("transformer_id")
        cluster_id = reading.get("cluster_id")

        # Evaluate electrical readings against configured thresholds
        alerts = evaluate_reading(reading, THRESHOLDS)

        # Avoid reporting NORMAL when thresholds are not configured
        if not THRESHOLDS:
            status = "NOT_CONFIGURED"
        else:
            status = get_transformer_status(
                     alerts,
                     thresholds_configured=bool(THRESHOLDS)
                    )

        # Send reading and detected alerts to Node.js backend
        payload = {
            "transformer_id": transformer_id,
            "cluster_id": cluster_id,
            "reading": reading,
            "alerts": alerts
        }

        try:
            response = requests.post(
                BACKEND_API,
                json=payload,
                timeout=15
            )

            response.raise_for_status()

            print(
                f"{transformer_id} | {cluster_id} | "
                f"Status: {status} | Database: SAVED"
            )

            if alerts:
                for alert in alerts:
                    print("ALERT:", alert)
            elif THRESHOLDS:
                print("No configured threshold breaches.")
            else:
                print("Thresholds not configured. Safety status not evaluated.")

        except requests.RequestException as error:

            print(
                f"{transformer_id} | "
                f"Backend integration error: {error}"
            )


except KeyboardInterrupt:
    print("\nElectrical monitoring stopped.")

finally:
    consumer.close()
    print("Kafka consumer closed.")

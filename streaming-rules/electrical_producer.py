
import json
import time
from datetime import datetime, timezone
from kafka import KafkaProducer

INTERVAL = 5
TOTAL_ROUNDS = 12

producer = KafkaProducer(
    bootstrap_servers="localhost:9092",
    value_serializer=lambda value: json.dumps(value).encode("utf-8")
)

print("Starting electrical simulation...")
print("Transformers: 15 | Clusters: 3")

try:
    for round_no in range(1, TOTAL_ROUNDS + 1):

        timestamp = datetime.now(timezone.utc).isoformat()

        for number in range(1, 16):

            transformer_id = f"T{number:03d}"
            cluster_id = f"C{((number - 1) // 5) + 1}"

            reading = {
                "transformer_id": transformer_id,
                "cluster_id": cluster_id,
                "timestamp": timestamp,
                "reading_number": round_no,

                "VL1": 230 + number,
                "VL2": 231 + number,
                "VL3": 229 + number,

                "IL1": 40 + number,
                "IL2": 42 + number,
                "IL3": 41 + number,

                "OTI": 65 + number * 0.2,
                "WTI": 75 + number * 0.2,
                "ATI": 30 + number * 0.1
            }

            metadata = producer.send(
                "electrical-readings",
                key=transformer_id.encode("utf-8"),
                value=reading
            ).get(timeout=10)

            print(
                f"Round {round_no}/{TOTAL_ROUNDS} | "
                f"{cluster_id} | {transformer_id} | "
                f"Partition: {metadata.partition}"
            )

        print(f"Round {round_no} completed.")

        if round_no < TOTAL_ROUNDS:
            time.sleep(INTERVAL)

    print("\nElectrical simulation completed!")

except KeyboardInterrupt:
    print("\nSimulation interrupted.")

finally:
    producer.flush()
    producer.close()

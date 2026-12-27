
import json
import time
from datetime import datetime, timezone
from kafka import KafkaProducer

INTERVAL = 5
TOTAL_DURATION = 60
TOTAL_ROUNDS = TOTAL_DURATION // INTERVAL

producer = KafkaProducer(
    bootstrap_servers="localhost:9092",
    value_serializer=lambda value: json.dumps(value).encode("utf-8")
)

print("Starting 15-transformer simulation...")
print("Clusters: 3 | Transformers per cluster: 5")
print("Total transformers: 15")
print("Interval:", INTERVAL, "seconds")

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
                "H2": 120 + number + round_no,
                "CO": 450 + number + round_no,
                "C2H4": 35 + number + round_no,
                "C2H2": 5 + number + round_no
            }

            metadata = producer.send(
                "dga-readings",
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

    print("\nAll 15 transformers simulated successfully!")

except KeyboardInterrupt:
    print("\nSimulation interrupted.")

finally:
    producer.flush()
    producer.close()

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
print("Demo sequence: NORMAL -> WARNING -> CRITICAL")

try:
    for round_no in range(1, TOTAL_ROUNDS + 1):

        timestamp = datetime.now(timezone.utc).isoformat()

        for number in range(1, 16):

            transformer_id = f"T{number:03d}"
            cluster_id = f"C{((number - 1) // 5) + 1}"

            # Emit T001's warning and critical events only once.
            # Skipping its intermediate rounds preserves the displayed status.
            if transformer_id == "T001" and round_no in [
                5, 6, 7, 9, 10, 11, 12
            ]:
                continue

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

            # Controlled abnormal scenarios for T001
            if transformer_id == "T001" and round_no == 4:
                reading["OTI"] = 85
                print(">>> T001 WARNING scenario: OTI = 85")

            elif transformer_id == "T001" and round_no == 8:
                reading["OTI"] = 95
                print(">>> T001 CRITICAL scenario: OTI = 95")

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

import json
from kafka import KafkaConsumer

# Connect to the DGA readings topic
consumer = KafkaConsumer(
    "dga-readings",
    bootstrap_servers="localhost:9092",
    auto_offset_reset="earliest",
    enable_auto_commit=True,
    group_id="dga-testing-group",
    value_deserializer=lambda value: json.loads(value.decode("utf-8"))
)

print("Waiting for DGA readings...")

try:
    for message in consumer:
        reading = message.value

        print("\nNew DGA Reading Received")
        print("Transformer ID:", reading["transformer_id"])
        print("Hydrogen (H2):", reading["H2"])
        print("Carbon Monoxide (CO):", reading["CO"])
        print("Ethylene (C2H4):", reading["C2H4"])
        print("Acetylene (C2H2):", reading["C2H2"])

except KeyboardInterrupt:
    print("\nConsumer stopped.")

finally:
    consumer.close()

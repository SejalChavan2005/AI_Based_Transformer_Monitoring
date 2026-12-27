
import json
from kafka import KafkaProducer

# Connect Python to the local Kafka broker
producer = KafkaProducer(
    bootstrap_servers="localhost:9092",
    value_serializer=lambda value: json.dumps(value).encode("utf-8")
)

# Sample DGA reading for connectivity testing
reading = {
    "transformer_id": "T001",
    "H2": 120,
    "CO": 450,
    "C2H4": 35,
    "C2H2": 5
}

# Publish the reading to the DGA topic
future = producer.send("dga-readings", value=reading)

# Wait for Kafka to acknowledge the message
metadata = future.get(timeout=10)

print("Message sent successfully!")
print("Topic:", metadata.topic)
print("Partition:", metadata.partition)
print("Offset:", metadata.offset)

producer.flush()
producer.close()


def evaluate_reading(reading, thresholds):
    """
    Compare electrical measurements against configured limits.
    Returns alerts for breached thresholds.
    """

    alerts = []

    transformer_id = reading.get("transformer_id")
    cluster_id = reading.get("cluster_id")

    for parameter, limits in thresholds.items():

        value = reading.get(parameter)

        if value is None:
            continue

        if value > limits["max"]:
            alerts.append({
                "transformer_id": transformer_id,
                "cluster_id": cluster_id,
                "parameter": parameter,
                "value": value,
                "limit": limits["max"],
                "alert_type": "HIGH",
                "status": "CRITICAL"
            })

        elif value < limits["min"]:
            alerts.append({
                "transformer_id": transformer_id,
                "cluster_id": cluster_id,
                "parameter": parameter,
                "value": value,
                "limit": limits["min"],
                "alert_type": "LOW",
                "status": "CRITICAL"
            })

    return alerts


def get_transformer_status(alerts, thresholds_configured=True):

    """
    Determine monitoring status.
    Does not imply equipment safety when thresholds are unconfigured.
    """

    if not thresholds_configured:
        return "NOT_CONFIGURED"

    if any(alert["status"] == "CRITICAL" for alert in alerts):
        return "CRITICAL"

    if alerts:
        return "WARNING"

    return "NORMAL"

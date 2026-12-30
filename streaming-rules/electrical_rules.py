
def evaluate_reading(reading, thresholds):
    """
    Evaluate electrical readings against configured thresholds.

    Each parameter can have:
    - warning_min
    - warning_max
    - critical_min
    - critical_max

    Returns a list of detected alerts.
    """

    alerts = []

    transformer_id = reading.get("transformer_id")
    cluster_id = reading.get("cluster_id")

    for parameter, limits in thresholds.items():

        value = reading.get(parameter)

        if value is None:
            continue

        try:
            value = float(value)
        except (TypeError, ValueError):
            continue

        # Critical boundaries take priority
        if "critical_max" in limits and value > limits["critical_max"]:
            level = "CRITICAL"
            alert_type = "HIGH"
            limit = limits["critical_max"]

        elif "critical_min" in limits and value < limits["critical_min"]:
            level = "CRITICAL"
            alert_type = "LOW"
            limit = limits["critical_min"]

        elif "warning_max" in limits and value > limits["warning_max"]:
            level = "WARNING"
            alert_type = "HIGH"
            limit = limits["warning_max"]

        elif "warning_min" in limits and value < limits["warning_min"]:
            level = "WARNING"
            alert_type = "LOW"
            limit = limits["warning_min"]

        else:
            continue

        alerts.append({
            "transformer_id": transformer_id,
            "cluster_id": cluster_id,
            "parameter": parameter,
            "value": value,
            "limit": limit,
            "alert_type": alert_type,
            "status": level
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

    if any(alert["status"] == "WARNING" for alert in alerts):
        return "WARNING"

    return "NORMAL"

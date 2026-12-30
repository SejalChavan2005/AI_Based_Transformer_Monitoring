
"""
GRIDWATCH - Electrical Demo Thresholds

Illustrative software-testing boundaries only.
NOT manufacturer-approved protection limits.
"""

CONFIG_PROFILE = "DEMO_UNVERIFIED"

THRESHOLDS = {
    "ATI": {
        "unit": "°C (assumed)",
        "warning_max": 40,
        "critical_max": 50
    },
    "OTI": {
        "unit": "°C (assumed)",
        "warning_max": 50,
        "critical_max": 80
    },
    "IL1": {
        "unit": "A (assumed)",
        "warning_max": 160,
        "critical_max": 200
    },
    "IL2": {
        "unit": "A (assumed)",
        "warning_max": 150,
        "critical_max": 200
    },
    "IL3": {
        "unit": "A (assumed)",
        "warning_max": 170,
        "critical_max": 210
    },
    "VL1": {
        "unit": "V (assumed)",
        "warning_max": 258,
        "critical_max": 265
    },
    "VL2": {
        "unit": "V (assumed)",
        "warning_max": 258,
        "critical_max": 265
    },
    "VL3": {
        "unit": "V (assumed)",
        "warning_max": 258,
        "critical_max": 265
    }
}


"""
Electrical threshold configuration for GRIDWATCH.

DEMO PROFILE:
All thresholds are illustrative software-testing boundaries.
They are NOT manufacturer-approved operating limits.
Do not use for real transformer protection.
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
        "warning_max": 80,
        "critical_max": 90
    },

    "WTI": {
        "unit": "°C (assumed)",
        "warning_max": 85,
        "critical_max": 95
    },

    "IL1": {
        "unit": "A (assumed)",
        "warning_max": 60,
        "critical_max": 70
    },

    "IL2": {
        "unit": "A (assumed)",
        "warning_max": 62,
        "critical_max": 72
    },

    "IL3": {
        "unit": "A (assumed)",
        "warning_max": 61,
        "critical_max": 71
    },

    "VL1": {
        "unit": "V (assumed)",
        "warning_min": 220,
        "warning_max": 250,
        "critical_min": 210,
        "critical_max": 260
    },

    "VL2": {
        "unit": "V (assumed)",
        "warning_min": 220,
        "warning_max": 250,
        "critical_min": 210,
        "critical_max": 260
    },

    "VL3": {
        "unit": "V (assumed)",
        "warning_min": 220,
        "warning_max": 250,
        "critical_min": 210,
        "critical_max": 260
    }
}
